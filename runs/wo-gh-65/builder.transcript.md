I made one small change in `anvil/runner.py`. The fix from run 1 was already correct and is unchanged. Neither suite is fully green: the focused suites pass, and the full check fails only on the 7 failures the owner amendment says to expect.

**Why attempt 1 failed:** the builder changed no files. When the builder's change list is empty, the pre-review gate falls back to every change in the run. That includes the test-writer's allowed edits to the two test files, so they got reported as protected-path violations against the builder. The "builder changed no file" gap came from the same empty list. None of those findings were about the fix itself.

**This attempt:** the run envelope's validation record now also counts how many changed files the literal search covered, read and skipped (`anvil/runner.py` ~L2565-2570). All existing fields stay. The previous report had left this open, and it gives the builder a real change that stays inside its allowed files (`anvil/gates.py` and `anvil/runner.py`). I didn't create, edit or restore anything under `tests/`. The change to `tests/test_station_budgets_completeness.py` already in the working tree is the test-writer's.

**Checks:**
- **Focused suites** (`test_station_artifact_contract`, `test_station_budgets_completeness`): 56 tests, OK (6 skipped).
- **Full check** (`python -m unittest discover -s tests -p 'test_*.py'`): 898 tests, 6 failures and 1 error. These are the 7 known environment failures assigned to issue #63 (TestHumanGate ×3, TestApprovalPolicy ×2, WrapperEvidenceTests ×2). Full log: `/tmp/wo65-b2-full.log`.
- **Manual pipeline run:** a literal written into `src/page.js` was found there. A literal that appears nowhere failed the gate with the finding "searched 1 of 1 delta files, 0 skipped". The envelope showed the new counts next to every old field.

**Still open** (recorded in `runs/wo-gh-65/builder.output.md`):
- The gate still labels its fallback "builder_delta" while it actually judges every change in the run, which is what produced attempt 1's findings. That code is outside this order's allowed files, so fixing it needs a follow-up order.
- The older station-artifact-contract spec still describes checking literals against the report text. Updating it needs a separate order.
- I didn't run the GitHub Actions line end to end.