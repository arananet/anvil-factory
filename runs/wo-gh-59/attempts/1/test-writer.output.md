The tests for wo-gh-59 were already in place, and I only tightened one of them. `tests/test_finding_refutation.py` has 33 tests that cover all 21 scenarios in the spec, and the spec is unchanged from the last attempt. That attempt didn't fail on a finding: the reviewer-security station got a 402 billing error, and every later station was skipped.

Because the build from the last attempt is still in the tree, the new tests pass now instead of failing before the build. The original 6 new tests were confirmed failing before the build in the last attempt. This attempt only re-checked them against the code that's already there.

**What I changed** (only `tests/test_finding_refutation.py`): `test_s20_only_the_allowed_write_set_changed` now also lists untracked files, not just files that differ from the base commit, so a stray new file outside the allowed files can't slip past. Reviewer-tests had raised this. I checked that it catches one: I added an untracked `anvil/stray_probe.py`, the test failed naming that file, and it passed again once I removed it. I didn't edit, skip or delete any other test.

**Test counts:**
- Base commit 13244db (last attempt's numbers): 886 tests, 7 failing (6 failures, 1 error).
- Run branch: 919 tests (33 added).
- Focused run, `ANVIL_WORK_ORDER_ID=wo-gh-59 python -m unittest tests.test_finding_refutation`: `Ran 33 tests … OK`.
- `tests.test_run_evidence_scoping`: OK.
- Full project check, `ANVIL_WORK_ORDER_ID=wo-gh-59 python -m unittest discover -s tests -p 'test_*.py'`: `Ran 919 tests … FAILED (failures=6, errors=1, skipped=17)`. The 7 failing tests are the ones the owner accepted on 2026-12-19: three in `test_autonomous_line`, two in `test_governed_delivery` and two in `test_token_efficiency`. Nothing new fails.

**Which test covers each scenario**
- S1 `test_s1_confirmed_finding_blocks`
- S2 `test_s2_refuted_finding_does_not_block`
- S3 `test_s3_fail_review_with_all_findings_refuted_no_longer_blocks`, `test_s3_fail_review_with_one_confirmed_finding_still_rejects`
- S4 `test_s4_unverifiable_finding_is_a_note`
- S5 `test_s5_refuter_failure_keeps_an_in_diff_finding_blocking`, `test_s5_refuter_failed_reason_is_capped`, `test_s5_refuter_failed_reason_caps_invalid_output`
- S6 `test_s6_blocking_review_without_findings_keeps_its_verdict`
- S7 `test_s7_pre_existing_finding_is_refuted_unless_exposed`, `test_s7_pre_existing_finding_exposed_by_the_change_blocks`
- S8 `test_s8_extract_citations`, `test_s8_range_citation_on_a_changed_line_is_in_diff`, `test_s8_new_side_line_13_is_in_diff`, `test_s8_finding_without_citation_is_disproved_not_pre_existing`
- S9 `test_s9_diff_lines`, `test_s9_diff_lines_two_hunks_and_two_files`
- S10 `test_s10_loopback_refutes_only_what_changed`, `test_s10_reuse_twice_keeps_the_original_attempt`
- S11 `test_s11_without_previous_nothing_is_reused`
- S12 `test_s12_records_are_written_beside_the_untouched_review`
- S13 `test_s13_without_refutation_the_aggregation_is_unchanged`
- S14 `test_s14_honesty_rule_applies_after_refutation`
- S15 `test_s15_refuter_is_built_in_and_outside_the_registry`, `test_s15_nothing_under_stations_or_decisions_changed` (guarded)
- S16 `test_s16_each_finding_gets_a_fresh_packet`, `test_s16_untrusted_diff_cannot_close_its_fence`
- S17 `test_s17_reviewer_noise_per_station`
- S18 `test_s18_all_refuted_review_is_not_carried`, `test_s18_runner_is_byte_identical_to_the_base_ref` (guarded)
- S19 `test_s19_owner_ruling_is_untouched`
- S20 `test_s20_only_the_allowed_write_set_changed` (guarded, now includes untracked files)
- S21 `test_s21_finding_citing_removed_code_is_not_pre_existing`

"Guarded" means the test only runs when `ANVIL_WORK_ORDER_ID=wo-gh-59`, as `tests/test_run_evidence_scoping.py` requires.

**Partly covered:** S20 also asks that no test fails that didn't already fail at 13244db. That part isn't a test, because the suite would have to run itself at the base commit. It rests on comparing the failing test names in the full runs above.

**Still open for the owner:** the spec-writer's question about what happens when a loopback has no diff since the previous attempt (reuse the earlier results, or reuse nothing). I didn't add a test for that because the spec doesn't decide it yet.
{"model": "claude-opus-5-5"}
