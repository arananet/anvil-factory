I added 11 tests in `tests/test_review_parsing_integrity_refire.py` for the four new verification scenarios (S7–S10). The project check passes in a clean environment: **909 tests, OK, 28 skipped** (898 before, +11, nothing edited or removed). In this station's own shell the same command shows 6 failures and 1 error, all in other test files; they pass once the GitHub and nested-Claude variables are removed.

The existing 21 tests in `tests/test_review_parsing_integrity.py` already cover S1–S6. I didn't touch that file, because S8 requires it to stay unchanged.

| Scenario | Tests |
|---|---|
| S7: builder changes only what it can justify | `test_every_builder_change_is_inside_the_write_set_s7`, `test_builder_output_accounts_for_its_changes_s7` |
| S8: parser and contract wording unchanged | `test_parser_functions_identical_to_base_ref_s8`, `test_review_file_validator_identical_to_base_ref_s8`, `test_canonical_contract_wording_kept_verbatim_s8`, `test_regression_suite_file_unmodified_s8` |
| S9: every expected reviewer counted from its review file | `test_counted_reviews_equal_expected_s9`, `test_every_expected_reviewer_counted_from_its_review_file_s9` (runs the real `parse_review` on each `runs/wo-gh-16/<station>.review.json`), `test_no_envelope_records_review_parse_failed_s9` |
| S10: run approved and completed | `test_verdict_approved_and_exit_completed_s10`, `test_checks_gate_passed_s10` |

**When they run:**
- Every test skips unless `ANVIL_WORK_ORDER_ID=wo-gh-16`. The base ref comes from the run's own `report.json`, not a hard-coded commit.
- S9 and S10 also skip until `report.json` records an `exit_status`. In sdlc-default the checks gate runs before the reviewers, so checking the final report at the gate would fail every time and block the run. After the run, check them with `ANVIL_WORK_ORDER_ID=wo-gh-16 python -m unittest tests.test_review_parsing_integrity_refire`.

**Do they fail now, for the right reason:**
- `test_builder_output_accounts_for_its_changes_s7` fails right now: the builder report left from the November run doesn't say how S1–S6 were checked.
- I also ran S9 and S10 with the skip forced off against the 2026-11-03 report. All 5 fail for the right reasons: only 2 of 5 reviews counted, `reviewer-spec.review.json` rejected by the parser, 3 envelopes marked `review_parse_failed`, and no `exit_status` or checks-gate step.
- The S8 tests and the S7 write-set test pass now and will keep passing as long as nothing changes, which is the expected result of this verification run. They only fail if the builder makes changes it can't justify or touches the parser.

**The 7 failures in this station's shell:** 5 are human-gate and approval-policy tests that fail because of the GitHub actor variables. The checks gate strips those before running, and the tests pass without them. The other 2 are `test_token_efficiency` wrapper tests that fail because of the nested Claude session variables, and pass in a clean environment.

**Not covered by tests:** whether each builder change is backed by real evidence is a judgement for the reviewers. The tests only check that the builder report names every changed file and that the contract wording is still there word for word.

The handoff is in `runs/wo-gh-16/test-writer.output.md`.