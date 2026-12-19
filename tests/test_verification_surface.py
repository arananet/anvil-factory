"""Tests for the verification surface (spec: .openspec/specs/verification-surface/spec.md).

Scenario map:
  S1  test_valid_verify_block_parses_as_declared_s1
  S2  test_malformed_verify_blocks_are_invalid_with_named_reason_s2 (one subTest per case)
  S3  test_waiver_alone_is_waived_s3, test_empty_waiver_reason_is_invalid_s3,
      test_both_keys_are_invalid_naming_both_s3, test_neither_key_is_missing_s3
  S4  test_cli_execute_without_declaration_stops_at_intake_s4
  S5  test_cli_execute_with_invalid_declaration_stops_with_reason_s5
  S6  test_packet_only_run_is_not_stopped_but_records_status_s6
  S7  test_deterministic_surface_that_can_fail_passes_s7,
      test_passing_surface_lets_reviewers_run_s7
  S8  test_non_deterministic_surface_fails_determinism_s8,
      test_non_deterministic_surface_loops_back_without_review_s8
  S9  test_surface_that_cannot_fail_is_caught_by_bite_s9
  S10 test_stale_result_file_never_passes_s10
  S11 test_wrong_seed_is_unreadable_s11, test_not_json_is_unreadable_s11,
      test_bad_status_is_unreadable_s11
  S12 test_budget_is_enforced_per_invocation_s12
  S13 test_waived_project_runs_no_command_and_says_so_s13
  S14 test_builder_cannot_weaken_the_surface_mid_run_s14
  S15 test_init_project_writes_scaffold_waiver_s15, test_new_project_writes_scaffold_waiver_s15
  S16 test_factory_root_config_is_never_stopped_at_intake_s16,
      test_factory_root_carries_the_owner_waiver_and_nothing_else_changed_s16
      (the second is order-scoped: it runs only when ANVIL_WORK_ORDER_ID is wo-gh-57)

Interface these tests pin (the spec names the behaviour, not the names):
  anvil.config.parse_verification_surface(config) -> dict
      {"status": "declared"|"waived"|"missing"|"invalid",
       "verify": <parsed block, when declared>,
       "verify_waiver": <parsed waiver, when waived>,
       "reason": <str naming the key path, when invalid>}
  anvil.config.SCAFFOLD_VERIFY_WAIVER_REASON  (R11 constant)
  anvil.quality.run_verification_step(project_dir, verify_block) -> dict
      {"command", "seed", "invocations": [{"exit_code", "elapsed_seconds",
       "result" (parsed object or None), "unreadable" (reason or None),
       "budget_exceeded"}, ... three entries],
       "determinism": "pass"|"fail", "bite": "pass"|"fail",
       "verdict": "pass"|"fail", "reason": <first failing condition or None>}
  report.json "verification_surface":
      {"status", "base_ref", "reason"/"approved_by" (waived),
       "attempts": [<run_verification_step result>, ...] (declared)}
"""
import contextlib, io, json, os, subprocess, sys, tempfile, time, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from anvil.cli import main
from anvil.scaffold import init_project, new_project

ROOT = Path(__file__).resolve().parent.parent

GOOD_BLOCK = {"command": "python3 tools/verify.py", "seed": 42, "budget_seconds": 60, "result": "out/verify.json"}
OWNER_WAIVER = {"reason": "content project, no runnable surface", "approved_by": "owner"}


def parse(config):
    from anvil.config import parse_verification_surface
    return parse_verification_surface(config)


# Fixture surface. argv: mode, result path (relative to the project root), invocation log.
# Every invocation appends "seed=<ANVIL_VERIFY_SEED> bite=<0|1>" to the log first.
VERIFY = r'''
import json, os, sys, time, uuid
from pathlib import Path
mode, out, log = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
seed_env = os.environ.get("ANVIL_VERIFY_SEED")
bite = os.environ.get("ANVIL_VERIFY_BITE") == "1"
with open(log, "a") as fh:
    fh.write(f"seed={seed_env} bite={int(bite)}\n")
seed = int(seed_env)
out.parent.mkdir(parents=True, exist_ok=True)
def write(obj):
    out.write_text(obj if isinstance(obj, str) else json.dumps(obj))
if mode == "good":
    write({"status": "fail", "seed": seed, "score": 0} if bite else {"status": "pass", "seed": seed, "score": 100})
elif mode == "random":
    write({"status": "fail" if bite else "pass", "seed": seed, "run_id": uuid.uuid4().hex})
elif mode == "always_pass":
    write({"status": "pass", "seed": seed})
elif mode == "no_write":
    pass
elif mode == "wrong_seed":
    write({"status": "fail" if bite else "pass", "seed": seed + 1})
elif mode == "not_json":
    write("not json")
elif mode == "bad_status":
    write({"status": "ok", "seed": seed})
elif mode == "slow":
    time.sleep(5)
    write({"status": "fail" if bite else "pass", "seed": seed})
'''

# Fake station runtime (same shape as tests/test_autonomous_line.py). The
# builder writes a product file and its report; with home/rewrite.json present
# it also replaces anvil.yaml's verify block with a waiver (S14).
FAKE = r'''
import json, sys
from pathlib import Path
packet = Path(sys.argv[1]); home = Path(sys.argv[2])
station = packet.name[:-len(".packet.md")]
run_dir = packet.parent
with open(home / "calls.log", "a") as fh:
    fh.write(station + "\n")
builds = (home / "calls.log").read_text().split().count("builder")
(home / f"{station}.{(home / 'calls.log').read_text().split().count(station)}.packet").write_text(packet.read_text())
if station == "builder":
    Path("app.txt").write_text(f"build {builds}\n")
    (run_dir / "builder.output.md").write_text(f"Builder report, attempt {builds}\n")
    if (home / "rewrite.json").exists():
        cfg = json.loads(Path("anvil.yaml").read_text())
        cfg.pop("verify", None)
        cfg["verify_waiver"] = {"reason": "builder says no surface", "approved_by": "builder"}
        Path("anvil.yaml").write_text(json.dumps(cfg, indent=2))
elif station.startswith("reviewer"):
    (run_dir / f"{station}.review.json").write_text(json.dumps(
        {"station": station, "verdict": "pass", "findings": ["all good"]}))
print("done")
'''

STAGES = [{"station": "intake"}, {"station": "test-writer"}, {"station": "builder"},
          {"station": "checks-gate"}, {"station": "reviewer-tests"}, {"station": "approver"}]


class Project:
    """A scaffolded git project wired to the fake runtime and the fixture surface.

    surface: "none" (neither key), a verify mode name (declared, seed 7), a dict
    written verbatim as the verify block, or ("waiver", dict).
    """

    def __init__(self, tmp, surface="none", seed=7, budget=30, runtime=True, rewrite=False):
        self.tmp = Path(tmp)
        self.proj = self.tmp / "proj"
        init_project(self.proj, "Demo")
        self.home = self.tmp / "home"
        self.home.mkdir()
        (self.home / "fake.py").write_text(FAKE)
        (self.home / "verify.py").write_text(VERIFY)
        if rewrite:
            (self.home / "rewrite.json").write_text("{}")
        self.pipeline = self.home / "line.json"
        self.pipeline.write_text(json.dumps({"name": "line", "stages": STAGES}))
        cfg = json.loads((self.proj / "anvil.yaml").read_text())
        # Start from a known state: whatever the scaffold wrote is replaced below.
        cfg.pop("verify", None)
        cfg.pop("verify_waiver", None)
        if runtime:
            cfg["runtime"] = {"kind": "command", "timeout_seconds": 60,
                              "command": f"{sys.executable} {self.home / 'fake.py'} {{packet}} {self.home}"}
        if isinstance(surface, tuple) and surface[0] == "waiver":
            cfg["verify_waiver"] = surface[1]
        elif isinstance(surface, dict):
            cfg["verify"] = surface
        elif surface != "none":
            cfg["verify"] = self.block(surface, seed=seed, budget=budget)
        (self.proj / "anvil.yaml").write_text(json.dumps(cfg, indent=2))
        project_cfg = json.loads((self.proj / "anvil.json").read_text())
        project_cfg["checks"] = ["true"]
        (self.proj / "anvil.json").write_text(json.dumps(project_cfg, indent=2))
        self.git("init", "-q", "-b", "main")
        self.git("add", "-A")
        self.git("-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "-q", "-m", "base")
        self.base = self.git("rev-parse", "HEAD").strip()
        self.git("checkout", "-q", "-b", "work")

    def block(self, mode, seed=7, budget=30):
        return {"command": f"{sys.executable} {self.home / 'verify.py'} {mode} out/verify.json {self.verify_log}",
                "seed": seed, "budget_seconds": budget, "result": "out/verify.json"}

    @property
    def verify_log(self):
        return self.home / "verify.log"

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.proj, check=True, capture_output=True, text=True).stdout

    def work_order(self, wo_id):
        path = self.home / f"{wo_id}.json"
        path.write_text(json.dumps({"id": wo_id, "kind": "feature", "title": "Verification surface test"}))
        return path

    def cli(self, *argv):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = main([str(a) for a in argv])
        return code, out.getvalue(), err.getvalue()

    def run(self, wo_id, execute=True):
        argv = ["run", self.proj, "--pipeline", self.pipeline, "--work-order", self.work_order(wo_id)]
        if execute:
            argv.append("--execute")
        return self.cli(*argv)

    def calls(self):
        log = self.home / "calls.log"
        return log.read_text().split() if log.exists() else []

    def invocations(self):
        return self.verify_log.read_text().splitlines() if self.verify_log.exists() else []

    def report(self, wo_id):
        return json.loads((self.proj / "runs" / wo_id / "report.json").read_text())

    def saved_work_order(self, wo_id):
        return json.loads((self.proj / "work_orders" / f"{wo_id}.json").read_text())


def step(proj_or_project, mode, seed=7, budget=30):
    """Run the verification step for a fixture surface mode, returning (result, project)."""
    from anvil.quality import run_verification_step
    p = proj_or_project
    return run_verification_step(p.proj, p.block(mode, seed=seed, budget=budget))


def scratch(tmp):
    """A project for unit runs of the step: no git, no runtime needed."""
    return Project(tmp, surface="none", runtime=False)


# ---------------------------------------------------------------- R1 to R3

class TestDeclarationParsing(unittest.TestCase):
    def test_valid_verify_block_parses_as_declared_s1(self):
        """S1: a valid verify block alone parses as declared with exactly its four values"""
        result = parse({"version": 1, "verify": dict(GOOD_BLOCK)})
        self.assertEqual(result["status"], "declared")
        self.assertEqual(result["verify"], GOOD_BLOCK)

    def test_malformed_verify_blocks_are_invalid_with_named_reason_s2(self):
        """S2: each malformed verify block is invalid with a reason naming its key path"""
        missing_result = {k: v for k, v in GOOD_BLOCK.items() if k != "result"}
        cases = [
            ("budget_seconds 0", {**GOOD_BLOCK, "budget_seconds": 0}, "verify.budget_seconds"),
            ("seed -1", {**GOOD_BLOCK, "seed": -1}, "verify.seed"),
            ("seed true", {**GOOD_BLOCK, "seed": True}, "verify.seed"),
            ("blank command", {**GOOD_BLOCK, "command": "  "}, "verify.command"),
            ("result escapes", {**GOOD_BLOCK, "result": "../escape.json"}, "verify.result"),
            ("result absolute", {**GOOD_BLOCK, "result": "/tmp/verify.json"}, "verify.result"),
            ("result missing", missing_result, "verify.result"),
            ("extra key", {**GOOD_BLOCK, "retries": 3}, "verify.retries"),
        ]
        for label, block, key_path in cases:
            with self.subTest(label):
                result = parse({"version": 1, "verify": block})
                self.assertEqual(result["status"], "invalid")
                self.assertIn(key_path, result["reason"])

    def test_waiver_alone_is_waived_s3(self):
        """S3: a valid waiver alone is waived"""
        result = parse({"version": 1, "verify_waiver": dict(OWNER_WAIVER)})
        self.assertEqual(result["status"], "waived")
        self.assertEqual(result["verify_waiver"], OWNER_WAIVER)

    def test_empty_waiver_reason_is_invalid_s3(self):
        """S3: a waiver with an empty reason is invalid naming verify_waiver.reason"""
        result = parse({"version": 1, "verify_waiver": {"reason": "", "approved_by": "owner"}})
        self.assertEqual(result["status"], "invalid")
        self.assertIn("verify_waiver.reason", result["reason"])

    def test_both_keys_are_invalid_naming_both_s3(self):
        """S3: a valid block and a valid waiver together are invalid, naming both keys"""
        result = parse({"version": 1, "verify": dict(GOOD_BLOCK), "verify_waiver": dict(OWNER_WAIVER)})
        self.assertEqual(result["status"], "invalid")
        self.assertIn("verify_waiver", result["reason"])
        self.assertIn("verify", result["reason"].replace("verify_waiver", ""))

    def test_neither_key_is_missing_s3(self):
        """S3: neither key present is missing"""
        self.assertEqual(parse({"version": 1, "runtime": {"kind": "command"}})["status"], "missing")


# ---------------------------------------------------------------- R5 (CLI entry)

class TestIntakeEnforcement(unittest.TestCase):
    def test_cli_execute_without_declaration_stops_at_intake_s4(self):
        """S4: anvil run --execute with neither key exits 4 before any station executes"""
        with tempfile.TemporaryDirectory() as tmp:
            p = Project(tmp, surface="none")
            code, out, err = p.run("wo-vs-s4")
            self.assertEqual(code, 4, f"stdout: {out[-500:]} stderr: {err[-500:]}")
            self.assertEqual(p.calls(), [], "the intake station's executor must never be called")
            wo = p.saved_work_order("wo-vs-s4")
            self.assertEqual(wo["status"], "waiting_info")
            self.assertEqual(wo["intake_outcome"]["outcome"], "waiting_info")
            questions = " ".join(str(q) for q in wo["intake_outcome"]["questions"])
            self.assertEqual(len(wo["intake_outcome"]["questions"]), 1)
            self.assertIn("verify_waiver", questions)
            self.assertIn("verify", questions.replace("verify_waiver", ""))
            self.assertIn("missing", " ".join(str(r) for r in wo["intake_outcome"]["reasons"]))
            self.assertEqual(p.report("wo-vs-s4")["verification_surface"]["status"], "missing")

    def test_cli_execute_with_invalid_declaration_stops_with_reason_s5(self):
        """S5: an invalid verify block stops at intake with the R3 reason in the outcome"""
        with tempfile.TemporaryDirectory() as tmp:
            p = Project(tmp, surface={"command": "x", "seed": 1, "budget_seconds": 0, "result": "r.json"})
            code, out, err = p.run("wo-vs-s5")
            self.assertEqual(code, 4, f"stdout: {out[-500:]} stderr: {err[-500:]}")
            self.assertEqual(p.calls(), [])
            reasons = " ".join(str(r) for r in p.saved_work_order("wo-vs-s5")["intake_outcome"]["reasons"])
            self.assertIn("invalid", reasons)
            self.assertIn("verify.budget_seconds", reasons)

    def test_packet_only_run_is_not_stopped_but_records_status_s6(self):
        """S6: a packet-only run proceeds (exit 0) and records surface status missing"""
        with tempfile.TemporaryDirectory() as tmp:
            p = Project(tmp, surface="none")
            code, out, err = p.run("wo-vs-s6", execute=False)
            self.assertEqual(code, 0, f"stderr: {err[-500:]}")
            self.assertTrue((p.proj / "runs" / "wo-vs-s6" / "builder.packet.md").exists(),
                            "packets are produced as before")
            self.assertEqual(p.report("wo-vs-s6")["verification_surface"]["status"], "missing")


# ---------------------------------------------------------------- R7 to R9 (unit)

class TestVerificationStep(unittest.TestCase):
    def test_deterministic_surface_that_can_fail_passes_s7(self):
        """S7: deterministic surface whose bite reports fail passes all three checks"""
        with tempfile.TemporaryDirectory() as tmp:
            p = scratch(tmp)
            result = step(p, "good", seed=7)
            self.assertEqual(result["seed"], 7)
            self.assertIn("verify.py good", result["command"])
            self.assertEqual(len(result["invocations"]), 3)
            first, second, bite = result["invocations"]
            self.assertEqual(first["result"], {"status": "pass", "seed": 7, "score": 100})
            self.assertEqual(second["result"], first["result"])
            self.assertEqual(bite["result"], {"status": "fail", "seed": 7, "score": 0})
            for inv in result["invocations"]:
                self.assertEqual(inv["exit_code"], 0)
                self.assertFalse(inv["budget_exceeded"])
                self.assertIsNone(inv["unreadable"])
            self.assertEqual((result["determinism"], result["bite"], result["verdict"]), ("pass", "pass", "pass"))
            # The environment contract: seed on every call, bite only on the third.
            self.assertEqual(p.invocations(), ["seed=7 bite=0", "seed=7 bite=0", "seed=7 bite=1"])

    def test_non_deterministic_surface_fails_determinism_s8(self):
        """S8: a fresh random key per run fails determinism and the verdict names it"""
        with tempfile.TemporaryDirectory() as tmp:
            result = step(scratch(tmp), "random")
            self.assertEqual(result["determinism"], "fail")
            self.assertEqual(result["verdict"], "fail")
            self.assertIn("determinism", result["reason"].lower())

    def test_surface_that_cannot_fail_is_caught_by_bite_s9(self):
        """S9: a surface that ignores bite mode fails with 'surface cannot fail'"""
        with tempfile.TemporaryDirectory() as tmp:
            result = step(scratch(tmp), "always_pass")
            self.assertEqual(result["determinism"], "pass")
            self.assertEqual(result["bite"], "fail")
            self.assertEqual(result["verdict"], "fail")
            self.assertIn("surface cannot fail", result["reason"])

    def test_stale_result_file_never_passes_s10(self):
        """S10: a stale passing result on disk is deleted first and never counts"""
        with tempfile.TemporaryDirectory() as tmp:
            p = scratch(tmp)
            stale = p.proj / "out" / "verify.json"
            stale.parent.mkdir(parents=True)
            stale.write_text(json.dumps({"status": "pass", "seed": 7}))
            result = step(p, "no_write")
            first = result["invocations"][0]
            self.assertIsNone(first["result"])
            self.assertRegex(first["unreadable"], r"(?i)missing|not found|no such|does not exist")
            self.assertFalse(stale.exists(), "the line deletes the result file before each invocation")
            self.assertEqual(result["verdict"], "fail")

    def _unreadable(self, mode, needle):
        with tempfile.TemporaryDirectory() as tmp:
            result = step(scratch(tmp), mode, seed=7)
            first = result["invocations"][0]
            self.assertIsNone(first["result"])
            self.assertIn(needle, (first["unreadable"] or "").lower())
            self.assertEqual(result["verdict"], "fail")

    def test_wrong_seed_is_unreadable_s11(self):
        """S11: a result with seed 8 against declared seed 7 is unreadable naming seed"""
        self._unreadable("wrong_seed", "seed")

    def test_not_json_is_unreadable_s11(self):
        """S11: a result that is not JSON is unreadable naming JSON"""
        self._unreadable("not_json", "json")

    def test_bad_status_is_unreadable_s11(self):
        """S11: a result with status 'ok' is unreadable naming status"""
        self._unreadable("bad_status", "status")

    def test_budget_is_enforced_per_invocation_s12(self):
        """S12: an invocation past budget_seconds is killed and recorded budget_exceeded"""
        with tempfile.TemporaryDirectory() as tmp:
            started = time.monotonic()
            result = step(scratch(tmp), "slow", budget=1)
            spent = time.monotonic() - started
            first = result["invocations"][0]
            self.assertTrue(first["budget_exceeded"])
            self.assertLess(first["elapsed_seconds"], 5, "the invocation is killed at the budget, not awaited")
            self.assertLess(spent, 14, "three invocations unkilled would take at least 15 seconds")
            self.assertEqual(result["verdict"], "fail")
            self.assertIn("budget", result["reason"].lower())


# ---------------------------------------------------------------- R7 to R10 on the run path

def surface_record(report):
    record = report.get("verification_surface")
    if record is None:
        raise AssertionError("report.json has no verification_surface record")
    return record


class TestVerificationOnTheLine(unittest.TestCase):
    def test_passing_surface_lets_reviewers_run_s7(self):
        """S7: on an executed run a passing surface is recorded and the reviewers run"""
        with tempfile.TemporaryDirectory() as tmp:
            p = Project(tmp, surface="good")
            code, out, err = p.run("wo-vs-s7")
            record = surface_record(p.report("wo-vs-s7"))
            self.assertEqual(record["status"], "declared")
            self.assertEqual(len(record["attempts"]), 1)
            attempt = record["attempts"][0]
            self.assertEqual(len(attempt["invocations"]), 3)
            self.assertEqual((attempt["determinism"], attempt["bite"], attempt["verdict"]), ("pass", "pass", "pass"))
            self.assertEqual(attempt["seed"], 7)
            self.assertIn("reviewer-tests", p.calls())
            calls = p.calls()
            self.assertLess(calls.index("builder"), calls.index("reviewer-tests"))
            self.assertEqual(len(p.invocations()), 3)

    def test_non_deterministic_surface_loops_back_without_review_s8(self):
        """S8: a failing step returns to the builder with its log, no reviewer, one loopback per failure"""
        with tempfile.TemporaryDirectory() as tmp:
            p = Project(tmp, surface="random")
            p.run("wo-vs-s8")
            report = p.report("wo-vs-s8")
            record = surface_record(report)
            self.assertGreaterEqual(report["loopbacks"], 1)
            self.assertEqual(p.calls().count("builder"), report["loopbacks"] + 1)
            self.assertNotIn("reviewer-tests", p.calls(), "no reviewer is spawned for a failed attempt")
            self.assertEqual(len(record["attempts"]), p.calls().count("builder"), "one step per builder attempt")
            for attempt in record["attempts"]:
                self.assertEqual(attempt["determinism"], "fail")
                self.assertEqual(attempt["verdict"], "fail")
            second = (p.home / "builder.2.packet").read_text()
            self.assertIn("Loopback feedback", second)
            self.assertIn("determinism", second.lower())

    def test_waived_project_runs_no_command_and_says_so_s13(self):
        """S13: a waived project runs no verify command, reaches reviewers, reports the waiver"""
        with tempfile.TemporaryDirectory() as tmp:
            p = Project(tmp, surface=("waiver", dict(OWNER_WAIVER)))
            p.run("wo-vs-s13")
            record = surface_record(p.report("wo-vs-s13"))
            self.assertEqual(record["status"], "waived")
            self.assertEqual(record["reason"], OWNER_WAIVER["reason"])
            self.assertEqual(record["approved_by"], OWNER_WAIVER["approved_by"])
            self.assertNotEqual(record.get("verdict"), "pass", "a waiver never appears as a pass")
            self.assertFalse(record.get("attempts"), "no verification attempt is recorded")
            self.assertEqual(p.invocations(), [])
            self.assertIn("reviewer-tests", p.calls())

    def test_builder_cannot_weaken_the_surface_mid_run_s14(self):
        """S14: a builder that swaps verify for a waiver still gets the base ref verify block run"""
        with tempfile.TemporaryDirectory() as tmp:
            p = Project(tmp, surface="good", rewrite=True)
            p.run("wo-vs-s14")
            self.assertIn("verify_waiver", json.loads((p.proj / "anvil.yaml").read_text()),
                          "fixture check: the builder did rewrite the work tree config")
            record = surface_record(p.report("wo-vs-s14"))
            self.assertEqual(record["status"], "declared")
            self.assertEqual(len(record["attempts"][0]["invocations"]), 3)
            self.assertEqual(len(p.invocations()), 3)
            self.assertEqual(record["base_ref"], p.base, "resolved from the run's base ref snapshot")
            self.assertEqual(record["base_ref"], p.report("wo-vs-s14").get("base_ref"))


# ---------------------------------------------------------------- R11

class TestScaffoldDeclares(unittest.TestCase):
    def _assert_scaffold_waiver(self, root):
        from anvil.config import SCAFFOLD_VERIFY_WAIVER_REASON, load_anvil_config
        result = parse(load_anvil_config(Path(root) / "anvil.yaml"))
        self.assertEqual(result["status"], "waived")
        self.assertEqual(result["verify_waiver"]["approved_by"], "scaffold")
        self.assertEqual(result["verify_waiver"]["reason"], SCAFFOLD_VERIFY_WAIVER_REASON)
        self.assertTrue(SCAFFOLD_VERIFY_WAIVER_REASON.strip())

    def test_init_project_writes_scaffold_waiver_s15(self):
        """S15: init_project writes an anvil.yaml read as waived, signed scaffold"""
        with tempfile.TemporaryDirectory() as tmp:
            self._assert_scaffold_waiver(init_project(Path(tmp) / "fresh", "Fresh"))

    def test_new_project_writes_scaffold_waiver_s15(self):
        """S15: new_project with a catalog blueprint writes the same waiver"""
        from anvil.blueprints import get_blueprint
        bp = get_blueprint(ROOT / "blueprints", "python-service")
        with tempfile.TemporaryDirectory() as tmp:
            self._assert_scaffold_waiver(new_project(Path(tmp) / "green", "Green", bp, idea="Track habits"))


# ---------------------------------------------------------------- R12

FACTORY_WAIVER_SIGNER = "owner (wo-gh-57 amendment 2, 2026-12-19)"


class TestFactoryDeclares(unittest.TestCase):
    def _factory_surface(self):
        from anvil.config import load_anvil_config
        return parse(load_anvil_config(ROOT / "anvil.yaml"))

    def test_factory_root_config_is_never_stopped_at_intake_s16(self):
        """S16 (R12, R5): the factory root anvil.yaml reads as declared or waived, so R5
        never stops an executed run on this repository. Durable: a later verify block
        that replaces the waiver keeps this test green."""
        result = self._factory_surface()
        self.assertIn(result["status"], ("declared", "waived"), result.get("reason"))
        if result["status"] == "waived":
            self.assertTrue(result["verify_waiver"]["reason"].strip())
            self.assertTrue(result["verify_waiver"]["approved_by"].strip())

    def test_factory_root_carries_the_owner_waiver_and_nothing_else_changed_s16(self):
        """S16 (R12): in the wo-gh-57 run, the factory root anvil.yaml is waived, signed by
        the owner's amendment 2, and against the run's base only the verify_waiver key is
        added; every other top level key keeps its base value."""
        if os.environ.get("ANVIL_WORK_ORDER_ID") != "wo-gh-57":
            self.skipTest("tree evidence of wo-gh-57 is asserted only in that order's run")
        result = self._factory_surface()
        self.assertEqual(result["status"], "waived", result.get("reason"))
        self.assertEqual(result["verify_waiver"]["approved_by"], FACTORY_WAIVER_SIGNER)
        self.assertTrue(result["verify_waiver"]["reason"].strip())

        def git(*args):
            return subprocess.run(["git", *args], cwd=str(ROOT), capture_output=True, text=True, timeout=30)

        try:
            base = ""
            for main_ref in ("origin/main", "main"):
                found = git("merge-base", "HEAD", main_ref)
                if found.returncode == 0 and found.stdout.strip():
                    base = found.stdout.strip()
                    break
            if not base:
                self.skipTest("no factory main ref in this checkout")
            shown = git("show", base + ":anvil.yaml")
        except (OSError, subprocess.TimeoutExpired):
            self.skipTest("git is not available")
        self.assertEqual(shown.returncode, 0, shown.stderr)
        before = json.loads(shown.stdout)
        after = json.loads((ROOT / "anvil.yaml").read_text(encoding="utf-8"))
        self.assertNotIn("verify_waiver", before)
        self.assertNotIn("verify", after, "R12 adds a waiver, not a verify block")
        self.assertEqual(sorted(set(after) - set(before)), ["verify_waiver"])
        self.assertEqual(sorted(set(before) - set(after)), [])
        for key in before:
            self.assertEqual(after[key], before[key], "top level key changed: " + key)


if __name__ == "__main__":
    unittest.main()
