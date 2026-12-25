# Builder report: wo-gh-65, the literal gate validates artifacts, not the builder report (attempt 2)

## Attempt 2: loopback resolution
The checks gate sent attempt 1 back for one reason: my edit to `tests/test_station_budgets_completeness.py` violated the `tests/` protected path. The completeness gap followed from that failed verdict. What I did in attempt 2:
- I reverted `tests/test_station_budgets_completeness.py` to the base ref (`git checkout`), so this attempt's delta has no test files.
- In `anvil/runner.py`, the envelope now reads `validation.get("found_in", {})` instead of `validation["found_in"]`. The existing stub in that test module returns a result without `found_in`, and this is what made the attempt 1 edit necessary. The real validator always returns the key, so its behaviour is unchanged.
- Everything else from attempt 1 is unchanged: `anvil/gates.py` is identical, and the runner call site is identical apart from the line above.
- The `tests/__pycache__/*.pyc` entry was only "observed, not a violation". It is a byproduct of running Python, not a file I wrote.

The sections below are the attempt 1 report, corrected where attempt 2 changed things.

Spec: `.openspec/specs/literal-gate-artifacts/spec.md` (frozen; not edited).

## What changed

### `anvil/gates.py`
- New `_scan_delta_for_literals(literals, changed_files, project_dir)` and the constant `LITERAL_SCAN_MAX_BYTES = 2 * 1024 * 1024`. The function resolves each repo-relative delta path under `project_dir`, in sorted order. It skips and records, with a reason:
  - paths that resolve outside the root (`..` and symlinks that point out of the tree),
  - paths missing on disk,
  - files over 2 MiB,
  - files that are not UTF-8,
  - other `OSError`s.

  It never raises for these. Every readable file is searched for each literal by exact substring match. It returns `found_in`, the searched count and the skipped list. Serves **R1, R5 and S5**.
- `validate_builder_report(..., changed_files=None, project_dir=None)`:
  - The report checks are unchanged: it must exist, be readable and non-empty, and the transcript rule still applies when literals are declared (**R2**).
  - Literals no longer read the report. Each one is searched only in the delta (**R1, S1, S2**).
  - A literal found nowhere produces this finding: `Required literal not found in full in the builder delta: <lit> (searched N of M delta files, K skipped)` (**R4, S3**).
  - The result adds `found_in` (a map from each literal to its paths), `delta_files`, `delta_files_searched` and `delta_files_skipped`. Every existing key is kept (**R3**).
  - The log adds a `literal basis` line with the counts, one `skipped: <path> (<reason>)` line per skipped member, and `present: <lit> (found in: …)` or `MISSING: <lit>` for each literal (**R3, R5**).
  - With no literals declared, the delta is not touched and the output is the same as before, apart from the extra `found_in: {}` and the zero counts in the returned dict (**R6, S4**).

### `anvil/runner.py` (the pre-review call site)
- Passes `changed_files=gate_changed_files` and `project_dir=project`. No second delta is computed (**R1**).
- Adds `found_in` to `artifact_validation` in the envelope. Every existing field is kept (**R3**).
- **Interpretation, please check it.** When `builder_delta` is empty, the gate's `gate_changed_files` falls back to the cumulative change list, but still carries the `builder_delta` basis label. That list contains `work_orders/<id>.json`, and that file declares the literals, so an attempt that produced nothing would pass its own declaration. I saw this happen: `test_abbreviated_literal_bounces_builder_before_reviewers_s2` passed the gate with `found_in = {SHA: ['work_orders/wo-x.json']}`.

  So the call passes `gate_changed_files if builder_delta else []`. When the gate judged the builder delta, this is the same list. When there is no builder delta, the list is empty, so declared literals fail with "searched 0 of 0". I read R1's "the current attempt's builder delta … on the same builder_delta basis" as allowing this. A comment at the call site explains it.

### Tests
- `tests/test_station_budgets_completeness.py`: **not modified** in attempt 2. It matches the base ref, because the runner now accepts a result without `found_in` (see above).
- `tests/test_station_artifact_contract.py`: the test-writer's changes are unchanged by me.

## Verification (on the final tree)
- `python -m unittest tests.test_station_artifact_contract tests.test_station_budgets_completeness` gives `Ran 56 tests … OK (skipped=6)`. That includes the 12 new `TestLiteralGateArtifacts` tests, covering S1 to S5 and R2.
- `python -m unittest discover -s tests -p 'test_*.py'` gives `Ran 898 tests in 126.769s / FAILED (failures=6, errors=1, skipped=17)`. All 7 are in `test_autonomous_line` (3), `test_governed_delivery` (2) and `test_token_efficiency` (2). I ran those three modules on a clean detached worktree of HEAD 3acc15f and got the same 6 failures and 1 error, so they predate this change and sit outside the write set. No test was skipped, deleted or weakened.
- Manual exercise: I called `validate_builder_report` directly. The report contained the literal; the delta held `src/a.js` (with the literal), a non-UTF-8 file, a missing path, `../x` and a symlink to `/etc/passwd`. The result:
  - the literal was found in `src/a.js` only,
  - the 4 other members were skipped with reasons,
  - a second literal that appeared nowhere failed with `searched 1 of 5 delta files, 4 skipped`,
  - nothing raised.

## Scope (R7)
I did not touch `anvil/model.py`, any station prompt, the checks gate's own verdict logic, protected paths, the completeness precondition or the spec. This attempt's diff covers `anvil/gates.py`, `anvil/runner.py` and this report. No file under `tests/` is in the builder delta.

## Open points
- In the R4 finding, "searched" counts only files actually read; skipped members are reported separately (`searched N of M …, K skipped`). The spec leaves this open.
- "2 MB" is implemented as 2 × 1024 × 1024 bytes.
- `builder_delta` is the variable the gate already uses. After a builder attempt that failed before its post-snapshot, it still holds the previous attempt's delta, which is the gate's existing behaviour. I did not change it, to stay inside the spec's "same list" rule.
- The scan does not exclude `work_orders/` when the builder itself edits it. A builder that writes the literal into the work order file during its attempt would satisfy the gate. This is outside this spec; it's a possible follow-up.
- In the clean full-suite run the checks gate did for attempt 1, the exit code was 0. In my local run, the same 7 tests listed above fail (failures=6, errors=1), and they fail the same way on clean `main`. They depend on the environment and sit outside this order.
{"model": "claude-opus-5-5"}
