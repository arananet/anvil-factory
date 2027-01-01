"""A reference per moment of the product (decision 0024)."""
import hashlib
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from anvil import excellence, iteration, journey, production

try:
    from PIL import Image
except ImportError:
    Image = None


@unittest.skipUnless(Image, "visual extra unavailable")
class ReferenceScenes(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.scenes = self.root / "design/reference/scenes"
        self.scenes.mkdir(parents=True)
        self.folder = self.root / "journey-x"
        self.folder.mkdir()
        self.traces = []
        for w, h in ((20, 40), (40, 20)):
            states = []
            for i, phase in enumerate(journey.PHASES):
                Image.new("RGB", (w, h), (i * 40, 0, 0)).save(self.scenes / f"{w}x{h}-{phase}.png")
                Image.new("RGB", (w, h), (0, i * 40, 0)).save(self.folder / f"{w}x{h}-{phase}.png")
                states.append(dict(phase=phase, frame=f"{w}x{h}-{phase}.png"))
            self.traces.append(dict(viewport=[w, h], states=states))

    def policy(self):
        found = iteration.scenes(self.root)
        private = {key: dict(reference=name, sha256=hashlib.sha256((self.root / name).read_bytes()).hexdigest())
                   for key, name in found.items()}
        return SimpleNamespace(history=[], project=self.root, root=self.root, fees={}, limit=2, visual=dict(
            reference="none.png", judge="judge", width=20, height=40, batch_frames=True, scenes=private))

    def test_each_frame_is_judged_against_its_own_moment(self):
        policy = self.policy()
        answer = dict(scores=dict.fromkeys(excellence.RUBRICS["visual"], 9), feedback="same moment")
        def judge(root, name, request):
            references = [f["reference"] for f in request["frames"].values()]
            self.assertEqual(len(set(references)), 10)
            return dict.fromkeys(request["frames"], answer)
        with patch.object(excellence, "adapter", side_effect=judge):
            self.assertTrue(excellence.grade_states(policy, self.folder, self.traces)["passed"])
            del policy.visual["scenes"]["40x20/complete"]
            with self.assertRaisesRegex(ValueError, "40x20/complete"):
                excellence.grade_states(policy, self.folder, self.traces)

    def test_builder_and_judge_share_the_scenes(self):
        policy = self.policy()
        shared = {key: item["sha256"] for key, item in policy.visual["scenes"].items()}
        production.agree_scenes(policy, shared)
        production.agree_scenes(SimpleNamespace(visual={}), {})
        with self.assertRaises(ValueError):
            production.agree_scenes(policy, {})
        with self.assertRaises(ValueError):
            production.agree_scenes(SimpleNamespace(visual={}), shared)
        policy.visual["scenes"]["20x40/entry"]["sha256"] = shared["20x40/entry"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "changed"):
            production.agree_scenes(policy, shared)

    def test_builder_sees_every_moment_beside_its_reference(self):
        frames, pairs = iteration.comparisons(self.root, self.folder, self.traces, [], None)
        self.assertEqual(pairs, ["journey-x/scenes-20x40.png", "journey-x/scenes-40x20.png"])
        with Image.open(self.root / pairs[0]) as tall, Image.open(self.root / pairs[1]) as wide:
            self.assertEqual(tall.size, (256 * 5, 1024))
            self.assertEqual(wide.size, (1280, 320 * 5))
            self.assertEqual(wide.getpixel((10, 1590)), (160, 0, 0))
            self.assertEqual(wide.getpixel((1270, 1590)), (0, 160, 0))

    def test_owner_sees_each_screen_under_its_scene(self):
        from anvil import standard
        found = {key: self.root / name for key, name in iteration.scenes(self.root).items()}
        frames = {f"20x40-{p}": self.folder / f"20x40-{p}.png" for p in journey.PHASES}
        plain = standard.sheet(frames, [self.scenes / "20x40-entry.png"], self.root / "a.png", height=40)
        paired = standard.sheet(frames, [], self.root / "b.png", height=40, scenes=found)
        with Image.open(plain) as one, Image.open(paired) as two:
            self.assertEqual((one.height, two.height), (16 + 80, 16 + 160))

    def test_scene_names(self):
        (self.scenes / "20x40-story.png").write_bytes(b"other moments may stay")
        self.assertEqual(len(iteration.scenes(self.root)), 10)
        (self.scenes / "phone-entry.png").write_bytes(b"x")
        with self.assertRaises(ValueError):
            iteration.scenes(self.root)

    def test_long_journey(self):
        plan = journey.example()
        plan["complete"]["actions"] = [{"press": "Space"}] * journey.MAX_ACTIONS
        journey.validate(plan)
        plan["complete"]["actions"].append({"press": "Space"})
        with self.assertRaisesRegex(ValueError, "24"):
            journey.validate(plan)


PAGE = """<!doctype html><body style="margin:0;background:#fff"><div id=f style="position:absolute;width:20px;height:40px;
left:100px;top:160px;background:#000"></div><script>
const t=window.app={x:110,y:200,start(){t.on=1}};onkeydown=e=>{if(e.code==='ArrowRight'){t.x=210;f.style.left='200px';f.style.background='#a00'}}
</script>"""


@unittest.skipUnless(Image and os.environ.get("ANVIL_BROWSER_TESTS"), "browser tests are opt in")
class Motion(unittest.TestCase):
    def setUp(self):
        import functools
        import http.server
        import threading
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "index.html").write_text(PAGE)
        Image.new("RGB", (900, 180), (0, 0, 200)).save(self.root / "ref.png")
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(self.root))
        handler.log_message = lambda *a: None
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{server.server_port}/"
        self.cfg = dict(viewport=[640, 400], source="app", start="start", x="x", y="y", size=60, reference="ref.png",
                        poses=[dict(keys=[], frames=2, ms=30), dict(keys=["ArrowRight"], frames=3, ms=30)])

    def test_the_character_is_followed_and_shown_under_the_reference(self):
        journey.motion(self.url, self.root, self.root, self.cfg)
        with Image.open(self.root / "scenes-motion.png") as sheet:
            self.assertEqual(sheet.size, (900, 360))
            self.assertEqual(sheet.getpixel((90, 90))[2] > 150, True)
            still, running = sheet.getpixel((108, 180 + 90)), sheet.getpixel((4 * 180 + 108, 180 + 90))
            self.assertLess(still[0], 60)
            self.assertGreater(running[0], 120)

    def test_telemetry_that_points_nowhere_is_named(self):
        with self.assertRaisesRegex(ValueError, "feet of the figure"):
            journey.motion(self.url, self.root, self.root, dict(self.cfg, x="missing"))
        with self.assertRaisesRegex(ValueError, "window.app.begin is missing"):
            journey.motion(self.url, self.root, self.root, dict(self.cfg, start="begin"))
        with self.assertRaises(ValueError):
            journey.validate_motion(dict(self.cfg, poses=[]))


if __name__ == "__main__":
    unittest.main()
