# Test writer: wo-gh-16 refire (verification run)

## Added
`tests/test_review_parsing_integrity_refire.py`: 11 tests for the new Refire scenarios S7 to S10. S1 to S6 are still covered by the 21 tests in `tests/test_review_parsing_integrity.py`, which is unchanged (S8 requires that).

## Scenario map
| Scenario | Tests |
|---|---|
| S7 (V1, verify do not invent) | `test_every_builder_change_is_inside_the_write_set_s7`, `test_builder_output_accounts_for_its_changes_s7` |
| S8 (V2, parser frozen) | `test_parser_functions_identical_to_base_ref_s8` (parse_review, _review_object, owner_ruling_value), `test_review_file_validator_identical_to_base_ref_s8`, `test_canonical_contract_wording_kept_verbatim_s8`, `test_regression_suite_file_unmodified_s8` |
| S9 (V3, full count from review files) | `test_counted_reviews_equal_expected_s9`, `test_every_expected_reviewer_counted_from_its_review_file_s9` (real parse_review on each runs/wo-gh-16/<station>.review.json, verdict must match the counted verdict), `test_no_envelope_records_review_parse_failed_s9` |
| S10 (V4, run acceptance) | `test_verdict_approved_and_exit_completed_s10`, `test_checks_gate_passed_s10` |

## Scoping
- Every test skips unless `ANVIL_WORK_ORDER_ID=wo-gh-16`. base_ref comes from the run's own report.json and is not hard coded.
- S9 and S10 also skip until report.json records an `exit_status`. In sdlc-default the checks gate runs before the reviewer panel, so asserting the final report at the gate would always fail and block the run. After the run, evaluate them with:
  `ANVIL_WORK_ORDER_ID=wo-gh-16 python -m unittest tests.test_review_parsing_integrity_refire`
- No wall clock comparisons.

## Fail now, for the right reason
- With ANVIL_WORK_ORDER_ID=wo-gh-16 at this point in the run: S8 passes 4 of 4, because nothing has been changed yet. S7 write set passes. `test_builder_output_accounts_for_its_changes_s7` FAILS: the builder.output.md left from the earlier run does not state checks for S1 to S6 (`['S1'..'S6'] != []`). S9 and S10 skip because the run has not finished.
- S9 and S10 were also run with the skip removed against the prior 2026-11-03 report (`git show HEAD:runs/wo-gh-16/report.json`) and the existing review files and envelopes. All 5 fail for the right reasons: 2 of 5 counted, `parse_review rejects runs/wo-gh-16/reviewer-spec.review.json`, 3 envelopes with review_parse_failed, no exit_status, and no checks-gate step.
- Expected after a clean verification only build: S7 and S8 pass, since no write set change is the intended outcome. They can only fail if the builder invents changes or touches the parser.

## Suite
- Baseline: 898 tests (operator, main 41c8a78). Now 909 (+11 added, 0 edited, 0 removed).
- `python -m unittest discover -s tests -p 'test_*.py'` in a clean environment (`env -i PATH HOME`): `Ran 909 tests ... OK (skipped=28)`.
- In this station's raw shell the same command reports 6 failures and 1 error, all outside the new file and all caused by the environment. 5 are human gate and approval policy tests that fail because of GITHUB_ACTOR and the related GITHUB_* identity variables, which the checks gate removes. 2 are test_token_efficiency wrapper tests that fail because of the nested Claude session variables. They pass once those variables are removed.

## Not covered
- The parts of S7 and S8 that need judgment ("each change maps to a named defect with evidence", "unless V1 evidence justifies the change") are left to the reviewers. The tests only check that the builder output names every changed file and that the canonical wording is still there verbatim.
{"model": "claude-opus-5-5"}
