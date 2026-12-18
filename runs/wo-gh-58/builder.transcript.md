The state machine is built and all 33 state-invariant tests pass. The full project check is still red, though: `Ran 919 tests`, `FAILED (failures=6, errors=1, skipped=18)`. Those are the same 7 failures the test-writer saw before the build, and none are caused by this change.

**Why the 7 fail:**
- 5 are human-gate approval tests (`test_autonomous_line` ×3, `test_governed_delivery` ×2). This runner has `GITHUB_ACTIONS` and `GITHUB_ACTOR` set, so `--by ana` is refused as an identity mismatch. With those two variables unset, both files pass (32 tests) on my tree.
- 2 are station-wrapper tests in `test_token_efficiency` that don't touch the code I changed.
- On the base commit 13244db, those three test files fail in exactly the same 7 places.

**What changed:**
- **`anvil/pipeline.py`:** adds the list of 13 allowed step statuses (`STEP_STATUSES`) and the subset that means a step ran (`RAN_STATUSES`).
- **`anvil/line.py`:** declares the phases, events and allowed transitions as data, with their conditions alongside. It also adds a table of exit codes by state, a lookup that refuses undeclared moves (`next_phase`), and a function that reads a stored run's phase (`phase_of`).
- **Approve, resume and exit codes:** `record_approval` and `load_resume` now decide from that table, and `exit_code` reads its table. Their signatures, the approval record and every existing error message are unchanged.
- **The test file:** I only added the counterexample entry, before changing any code. Its failing replay against the base code is saved in `runs/wo-gh-58/evidence/`.
- No new dependencies, and `anvil/runner.py` is untouched.

**The counterexample and its fix:** seed 11 shrinks to `start → deploy_fail → resume`. The old code let a run be resumed after a failed deploy with no approval, which the spec's transition table doesn't allow. It now refuses with a new message telling the operator to approve first. I checked it through the CLI: resume is refused (exit 2), `approve` succeeds, and resume then works. No other counterexample turned up across the 8 seeds.

**Decisions for you:**
1. **Resume after a failed deploy now needs an approval.** This is a behaviour change. The spec's transition table (R1.2) forbids the old move, but R1.3 says behaviour stays as it was, and I followed R1.2. If you'd rather keep the old behaviour, add the "resume from a failed deploy" move to the table and drop the new refusal.
2. **Phase order differs from R1.5's wording.** An approval for the current run now outranks "deploy failed" when reading a run's phase. Without that, R1.2's "approve a failed deploy, then resume" path could never be taken.
3. **The exit-status list is duplicated.** `anvil/line.py` has its own copy of the runner's exit statuses, because the runner already imports `line.py` and the runner can't be edited. A test pins the two lists equal.

The full report is in `runs/wo-gh-58/builder.output.md`.