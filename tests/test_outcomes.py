import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from anvil.outcomes import OutcomePolicy, delivery_state
from tests.test_continuous_run_accounting import WO, Scripted, make_project, run


class OutcomeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.project = make_project(tmp.name)
        self.root = Path(tmp.name) / "control"
        self.root.mkdir()
        env = patch.dict(os.environ, ANVIL_POLICY_DIR=str(self.root))
        env.start()
        self.addCleanup(env.stop)
        probe = self.root / "probe"
        probe.write_text('#!/bin/sh\nread arg\ncat "$1/$arg"\n')
        probe.chmod(0o700)
        fees = dict.fromkeys(["intake", "spec-writer", "test-writer", "builder"], 5)
        self.cfg = dict(probe="probe", anchor="Exact response", builder_attempts=2,
                        examples=[dict(input="public\n", expected="OK")],
                        holdouts=[dict(input="private\n", expected="secret-answer")],
                        cap_cents=25, fixed_fee_cents=fees, station_cents=dict(fees, builder=10))
        self.save()

    def save(self):
        (self.root / (WO + ".json")).write_text(json.dumps(self.cfg))

    def build(self, private="secret-answer"):
        def on_call(station):
            if station == "builder":
                (self.project / "public").write_text("OK" if runtime.calls.count("builder") == 2 else "wrong")
                (self.project / "private").write_text(private)
        runtime = Scripted(on_call=on_call)
        report = run(self.project, runtime)
        self.assertEqual(runtime.calls.count("builder"), 2, report.get("termination_reason"))
        return report

    def test_unpriced_assessment_requires_explicit_free_adapter(self):
        self.cfg.update(visual=dict(free=True), explorer=dict(goal="Win", adapter="bot", steps=5))
        self.save()
        with self.assertRaisesRegex(ValueError, "explorer"):
            OutcomePolicy.load(self.project, WO).check_assessment_budget()
        self.cfg["explorer"]["free"] = True
        self.save()
        OutcomePolicy.load(self.project, WO).check_assessment_budget()

    def test_second_pass_gets_public_observation(self):
        report = self.build()
        self.assertTrue(report["outcome"]["passed"])
        packet = (self.project / "runs" / WO / "builder.packet.md").read_text()
        self.assertIn("wrong", packet)
        self.assertNotIn("secret-answer", packet)
        self.assertAlmostEqual(report["cost"]["total"], .25)

    def test_private_failure_reaches_review_with_checks_on_record(self):
        # Owner ruling 2026-12-30: at the attempt limit the outcome
        # checks stop being a wall. The run continues past the builder
        # with the failure on the record; it no longer ends gate_failed
        # before the checks gate and the review panel.
        report = self.build("wrong")
        self.assertNotEqual(report["verdict"], "gate_failed")
        self.assertFalse(report["outcome"]["passed"])
        last = report["outcome"]["attempts"][-1]
        self.assertEqual((last["excellence"], last["holdouts"]), ("pass", "fail"))
        self.assertNotIn("secret-answer", json.dumps(report))
        builder = [s for s in report["steps"] if s["station"] == "builder"][-1]
        self.assertEqual(builder["outcome_checks"], "not_passed_at_attempt_limit")
        self.assertTrue(any(s["station"] == "checks-gate" and s["status"] != "not_run"
                            for s in report["steps"]))

    def test_partition_stops_before_retry(self):
        self.cfg["station_cents"]["builder"] = 5
        self.save()
        runtime = Scripted()
        report = run(self.project, runtime)
        self.assertEqual(report["verdict"], "budget_exceeded")
        self.assertEqual(runtime.calls.count("builder"), 1)
        self.assertIsNone(OutcomePolicy.load(self.project, WO).charge("builder"))

    def test_reject_project_policy(self):
        with patch.dict(os.environ, ANVIL_POLICY_DIR=str(self.project)):
            with self.assertRaises(ValueError):
                OutcomePolicy.load(self.project, WO)

    def test_delivery_requires_checks(self):
        report = dict(verdict="approved", deployment_status="deployed_verified")
        self.assertEqual(delivery_state(report), "awaiting_delivery_evidence")
        report["verify_results"] = [dict(status="pass")]
        self.assertEqual(delivery_state(report), "verified_deployment")
        report["verify_results"].append(dict(status="fail"))
        self.assertEqual(delivery_state(report), "awaiting_delivery_evidence")

    def test_probe_failure_stops_before_review(self):
        (self.root / "probe").chmod(0o600)
        report = run(self.project, Scripted())
        self.assertEqual(report["verdict"], "gate_failed")
        self.assertIn("error", report["outcome"]["attempts"][0])

    def test_rewritten_test_is_reported(self):
        def modify(station):
            if station in ("builder", "test-writer"):
                (self.project / "test_contract.py").write_text(station)
        report = run(self.project, Scripted(on_call=modify))
        self.assertEqual(report["verdict"], "gate_failed")
        step = next(s for s in report["steps"] if s["station"] == "builder")
        self.assertEqual(step["test_writer_files_changed"], ["test_contract.py"])

    def test_delivery_panel_needs_matching_merge_and_evidence(self):
        from datetime import datetime, timezone
        from anvil.statuspage import delivery_panel
        report = dict(work_order_id=WO, run_id="current", built_at="2026-04-01T00:00:00+00:00",
                      verdict="approved", deployment_status="deployed_verified",
                      verify_results=[dict(status="pass")], cost=dict(total=0, measured_steps=0))
        merges = {WO: dict(merged=True, run_id="previous")}
        now = datetime(2026, 4, 9, tzinfo=timezone.utc)
        html = delivery_panel([report], merges, now)
        self.assertIn("age 8d", html)
        self.assertIn("run cost unknown", html)
        merges[WO]["run_id"] = "current"
        self.assertIn("1 merged and verified live", delivery_panel([report], merges, now))

    def test_probe_executes_actual_artifact(self):
        (self.root / "probe").write_text('#!/bin/sh\nexec /bin/sh "$1/product.sh"\n')
        (self.project / "product.sh").write_text('read value\nprintf "%s" "$value"\n')
        policy = OutcomePolicy.load(self.project, WO)
        self.assertFalse(policy.inspect("first build"))
        self.assertFalse(policy.inspect("unchanged"))
        self.assertEqual(policy.history[-1]["excellence"], "fail")
        (self.project / "product.sh").write_text(
            'read value\ncase "$value" in public) printf OK;; private) printf secret-answer;; esac\n')
        self.assertTrue(policy.verify())

    def test_total_survives_reopening_policy(self):
        policy = OutcomePolicy.load(self.project, WO)
        self.assertEqual(policy.charge("builder"), 5)
        reopened = OutcomePolicy.load(self.project, WO)
        self.assertEqual(reopened.charge("builder"), 5)
        self.assertIsNone(reopened.charge("builder"))
        self.assertEqual(reopened.summary()["order_spent_cents"], {"builder": 10})

    def test_cli_review_approval_and_verified_deploy(self):
        from tests.test_autonomous_line import Line, DEPLOY
        line = Line(self.root.parent, DEPLOY, deploy={"command": "cp app.txt shipped.txt",
                                                     "verify": ["cmp app.txt shipped.txt"]})
        (self.root / "probe").write_text('#!/bin/sh\ncat "$1/app.txt"\n')
        for case in self.cfg["examples"] + self.cfg["holdouts"]:
            case["expected"] = "build 2\n"
        for station in ("reviewer-tests", "observer"):
            self.cfg["fixed_fee_cents"][station] = 5
            self.cfg["station_cents"][station] = 5
        self.cfg["cap_cents"] = 35
        self.save()
        wo = line.work_order(WO)
        code, _, err = line.cli("run", line.proj, "--pipeline", line.pipeline,
                                "--work-order", wo, "--execute")
        self.assertEqual(code, 3, err)
        self.assertFalse((line.proj / "shipped.txt").exists())
        self.assertEqual(line.calls()[-3:], ["builder", "builder", "reviewer-tests"])
        self.assertEqual(line.cli("approve", line.proj, WO, "--by", "test-owner")[0], 0)
        code, _, err = line.cli("resume", line.proj, WO, "--pipeline", line.pipeline, "--execute")
        self.assertEqual(code, 0, err)
        self.assertEqual(line.report(WO)["delivery_state"], "verified_deployment")

    def test_recover_before_builder_does_not_pay_for_intake_again(self):
        from tests.test_continuous_run_accounting import registry, sdlc_pipeline, injected_error
        from anvil.runner import run_pipeline
        from anvil.model import WorkOrder
        self.cfg.update(cap_cents=30)
        self.cfg["station_cents"]["builder"] = 15
        self.save()
        run(self.project, Scripted(script={"builder": injected_error}))
        reg = registry()
        runtime = Scripted()
        result = run_pipeline(self.project, sdlc_pipeline(reg), WorkOrder(id=WO, kind="feature", title="Accounting"),
                              registry=reg, executor=runtime, resume={"recover": True})
        self.assertEqual(runtime.calls, ["builder", "builder"])
        self.assertEqual(result.outcome["order_spent_cents"]["intake"], 5)

    def test_reserve_and_reconcile(self):
        self.cfg["metered_gateway"] = {"endpoint": "https://gateway.invalid"}
        self.cfg["max_call_cents"] = self.cfg.pop("fixed_fee_cents")
        self.save()
        policy = OutcomePolicy.load(self.project, WO)
        fee = policy.charge("intake")
        with self.assertRaises(ValueError):
            policy.settle("intake", fee, 6)
        self.assertEqual(policy.settle("intake", fee, 2), 2)
        self.assertEqual(OutcomePolicy.load(self.project, WO).order_spent["intake"], 2)

    def test_strict_mounts(self):
        from anvil.executor import sandbox_command, ExecutorError
        cfg = dict(kind="docker", image="pinned", strict=True, network="none")
        with self.assertRaises(ExecutorError):
            sandbox_command("test", cfg, self.project, {}, ["/extra:/extra"])
        cmd, env = sandbox_command("test", cfg, self.project, {"ANVIL_POLICY_DIR": str(self.root)})
        self.assertNotIn("ANVIL_POLICY_DIR", env)
        self.assertIn("none", cmd)

    def test_release_rolls_back_on_post_release_failure(self):
        from tests.test_autonomous_line import Line, DEPLOY
        from anvil.operations import release
        line = Line(self.root.parent, DEPLOY)
        (self.root / "probe").write_text('#!/bin/sh\ncat "$1/app.txt"\n')
        for case in self.cfg["examples"] + self.cfg["holdouts"]:
            case["expected"] = "build 2\n"
        self.cfg["fixed_fee_cents"]["reviewer-tests"] = 5
        self.cfg["station_cents"]["reviewer-tests"] = 5
        self.cfg.update(cap_cents=30, release_adapter="ship", owner_minutes=5)
        self.save()
        ship = self.root / "ship"
        ship.write_text('''#!/usr/bin/env python3
import json, sys
r=json.load(sys.stdin)
with open("actions", "a") as f:
    print(r["action"],file=f)
print(json.dumps(dict(ok=not r["action"].startswith("health/"),run_id=r["run_id"],revision="abc")))
''')
        ship.chmod(0o700)
        self.assertEqual(line.cli("run", line.proj, "--pipeline", line.pipeline,
                                  "--work-order", line.work_order(WO), "--execute")[0], 3)
        with self.assertRaises(ValueError):
            release(line.proj, WO, 6)
        self.assertEqual(line.cli("approve", line.proj, WO, "--by", "edu")[0], 0)
        self.assertTrue(release(line.proj, WO, 6)["owner_overrun"])
        self.assertTrue(release(line.proj, WO, 6)["delivered"])
        self.assertFalse(release(line.proj, WO, None, monitor=True)["delivered"])
        self.assertEqual(line.report(WO)["deployment_status"], "rolled_back")
        self.assertEqual((self.root / "actions").read_text().splitlines().count("deploy"), 1)

    def test_repeated_checks_and_dollar_metrics(self):
        from anvil.performance import metrics
        self.cfg.update(repeats=4, satisfaction=.75)
        self.save()
        self.build()
        summary = metrics(self.root)
        self.assertEqual(summary["by_type"]["general"]["satisfaction"]["n"], 4)
        self.assertEqual(summary["usd"], .25)
        self.assertIsNone(summary["usd_per_delivery"])
