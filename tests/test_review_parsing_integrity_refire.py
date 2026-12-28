"""Review parsing integrity, refire verification run (spec section Refire, S7 to S10).

Every test here states a fact about the wo-gh-16 refire run, so each one skips
unless ANVIL_WORK_ORDER_ID names that order (tests/test_run_evidence_scoping.py).

S7 and S8 compare the tree with the run's base_ref (read from the run's own
report.json) and hold from the checks gate on. S9 and S10 read the run's final
report, which exists only once the line has finished: the checks gate runs
before the reviewer panel, so these two also skip until report.json records an
exit_status. After the run, evaluate them with:

    ANVIL_WORK_ORDER_ID=wo-gh-16 python -m unittest tests.test_review_parsing_integrity_refire
"""
import ast
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from anvil.runner import parse_review  # noqa: E402

ORDER = "wo-gh-16"
RUN_DIR = ROOT / "runs" / ORDER
REPORT = RUN_DIR / "report.json"
THIS_ORDER = os.environ.get("ANVIL_WORK_ORDER_ID") == ORDER

# Spec Refire, Write set: the builder's only surfaces.
BUILDER_WRITE_SET = {
    "anvil/runner.py", "anvil/approver.py", "tools/claude_station.py",
    "docs/EXECUTION.md", "CHANGELOG.md",
} | {f"stations/reviewer-{name}/PROMPT.md" for name in (
    "spec", "security", "tests", "architecture", "design",
    "ux", "platform", "voice", "brand", "facts")}

# Paths other stations of this run write: run artifacts, the test-writer's
# tests, the spec-writer's spec and the work order file itself.
OTHER_STATIONS = ("runs/", "tests/", ".openspec/specs/review-parsing-integrity/", f"work_orders/{ORDER}.json")

# The frozen parser (V2): these functions keep their exact source.
FROZEN_PARSER_FUNCTIONS = ("parse_review", "_review_object", "owner_ruling_value")

# The canonical contract wording (V2), as two source fragments.
CANONICAL_FRAGMENTS = (
    "Your complete answer is exactly one review JSON object written to ",
    "stays as provenance and is never parsed for a review.",
)


def load_report():
    return json.loads(REPORT.read_text(encoding="utf-8"))


def run_finished():
    try:
        return bool(load_report().get("exit_status"))
    except (OSError, ValueError):
        return False


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def base_ref():
    ref = load_report().get("base_ref")
    if not ref:
        raise AssertionError(f"{REPORT} records no base_ref")
    return ref


def at_base(path):
    return git("show", f"{base_ref()}:{path}")


def function_sources(source, names):
    tree = ast.parse(source)
    found = {node.name: ast.get_source_segment(source, node)
             for node in ast.walk(tree) if isinstance(node, ast.FunctionDef) and node.name in names}
    return found


def changed_paths():
    """Paths that differ from base_ref in the working tree, untracked files included."""
    tracked = git("diff", "--name-only", base_ref()).split()
    untracked = git("ls-files", "--others", "--exclude-standard").split()
    return sorted(set(tracked) | set(untracked))


def builder_changes():
    return [p for p in changed_paths() if not p.startswith(OTHER_STATIONS)]


def counted_stations(report):
    return [r["station"] for r in report["decision"]["approver"]["reviews_counted"]]


@unittest.skipUnless(THIS_ORDER, "facts about the wo-gh-16 refire run only")
class TestRefireVerifyDoNotInventS7(unittest.TestCase):
    """S7 (V1): verify, do not invent."""

    def test_every_builder_change_is_inside_the_write_set_s7(self):
        """S7: every file changed outside the other stations' paths is in the builder write set"""
        outside = [p for p in builder_changes() if p not in BUILDER_WRITE_SET]
        self.assertEqual(outside, [], "files changed outside the builder write set")

    def test_builder_output_accounts_for_its_changes_s7(self):
        """S7: with no change the builder output checks S1 to S6; with changes it names each changed file"""
        output = RUN_DIR / "builder.output.md"
        self.assertTrue(output.is_file(), f"missing {output}")
        text = output.read_text(encoding="utf-8")
        changes = builder_changes()
        if changes:
            unnamed = [p for p in changes if p not in text]
            self.assertEqual(unnamed, [], "changed files the builder output does not name with their evidence")
        else:
            missing = [s for s in ("S1", "S2", "S3", "S4", "S5", "S6") if s not in text]
            self.assertEqual(missing, [], "a verification only builder output states how each of S1 to S6 was checked")


@unittest.skipUnless(THIS_ORDER, "facts about the wo-gh-16 refire run only")
class TestRefireParserFrozenS8(unittest.TestCase):
    """S8 (V2): parser, review file format and contract wording frozen."""

    def test_parser_functions_identical_to_base_ref_s8(self):
        """S8: parse_review and its helpers are byte identical to base_ref"""
        current = function_sources((ROOT / "anvil/runner.py").read_text(encoding="utf-8"), FROZEN_PARSER_FUNCTIONS)
        base = function_sources(at_base("anvil/runner.py"), FROZEN_PARSER_FUNCTIONS)
        self.assertEqual(sorted(base), sorted(FROZEN_PARSER_FUNCTIONS))
        for name in FROZEN_PARSER_FUNCTIONS:
            self.assertEqual(current.get(name), base[name], f"{name} changed against base_ref")

    def test_review_file_validator_identical_to_base_ref_s8(self):
        """S8: the wrapper's review file validator (same acceptance rules as parse_review) is unchanged"""
        names = ("validate_review_file",)
        current = function_sources((ROOT / "tools/claude_station.py").read_text(encoding="utf-8"), names)
        base = function_sources(at_base("tools/claude_station.py"), names)
        self.assertIn("validate_review_file", base)
        self.assertEqual(current.get("validate_review_file"), base["validate_review_file"])

    def test_canonical_contract_wording_kept_verbatim_s8(self):
        """S8: the canonical contract sentence appears in runner and wrapper exactly as often as at base_ref"""
        for path in ("anvil/runner.py", "tools/claude_station.py"):
            current = (ROOT / path).read_text(encoding="utf-8")
            base = at_base(path)
            for fragment in CANONICAL_FRAGMENTS:
                self.assertGreater(base.count(fragment), 0, f"{path} at base_ref lacks {fragment!r}")
                self.assertEqual(current.count(fragment), base.count(fragment), f"{path}: {fragment!r}")

    def test_regression_suite_file_unmodified_s8(self):
        """S8: tests/test_review_parsing_integrity.py is unmodified against base_ref"""
        self.assertEqual(git("diff", "--name-only", base_ref(), "--", "tests/test_review_parsing_integrity.py"), "")


@unittest.skipUnless(THIS_ORDER, "facts about the wo-gh-16 refire run only")
@unittest.skipUnless(run_finished(), "the wo-gh-16 run has not finished; its report records no exit_status yet")
class TestRefireRunOutcome(unittest.TestCase):
    """S9 (V3) and S10 (V4): read from the finished run's own report."""

    def setUp(self):
        self.report = load_report()

    def test_counted_reviews_equal_expected_s9(self):
        """S9: reviews_counted names exactly the reviews_expected stations and reviews_uncounted is empty"""
        approver = self.report["decision"]["approver"]
        expected = approver["reviews_expected"]
        self.assertGreater(len(expected), 0)
        self.assertEqual(sorted(counted_stations(self.report)), sorted(expected))
        self.assertEqual(approver.get("reviews_uncounted"), [])

    def test_every_expected_reviewer_counted_from_its_review_file_s9(self):
        """S9: each expected station has a review file parse_review accepts, matching the counted verdict"""
        approver = self.report["decision"]["approver"]
        counted = {r["station"]: r["verdict"] for r in approver["reviews_counted"]}
        for station in approver["reviews_expected"]:
            path = RUN_DIR / f"{station}.review.json"
            self.assertTrue(path.is_file(), f"missing {path}")
            review = parse_review(path.read_text(encoding="utf-8"), station)
            self.assertIsNotNone(review, f"parse_review rejects {path}")
            self.assertEqual(review.station, station)
            self.assertEqual(review.verdict, counted.get(station), f"{station}: file verdict vs counted verdict")

    def test_no_envelope_records_review_parse_failed_s9(self):
        """S9: no envelope under runs/wo-gh-16/envelopes/ records review_parse_failed"""
        failed = sorted(p.name for p in (RUN_DIR / "envelopes").glob("*.json")
                        if json.loads(p.read_text(encoding="utf-8")).get("review_parse_failed"))
        self.assertEqual(failed, [])

    def test_verdict_approved_and_exit_completed_s10(self):
        """S10: verdict approved, exit_status completed"""
        self.assertEqual(self.report.get("verdict"), "approved")
        self.assertEqual(self.report.get("exit_status"), "completed")

    def test_checks_gate_passed_s10(self):
        """S10: the last checks-gate step of the run is recorded as passed"""
        gates = [s for s in self.report["steps"] if s.get("station") == "checks-gate"]
        self.assertGreater(len(gates), 0, "no checks-gate step recorded")
        self.assertEqual(gates[-1].get("status"), "passed")


if __name__ == "__main__":
    unittest.main()
