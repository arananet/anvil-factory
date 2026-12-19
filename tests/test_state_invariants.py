"""State invariants (spec: state-invariants, work order wo-gh-58).

The run lifecycle is a state machine. This file names the invariants of the
catalog (INV-1 to INV-11), pins the transition table that anvil/line.py
declares as data, and proves the invariants with seeded, generated
sequences built from the standard library only (owner amendment of
2026-12-17: no Hypothesis).

Two generators, both seeded from SEEDS through random.Random(seed):
  lifecycle sequences (R3.3): events of R1.2 applied to a temporary project
      by writing report.json the way the runner does and by calling the real
      record_approval, load_resume, exit_code and phase_of. An oracle in this
      file restates the table of R1.2 and its guards; the real functions must
      agree with it after every event.
  run sequences (R3.4): scripted sdlc-default runs through the real
      anvil.runner.run_pipeline with a fake runtime (no network, no model).

A sequence that breaks an invariant is shrunk by shrink() (R4.3) and the
failure message carries the seed, the original length and the minimal
sequence as literal data, ready to be recorded in COUNTEREXAMPLES (R4.1).

Interface these tests pin where the spec leaves names to the builder:
  anvil.line.next_phase(phase, event): the next phase per TRANSITIONS; a
      phase or event that is not declared raises ValueError naming it (R1.6),
      and a declared pair that is not in TRANSITIONS raises ValueError.
  TRANSITIONS values: either the next phase as a string, with the guard of
      the entry in anvil.line.GUARDS[(phase, event)], or a dict
      {"to": phase, "guard": {...}}. A guard is a dict keyed by the report
      field it reads; the exit statuses a guard names sit under the key
      "exit_status" (a string or a collection of strings).
  EXIT_CODE_BY_STATE: a dict; its integer leaves are the exit codes 0, 1, 3, 4.

Harness assumptions (how this file models the runner where R3.3 leaves it open):
  start mints a new run_id (r1, r2, ...) and leaves an earlier approval file
      on disk, so INV-4 is exercised against a stale approval.
  intake_stop writes verdict packet_ready, as a scripted intake rejection does.
  a successful resume consumes the approval: the record moves into
      report.decision.human_gate.approval and the run is running again
      (no exit_status, empty verdict, no deployment_status).
  an approve event with the override flag is legal when the approve guard or
      the approve_override guard holds (R1.2 puts no flag on approve).
  resume from finished is also refused while an approval for a different run
      is on file: load_resume refuses that at the base ref (S4) and R1.3 keeps
      its behaviour.

Scenario map:
  S1  (R1.1, R1.2, R1.6, INV-10)  TableTests.test_s1_*
  S2  (R1.5)                      PhaseOfTests.test_s2_*
  S3  (R1.3, INV-5, INV-8)        GateTests.test_s3_*
  S4  (R1.3, INV-4, INV-6)        GateTests.test_s4_*
  S5  (R1.3, INV-7, INV-8)        GateTests.test_s5_*
  S6  (R1.4, INV-9)               ExitCodeTests.test_s6_*
  S7  (R3.2, R3.3, INV-4 to INV-9, INV-11) LifecyclePropertyTests.test_s7_*
  S8  (R3.4, INV-1, INV-2, INV-10) RunPropertyTests.test_s8_*
  S9  (R3.4, INV-3)               RunPropertyTests.test_s9_*
  S10 (R2.1, R2.2, R2.3)          VocabularyTests.test_s10_*
  S11 (R4.1, R4.3)                ShrinkTests.test_s11_*
  S12 (R4.1, R4.2, R4.4, R4.5, INV-11) ShrinkTests.test_s12_*
  S13 (R3.5, R5.1)                SuiteTests.test_s13_*
  S14 (R3.1, R3.6, R6.1, R6.2)    SuiteTests.test_s14_*
  S15 (R1.2, R1.3, R1.5, INV-4, INV-11) DeployFailedResumeTests.test_s15_*
"""
import ast
import hashlib
import json
import os
import random
import re
import subprocess
import sys
import tempfile
import tomllib
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from anvil import line as anvil_line  # noqa: E402
from anvil import pipeline as anvil_pipeline  # noqa: E402
from anvil import runner as anvil_runner  # noqa: E402
from anvil.executor import ExecutorError  # noqa: E402
from anvil.model import WorkOrder  # noqa: E402
from anvil.pipeline import load_pipeline  # noqa: E402
from anvil.scaffold import init_project  # noqa: E402
from anvil.stations import load_registry  # noqa: E402

SPEC = ROOT / ".openspec" / "specs" / "state-invariants" / "spec.md"
WORK_ORDER_ID = "wo-gh-58"
SPEC_MERGE_BASE = "13244db35475b9a19dbd041bc69cf6487d806a45"
WRITE_SET = {".openspec/specs/state-invariants/spec.md", "anvil/line.py", "anvil/pipeline.py",
             "tests/test_state_invariants.py", "work_orders/wo-gh-58.json"}

# R3.2: every generator is random.Random(seed) for a seed listed here.
SEEDS = (11, 23, 37, 41, 132, 67, 79, 97)
SEQUENCES_PER_SEED = 50
MAX_SEQUENCE_LENGTH = 12
RUNS_PER_SEED = 3

# R4.1: (INV id, seed, original length, minimal failing sequence, what broke).
# Recorded by the builder before any fix; empty while no counterexample is known.
COUNTEREXAMPLES = (
    ("INV-11", 11, 7,
     [("start", {}), ("deploy_fail", {"deployment_status": "deploy_failed"}), ("resume", {})],
     "load_resume accepted a resume from deploy_failed with no approval on file (INV-11)"),
)

WO = "wo-si"
PHASES = ("filed", "running", "intake_stopped", "finished", "approved", "deploy_failed", "deployed")
EVENTS = ("start", "intake_stop", "exit", "approve", "approve_override", "resume", "deploy_ok", "deploy_fail")
APPROVE_SOURCES = ("finished", "approved", "deploy_failed")

# R1.2 restated, independent of anvil/line.py: (phase, event) to the next phase.
EXPECTED_TABLE = {}
for _phase in PHASES:
    if _phase not in ("running", "deployed"):
        EXPECTED_TABLE[(_phase, "start")] = "running"
EXPECTED_TABLE[("running", "intake_stop")] = "intake_stopped"
EXPECTED_TABLE[("running", "exit")] = "finished"
for _phase in APPROVE_SOURCES:
    EXPECTED_TABLE[(_phase, "approve")] = "approved"
    EXPECTED_TABLE[(_phase, "approve_override")] = "approved"
EXPECTED_TABLE[("approved", "resume")] = "running"
EXPECTED_TABLE[("finished", "resume")] = "running"
EXPECTED_TABLE[("running", "deploy_ok")] = "deployed"
EXPECTED_TABLE[("running", "deploy_fail")] = "deploy_failed"

STEP_STATUSES = {"executed", "failed", "timed_out", "budget_exceeded", "loopback", "not_run", "packet_ready",
                 "skipped", "routed_out", "carried", "completed", "interrupted", "not_configured"}
VERDICTS = ("approved", "approved", "human_required", "human_required", "rejected", "changes_requested",
            "no_reviews", "packet_ready", "budget_exceeded", "failed")
DEPLOYED = ("deployed_verified", "deployed_and_healthy", "deployed_unverified", "deployed_and_unhealthy")
CODES = {0, 1, 3, 4}


# ---------------------------------------------------------------- oracle

def oracle_exit_code(report, executed, work_order_status=None):
    """exit_code at the base ref, restated (R1.4 keeps every value)."""
    if not executed:
        return 0
    if work_order_status in {"rejected", "waiting_info"}:
        return 4
    if report.get("deployment_status") in {"deploy_failed", "deployed_unverified", "deployed_and_unhealthy"}:
        return 1
    approval = ((report.get("decision") or {}).get("human_gate") or {}).get("approval")
    if approval and not report.get("human_required"):
        return 0
    verdict = report.get("verdict")
    if verdict == "approved":
        return 3 if report.get("human_required") else 0
    if verdict == "human_required":
        return 3
    if verdict == "packet_ready":
        return 1 if any(s.get("status") == "failed" for s in report.get("steps") or []) else 0
    return 1


class Oracle:
    """The lifecycle of R1.2 as a pure model: phase, report, work order status, approval on file."""

    def __init__(self):
        self.phase = "filed"
        self.report = None
        self.wo_status = "new"
        self.approval = None
        self.runs = 0

    def stale_approval(self):
        return self.approval is not None and self.approval.get("run_id") != (self.report or {}).get("run_id")

    def legal(self, event, args):
        if (self.phase, event) not in EXPECTED_TABLE:
            return False
        report = self.report or {}
        verdict = report.get("verdict")
        if event in ("approve", "approve_override"):
            if verdict in anvil_line.APPROVABLE:
                return True
            return bool(args.get("override")) and verdict in anvil_line.APPROVABLE_WITH_OVERRIDE
        if event == "resume" and self.phase == "approved":
            return self.approval is not None and self.approval.get("run_id") == report.get("run_id")
        if event == "resume":
            return (report.get("exit_status") == "completed" and verdict == "approved"
                    and not report.get("human_required") and not self.stale_approval())
        return True

    def apply(self, event, args):
        """Apply a legal event; return the new phase."""
        if event == "start":
            self.runs += 1
            self.report = {"run_id": f"r{self.runs}", "work_order_id": WO, "verdict": "", "steps": []}
            self.wo_status = "new"
        elif event == "intake_stop":
            self.report.update(exit_status="intake_stopped", verdict="packet_ready", human_required=False,
                               termination_reason=f"intake outcome {args['work_order_status']}",
                               steps=[{"station": "intake", "status": "executed"}])
            self.wo_status = args["work_order_status"]
        elif event == "exit":
            self.report.update(exit_status=args["exit_status"], verdict=args["verdict"],
                               human_required=args["human_required"],
                               termination_reason=f"run ended {args['exit_status']}",
                               steps=[{"station": "builder", "status": "failed" if args["step_failed"] else "executed"}])
        elif event in ("approve", "approve_override"):
            self.approval = {"run_id": self.report.get("run_id"), "work_order_id": WO}
        elif event == "resume":
            if self.approval is not None and self.phase == "approved":
                self.report["decision"] = {"human_gate": {"approval": dict(self.approval)}}
                self.approval = None
            for key in ("exit_status", "termination_reason", "deployment_status"):
                self.report.pop(key, None)
            self.report.update(verdict="", human_required=False)
        elif event in ("deploy_ok", "deploy_fail"):
            self.report.update(exit_status="completed", termination_reason="run completed", verdict="approved",
                               human_required=False, deployment_status=args["deployment_status"])
        self.phase = EXPECTED_TABLE[(self.phase, event)]
        return self.phase


def draw_args(rng, event):
    if event == "intake_stop":
        return {"work_order_status": rng.choice(("rejected", "waiting_info"))}
    if event == "exit":
        statuses = [s for s in anvil_runner.EXIT_STATUSES if s != "intake_stopped"]
        status = "completed" if rng.random() < 0.5 else rng.choice(statuses)
        return {"exit_status": status, "verdict": rng.choice(VERDICTS), "human_required": rng.random() < 0.4,
                "step_failed": rng.random() < 0.3}
    if event == "approve":
        return {"override": False}
    if event == "approve_override":
        return {"override": True}
    if event == "deploy_ok":
        return {"deployment_status": rng.choice(DEPLOYED)}
    if event == "deploy_fail":
        return {"deployment_status": "deploy_failed"}
    return {}


def generate_sequences(seed):
    """R3.3: SEQUENCES_PER_SEED sequences of (event, args), length 1 to MAX_SEQUENCE_LENGTH."""
    rng = random.Random(seed)
    sequences = []
    for _ in range(SEQUENCES_PER_SEED):
        model = Oracle()
        sequence = []
        wild = rng.random() < 0.45
        for _ in range(rng.randint(1, MAX_SEQUENCE_LENGTH)):
            legal_events = [e for e in EVENTS if (model.phase, e) in EXPECTED_TABLE]
            if not legal_events or (wild and rng.random() < 0.35):
                event = rng.choice(EVENTS)
            else:
                event = rng.choice(legal_events)
            args = draw_args(rng, event)
            sequence.append((event, args))
            if model.legal(event, args):
                model.apply(event, args)
        sequences.append(sequence)
    return sequences


def has_illegal_pair(sequence):
    model = Oracle()
    found = False
    for event, args in sequence:
        if (model.phase, event) not in EXPECTED_TABLE:
            found = True
        elif model.legal(event, args):
            model.apply(event, args)
    return found


def fingerprint(sequences):
    return hashlib.sha256(json.dumps(sequences, sort_keys=True).encode("utf-8")).hexdigest()


# ---------------------------------------------------------------- harness

def snapshot(run_dir):
    if not run_dir.is_dir():
        return {}
    return {str(p.relative_to(run_dir)): p.read_bytes() for p in sorted(run_dir.rglob("*")) if p.is_file()}


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None


def phase_violation_label(event, phase, model):
    if phase == "deployed":
        return "INV-7"
    if event == "resume" and phase == "deploy_failed":
        return "INV-11"
    if event in ("approve", "approve_override"):
        return "INV-5"
    if model.stale_approval():
        return "INV-4"
    exit_status = (model.report or {}).get("exit_status")
    if exit_status and exit_status != "completed":
        return "INV-6"
    return "R1.2"


def check_sequence(sequence, api=True):
    """Apply one lifecycle sequence; return (label, detail) for the first broken invariant, else None.

    api=False checks only the base ref functions (record_approval, load_resume,
    exit_code) against the oracle, without the tables and phase_of of R1.
    """
    with tempfile.TemporaryDirectory() as tmp, mock.patch.dict(os.environ, {"GITHUB_ACTIONS": ""}):
        project = Path(tmp)
        run_dir = project / "runs" / WO
        approval_path = run_dir / anvil_line.APPROVAL_FILE
        model = Oracle()
        for index, (event, args) in enumerate(sequence):
            where = f"event {index} {event} {args} from phase {model.phase}"
            phase = model.phase
            pair = (phase, event) in EXPECTED_TABLE
            legal = model.legal(event, args)
            if api:
                if pair:
                    got = anvil_line.next_phase(phase, event)
                    if got != EXPECTED_TABLE[(phase, event)]:
                        return "R1.2", f"{where}: next_phase gave {got!r}"
                else:
                    try:
                        got = anvil_line.next_phase(phase, event)
                    except ValueError:
                        pass
                    else:
                        return "R1.2", f"{where}: illegal pair accepted by next_phase, gave {got!r}"
            if event in ("approve", "approve_override", "resume"):
                before = snapshot(run_dir)
                try:
                    if event == "resume":
                        anvil_line.load_resume(project, WO)
                    else:
                        anvil_line.record_approval(project, WO, "alice", override=args["override"])
                    refused = None
                except ValueError as exc:
                    refused = str(exc)
                if refused is not None and snapshot(run_dir) != before:
                    return "INV-8", f"{where}: refusal changed files under runs/{WO}/"
                if legal and refused is not None:
                    return phase_violation_label(event, phase, model), f"{where}: legal move refused: {refused}"
                if not legal and refused is None:
                    return phase_violation_label(event, phase, model), f"{where}: illegal move accepted"
            if legal:
                model.apply(event, args)
                if event in ("approve", "approve_override"):
                    on_file = read_json(approval_path)
                    if (on_file or {}).get("run_id") != model.report.get("run_id"):
                        return "INV-4", f"{where}: approval on file names run {(on_file or {}).get('run_id')!r}"
                else:
                    write_json(run_dir / "report.json", model.report)
                    if model.approval is None and approval_path.is_file():
                        approval_path.unlink()
            report = read_json(run_dir / "report.json")
            if api:
                got = anvil_line.phase_of(report, model.wo_status, read_json(approval_path))
                if got != model.phase:
                    return "R1.5", f"{where}: phase_of gave {got!r}, the table reaches {model.phase!r}"
            if report is not None:
                code = anvil_line.exit_code(report, True, model.wo_status)
                expected = oracle_exit_code(report, True, model.wo_status)
                if code != expected:
                    return "INV-9", f"{where}: exit_code gave {code}, expected {expected}"
    return None


def shrink(sequence, still_fails):
    """R4.3: remove the first single event whose removal still fails, until none does."""
    current = list(sequence)
    changed = True
    while changed:
        changed = False
        for index in range(len(current)):
            candidate = current[:index] + current[index + 1:]
            if candidate and still_fails(candidate):
                current = candidate
                changed = True
                break
    return current


def minimal_counterexample(sequence, label, api=True):
    def same(candidate):
        found = check_sequence(candidate, api=api)
        return found is not None and found[0] == label
    return shrink(sequence, same)


# ---------------------------------------------------------------- scripted runs

MODEL = "claude-opus-5-5"
SMALL = {"input_tokens": 100, "output_tokens": 10}
CAP = 6000000
AGENT_STATIONS = ("spec-writer", "test-writer", "builder")
INTAKE_KINDS = ("accepted", "accepted", "accepted_risk", "accepted_risk", "rejected", "waiting_info")
STATION_OUTCOMES = ("executed", "executed", "failed", "timeout", "budget", "turn_limit", "error")
DEATH_EXIT = {"timeout": "station_timeout", "budget": "budget_exceeded", "turn_limit": "turn_limit", "error": "error"}
RUN_OUTCOME_KINDS = {"executed", "failed", "timeout", "budget", "turn_limit", "error", "rejected", "waiting_info",
                     "checks_fail", "accepted_risk"}


def outcome(station_id, kind):
    def act():
        if kind == "failed":
            raise ExecutorError("command executor exited 1: boom", {"usage": dict(SMALL)})
        if kind == "budget":
            raise ExecutorError("command executor exited 8: claude_station: token threshold reached",
                                {"usage": {"input_tokens": 6300000, "output_tokens": 59529}})
        if kind == "timeout":
            raise ExecutorError(f"command executor exited 4: claude_station: station {station_id} timed out after 5s",
                                {"usage": dict(SMALL), "timeout": {"source": "station", "timeout_seconds": 5,
                                 "elapsed_ms": 5000.0, "reason": "station timeout of 5s reached (station)"}})
        if kind == "turn_limit":
            raise ExecutorError(f"command executor exited 1: claude_station: claude exited 1 for station {station_id}: "
                                "is_error=True subtype=error_max_turns num_turns=40 | {}", {"usage": dict(SMALL)})
        if kind == "error":
            raise RuntimeError("injected")
        return {"output": "done", "usage": dict(SMALL), "model": MODEL}
    return act


INTAKE_OUTPUT = {
    "accepted": {"intake_outcome": {"outcome": "accepted"}},
    "accepted_risk": {"intake_outcome": {"outcome": "accepted"}, "risk": "medium", "surfaces": ["data"]},
    "rejected": {"intake_outcome": {"outcome": "rejected", "reasons": ["out of scope"]}},
    "waiting_info": {"intake_outcome": {"outcome": "waiting_info", "questions": ["Which surface?"]}},
}


class FakeRuntime:
    """Scripted per station, no network and no model; records every call."""
    name = "fake"

    def __init__(self, plan, on_call=None):
        self.plan = plan
        self.calls = []
        self.on_call = on_call

    def execute(self, text, station_id, **kwargs):
        self.calls.append(station_id)
        if self.on_call:
            self.on_call(station_id)
        if station_id == "intake":
            return {"output": json.dumps(INTAKE_OUTPUT[self.plan["intake"]]), "usage": dict(SMALL), "model": MODEL}
        if station_id == self.plan.get("station"):
            return outcome(station_id, self.plan["outcome"])()
        return {"output": "done", "usage": dict(SMALL), "model": MODEL}


def draw_run_plans(seed):
    """R3.4: RUNS_PER_SEED scripted run plans for one seed."""
    rng = random.Random(seed)
    plans = []
    for _ in range(RUNS_PER_SEED):
        plans.append({"intake": rng.choice(INTAKE_KINDS), "station": rng.choice(AGENT_STATIONS),
                      "outcome": rng.choice(STATION_OUTCOMES), "checks_fail": rng.random() < 0.3})
    return plans


def plan_kinds(plan):
    kinds = {plan["intake"]} if plan["intake"] in ("rejected", "waiting_info", "accepted_risk") else set()
    if plan["intake"] not in ("rejected", "waiting_info"):
        kinds.add(plan["outcome"])
        if plan["checks_fail"]:
            kinds.add("checks_fail")
    return kinds


def registry():
    return load_registry(ROOT / "stations")


def sdlc_order():
    reg = registry()
    return load_pipeline(ROOT / "pipelines" / "sdlc-default.json", known_stations=set(reg.ids())).topological_order()


FILED = {"id": WO, "kind": "feature", "title": "State invariants demo", "source": "github-issue",
         "description": "Filed description.", "risk_hints": []}


def scripted_run(tmp, plan):
    """Drive one sdlc-default run; return (report_or_None, runtime, work order on disk, work order after intake)."""
    project = init_project(Path(tmp) / "project", "Invariants demo")
    config = json.loads((project / "anvil.yaml").read_text(encoding="utf-8"))
    config.setdefault("efficiency", {})["max_run_tokens"] = CAP
    config["efficiency"]["max_runtime_turns"] = 40
    (project / "anvil.yaml").write_text(json.dumps(config), encoding="utf-8")
    if plan["checks_fail"]:
        anvil_json = json.loads((project / "anvil.json").read_text(encoding="utf-8"))
        anvil_json["checks"] = ["exit 1"]
        (project / "anvil.json").write_text(json.dumps(anvil_json), encoding="utf-8")
    wo_path = project / "work_orders" / f"{WO}.json"
    work_order = WorkOrder(**FILED)
    write_json(wo_path, work_order.to_dict())
    after_intake = {}

    def on_call(station_id):
        if station_id != "intake" and "wo" not in after_intake:
            after_intake["wo"] = read_json(wo_path)

    runtime = FakeRuntime(plan, on_call)
    reg = registry()
    pipe = load_pipeline(ROOT / "pipelines" / "sdlc-default.json", known_stations=set(reg.ids()))
    try:
        anvil_runner.run_pipeline(project, pipe, work_order, registry=reg, executor=runtime, max_loopbacks=0)
    except Exception:  # a run that raises must still leave its record (INV-1)
        pass
    report_path = project / "runs" / WO / "report.json"
    report = None
    if report_path.is_file():
        try:
            report = json.loads(report_path.read_text(encoding="utf-8"))
        except ValueError:
            report = "unparseable"
    return report, runtime, read_json(wo_path), after_intake.get("wo")


class RunChecks(unittest.TestCase):
    def assert_run_invariants(self, plan, report, runtime, wo_final, wo_after_intake):
        label = f"plan {plan}"
        # INV-1: a report on every exit
        self.assertIsInstance(report, dict, f"INV-1 {label}: report.json missing or not an object")
        self.assertIn(report.get("exit_status"), anvil_runner.EXIT_STATUSES, f"INV-1 {label}")
        reason = report.get("termination_reason")
        self.assertIsInstance(reason, str, f"INV-1 {label}")
        self.assertTrue(reason.strip(), f"INV-1 {label}: termination_reason is empty")
        exit_status = report["exit_status"]
        if plan["intake"] in ("rejected", "waiting_info"):
            self.assertEqual(exit_status, "intake_stopped", label)
        elif plan["outcome"] in DEATH_EXIT:
            self.assertEqual(exit_status, DEATH_EXIT[plan["outcome"]], label)
        else:
            self.assertIn(exit_status, ("completed", "checks_stopped"), label)
        # INV-2: every station accounted, nothing after the station in flight ran
        order = sdlc_order()
        by_station = {}
        for step in report.get("steps") or []:
            by_station.setdefault(step.get("station"), []).append(step.get("status"))
        for sid in order:
            self.assertTrue(by_station.get(sid), f"INV-2 {label}: no step entry for {sid}")
        if exit_status != "completed":
            in_flight = "checks-gate" if exit_status == "checks_stopped" else runtime.calls[-1]
            for sid in order[order.index(in_flight) + 1:]:
                self.assertEqual(set(by_station[sid]), {"not_run"}, f"INV-2 {label}: {sid} after {in_flight}")
        # INV-3: classification frozen after filing, risk and surfaces only through intake
        self.assertIsInstance(wo_final, dict, f"INV-3 {label}: work order file missing")
        for key, value in FILED.items():
            self.assertEqual(wo_final.get(key), value, f"INV-3 {label}: {key} changed")
        if plan["intake"] == "accepted_risk":
            self.assertEqual((wo_final.get("risk"), wo_final.get("surfaces")), ("medium", ["data"]), f"INV-3 {label}")
        else:
            self.assertEqual((wo_final.get("risk"), wo_final.get("surfaces")), (None, []), f"INV-3 {label}")
        if wo_after_intake is not None:
            self.assertEqual((wo_after_intake.get("risk"), wo_after_intake.get("surfaces")),
                             (wo_final.get("risk"), wo_final.get("surfaces")),
                             f"INV-3 {label}: risk or surfaces changed after intake")
        # INV-10: closed vocabularies
        statuses = {step.get("status") for step in report.get("steps") or []}
        self.assertLessEqual(statuses, set(anvil_pipeline.STEP_STATUSES), f"INV-10 {label}")


# ---------------------------------------------------------------- tests

def guard_leaves(value):
    if isinstance(value, str):
        return {value}
    if isinstance(value, dict):
        found = set()
        for item in value.values():
            found |= guard_leaves(item)
        return found
    if isinstance(value, (list, tuple, set, frozenset)):
        found = set()
        for item in value:
            found |= guard_leaves(item)
        return found
    return set()


def table_entries():
    """{(phase, event): (to, guard)} from TRANSITIONS, either value shape of the pinned interface."""
    guards = getattr(anvil_line, "GUARDS", {}) or {}
    entries = {}
    for key, value in anvil_line.TRANSITIONS.items():
        if isinstance(value, dict):
            entries[key] = (value.get("to"), value.get("guard") or {})
        else:
            entries[key] = (value, guards.get(key) or {})
    return entries


class TableTests(unittest.TestCase):
    def test_s1_phases_are_declared_exactly(self):
        """S1 (R1.1): PHASES lists the seven phases"""
        self.assertEqual(tuple(anvil_line.PHASES), PHASES)

    def test_s1_transitions_are_exactly_the_r1_2_table(self):
        """S1 (R1.2): every key uses a declared phase and event, and the table equals R1.2"""
        entries = table_entries()
        for phase, event in entries:
            self.assertIn(phase, PHASES)
            self.assertIn(event, EVENTS)
        self.assertEqual({key: to for key, (to, _) in entries.items()}, EXPECTED_TABLE)

    def test_s1_guards_name_exactly_the_exit_statuses_inv10(self):
        """S1 (INV-10): the exit statuses the table's guards name equal anvil.runner.EXIT_STATUSES"""
        named = set()
        for _, guard in table_entries().values():
            if isinstance(guard, dict) and "exit_status" in guard:
                named |= guard_leaves(guard["exit_status"])
        self.assertEqual(named, set(anvil_runner.EXIT_STATUSES))

    def test_s1_undeclared_names_raise_naming_them(self):
        """S1 (R1.6): an undeclared event or phase raises ValueError naming it, never a default"""
        with self.assertRaisesRegex(ValueError, "teleport"):
            anvil_line.next_phase("running", "teleport")
        with self.assertRaisesRegex(ValueError, "limbo"):
            anvil_line.next_phase("limbo", "start")

    def test_s1_next_phase_follows_the_table_and_refuses_illegal_pairs(self):
        """S1 (R1.2): next_phase agrees with R1.2 on every declared pair, legal or not"""
        for phase in PHASES:
            for event in EVENTS:
                if (phase, event) in EXPECTED_TABLE:
                    self.assertEqual(anvil_line.next_phase(phase, event), EXPECTED_TABLE[(phase, event)])
                else:
                    with self.assertRaises(ValueError, msg=f"{phase} {event}"):
                        anvil_line.next_phase(phase, event)


class PhaseOfTests(unittest.TestCase):
    REPORT = {"run_id": "r1", "verdict": "approved", "exit_status": "completed", "human_required": True}

    def test_s2_filed_finished_approved_deployed(self):
        """S2 (R1.5): phase_of reads the phase of a stored run"""
        self.assertEqual(anvil_line.phase_of(None), "filed")
        self.assertEqual(anvil_line.phase_of(dict(self.REPORT)), "finished")
        approval = {"schema": "anvil/approval@1", "run_id": "r1", "work_order_id": "wo-x"}
        self.assertEqual(anvil_line.phase_of(dict(self.REPORT), approval=approval), "approved")
        self.assertEqual(anvil_line.phase_of(dict(self.REPORT, deployment_status="deployed_verified")), "deployed")

    def test_s2_running_intake_stopped_deploy_failed_and_stale_approval(self):
        """S2 (R1.5, INV-4): running, intake_stopped, deploy_failed, and an approval for another run"""
        self.assertEqual(anvil_line.phase_of({"run_id": "r1", "verdict": ""}), "running")
        stopped = {"run_id": "r1", "verdict": "packet_ready", "exit_status": "intake_stopped"}
        self.assertEqual(anvil_line.phase_of(stopped, "rejected"), "intake_stopped")
        self.assertEqual(anvil_line.phase_of(stopped, "waiting_info"), "intake_stopped")
        self.assertEqual(anvil_line.phase_of(dict(self.REPORT, deployment_status="deploy_failed")), "deploy_failed")
        stale = {"schema": "anvil/approval@1", "run_id": "r0", "work_order_id": "wo-x"}
        self.assertEqual(anvil_line.phase_of(dict(self.REPORT), approval=stale), "finished")

    def test_s2_a_report_that_is_not_a_dict_raises_naming_its_type(self):
        """S2 (R1.5, R1.6): phase_of([]) raises ValueError naming list"""
        with self.assertRaisesRegex(ValueError, "list"):
            anvil_line.phase_of([])


class RunDirCase(unittest.TestCase):
    """A temporary project with runs/wo-x/, GITHUB_ACTIONS cleared."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.project = Path(self.tmp.name)
        self.run_dir = self.project / "runs" / "wo-x"
        env = mock.patch.dict(os.environ, {"GITHUB_ACTIONS": ""})
        env.start()
        self.addCleanup(env.stop)
        self.addCleanup(self.tmp.cleanup)

    def report(self, **fields):
        write_json(self.run_dir / "report.json", dict({"run_id": "r1", "work_order_id": "wo-x"}, **fields))


class GateTests(RunDirCase):
    def test_s3_budget_exceeded_is_not_approvable_and_writes_nothing(self):
        """S3 (R1.3, INV-5, INV-8): the base ref message, and no human-approval.json afterwards"""
        self.report(verdict="budget_exceeded", exit_status="budget_exceeded")
        before = snapshot(self.run_dir)
        with self.assertRaises(ValueError) as ctx:
            anvil_line.record_approval(self.project, "wo-x", "alice")
        self.assertEqual(str(ctx.exception), "the run ended budget_exceeded, which is not a decision a human can "
                                             "approve; fix the cause and run the line again")
        self.assertFalse((self.run_dir / anvil_line.APPROVAL_FILE).exists())
        self.assertEqual(snapshot(self.run_dir), before)

    def test_s4_approval_for_another_run_and_killed_run_are_refused(self):
        """S4 (R1.3, INV-4, INV-6): a stale approval is refused, and a killed run with none is not resumed"""
        self.report(run_id="r2", verdict="changes_requested", exit_status="owner_ruling_needed",
                    termination_reason="owner ruling needed")
        write_json(self.run_dir / anvil_line.APPROVAL_FILE,
                   {"schema": "anvil/approval@1", "run_id": "r1", "work_order_id": "wo-x"})
        with self.assertRaisesRegex(ValueError, "approval is for a different run"):
            anvil_line.load_resume(self.project, "wo-x")
        (self.run_dir / anvil_line.APPROVAL_FILE).unlink()
        with self.assertRaisesRegex(ValueError, "exit status owner_ruling_needed"):
            anvil_line.load_resume(self.project, "wo-x")

    def test_s4_approval_for_another_work_order_is_refused(self):
        """S4 (INV-4): an approval naming another work order is not honoured"""
        self.report(verdict="approved", exit_status="completed", human_required=True)
        write_json(self.run_dir / anvil_line.APPROVAL_FILE,
                   {"schema": "anvil/approval@1", "run_id": "r1", "work_order_id": "wo-other"})
        with self.assertRaisesRegex(ValueError, "approval is for a different run"):
            anvil_line.load_resume(self.project, "wo-x")

    def test_s5_deployed_run_refuses_approve_and_resume(self):
        """S5 (R1.3, INV-7, INV-8): already deployed refuses both, and runs/wo-x/ is byte identical"""
        self.report(verdict="rejected", exit_status="completed", deployment_status="deployed_and_healthy")
        before = snapshot(self.run_dir)
        with self.assertRaisesRegex(ValueError, "already deployed"):
            anvil_line.record_approval(self.project, "wo-x", "alice", override=True)
        with self.assertRaisesRegex(ValueError, "already deployed"):
            anvil_line.load_resume(self.project, "wo-x")
        self.assertEqual(snapshot(self.run_dir), before)


DEPLOY_FAILED_REFUSAL = ("the run's deploy failed and no human approval is recorded for this run; "
                         "run anvil approve first, or run the line again")


class DeployFailedResumeTests(RunDirCase):
    """S15: a failed deploy is approved first, then resumed from approved (owner ruling 2026-12-19)."""

    FAILED = {"verdict": "approved", "exit_status": "completed", "human_required": False,
              "deployment_status": "deploy_failed", "termination_reason": "run completed"}

    def approval_file(self, run_id):
        write_json(self.run_dir / anvil_line.APPROVAL_FILE,
                   {"schema": "anvil/approval@1", "run_id": run_id, "work_order_id": "wo-x"})

    def test_s15_deploy_failed_without_approval_is_refused_inv11(self):
        """S15 (R1.3, R1.5, INV-11, INV-8): phase deploy_failed, the exact refusal, runs/wo-x/ byte identical"""
        self.report(**self.FAILED)
        report = read_json(self.run_dir / "report.json")
        self.assertEqual(anvil_line.phase_of(report), "deploy_failed")
        before = snapshot(self.run_dir)
        with self.assertRaises(ValueError) as ctx:
            anvil_line.load_resume(self.project, "wo-x")
        self.assertEqual(str(ctx.exception), DEPLOY_FAILED_REFUSAL)
        self.assertEqual(snapshot(self.run_dir), before)
        self.assertFalse((self.run_dir / anvil_line.APPROVAL_FILE).exists())

    def test_s15_other_failed_deploys_keep_their_base_ref_message_inv11(self):
        """S15 (R1.3, INV-11, INV-8): only the run base accepted gets the INV-11 message; a failed deploy that
        base refused (verdict rejected or changes_requested, a killed exit, a closed human gate) keeps the
        exact base ref message, and runs/wo-x/ stays byte identical"""
        cases = {
            "rejected": ({"verdict": "rejected", "exit_status": "completed"},
                         "the run's verdict is rejected and no human approval is recorded; nothing to resume"),
            "changes_requested": ({"verdict": "changes_requested", "exit_status": "completed"},
                                  "the run's verdict is changes_requested and no human approval is recorded; "
                                  "nothing to resume"),
            "exit_not_completed": ({"verdict": "approved", "exit_status": "budget_exceeded",
                                    "termination_reason": "cap reached"},
                                   "the run ended with exit status budget_exceeded (cap reached); its record is "
                                   "runs/wo-x/report.json and there is nothing to resume"),
            "human_required": ({"verdict": "approved", "exit_status": "completed", "human_required": True},
                               "the human gate is closed and no approval is recorded; run anvil approve first"),
        }
        for name, (fields, message) in cases.items():
            with self.subTest(name):
                self.report(deployment_status="deploy_failed", **fields)
                self.assertEqual(anvil_line.phase_of(read_json(self.run_dir / "report.json")), "deploy_failed")
                before = snapshot(self.run_dir)
                with self.assertRaises(ValueError) as ctx:
                    anvil_line.load_resume(self.project, "wo-x")
                self.assertEqual(str(ctx.exception), message)
                self.assertNotEqual(str(ctx.exception), DEPLOY_FAILED_REFUSAL)
                self.assertEqual(snapshot(self.run_dir), before)
                self.assertFalse((self.run_dir / anvil_line.APPROVAL_FILE).exists())

    def test_s15_deploy_failed_with_approval_for_another_run_is_refused_inv4_inv11(self):
        """S15 (INV-4, INV-11, INV-8): an approval for run r0 does not bind run r1; resume is refused and
        runs/wo-x/ stays byte identical"""
        self.report(**self.FAILED)
        self.approval_file("r0")
        report = read_json(self.run_dir / "report.json")
        stale = read_json(self.run_dir / anvil_line.APPROVAL_FILE)
        self.assertEqual(anvil_line.phase_of(report, approval=stale), "deploy_failed")
        before = snapshot(self.run_dir)
        with self.assertRaises(ValueError) as ctx:
            anvil_line.load_resume(self.project, "wo-x")
        # the spec's "same refusal": the run is refused for want of a binding approval, whether the message
        # is the INV-11 refusal or the base ref stale approval message R1.3 keeps (S4)
        self.assertRegex(str(ctx.exception),
                         re.escape(DEPLOY_FAILED_REFUSAL) + "|approval is for a different run")
        self.assertEqual(snapshot(self.run_dir), before)

    def test_s15_approval_then_resume_from_approved_inv11(self):
        """S15 (R1.2, R1.5, INV-4, INV-11): after record_approval the run is approved and load_resume accepts it"""
        self.report(**self.FAILED)
        record = anvil_line.record_approval(self.project, "wo-x", "alice")
        self.assertEqual(record["run_id"], "r1")
        report = read_json(self.run_dir / "report.json")
        approval = read_json(self.run_dir / anvil_line.APPROVAL_FILE)
        self.assertEqual(anvil_line.phase_of(report, approval=approval), "approved")
        resumed = anvil_line.load_resume(self.project, "wo-x")
        self.assertEqual(resumed["report"]["run_id"], "r1")
        self.assertEqual(resumed["approval"]["run_id"], "r1")

    def test_s15_deployed_outranks_a_binding_approval_inv7(self):
        """S15 (R1.5, INV-7): deployed_and_healthy with a binding approval is still deployed"""
        report = dict(self.FAILED, run_id="r1", work_order_id="wo-x", deployment_status="deployed_and_healthy")
        approval = {"schema": "anvil/approval@1", "run_id": "r1", "work_order_id": "wo-x"}
        self.assertEqual(anvil_line.phase_of(report, approval=approval), "deployed")

    def test_s15_transitions_have_no_resume_from_deploy_failed_inv11(self):
        """S15 (R1.2, INV-11): TRANSITIONS has no (deploy_failed, resume) entry and next_phase refuses it"""
        self.assertNotIn(("deploy_failed", "resume"), anvil_line.TRANSITIONS)
        with self.assertRaises(ValueError):
            anvil_line.next_phase("deploy_failed", "resume")
        self.assertEqual(anvil_line.next_phase("deploy_failed", "approve"), "approved")
        self.assertEqual(anvil_line.next_phase("approved", "resume"), "running")


class ExitCodeTests(unittest.TestCase):
    def test_s6_base_ref_cases(self):
        """S6 (R1.4, INV-9): the base ref exit codes hold"""
        self.assertEqual(anvil_line.exit_code({}, False), 0)
        self.assertEqual(anvil_line.exit_code({"verdict": "approved"}, True, "waiting_info"), 4)
        self.assertEqual(anvil_line.exit_code({"verdict": "approved", "human_required": True}, True), 3)
        failed = {"verdict": "packet_ready", "steps": [{"station": "builder", "status": "failed"}]}
        self.assertEqual(anvil_line.exit_code(failed, True), 1)

    def test_s6_exit_code_by_state_is_declared_with_the_four_codes(self):
        """S6 (R1.4, INV-9): EXIT_CODE_BY_STATE is data holding exactly the codes 0, 1, 3, 4"""
        table = anvil_line.EXIT_CODE_BY_STATE
        self.assertIsInstance(table, dict)

        def ints(value):
            if isinstance(value, bool):
                return set()
            if isinstance(value, int):
                return {value}
            if isinstance(value, dict):
                return set().union(*(ints(v) for v in value.values())) if value else set()
            if isinstance(value, (list, tuple, set, frozenset)):
                return set().union(*(ints(v) for v in value)) if value else set()
            return set()
        self.assertEqual(ints(table), CODES)

    def test_s6_exit_code_agrees_on_every_generated_state(self):
        """S6 (INV-9): over every state the seeded sequences reach, exit_code equals the base ref value"""
        for seed in SEEDS:
            for sequence in generate_sequences(seed):
                model = Oracle()
                for event, args in sequence:
                    if model.legal(event, args):
                        model.apply(event, args)
                    if model.report is not None:
                        self.assertEqual(anvil_line.exit_code(model.report, True, model.wo_status),
                                         oracle_exit_code(model.report, True, model.wo_status), (seed, sequence))


class LifecyclePropertyTests(unittest.TestCase):
    def test_s7_generation_is_deterministic(self):
        """S7 (R3.2): two generations in one process are byte identical for every seed, and seeds differ"""
        self.assertGreaterEqual(len(SEEDS), 8)
        self.assertTrue(all(isinstance(seed, int) for seed in SEEDS))
        prints = []
        for seed in SEEDS:
            first, second = fingerprint(generate_sequences(seed)), fingerprint(generate_sequences(seed))
            self.assertEqual(first, second, f"seed {seed}")
            prints.append(first)
        self.assertEqual(len(set(prints)), len(SEEDS))

    def test_s7_sequence_shape_and_illegal_share(self):
        """S7 (R3.3): 50 sequences of length 1 to 12 per seed, at least a third with an illegal pair"""
        for seed in SEEDS:
            sequences = generate_sequences(seed)
            self.assertGreaterEqual(len(sequences), 50)
            for sequence in sequences:
                self.assertTrue(1 <= len(sequence) <= 12)
                for event, _ in sequence:
                    self.assertIn(event, EVENTS)
            illegal = sum(1 for s in sequences if has_illegal_pair(s))
            self.assertGreaterEqual(illegal * 3, len(sequences), f"seed {seed}: {illegal} with an illegal pair")
        every_event = {event for seed in SEEDS for s in generate_sequences(seed) for event, _ in s}
        self.assertEqual(every_event, set(EVENTS))

    def test_s7_lifecycle_sequences_hold_inv4_to_inv9(self):
        """S7 (R3.3, INV-4, INV-5, INV-6, INV-7, INV-8, INV-9, INV-11): every legal event succeeds and reaches its
        phase, every illegal one raises ValueError and changes nothing, for every seeded sequence"""
        failures = []
        for seed in SEEDS:
            for sequence in generate_sequences(seed):
                found = check_sequence(sequence)
                if found is None:
                    continue
                minimal = minimal_counterexample(sequence, found[0])
                detail = check_sequence(minimal)
                failures.append((found[0], seed, len(sequence), minimal, detail[1] if detail else found[1]))
                if len(failures) >= 5:
                    break
            if len(failures) >= 5:
                break
        self.assertEqual(failures, [], "counterexamples (INV id, seed, original length, minimal sequence, "
                                       "what broke); record each in COUNTEREXAMPLES before any fix")


class RunPropertyTests(RunChecks):
    def test_s8_seeded_run_sequences_hold_inv1_inv2_inv3_inv10(self):
        """S8 (R3.4, INV-1, INV-2, INV-3, INV-10): every seeded scripted run leaves a complete record"""
        for seed in SEEDS:
            for plan in draw_run_plans(seed):
                with self.subTest(seed=seed, plan=plan), tempfile.TemporaryDirectory() as tmp:
                    self.assert_run_invariants(plan, *scripted_run(tmp, plan))

    def test_s8_run_plans_cover_every_outcome(self):
        """S8 (R3.4): across SEEDS the run plans draw every station outcome R3.4 lists"""
        drawn = set()
        for seed in SEEDS:
            plans = draw_run_plans(seed)
            self.assertGreaterEqual(len(plans), 3)
            self.assertEqual(plans, draw_run_plans(seed))
            for plan in plans:
                drawn |= plan_kinds(plan)
        self.assertEqual(drawn, RUN_OUTCOME_KINDS)

    def test_s8_builder_budget_death(self):
        """S8 (INV-1, INV-2, INV-10): a builder dying at the token cap leaves budget_exceeded, the rest not_run"""
        plan = {"intake": "accepted", "station": "builder", "outcome": "budget", "checks_fail": False}
        with tempfile.TemporaryDirectory() as tmp:
            report, runtime, wo_final, wo_after = scripted_run(tmp, plan)
            self.assert_run_invariants(plan, report, runtime, wo_final, wo_after)
            self.assertEqual(report["exit_status"], "budget_exceeded")
            order = sdlc_order()
            after = order[order.index("builder") + 1:]
            self.assertEqual({s["station"]: s["status"] for s in report["steps"] if s["station"] in after},
                             {sid: "not_run" for sid in after})

    def test_s9_classification_frozen_after_filing(self):
        """S9 (R3.4, INV-3): intake sets risk and surfaces once; the filed classification never changes"""
        plan = {"intake": "accepted_risk", "station": "builder", "outcome": "executed", "checks_fail": False}
        with tempfile.TemporaryDirectory() as tmp:
            report, runtime, wo_final, wo_after = scripted_run(tmp, plan)
            self.assertEqual(wo_final["kind"], "feature")
            self.assertEqual(wo_final["title"], FILED["title"])
            self.assertEqual(wo_final["source"], "github-issue")
            self.assertEqual(wo_final["description"], FILED["description"])
            self.assertEqual(wo_final["risk_hints"], [])
            self.assertEqual(wo_final["risk"], "medium")
            self.assertEqual(wo_final["surfaces"], ["data"])
            self.assertIsNotNone(wo_after, "no station ran after intake")
            self.assert_run_invariants(plan, report, runtime, wo_final, wo_after)


class VocabularyTests(unittest.TestCase):
    def test_s10_step_statuses_and_ran_statuses(self):
        """S10 (R2.1, INV-10): STEP_STATUSES holds the thirteen statuses, RAN_STATUSES the ones that ran"""
        self.assertIsInstance(anvil_pipeline.STEP_STATUSES, frozenset)
        self.assertEqual(set(anvil_pipeline.STEP_STATUSES), STEP_STATUSES)
        self.assertEqual(set(anvil_pipeline.RAN_STATUSES),
                         STEP_STATUSES.difference({"not_run", "skipped", "routed_out"}))

    def test_s10_topological_order_unchanged(self):
        """S10 (R2.3): load_pipeline on sdlc-default flattens its stages in file order, as at the base ref"""
        data = json.loads((ROOT / "pipelines" / "sdlc-default.json").read_text(encoding="utf-8"))
        stages = data if isinstance(data, list) else data.get("stages", [])
        flat = []
        for stage in stages:
            flat.extend([stage["station"]] if "station" in stage else stage["parallel"])
        self.assertEqual(sdlc_order(), flat)
        with self.assertRaisesRegex(ValueError, "Duplicate station"):
            anvil_pipeline.Pipeline("x", [{"station": "a"}, {"station": "a"}]).validate()


class ShrinkTests(unittest.TestCase):
    SEQUENCE = ["start", "exit", "approve", "resume", "deploy_fail", "start"]

    def test_s11_shrinker_finds_the_minimal_sequence(self):
        """S11 (R4.3): the shrinker reduces to [approve, deploy_fail], deterministically"""
        def fails(seq):
            return "approve" in seq and "deploy_fail" in seq
        self.assertEqual(shrink(self.SEQUENCE, fails), ["approve", "deploy_fail"])
        self.assertEqual(shrink(self.SEQUENCE, fails), shrink(list(self.SEQUENCE), fails))
        self.assertEqual(self.SEQUENCE, ["start", "exit", "approve", "resume", "deploy_fail", "start"])

    def test_s11_replay_every_recorded_counterexample(self):
        """S11 (R4.1): every COUNTEREXAMPLES entry replays with its invariant holding"""
        for inv, seed, length, minimal, what in COUNTEREXAMPLES:
            with self.subTest(inv=inv, seed=seed):
                self.assertEqual(check_sequence([tuple(item) for item in minimal]), None, what)

    def test_s12_counterexample_records_are_well_formed(self):
        """S12 (R4.1, R4.2, R4.5): each entry names a catalog INV id, a seed of SEEDS, a length and a minimal sequence"""
        self.assertIsInstance(COUNTEREXAMPLES, tuple)
        catalog = catalog_ids()
        for entry in COUNTEREXAMPLES:
            inv, seed, length, minimal, what = entry
            # R4.1: only an id of the catalog, never a requirement id such as R1.2
            self.assertRegex(inv, r"^INV-\d+$")
            self.assertIn(inv, catalog)
            self.assertIn(seed, SEEDS)
            self.assertTrue(1 <= len(minimal) <= length)
            for event, args in minimal:
                self.assertIn(event, EVENTS)
                self.assertIsInstance(args, dict)
            self.assertTrue(str(what).strip())

    def test_s12_seed_11_deploy_failed_resume_carries_inv11(self):
        """S12 (R4.1, INV-11): the seed 11 entry [start, deploy_fail, resume] is labelled INV-11, and it is
        the label check_sequence gives that sequence's broken rule"""
        minimal = [("start", {}), ("deploy_fail", {"deployment_status": "deploy_failed"}), ("resume", {})]
        entries = [e for e in COUNTEREXAMPLES if e[1] == 11 and [tuple(x) for x in e[3]] == minimal]
        self.assertEqual(len(entries), 1, "the seed 11 counterexample is recorded once")
        self.assertEqual(entries[0][0], "INV-11")
        model = Oracle()
        for event, args in minimal[:2]:
            model.apply(event, args)
        self.assertFalse(model.legal("resume", {}))
        self.assertEqual(phase_violation_label("resume", model.phase, model), "INV-11")

    def test_s12_expected_failures_name_an_inv_and_a_file_outside_the_write_set(self):
        """S12 (R4.4): any expectedFailure names an INV id and a file outside the write set in its docstring"""
        loader = unittest.TestLoader()
        suite = loader.loadTestsFromModule(sys.modules[__name__])
        for case in _flatten(suite):
            method = getattr(case, case._testMethodName)
            if getattr(method, "__unittest_expecting_failure__", False):
                doc = method.__doc__ or ""
                self.assertRegex(doc, r"INV-\d+", case.id())
                paths = set(re.findall(r"[\w./]+\.py", doc))
                self.assertTrue(paths.difference(WRITE_SET), f"{case.id()} names no file outside the write set")


def catalog_ids():
    """Every INV id stated in the Invariant catalog section of the spec."""
    text = SPEC.read_text(encoding="utf-8")
    catalog = text.split("## Invariant catalog", 1)[1].split("\n## ", 1)[0]
    return set(re.findall(r"^- (INV-\d+)", catalog, flags=re.M))


def _flatten(suite):
    for item in suite:
        if isinstance(item, unittest.TestSuite):
            yield from _flatten(item)
        else:
            yield item


class SuiteTests(unittest.TestCase):
    def test_s13_every_catalog_invariant_is_named_by_a_test(self):
        """S13 (R3.5, R5.1): every INV id of the spec catalog appears in a test method name or docstring"""
        text = SPEC.read_text(encoding="utf-8")
        ids = sorted(catalog_ids())
        # the catalog holds exactly INV-1 to INV-11 (owner ruling 2026-12-19 added INV-11); ids are never
        # reused, so a new invariant is added here on purpose, never silently
        self.assertEqual(set(ids), set(f"INV-{n}" for n in range(1, 12)), ids)
        self.assertIn("## Invariants", text)
        named = []
        for case in _flatten(unittest.TestLoader().loadTestsFromModule(sys.modules[__name__])):
            method = getattr(case, case._testMethodName)
            named.append(case._testMethodName + " " + (method.__doc__ or ""))
        blob = "\n".join(named)
        for inv in ids:
            number = inv.split("-")[1]
            spelled = re.search(rf"INV-{number}(?!\d)", blob) or re.search(rf"inv{number}(?!\d)", blob)
            self.assertTrue(spelled, f"{inv} is named by no test")

    def test_s14_stdlib_only(self):
        """S14 (R3.1): pyproject dependencies stay empty and this file imports only stdlib, anvil and tests"""
        project = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertEqual(project.get("project", {}).get("dependencies", []), [])
        tree = ast.parse(Path(__file__).read_text(encoding="utf-8"))
        allowed = set(sys.stdlib_module_names) | {"anvil", "tests"}
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                names = [node.module or ""]
            else:
                continue
            for name in names:
                self.assertIn(name.split(".")[0], allowed, name)

    def test_s14_seed_discipline_in_source(self):
        """S14 (R3.2): no module level random function, clock or os.urandom chooses anything here"""
        tree = ast.parse(Path(__file__).read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
                if node.value.id == "random":
                    self.assertEqual(node.attr, "Random", f"random.{node.attr} used")
                self.assertNotIn((node.value.id, node.attr), {("os", "urandom"), ("time", "time")})

    def test_s14_no_dash_punctuation(self):
        """S14 (R3.6): no em dash, en dash or spaced hyphen in this file"""
        text = Path(__file__).read_text(encoding="utf-8")
        for mark in ("\u2014", "\u2013", " " + "-" + " "):
            self.assertNotIn(mark, text, repr(mark))

    def test_s14_write_set_and_existing_tests_untouched(self):
        """S14 (R6.1, R6.2): from the merge base, only the write set and runs/ change, no test is modified"""
        if os.environ.get("ANVIL_WORK_ORDER_ID") != WORK_ORDER_ID:
            self.skipTest("tree evidence of wo-gh-58 is asserted only in that order's run")

        def git(*args):
            return subprocess.run(["git", *args], cwd=str(ROOT), capture_output=True, text=True, timeout=30)

        try:
            base = ""
            for main_ref in ("origin/main", "main"):
                found = git("merge-base", "HEAD", main_ref)
                if found.returncode == 0 and found.stdout.strip():
                    base = found.stdout.strip()
                    break
            if not base and git("cat-file", "-e", SPEC_MERGE_BASE + "^{commit}").returncode == 0:
                base = SPEC_MERGE_BASE
            if not base:
                self.skipTest("no factory main ref in this checkout")
            changed = git("diff", "--name-only", base)
            untracked = git("ls-files", "--others", "--exclude-standard")
            modified_tests = git("diff", "--name-status", "--diff-filter=MD", base, "--", "tests")
        except (OSError, subprocess.TimeoutExpired):
            self.skipTest("git is not available")
        self.assertEqual(changed.returncode, 0, changed.stderr)
        paths = set(changed.stdout.split()) | set(untracked.stdout.split())
        # runs/ is the line's own run record; status/ is the status page the runner regenerates on every
        # run (generate_status_page) and the line commits with it. Neither is a station edit.
        outside = sorted(p for p in paths if p not in WRITE_SET and not p.startswith(("runs/", "status/")))
        self.assertEqual(outside, [], "paths outside the allowed write set")
        self.assertEqual(modified_tests.stdout.strip(), "", "existing test files modified or deleted")


if __name__ == "__main__":
    unittest.main()
