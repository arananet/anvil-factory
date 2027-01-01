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
        phase: {"actions": [{"click": action}], "visible": target,
                "text": {"#playing": "MissFinish", "#lost": "Retry", "#won": "Won"}[target]}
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
    def execute(self, html=HTML, missing=False, tamper=False, prefiled=False, cite=False, inspect='clean', limit=2, repair_journey=False):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        plan = healthy_plan()
        from anvil.craft import FACETS, CRITERIA
        source = "anchor.png" if inspect == "fix" else "spec"
        facets = {key: dict(component="grove", observation="segmented bamboo",
                            implementation="draw node rings", check="nodes visible") for key in FACETS}
        options = [dict(name=name, tradeoff="memory vs latency", validation="measure frame time",
                        scores=dict.fromkeys(CRITERIA, value)) for name, value in [("canvas", 4), ("svg", 3)]]
        plan["spec-writer"] = {"files": {"craft.json": json.dumps(
            dict(sources={source: facets}, approaches=options, conflicts=[]))}}
        name = "tests/wo-game.journey.json"
        if not missing and not prefiled:
            plan["test-writer"] = {"project_files": {name: json.dumps(scenario())}}
        files = {"site/index.html": html}
        if tamper:
            files[name] = "{}"
        plan["builder"]["project_files"] = files
        h = Harness(tmp.name, plan)
        fake = h.plan_dir / "fake.py"
        if inspect == "fix":
            from PIL import Image
            Image.new("RGB", (200, 100), "green").save(h.proj / "anchor.png")
        if inspect:
            fake.write_text(fake.read_text() + f"\nmode = {inspect!r}\n" + """
if station == 'builder':
    if mode == 'repair':
        flag = run_dir / 'repaired'
        if 'Correct the previous failed replay' in packet.read_text():
            flag.touch()
        if flag.exists():
            site = project_root / 'site/index.html'
            site.write_text(site.read_text().replace("retry:'lost'", "retry:'playing'").replace("'playing' oops", "'playing'"))
    for line in packet.read_text().splitlines():
        if not line.startswith('Inspection inputs: '):
            continue
        data = json.loads(line.split(': ', 1)[1])
        for key in ('frames', 'references'):
            data[key] = {p: 'White controls should match the green reference' for p in data[key]}
        data.update(gaps=[], changes=[], remaining=[])
        data['checks'] = {key: dict(frame=next(iter(data['frames'])), evidence='Compared grove',
                                   status='fixed' if mode == 'fix' else 'pass', file='site/index.html')
                          for key in data['checks']}
        if mode == 'fix':
            data.update(gaps=['White instead of green'], changes=['Changed background to green'])
            with (project_root / 'site/index.html').open('a') as f:
                f.write('<style>body{background:green}</style>')
        if mode == 'pending':
            data['remaining'] = ['Unreadable contrast']
        (run_dir / 'builder.inspection.json').write_text(json.dumps(data))
""")
        if repair_journey:
            fake.write_text(fake.read_text() + """
if station == 'test-writer':
    path = project_root / 'tests/wo-game.journey.json'
    previous = json.dumps({'phases': json.loads(path.read_text())})
    prompt = packet.read_text()
    if not all(piece in prompt for piece in (
            previous, 'Previous attempt to correct', 'Correct only what the validator named',
            'entry, changed, failure, recovery, complete', 'progress', 'current',
            'wait_ms', 'touch', 'Valid skeleton', 'Validator error:')):
        path.write_text(previous)
""")
        if cite:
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
        for item in obj['evidence']:
            item['scores'] = dict.fromkeys(['composition and hierarchy', 'palette and contrast',
                'texture', 'detail', 'lighting', 'visual consistency', 'responsive layout',
                'controls', 'pacing', 'usability'], 9)
        review.write_text(json.dumps(obj))
""")
        cfg = {"servable": {"static_root": "site", "breakpoints": [
            {"width": 390, "height": 844}, {"width": 900, "height": 640}]},
            "skill_overrides": ["interaction-continuity"]}
        cfg["builder_attempts"] = {"wo-game": limit}
        if prefiled:
            cfg["journeys"] = {"wo-game": scenario()}
        (h.proj / "anvil.yaml").write_text(json.dumps(cfg))
        _, report = h.run("wo-game", description="Product type: game", surfaces=["ui"],
                          anchors=["anchor.png"] if inspect == "fix" else [])
        return h, report

    def test_journey_converges_before_builder(self):
        with patch("anvil.capture.capture_breakpoints", return_value={"success": True, "captures": []}):
            h, report = self.execute(repair_journey=True)
        self.assertIn("builder", h.calls())
        self.assertEqual(report["repair_counts"]["test-writer"], 1)
        first, second = steps_of(report, "test-writer")
        self.assertEqual(first["status"], "contract_rejected")
        self.assertEqual(second["status"], "executed")
        packet = "test-writer.packet.md"
        text = (h.proj / "runs/wo-game" / packet).read_text()
        self.assertIn(journey.instructions("wo-game"), text)
        self.assertIn(first["contract_output"], text)

    def test_missing_craft_plan_stops_before_builder(self):
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, healthy_plan())
            _, report = h.run("wo-game", description="Product type: game", surfaces=["ui"])
            self.assertEqual(report["verdict"], "gate_failed")
            self.assertIn("craft.json", steps_of(report, "spec-writer")[0]["craft_error"])
            self.assertNotIn("builder", h.calls())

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
        h, report = self.execute(cite=True, inspect="fix")
        builders = steps_of(report, "builder")
        self.assertEqual(len(builders), 2)
        self.assertEqual(steps_of(report, "spec-writer")[0]["craft_plan"]["selected"], "canvas")
        first, final = [b["builder_iteration"] for b in builders]
        self.assertEqual(final["inspection"]["source"], first["render"]["trace"])
        self.assertEqual(final["changed_files"], ["site/index.html"])
        self.assertEqual(len(final["comparisons"]), 4)
        self.assertIn("anchor.png", final["inspection"]["references"])
        from PIL import Image
        with Image.open(h.proj / final["comparisons"][1]) as pair:
            self.assertEqual(pair.getpixel((400,300)), (255,255,255))
            self.assertEqual(pair.getpixel((1200,300)), (0,128,0))
        for station in journey.REVIEWERS:
            self.assertEqual(len(steps_of(report, station)[0]["review_evidence"]), 13)
        gate = steps_of(report, "builder")[-1]["interaction_gate"]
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

    def replay_page(self, page, width=900):
        import functools
        import http.server
        import threading
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        (root / "index.html").write_text(page)
        (root / "out").mkdir()

        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass

        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=tmp.name))
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        return journey.replay(f"http://127.0.0.1:{server.server_port}/index.html", width, 640, root / "out", scenario())

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_trace_states_the_input_really_dispatched(self):
        self.assertEqual({m for r in self.replay_page(HTML) for m in r["dispatched"]}, {"pointer"})
        self.assertEqual({m for r in self.replay_page(HTML, 390) for m in r["dispatched"]}, {"touch"})
        self.assertEqual(journey.modality("hold", 900), "keyboard")

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_an_undelivered_click_is_replayed_once_and_then_explained(self):
        real, calls = journey._replay, []

        def flaky(*args):
            calls.append(1)
            if len(calls) == 1:
                raise journey.UndeliveredInput("changed: Timeout 5000ms exceeded")
            return real(*args)

        with patch("anvil.journey._replay", flaky):
            records = self.replay_page(HTML)
        self.assertIn("Timeout", records[0]["replayed_after"])
        with self.assertRaises(ValueError) as caught:
            self.replay_page(HTML.replace("retry:'playing'", "retry:'lost'"))
        self.assertIn("average frame", str(caught.exception))

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_a_blocked_page_is_named_and_cannot_hold_the_run(self):
        import time
        block = ("<script>addEventListener('mousedown',()=>{const end=performance.now()+30000;"
                 "while(performance.now()<end);})</script>")
        started = time.monotonic()
        with self.assertRaises(ValueError) as caught:
            self.replay_page(HTML + block)
        self.assertLess(time.monotonic() - started, 40)
        self.assertIn("twice in a row", str(caught.exception))
        self.assertIn("main thread is blocked", str(caught.exception))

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

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_blind_resubmission_stops(self):
        # A blind resubmission never reaches the inspection limit: with
        # no builder.inspection.json submitted at all, the interaction
        # gate itself fails the second attempt on the missing file. That
        # stop is not the attempt-limit stop the 2026-12-30 owner ruling
        # removed; the ruling covers recorded but imperfect evidence
        # (the gaps test below), not a missing inspection.
        h, report = self.execute(inspect=None)
        self.assertEqual(h.calls().count("builder"), 2)
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertFalse(reviewers_run(h))
        gate = steps_of(report, "builder")[-1]["interaction_gate"]
        self.assertFalse(gate["passed"])
        self.assertIn("missing or invalid builder.inspection.json", gate["reason"])

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_unresolved_gaps_reach_review_at_order_limit(self):
        # Owner ruling 2026-12-30: unresolved gaps at the attempt limit
        # stay on the record and the line continues to review; the gaps
        # are not silently dropped.
        h, report = self.execute(inspect="pending")
        self.assertEqual(h.calls().count("builder"), 2)
        self.assertNotEqual(report["verdict"], "gate_failed")
        self.assertTrue(reviewers_run(h))
        builder = steps_of(report, "builder")[-1]
        self.assertEqual(builder["inspection_incomplete"], "remaining_at_attempt_limit")
        self.assertIn("Unreadable contrast",
                      json.dumps(builder["builder_iteration"]["inspection"]["remaining"]))

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_page_error_without_frames_repairs_instead_of_stopping(self):
        broken = HTML.replace("retry:'playing'", "retry:'playing' oops")
        h, report = self.execute(broken, inspect="repair", limit=3, cite=True)
        attempts = steps_of(report, "builder")
        self.assertGreaterEqual(len(attempts), 2)
        self.assertIn("repair", attempts[0]["builder_iteration"])
        self.assertTrue(attempts[1]["interaction_gate"]["passed"])
        self.assertTrue(reviewers_run(h))

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_repair_then_inspect_before_review(self):
        broken = HTML.replace("retry:'playing'", "retry:'lost'")
        h, report = self.execute(broken, inspect="repair", limit=3, cite=True)
        attempts = steps_of(report, "builder")
        self.assertEqual(len(attempts), 3)
        self.assertIn("repair", attempts[0]["builder_iteration"])
        self.assertTrue(attempts[1]["interaction_gate"]["passed"])
        self.assertEqual(attempts[2]["builder_iteration"]["inspection"]["source"],
                         attempts[1]["interaction_gate"]["trace"])
        self.assertTrue(reviewers_run(h))
        self.assertEqual(h.calls().count("builder"), 3)


class ExperienceTests(unittest.TestCase):
    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_independent_explorer(self):
        from types import SimpleNamespace
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            project = root / "project"
            project.mkdir()
            (project / "index.html").write_text(HTML)
            policy = SimpleNamespace(root=root, explorer=dict(adapter="bot", steps=4, goal="Win"))
            config = dict(static_root=".", breakpoints=[dict(width=900, height=640)])
            def bot(root, name, data):
                self.assertNotIn("plan", data)
                self.assertIn("screenshot", data)
                if data["evaluate"]:
                    return dict(scores=dict(controls=9, pacing=9, usability=9), feedback="clear")
                return dict(point=[[25, 16], [25, 16], [25, 16], [75, 16]][len(data["actions"])])
            with patch("anvil.excellence.adapter", bot):
                _, traces = journey.capture(project, project / "first", config, scenario(), policy)
            self.assertTrue(traces[0]["states"][-1]["exploration"]["passed"])
            with patch("anvil.excellence.adapter", return_value=dict(point=[400, 400])):
                _, traces = journey.capture(project, project / "second", config, scenario(), policy)
            self.assertFalse(traces[0]["states"][-1]["exploration"]["passed"])

    def test_grade_all_views(self):
        from types import SimpleNamespace
        from anvil.excellence import grade_states
        traces = [dict(viewport=[w, 640], states=[dict(phase=p, frame=p) for p in journey.PHASES])
                  for w in (400, 900)]
        policy = SimpleNamespace(visual=dict(width=900, height=640), history=[], root=None, project=None)
        def grade(root, config, captures, project, attempt):
            worse = attempt and config["phase"] == "changed" and config["viewport"][0] == 400
            return dict(passed=True, scores=dict(detail=8 if worse else 9))
        with patch("anvil.excellence.visual_review", grade):
            first = grade_states(policy, Path("."), traces)
            self.assertEqual(len(first["states"]), 10)
            policy.history.append(dict(observations=[dict(visual=first)]))
            second = grade_states(policy, Path("."), traces)
            self.assertFalse(second["passed"])
            self.assertEqual(second["states"][1]["regressions"], {"detail": 9})

    def test_weak_transition_cannot_pass(self):
        from anvil.review_contract import validate
        path = "changed-pair.png"
        section = dict(verdict="pass", findings=["reached game"])
        item = dict(path=path, observation="slow", scores=dict(controls=9, usability=9, pacing=5))
        review = dict(station="reviewer-ux", verdict="pass", quality=section, compliance=section, evidence=[item])
        with self.assertRaisesRegex(ValueError, "below 8"):
            validate(json.dumps(review), "reviewer-ux", [path])


class JourneyObjectives(unittest.TestCase):
    def test_first_actions_can_earn_progress_only_from_zero(self):
        from unittest.mock import MagicMock
        page = MagicMock()
        plan = scenario()
        plan["progress"] = dict(visible="#counter", source="game", current="n", total="goal")
        for invalid in ([1, 5], [False, 5], [0, 0], [None, None]):
            page.evaluate.return_value = invalid
            with self.assertRaises(ValueError):
                journey.observe(page, plan, "entry", [])
        page.evaluate.return_value = [0, 5]
        initial = journey.observe(page, plan, "entry", [])
        page.locator.assert_not_called()
        for n, total in [(1, 5), (1, 4), (5, 5)]:
            page.evaluate.return_value = [n, total]
            page.locator.return_value.inner_text.side_effect = [plan["changed"]["text"], f"{n}/{total}"]
            if (n, total) == (1, 5):
                self.assertEqual(journey.observe(page, plan, "changed", [initial])["current"], 1)
            else:
                with self.assertRaises(ValueError):
                    journey.observe(page, plan, "changed", [initial])

    def test_menu_loop_rejected_before_dispatch(self):
        for target, text in [("#lost", "Won"), ("#won", "Retry"), ("#won", "Journey paused")]:
            plan = scenario()
            plan["complete"].update(visible=target, text=text)
            with self.assertRaises(ValueError):
                journey.validate(plan)

    def test_counter_is_checked_against_telemetry_and_previous_state(self):
        from unittest.mock import MagicMock
        page = MagicMock()
        plan = scenario()
        plan["progress"] = dict(visible="#counter", source="game", current="n", total="goal")
        for phase, counter, reported in [
                ("recovery", "0/3", [0, 3]), ("complete", "2/3", [2, 3]),
                ("complete", "3/3", [2, 3]), ("complete", "2/2", [2, 2])]:
            page.locator.return_value.inner_text.side_effect = [plan[phase]["text"], counter]
            page.evaluate.return_value = reported
            with self.assertRaises(ValueError):
                journey.observe(page, plan, phase, [dict(current=1, total=3)])

    @unittest.skipUnless(os.getenv("ANVIL_BROWSER_TESTS"), "needs Chromium and local HTTP")
    def test_hold_recover_finish_and_false_win(self):
        plan = scenario()
        plan["progress"] = dict(visible="#counter", source="game", current="n", total="goal")
        plan["complete"]["actions"] = [dict(hold=dict(keys=["ArrowRight", "Space"],
                                                       touch=["#right", "#jump"], ms=400))]
        html = HTML + """
        <output id="counter">0 / 2</output>
        <button id="right">Right</button><button id="jump">Jump</button>
        <style>button{touch-action:none}</style>
        <script>
        window.game={n:0,goal:2}
        const count=n=>{game.n=n;document.querySelector('#counter').innerText=n+' / 2'}
        document.querySelector('#miss').onclick=()=>count(1)
        const held=new Set()
        function down(key){
          held.add(key)
          if(held.has('right')&&held.has('jump'))setTimeout(()=>{
            if(held.size!==2)return
            count(2)
            document.querySelector('#playing').hidden=true
            document.querySelector('#won').hidden=false
          },150)
        }
        const key=e=>e.code==='Space'?'jump':'right'
        onkeydown=e=>{e.preventDefault();down(key(e))}
        onkeyup=e=>held.delete(key(e))
        onpointerdown=e=>down(e.target.id)
        onpointerup=e=>held.delete(e.target.id)
        </script>"""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "index.html").write_text(html)
            cfg = dict(static_root=".", breakpoints=[dict(width=w, height=660) for w in (390, 900)])
            _, traces = journey.capture(root, root / "pass", cfg, plan)
            for trace in traces:
                self.assertEqual([s["outcome"]["current"] for s in trace["states"][1:]], [0, 1, 1, 2])
            # The first interaction can itself earn the first collectible.
            early = html.replace("querySelector('#miss')", "querySelector('#start')")
            (root / "index.html").write_text(early)
            _, traces = journey.capture(root, root / "early", cfg, plan)
            for trace in traces:
                self.assertEqual([s["outcome"]["current"] for s in trace["states"]], [0, 1, 1, 1, 2])
            (root / "index.html").write_text(html.replace("count(2)", "count(1)"))
            with self.assertRaisesRegex(ValueError, "premature completion"):
                journey.capture(root, root / "fail", cfg, plan)
