The architecture review passes. The new state tables fit the project's structure and break no recorded decision; one open question, already raised by two other reviewers, still needs your ruling. The review is in `runs/wo-gh-58/reviewer-architecture.review.json`. The new tests ran with 33 tests, all OK; one is skipped because it only runs when `ANVIL_WORK_ORDER_ID` is set.

**What fits:**
- **Placement:** the allowed run transitions and the exit-code mapping now sit as data in `anvil/line.py`, next to the functions that use them. The list of step statuses sits in `anvil/pipeline.py`. Both files are in this order's write set.
- **No new dependencies:** imports still point one way, from `anvil/runner.py` to `anvil/line.py`. `pyproject.toml` dependencies are still empty.
- **Small, pure helpers:** the new helper functions only work on plain data, and file reading stays in the approve and resume functions. Unknown phases and events raise an error that names them. The check that an approval belongs to this run used to be written inline and now lives in one place.

**Debt and nits (not blocking):**
- **Duplicated exit-status list:** the list of run exit statuses in `anvil/line.py` is a second copy of the one in `anvil/runner.py`. It can't be imported because `runner.py` already imports `line.py`, and a test keeps the two equal. The new step-status list has the same problem, because the runner still writes its own literal strings. The clean fix is for `runner.py` to use both lists from `line.py` and `pipeline.py`. That file is outside this order's write set, so I recommend a follow-up order.
- **Exit-code table:** the exit-code function still branches on two verdict names in code, so the table is only partly data.
- **Redundant guard:** the "approval for this run" check on resuming an approved run can never fail.

**Your ruling (raised by the spec and test reviewers too):** should a run whose deploy failed be resumable when no approval is on file? The builder now refuses it; before this change it resumed.
- **Option 1:** keep the refusal, add it to the spec as invariant INV-11, and amend the spec to cover the changed message and phase order. I lean this way because it keeps the transition table smaller.
- **Option 2:** allow the resume again, with the same conditions as resuming a finished run, and drop the refusal.

Both options fit the architecture.

You were also asked to confirm one more thing: one test's check on which paths changed now also allows the generated `status/` pages, not just `runs/`.
{"model": "claude-opus-5-5"}
