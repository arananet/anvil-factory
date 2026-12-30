import copy
import json
import unittest

from anvil import iteration, outcomes


class RepairBrief(unittest.TestCase):
    def test_repeated_feedback_keeps_every_failure_and_regression(self):
        checks = {"component/tree": dict(component="tree", criterion="depth", check="visible")}
        tasks = [
            dict(frame=f"frame-{i}", dimension="component/tree", score=i % 7, target=9 if i else 8,
                 fixes=[dict(component="tree", criterion="depth", observed=f"feedback {i} / flat",
                             correction="separate planes" if i < 9 else "soften the background")])
            for i in range(10)]
        before = copy.deepcopy(tasks)
        brief = iteration.repair_brief(tasks, checks)
        self.assertEqual(tasks, before)
        self.assertEqual(len(brief["fixes"]), 2)
        self.assertEqual(len(brief["rows"]), len(tasks))
        for task, (frame, group, score, target) in zip(tasks, brief["rows"]):
            self.assertEqual((brief["frames"][frame], score, target),
                             (task["frame"], task["score"], task["target"]))
            fix = brief["fixes"][group]["fixes"][0]
            self.assertEqual(fix["inspection_key"], "component/tree")
            self.assertEqual(fix["correction"], task["fixes"][0]["correction"])
            self.assertEqual(brief["feedback_by_frame"][frame][0] + " / " + fix["observed"],
                             task["fixes"][0]["observed"])

    def test_only_represented_frames_are_omitted_from_duplicate_context(self):
        policy = object.__new__(outcomes.OutcomePolicy)
        policy.anchor, policy.public, policy.context = "reference", [], ""
        states = [dict(frame="covered", feedback="repeated"), dict(frame="other", feedback="keep")]
        policy.history = [dict(observations=[dict(actual="example-result"), dict(visual=dict(states=states))])]
        original = json.dumps(policy.history)
        text = policy.prompt("builder", repair_frames={"covered"})
        self.assertIn("example-result", text)
        self.assertIn("keep", text)
        self.assertNotIn("repeated", text)
        self.assertEqual(json.dumps(policy.history), original)
        self.assertIn("repeated", policy.prompt("builder"))
