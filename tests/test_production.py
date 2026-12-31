import json
import os
from datetime import datetime, timezone
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from anvil.metering import Ledger
from anvil.operations import portfolio
from anvil.outcomes import OutcomePolicy
from anvil.performance import filter_practices, metrics
from anvil.production import preflight, validate_change


class Production(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.project = self.root / "project"
        self.project.mkdir()
        probe = self.root / "probe"
        probe.write_text("#!/bin/sh\nexit 0\n")
        probe.chmod(0o700)
        self.cfg = dict(probe="probe", release_adapter="probe", owner_minutes=5,
                        anchor="sample", examples=[dict(input="a", expected="A")],
                        holdouts=[dict(input="b", expected="B")],
                        fixed_fee_cents={"builder": 3, "reviewer-tests": 1},
                        station_cents={"builder": 6, "reviewer-tests": 1}, cap_cents=7,
                        lesson=dict(references=["spec"], criteria=["outputs"], vocabulary=["case"]),
                        isolated_runtime=dict(image="local@sha256:abc"),
                        builder_attempts=2, repeatable=True, repeats=3)

    def policy(self, **updates):
        (self.root / "wo.json").write_text(json.dumps(dict(self.cfg, **updates)))
        return OutcomePolicy(self.project, self.root, "wo")

    def test_missing_operator(self):
        with patch.dict(os.environ, {"ANVIL_PRODUCTION": "1"}, clear=True):
            with self.assertRaisesRegex(ValueError, "POLICY_DIR"):
                OutcomePolicy.load(self.project, "wo")

    def test_refuse_before_charge(self):
        stages = ["builder", "reviewer-tests"]
        preflight(self.policy(), stages, False, None)
        for config in [dict(repeats=1), dict(lesson={}), dict(isolated_runtime=None),
                       dict(holdouts=self.cfg["examples"]), dict(builder_attempts=3)]:
            with self.assertRaises(ValueError):
                preflight(self.policy(**config), stages, False, None)
        with self.assertRaises(ValueError):
            preflight(self.policy(), stages, True, None)
        self.assertFalse((self.root / "charges.sqlite").exists())

    def test_one_sizing_answers_everyone(self):
        from anvil.production import dispatches, published
        visual = dict(batch_frames=True, free=False)
        config = dict(self.cfg, visual=visual, builder_attempts=6,
                      fixed_fee_cents={"builder": 3, "reviewer-tests": 1, "visual_judge": 2},
                      station_cents={"builder": 18, "reviewer-tests": 2, "visual_judge": 16}, cap_cents=36)
        self.assertEqual(dispatches(config), {"builder": 6, "reviewer-tests": 1, "visual_judge": 8})
        self.assertEqual(dispatches(dict(config, visual=dict(free=True)), (), [{}, {}])["visual_judge"], 80)
        policy = self.policy(**{k: config[k] for k in config if k != "visual"})
        policy.visual = visual
        plan, warnings = published(policy, ["builder", "checks-gate", "reviewer-tests"], max_loopbacks=2)
        self.assertEqual(plan["builder"], dict(dispatches=6, fee_cents=3, required_cents=18,
                                               partition_cents=18, funded=True))
        self.assertTrue(plan["visual_judge"]["funded"])
        self.assertEqual(len(warnings), 1)
        self.assertIn("reviewer-tests is funded for 2 dispatches, fewer than the 3 rounds", warnings[0])

    def test_mechanism(self):
        validate_change(dict(metric="delivery_rate", improvement=.1, verify="next ten orders"))
        with self.assertRaises(ValueError):
            validate_change(dict(metric="log_size", improvement=.1, verify="audit"))

    def test_recovery_no_second_budget(self):
        args = (50, 1, (10000, 20000), {"builder": 50}, self.root / "ledger", "test")
        ledger = Ledger(*args, identity="run")
        self.assertFalse(ledger.plan({"builder": (2, 20, 16)})["builder"]["feasible"])
        ledger.reserve_call("builder", 10, 30, lambda n: ("ok", dict(input_tokens=10, output_tokens=30, total_tokens=40)))
        ledger.guard.close()
        restored = Ledger(*args, identity="run", resume=True)
        self.addCleanup(restored.guard.close)
        self.assertEqual(restored.rows, ledger.rows)
        with self.assertRaises(ValueError):
            restored.reserve_call("builder", 10, 1, self.fail)

    def test_portfolio(self):
        folder = self.project / "runs" / "wo"
        folder.mkdir(parents=True)
        report = dict(verdict="approved", run_id="r", built_at="2026-01-01T00:00:00+00:00",
                      deployment_status="deployed_verified", verify_results=[dict(status="pass")],
                      outcome=dict(order_spent_cents={"builder": 17}))
        (folder / "report.json").write_text(json.dumps(report))
        now = datetime(2026, 1, 9, tzinfo=timezone.utc)
        (self.project / "runs" / "orphan").mkdir()
        result = portfolio([self.project], now)
        self.assertEqual(result["other_runs"], [])
        from anvil.operations import dashboard
        result["undelivered"][0]["questions"] = ["<script>"]
        self.assertNotIn("<script>", dashboard(result))
        self.assertEqual((result["overdue"], result["known_sunk_usd"]), (1, .17))
        (self.project / "merge_records").mkdir()
        (self.project / "merge_records/wo.json").write_text(json.dumps(dict(merged=True, work_order_id="wo", run_id="r")))
        self.assertFalse(portfolio([self.project], now)["undelivered"])

    def test_demotion_persists_and_removes_attribution(self):
        policy = self.policy(practice_window=2)
        policy.rows = [dict(practices=["weak"] if i > 1 else [], delivered=i < 2) for i in range(4)]
        for active in (policy, self.policy()):
            resolution = dict(resolved={"builder": ["weak", "safe"]})
            entries = {"weak": dict(enforcement="prompt"), "safe": dict(enforcement="gate")}
            filter_practices(active, entries, resolution)
            self.assertEqual(resolution["resolved"]["builder"], ["safe"])

    def test_rejection_metrics(self):
        sample = dict(order="wo", run="r", domain="game", samples=[], passed=True, verdict="approved",
                      at="2026", excellence="pass", iterations=2, iteration_budget=3)
        (self.root / "r.sample").write_text(json.dumps(sample))
        (self.root / "r.release").write_text(json.dumps(dict(delivered=False, reason="quality", owner_minutes=3)))
        result = metrics(self.root)["by_type"]["game"]
        self.assertEqual(result["quality_rejection"]["rate"], 1)
        self.assertEqual(result["excellence"]["rate"], 0)

    def exercise_decision(self, reject):
        from tests.test_autonomous_line import Line, DEPLOY
        import sys
        fixture = self.root / "fixture"
        fixture.mkdir()
        line = Line(fixture, DEPLOY)
        launcher = self.root / "station"
        launcher.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{line.home}/fake.py" "$1" "{line.home}"\n')
        launcher.chmod(0o700)
        (self.root / "probe").write_text('#!/bin/sh\ncat "$1/app.txt"\n')
        release = self.root / "release"
        release.write_text("""#!/usr/bin/env python3
import json, sys
payload = json.load(sys.stdin)
print(json.dumps(dict(ok=True, revision="verified", run_id=payload["run_id"])))
""")
        release.chmod(0o700)
        for case in self.cfg["examples"] + self.cfg["holdouts"]:
            case["expected"] = "build 2\n"
        for station in ("intake", "test-writer"):
            self.cfg["fixed_fee_cents"][station] = self.cfg["station_cents"][station] = 1
        self.policy(cap_cents=9, release_adapter="release",
                    isolated_runtime=dict(launcher="station", isolation_verified=True))
        with patch.dict(os.environ, ANVIL_PRODUCTION="1", ANVIL_POLICY_DIR=str(self.root)):
            result = line.cli("run", line.proj, "--pipeline", line.pipeline,
                              "--work-order", line.work_order("wo"), "--execute")
            self.assertEqual(result[0], 3, result)
            self.assertFalse(list(self.root.glob("*.release")))
            if reject:
                result = line.cli("reject", line.proj, "wo", "--by", "edu", "--minutes", 2, "--reason", "quality")
                self.assertEqual(result[0], 0, result)
                self.assertEqual(metrics(self.root)["by_type"]["general"]["quality_rejection"]["rate"], 1)
                self.assertNotEqual(line.cli("approve", line.proj, "wo", "--by", "edu")[0], 0)
            else:
                result = line.cli("approve", line.proj, "wo", "--by", "edu", "--release-minutes", 4)
                self.assertEqual(result[0], 0, result)
                self.assertEqual(portfolio([line.proj])["within_24h"], 1)

    def test_quality_decision(self):
        self.exercise_decision(True)

    def test_one_action_release(self):
        self.exercise_decision(False)

    def test_quarterly(self):
        from anvil.performance import quarterly
        change = dict(metric="delivery_rate", improvement=.2, verify="compare games")
        rows = [dict(domain="games", at="2026-10-05", settled=True, delivered=i < 2,
                     mechanism=change if i > 1 else None) for i in range(4)]
        self.assertEqual(quarterly(rows)[0]["recommendation"], "retire")
        self.assertEqual(quarterly(rows[1:])[0]["recommendation"], "insufficient_data")
