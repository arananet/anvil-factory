"""Quality without supervision: the rules every project gets (decision 0022).

The scores are the real ones of Umbral run 53055190116: no attempt reached the
required 8, the panel approved it, and the owner said it looked nothing like
the reference.
"""
import contextlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from anvil import cli, craft, line, standard  # noqa: E402
from anvil.model import WorkOrder  # noqa: E402
import test_last_valid_state as lvs  # noqa: E402

try:
    from PIL import Image
except ImportError:
    Image = None
RUN27 = json.loads((Path(__file__).parent / "fixtures/umbral_run27_scores.json").read_text())


def record(states):
    return dict(observations=[dict(visual=dict(states=states), match=False)])


def order(**data):
    return WorkOrder.from_dict(dict(dict(id="wo-x", kind="feature", title="t"), **data))


class Stall(unittest.TestCase):
    def test_run_27_changes_approach_at_the_fifth_grade_and_ends_at_the_sixth(self):
        history = [record(s) for s in RUN27["attempts"]]
        self.assertEqual([standard.stalled(history[:n]) for n in range(1, 7)], [0, 0, 0, 1, 2, 3])

    def test_real_progress_is_never_a_stall(self):
        history = [record([dict(frame="f", scores=dict(a=n, b=9))]) for n in (3, 4, 5, 6, 7)]
        self.assertEqual(standard.stalled(history), 0)
        self.assertEqual(standard.stalled([dict(observations=[])] * 5), 0, "ungraded attempts say nothing")


@unittest.skipUnless(Image, "visual extra unavailable")
class Agreement(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        Image.new("RGB", (40, 80), "#2a5560").save(self.root / "teal.png")
        Image.new("RGB", (40, 80), "#777777").save(self.root / "grey.png")

    def found(self, text, image="teal.png", **data):
        return standard.filing_conflicts(self.root, order(description=text, **data), [image])

    def test_contradiction_is_found_for_free_in_any_language(self):
        for text in ("Black, white and greys only", "strictly monochrome", "no colour anywhere",
                     "solo en blanco y negro", "estilo monocromo, sin color"):
            self.assertTrue(self.found(text), text)
            self.assertFalse(self.found(text, "grey.png"), text)
        for text in ("a calm teal forest", "not monochrome", "black text on white"):
            self.assertFalse(self.found(text), text)

    def test_the_spec_counts_and_a_recorded_ruling_is_not_asked_again(self):
        (self.root / "spec.md").write_text("R2. Strictly monochrome.")
        self.assertTrue(self.found("", spec_path="spec.md"))
        self.assertFalse(self.found("monochrome", reference_authority="reference"))
        with self.assertRaisesRegex(ValueError, "reference_authority"):
            standard.require_agreement(self.root, order(description="monochrome"), ["teal.png"])
        with self.assertRaises(ValueError):
            order(reference_authority="nobody")

    def test_the_reference_rules_unless_a_check_forbids_it(self):
        (self.root / "check.mjs").write_text("x")
        item = dict(trait="language", reference="Spanish", brief="English", enforced_by="")
        self.assertEqual(standard.blocked(self.root, order(), [item]), [])
        self.assertIn("The reference rules", standard.ruling(order(), [item]))
        self.assertIn("The brief rules", standard.ruling(order(reference_authority="brief"), [item]))
        held = dict(item, enforced_by="check.mjs")
        self.assertEqual(standard.blocked(self.root, order(), [held]), [held])
        self.assertEqual(standard.blocked(self.root, order(reference_authority="brief"), [held]), [])
        self.assertEqual(standard.blocked(self.root, order(), [dict(item, enforced_by="../../etc/passwd")]), [])

    def test_the_planner_must_answer_when_there_is_a_reference(self):
        self.assertIn("conflicts", craft.instructions("wo", {"a.png": "x"}, {}))
        self.assertEqual(standard.read_conflicts({}, {}), [])
        for bad in ({}, dict(conflicts="none"), dict(conflicts=[dict(trait="x")])):
            with self.assertRaises(ValueError):
                standard.read_conflicts(bad, {"a.png": "x"})


@unittest.skipUnless(Image, "visual extra unavailable")
class Screens(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        run = self.root / "runs/wo-x"
        (run / "journey-1").mkdir(parents=True)
        for name, colour in (("a.png", "#204050"), ("b.png", "#d0d8d0")):
            Image.new("RGB", (39, 84), colour).save(run / "journey-1" / name)
        (run / "journey-1/trace.json").write_text(json.dumps([dict(viewport=[39, 84], states=[
            dict(phase="entry", frame="a.png"), dict(phase="changed", frame="b.png")])]))
        self.trace = "runs/wo-x/journey-1/trace.json"
        self.report = dict(run_id="r1", quality=dict(trace=self.trace, attempt=1, minimum=8),
                           outcome=dict(attempts=[record(RUN27["attempts"][-1])]))
        (run / "report.json").write_text(json.dumps(self.report))

    def run_cli(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            return cli.main([str(a) for a in args]), out.getvalue()

    def test_sheet_shows_reference_and_every_screen(self):
        frames = standard.captured(self.root, self.trace)
        self.assertEqual(list(frames), ["39x84-entry", "39x84-changed"])
        target = standard.sheet(frames, [frames["39x84-entry"]], self.root / "sheet.png")
        with Image.open(target) as image:
            self.assertGreater(image.width, 3 * 300)
        with self.assertRaises(ValueError):
            standard.captured(self.root, "../outside.json") if (self.root.parent / "outside.json").write_text("[]") else None
        (self.root.parent / "outside.json").unlink()

    def test_a_yes_becomes_the_pattern_and_later_changes_are_named(self):
        self.assertEqual(self.run_cli("quality", self.root, "wo-x", "--owner", "yes")[0], 0)
        frames = standard.captured(self.root, self.trace)
        self.assertEqual(standard.changed_since_accepted(self.root, "wo-x", frames), {})
        Image.new("RGB", (39, 84), "#a02020").save(frames["39x84-changed"])
        self.assertEqual(list(standard.changed_since_accepted(self.root, "wo-x", frames)), ["39x84-changed"])

    def test_the_rejected_game_is_a_permanent_case(self):
        code, text = self.run_cli("quality", self.root, "wo-x", "--owner", "no", "--note", "not like the reference")
        self.assertEqual(code, 0, text)
        self.assertFalse((self.root / "quality/accepted").exists(), "a no never becomes the pattern")
        code, text = self.run_cli("quality-cases", self.root)
        self.assertEqual((code, json.loads(text)["true_negative"]), (0, 1))
        lenient = standard.check_cases(self.root / "quality/cases", lambda case: [dict(scores=dict(a=9))])
        self.assertEqual(lenient["false_positive"], 1, "a judge that now accepts it raises the alarm")
        self.assertEqual(lenient["disagreements"][0]["id"], "r1")


@unittest.skipUnless(Image, "visual extra unavailable")
class Verdict(unittest.TestCase):
    line = lvs.LastValidState.line

    def graded(self, scores):
        def grade(policy, directory, traces):
            value = scores[min(len(policy.history), len(scores)) - 1]
            ok = value >= 8
            return dict(states=[dict(id="phone/changed", scores=dict(detail=value), passed=ok, regressions={},
                                     feedback="denser canopy", frame="f.png")], passed=ok)
        return grade

    def test_a_panel_pass_never_covers_a_failed_grade(self):
        h, report = self.line({"builder": [dict(page=f"v{n}") for n in range(1, 5)]}, limit=2, policy={},
                              grade=self.graded([5, 6]))
        self.assertEqual({r["verdict"] for r in report["decision"]["approver"]["reviews_counted"]}, {"pass"})
        self.assertEqual(report["verdict"], "below_reference")
        self.assertEqual(report["exit_status"], "below_reference")
        self.assertEqual(report["quality"]["lowest"], 6)
        self.assertEqual(report["quality"]["worst"][0]["missing"], "denser canopy")
        self.assertTrue(report["human_required"])
        self.assertEqual(line.exit_code(report, True), line.EXIT_NOT_APPROVED)
        self.assertIn("below_reference", line.APPROVABLE_WITH_OVERRIDE)

    def test_a_hidden_failure_is_not_blamed_on_the_scores(self):
        record_ = dict(record([dict(frame="f", scores=dict(a=9))]), holdouts="fail")
        policy = SimpleNamespace(history=[record_], visual=dict(minimum=8), anchor="x", passed=False,
                                 judged=lambda: record_)
        result = standard.assess(order(), policy, True, True)
        self.assertEqual(result["status"], "below_reference")
        self.assertIn("hidden scenarios", standard.describe(result))

    def test_a_passed_grade_is_approved(self):
        h, report = self.line({"builder": [dict(page="v1"), dict(page="v2")]}, policy={}, grade=self.graded([7, 9]))
        self.assertEqual((report["verdict"], report["quality"]["status"]), ("approved", "met"))

    def test_the_builder_is_told_to_change_approach_once(self):
        h, report = self.line({"builder": [dict(page=f"v{n}") for n in range(1, 8)]}, limit=8, policy={},
                              grade=self.graded([6, 6, 6, 6, 6, 6]))
        told = ["## Change of approach" in (h.plan_dir / f"packet-{n}.md").read_text() for n in range(1, 5)]
        self.assertEqual(told, [False, False, False, True])
        self.assertIn("svg", (h.plan_dir / "packet-4.md").read_text().split("## Change of approach")[1][:600])
        self.assertEqual(h.calls().count("builder"), 4)
        self.assertEqual(h.calls().count("reviewer-ux"), 0, "no panel is paid for a build below its reference")
        self.assertEqual(report["verdict"], "below_reference")

    def test_without_a_grader_the_report_says_so_and_a_person_looks(self):
        h, report = self.line({"builder": [dict(page="v1"), dict(page="v2")]})
        self.assertEqual(report["verdict"], "approved")
        self.assertEqual(report["quality"]["status"], "not_measured")
        self.assertTrue(report["human_required"])
        self.assertEqual(standard.assess(order(), None, False, True)["status"], "not_applicable")
        self.assertEqual(standard.assess(order(surfaces=["ui"]), None, False, True)["status"], "not_measured",
                         "a desktop program is not approved in silence either")


if __name__ == "__main__":
    unittest.main()
