"""A run stopped after its tests were written starts again at the builder. An unchanged journey counts as filed."""
import contextlib
import io
import json
import tempfile
import unittest
from unittest.mock import patch

from anvil import line
from anvil.model import WorkOrder
from anvil.pipeline import load_pipeline
from anvil.runner import run_pipeline
from anvil.stations import load_registry
from test_station_artifact_contract import ROOT, Harness, healthy_plan, reviewers_run
import test_interaction_gate


class KeepPlanTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        plan = healthy_plan()
        plan["test-writer"] = {"project_files": {"tests/test_a.py": "filed\n"}}
        plan["builder"]["project_files"] = {"product.txt": "product"}
        self.h = Harness(folder.name, plan)
        self.h.run("wo-keep")
        (self.h.plan_dir / "calls.log").unlink()

    def again(self, **changes):
        order = WorkOrder.from_dict({"id": "wo-keep", "kind": "feature", "title": "Contract test", **changes})
        registry = load_registry(ROOT / "stations")
        pipeline = load_pipeline(ROOT / "pipelines/sdlc-default.json", known_stations=set(registry.ids()))
        state, order = line.load_plan(self.h.proj, order, pipeline.topological_order())
        return run_pipeline(self.h.proj, pipeline, order, registry=registry, executor=self.h.executor, resume=state)

    def test_starts_at_the_builder_and_keeps_the_finished_work(self):
        report = self.again()
        self.assertEqual(self.h.calls()[0], "builder")
        self.assertNotIn("test-writer", self.h.calls())
        self.assertTrue(reviewers_run(self.h))
        self.assertEqual([s["station"] for s in report.steps[:4]], ["intake", "spec-writer", "test-writer", "builder"])

    def test_refuses_when_the_plan_no_longer_stands(self):
        with self.assertRaisesRegex(ValueError, "order changed"):
            self.again(title="Another product")
        (self.h.proj / "tests/test_a.py").write_text("weaker\n")
        with self.assertRaisesRegex(ValueError, "tests changed"):
            self.again()
        path = self.h.proj / "runs/wo-keep/report.json"
        report = json.loads(path.read_text())
        for step in report["steps"]:
            if step["station"] == "spec-writer":
                step["status"] = "failed"
        path.write_text(json.dumps(report))
        with self.assertRaisesRegex(ValueError, "spec-writer did not finish"):
            self.again()
        self.assertEqual(self.h.calls(), [])

    def test_the_command_offers_it(self):
        from anvil.cli import main
        out = io.StringIO()
        with contextlib.redirect_stdout(out), self.assertRaises(SystemExit):
            main(["run", "--help"])
        self.assertIn("--keep-plan", out.getvalue())


class UnchangedJourneyTests(unittest.TestCase):
    def test_a_journey_its_author_left_alone_is_accepted(self):
        gate = test_interaction_gate.InteractionGate()
        self.addCleanup(gate.doCleanups)
        original = Harness.__init__

        def filed_before(h, tmp, plan):
            original(h, tmp, plan)
            for name, text in plan["test-writer"]["project_files"].items():
                (h.proj / name).parent.mkdir(exist_ok=True)
                (h.proj / name).write_text(text)
        with patch.object(Harness, "__init__", filed_before), \
                patch("anvil.capture.capture_breakpoints", return_value={"success": True, "captures": []}):
            h, report = gate.execute()
        self.assertIn("builder", h.calls())


if __name__ == "__main__":
    unittest.main()
