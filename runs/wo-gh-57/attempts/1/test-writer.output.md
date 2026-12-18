I wrote `tests/test_verification_surface.py`, which covers all 15 spec scenarios with 23 tests. All 23 fail now, each because the feature is missing. The full check is red: 909 tests, 12 failures, 25 errors. That's 30 new failures plus 7 that were already failing before this order.

**Interface the tests set.** The spec doesn't name any functions, so the tests fix them, and the builder must match these names (they're also written at the top of the test file):
- `anvil.config.parse_verification_surface(config)` returns `{"status", "verify" | "verify_waiver" | "reason"}`.
- `anvil.config.SCAFFOLD_VERIFY_WAIVER_REASON` is the waiver text constant.
- `anvil.quality.run_verification_step(project_dir, block)` returns `{"command", "seed", "invocations"[3], "determinism", "bite", "verdict", "reason"}`. Each invocation has `exit_code`, `elapsed_seconds`, `result`, `unreadable` and `budget_exceeded`.
- `report.json` gets `verification_surface: {"status", "base_ref", "reason"/"approved_by", "attempts": [...]}`.

**Scenario map**

| Scenario | Test(s) |
|---|---|
| S1 | `test_valid_verify_block_parses_as_declared_s1` |
| S2 | `test_malformed_verify_blocks_are_invalid_with_named_reason_s2` (one subtest per case, 8 cases) |
| S3 | `test_waiver_alone_is_waived_s3`, `test_empty_waiver_reason_is_invalid_s3`, `test_both_keys_are_invalid_naming_both_s3`, `test_neither_key_is_missing_s3` |
| S4 | `test_cli_execute_without_declaration_stops_at_intake_s4` (runs the real CLI `main`) |
| S5 | `test_cli_execute_with_invalid_declaration_stops_with_reason_s5` (runs the real CLI `main`) |
| S6 | `test_packet_only_run_is_not_stopped_but_records_status_s6` |
| S7 | `test_deterministic_surface_that_can_fail_passes_s7` (unit), `test_passing_surface_lets_reviewers_run_s7` (executed run) |
| S8 | `test_non_deterministic_surface_fails_determinism_s8`, `test_non_deterministic_surface_loops_back_without_review_s8` |
| S9 | `test_surface_that_cannot_fail_is_caught_by_bite_s9` |
| S10 | `test_stale_result_file_never_passes_s10` |
| S11 | `test_wrong_seed_is_unreadable_s11`, `test_not_json_is_unreadable_s11`, `test_bad_status_is_unreadable_s11` |
| S12 | `test_budget_is_enforced_per_invocation_s12` |
| S13 | `test_waived_project_runs_no_command_and_says_so_s13` |
| S14 | `test_builder_cannot_weaken_the_surface_mid_run_s14` |
| S15 | `test_init_project_writes_scaffold_waiver_s15`, `test_new_project_writes_scaffold_waiver_s15` |

**What the tests run.** Each test uses a fixture verify script inside a scratch project. The script logs the seed and bite environment variables it was called with, so the tests can check that contract directly. The run-path tests (S4–S8, S13, S14) go through the real CLI and runner in a scratch git repo on a work branch, with a fake station runtime. Before adding any assertions I ran the fixture on today's code: the checks gate passes, the reviewers run, and the report's `base_ref` equals the base commit. So these tests can only fail because the verification feature is missing.

**Why each test fails now**
- The unit tests fail on missing imports (`parse_verification_surface`, `run_verification_step`, `SCAFFOLD_VERIFY_WAIVER_REASON`).
- S4 and S5 exit with 0 instead of 4.
- The run-path tests fail because `report.json` has no `verification_surface` record.

**Suite count**
- **Baseline:** 886 tests, 6 failures and 1 error. Those 7 come from the environment and are not touched: 5 approval-policy tests refuse approval because the authenticated GitHub actor is `arananet`, and 2 token-efficiency tests get no usage data from the wrapper.
- **After:** 909 tests, 23 added, no existing test edited, skipped or deleted.
- The run-evidence rule (`tests/test_run_evidence_scoping.py`) passes. The new file states no fact about this order's own run, so it needs no `ANVIL_WORK_ORDER_ID` guard. Nothing compares times between runs; S12 only checks that a killed invocation stays under its 5-second bound.

**Scenarios I couldn't cover:** none. But the spec-writer's open item 1 hasn't been answered. S4–S8, S13 and S14 can only pass if call sites are added in `anvil/runner.py`, and possibly `anvil/cli.py`. Neither file is in the write set, so the owner has to decide that before the build. Open item 3 is smaller than it looked: existing tests that set up their project with `init_project` will get the scaffold waiver once R11 lands, so R5 won't stop them.

Nothing is committed.
{"model": "claude-opus-5-5"}
