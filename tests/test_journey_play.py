"""The replay plays by what it sees, so a journey written before the product can still pass it (decision 0027)."""
import copy
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from anvil import journey

ROOT = Path(__file__).resolve().parent.parent

try:
    import PIL  # noqa: F401
    import playwright.sync_api  # noqa: F401
    VISUAL = True
except ImportError:
    VISUAL = False

# A small runner: gaps at distances the journey cannot know. Falling goes back to the last platform.
GAME = """<body style="margin:0;background:#eee"><button id="start">Start</button>
<div id="play" hidden>Running</div><div id="edge" hidden>Jump now</div><div id="fell" hidden>You fell</div>
<div id="half" hidden>Half way</div><div id="won" hidden>Home</div><div id="hero" style="position:fixed;top:200px;
width:20px;height:20px;background:#111"></div><button id="right" style="position:fixed;bottom:0;left:0;width:80px;height:60px">R</button>
<button id="jump" style="position:fixed;bottom:0;right:0;width:80px;height:60px">J</button><script>
const $=i=>document.getElementById(i),show=(i,v)=>$(i).hidden=!v,gaps=GAPS,down={};let on=0,x=0,air=0,stop=0,last=performance.now();
$('start').onclick=()=>{on=1;show('play',1);show('start',0)};
const set=(k,v)=>{down[k]=v;if(v&&k=='jump'&&air<=0)air=.5};
addEventListener('keydown',e=>set({ArrowRight:'right',Space:'jump'}[e.code],1));addEventListener('keyup',e=>set({ArrowRight:'right',Space:'jump'}[e.code],0));
for(const k of ['right','jump']){$(k).addEventListener('touchstart',()=>set(k,1));$(k).addEventListener('touchend',()=>set(k,0))}
(function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(on&&stop>0){stop-=dt;if(stop<=0){show('fell',0);show('play',1)}}
else if(on){if(down.right||air>0)x+=120*dt;air-=dt;const g=gaps.find(g=>x>g-60&&x<g+30);show('edge',!!g&&air<=0);
if(g&&x>g&&air<=0){x=g-70;stop=.8;show('fell',1);show('play',0)}if(x>300)show('half',1);if(x>600){show('won',1);on=0}}
$('hero').style.left=x/2+'px';requestAnimationFrame(frame)})(last)</script>"""


def press(key, control, ms):
    return {"hold": {"keys": [key], "touch": [control], "ms": ms}}


RUN = press("ArrowRight", "#right", 200)
PLAY = {"play": {"rules": [{"when": "#edge", "do": [press("Space", "#jump", 100)]}, {"do": [RUN]}], "max_ms": 20000}}
PLAN = {"entry": "#start",
        "changed": {"actions": [{"click": "#start"}], "visible": "#play", "text": "Running"},
        "failure": {"actions": [{"play": {"rules": [{"do": [RUN]}], "max_ms": 20000}}], "visible": "#fell", "text": "You fell"},
        "recovery": {"actions": [PLAY], "visible": "#half", "text": "Half way"},
        "complete": {"actions": [PLAY], "visible": "#won", "text": "Home"}}


class ContractTests(unittest.TestCase):
    def test_the_contract_shows_a_valid_play(self):
        plan = journey.example()
        plan["complete"]["actions"].append(journey.play_example())
        journey.validate(plan)
        journey.validate(PLAN)
        self.assertIn(json.dumps(journey.play_example(), separators=(",", ":")), journey.instructions("wo-1"))

    def test_bad_plays_are_refused(self):
        def broken(change):
            arg = copy.deepcopy(PLAY["play"])
            change(arg)
            return arg
        for change in (lambda a: a.update(max_ms=200000), lambda a: a.update(rules=[]), lambda a: a.update(until="x"),
                       lambda a: a["rules"].pop(), lambda a: a["rules"][1].update(when="#x"),
                       lambda a: a["rules"][1].update(do=[{"wait_ms": 5000}]), lambda a: a["rules"][1].update(do=[{"eval": "win()"}]),
                       lambda a: a.update(rules=[{"do": [{"wait_ms": 100}]}])):
            with self.assertRaises(ValueError):
                journey.validate_play(broken(change))
        plan = copy.deepcopy(PLAN)
        plan["complete"]["actions"].append(RUN)
        with self.assertRaisesRegex(ValueError, "last action"):
            journey.validate(plan)


@unittest.skipUnless(VISUAL, "needs the visual extra")
class PlayTests(unittest.TestCase):
    def rehearse(self, gaps, plan=PLAN):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.project = Path(folder.name)
        (self.project / "public").mkdir()
        (self.project / "tests").mkdir()
        (self.project / "public/index.html").write_text(GAME.replace("GAPS", json.dumps(gaps)))
        (self.project / "tests/wo-1.journey.json").write_text(json.dumps(plan))
        (self.project / "anvil.yaml").write_text(json.dumps({"servable": {"static_root": "public", "page_path": "/index.html",
            "breakpoints": [{"width": 390, "height": 600}, {"width": 800, "height": 600}]}}))
        # Through the command the packet names, in its own process.
        proc = subprocess.run([sys.executable, "-m", "anvil.cli", "look", ".", "--order", "wo-1", "--journey"],
                              cwd=self.project, env={**os.environ, "PYTHONPATH": str(ROOT)}, capture_output=True, text=True)
        found = json.loads(proc.stdout)
        self.assertEqual(proc.returncode, 0 if found["passed"] else 1)
        return found

    def test_one_journey_passes_products_with_different_distances(self):
        for gaps in ([130, 420], [210, 360, 520]):
            found = self.rehearse(gaps)
            self.assertTrue(found["passed"], found["error"])
        trace = json.loads((self.project / found["frames"] / "trace.json").read_text())
        self.assertEqual([t["states"][-1]["dispatched"] for t in trace], [["touch"], ["keyboard"]])
        self.assertGreater(trace[0]["states"][-1]["played"]["turns"][0], 0)

    def test_a_product_that_cannot_be_finished_still_fails_and_says_what_was_seen(self):
        plan = json.loads(json.dumps(PLAN))
        plan["complete"]["actions"][0]["play"]["max_ms"] = 3000
        found = self.rehearse([130, 420, 470, 500, 530, 560], plan)
        self.assertFalse(found["passed"])
        self.assertIn("complete: played for 3000 ms", found["error"])
        self.assertIn("On screen", found["error"])


if __name__ == "__main__":
    unittest.main()
