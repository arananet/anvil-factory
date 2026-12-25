I've added 12 tests for the five scenarios (S1–S5) in `tests/test_station_artifact_contract.py`, and all 12 fail now, as they should before the build. The full project check gives `Ran 898 tests … FAILED (failures=8, errors=14, skipped=17)`. That is 7 failures already present before my change, plus 15 from the new tests (12 test methods, one of which has 4 subtests). Nothing is committed.

**Baseline:** 886 tests, `failures=6, errors=1, skipped=17`, all in `test_autonomous_line`, `test_governed_delivery` and `test_token_efficiency`, outside this order's files. They fail identically after my change.

**Added:** 12 tests in a new `TestLiteralGateArtifacts` class.
- **Unit tests (10):** they call the real `anvil.gates.validate_builder_report`, using real files in a temporary directory.
- **Pipeline tests (2):** they drive the real `run_pipeline`. To make that possible, the fake channel in the test file can now also write `project_files` (product files under the project root, which land in the builder delta).

| Scenario | Tests |
|---|---|
| S1 | `test_lg_s1_literal_in_delta_not_in_report_passes`, `test_lg_s1_literal_must_match_in_full`, `test_lg_s1_pipeline_product_literal_passes_and_records_found_in` (also checks that every existing envelope field is kept and `found_in` is added, R3) |
| S2 | `test_lg_s2_literal_only_in_report_fails_missing`, `test_lg_s2_pipeline_report_only_literal_bounces` |
| S3 | `test_lg_s3_literal_nowhere_fails_with_count_finding` (finding names the literal and "3" files searched), `test_lg_s3_empty_delta_fails_naming_zero_files` |
| S4 | `test_lg_s4_no_literals_judges_report_only` (also calls without the delta argument, the old way), `test_lg_s4_no_literals_empty_or_missing_report_still_fails`, `test_lg_r2_transcript_report_rejected_when_literals_declared` |
| S5 | `test_lg_s5_unreadable_members_skipped_and_counted` (a binary file, a 3 MB file and a missing path, with the log counting 3 skipped), `test_lg_s5_skipped_member_is_not_searched` |

**Why they fail now:**
- The 10 unit tests raise `TypeError: unexpected keyword argument 'changed_files'`, because the function doesn't take the delta yet.
- The S1 pipeline test fails because the gate still fails a run whose product carries the literal.
- The S2 pipeline test fails because the gate still passes a run where only the report carries the literal.

**Edited:** one existing test, `test_full_literals_let_reviewers_run_s2`. Its builder now also writes the literal into a product file. It was asserting the old rule (literal in the report is enough), which R1 and R8 replace; its assertions are unchanged and it still passes. `tests/test_station_budgets_completeness.py` needs no change, because its stub and spy accept any arguments.

**Decisions for the builder** (the spec doesn't name these):
- **How the delta is passed:** I chose `validate_builder_report(report, literals, source=..., changed_files=[repo-relative paths], project_dir=root)`. If the builder picks different names, only the `LiteralGateFixture.validate` helper changes.
- **Shape of `found_in`:** the tests expect a mapping from each literal to a list of paths, for example `{"window.__umbral": ["src/page.js"]}`.
- **Size limit:** the oversize file is 3 MB, so the tests hold whether "2 MB" means 2,000,000 bytes or 2 × 1024 × 1024.
- **What "searched" counts:** I didn't test whether R4's count of files searched includes the skipped ones; the spec writer raised the same question. The S3 test uses only readable files, so it holds either way.

**Not covered:** R7 (out-of-scope files stay unchanged) has no scenario and isn't tested here; it can only be checked against the diff. None of the new tests assert facts about this order's own run, so none needs the `ANVIL_WORK_ORDER_ID` skip, and none compare timings.

The full log is at `/tmp/full.log`.
{"model": "claude-opus-5-5"}
