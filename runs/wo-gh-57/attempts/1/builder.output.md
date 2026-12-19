# Builder report: wo-gh-57, refire after owner amendment 2 (2026-12-19)

## Verdict: PARTIAL / BLOCKED — the project check is still red

Amendment 2 added the factory root `anvil.yaml` to the write set. I added the R12 waiver to it, and S16 now passes. The 7 run-path scenarios that failed the checks gate on 2026-12-18 (S4, S5, S6, S7 executed run, S8 executed run, S13, S14) **still fail, for the same reason as before.** They need call sites in `anvil/runner.py`, and possibly `anvil/cli.py`. Neither file is in the write set. The spec-writer and test-writer outputs for this run both flag this as an open blocker.

I looked again for a legitimate hook inside the write set and found none:
- `runner.py` imports only `packet_quality_charter_section`, `packet_anchor_section` and `is_visual_run` from `anvil/quality.py`, all of them packet-text helpers.
- From `anvil/line.py`, the runner calls only `run_preview`.
- `cli.py` calls `line.isolate` / `load_resume` / `exit_code` / `commit_run`. None of these is an intake or post-checks-gate hook.
- `anvil/pipeline.py` only parses the pipeline file.

Folding intake enforcement or the verification step into one of those unrelated helpers would pass the tests in letter while breaking the write set and the module boundaries, so I didn't do it. I didn't edit, skip or delete any test.

## What changed in this attempt

| File | Change | Scenario |
|---|---|---|
| `anvil.yaml` (factory root) | Added only a top-level `verify_waiver` key with `approved_by: "owner (wo-gh-57 amendment 2, 2026-12-19)"` and a reason. The reason says the factory's verification is its unittest suite, which the checks gate already runs, and that a `verify` block replaces the waiver once a result-writing script that honours `ANVIL_VERIFY_BITE` exists. No other key changed: `git diff --stat -- anvil.yaml` shows `1 file changed, 4 insertions(+)`. | R12; S16 |

## Already built on this branch (attempt 1, carried forward unchanged)

| File | What it does | Scenarios |
|---|---|---|
| `anvil/config.py` | `parse_verification_surface` returns declared / waived / missing / invalid with named reasons. Also holds the scaffold waiver constant. | R1–R3, R11; S1–S3, S15 |
| `anvil/quality.py` | `read_verify_result`, `run_verification_step` (normal run, re-run and bite run, with per-invocation budget and stale-file deletion) and `render_verification_log` | R4, R7–R9 at unit level; S7/S8 unit, S9–S12 |
| `anvil/line.py` | `verification_surface_stop(surface)` returns the R5 `waiting_info` outcome. **Nothing on the run path calls it.** | R5 logic only |
| `anvil/scaffold.py` | `init_project` (and so `new_project`) writes the scaffold waiver | R11; S15 |

## Verification (final tree)

- `ANVIL_WORK_ORDER_ID=wo-gh-57 python -m unittest tests.test_verification_surface`
  → `Ran 25 tests in 4.390s — FAILED (failures=6, errors=1)`. 18 of 25 pass, including both S16 tests. The 7 failures are exactly S4, S5, S6 (error), S7-run, S8-run, S13 and S14.
- `python -m unittest discover -s tests -p 'test_*.py'`
  → `Ran 911 tests in 91.789s — FAILED (failures=12, errors=2, skipped=18)`. Full log: `/tmp/wo57-b3.log`.
  - 7 are the known environment failures from before this order, the same set as in prior attempts: `test_autonomous_line` (approval/human gate) ×3, `test_governed_delivery` ×2 and `test_token_efficiency` wrapper ×2.
  - 7 are the run-path scenarios listed above.
  - No existing test regressed.
  - Without `ANVIL_WORK_ORDER_ID` set, the strict S16 diff test skips by design.
- I read `parse_verification_surface` against the root config indirectly through the S16 test: the status is `waived`.

## What the owner must decide (unchanged from the last gate failure)

Either:
1. **Add `anvil/runner.py` to the write set, limited to call sites** (`anvil/cli.py` only if needed). The wiring is already scoped:
   - **R5:** read the base-ref `anvil.yaml` next to `resolve_base_ref_config` (~L1863), run it through `parse_verification_surface` and then `line.verification_surface_stop`, and return `waiting_info` before any station runs. `line.exit_code` already maps that status to 4.
   - **R7–R9:** after the pre-review `checks_gate` passes (~L2509), call `quality.run_verification_step`. On fail, take the existing loopback path.
   - **R10:** add the `verification_surface` record to `RunReport` / report.json (~L2049, ~L3360).
2. **Or** move R5–R10 and S4–S14 into a follow-up order whose write set includes `runner.py`, and narrow this order to what is built.

## Unmet / unverified
- R5 (on the run path), R6, R7–R9 (on the run path) and R10 are unmet end to end, so S4–S8, S13 and S14 fail.
- The checks gate will fail this refire, as the spec-writer predicted.
- Nothing is committed.
{"model": "claude-opus-5-5"}
