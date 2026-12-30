import base64
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
from unittest.mock import patch

from anvil import craft
from anvil.skills import resolve_skills


class CraftTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def test_architecture_tradeoffs_and_fidelity_tie(self):
        scores = dict.fromkeys(craft.CRITERIA, 4)
        first = dict(name="sprites", tradeoff="memory", validation="profile", scores=scores)
        second = dict(first, name="procedural", scores=dict(scores, fidelity=5, performance=3))
        self.assertEqual(craft.choose_architecture([first, second])["selected"], "procedural")
        for options in ([first], [first, first], [first, dict(second, scores=dict(scores, delivery=True))]):
            with self.assertRaises(ValueError):
                craft.choose_architecture(options)

    def test_umbral_detail_repair(self):
        detail = dict(component="bamboo", implementation="taper each internode",
                      check="node rings visible", observation="jointed culms")
        plan = dict(sources={"ink.png": {"geometry": detail}})
        state = dict(frame="play.png", scores=dict(detail=8), feedback="generic trunks",
                     regressions=dict(detail=9))
        tasks = craft.repairs(plan, [dict(visual=dict(states=[state]))], 8)
        self.assertEqual(tasks[0]["target"], 9)
        self.assertEqual(tasks[0]["fixes"][0]["component"], "bamboo")
        checks = craft.inspection_tasks(plan)
        fix = dict(status="fixed", file="grove.js", evidence="segmented", frame="play.png")
        data = dict(checks={"1.geometry": fix}, frames={"play.png": "trees"},
                    changes=["draw nodes"], remaining=[])
        with self.assertRaises(ValueError):
            craft.check_fixes(data, checks, ["README.md"])
        craft.check_fixes(data, checks, ["grove.js"])
        fix["status"] = "open"
        craft.check_fixes(data, checks, [])
        self.assertTrue(data["remaining"])

    def test_repairs_compact_repeated_fixes(self):
        detail = dict(component="bamboo", implementation="taper each internode",
                      check="node rings visible")
        plan = dict(sources={"ink.png": {"geometry": detail},
                             "photo.png": {"geometry": dict(detail, component="pine")}})
        states = [dict(frame=f"f{i}.png", scores=dict(detail=score), feedback="",
                       regressions=dict(detail=target))
                  for i, (score, target) in enumerate([(7, 9), (5, 9), (6, 10)])]
        tasks = craft.repairs(plan, [dict(visual=dict(states=states))], 8)
        self.assertEqual(len(tasks), 1)
        self.assertEqual(len(tasks[0]["fixes"]), 2)
        self.assertEqual(tasks[0]["score"], 5)
        self.assertEqual(tasks[0]["target"], 10)
        self.assertEqual(tasks[0]["frames"], ["f0.png", "f1.png", "f2.png"])
        single = craft.repairs(plan, [dict(visual=dict(states=states[:1]))], 8)
        self.assertEqual(len(single), 1)
        self.assertNotIn("frames", single[0])

    def test_repairs_compact_component_sightings(self):
        plan = dict(components=dict(forest=dict(check="canopy layers", criterion="depth")))
        states = []
        for i, score in enumerate((6, 3, 5)):
            item = dict(anchor="ink forest", observed=f"flat frame {i}",
                        correction="layer the canopy", score=score)
            states.append(dict(frame=f"f{i}.png", scores={"component/forest": score},
                               regressions={"component/forest": 9},
                               components=dict(forest=item)))
        tasks = craft.repairs(plan, [dict(visual=dict(states=states))], 8)
        self.assertEqual(len(tasks), 1)
        self.assertEqual(tasks[0]["frames"], ["f0.png", "f1.png", "f2.png"])
        self.assertEqual(tasks[0]["score"], 3)
        self.assertEqual(tasks[0]["target"], 9)
        self.assertEqual(tasks[0]["fixes"][0]["observed"], "flat frame 1")
        self.assertEqual(tasks[0]["fixes"][0]["correction"], "layer the canopy")

    def test_specialist_routing(self):
        for surface, desc, skill in [("api","service","backend-reliability"),
                                     ("deploy","rollout","infrastructure-rollout"),
                                     ("ui","Product type: game","environment-art"),
                                     ("ui","dashboard","interface-states")]:
            order = SimpleNamespace(title="task", kind="feature", surfaces=[surface], description=desc)
            skills = resolve_skills(self.root, order, ["builder"])["resolved"]["builder"]
            self.assertIn(skill, skills)
            self.assertEqual("motion-timing" in skills, surface == "ui")

    def test_reversed_blind_votes_and_budget(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("visual extra unavailable")
        fixture, render = self.root / "baseline.png", self.root / "overview.png"
        Image.new("RGB", (32, 32), "white").save(fixture)
        Image.new("RGB", (32, 32), "black").save(render)
        self.assertEqual(craft.diagnostics(self.root, {"ink":craft.profile(fixture)},
                                           ["overview.png"])[0]["brightness_delta"], -255)
        cfg = dict(baseline=fixture.name, sha256=hashlib.sha256(fixture.read_bytes()).hexdigest(),
                   judge="judge", goal="recover from a fall")
        charges = []
        policy = SimpleNamespace(preference=cfg, root=self.root, fees={"preference":1},
                                 charge=lambda station: charges.append(station) or 1)
        def vote(root, judge, payload):
            self.assertEqual(set(payload), {"goal","alternatives"})
            index = payload["alternatives"].index(base64.b64encode(render.read_bytes()).decode())
            return dict(winner="AB"[index], evidence="visible checkpoint", improvement="label retry")
        with patch("anvil.excellence.adapter", vote):
            result = craft.preference(policy, self.root)
            self.assertTrue(result["passed"])
            self.assertEqual(len(charges), 2)
            self.assertEqual({v["winner"] for v in result["votes"]}, {"A", "B"})
        with patch("anvil.excellence.adapter", return_value=dict(winner="A", evidence="left", improvement="fix")):
            self.assertFalse(craft.preference(policy, self.root)["passed"])
        policy.charge = lambda station: None
        with self.assertRaisesRegex(ValueError, "budget"):
            craft.preference(policy, self.root)
        fixture.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "changed"):
            craft.preference(policy, self.root)
