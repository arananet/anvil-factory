Attempt 3 is ready for the checks gate. The code from attempt 2 is unchanged and all five spec scenarios (S1–S5) pass, but the full project check still fails locally on the same 7 tests as before.

**Why the gate failed again:** in attempt 2 I used `git checkout` to restore `tests/test_station_budgets_completeness.py` to the main version. The gate detects changed files by modification time (`_snapshot_working_tree`, `anvil/runner.py:1317`), not by content. Restoring the file updated that time, so the restore itself counted as a change to a protected file.

**What I did in attempt 3:** I left every file under `tests/` alone. That file already matches main, and its modification time stayed at 09:22:46 before and after the test run. So this attempt's change set should contain only the builder report, which sits in `runs/` and the gate doesn't count. Running the tests does write Python cache files under `tests/__pycache__`. Those are git-ignored, so the gate records them only as additions, not violations.

**Verification on the final tree:**
- The two test modules for this order: `Ran 56 tests … OK (skipped=6)`, including the 12 new tests for S1–S5.
- Full project check: `Ran 898 tests … FAILED (failures=6, errors=1, skipped=17)`. The 7 failures are in `test_autonomous_line`, `test_governed_delivery` and `test_token_efficiency`, outside this order's files. Attempt 2 got the same 7 on a clean copy of main, and the gate's own run of this command in the previous attempts exited 0.
- I called `validate_builder_report` directly with a three-file change set:
  - A literal in `src/page.js` was found there.
  - A non-UTF-8 file and a missing path were skipped and counted.
  - A literal that appears nowhere failed with `searched 1 of 3 delta files, 2 skipped`.
  - With no literals declared, it passed as before.

These points from the earlier report are still open:
- **Empty change set:** when the builder changed nothing, the literal search gets an empty list rather than the gate's fallback list. The fallback includes the work order file that declares the literals, so an attempt that did nothing would otherwise pass its own declaration.
- **What "searched" counts:** in the failure message for a missing literal, it counts only files actually read; skipped files are reported separately.
- **Size limit:** "2 MB" is implemented as 2 × 1024 × 1024 bytes.

The report is at `runs/wo-gh-65/builder.output.md`.