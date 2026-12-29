"""Decision packets and a restartable release protocol for trusted operators."""
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

from .excellence import adapter, project_key
from .line import load_resume
from .outcomes import OutcomePolicy, delivery_state


def now():
    return datetime.now(timezone.utc).isoformat()


def atomic(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as f:
        json.dump(data, f, indent=2)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, path)


def artifact(project):
    from .runner import _tree_fingerprint
    files = {name: value for name, value in _tree_fingerprint(project).items()
             if not name.startswith(("merge_records/", "status/"))}
    return hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()


def decision_packet(project, run_id, policy, steps, preview, reviews):
    base = policy.root / (run_id + ".ready")
    diff = subprocess.run(["git", "diff", "--stat", "HEAD"], cwd=project, capture_output=True, text=True)
    packet = dict(run_id=run_id, ready_at=now(), work_order_id=policy.order,
                  fingerprint=artifact(project), policy_digest=policy.digest,
                  diff=diff.stdout[:4000] if diff.returncode == 0 else None, preview=preview,
                  owner_budget_minutes=policy.owner_budget, reviews=reviews,
                  cost_cents=sum(policy.order_spent.values()), domain=policy.domain,
                  excellence=policy.history[-1]["excellence"], holdouts=policy.history[-1]["holdouts"],
                  replay=getattr(policy, "replay", None),
                  evidence=policy.history[-1]["observations"],
                  stations=[s["station"] for s in steps if s.get("status") == "executed"])
    atomic(base, packet)
    return packet


def board(project):
    for folder in sorted((project / "runs").glob("*")):
        if not folder.is_dir():
            continue
        def read(name):
            try:
                return json.loads((folder / name).read_text())
            except (OSError, ValueError):
                return {}
        state, report = read("state.json"), read("report.json")
        current = state.get("state") == "running"
        if current and state.get("run_id") != report.get("run_id"):
            report = {}
        outcome = report.get("outcome") or {}
        spent = outcome.get("order_spent_cents")
        yield dict(order=folder.name, station=state.get("current_station") if current else None,
                   usd=sum(spent.values()) / 100 if spent else state.get("cost"),
                   verdict=report.get("verdict"), delivery=delivery_state(report),
                   waiting=bool(report.get("human_required")), decision=report.get("decision", {}).get("packet"),
                   release=report.get("release"), questions=report.get("owner_rulings"))


def release(project, order, minutes, monitor=False):
    """Adapters must deduplicate irreversible actions by idempotency_key."""
    project = project.resolve()
    policy = OutcomePolicy.load(project, order)
    if not policy or not policy.release or not policy.owner_budget:
        raise ValueError("Release requires an operator adapter and owner time budget")
    folder = project / "runs" / order
    report = json.loads((folder / "report.json").read_text())
    run = report["run_id"]
    if not isinstance(run, str) or len(run) != 32 or not all(c in "0123456789abcdef" for c in run):
        raise ValueError("Invalid run id")
    ready = json.loads((policy.root / (run + ".ready")).read_text())
    if (ready["work_order_id"] != order or ready["run_id"] != run or ready["policy_digest"] != policy.digest
            or report.get("verdict") != "approved" or not report["outcome"]["passed"]):
        raise ValueError("Release does not match graded order")
    journal = policy.root / (run + ".release")
    if journal.exists():
        state = json.loads(journal.read_text())
    else:
        approval = load_resume(project, order)["approval"]
        if not approval:
            raise ValueError("Missing operator approval")
        if approval != json.loads((policy.root / (run + ".approval")).read_text()):
            raise ValueError("Approval differs from operator record")
        if approval["override"] or type(minutes) is not int or minutes < 0:
            raise ValueError("Record human approval and actual owner minutes")
        delay = datetime.fromisoformat(approval["approved_at"]) - datetime.fromisoformat(ready["ready_at"])
        if delay.total_seconds() < 0:
            raise ValueError("Approval predates decision packet")
        state = dict(project=project_key(project), domain=policy.domain, order=order, lesson=policy.lesson,
                     approval=approval, owner_minutes=minutes, owner_overrun=minutes > policy.owner_budget,
                     gate_seconds=delay.total_seconds(), actions={})
    actions = state["actions"]
    if monitor and not state.get("delivered"):
        raise ValueError("Monitoring requires a verified release")

    def save():
        atomic(journal, state)
        report["release"] = state
        report["delivery_state"] = delivery_state(report)
        atomic(folder / "report.json", report)

    def act(name):
        if name in actions:
            return actions[name]
        key = run + "/" + name
        request = dict(action=name, run_id=run, order=order, fingerprint=ready["fingerprint"],
                       revision=actions.get("merge", {}).get("revision"), idempotency_key=key)
        state["pending"] = key
        save()
        receipt = adapter(policy.root, policy.release, request)
        if (receipt.get("run_id") != run or type(receipt.get("ok")) is not bool
                or not receipt.get("revision") or (name != "merge" and receipt["revision"] != request["revision"])):
            raise ValueError("Adapter receipt does not identify the expected run and revision")
        actions[name] = dict(ok=receipt["ok"], revision=receipt["revision"], at=now())
        sample = receipt.get("latency_ms")
        if type(sample) is int and 0 <= sample <= 3600000:
            actions[name]["latency_ms"] = sample
        feedback = receipt.get("feedback")
        if isinstance(feedback, str) and feedback.strip():
            actions[name]["feedback"] = feedback.strip()[:500]
        state.pop("pending")
        save()
        return actions[name]

    if state.get("delivered") and not monitor and not state.get("monitor_id"):
        report["deployment_status"] = "deployed_and_healthy"
        report["verify_results"] = [dict(command="live revision check", status="pass")]
        report["human_required"] = False
        save()
        return state
    if "merge" not in actions:
        policy.restore_replay(run)
        if ready["fingerprint"] != artifact(project) or not policy.verify() or ready["fingerprint"] != artifact(project):
            raise ValueError("The approved build changed or failed verification")
        report["human_required"] = False
    merged = act("merge")
    if not merged["ok"]:
        raise ValueError("Merge failed")
    atomic(project / "merge_records" / (order + ".json"),
           dict(merged=True, work_order_id=order, run_id=run, revision=merged["revision"]))
    if not act("deploy")["ok"]:
        state["delivered"] = False
        report["deployment_status"] = "deploy_failed"
        save()
        raise ValueError("Deployment failed")
    verify = act("verify")
    report["verify_results"] = [dict(command="live revision check", status="pass" if verify["ok"] else "fail")]
    monitor = monitor or bool(state.get("monitor_id"))
    if monitor:
        state.setdefault("monitor_id", now())
        save()
    health = "health/" + state["monitor_id"] if monitor else "health"
    if "rollback" in actions or not verify["ok"] or not act(health)["ok"]:
        state["delivered"] = False
        report["deployment_status"] = "deployed_and_unhealthy"
        report["human_required"] = True
        if act("rollback")["ok"]:
            report["deployment_status"] = "rolled_back"
    else:
        state.update(delivered=True, verified_at=verify["at"])
        report["deployment_status"] = "deployed_and_healthy"
    state.pop("monitor_id", None)
    save()
    return state
