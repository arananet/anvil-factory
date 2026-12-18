I've written `tests/test_finding_refutation.py`, with 27 tests covering all 20 spec scenarios. As expected before the build, every test fails or is skipped. Without `ANVIL_WORK_ORDER_ID`, 25 tests error (45 errors counting sub-cases) and the 2 run-specific tests skip. With `ANVIL_WORK_ORDER_ID=wo-gh-59`, those 2 run and pass.

**Why they fail now:** the functions the tests call don't exist yet (`refute_findings`, `changed_lines`, `extract_citations`, `load_refuter`, `make_refuter`, and the noise functions). S13 fails because `aggregate_explained` doesn't accept `refutation=` yet. No failure is an import error.

**Project check:** `python -m unittest discover -s tests -p 'test_*.py'` reports `Ran 913 tests ... FAILED (failures=6, errors=46, skipped=19)`.
- 45 of the errors are the new tests, as expected.
- The other 7 (6 failures, 1 error) are in `test_autonomous_line` (3), `test_governed_delivery` (2) and `test_token_efficiency` (2). They fail the same way with my file moved out, so they were already failing. One of them depends on the environment: it expects a "verified identity" message, but the approval check compares against the logged-in GitHub user (`arananet`). Someone should look at these separately. I didn't change them.
- Baseline: 886 tests before, 27 added, none edited.

| Scenario | Test |
|---|---|
| S1 | `test_s1_confirmed_finding_blocks` |
| S2 | `test_s2_refuted_finding_does_not_block` |
| S3 | `test_s3_fail_review_with_all_findings_refuted_no_longer_blocks`, `test_s3_fail_review_with_one_confirmed_finding_still_rejects` |
| S4 | `test_s4_unverifiable_finding_is_a_note` |
| S5 | `test_s5_refuter_failure_keeps_an_in_diff_finding_blocking` (refuter raises, returns "not json", bad classification, empty reason) |
| S6 | `test_s6_blocking_review_without_findings_keeps_its_verdict` |
| S7 | `test_s7_pre_existing_finding_is_refuted_unless_exposed`, `test_s7_pre_existing_finding_exposed_by_the_change_blocks` |
| S8 | `test_s8_extract_citations`, `test_s8_range_citation_on_a_changed_line_is_in_diff`, `test_s8_finding_without_citation_is_disproved_not_pre_existing` |
| S9 | `test_s9_changed_lines`, `test_s9_changed_lines_two_hunks_and_two_files` |
| S10 | `test_s10_loopback_refutes_only_what_changed`, `test_s10_reuse_twice_keeps_the_original_attempt` |
| S11 | `test_s11_without_previous_nothing_is_reused` |
| S12 | `test_s12_records_are_written_beside_the_untouched_review` |
| S13 | `test_s13_without_refutation_the_aggregation_is_unchanged` |
| S14 | `test_s14_honesty_rule_applies_after_refutation` |
| S15 | `test_s15_refuter_is_built_in_and_outside_the_registry` |
| S16 | `test_s16_each_finding_gets_a_fresh_packet` |
| S17 | `test_s17_reviewer_noise_per_station` |
| S18 | `test_s18_all_refuted_review_is_not_carried`, `test_s18_runner_is_byte_identical_to_the_base_ref` (only runs for this order) |
| S19 | `test_s19_owner_ruling_is_untouched` |
| S20 | `test_s20_only_the_allowed_write_set_changed` (only runs for this order); the "suite passes" half of S20 is the project check itself |

**Things the builder needs to match:**
- **Request shape:** the spec doesn't name the fields of the request the refuter receives. The tests expect a dict with `mode` (`disprove` or `exposure`), `station` and `finding`. The S10 and S17 setups build their previous-attempt records by calling the real `refute_findings`, so they don't depend on a hand-made record format.
- **S20 ignores `runs/` and `status/`:** the factory's own run commits (`9e67687`, `9651bb9`) regenerated the status pages, so S20 treats both folders as run bookkeeping rather than changes made by this order.
- **Extra cases beyond the spec:** an empty refuter reason counts as a refuter failure (R1.6). A result reused twice still points to the original attempt (R8.1). A diff with two hunks and two files is parsed correctly. A leading `./` is removed from citations.

The file passes the run-evidence check (`tests/test_run_evidence_scoping.py`) and contains no em or en dashes. No scenario is left uncovered.
{"model": "claude-opus-5-5"}
