# Builder report: wo-gh-57, attempt 2 (loopback from checks-gate)

## Verdict: BLOCKED. The write set is too small. The project check is still red for the same 7 run-path scenarios.

The checks-gate loopback for attempt 1 lists the failures S4, S5, S6, S7 (executed run), S8 (executed run), S13 and S14. All of them check behaviour that only `anvil/runner.py` can produce:
- intake-time stop before any station runs (R5)
- the verification step after the pre-review checks gate (R7–R9)
- the `verification_surface` record in report.json (R10)

`anvil/runner.py` is not in this order's write set. The 2026-12-17 amendment didn't list it, and amendment 2 (2026-12-19) added only the root `anvil.yaml`. Both amendments say "No other protected paths". `brain/practices.md:151` says an under-authorized filing is to be returned, not worked around.

I checked the hooks again on the final tree. The runner reaches the write-set modules only through:
- `pipeline.topological_order()`
- `_line.run_preview(...)`
- the packet-text helpers in `quality`

Putting intake enforcement or the verification step inside any of those would pass the tests in letter, but it would break module boundaries and the intent of the write set. I didn't do it. I didn't edit, skip or delete any test.

## Changes in this attempt
None to code. Everything built in attempt 1 still stands and still passes its own scenarios. I wrote this report again.

## Built on this branch (carried forward)
| File | What it does | Scenarios |
|---|---|---|
| `anvil/config.py` | `parse_verification_surface`, which returns declared / waived / missing / invalid with a named reason, plus the scaffold waiver constant | R1–R3, R11; S1–S3, S15 |
| `anvil/quality.py` | `read_verify_result`, `run_verification_step` (normal, determinism re-run, bite run; budget per invocation; stale result deleted) and `render_verification_log` | R4, R7–R9 at unit level; S7/S8 unit, S9–S12 |
| `anvil/line.py` | `verification_surface_stop(surface)`, which builds the R5 `waiting_info` outcome. **Nothing on the run path calls it.** | R5 logic only |
| `anvil/scaffold.py` | New scaffolds write the waiver | R11; S15 |
| `anvil.yaml` (root) | `verify_waiver` with a reason and `approved_by` | R12; S16 |

## Verification (final tree, run this attempt)
- `python -m unittest tests.test_verification_surface` reports 7 failures, which are the only ones listed:
  - S4, S5 and S6 (ERROR)
  - S7 run, S8 run, S13 and S14
  - All of them fail with `report.json has no verification_surface record`, or because there was no intake stop.
- `python -m unittest discover -s tests -p 'test_*.py'` → `Ran 911 tests in 96.142s — FAILED (failures=12, errors=2, skipped=18)`. That is 14 problems:
  - 7 are the run-path scenarios above.
  - 7 are the same environment failures that came before this order: `test_autonomous_line` ×3, `test_governed_delivery` ×2 and `test_token_efficiency` ×2.
  - No existing test regressed.

## What the owner must decide
1. **Add `anvil/runner.py` to the write set, for call sites only.** This is the wiring already scoped:
   - **R5:** next to `resolve_base_ref_config`, parse the base-ref `anvil.yaml` with `parse_verification_surface`, then call `line.verification_surface_stop`. On an executed run, return `waiting_info` before any station runs. A packet-only run only records the status (S6). `line.exit_code` already maps `waiting_info` to 4.
   - **R7–R9:** after the pre-review `checks_gate` passes, call `quality.run_verification_step` with the base-ref surface (S14). On fail, use the existing loopback with the rendered log and no reviewers.
   - **R10:** add a `verification_surface` field to `RunReport` and report.json.
2. **Or** narrow this order to what is built, and move R5–R10 / S4–S8, S13, S14 to a follow-up order whose write set includes `runner.py`.

Attempt 3 can't pass the checks gate unless option 1 or 2 happens first.

## Unmet / unverified
- On the run path, R5, R6, R7–R9 and R10 are unmet end to end.
- Nothing is committed.
{"model": "claude-opus-5-5"}
