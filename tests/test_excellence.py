import json
from pathlib import Path
import tempfile
import unittest

from anvil.excellence import prepare


class Factory(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.project = self.root / "project"
        self.control = self.root / "control"
        self.control.mkdir()
        self.ref = dict(tags=["sku"], source="catalog v1", domain="service", standard="uppercase",
                        architecture="pure function", criteria=["preserve zeros"],
                        examples=[dict(input="a", expected="A")], holdouts=[dict(input="secret", expected="SECRET")])
        self.cfg = dict(references=[self.ref], policy={})

    def file(self):
        (self.control / "factory.json").write_text(json.dumps(self.cfg))
        return prepare(self.project, self.control, "wo-test", "normalize SKU")

    def test_enrich(self):
        result = self.file()
        self.assertNotIn("secret", Path(result["work_order"]).read_text())
        self.assertIn("secret", (self.control / "wo-test.json").read_text())
        self.assertEqual(result["spec"]["domain"], "service")
        with self.assertRaises(FileExistsError):
            self.file()

    def test_ambiguity(self):
        self.cfg["references"].append(dict(self.ref, domain="migration"))
        with self.assertRaisesRegex(ValueError, "Clarify"):
            self.file()

    def test_visual_and_calibration(self):
        from anvil.excellence import visual_review, calibration
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("visual extra unavailable")
        self.project.mkdir()
        Image.new("RGB", (10, 10), "black").save(self.control / "anchor.png")
        frame = self.project / "frame.png"
        Image.new("RGB", (10, 10), "white").save(frame)
        judge = self.control / "judge"
        judge.write_text('''#!/usr/bin/env python3
import json,sys
data=json.load(sys.stdin)
assert data["reference"] != data["render"]
print(json.dumps({"scores":dict.fromkeys(data["rubric"], 4),"feedback":"palette mismatch"}))
''')
        judge.chmod(0o700)
        cfg = dict(reference="anchor.png", width=10, height=10, judge="judge")
        with self.assertRaises(ValueError):
            visual_review(self.control, cfg, [], self.project, 1)
        result = visual_review(self.control, cfg, [dict(cfg, path=frame)], self.project, 2)
        self.assertFalse(result["passed"])
        self.assertEqual(result["mean_channel_error"], [255]*3)
        self.assertEqual(calibration([dict(owner=False, judge=True)])["false_positive"], 1)

    def test_select_by_delivery_and_spend(self):
        from anvil.performance import choose, review_practices, architecture
        samples = [dict(delivered=i < 5, practices=[] if i < 5 else ["P1"],
                        stations={"builder": dict(model="a" if i < 5 else "b", usd=1)})
                   for i in range(10)]
        self.assertEqual(choose(samples, "builder", ["a","b"]), "a")
        self.assertIsNone(choose(samples[:-1], "builder", ["a","b"]))
        self.assertEqual(review_practices(samples, ["P1"], 5)["P1"]["recommendation"], "inbox")
        self.project.mkdir()
        (self.project / "app.py").write_text("import math\ndef public(): pass\n")
        self.assertEqual(architecture(self.project)["app.py"], dict(imports=["math"], api=["public"]))

    def test_comparison_penalizes_overspend(self):
        from anvil.benchmark import benchmark
        for key, text in {
            "cheap": 'print(json.dumps(dict(artifact="fixture", cents=5)))',
            "costly": 'print(json.dumps(dict(artifact="fixture", cents=15)))',
            "judge": '''assert "candidate" not in data
print(json.dumps(dict(checks=dict.fromkeys(data["criteria"], True),evidence="fixture receipt")))'''
        }.items():
            path = self.control / key
            path.write_text("#!/usr/bin/env python3\nimport json,sys\ndata=json.load(sys.stdin)\n" + text)
            path.chmod(0o700)
        cfg = dict(cap_cents=10, repeats=1, candidates={"a":"cheap","b":"costly"}, judge="judge")
        report = benchmark(self.control, cfg)
        self.assertEqual(len(report["trials"]), 20)
        self.assertEqual(report["summary"]["a"]["usd_per_pass"], .05)
        self.assertEqual(report["summary"]["b"]["rate"], 0)
        self.assertEqual(report["summary"]["b"]["cents"], 150)

    def test_visual_intake_binds_the_reference(self):
        from anvil.excellence import visual_review
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("visual extra unavailable")
        self.ref["domain"] = "visual"
        self.cfg["policy"]["visual"] = dict(reference="anchor.png", width=20, height=20, judge="judge")
        ref = self.control / "anchor.png"
        Image.new("RGB", (20, 20), "black").save(ref)
        result = self.file()
        work = json.loads(Path(result["work_order"]).read_text())
        copy = self.project / work["anchors"][0]
        self.assertEqual(ref.read_bytes(), copy.read_bytes())
        Image.new("RGB", (20, 20), "white").save(ref)
        cfg = json.loads((self.control / "wo-test.json").read_text())["visual"]
        with self.assertRaisesRegex(ValueError, "changed"):
            visual_review(self.control, cfg, [dict(cfg, path=copy)], self.project, 1, review=False)

    def test_adapter_sends_two_images(self):
        from unittest.mock import patch
        from tools import excellence_adapter as bridge
        with patch.dict("os.environ", ASSESSMENT_MODEL="demo", ASSESSMENT_URL="https://example.invalid"), \
                patch.object(bridge, "post", return_value={"choices":[{"message":{"content":"{}"}}]}) as post:
            bridge.evaluate(dict(reference="first", render="second", rubric=["detail"]))
            items = post.call_args.args[1]["messages"][0]["content"]
            self.assertEqual([x["image_url"]["url"].split(",")[1] for x in items[1:]], ["first", "second"])


class LearningTests(unittest.TestCase):
    def test_rollback_revokes_lesson_but_preserves_incident(self):
        from anvil.excellence import experience, project_key
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            project = root / "a"
            path = root / "test.release"
            state = dict(project=project_key(project), domain="visual", delivered=True, verified_at="1",
                         order="wo-first", lesson=dict(interactions=["tap"]), actions={})
            path.write_text(json.dumps(state))
            self.assertEqual(experience(root, project, "visual")[0][0]["interactions"], ["tap"])
            self.assertEqual(experience(root, root / "b", "visual"), ([], []))
            state.update(delivered=False, actions=dict(health=dict(ok=False, at="2", feedback="crash")))
            path.write_text(json.dumps(state))
            lessons, failures = experience(root, project, "visual")
            self.assertFalse(lessons)
            self.assertEqual(failures[0]["feedback"], "crash")

    def test_task_specific_routing(self):
        from anvil.benchmark import rank, recommendation
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rows = rank([dict(candidate=m, passed=True, cents=c) for m, c in (("a", 4), ("b", 2))] * 5)
            report = dict(by_case=dict(game=rows), baselines=dict(game=dict(version="v1")))
            (root / "run.benchmark.json").write_text(json.dumps(report))
            route = dict(case="game", report="run.benchmark.json", version="v1")
            self.assertEqual(recommendation(root, route, ["a", "b"]), "b")
            self.assertIsNone(recommendation(root, route, ["a", "missing"]))
            with self.assertRaises(ValueError):
                recommendation(root, dict(route, version="v2"), ["a", "b"])
