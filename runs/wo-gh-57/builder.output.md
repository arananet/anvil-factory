# Builder report: wo-gh-57, attempt 2 (loopback from checks-gate)

## Verdict: BLOCKED. The inputs don't let the build finish inside the write set

The checks gate failed attempt 1 because 7 run-path tests fail: S4, S5, S6, S7 (executed run), S8 (executed run), S13 and S14. Attempt 2 changes nothing about why they fail:

- These tests need **call sites in `anvil/runner.py`**, and S4/S5 may also need `anvil/cli.py`. Neither file is in the owner's write set (amendment of 2026-12-17).
- The spec lists this as *Open item 1: blocks the build until the owner decides*.
- There is still no answer on the work order, in the issue text synced into it, or in `brain/`.

I checked again for a legitimate hook inside the write set and found none:
- `anvil/pipeline.py` only parses the pipeline file. It never sees project config or run state.
- `anvil/line.py` is called by the CLI only for isolation, resume, approval, preview and exit code. None of these sits before intake spawns or after the pre-review gate.
- The runner imports only packet-section helpers from `anvil/quality.py`.

Patching runner behaviour at import time from a write-set file would meet the tests in letter while breaking the write set. I didn't do it. I also didn't edit, skip or delete any test.

So attempt 2 makes no code changes. Everything from attempt 1 that passed is kept.

## What is built (from attempt 1, re-reviewed in this attempt)

| File | Change | Scenarios |
|---|---|---|
| `anvil/config.py` | `parse_verification_surface(config)` is the only parser of `verify` / `verify_waiver`. It returns declared / waived / missing / invalid, and every invalid result carries a reason naming the key path. Also adds `SCAFFOLD_VERIFY_WAIVER_REASON` and `scaffold_verify_waiver()`. | R1–R3, R11; S1, S2, S3, S15 |
| `anvil/quality.py` | `read_verify_result` (R4). `run_verification_step(project_dir, block)` runs normal, re-run and bite. Before each invocation it deletes the result file and sets `ANVIL_VERIFY_SEED` (the bite run also sets `ANVIL_VERIFY_BITE=1`). The process group is killed at `budget_seconds`, and a failure reason names the first failing condition in R9 order. `render_verification_log(step)` gives the log text for loopback feedback. | R4, R7–R9; S7/S8 (unit), S9, S10, S11, S12 |
| `anvil/line.py` | `verification_surface_stop(surface)` returns the R5 `waiting_info` intake_outcome (question plus reasons) or `None`. **Nothing calls it yet.** | R5 (logic only) |
| `anvil/scaffold.py` | `init_project` writes the scaffold waiver into anvil.yaml, so `new_project` gets it too. | R11; S15 |

In this attempt I re-read the full diff and found no defects in the parts that are built.

## Verification (run on the final tree, this attempt)

- `python -m unittest tests.test_verification_surface`
  → `Ran 23 tests ... FAILED (failures=6, errors=1)`. 16 of 23 pass. The 7 failures are exactly S4, S5, S6, S7-run, S8-run, S13 and S14.
- `python -m unittest discover -s tests -p 'test_*.py'`
  → `Ran 909 tests in 91.060s — FAILED (failures=12, errors=2, skipped=17)`, exit 1. Full log: `/tmp/wo57-suite.log`.
  - 7 are the known environment failures from before this order: 3 in `test_autonomous_line.TestHumanGate`, 2 in `test_governed_delivery.TestApprovalPolicy` and 2 in `test_token_efficiency.WrapperEvidenceTests`.
  - 7 are the run-path tests listed above.
  - No existing test regressed.

**The project check is red.** This order can't pass the checks gate until the owner decides the write set question below.

## What the owner has to decide (any one of these unblocks it)

1. **Add `anvil/runner.py` to the write set, limited to call sites, and `anvil/cli.py` only if needed.** The wiring is small and already scoped:
   - **R5 / R6:** next to `base_ref_config = resolve_base_ref_config(project, base_ref)` (runner.py ~L1863), read `resolve_base_ref_config(project, base_ref, config_filename="anvil.yaml")`, pass it through `parse_verification_surface`, then through `line.verification_surface_stop`. When it stops the run: set `work_order.intake_outcome` and status `waiting_info`, then return before any station runs. `line.exit_code` already maps `waiting_info` to 4, so `cli.py` may need no change. Correction to attempt 1: R6 needs **no** `anvil/gates.py` change, because `resolve_base_ref_config` already takes `config_filename`.
   - **R7–R9:** right after the pre-review `checks_gate` passes (runner.py ~L2509): if the status is `declared`, call `quality.run_verification_step`. On `fail`, take the existing pre-review gate loopback path with `render_verification_log` as the feedback.
   - **R10:** add a `verification_surface` record to `RunReport` / report.json (runner.py ~L2049 and ~L3360). Packet-only runs need it too (S6).
2. **Factory's own `anvil.yaml` (open item 2).** Once item 1 lands, every executed run on this repo stops at intake unless the root anvil.yaml declares a `verify` block or a waiver. This needs authorization.
3. **Existing tests (open item 3).** Tests that write their own anvil.yaml with neither key will hit R5 when they run `--execute`. Tests that scaffold with `init_project` are safe, because they get the waiver. I can't count the affected tests until item 1 exists.

## Unmet / unverified

- R5, R6 (on the run path), R7–R9 (on the run path) and R10 are unmet end to end, so S4–S8, S13 and S14 fail.
- I haven't checked that the factory runs or the existing CLI tests survive R5, because R5 isn't wired.
- Nothing is committed.
{"model": "claude-opus-5-5"}
