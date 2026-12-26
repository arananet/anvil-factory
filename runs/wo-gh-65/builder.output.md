# Builder report: wo-gh-65 (refire, loopback attempt 2), literal gate validates artifacts

## Why attempt 1 failed, and what this attempt changes about it

Attempt 1 changed no file: the run-1 implementation was already on the branch. With an
empty builder delta, the pre-review gate in `anvil/runner.py` (~L2498-2506) falls back to
the cumulative change list. That list contains the test-writer's sanctioned edits to
`tests/test_station_artifact_contract.py` and `tests/test_station_budgets_completeness.py`,
so it produced the two protected-path violations. It also produced the completeness gap
"run delta file list for attempt 1 is empty". None of those findings point at a defect in
the implementation. They come from the builder delta being empty.

This attempt makes one real change, inside the write set (`anvil/runner.py`), so the
builder delta is non-empty and contains only that file. I did not touch anything under
`tests/` (no edit, restore or checkout). The `M tests/test_station_budgets_completeness.py`
in the working tree is the test-writer's change from before this attempt.

## Change this attempt

| File | Change | Serves |
|---|---|---|
| `anvil/runner.py` (pre-review `artifact_validation` envelope, ~L2565-2570) | Adds `delta_files`, `delta_files_searched` and `delta_files_skipped` to the envelope, next to `found_in`. All existing fields are kept. | R3, R5. The envelope now shows how much of the delta the literal search read. This closes the gap that attempt 1's report left open. |

## Already on the branch from run 1 (diff vs base 3acc15f, unchanged here)

- `anvil/gates.py` `_scan_delta_for_literals` + `validate_builder_report(..., changed_files, project_dir)`:
  - Literals are exact substrings searched in the delta's text files (R1, S1).
  - The report checks for existence, non-emptiness and station source stay (R2, S2).
  - `found_in` is recorded per literal (R3).
  - A missing literal fails with a finding that names it and gives `searched N of M delta files, K skipped` (R4, S3).
  - The scan skips and counts files over 2 MB, non-UTF-8 files, files missing on disk, files outside the root and OS errors, without raising (R5, S5).
  - With no literals declared, only the report checks run (R6, S4).
- `anvil/runner.py` call site passes the gate's `gate_changed_files` when it is the builder delta, and `[]` otherwise. No second delta is computed (R1).
- R7: no changes to `anvil/model.py`, prompts, checks-gate verdicts, protected paths or the completeness logic.

## Verification (final tree)

- Focused: `python -m unittest tests.test_station_artifact_contract tests.test_station_budgets_completeness` → `Ran 56 tests in 8.383s` / `OK (skipped=6)`.
- Project check: `python -m unittest discover -s tests -p 'test_*.py'` → `Ran 898 tests in 128.074s` / `FAILED (failures=6, errors=1, skipped=17)`. The 7 failures are exactly the known base failures that the owner amendment assigns to issue #63: TestHumanGate x3, TestApprovalPolicy x2, WrapperEvidenceTests x2. None of them are in code this order touches. Log: `/tmp/wo65-b2-full.log`.
- Manual pipeline run through the suite's harness: the builder writes `window.__umbral` into `src/page.js`, and the order declares `window.__umbral` and `NOWHERE_LIT`. Results:
  - gate status `failed`
  - `found_in={'window.__umbral': ['src/page.js'], 'NOWHERE_LIT': []}`
  - `missing_literals=['NOWHERE_LIT']`
  - finding `... NOWHERE_LIT (searched 1 of 1 delta files, 0 skipped)`
  - `delta_files=1, delta_files_searched=1, delta_files_skipped=0`
  - all prior envelope fields present

## Open / unverified

- Harness observation, outside this write set and not changed here: when the builder delta is empty, the pre-review gate still labels its basis `builder_delta` but judges the cumulative list, which includes the test-writer's files under `tests/`. That caused attempt 1's protected-path findings. A follow-up order could make an empty builder delta fail as "no change" without attributing the test-writer's files to the builder.
- `.openspec/specs/station-artifact-contract` S2/S4(c) still describe matching literals against the report. Updating them needs a separate order.
- I did not run the GitHub Actions line end to end.
{"model": "claude-opus-5-5"}
