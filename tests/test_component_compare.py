import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from anvil import craft, excellence, iteration


class ComponentComparison(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.parts = {"silhouette": "A readable character in motion", "controls": "Integrated touch UI"}

    def test_plan_and_inspection(self):
        item = dict(component="hero", observation="windblown cloak", implementation="layered ink",
                    check="cloak edge separates from the torso")
        option = dict(name="sprites", scores=dict.fromkeys(craft.CRITERIA, 4),
                      tradeoff="memory", validation="profile")
        data = dict(sources={"ink": dict.fromkeys(craft.FACETS, item)},
                    approaches=[option, dict(option, name="canvas")], conflicts=[])
        path = self.root/"plan"
        path.write_text(json.dumps(data))
        with self.assertRaises(ValueError):
            craft.read_plan(path, ["ink"], self.parts)
        data["components"] = dict.fromkeys(self.parts, item)
        path.write_text(json.dumps(data))
        plan = craft.read_plan(path, ["ink"], self.parts)
        checks = craft.inspection_tasks(plan)
        self.assertEqual(checks["component/controls"]["criterion"], self.parts["controls"])
        self.assertIn("silhouette", craft.instructions("wo", {}, {}, self.parts))
        with self.assertRaises(ValueError):
            craft.check_fixes({"checks": {}}, checks, [])

    def test_high_global_scores_never_override_placeholder(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("visual extra unavailable")
        for x in ("reference", "render"):
            Image.new("RGB", (10,10), "white" if x=="reference" else "black").save(self.root/x, "PNG")
        cfg = dict(components=self.parts, reference="reference", judge="judge", width=10,height=10)
        captures = [dict(width=10,height=10,path=self.root/"render")]
        verdict = dict(scores=dict.fromkeys(excellence.RUBRICS["visual"],10),feedback="contrast good")
        def review():
            return excellence.visual_review(self.root, cfg, captures, self.root, 1)
        with patch.object(excellence,"adapter",return_value=verdict) as adapter:
            with self.assertRaises(ValueError):
                review()
            item = dict(anchor="ink brush strokes",observed="geometric placeholder",
                        correction="draw cloak and limbs",score=3)
            verdict["components"] = {"silhouette":item,"controls":dict(item,score=9)}
            state = review()
            self.assertFalse(state["passed"])
            request = adapter.call_args.args[2]
            self.assertNotEqual(request["render"],request["reference"])
            self.assertEqual(request["components"],self.parts)
            state["regressions"]={}
            repairs=craft.repairs({},[{"visual":{"states":[state]}}],8)
            self.assertEqual(len(repairs),1)
            self.assertEqual(repairs[0]["fixes"][0]["correction"],item["correction"])
            prior=dict(trace="trace",frames=["render"],references=["reference"],
                       comparisons=[],overview="overview",repairs=repairs)
            self.assertIn("draw cloak and limbs",iteration.prompt(prior,2,"wo"))
            item["score"]=True
            with self.assertRaises(ValueError):
                review()
            item["score"]=9
            self.assertTrue(review()["passed"])
            item["observed"]=" "
            with self.assertRaises(ValueError):
                review()

    def test_one_paid_round_preserves_each_phase_and_regression(self):
        from types import SimpleNamespace
        from unittest.mock import Mock
        from anvil import journey, production
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("visual extra unavailable")
        image=Image.new("RGB",(10,10),"white")
        image.save(self.root/"anchor.png")
        states=[]
        for phase in journey.PHASES:
            image.save(self.root/(phase+".png"))
            states.append(dict(phase=phase,frame=phase+".png"))
        traces=[dict(viewport=[10,10],states=states)]
        cfg=dict(reference="anchor.png",judge="judge",width=10,height=10,batch_frames=True)
        policy=SimpleNamespace(history=[],visual=cfg,project=self.root,root=self.root,
            charge=Mock(return_value=10),fees={"visual_judge":10},partitions={"visual_judge":40},
            limit=2,explorer=None,preference=None)
        production.visual_budget(policy,dict(static_root=".",breakpoints=[dict(width=10,height=10)]))
        def grade():
            return excellence.grade_states(policy,self.root,traces)
        answers={"10x10/"+p:dict(scores=dict.fromkeys(excellence.RUBRICS["visual"],9),
                                  feedback="visible terrain") for p in journey.PHASES}
        with patch.object(excellence,"adapter",return_value=answers) as judge:
            first=grade()
            self.assertTrue(first["passed"])
            self.assertEqual(set(judge.call_args.args[2]["frames"]),set(answers))
            policy.charge.assert_called_once_with("visual_judge")
            policy.history.append(dict(observations=[dict(visual=first)]))
            answers["10x10/changed"]["scores"]["detail"]=8
            self.assertFalse(grade()["passed"])
            del answers["10x10/recovery"]
            with self.assertRaises(ValueError):
                grade()
            policy.charge.return_value=None
            with self.assertRaises(ValueError):
                grade()
            self.assertEqual(judge.call_count,3)
