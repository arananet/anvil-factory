The architecture review passes. I wrote it to `runs/wo-gh-58/reviewer-architecture.review.json` and it parses as valid JSON. The order still isn't ready for approval, because the tests reviewer's "changes requested" is still open.

**Structure**
- **Placement:** the lifecycle tables are in `anvil/line.py` and the step statuses are in `anvil/pipeline.py`. Imports still point one way (runner imports line, never the reverse).
- **Dependencies:** none added; `pyproject.toml` still lists none, as the owner required.
- **Write set:** the code diff touches only the order's allowed files, plus `status/`, which the owner allowed on 2026-12-19.

**The 2026-12-19 owner ruling**
- **INV-11 is held by the transition table itself.** There is no entry for resuming from `deploy_failed`, so the only way back is approve, then resume.
- **R1.5:** `phase_of` puts a binding approval ahead of `deploy_failed`, as amended.
- **This round's message change:** it decides which run gets the new message by reusing the existing "finished, resume" rule rather than copying its conditions. That keeps one source of truth.
- **No decision broken:** nothing in `brain/decisions` covers `deploy_failed`.

**Non-blocking notes in the review**
- **Readability:** reading another phase's rule to pick a message for `deploy_failed` is an implicit link between the two entries. A named constant would make it obvious.
- **Duplicated constants (carried over):** the run exit statuses are copied from `anvil/runner.py`, and the runner still writes its own step-status strings. The clean fix is to have the runner import both, but `runner.py` is outside this order. This should be filed as a follow-up order.
- **Partly-data exit codes (carried over):** the exit-code table still depends on code that checks two verdict names.
- **Work order file:** in `work_orders/wo-gh-58.json`, `spec_path` is empty and the description still says Hypothesis. The operator should set `spec_path` to `.openspec/specs/state-invariants/spec.md` so later runs get the spec.
- **Open test gap:** the tests reviewer found that no test checks which message a failed-deploy run gets when an older rule already refused it. That's coverage, not structure, but it should be fixed before approval.

The order's own tests pass when I run them here: 39 ran, 1 skipped. The skipped one checks the write set and only runs when `ANVIL_WORK_ORDER_ID` is set.
{"model": "claude-opus-5-5"}
