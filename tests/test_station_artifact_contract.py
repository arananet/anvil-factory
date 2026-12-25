"""Regression tests for the station artifact contract (spec: station-artifact-contract).

Scenario map:
  S1  test_prose_channel_with_artifact_is_counted_s1
      test_missing_review_artifact_fails_fast_with_reason_s1
      test_empty_review_artifact_fails_fast_with_reason_s1
  S2  test_abbreviated_literal_bounces_builder_before_reviewers_s2
      test_full_literals_let_reviewers_run_s2
      test_no_declared_literals_behave_as_before_s2
  S3  test_uncounted_reviewer_is_never_silently_approved_s3
      test_all_reviewers_counted_still_approves_s3
      test_aggregate_honesty_unit_s3
  S4  (a) test_empty_captured_output_with_valid_review_json_s4a
      (b) test_extra_output_md_beside_review_file_s4b
      (c) test_builder_chat_summary_bounced_s4c
  S5  covered by the untouched existing suite; the healthy path is asserted in
      test_all_reviewers_counted_still_approves_s3.

Literal gate validates artifacts (spec: literal-gate-artifacts, wo-gh-65).
Unit tests call anvil.gates.validate_builder_report with the builder delta
passed as changed_files=[repo relative paths] and project_dir=<repo root>;
pipeline tests drive the real runner through the fake channel.
  S1  test_lg_s1_literal_in_delta_not_in_report_passes
      test_lg_s1_pipeline_product_literal_passes_and_records_found_in
  S2  test_lg_s2_literal_only_in_report_fails_missing
      test_full_literals_let_reviewers_run_s2 (now writes the literal into the
      product, R1/R8) and test_lg_s2_pipeline_report_only_literal_bounces
  S3  test_lg_s3_literal_nowhere_fails_with_count_finding
      test_lg_s3_empty_delta_fails_naming_zero_files
  S4  test_lg_s4_no_literals_judges_report_only
      test_lg_s4_no_literals_empty_or_missing_report_still_fails
  S5  test_lg_s5_unreadable_members_skipped_and_counted
      test_lg_s5_skipped_member_is_not_searched
"""
import json, re, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from anvil.executor import create_executor
from anvil.gates import validate_builder_report
from anvil.pipeline import load_pipeline
from anvil.runner import run_pipeline
from anvil.scaffold import init_project, scaffold_spec
from anvil.stations import load_registry

ROOT = Path(__file__).resolve().parent.parent
SHA = "67217b9d5c1e0f3a8b2d4e6f7a9c0b1d2e3f4a5b6c7d8e9f0a1b2c3d4c83b86f"

# Fake channel. Behavior per station comes from a JSON plan file:
#   plan[station] = {"stdout": str, "files": {relative_name: text},
#                    "project_files": {repo_relative_name: text}}
# Files are written into runs/<wo>/ (the directory of the packet);
# project_files are written relative to the project root (the product). A marker
# line is appended to calls.log so tests can prove which stations ran.
FAKE = '''
import json, sys
from pathlib import Path
packet = Path(sys.argv[1]); plan = json.load(open(sys.argv[2], encoding="utf-8"))
station = ""
for line in packet.read_text(encoding="utf-8").splitlines():
    if line.startswith("# Task packet:"):
        station = line.split(":", 1)[1].strip(); break
run_dir = packet.parent
with open(Path(sys.argv[2]).parent / "calls.log", "a", encoding="utf-8") as fh:
    fh.write(station + "\\n")
spec = plan.get(station, {})
for name, text in spec.get("files", {}).items():
    (run_dir / name).write_text(text, encoding="utf-8")
project_root = run_dir.parent.parent
for name, text in spec.get("project_files", {}).items():
    target = project_root / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding="utf-8")
sys.stdout.write(spec.get("stdout", ""))
'''

def review_json(station, verdict="pass"):
    return json.dumps({"station": station, "verdict": verdict, "findings": ["Substantive finding for " + station]})

def healthy_plan(sha_text="Report with " + SHA):
    plan = {"builder": {"stdout": "", "files": {"builder.output.md": sha_text}}}
    for st in ("reviewer-spec", "reviewer-security", "reviewer-tests", "reviewer-architecture", "reviewer-design", "reviewer-ux"):
        plan[st] = {"stdout": "", "files": {st + ".review.json": review_json(st)}}
    return plan

class Harness:
    def __init__(self, tmp, plan):
        self.tmp = Path(tmp)
        self.proj = self.tmp / "proj"
        init_project(self.proj, "Demo")
        scaffold_spec(self.proj, "demo-feature", "Demo Feature")
        cfg = json.loads((self.proj / "anvil.json").read_text())
        cfg["checks"] = ["exit 0"]
        (self.proj / "anvil.json").write_text(json.dumps(cfg, indent=2))
        self.plan_dir = self.tmp / "plan"; self.plan_dir.mkdir()
        (self.plan_dir / "fake.py").write_text(FAKE)
        (self.plan_dir / "plan.json").write_text(json.dumps(plan))
        self.executor = create_executor({
            "kind": "command", "timeout_seconds": 60,
            "command": f"{sys.executable} {self.plan_dir / 'fake.py'} {{packet}} {self.plan_dir / 'plan.json'}"})

    def run(self, wo_id, **wo_extra):
        reg = load_registry(ROOT / "stations")
        pipe = load_pipeline(ROOT / "pipelines" / "sdlc-default.json", known_stations=set(reg.ids()))
        wo = {"id": wo_id, "kind": "feature", "title": "Contract test"}
        wo.update(wo_extra)
        report = run_pipeline(self.proj, pipe, wo, registry=reg, executor=self.executor)
        on_disk = json.loads((self.proj / "runs" / wo_id / "report.json").read_text())
        return report, on_disk

    def calls(self):
        p = self.plan_dir / "calls.log"
        return p.read_text().split() if p.exists() else []

def steps_of(report, station):
    return [s for s in report["steps"] if s.get("station") == station]

def reviewers_run(h):
    return [c for c in h.calls() if c.startswith("reviewer")]

class TestArtifactIsResult(unittest.TestCase):
    def test_prose_channel_with_artifact_is_counted_s1(self):
        """S1: channel returns prose, artifact written: the artifact is the result"""
        plan = healthy_plan()
        plan["reviewer-tests"]["stdout"] = "I reviewed everything and it looks great, ship it."
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-s1-prose")
            counted = {c["station"]: c["verdict"] for c in rep["decision"]["approver"]["reviews_counted"]}
            self.assertEqual(counted.get("reviewer-tests"), "pass")
            step = steps_of(rep, "reviewer-tests")[0]
            self.assertEqual(step["status"], "executed")
            review = json.loads((h.proj / "runs" / "wo-s1-prose" / "reviewer-tests.review.json").read_text())
            self.assertEqual(review["verdict"], "pass")

    def test_missing_review_artifact_fails_fast_with_reason_s1(self):
        """S1: artifact missing: station recorded failed with the expected artifact named"""
        plan = healthy_plan()
        plan["reviewer-tests"] = {"stdout": "Here is my review in chat: all good.", "files": {}}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-s1-missing")
            step = steps_of(rep, "reviewer-tests")[0]
            self.assertEqual(step["status"], "failed")
            self.assertIn("reviewer-tests.review.json", step["detail"])
            self.assertIn("missing", step["detail"].lower())
            self.assertNotIn("reviewer-tests", [c["station"] for c in rep["decision"]["approver"]["reviews_counted"]])

    def test_empty_review_artifact_fails_fast_with_reason_s1(self):
        """S1: artifact empty: station recorded failed with the observed state"""
        plan = healthy_plan()
        plan["reviewer-tests"] = {"stdout": "", "files": {"reviewer-tests.review.json": ""}}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-s1-empty")
            step = steps_of(rep, "reviewer-tests")[0]
            self.assertEqual(step["status"], "failed")
            self.assertIn("empty", step["detail"].lower())

class TestBuilderReportValidation(unittest.TestCase):
    def test_abbreviated_literal_bounces_builder_before_reviewers_s2(self):
        """S2: abbreviated sha256 in the builder report: gate fails, loopback to builder, no reviewer runs"""
        abbreviated = "All 159 tests pass. sha256 67217b9d...c83b86f confirmed."
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, healthy_plan(abbreviated))
            _, rep = h.run("wo-s2-abbrev", required_literals=[SHA])
            gate = steps_of(rep, "checks-gate")[0]
            self.assertEqual(gate["status"], "failed")
            self.assertIn(SHA, gate["detail"] + (gate.get("feedback") or "") +
                          (h.proj / "runs" / "wo-s2-abbrev" / "checks-gate.pre-review.output.md").read_text())
            loops = steps_of(rep, "loopback")
            self.assertTrue(loops)
            self.assertEqual(loops[0]["return_to"], "builder")
            self.assertEqual(reviewers_run(h), [])

    def test_full_literals_let_reviewers_run_s2(self):
        """S2: every required literal present in full: validation passes, reviewers run.
        literal-gate-artifacts R1/R8: the literal must be in the builder delta, so
        the builder writes it into a product file as well as the report."""
        plan = healthy_plan()
        plan["builder"]["project_files"] = {"src/sha.txt": "digest " + SHA + "\n"}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-s2-full", required_literals=[SHA])
            self.assertEqual(steps_of(rep, "checks-gate")[0]["status"], "passed")
            self.assertTrue(reviewers_run(h))

    def test_no_declared_literals_behave_as_before_s2(self):
        """S2: field absent: only existence and non-empty are checked"""
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, healthy_plan("any non-empty report"))
            _, rep = h.run("wo-s2-none")
            self.assertEqual(steps_of(rep, "checks-gate")[0]["status"], "passed")
            self.assertTrue(reviewers_run(h))

    def test_empty_builder_report_bounces_s2(self):
        """S2: builder report empty (stub of nothing): validation fails before reviewers"""
        plan = healthy_plan("")
        plan["builder"] = {"stdout": "", "files": {"builder.output.md": ""}}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            h.run("wo-s2-empty")
            self.assertEqual(reviewers_run(h), [])

class TestApproverHonesty(unittest.TestCase):
    def test_uncounted_reviewer_is_never_silently_approved_s3(self):
        """S3: an expected reviewer failed: verdict is not approved and the decision names it"""
        plan = healthy_plan()
        plan["reviewer-architecture"] = {"stdout": "", "files": {}}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            report, rep = h.run("wo-s3-drop")
            self.assertNotEqual(rep["verdict"], "approved")
            self.assertTrue(rep["human_required"])
            text = rep["decision"]["approver"]["rule"]
            self.assertIn("reviewer-architecture", text)
            self.assertNotIn("reviewer-tests", text.split("reviewer-architecture")[0].replace("counted", ""))

    def test_all_reviewers_counted_still_approves_s3(self):
        """S3/S5: every expected reviewer counted: approver behaves as before"""
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, healthy_plan())
            _, rep = h.run("wo-s3-healthy")
            self.assertEqual(rep["verdict"], "approved")
            self.assertTrue(rep["decision"]["approver"]["rule"].startswith("All counted reviews passed."))

    def test_aggregate_honesty_unit_s3(self):
        """S3: approver aggregation with an expected station missing from the counted set"""
        from anvil import approver
        verdict, rule, counted = approver.aggregate_explained(
            [{"station": "reviewer-tests", "verdict": "pass"}],
            expected=["reviewer-tests", "reviewer-ux"],
            uncounted={"reviewer-ux": "failed: review artifact missing"})
        self.assertIn(verdict, {"human_required", "changes_requested"})
        self.assertIn("reviewer-ux", rule)
        self.assertIn("review artifact missing", rule)
        verdict, rule, _ = approver.aggregate_explained(
            [{"station": "reviewer-tests", "verdict": "pass"}],
            expected=["reviewer-tests"], uncounted={})
        self.assertEqual((verdict, rule), ("approved", "All counted reviews passed."))

class TestObservedModes(unittest.TestCase):
    def test_empty_captured_output_with_valid_review_json_s4a(self):
        """S4a: channel output empty while a valid review.json was written: counted, never dropped"""
        plan = healthy_plan()
        plan["reviewer-design"] = {"stdout": "", "files": {
            "reviewer-design.review.json": review_json("reviewer-design", "changes_requested")}}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-s4a")
            counted = {c["station"]: c["verdict"] for c in rep["decision"]["approver"]["reviews_counted"]}
            self.assertEqual(counted.get("reviewer-design"), "changes_requested")
            self.assertNotEqual(rep["verdict"], "approved")

    def test_extra_output_md_beside_review_file_s4b(self):
        """S4b: reviewer writes an extra .output.md next to its review: review still collected"""
        plan = healthy_plan()
        plan["reviewer-architecture"] = {"stdout": "", "files": {
            "reviewer-architecture.review.json": review_json("reviewer-architecture"),
            "reviewer-architecture.scratch.output.md": "scratch working notes"}}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-s4b")
            counted = [c["station"] for c in rep["decision"]["approver"]["reviews_counted"]]
            step = steps_of(rep, "reviewer-architecture")[0]
            self.assertTrue("reviewer-architecture" in counted or
                            (step["status"] == "failed" and "outside" in step["detail"].lower()),
                            "architecture review must be counted or fail with the scope reason")
            self.assertIn("reviewer-architecture", counted)

    def test_builder_chat_summary_bounced_s4c(self):
        """S4c: builder returns a first-person chat summary lacking the required literal"""
        chat = {"builder": {"stdout": "I implemented the change and all 159 tests pass. The sha256 is 67217b9d...c83b86f.",
                            "files": {}}}
        plan = healthy_plan(); plan.update(chat)
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-s4c", required_literals=[SHA])
            self.assertEqual(steps_of(rep, "checks-gate")[0]["status"], "failed")
            self.assertEqual(reviewers_run(h), [])
            self.assertTrue(steps_of(rep, "loopback"))

# ------------------------------------------------ literal-gate-artifacts (wo-gh-65)

LIT = "window.__umbral"


class LiteralGateFixture:
    """A repo root with a builder report under runs/ and product files beside it."""

    def __init__(self, tmp, report_text="Builder report: done."):
        self.root = Path(tmp)
        self.report = self.root / "runs" / "wo-lg" / "builder.output.md"
        self.report.parent.mkdir(parents=True)
        self.report.write_text(report_text, encoding="utf-8")

    def write(self, rel, data):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        if isinstance(data, bytes):
            path.write_bytes(data)
        else:
            path.write_text(data, encoding="utf-8")
        return rel

    def validate(self, literals, changed_files, source="station"):
        return validate_builder_report(self.report, literals, source=source,
                                       changed_files=list(changed_files), project_dir=self.root)


class TestLiteralGateArtifacts(unittest.TestCase):
    # S1 ------------------------------------------------------------------
    def test_lg_s1_literal_in_delta_not_in_report_passes(self):
        """S1: literal in a delta file, absent from the report: passes, found_in names the file"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp, "Built the page. All checks green.")
            page = fx.write("site/index.html", f"<script>{LIT} = {{ready: true}};</script>\n")
            other = fx.write("site/style.css", "body { margin: 0 }\n")
            result = fx.validate([LIT], [page, other])
            self.assertTrue(result["passed"], result["findings"])
            self.assertEqual(result["findings"], [])
            self.assertEqual(result["missing_literals"], [])
            self.assertEqual(result["found_in"], {LIT: [page]})
            self.assertIn(page, result["log"])

    def test_lg_s1_literal_must_match_in_full(self):
        """S1/R1: exact substring only; a case folded or abbreviated literal in the delta fails"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp, f"Report naming {LIT} only.")
            page = fx.write("site/index.html", "WINDOW.__UMBRAL and window.__umb...\n")
            result = fx.validate([LIT], [page])
            self.assertFalse(result["passed"])
            self.assertEqual(result["missing_literals"], [LIT])

    def test_lg_s1_pipeline_product_literal_passes_and_records_found_in(self):
        """S1: pipeline: builder writes the literal into the product, not the report; gate passes, reviewers run"""
        plan = healthy_plan("Built it. Checks pass.")
        plan["builder"]["project_files"] = {"src/page.js": f"{LIT} = 1;\n"}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-lg-s1", required_literals=[LIT])
            gate = steps_of(rep, "checks-gate")[0]
            self.assertEqual(gate["status"], "passed", gate.get("detail"))
            self.assertTrue(reviewers_run(h))
            av = gate["artifact_validation"]
            for key in ("passed", "report", "observed", "report_source",
                        "required_literals", "missing_literals", "findings"):
                self.assertIn(key, av, "R3: existing envelope field kept")
            self.assertTrue(av["passed"])
            self.assertEqual(av["missing_literals"], [])
            self.assertEqual(av["found_in"], {LIT: ["src/page.js"]})

    # S2 ------------------------------------------------------------------
    def test_lg_s2_literal_only_in_report_fails_missing(self):
        """S2: report carries the literal, the delta does not: fails, literal listed missing"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp, f"I set {LIT} on the page as required.")
            page = fx.write("site/index.html", "<p>no marker here</p>\n")
            result = fx.validate([LIT], [page])
            self.assertFalse(result["passed"])
            self.assertEqual(result["missing_literals"], [LIT])
            self.assertFalse(result["found_in"].get(LIT))

    def test_lg_s2_pipeline_report_only_literal_bounces(self):
        """S2: pipeline: literal only in the builder report: gate fails, no reviewer runs"""
        plan = healthy_plan(f"Report with {LIT}")
        plan["builder"]["project_files"] = {"src/page.js": "nothing to see\n"}
        with tempfile.TemporaryDirectory() as tmp:
            h = Harness(tmp, plan)
            _, rep = h.run("wo-lg-s2", required_literals=[LIT])
            gate = steps_of(rep, "checks-gate")[0]
            self.assertEqual(gate["status"], "failed")
            self.assertEqual(gate["artifact_validation"]["missing_literals"], [LIT])
            self.assertEqual(reviewers_run(h), [])

    # S3 ------------------------------------------------------------------
    def test_lg_s3_literal_nowhere_fails_with_count_finding(self):
        """S3: literal absent from report and delta: fails, finding names the literal and files searched"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp, "Report without the marker.")
            files = [fx.write(f"src/f{i}.txt", f"file {i}\n") for i in range(3)]
            result = fx.validate([LIT], files)
            self.assertFalse(result["passed"])
            self.assertEqual(result["missing_literals"], [LIT])
            naming = [f for f in result["findings"] if LIT in f]
            self.assertEqual(len(naming), 1, result["findings"])
            self.assertRegex(naming[0], r"\b3\b", "finding must state the number of delta files searched")

    def test_lg_s3_empty_delta_fails_naming_zero_files(self):
        """S3/R4: empty delta with a declared literal still fails, naming zero files searched"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp, f"Report with {LIT}.")
            result = fx.validate([LIT], [])
            self.assertFalse(result["passed"])
            naming = [f for f in result["findings"] if LIT in f]
            self.assertEqual(len(naming), 1, result["findings"])
            self.assertRegex(naming[0], r"\b0\b")

    # S4 ------------------------------------------------------------------
    def test_lg_s4_no_literals_judges_report_only(self):
        """S4: no literals declared: a present, non-empty report passes whatever the delta holds"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp, "any non-empty report")
            for literals in (None, []):
                for source in ("station", "transcript"):
                    with self.subTest(literals=literals, source=source):
                        result = fx.validate(literals, [], source=source)
                        self.assertTrue(result["passed"], result["findings"])
                        self.assertEqual(result["findings"], [])
                        self.assertEqual(result["missing_literals"], [])
                        self.assertEqual(result["observed"], "present")
            legacy = validate_builder_report(fx.report, [], source="station")
            self.assertTrue(legacy["passed"])

    def test_lg_s4_no_literals_empty_or_missing_report_still_fails(self):
        """S4/R2: report existence and non-emptiness are still judged"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp, "   \n")
            result = fx.validate([], [])
            self.assertFalse(result["passed"])
            self.assertEqual(result["observed"], "empty")
            fx.report.unlink()
            result = fx.validate([], [])
            self.assertFalse(result["passed"])
            self.assertEqual(result["observed"], "missing")

    def test_lg_r2_transcript_report_rejected_when_literals_declared(self):
        """R2: the transcript rule stands for the report even when the delta carries the literal"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp, "captured channel output")
            page = fx.write("src/page.js", f"{LIT} = 1;\n")
            result = fx.validate([LIT], [page], source="transcript")
            self.assertFalse(result["passed"])
            self.assertEqual(result["observed"], "transcript_only")

    # S5 ------------------------------------------------------------------
    def _unreadable_members(self, fx, big_text):
        binary = fx.write("assets/logo.png", b"\x89PNG\r\n\x1a\n\xff\xfe\x00" + LIT.encode() + b"\xc3\x28")
        big = fx.write("data/huge.txt", big_text)
        return binary, big, "src/deleted.js"

    def test_lg_s5_unreadable_members_skipped_and_counted(self):
        """S5: binary, over 2 MB and missing delta members are skipped, counted, never raise"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp)
            binary, big, gone = self._unreadable_members(fx, "x" * (3 * 1024 * 1024))
            good = fx.write("src/page.js", f"{LIT} = 1;\n")
            result = fx.validate([LIT], [binary, big, gone, good])
            self.assertTrue(result["passed"], result["findings"])
            self.assertEqual(result["found_in"], {LIT: [good]})
            self.assertRegex(result["log"], r"(?i)skipped\D{0,40}\b3\b|\b3\b\D{0,40}skipped",
                             "the log must count the three skipped members")

    def test_lg_s5_skipped_member_is_not_searched(self):
        """S5/R5: a literal only inside skipped members (oversize, binary) is missing, without raising"""
        with tempfile.TemporaryDirectory() as tmp:
            fx = LiteralGateFixture(tmp)
            binary, big, gone = self._unreadable_members(fx, LIT + "\n" + "x" * (3 * 1024 * 1024))
            result = fx.validate([LIT], [binary, big, gone])
            self.assertFalse(result["passed"])
            self.assertEqual(result["missing_literals"], [LIT])
            self.assertTrue(any(LIT in f for f in result["findings"]))


if __name__ == "__main__":
    unittest.main()
