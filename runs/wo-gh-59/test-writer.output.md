I've updated `tests/test_finding_refutation.py` (the only file changed) to match the revised spec. The 6 new or reworked tests fail now, each because the build hasn't happened yet. Apart from those 6, the full suite fails exactly the 7 tests that already fail at base 13244db.

**Project check** (`python -m unittest discover -s tests -p 'test_*.py'`, with `ANVIL_WORK_ORDER_ID=wo-gh-59`):
- **Base 13244db** (run in a temporary worktree): `Ran 886 tests … FAILED (failures=6, errors=1, skipped=17)`. These are the 7 failures the owner accepted.
- **Run branch:** `Ran 919 tests … FAILED (failures=10, errors=3, skipped=17)`. Compared by test id, the only new failures are these 6:

| Test | Why it fails now |
|---|---|
| `test_s9_diff_lines` | `diff_lines` doesn't exist yet (AttributeError) |
| `test_s9_diff_lines_two_hunks_and_two_files` | same |
| `test_s5_refuter_failed_reason_is_capped` | the reason is 5030 characters; the cap is 300 |
| `test_s8_new_side_line_13_is_in_diff` | a context line on the new side is still treated as pre-existing |
| `test_s21_finding_citing_removed_code_is_not_pre_existing` | a finding that cites removed lines is still treated as pre-existing |
| `test_s16_untrusted_diff_cannot_close_its_fence` | the packet has no data notice, and a ``` line inside the diff closes the fence early |

**Counts:** the file had 27 tests from attempt 1 and now has 33. I added 6, rewrote 2 for S9 (they move from the old `changed_lines` to `diff_lines`), and added one assertion to an S15 test. I edited no test that exists at base.

**Scenario → test**
- S1 `test_s1_confirmed_finding_blocks`
- S2 `test_s2_refuted_finding_does_not_block`
- S3 `test_s3_fail_review_with_all_findings_refuted_no_longer_blocks` and `test_s3_fail_review_with_one_confirmed_finding_still_rejects`
- S4 `test_s4_unverifiable_finding_is_a_note`
- S5 `test_s5_refuter_failure_keeps_an_in_diff_finding_blocking`, `test_s5_refuter_failed_reason_is_capped` (new) and `test_s5_refuter_failed_reason_caps_invalid_output` (new)
- S6 `test_s6_blocking_review_without_findings_keeps_its_verdict`
- S7 two `test_s7_*` tests
- S8 `test_s8_extract_citations`, `test_s8_range_citation_on_a_changed_line_is_in_diff`, `test_s8_new_side_line_13_is_in_diff` (new) and `test_s8_finding_without_citation_is_disproved_not_pre_existing`
- S9 `test_s9_diff_lines` and `test_s9_diff_lines_two_hunks_and_two_files` (rewritten)
- S10 `test_s10_loopback_refutes_only_what_changed` and `test_s10_reuse_twice_keeps_the_original_attempt`
- S11 `test_s11_without_previous_nothing_is_reused`
- S12 `test_s12_records_are_written_beside_the_untouched_review`
- S13 `test_s13_without_refutation_the_aggregation_is_unchanged`
- S14 `test_s14_honesty_rule_applies_after_refutation`
- S15 `test_s15_refuter_is_built_in_and_outside_the_registry` (now also checks that `stations/finding-refuter/` doesn't exist) and `test_s15_nothing_under_stations_or_decisions_changed` (new, guarded)
- S16 `test_s16_each_finding_gets_a_fresh_packet` and `test_s16_untrusted_diff_cannot_close_its_fence` (new)
- S17 `test_s17_reviewer_noise_per_station`
- S18 `test_s18_all_refuted_review_is_not_carried` and `test_s18_runner_is_byte_identical_to_the_base_ref` (guarded)
- S19 `test_s19_owner_ruling_is_untouched`
- S20 `test_s20_only_the_allowed_write_set_changed` (guarded)
- S21 `test_s21_finding_citing_removed_code_is_not_pre_existing` (new)

"Guarded" means the test skips unless `ANVIL_WORK_ORDER_ID=wo-gh-59`, as `tests/test_run_evidence_scoping.py` requires; that suite still passes.

**Partly covered:** S20's other piece of evidence, that the failing test ids on the run branch are a subset of those at base, is not a test. A test would have to run the whole suite at base from inside the suite. That evidence comes from the base comparison above instead, and should be run again after the build. The write-set part of S20 is a test.
{"model": "claude-opus-5-5"}
