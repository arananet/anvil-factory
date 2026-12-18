# Builder report: wo-gh-57 (verification surface)

## Status: partial. Blocked on the owner's write set for the run path

Everything the authorized write set allows is built and tested. Seven run-path tests (S4–S8 on the line, S13, S14) **still fail**. They need call sites in `anvil/runner.py` and `anvil/cli.py`. Neither file is in the owner amendment's write set, and the spec's own "Open: blocks the build until the owner decides" item 1 was never answered. I did not edit those files and I did not touch any test.

## What changed, by scenario

| File | Change | Serves |
|---|---|---|
| `anvil/config.py` | `parse_verification_surface(config)` is the only parser of `verify` / `verify_waiver`. It returns declared, waived, missing, or invalid with a reason naming the key path, and never fills in a default. The `_verify_block_problem` / `_verify_waiver_problem` validators enforce exact keys, rejecting bools for ints, blank strings, absolute paths and `..` in `result`. Also adds `SCAFFOLD_VERIFY_WAIVER_REASON` and `scaffold_verify_waiver()`. | R1–R3, R11; S1, S2, S3, S15 |
| `anvil/quality.py` | `run_verification_step(project_dir, block)` deletes the result file before each invocation and runs the command three times from the project root via the shell: twice with `ANVIL_VERIFY_SEED` set and `ANVIL_VERIFY_BITE` unset, then once with `ANVIL_VERIFY_BITE=1`. Each invocation runs in its own process group and is SIGKILLed at `budget_seconds`. `read_verify_result` applies the R4 readability rules. The verdict reason names the first failing R9 condition in spec order, e.g. `surface cannot fail`, `determinism failed`, or `exceeded its budget`. As a safety check, the result path is resolved and must stay under the project root. `render_verification_log(step)` produces the plain-text log meant for builder loopback feedback. | R4, R7–R9; S7 (unit), S8 (unit), S9, S10, S11, S12 |
| `anvil/line.py` | `verification_surface_stop(surface)` returns the R5 `waiting_info` intake_outcome: one question naming `verify` and `verify_waiver`, and reasons holding the status plus the R3 reason. It returns `None` for declared or waived. Pure function. The runner has to call it, and nothing does yet. | R5 (decision only) |
| `anvil/scaffold.py` | `init_project` (and so `new_project`) writes `verify_waiver` = `scaffold_verify_waiver()` into anvil.yaml. This is done in the scaffold, not in `build_default_config`, so `anvil/onboard.py` behaviour stays unchanged (out of scope). | R11; S15 |

`anvil/pipeline.py` and `templates/` needed no change. Templates hold no anvil.yaml.

## Verification

- `python -m unittest tests.test_verification_surface` → `Ran 23 tests … FAILED (failures=6, errors=1)`. 16 pass: S1, S2 (8 subtests), S3 ×4, S7 unit, S8 unit, S9, S10, S11 ×3, S12, S15 ×2.
- `python -m unittest discover -s tests -p 'test_*.py'` → `Ran 909 tests in 88.842s — FAILED (failures=12, errors=2, skipped=17)`. That is 14 failures:
  - 7 are the known environment baseline, identical to the test-writer's baseline: `test_approval_rules_s4`, `test_approve_and_resume_deploys_s4`, `test_publisher_held_until_approved_s5` (GitHub actor), `test_identity_and_policy_s5`, `test_policy_comes_from_the_operator_checkout_s5` (approval policy), and `test_project_handoff_executes_in_target_tree_s2`, `test_claude_correction_includes_both_attempts_s2` (wrapper usage).
  - 7 are the unwired run-path tests: S4, S5, S6, S7-line, S8-line, S13, S14.
  - No existing test regressed. The project check is **red**.
- Manual exercise: I scaffolded a project with `init_project`. `parse_verification_surface` reads it as `waived`, signed `scaffold`. I then ran `run_verification_step` on a small seed- and bite-aware script, and it logged `determinism: pass  bite: pass`, verdict `pass`.

## What's unmet and what the owner must decide

1. **Call sites (spec Open item 1), which blocks S4–S8, S13 and S14.** To wire the run path, the owner has to add `anvil/runner.py` and `anvil/cli.py` to the write set, limited to call sites:
   - **R5:** before intake is spawned on `--execute` (not on resume), parse the base ref anvil.yaml through `parse_verification_surface`. If `verification_surface_stop` returns an outcome, set `work_order.intake_outcome` and `status=waiting_info`, write the report, and exit 4.
   - **R7–R9:** after the pre-review checks gate passes, call `run_verification_step` with the block from `resolve_base_ref_config`'s snapshot. A `fail` is treated like a checks gate failure, with `render_verification_log` as the loopback feedback.
   - **R10:** add `verification_surface` (status, base_ref, waiver fields, attempts) to `RunReport`/`report.json`, including packet-only runs (S6).
   - **R6:** `resolve_base_ref_config` is in `anvil/gates.py`, which is also outside the write set. Base ref resolution of `verify` may need a small change there too.
2. **The factory's own `anvil.yaml` (Open item 2).** Once R5 is wired, executed runs on this repo stop at intake until it declares a waiver or a verify block. That file is not in the write set.
3. **Existing CLI tests (Open item 3).** Projects scaffolded with `init_project` now carry the scaffold waiver, so they won't be stopped. Tests that write their own anvil.yaml without either key will be stopped once R5 is wired. That can't be verified until the wiring exists.

Nothing is committed.
{"model": "claude-opus-5-5"}
