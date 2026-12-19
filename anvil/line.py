"""The autonomous line: what lets a work order travel from an issue to an
approved, resumable run without a hand written workflow per order.

Everything here is deterministic and standard library only:

- work_order_from_issue: a GitHub issue becomes a work order (same shape the
  intake worker produces), so one generic workflow serves every order.
- exit_code: a run's outcome as a process exit code, so CI can gate on it.
- record_approval / load_resume: the human gate as a recorded act bound to
  one run, and the state a resumed run re-enters with.
- isolate / commit_run: a run on its own branch in its own git worktree, so
  the checkout the operator is working in is never the tree a station edits.

See .openspec/specs/autonomous-line/spec.md.
"""

import json
import os
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

from .gates import RISK_HINTS
from .model import KINDS, validate_path_component

APPROVAL_FILE = "human-approval.json"

EXIT_OK = 0
EXIT_NOT_APPROVED = 1
EXIT_USAGE = 2
EXIT_HUMAN_GATE = 3
EXIT_INTAKE_STOPPED = 4

# Verdicts a human can approve. "approved" waits on the gate because of a
# risk hint; "human_required" is an otherwise passing run with an uncounted
# reviewer. The override set needs the explicit --override flag: the line
# said no and a human takes responsibility for saying yes.
APPROVABLE = {"approved", "human_required"}
APPROVABLE_WITH_OVERRIDE = {"rejected", "changes_requested", "no_reviews"}
BAD_DEPLOYS = {"deploy_failed", "deployed_unverified", "deployed_and_unhealthy"}
PIPELINE_LABEL = re.compile(r"^pipeline:([a-z0-9][a-z0-9-]*)$")

# The run lifecycle as data (spec state-invariants R1). record_approval and
# load_resume take their accept or refuse decision from TRANSITIONS and its
# guards; exit_code reads EXIT_CODE_BY_STATE. The invariants these tables
# serve are named INV-1 to INV-11 in .openspec/specs/state-invariants/spec.md.
PHASES = ("filed", "running", "intake_stopped", "finished", "approved", "deploy_failed", "deployed")
EVENTS = ("start", "intake_stop", "exit", "approve", "approve_override", "resume", "deploy_ok", "deploy_fail")

# Must equal anvil.runner.EXIT_STATUSES; the runner imports this module, so the
# tuple cannot be imported from there. tests/test_state_invariants.py (S1) pins
# the two equal.
RUN_EXIT_STATUSES = ("completed", "budget_exceeded", "station_timeout", "turn_limit",
                     "checks_stopped", "intake_stopped", "runtime_refused", "error", "signal",
                     "owner_ruling_needed", "no_progress", "checks_stuck")
INTAKE_STOP_STATUSES = ("rejected", "waiting_info")

# A guard maps a fact to the values it may take: a collection of allowed
# values, or {"not": [...]} for "set, and none of these". None in an allowed
# collection admits a field the report does not carry (reports written before
# continuous-run-accounting have no exit_status).
_START = {"to": "running", "guard": {}}  # mints a new run_id, which voids earlier approvals (INV-4)
_APPROVE = {"to": "approved", "guard": {"verdict": APPROVABLE}}
_APPROVE_OVERRIDE = {"to": "approved", "guard": {"verdict": APPROVABLE_WITH_OVERRIDE, "override": (True,)}}
TRANSITIONS = {
    ("filed", "start"): _START,
    ("intake_stopped", "start"): _START,
    ("finished", "start"): _START,
    ("approved", "start"): _START,
    ("deploy_failed", "start"): _START,
    ("running", "intake_stop"): {"to": "intake_stopped", "guard": {
        "work_order_status": INTAKE_STOP_STATUSES, "exit_status": ("intake_stopped",)}},
    ("running", "exit"): {"to": "finished", "guard": {
        "exit_status": tuple(s for s in RUN_EXIT_STATUSES if s != "intake_stopped")}},
    ("finished", "approve"): _APPROVE,
    ("approved", "approve"): _APPROVE,
    ("deploy_failed", "approve"): _APPROVE,
    ("finished", "approve_override"): _APPROVE_OVERRIDE,
    ("approved", "approve_override"): _APPROVE_OVERRIDE,
    ("deploy_failed", "approve_override"): _APPROVE_OVERRIDE,
    ("approved", "resume"): {"to": "running", "guard": {"approval_for_this_run": (True,)}},
    # Guard order is the order load_resume reports a refusal in.
    ("finished", "resume"): {"to": "running", "guard": {
        "exit_status": ("completed", None), "verdict": ("approved",), "human_required": (False, None)}},
    ("running", "deploy_ok"): {"to": "deployed", "guard": {"deployment_status": {"not": ("deploy_failed",)}}},
    ("running", "deploy_fail"): {"to": "deploy_failed", "guard": {"deployment_status": ("deploy_failed",)}},
}

# The exit code of a stored run (R1.4, INV-9), read by exit_code in this order:
# not executed, intake stopped, a bad deploy, a human approval with the gate
# open, then the finished run by verdict ("*" for any other verdict).
EXIT_CODE_BY_STATE = {
    "not_executed": EXIT_OK,
    "intake_stopped": EXIT_INTAKE_STOPPED,
    "bad_deploy": EXIT_NOT_APPROVED,
    "approved": EXIT_OK,
    "finished": {
        "approved": {"human_required": EXIT_HUMAN_GATE, "gate_open": EXIT_OK},
        "human_required": EXIT_HUMAN_GATE,
        "packet_ready": {"step_failed": EXIT_NOT_APPROVED, "no_failure": EXIT_OK},
        "*": EXIT_NOT_APPROVED,
    },
}


def next_phase(phase, event):
    """The phase TRANSITIONS reaches from phase on event; ValueError for an
    undeclared name or a pair the table does not allow (R1.2, R1.6)."""
    if phase not in PHASES:
        raise ValueError(f"unknown run phase {phase!r}; declared phases are {', '.join(PHASES)}")
    if event not in EVENTS:
        raise ValueError(f"unknown lifecycle event {event!r}; declared events are {', '.join(EVENTS)}")
    entry = TRANSITIONS.get((phase, event))
    if entry is None:
        raise ValueError(f"event {event} is not allowed from phase {phase}")
    return entry["to"]


def _guard_failures(guard, facts):
    """The guard's fields, in declaration order, that the facts do not satisfy."""
    failing = []
    for name, allowed in guard.items():
        value = facts.get(name)
        if isinstance(allowed, dict):
            ok = value is not None and value not in allowed["not"]
        else:
            ok = value in allowed
        if not ok:
            failing.append(name)
    return failing


def _allows(phase, event, facts):
    entry = TRANSITIONS.get((phase, event))
    return entry is not None and not _guard_failures(entry["guard"], facts)


def phase_of(report, work_order_status=None, approval=None):
    """The lifecycle phase of a stored run (R1.5); a pure function.

    An approval for the report's run outranks deploy_failed (owner ruling
    2026-12-19): a failed deploy is approved, then resumes from approved
    (INV-11). deployed outranks an approval (INV-7).
    """
    if report is None:
        return "filed"
    if not isinstance(report, dict):
        raise ValueError(f"a run report must be a dict, got {type(report).__name__}")
    if work_order_status in INTAKE_STOP_STATUSES:
        return "intake_stopped"
    status = report.get("deployment_status")
    if status and status != "deploy_failed":
        return "deployed"
    if _approval_binds(approval, report):
        return "approved"
    if status == "deploy_failed":
        return "deploy_failed"
    if not report.get("exit_status") and not report.get("verdict"):
        return "running"
    return "finished"


def _approval_binds(approval, report, work_order_id=None):
    """INV-4: an approval counts only for the run (and work order) it names."""
    if not isinstance(approval, dict):
        return False
    if approval.get("run_id") != report.get("run_id"):
        return False
    expected = work_order_id or report.get("work_order_id")
    return expected is None or approval.get("work_order_id") == expected


def _label_names(issue):
    labels = issue.get("labels") or []
    names = []
    for label in labels:
        name = label if isinstance(label, str) else (label or {}).get("name")
        if name:
            names.append(str(name).strip().lower())
    return names


def work_order_from_issue(issue):
    """Map a GitHub issue object to (work_order_dict, pipeline_name_or_None).

    Labels carry the structured part: a label equal to a work order kind sets
    the kind (first match wins, default feature), a label equal to a risk
    hint (bare or as risk:<hint>) sets a risk hint, and pipeline:<name>
    selects the pipeline. The issue body is the description, verbatim; it is
    operator input and reaches stations only through the sanitized packet.
    """
    if not isinstance(issue, dict) or not isinstance(issue.get("number"), int):
        raise ValueError("issue must be an object with an integer number")
    labels = _label_names(issue)
    kind = next((name for name in labels if name in KINDS), "feature")
    hints = []
    for name in labels:
        hint = name[len("risk:"):] if name.startswith("risk:") else name
        if hint in RISK_HINTS and hint not in hints:
            hints.append(hint)
    pipeline = None
    for name in labels:
        match = PIPELINE_LABEL.match(name)
        if match:
            pipeline = match.group(1)
            break
    body = str(issue.get("body") or "")
    url = str(issue.get("html_url") or "")
    description = "\n".join([body, "", f"GitHub issue: {url}"]).strip()
    work_order = {
        "id": f"wo-gh-{issue['number']}",
        "kind": kind,
        "title": str(issue.get("title") or "GitHub issue"),
        "source": "github-issue",
        "description": description,
        "risk_hints": hints,
        "status": "new",
    }
    return work_order, pipeline


def exit_code(report, executed, work_order_status=None):
    """The process exit code for a run report.

    0: the run ended well (approved with the human gate open, a healthy
       deploy, or a packet-only run, which judges nothing).
    1: the line did not approve the work, a step failed, or a deploy went bad.
    3: the work is approved or awaiting a decision, and a human must act
       (anvil approve, then anvil resume).
    4: intake stopped the order (rejected, or waiting for information).
    """
    table = EXIT_CODE_BY_STATE
    if not executed:
        return table["not_executed"]
    if work_order_status in INTAKE_STOP_STATUSES:
        return table["intake_stopped"]
    if report.get("deployment_status") in BAD_DEPLOYS:
        return table["bad_deploy"]
    approved_by_human = ((report.get("decision") or {}).get("human_gate") or {}).get("approval")
    if approved_by_human and not report.get("human_required"):
        return table["approved"]
    verdict = report.get("verdict")
    by_verdict = table["finished"]
    row = by_verdict[verdict] if isinstance(verdict, str) and verdict in by_verdict else by_verdict["*"]
    if verdict == "approved":
        return row["human_required" if report.get("human_required") else "gate_open"]
    if verdict == "packet_ready":
        failed = any(step.get("status") == "failed" for step in report.get("steps") or [])
        return row["step_failed" if failed else "no_failure"]
    return row


def _run_dir(project, work_order_id):
    validate_path_component(work_order_id, "work_order_id")
    return Path(project) / "runs" / work_order_id


def _load_report(project, work_order_id):
    path = _run_dir(project, work_order_id) / "report.json"
    if not path.is_file():
        raise ValueError(f"no run report at {path}; run the line first")
    try:
        report = json.loads(path.read_text(encoding="utf-8"))
    except ValueError as exc:
        raise ValueError(f"run report {path} is not valid JSON: {exc}")
    if not isinstance(report, dict):
        raise ValueError(f"run report {path} is not an object")
    return report


def approver_identity(approved_by):
    """Who is approving, and whether that is verified.

    Inside GitHub Actions the identity is the actor GitHub authenticated for
    the triggering event, and --by must name that same login: nobody
    approves under someone else's name. Anywhere else the name is what the
    operator typed, recorded as unverified.
    """
    name = str(approved_by or "").strip()
    actor = os.environ.get("GITHUB_ACTOR", "").strip()
    if os.environ.get("GITHUB_ACTIONS") == "true" and actor:
        if name and name.lower() != actor.lower():
            raise ValueError(f"--by {name} does not match the authenticated GitHub actor {actor}")
        return {"login": actor, "source": "github-actions", "verified": True,
                "workflow_run": os.environ.get("GITHUB_RUN_ID") or None}
    return {"login": name, "source": "cli", "verified": False, "workflow_run": None}


def check_approval_policy(policy, identity, risk_hints, override):
    """Enforce the project's approvals policy; raise ValueError when it says no.

    policy is the approvals object of anvil.yaml:
      require_verified_identity: only an identity an authenticator vouched for
      approvers: logins allowed to approve (empty or absent: anyone)
      by_risk_hint: {hint: [logins]}, the narrower list for a risk hint
      override: logins allowed to approve what the line did not approve
    Returns the list of rule names that were checked, for the record.
    """
    if not isinstance(policy, dict) or not policy:
        return []
    login = str(identity.get("login") or "").lower()
    checked = []

    def allowed(names):
        return login in {str(n).lower() for n in names or []}

    if policy.get("require_verified_identity"):
        checked.append("require_verified_identity")
        if not identity.get("verified"):
            raise ValueError("the approvals policy requires a verified identity; approve from the "
                             "workflow (comment /anvil approve on the issue), not from a local shell")
    if policy.get("approvers"):
        checked.append("approvers")
        if not allowed(policy["approvers"]):
            raise ValueError(f"{identity.get('login')} is not in the approvers list of the approvals policy")
    by_hint = policy.get("by_risk_hint") or {}
    for hint in risk_hints or []:
        if hint in by_hint:
            checked.append(f"by_risk_hint:{hint}")
            if not allowed(by_hint[hint]):
                raise ValueError(f"{identity.get('login')} may not approve work carrying the risk hint {hint}")
    if override and "override" in policy:
        checked.append("override")
        if not allowed(policy["override"]):
            raise ValueError(f"{identity.get('login')} may not override the line's verdict")
    return checked


def record_approval(project, work_order_id, approved_by, note="", override=False, policy=None):
    """Record a human approval for the current run of a work order.

    The approval names the run it approves (run_id), so a rerun of the line
    voids it. Returns the approval record. Raises ValueError when there is
    nothing a human can approve.
    """
    identity = approver_identity(approved_by)
    approved_by = identity["login"]
    if not approved_by:
        raise ValueError("an approval needs a name (--by)")
    report = _load_report(project, work_order_id)
    verdict = report.get("verdict")
    phase = phase_of(report)
    if phase == "deployed":
        raise ValueError(f"this run already deployed ({report.get('deployment_status')}); "
                         f"there is nothing left to approve")
    facts = {"verdict": verdict, "override": bool(override)}
    if _allows(phase, "approve", facts):
        is_override = False
    elif _allows(phase, "approve_override", facts):
        is_override = True
    elif verdict in APPROVABLE_WITH_OVERRIDE and (phase, "approve_override") in TRANSITIONS:
        raise ValueError(f"the line's verdict is {verdict}; approving it anyway needs --override, "
                         f"and the override is recorded")
    else:
        raise ValueError(f"the run ended {verdict}, which is not a decision a human can approve; "
                         f"fix the cause and run the line again")
    policy_checked = check_approval_policy(policy, identity, report.get("risk_hints") or [], is_override)
    record = {
        "schema": "anvil/approval@1",
        "work_order_id": work_order_id,
        "run_id": report.get("run_id"),
        "approver_verdict": verdict,
        "approved_by": approved_by,
        "approved_at": datetime.now(timezone.utc).isoformat(),
        "note": str(note or ""),
        "override": is_override,
        "identity": identity,
        "policy_checked": policy_checked,
    }
    path = _run_dir(project, work_order_id) / APPROVAL_FILE
    path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    return record


def load_resume(project, work_order_id):
    """The state a resumed run re-enters with: {"report", "approval"}.

    Raises ValueError when the run cannot be resumed: no report, already
    deployed, an approval recorded for a different run, or a closed human
    gate with no approval on record.
    """
    report = _load_report(project, work_order_id)
    if phase_of(report) == "deployed":
        raise ValueError(f"this run already deployed ({report.get('deployment_status')}); nothing to resume")
    approval = None
    path = _run_dir(project, work_order_id) / APPROVAL_FILE
    if path.is_file():
        try:
            approval = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            raise ValueError(f"{path} is not valid JSON")
        if not isinstance(approval, dict) or approval.get("schema") != "anvil/approval@1":
            raise ValueError(f"{path} is not an approval record")
        if not _approval_binds(approval, report, work_order_id):
            raise ValueError("the recorded approval is for a different run of this work order; "
                             "approve the current run first")
    phase = phase_of(report, approval=approval)
    verdict = report.get("verdict")
    exit_status = report.get("exit_status")
    facts = {"approval_for_this_run": approval is not None, "exit_status": exit_status or None, "verdict": verdict,
             "human_required": report.get("human_required")}
    entry = TRANSITIONS.get((phase, "resume"))
    if entry is None and phase == "deploy_failed":
        # INV-11: TRANSITIONS has no (deploy_failed, resume). R1.3 gives the
        # new message only to the run base accepted (one the finished guard
        # admits); any other failed deploy keeps its base refusal message.
        failing = _guard_failures(TRANSITIONS[("finished", "resume")]["guard"], facts)
        if not failing:
            raise ValueError("the run's deploy failed and no human approval is recorded for this run; "
                             "run anvil approve first, or run the line again")
    else:
        failing = _guard_failures(entry["guard"], facts) if entry else ["verdict"]
        if not failing:
            return {"report": report, "approval": approval}
    if failing[0] == "exit_status":
        # continuous-run-accounting R3.1: a killed run's record is its
        # accounting; there is no gate to re-enter after it.
        raise ValueError(f"the run ended with exit status {exit_status} "
                         f"({report.get('termination_reason') or 'no reason recorded'}); its record is "
                         f"runs/{work_order_id}/report.json and there is nothing to resume")
    if failing[0] == "human_required":
        raise ValueError("the human gate is closed and no approval is recorded; "
                         "run anvil approve first")
    raise ValueError(f"the run's verdict is {verdict} and no human approval is recorded; "
                     f"nothing to resume")


def _git(args, cwd, check=True):
    proc = subprocess.run(["git"] + list(args), cwd=str(cwd), capture_output=True, text=True, timeout=120)
    if check and proc.returncode != 0:
        raise ValueError(f"git {' '.join(args)} failed: {(proc.stderr or proc.stdout).strip()[:400]}")
    return proc


def branch_name(work_order_id):
    validate_path_component(work_order_id, "work_order_id")
    return f"anvil/{work_order_id}"


def isolate(project, work_order_id):
    """Give a work order its own branch and worktree; return (worktree, branch).

    The worktree lives beside the project, never inside it. An existing
    branch for the order is reused, so a resumed run continues on the tree
    the first run left; otherwise the branch starts at the project's HEAD.
    Uncommitted changes in the project checkout are not carried over.
    """
    project = Path(project).resolve()
    top = _git(["rev-parse", "--show-toplevel"], project).stdout.strip()
    if Path(top).resolve() != project:
        raise ValueError("--isolate needs the project to be the root of a git repository")
    branch = branch_name(work_order_id)
    worktree = project.parent / ".anvil-worktrees" / project.name / work_order_id
    if worktree.is_dir() and (worktree / ".git").exists():
        current = _git(["rev-parse", "--abbrev-ref", "HEAD"], worktree).stdout.strip()
        if current != branch:
            raise ValueError(f"{worktree} exists on branch {current}, expected {branch}")
        return worktree, branch
    worktree.parent.mkdir(parents=True, exist_ok=True)
    _git(["worktree", "prune"], project, check=False)
    exists = _git(["rev-parse", "--verify", "--quiet", f"refs/heads/{branch}"], project, check=False).returncode == 0
    if exists:
        _git(["worktree", "add", str(worktree), branch], project)
    else:
        _git(["worktree", "add", "-b", branch, str(worktree), "HEAD"], project)
    return worktree, branch


def commit_run(worktree, work_order_id, message):
    """Commit the station changes and the run evidence on the run branch.

    The run directory is force added because projects commonly ignore runs/.
    Returns the commit id, or None when the run changed nothing.
    """
    worktree = Path(worktree)
    _git(["add", "-A"], worktree)
    if (worktree / "runs" / work_order_id).is_dir():
        _git(["add", "-f", str(Path("runs") / work_order_id)], worktree)
    if _git(["diff", "--cached", "--quiet"], worktree, check=False).returncode == 0:
        return None
    identity = []
    if _git(["config", "user.email"], worktree, check=False).returncode != 0:
        identity = ["-c", "user.name=anvil", "-c", "user.email=anvil@localhost"]
    _git(identity + ["commit", "-q", "-m", message], worktree)
    return _git(["rev-parse", "HEAD"], worktree).stdout.strip()


def preview_name(work_order_id):
    """A work order id as a deployment-safe name: lowercase letters, digits
    and hyphens, at most 28 characters (the limit of a Pages branch alias)."""
    name = re.sub(r"[^a-z0-9]+", "-", str(work_order_id).lower()).strip("-")[:28].strip("-")
    if not name:
        raise ValueError("work order id has no characters usable in a preview name")
    return name


def run_preview(project, preview_cfg, work_order_id, action="command"):
    """Run a preview command (deploy, or cleanup) for one work order.

    The command gets ANVIL_WORK_ORDER_ID, ANVIL_PREVIEW_NAME and, when the
    config has a url template, ANVIL_PREVIEW_URL. For a deploy, the verify
    commands run after it. Returns {"ok", "detail", "output", "url", "name"}.
    """
    name = preview_name(work_order_id)
    template = str((preview_cfg or {}).get("url") or "")
    url = template.replace("{preview_name}", name).replace("{work_order_id}", str(work_order_id)) or None
    result = {"ok": False, "detail": "", "output": "", "url": url, "name": name}
    command = str((preview_cfg or {}).get(action) or "").strip()
    if not command:
        result["detail"] = f"no preview {action} configured"
        return result
    env = dict(os.environ, ANVIL_WORK_ORDER_ID=str(work_order_id), ANVIL_PREVIEW_NAME=name)
    if url:
        env["ANVIL_PREVIEW_URL"] = url
    timeout = int((preview_cfg or {}).get("timeout_seconds", 600))
    commands = [command] + ([str(c) for c in (preview_cfg.get("verify") or [])] if action == "command" else [])
    chunks = []
    for cmd in commands:
        try:
            proc = subprocess.run(cmd, shell=True, cwd=str(project), env=env, capture_output=True,
                                  text=True, timeout=timeout)
            code, out = proc.returncode, (proc.stdout or "") + (proc.stderr or "")
        except subprocess.TimeoutExpired:
            code, out = 124, f"timed out after {timeout}s"
        chunks.append(f"$ {cmd}\n{out[-4000:]}\n(exit {code})\n")
        if code != 0:
            result["output"] = "\n".join(chunks)
            result["detail"] = f"preview {action} failed with exit code {code}: {cmd[:120]}"
            return result
    result.update(ok=True, output="\n".join(chunks),
                  detail=f"Preview {'deployed' if action == 'command' else 'cleaned up'} as {name}"
                         + (f" at {url}" if url and action == "command" else ""))
    return result
