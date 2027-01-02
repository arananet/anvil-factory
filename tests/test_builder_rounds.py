"""The builder works in rounds: it sees its product and improves it before it delivers (decision 0026)."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for entry in (str(ROOT), str(ROOT / "tools")):
    if entry not in sys.path:
        sys.path.insert(0, entry)

import claude_station  # noqa: E402
from anvil import journey, look  # noqa: E402

# Each call follows the next word of FAKE_SCRIPT: write, same, fail or hang.
FAKE = r'''#!/usr/bin/env python3
import json, os, sys, time
from pathlib import Path
calls = Path(os.environ["FAKE_CALLS"])
n = len(calls.read_text().splitlines()) if calls.exists() else 0
with calls.open("a") as f:
    f.write(json.dumps(sys.argv[1:]) + "\n")
act = os.environ["FAKE_SCRIPT"].split(",")[n]
report = Path("runs/wo-1/builder.output.md")
if "stream-json" in sys.argv: print(json.dumps({"type": "assistant", "message": {"id": "m", "usage": {"input_tokens": 50, "output_tokens": 5}}}), flush=True)
if act != "same":
    Path("product.txt").write_text(f"version {n + 1}")
    report.write_text(f"report {n + 1}")
if act in ("fail", "hang"):
    Path("half-done.txt").write_text("x")
    Path("runs/wo-1/builder.extra.json").write_text("x")
if act == "hang":
    time.sleep(60)
print(json.dumps({"type": "result", "result": "done", "is_error": act == "fail", "num_turns": 1,
                  "usage": {"input_tokens": 50, "output_tokens": 5}}))
'''


class PassTests(unittest.TestCase):
    def run_builder(self, script, passes=4, loop=True, station="builder", git=True, **extra):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.project = Path(folder.name) / "project"
        run = self.project / "runs" / "wo-1"
        run.mkdir(parents=True)
        (self.project / "kept.txt").write_text("kept")
        if git:
            subprocess.run(["git", "init", "-q"], cwd=self.project, check=True)
            (self.project / ".gitignore").write_text("runs/\n")
        binary = Path(folder.name) / "bin" / "claude"
        binary.parent.mkdir()
        binary.write_text(FAKE)
        binary.chmod(0o755)
        packet = run / f"{station}.packet.md"
        packet.write_text(f"# Task packet: {station}\n\n- id: wo-1\n"
                          + (look.packet_section("wo-1", ROOT) if loop else ""))
        calls = Path(folder.name) / "calls"
        env = {k: v for k, v in os.environ.items() if not k.startswith(("ANVIL_", "FAKE_"))}
        env.update(PATH=f"{binary.parent}:{env['PATH']}", ANVIL_PROJECT_ROOT=str(self.project),
                   ANVIL_CONFIGURED_MODEL="test", ANVIL_BUILDER_PASSES=str(passes), FAKE_SCRIPT=script,
                   FAKE_CALLS=str(calls), ANVIL_USAGE_PATH=str(run / "usage.json"),
                   ANVIL_MAX_RUNTIME_TURNS="16", **extra)
        proc = subprocess.run([sys.executable, str(ROOT / "tools/claude_station.py"), str(packet),
                               str(run / f"{station}.output.md")], env=env, cwd=self.project,
                              capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.usage = json.loads((run / "usage.json").read_text())
        notes = run / "builder.passes.json"
        self.notes = json.loads(notes.read_text()) if notes.exists() else None
        return [json.loads(line) for line in calls.read_text().splitlines()]

    def product(self):
        return (self.project / "product.txt").read_text(), (self.project / "runs/wo-1/builder.output.md").read_text()

    def test_passes_end_when_one_changes_nothing(self):
        calls = self.run_builder("write,write,same,write")
        self.assertEqual(len(calls), 3)
        self.assertEqual(self.product(), ("version 2", "report 2"))
        self.assertIn("pass 2 of up to 4", calls[1][1])
        self.assertEqual(self.notes, ["pass 2 improved the product", "pass 3 looked and changed nothing"])
        self.assertEqual(len(self.usage["attempts"]), 3)

    def test_the_number_of_passes_is_a_limit(self):
        self.assertEqual(len(self.run_builder("write,write,write", passes=3)), 3)

    def test_a_failed_pass_is_undone_and_the_last_good_one_is_delivered(self):
        self.run_builder("write,write,fail")
        self.assertEqual(self.product(), ("version 2", "report 2"))
        self.assertFalse((self.project / "half-done.txt").exists())
        self.assertFalse((self.project / "runs/wo-1/builder.extra.json").exists())
        self.assertEqual((self.project / "kept.txt").read_text(), "kept")
        self.assertIn("pass 3 undone", self.notes[-1])

    def test_a_pass_cut_by_the_clock_is_undone_and_measured(self):
        self.run_builder("write,hang", ANVIL_STATION_TIMEOUT_SECONDS="4")
        self.assertEqual(self.product(), ("version 1", "report 1"))
        self.assertIn("timeout", self.notes[-1])
        self.assertTrue(self.usage["complete"])

    def test_tokens_stop_the_passes(self):
        self.assertEqual(len(self.run_builder("write,write", ANVIL_MAX_STATION_TOKENS="40")), 1)
        self.assertIn("no tokens left", self.notes[-1])

    def test_only_a_builder_that_can_look_works_in_passes(self):
        self.assertEqual(len(self.run_builder("write", loop=False)), 1)
        self.assertEqual(len(self.run_builder("write", station="test-writer")), 1)
        self.assertEqual(len(self.run_builder("write", git=False)), 1)

    def test_turns_do_not_limit_the_builder(self):
        self.assertNotIn("--max-turns", self.run_builder("write", passes=1)[0])
        self.assertIn("--max-turns", self.run_builder("write", station="test-writer")[0])

    def test_wrapper_and_packet_name_the_same_section(self):
        for servable in (True, False):
            self.assertIn(claude_station.WORK_LOOP, look.packet_section("wo-1", ROOT, servable))
        self.assertNotIn("anvil.cli look", look.packet_section("wo-1", ROOT, False))


class JourneyQueryTests(unittest.TestCase):
    def test_query_is_optional_and_plain(self):
        journey.validate(journey.example())
        journey.validate({**journey.example(), "query": "seed=7&pace=fast"})
        for bad in ("", "a b", "../x", "a#b", "x" * 201):
            with self.assertRaises(ValueError):
                journey.validate({**journey.example(), "query": bad})


class LookTests(unittest.TestCase):
    def test_steps(self):
        self.assertEqual(look.parse_step("2:hold:KeyD+Space/800"), (2.0, "hold", "KeyD+Space/800"))
        self.assertEqual(look.parse_step("1.5:eval:({a:1}).a"), (1.5, "eval", "({a:1}).a"))
        for bad in ("2:jump:x", "2:press", "2:hold:KeyD"):
            with self.assertRaises(ValueError):
                look.parse_step(bad)

    def test_look_sees_movement_input_and_errors(self):
        try:
            import playwright.sync_api  # noqa: F401
            import PIL  # noqa: F401
        except ImportError:
            self.skipTest("needs the visual extra")
        with tempfile.TemporaryDirectory() as folder:
            project = Path(folder)
            (project / "public").mkdir()
            (project / "public/index.html").write_text(
                "<body style='margin:0;background:#000'><script>window.keys=0;console.error('broken thing');"
                "addEventListener('keydown',()=>{keys++;document.body.style.background='#fff'})</script>")
            (project / "anvil.yaml").write_text(json.dumps({"servable": {
                "static_root": "public", "page_path": "/index.html", "breakpoints": [{"width": 320, "height": 200}]}}))
            report = look.look(project, "wo-1", moments=(0.1, 0.6),
                               steps=[look.parse_step("0.4:press:a"), look.parse_step("0.5:eval:keys")], burst=2)
            self.assertIsNone(report["error"])
            view = report["views"][0]
            self.assertIn("broken thing", " ".join(view["errors"]))
            self.assertEqual(view["results"][0]["value"], 1)
            self.assertEqual(len(view["moments"]), 4)
            self.assertEqual(view["moments"][0]["near_black"], 1)
            self.assertEqual(view["moments"][1]["changed_since_previous"], 1)
            self.assertTrue((project / report["sheets"][0]).is_file())
            proc = subprocess.run([sys.executable, "-m", "anvil.cli", "look", ".", "--order", "wo-1", "--at", "0.1"],
                                  cwd=project, env={**os.environ, "PYTHONPATH": str(ROOT)}, capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertEqual(json.loads(proc.stdout)["look"], 2)


if __name__ == "__main__":
    unittest.main()
