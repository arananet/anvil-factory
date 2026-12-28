"""Exercise the real execute pipeline with a local fixture and fake model channel."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from anvil import journey
from test_station_artifact_contract import Harness, healthy_plan, reviewers_run, steps_of


def scenario():
    return {"entry": "#home", **{
        phase: {"actions": [{"click": action}], "visible": target}
        for phase, action, target in [
            ("changed", "#start", "#playing"), ("failure", "#miss", "#lost"),
            ("recovery", "#retry", "#playing"), ("complete", "#finish", "#won")]}}


HTML = """<body><div id="home"><button id="start">Start</button></div>
<div id="playing" hidden><button id="miss">Miss</button><button id="finish">Finish</button></div>
<div id="lost" hidden><button id="retry">Retry</button></div><div id="won" hidden>Won</div>
<script>
document.onclick = e => {
 const target = {start:'playing',miss:'lost',retry:'playing',finish:'won'}[e.target.id]
 if(target) for(const div of document.querySelectorAll('div')) div.hidden = div.id !== target
}
</script></body>"""


class InteractionGate(unittest.TestCase):
    def execute(self, html=HTML, missing=False, tamper=False, prefiled=False, cite=False):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        plan = healthy_plan()
        name = "tests/wo-game.journey.json"
        if not missing and not prefiled:
            plan["test-writer"] = {"project_files": {name: json.dumps(scenario())}}
        files = {"site/index.html": html}
        if tamper:
            files[name] = "{}"
        plan["builder"]["project_files"] = files
        h = Harness(tmp.name, plan)
        if cite:
            fake = h.plan_dir / "fake.py"
            fake.write_text(fake.read_text() + """
for line in packet.read_text().splitlines():
    if line.startswith('Required interaction artifacts: '):
        review = run_dir / (station + '.review.json')
        obj = json.loads(review.read_text())
        if station in ('reviewer-design', 'reviewer-ux'):
            obj['compliance'] = {'verdict':'pass','findings':['Retry reached the trail']}
            obj['quality'] = {'verdict':'pass','findings':['Trail controls remained visible']}
        obj['evidence'] = [{'path': p, 'observation': 'Observed transition in ' + p}
                           for p in json.loads(line.split(': ', 1)[1])]
        review.write_text(json.dumps(obj))
""")
        cfg = {"servable": {"static_root": "site", "breakpoints": [
            {"width": 390, "height": 844}, {"width": 900, "height": 640}]},
            "skill_overrides": ["interaction-continuity"]}
        if prefiled:
            cfg["journeys"] = {"wo-game": scenario()}
        (h.proj / "anvil.yaml").write_text(json.dumps(cfg))
        _, report = h.run("wo-game", description="Product type: game", surfaces=["ui"])
        return h, report

    def test_no_scenario_stops_before_builder(self):
        h, report = self.execute(missing=True)
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertNotIn("builder", h.calls())
        self.assertFalse(reviewers_run(h))

    def test_builder_rewrite_stops_before_review(self):
        h, report = self.execute(tamper=True)
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertIn("modified", steps_of(report, "builder")[0]["interaction_gate"]["reason"])
        self.assertFalse(reviewers_run(h))

    def test_no_browser_evidence_stops_even_with_healthy_report(self):
        with patch("anvil.capture.capture_breakpoints", return_value={"success": True, "captures": []}):
            h, report = self.execute(prefiled=True)
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertFalse(reviewers_run(h))
        self.assertIn("no journey", steps_of(report, "builder")[0]["interaction_gate"]["reason"])

    def test_malformed_and_wait_only_rejected(self):
        for action in [{"wait_ms": 50}, {"eval": "win()"}, {"click": ""}]:
            plan = scenario()
            plan["recovery"]["actions"] = [action]
            with self.assertRaises(ValueError):
                journey.validate(plan)

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_real_browser_replay_and_review_evidence(self):
        h, report = self.execute(cite=True)
        for station in journey.REVIEWERS:
            self.assertEqual(len(steps_of(report, station)[0]["review_evidence"]), 9)
        gate = steps_of(report, "builder")[0]["interaction_gate"]
        self.assertTrue(gate["passed"], gate)
        self.assertEqual(len(gate["comparisons"]), 8)
        for file in [gate["trace"], *gate["comparisons"]]:
            self.assertGreater((h.proj / file).stat().st_size, 0)
        self.assertTrue(reviewers_run(h))
        for station in journey.REVIEWERS:
            packet = h.proj / "runs" / "wo-game" / f"{station}.packet.md"
            self.assertIn(gate["trace"], packet.read_text())
        run_dir = h.proj / "runs" / "wo-game"
        self.assertTrue(journey.verify_evidence(run_dir, gate))
        (h.proj / gate["comparisons"][0]).unlink()
        self.assertFalse(journey.verify_evidence(run_dir, gate))

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_broken_retry_is_rejected(self):
        h, report = self.execute(HTML.replace("retry:'playing'", "retry:'lost'"))
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertFalse(reviewers_run(h))
        self.assertIn("playing", steps_of(report, "builder")[0]["interaction_gate"]["reason"])

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_css_state_alone_cannot_substitute_for_changed_pixels(self):
        html = HTML.replace(
            '<button id="miss">Miss</button><button id="finish">Finish</button>',
            '<button id="miss">Start</button>')
        h, report = self.execute(html)
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertFalse(reviewers_run(h))
        self.assertIn("unchanged render", steps_of(report, "builder")[0]["interaction_gate"]["reason"])

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_successful_replay_cannot_approve_uncited_verdicts(self):
        h, report = self.execute()
        self.assertTrue(steps_of(report, "builder")[0]["interaction_gate"]["passed"])
        self.assertNotEqual(report["verdict"], "approved")
        panel = report["decision"]["approver"]
        for station in journey.REVIEWERS:
            self.assertIn(station, reviewers_run(h))
            self.assertFalse(steps_of(report, station)[0]["review_valid"])
            self.assertNotIn(station, [r["station"] for r in panel["reviews_counted"]])
