"""Reviewer reliability across the runtime wrapper, file contract and panel."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from anvil import review_contract
from anvil.runner import parse_review
from test_station_timeout import Wrapper, WRAPPER, clean_env
from test_station_artifact_contract import Harness, healthy_plan, steps_of
from tools.claude_station import validate_review_file


FAKE = r'''#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
prompt = sys.argv[2]
path = Path("runs/wo-1/reviewer-tests.review.json")
fix = "Review file correction needed" in prompt
if fix:
    Path("correction.txt").write_text(prompt)
if fix and not os.getenv("ALWAYS_BAD"):
    path.write_text(json.dumps({"station":"reviewer-tests","verdict":"pass","findings":["checked"]}))
elif os.getenv("MALFORMED"):
    path.write_text('{"station":"reviewer-tests","verdict":"pass","findings":"incorrect"}')
reply = {"type":"result","result":""}
if not os.getenv("UNKNOWN"):
    reply["usage"] = {"input_tokens":10,"output_tokens":5}
print(json.dumps(reply))
'''


class Reliability(unittest.TestCase):
    def test_empty_reply_and_invalid_file_get_one_correction(self):
        for env in ({}, {"MALFORMED": "1"}):
            with self.subTest(env=env), tempfile.TemporaryDirectory() as tmp:
                wrapper = Wrapper(tmp, FAKE)
                proc, output, data = wrapper.run("reviewer-tests", **env)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                self.assertEqual(len(data["attempts"]), 2)
                metadata = output.with_name("reviewer-tests.correction.json")
                self.assertTrue(json.loads(metadata.read_text())["recovered"])
                prompt = (wrapper.proj / "correction.txt").read_text()
                self.assertIn("runs/wo-1/reviewer-tests.review.json", prompt)
                if env:
                    self.assertIn("findings must be an array", prompt)

    def test_two_invalid_attempts_never_generate_a_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, output, data = Wrapper(tmp, FAKE).run("reviewer-tests", ALWAYS_BAD="1")
            self.assertEqual(len(data["attempts"]), 2)
            metadata = output.with_name("reviewer-tests.correction.json")
            self.assertFalse(json.loads(metadata.read_text())["recovered"])
            self.assertFalse(output.with_name("reviewer-tests.review.json").exists())

    def test_no_extra_call_when_unfunded(self):
        for env in ({"ANVIL_MAX_ATTEMPTS": "1"}, {"ANVIL_MAX_STATION_TOKENS": "10"},
                    {"ANVIL_MAX_STATION_TOKENS": "100", "UNKNOWN": "1"}):
            with self.subTest(env=env), tempfile.TemporaryDirectory() as tmp:
                wrapper = Wrapper(tmp, FAKE)
                _, _, data = wrapper.run("reviewer-tests", **env)
                self.assertEqual(len(data["attempts"]), 1)
                self.assertFalse((wrapper.proj / "correction.txt").exists())

    def test_both_validators_reject_ambiguous_json(self):
        station = "reviewer-tests"
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "review.json"
            for fields in ('"verdict":"fail","verdict":"pass"', '"verdict":[]',
                           '"verdict":"pass","findings":[4]', '"verdict":"pass","findings":"ok"'):
                text = '{"station":"reviewer-tests",' + fields + '}'
                path.write_text(text)
                self.assertIsNone(parse_review(text, station))
                self.assertFalse(validate_review_file(path, station)[0])

    def test_manifest_rejects_wrong_missing_duplicate_and_blank_references(self):
        paths = ["current/trace.json", "current/recovery.png"]
        self.assertEqual(review_contract.packet_paths(review_contract.instruction(paths)), paths)
        obj = {"station": "reviewer-tests", "verdict": "pass", "findings": ["Recovered"]}
        good = [{"path": p, "observation": "Return to trail"} for p in paths]
        for items in ([], good[:1], good + good, [*good, {"path": "old/trace.json"}],
                      [good[0], dict(good[1], observation=" ")]):
            with self.assertRaises(ValueError):
                review_contract.validate(json.dumps(dict(obj, evidence=items)), "reviewer-tests", paths)

    def test_visual_failure_cannot_pass_or_lose_findings(self):
        obj = {"station": "reviewer-ux", "verdict": "pass",
               "compliance": {"verdict": "pass", "findings": []},
               "quality": {"verdict": "fail", "findings": ["Controls overlap"]}}
        self.assertIsNone(parse_review(json.dumps(obj), "reviewer-ux"))
        obj["verdict"] = "fail"
        review = parse_review(json.dumps(obj), "reviewer-ux")
        self.assertEqual(review.findings, ["Controls overlap"])

    def test_wrapper_corrects_a_pass_missing_its_evidence(self):
        fake = r'''#!/usr/bin/env python3
import json, sys
from pathlib import Path
obj = {"station":"reviewer-tests", "verdict":"pass", "findings":["Retry worked"]}
if "Review file correction needed" in sys.argv[2]:
    assert "include the evidence array" in sys.argv[2]
    obj["evidence"] = [{"path":"trace.json", "observation":"Retry returned to the trail"}]
Path("runs/wo-1/reviewer-tests.review.json").write_text(json.dumps(obj))
print(json.dumps({"type":"result","result":"done"}))
'''
        with tempfile.TemporaryDirectory() as tmp:
            wrapper = Wrapper(tmp, fake)
            run = wrapper.proj / "runs" / "wo-1"
            packet = run / "reviewer-tests.packet.md"
            output = run / "reviewer-tests.output.md"
            packet.write_text("# Task packet: reviewer-tests\n- id: wo-1\n" +
                              review_contract.instruction(["trace.json"]))
            env = clean_env(PATH=f"{wrapper.bin}:{os.environ['PATH']}",
                            ANVIL_PROJECT_ROOT=str(wrapper.proj), ANVIL_CONFIGURED_MODEL="fixture")
            proc = subprocess.run([sys.executable, str(WRAPPER), str(packet), str(output)],
                                  env=env, cwd=wrapper.proj, capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            metadata = json.loads((run / "reviewer-tests.correction.json").read_text())
            self.assertTrue(metadata["recovered"])
            self.assertEqual(metadata["attempts"], 2)

    def test_panel_metrics_ignore_stale_corrections(self):
        plan = healthy_plan()
        plan["reviewer-spec"]["files"]["reviewer-spec.correction.json"] = '{"correction_used":true}'
        plan["reviewer-tests"]["files"] = {}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            run = h.proj / "runs" / "wo-panel"
            run.mkdir(parents=True)
            (run / "reviewer-security.correction.json").write_text("{}")
            _, report = h.run("wo-panel")
            panel = report["decision"]["approver"]
            metrics = panel["reliability"]
            self.assertEqual(metrics["completed"], metrics["required"] - 1)
            self.assertEqual(metrics["corrections"], 1)
            self.assertEqual(metrics["recovery_rate"], 1)
            self.assertFalse(steps_of(report, "reviewer-security")[0]["correction_used"])
            self.assertNotEqual(report["verdict"], "approved")
