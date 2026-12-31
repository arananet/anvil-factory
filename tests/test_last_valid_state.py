"""Decision 0021: the last valid state is where work restarts and what a run delivers.

The browser is replaced by a deterministic replay of the served file, so the
sequence of run 24 (pass, break, pass, break, lost dispatch) is reproduced
exactly and without a model.
"""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from anvil import iteration, journey
from anvil.checkpoint import Builds, outcome_score
from anvil.executor import CommandExecutor, ExecutorError, infrastructure_failure
from anvil.telemetry import budget_reason, precall_decision, summarize_steps
from test_interaction_gate import scenario
from test_station_artifact_contract import Harness, healthy_plan, reviewers_run, steps_of

WO = "wo-game"
HAS_PIL = importlib.util.find_spec("PIL") is not None

# Each dispatch of a scripted station consumes one entry of script.json.
SCRIPTED = '''
script_file = Path(sys.argv[2]).parent / "script.json"
script = json.loads(script_file.read_text())
number = sum(line == station for line in (script_file.parent / "calls.log").read_text().split())
moves = script.get(station, [])
move = moves[min(number, len(moves)) - 1] if moves else {}
text = packet.read_text()
import os
if station == "builder":
    page = project_root / "site/index.html"
    (script_file.parent / f"start-{number}.html").write_text(page.read_text() if page.exists() else "")
    (script_file.parent / f"packet-{number}.md").write_text(text)
if "page" in move:
    page.parent.mkdir(exist_ok=True)
    page.write_text(move["page"])
for name, content in move.get("files", {}).items():
    (project_root / name).write_text(content)
if station == "builder":
    (run_dir / "builder.output.md").write_text("report of dispatch %d" % number)
    for line in text.splitlines():
        if line.startswith("Inspection inputs: "):
            data = json.loads(line.split(": ", 1)[1])
            for key in ("frames", "references"):
                data[key] = {p: "seen" for p in data[key]}
            checks = {k: dict(status="pass", evidence="seen", frame=next(iter(data["frames"]))) for k in data.get("checks", {})}
            data.update(gaps=[], changes=["changed the page"], remaining=move.get("remaining", []), checks=checks)
            (run_dir / "builder.inspection.json").write_text(json.dumps(data))
if station.startswith("reviewer") and "verdict" in move:
    (run_dir / (station + ".review.json")).write_text(json.dumps(
        dict(station=station, verdict=move["verdict"], findings=["The trail is unreadable"])))
for line in text.splitlines():
    if line.startswith("Required interaction artifacts: "):
        review = run_dir / (station + ".review.json")
        data = json.loads(review.read_text())
        rubric = ["composition and hierarchy", "palette and contrast", "texture", "detail", "lighting",
                  "visual consistency", "responsive layout", "controls", "pacing", "usability"]
        data["evidence"] = [dict(path=p, observation="Observed " + p, scores=dict.fromkeys(rubric, 9))
                            for p in json.loads(line.split(": ", 1)[1])]
        if station != "reviewer-tests":
            for key in ("quality", "compliance"):
                data[key] = dict(verdict="pass", findings=["Reached the trail"])
        review.write_text(json.dumps(data))
if "sidecar" in move:
    Path(os.environ["ANVIL_USAGE_PATH"]).write_text(json.dumps(dict(schema="anvil/usage@1", **move["sidecar"])))
if move.get("exit"):
    review = run_dir / (station + ".review.json")
    review.unlink(missing_ok=True)
    sys.stderr.write(move.get("stderr", "lost"))
    sys.exit(move["exit"])
'''

LOST = dict(exit=1, sidecar=dict(attempts=[dict(status="failed")],
                                 failure=dict(kind="infrastructure", reason="provider connection reset")))


def replay(project, directory, serving, plan, explorer=None):
    """Pass or fail on the served content, leaving the frames a real replay leaves."""
    from PIL import Image
    directory.mkdir()
    page = (Path(project) / "site/index.html").read_text()
    Image.new("RGB", (40, 80), "white").save(directory / "phone-changed.png")
    if "broken" in page:
        raise ValueError("Timeout waiting for #completion-inscription")
    states = [dict(phase=p, frame="phone-changed.png") for p in journey.PHASES]
    traces = [dict(viewport=[40, 80], states=states)]
    (directory / "trace.json").write_text(json.dumps(traces))
    Image.new("RGB", (40, 80), "white").save(directory / "overview.png")
    return dict(success=True, captures=[]), traces


@unittest.skipUnless(HAS_PIL, "needs the visual extra")
class LastValidState(unittest.TestCase):
    def line(self, script, limit=6, policy=None, grade=None, config=None):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        plan = healthy_plan()
        from anvil.craft import CRITERIA, FACETS
        facets = {k: dict(component="grove", observation="bamboo", implementation="draw", check="visible")
                  for k in FACETS}
        options = [dict(name=n, tradeoff="speed", validation="measure", scores=dict.fromkeys(CRITERIA, v))
                   for n, v in (("canvas", 4), ("svg", 3))]
        plan["spec-writer"] = {"files": {"craft.json": json.dumps(dict(sources={"spec": facets}, approaches=options))}}
        plan["test-writer"] = {"project_files": {f"tests/{WO}.journey.json": json.dumps(scenario())}}
        h = Harness(tmp.name, plan)
        fake = h.plan_dir / "fake.py"
        fake.write_text(fake.read_text() + SCRIPTED)
        (h.plan_dir / "script.json").write_text(json.dumps(script))
        cfg = dict({"servable": {"static_root": "site"}, "builder_attempts": {WO: limit}}, **(config or {}))
        (h.proj / "anvil.yaml").write_text(json.dumps(cfg))
        env = {}
        if policy is not None:
            root = Path(tmp.name) / "control"
            root.mkdir()
            (root / "probe").write_text("#!/bin/sh\necho ok\n")
            (root / "probe").chmod(0o700)
            fees = dict.fromkeys(["intake", "spec-writer", "test-writer", "builder", "reviewer-spec",
                                  "reviewer-security", "reviewer-tests", "reviewer-architecture",
                                  "reviewer-design", "reviewer-ux"], 1)
            (root / f"{WO}.json").write_text(json.dumps(dict(
                dict(probe="probe", anchor="forest", builder_attempts=limit, cap_cents=200,
                     examples=[dict(input="a", expected="ok\n")], holdouts=[dict(input="b", expected="ok\n")],
                     fixed_fee_cents=fees, station_cents=dict.fromkeys(fees, 20),
                     visual=dict(free=True)), **policy)))
            env["ANVIL_POLICY_DIR"] = str(root)
        with patch.dict(os.environ, env), patch("anvil.journey.capture", replay), \
                patch("anvil.craft.check_fixes", lambda *a: None), \
                patch("anvil.outcomes.grade_states", grade or (lambda *a: {})):
            _, report = h.run(WO, description="Product type: game", surfaces=["ui"])
        return h, report

    def page(self, h):
        return (h.proj / "site/index.html").read_text()

    def start(self, h, number):
        return (h.plan_dir / f"start-{number}.html").read_text()

    def test_run_24_restarts_from_the_valid_build_and_delivers_it(self):
        h, report = self.line({"builder": [
            dict(page="v1"), dict(page="v2 broken"), dict(page="v3", remaining=["darker trail"]),
            dict(page="v4 broken", files={"stray.js": "x"})]})
        self.assertEqual(h.calls().count("builder"), 4)
        self.assertEqual(self.start(h, 3), "v1", "attempt 3 starts from the last build that passed")
        self.assertIn("completion-inscription", (h.plan_dir / "packet-3.md").read_text())
        self.assertEqual(self.page(h), "v3")
        self.assertFalse((h.proj / "stray.js").exists())
        self.assertEqual((h.proj / "runs" / WO / "builder.output.md").read_text(), "report of dispatch 3")
        restored = steps_of(report, "build-restored")[0]
        self.assertEqual(restored["restored_attempt"], 3)
        self.assertTrue(journey.verify_evidence(h.proj / "runs" / WO, restored["interaction_gate"]))
        self.assertEqual(steps_of(report, "builder")[1]["discarded"]["restored_attempt"], 1)
        self.assertEqual(steps_of(report, "checks-gate")[0]["gate_verdict"], "pass")
        self.assertTrue(reviewers_run(h))
        packet = (h.proj / "runs" / WO / "reviewer-ux.packet.md").read_text()
        self.assertIn(restored["interaction_gate"]["trace"], packet)

    def test_a_lost_builder_is_dispatched_once_more_then_the_best_build_goes_on(self):
        h, report = self.line({"builder": [dict(page="v1"), LOST, LOST]})
        self.assertEqual(h.calls().count("builder"), 3)
        self.assertEqual(self.page(h), "v1")
        self.assertTrue(steps_of(report, "builder")[1]["infrastructure_redispatch"])
        self.assertIn("provider connection reset", steps_of(report, "build-restored")[0]["reason"])
        self.assertTrue(reviewers_run(h))

    def test_a_dispatch_recovered_by_the_second_try_changes_nothing_else(self):
        h, report = self.line({"builder": [dict(LOST, page="half written"), dict(page="v1"), dict(page="v2")]})
        self.assertEqual(self.start(h, 2), "", "partial work of a lost dispatch is not kept")
        self.assertEqual(self.page(h), "v2")
        self.assertFalse(steps_of(report, "build-restored"))
        self.assertEqual(report["exit_status"], "completed")

    def test_without_a_valid_build_the_run_still_stops(self):
        h, report = self.line({"builder": [LOST, LOST]})
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertIn("provider connection reset", report["termination_reason"])
        self.assertFalse(reviewers_run(h))

    def test_a_station_failure_is_not_called_infrastructure(self):
        h, report = self.line({"builder": [dict(page="v1"), dict(exit=1, stderr="Unsafe output path")]})
        self.assertEqual(h.calls().count("builder"), 2)
        self.assertNotIn("infrastructure_failure", steps_of(report, "builder")[1])
        self.assertIn("Unsafe output path", steps_of(report, "build-restored")[0]["reason"])

    def test_first_pass_leaves_attempts_for_the_corrections(self):
        rework = [dict(verdict="changes_requested")]
        h, report = self.line({"builder": [dict(page=f"v{n}", remaining=["contrast"]) for n in range(1, 9)],
                               "reviewer-spec": rework})
        attempts = [s.get("attempt", 1) for s in steps_of(report, "builder") if s["status"] == "executed"]
        self.assertEqual(attempts, [1, 1, 1, 1, 2, 3])
        self.assertEqual(report["envelope"]["correction_reserve"], 2)
        self.assertEqual(report["envelope"]["first_pass_attempts"], 4)
        self.assertEqual(report["verdict"], "changes_requested")
        self.assertIn("first pass: 4 attempts, with 2 reserved", (h.plan_dir / "packet-1.md").read_text())

    def test_used_attempts_end_the_loop_without_losing_the_verdict(self):
        h, report = self.line({"builder": [dict(page="v1"), dict(page="v2")],
                               "reviewer-spec": [dict(verdict="changes_requested")]}, limit=2)
        self.assertEqual(h.calls().count("builder"), 2)
        self.assertEqual(report["verdict"], "changes_requested")
        self.assertTrue(any("attempts of this order are used" in s.get("not_reexecuted", "")
                            for s in report["steps"]))

    def test_a_correction_that_only_breaks_leaves_the_reviewed_product(self):
        h, report = self.line({"builder": [dict(page="v1"), dict(page="v2"), dict(page="v3 broken")],
                               "reviewer-spec": [dict(verdict="changes_requested")]})
        self.assertEqual(self.page(h), "v2")
        self.assertEqual(h.calls().count("builder"), 4, "the same failure twice in a row is not paid again")
        self.assertEqual(report["exit_status"], "no_progress")
        self.assertEqual(report["verdict"], "changes_requested")
        self.assertTrue(report["human_required"])
        self.assertEqual(h.calls().count("reviewer-spec"), 1, "the same product is not judged twice")

    def test_the_best_build_wins_over_the_latest(self):
        scores = {"v1": 5, "v2": 9, "v3": 6, "v4": 6, "v5": 7, "v6": 7}

        def grade(policy, directory, traces):
            score = scores[(policy.project / "site/index.html").read_text()]
            return dict(states=[dict(id="phone/changed", scores=dict(detail=score), passed=score > 8,
                                     regressions={}, feedback="denser", frame="f.png")], passed=False)

        h, report = self.line({"builder": [dict(page=f"v{n}") for n in range(1, 7)]}, policy={}, grade=grade)
        self.assertEqual(steps_of(report, "build-restored")[0]["restored_attempt"], 2)
        self.assertEqual(h.calls().count("builder"), 6,
                         "the panel accepts it and the outcome checks do not, so the reserve is used")
        self.assertEqual(self.page(h), "v2", "a correction that scores lower does not replace it")
        self.assertEqual(report["exit_status"], "no_progress")
        self.assertFalse(report["outcome"]["passed"], "a failed outcome never becomes a pass by restoring it")

    def test_a_reviewer_lost_twice_is_a_hole_in_the_panel_not_a_verdict(self):
        good = [dict(page="v1"), dict(page="v2")]
        h, report = self.line({"builder": good, "reviewer-tests": [LOST, dict(verdict="pass")]})
        self.assertEqual(report["exit_status"], "completed")
        self.assertNotIn("panel", report)
        h, report = self.line({"builder": good, "reviewer-tests": [LOST]})
        self.assertEqual(h.calls().count("reviewer-tests"), 2)
        self.assertEqual(h.calls().count("builder"), 2, "a lost reviewer never sends the product back")
        self.assertEqual(report["exit_status"], "panel_incomplete")
        self.assertTrue(report["human_required"])
        self.assertEqual(report["panel"]["lost"], [dict(station="reviewer-tests", dispatches=2,
                                                       reason="provider connection reset")])
        self.assertNotIn("reviewer-tests", [r["station"] for r in report["decision"]["approver"]["reviews_counted"]])
        self.assertTrue(any("panel is incomplete" in w for w in report["warnings"]))

    def test_an_answer_cut_at_its_limit_is_named_and_not_paid_again(self):
        cut = dict(exit=1, sidecar=dict(attempts=[dict(status="failed")], failure=dict(
            kind="output_limit", reason="the answer reached the limit of 1536 output tokens")))
        h, report = self.line({"builder": [dict(page="v1"), dict(page="v2")], "reviewer-tests": [cut]})
        self.assertEqual(h.calls().count("reviewer-tests"), 1, "the same request gets the same cut")
        self.assertEqual(report["exit_status"], "panel_incomplete")
        self.assertIn("1536 output tokens", report["panel"]["lost"][0]["reason"])
        self.assertNotIn("infrastructure failure", report["decision"]["approver"].get("reason", ""))
        self.assertIn("output limit", report["next_human_action"])

    def test_reviewers_receive_what_the_controller_executed(self):
        h, report = self.line({"builder": [dict(page="v1"), dict(page="v2")]})
        run_dir = h.proj / "runs" / WO
        gate = (run_dir / "checks-gate.pre-review.output.md").read_text().strip().splitlines()[0]
        for station in ("reviewer-spec", "reviewer-tests", "reviewer-ux"):
            packet = (run_dir / f"{station}.packet.md").read_text()
            self.assertIn("## Executed evidence", packet)
            self.assertIn("    " + gate, packet)
        self.assertIn("test_gaps", (run_dir / "reviewer-tests.packet.md").read_text())
        self.assertNotIn("## Executed evidence", (h.plan_dir / "packet-1.md").read_text())

    def test_a_large_order_holds_two_attempts_per_correction(self):
        h, report = self.line({"builder": [dict(page=f"v{n}", remaining=["contrast"]) for n in range(1, 12)],
                               "reviewer-spec": [dict(verdict="changes_requested")]}, limit=9)
        attempts = [s.get("attempt", 1) for s in steps_of(report, "builder") if s["status"] == "executed"]
        self.assertEqual(attempts, [1] * 5 + [2] * 2 + [3] * 2)
        self.assertEqual(report["envelope"]["correction_reserve"], 4)

    def test_every_finding_of_a_full_panel_reaches_the_builder(self):
        from anvil.runner import FEEDBACK_FINDINGS, _SPEC_MISSING, packet_loopback_section
        note = dict(attempt=2, max_attempts=3, from_station="approver", return_to="builder", reason="r",
                    findings=[f"finding {n}." for n in range(FEEDBACK_FINDINGS + 3)])
        text = packet_loopback_section(note, "builder")
        self.assertIn("- finding 35.", text)
        self.assertIn("3 more findings", text)
        for finding in ("The specific frame is missing", "Missing touch control, spec R3"):
            self.assertIsNone(_SPEC_MISSING.search(finding))
        for finding in ("The spec is missing", "missing spec for the retry"):
            self.assertIsNotNone(_SPEC_MISSING.search(finding))

    def test_the_same_failure_is_recognised_whatever_the_page_reports(self):
        from anvil.runner import _same_failure
        one, two = (f"complete: Timeout {n}{journey.DIAGNOSIS}telemetry {t}" for n, t in ((5000, "true"), (5001, "false")))
        self.assertTrue(_same_failure(one, two))
        self.assertFalse(_same_failure(one, "changed: Timeout 5000"))

    def test_changed_evidence_is_never_recovered(self):
        real = journey.verify_evidence
        with patch("anvil.journey.verify_evidence", lambda run, gate: False):
            h, report = self.line({"builder": [dict(page="v1"), dict(page="v2")]})
        self.assertIs(journey.verify_evidence, real)
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertFalse(steps_of(report, "build-restored"))


class KeptBuilds(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / "p"
        self.root.mkdir()
        self.outside = self.root.parent / "outside.txt"
        self.outside.write_text("untouched")

    def test_restores_content_deletions_links_and_modes(self):
        (self.root / "src").mkdir()
        (self.root / "src/a.js").write_text("a")
        (self.root / "run.sh").write_text("run")
        (self.root / "run.sh").chmod(0o755)
        builds = Builds(self.root)
        before = builds.snapshot()
        (self.root / "src/a.js").unlink()
        (self.root / "src").rmdir()
        (self.root / "src").symlink_to(self.root.parent)
        (self.root / "run.sh").unlink()
        (self.root / "run.sh").symlink_to(self.outside)
        (self.root / "new/deep").mkdir(parents=True)
        (self.root / "new/deep/b.js").write_text("b")
        builds.note_changes(before)
        builds.restore(before)
        self.assertEqual(builds.snapshot(), before)
        self.assertEqual((self.root / "run.sh").stat().st_mode & 0o777, 0o755)
        self.assertFalse((self.root / "new").exists())
        self.assertEqual(self.outside.read_text(), "untouched")

    def test_only_builder_paths_are_restored(self):
        (self.root / "app.js").write_text("1")
        builds = Builds(self.root)
        before = builds.snapshot()
        (self.root / "app.js").write_text("2")
        builds.note_changes(before)
        (self.root / "review-note.md").write_text("from a reviewer")
        self.assertEqual(builds.restore(before), ["app.js"])
        self.assertTrue((self.root / "review-note.md").exists())

    def test_ignored_build_output_is_part_of_the_build(self):
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        (self.root / ".gitignore").write_text("dist\nnode_modules\n")
        for name in ("dist", "node_modules"):
            (self.root / name).mkdir()
            (self.root / name / "x.js").write_text("1")
        tree = Builds(self.root, ("dist",)).snapshot()
        self.assertIn("dist/x.js", tree)
        self.assertNotIn("node_modules/x.js", tree)

    def test_a_recovered_run_keeps_its_build(self):
        builds = Builds(self.root)
        report = self.root.parent / "builder.output.md"
        report.write_text("café")
        state = dict(gate={}, overview=self.root / "o.png", rendered=object(), delta={"b", "a"},
                     attempt_delta=set(), outcome=0)
        build = builds.keep(2, 0, builds.snapshot(), (report,), state)
        build.score = (True, 3, 7.5)
        record = json.loads(json.dumps(build.record()))
        again = Builds(self.root).adopt(record, build.tree)
        self.assertEqual((again.attempt, again.score, again.documents), (2, build.score, build.documents))
        self.assertEqual(again.state["overview"], state["overview"])

    def test_ranking(self):
        self.assertGreater(outcome_score(dict(holdouts="pass")), outcome_score(dict(observations=[dict(match=True)])))
        self.assertEqual(outcome_score(None), (False, 0, 0))
        self.assertEqual([iteration.correction_reserve(n, 2) for n in (None, 2, 3, 4, 6)], [0, 0, 1, 2, 2])


class RuntimeEvidence(unittest.TestCase):
    def execute(self, code, sidecar=None):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            script = root / "s.py"
            script.write_text("import json,os,sys\n"
                              + (f"open(os.environ['ANVIL_USAGE_PATH'],'w').write({json.dumps(sidecar)!r})\n" if sidecar else "")
                              + code)
            (root / "p.md").write_text("x")
            executor = CommandExecutor(dict(command=f"{sys.executable} {script}"))
            with self.assertRaises(ExecutorError) as caught:
                executor.execute("x", "builder", root / "p.md", root / "o.md", root)
            return caught.exception

    def test_the_end_of_a_traceback_reaches_the_report(self):
        error = self.execute("sys.stderr.write('frame\\n'*900+'ValueError: the actual cause'); sys.exit(1)")
        self.assertIn("the actual cause", str(error))
        self.assertLess(len(str(error)), 1200)
        self.assertIsNone(infrastructure_failure(error))

    def test_the_runtime_states_why_it_failed(self):
        base = dict(schema="anvil/usage@1", attempts=[])
        error = self.execute("sys.exit(1)", dict(base, failure=dict(kind="infrastructure", reason="HTTP 503")))
        self.assertEqual(infrastructure_failure(error), "HTTP 503")
        self.assertIn("HTTP 503", str(error))
        error = self.execute("sys.exit(1)", dict(base, failure=dict(kind="station", reason="empty output")))
        self.assertIsNone(infrastructure_failure(error))
        self.assertIsNone(infrastructure_failure(ExecutorError("api_error_status=401")))
        self.assertTrue(infrastructure_failure(ExecutorError("api_error_status=529")))

    def test_a_dispatch_total_measures_its_attempts(self):
        usage = dict(input_tokens=100, output_tokens=20)
        step = dict(station="builder", status="executed", executor={}, usage=usage, usage_complete=True,
                    attempts=[dict(status="failed"), dict(status="completed", reason=None)])
        found = summarize_steps([step])
        self.assertEqual((found["calls"], found["unmeasured_calls"], found["total_tokens"]), (2, 0, 120))
        self.assertIsNone(budget_reason([step], dict(require_usage=True)))
        self.assertEqual(precall_decision([step], "builder", 500, True)["decision"], "proceed")
        for gap in (dict(usage=None), dict(usage_complete=False), dict(attempts=[dict(usage=None, usage_complete=False)])):
            self.assertEqual(budget_reason([dict(step, **gap)], dict(require_usage=True)),
                             "Usage required: a previous call did not report token usage")


if __name__ == "__main__":
    unittest.main()
