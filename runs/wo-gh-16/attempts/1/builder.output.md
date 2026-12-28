# Builder: wo-gh-16 refire (verification only)

## Outcome
Verification only. I found no residual defect I could show from this run's evidence, so the builder write set has **no changed files** (spec Refire V1, S7). `git diff --name-only 41c8a7819c -- anvil tools stations docs CHANGELOG.md` is empty. The parser, the review file format and the canonical contract wording are untouched (V2, S8).

## Per scenario checks (S1 to S6, L1, L2)
- **S1** (one authoritative channel): the runner reads only `runs/<wo>/<station>.review.json` (`anvil/runner.py` around line 2865: `review_artifact_state` then `parse_review(review_file_text, station_id)`). Free output is not scanned. Tests: `test_review_written_to_authoritative_channel_s1`, `test_free_output_not_parsed_for_review_s1`: pass.
- **S2** (whole document parse, one fence allowed, no first match scanning): `test_exact_json_object_parses_s2`, `test_json_with_markdown_fence_parses_s2`, `test_no_scanning_for_first_match_s2`: pass.
- **S3** (fail closed): a missing file sets `review_file_missing`. An empty or malformed file sets `review_parse_failed`. In both cases the station contributes zero reviews (`anvil/runner.py` around lines 2893 to 2923). Before each reviewer step, any old review file is deleted (`anvil/runner.py` around lines 2817 to 2823). This means the review files left in `runs/wo-gh-16/` by the 2026-11-03 run cannot be counted for this run. Tests: `test_missing_review_file_fails_closed_s3`, `test_empty_review_file_fails_closed_s3`, `test_malformed_json_fails_closed_s3`, `test_prose_only_output_fails_closed_and_reports_shrinkage_s3`: pass.
- **S4** (regressions): `test_example_object_before_real_review_counts_real_verdict_s4`, `test_platform25_actual_shape_with_single_review_s4`: pass.
- **S5** (prompts have no JSON examples, and they carry the contract and the verdict words): I grepped all 10 `stations/reviewer-*/PROMPT.md` files and found zero ```` ```json ```` fences. Each one has `## Output Format` with pass, fail and changes_requested. The runner's packet adds the canonical contract that names the review file (`anvil/runner.py` line 1630). Tests: `test_reviewer_prompts_have_no_json_examples_s5`, `test_reviewer_design_verdict_vocabulary_s5`, `test_all_reviewer_prompts_have_output_format_section_loopback_l1`: pass.
- **S6** (pipelines, station set and model routing unchanged): all eight pipelines validate with `python -m anvil.cli validate-pipeline pipelines/<p>.json`: content-default, content-short, docs-only, greenfield, hotfix, plan-build-test, scout and sdlc-default each print `Pipeline <name> valid`. Tests: `test_all_eight_pipelines_valid_s6`, `test_no_stations_added_removed_or_renamed_s6`, `test_model_routing_unchanged_s6`: pass.
- **L1 / L2**: `test_wrapper_restatement_matches_or_defers_to_canonical_packet_loopback_l2`, `test_reviewer_stations_emit_parseable_review_json_l2_compliance` and `test_prose_output_still_fails_closed_l2_compliance` pass. I found no prompt level lever left to pull beyond the L2 completion, and I did not add any machinery.
- **V3 routing**: `runs/wo-gh-16/routing.json` selects reviewer-spec, reviewer-security, reviewer-tests, reviewer-architecture and reviewer-design. reviewer-ux is routed out with "no UI surface", the same as wo-gh-65. I did not touch routing.

## Verification commands (final tree)
- `env -i PATH=$PATH HOME=$HOME python -m unittest tests.test_review_parsing_integrity`: `Ran 21 tests ... OK`
- `env -i PATH=$PATH HOME=$HOME python -m unittest discover -s tests -p 'test_*.py'`: `Ran 909 tests in 89.340s` / `OK (skipped=28)`
- `ANVIL_WORK_ORDER_ID=wo-gh-16 python -m unittest tests.test_review_parsing_integrity_refire`: `Ran 11 tests` / `OK (skipped=5)`. S7 and S8 pass. S9 and S10 skip because the run has not finished.

## Open / not verified here
- S9 and S10 (full count from the review files, verdict approved, exit completed) can only be read after the reviewer panel and the approver have run. The builder cannot verify them, and those tests skip until report.json records an `exit_status`.
- Follow up I noticed but did not change, because it is outside a V1 defect: `anvil/runner.py` has an unreachable duplicate reviewer contract block after `return text` at the end of the packet builder (around lines 1650 to 1656). It is dead code and changes no behaviour. Removing it would change the count of the canonical fragment that S8 checks, so it is left for a separate order.
{"model": "claude-opus-5-5"}
