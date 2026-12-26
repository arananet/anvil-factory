The tests for this order are in place. S1–S5 each have tests, and the new tests fail against the pre-build code for the right reasons. The full suite shows only the 7 known base failures. One thing to know first: they don't fail on the current tree, because run 1's implementation is already there.

**Baseline:** run 1's commit 7ffe242 is on this branch. It already holds the builder's `anvil/gates.py` and `anvil/runner.py` changes and the run-1 test-writer's tests in `tests/test_station_artifact_contract.py`. So the new tests pass now. To check that they would fail before the build, I ran them in a separate throwaway worktree with `gates.py` and `runner.py` put back to base 3acc15f:
- **Result:** 56 tests ran, with 3 failures and 13 errors.
- **13 unit-level errors:** `validate_builder_report()` does not accept `changed_files` yet. That means the new interface is missing, not that the setup is broken.
- **3 assertion failures:** the S1 and S2 pipeline tests fail on gate status, and the new R1 check in S9 fails because the runner does not pass `changed_files`.
- **Older tests:** the pre-existing artifact-contract tests pass against base.

**Scenario → test** (`tests/test_station_artifact_contract.py`):

| Scenario | Tests |
|---|---|
| S1 | `test_lg_s1_literal_in_delta_not_in_report_passes`, `test_lg_s1_literal_must_match_in_full`, `test_lg_s1_pipeline_product_literal_passes_and_records_found_in` |
| S2 | `test_lg_s2_literal_only_in_report_fails_missing`, `test_lg_s2_pipeline_report_only_literal_bounces`, `test_full_literals_let_reviewers_run_s2` (changed in run 1 so the literal lands in a product file) |
| S3 | `test_lg_s3_literal_nowhere_fails_with_count_finding`, `test_lg_s3_empty_delta_fails_naming_zero_files` |
| S4 | `test_lg_s4_no_literals_judges_report_only`, `test_lg_s4_no_literals_empty_or_missing_report_still_fails`, plus the existing `test_no_declared_literals_behave_as_before_s2` |
| S5 | `test_lg_s5_unreadable_members_skipped_and_counted`, `test_lg_s5_skipped_member_is_not_searched` |
| R2 | `test_lg_r2_transcript_report_rejected_when_literals_declared` |
| R1 (runner passes the delta) | `test_s9_completeness_never_reruns_the_suite_or_literal_check` in `tests/test_station_budgets_completeness.py` (my edit) |

**My changes this refire:** only `tests/test_station_budgets_completeness.py`. I added assertions but no new test methods, and weakened or removed nothing:
- **S9 spy:** it now records keyword arguments too. For each call it checks that `changed_files` is passed, contains the builder's `src/feature.py`, and uses repo-relative paths, and that `project_dir` is the project. This covers R1's rule that the runner passes the list in and computes no second delta.
- **S4 stub:** I added `found_in: {}` so the stub matches the new result shape. It is stubbed with any arguments, so nothing else needed changing.

**Project check:** `python -m unittest discover -s tests -p 'test_*.py'` gave `Ran 898 tests … FAILED (failures=6, errors=1, skipped=17)`. The 898 is the same count as before my change. The 7 failures are exactly the environment-dependent base failures the owner amendment lists under issue #63: TestHumanGate ×3, TestApprovalPolicy ×2 and WrapperEvidenceTests ×2. No failures come from this order. The full log is at `/tmp/wo65-full.log`.

**Not covered:** R7 (scope fence) has no scenario and can only be checked from the diff. As the spec-writer noted, `.openspec/specs/station-artifact-contract` S2 and S4(c) still describe matching literals against the report text. The spec is frozen and outside the write set, so I left it alone.
{"model": "claude-opus-5-5"}
