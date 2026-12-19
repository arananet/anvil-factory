I've added S16 to `tests/test_verification_surface.py`, so every scenario S1–S16 now has a test. Seven scenarios still can't pass: S4–S8, S13 and S14 need hooks in `anvil/runner.py` or `anvil/cli.py`. Neither file is in the write set, even after amendment 2. The spec-writer flagged this as an open blocker, and it's the same gap that failed the checks gate last time.

**Full check:** `python -m unittest discover -s tests -p 'test_*.py'` gives `Ran 911 tests … FAILED (failures=13, errors=2, skipped=18)`. The full log is in `/tmp/wo57-full.log`.
- **Baseline:** 886 tests. Seven of them were already failing and have nothing to do with this order:
  - five approval-policy tests in `test_autonomous_line` and `test_governed_delivery`, which refuse the authenticated GitHub actor;
  - two `test_token_efficiency` wrapper tests, which get no usage data.

  These are the same seven as the previous attempt; I didn't re-run them on `main`.
- **Added:** 25 tests in total, 23 from the previous attempt that I reused unchanged and 2 new ones for S16. No existing test was edited, skipped or deleted.

**What I changed in the test file:**
- The scenario map in the header now lists S16, and `os` is imported.
- New class `TestFactoryDeclares` with two tests:
  - `test_factory_root_config_is_never_stopped_at_intake_s16` checks that the root `anvil.yaml` reads as `declared` or `waived`. This always runs and stays true if a `verify` block later replaces the waiver.
  - `test_factory_root_carries_the_owner_waiver_and_nothing_else_changed_s16` checks the exact signature `owner (wo-gh-57 amendment 2, 2026-12-19)`. It also compares the file with its version at the merge base with main: the only added key is `verify_waiver`, no `verify` key, and every other top-level key is unchanged. It skips unless `ANVIL_WORK_ORDER_ID=wo-gh-57`, so it won't fail later orders; `test_run_evidence_scoping` passes.

**Scenario map and current state** (run with `ANVIL_WORK_ORDER_ID=wo-gh-57`; the previous attempt left part of the build on this branch, so some tests already pass):

| Scenario | Test(s) | Now |
|---|---|---|
| S1 | `test_valid_verify_block_parses_as_declared_s1` | passes (parser already on the branch) |
| S2 | `test_malformed_verify_blocks_are_invalid_with_named_reason_s2` | passes |
| S3 | `test_waiver_alone_is_waived_s3`, `test_empty_waiver_reason_is_invalid_s3`, `test_both_keys_are_invalid_naming_both_s3`, `test_neither_key_is_missing_s3` | passes |
| S4 | `test_cli_execute_without_declaration_stops_at_intake_s4` | **fails**: exit code 0, should be 4 |
| S5 | `test_cli_execute_with_invalid_declaration_stops_with_reason_s5` | **fails**: exit code 0, should be 4 |
| S6 | `test_packet_only_run_is_not_stopped_but_records_status_s6` | **fails**: report has no `verification_surface` |
| S7 | `test_deterministic_surface_that_can_fail_passes_s7` / `test_passing_surface_lets_reviewers_run_s7` | first passes / second **fails** (no report record) |
| S8 | `test_non_deterministic_surface_fails_determinism_s8` / `test_non_deterministic_surface_loops_back_without_review_s8` | first passes / second **fails** (no report record) |
| S9 | `test_surface_that_cannot_fail_is_caught_by_bite_s9` | passes |
| S10 | `test_stale_result_file_never_passes_s10` | passes |
| S11 | `test_wrong_seed_is_unreadable_s11`, `test_not_json_is_unreadable_s11`, `test_bad_status_is_unreadable_s11` | passes |
| S12 | `test_budget_is_enforced_per_invocation_s12` | passes |
| S13 | `test_waived_project_runs_no_command_and_says_so_s13` | **fails**: no report record |
| S14 | `test_builder_cannot_weaken_the_surface_mid_run_s14` | **fails**: no report record |
| S15 | `test_init_project_writes_scaffold_waiver_s15`, `test_new_project_writes_scaffold_waiver_s15` | passes |
| S16 | the two tests above | **both fail**: root `anvil.yaml` reads as `missing` |

Every failure is a missing behaviour, not an import error or a fixture fault. S16 is fixed by adding the waiver to the root `anvil.yaml`, which is in the write set.

**Before refiring:** you need to pick (a) add `anvil/runner.py` (and probably `anvil/cli.py`) to the write set for call sites only, or (b) drop R5–R10 and S4–S14 into a follow-up order. Without one of those, the seven run-path tests above will fail the gate again.

Nothing is committed.
{"model": "claude-opus-5-5"}
