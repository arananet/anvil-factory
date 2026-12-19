# Builder report: wo-gh-58, loopback attempt 2 of 3

This round answers the approver's loopback. The previous round's R1 code (INV-11, the R1.3 message routing and the R1.5 phase order) is kept as it was. This round changes only `tests/test_state_invariants.py`. No change to `anvil/`, the spec or pyproject.

## What changed

1. **New test `DeployFailedResumeTests.test_s15_other_failed_deploys_keep_their_base_ref_message_inv11`** (R1.3, S15, INV-11, INV-8). This answers the reviewer-tests finding "Untested change". Each subTest builds a `deploy_failed` run with no approval on file. It asserts a `ValueError` with the **exact base-ref message** (not `DEPLOY_FAILED_REFUSAL`), a byte-identical `runs/wo-x/` (snapshot), and no `human-approval.json` afterwards. The cases:
   - verdict `rejected` gives "the run's verdict is rejected and no human approval is recorded; nothing to resume"
   - verdict `changes_requested` gives the same message with `changes_requested`
   - exit_status `budget_exceeded` (not completed) gives "the run ended with exit status budget_exceeded (cap reached); its record is runs/wo-x/report.json and there is nothing to resume"
   - `human_required: true` gives "the human gate is closed and no approval is recorded; run anvil approve first"

   I checked the expected messages against base 13244db's `load_resume` with a direct probe: base and the final tree return identical messages for all four cases.

   **Red check**: I put the final test file together with HEAD 7924aed's `anvil/line.py` (the round that gave every deploy_failed run the INV-11 message). Result: `FAILED (failures=4, skipped=1)`, one failure per subTest. With the final `line.py`: `Ran 40 tests ... OK (skipped=1)`. Record: `runs/wo-gh-58/evidence/routing-red-check.txt`.

2. **S13 exact equality restored** (R5.1). `test_s13_every_catalog_invariant_is_named_by_a_test` now asserts `set(ids) == {INV-1 .. INV-11}`, replacing the looser `issubset` check. A stray id or an unplanned INV-12 now fails the test. The comment says a new invariant has to be added on purpose.

## Test accounting (P-13), edits to existing tests across this order's loopback rounds

Reviewer-tests asked for this. It belongs in the test-writer's accounting, but that file is not my output, so I record it here:
- (a) `GateTests` was split into a `RunDirCase` base class (setUp, tearDown and `report()` moved up) so that `DeployFailedResumeTests` can share the fixture. This is a refactor with no behaviour change: every GateTests assertion is unchanged.
- (b) `test_s12_counterexample_records_are_well_formed` was tightened. The id regex no longer accepts `R1.x`, and the id must be in the catalog. This follows the owner ruling that relabels the counterexample INV-11.
- (c) `test_s13_*` had been loosened from equality with INV-1..INV-10 to `issubset(INV-1..INV-11)`. **This round reverts that to exact equality with INV-1..INV-11** (item 2 above), so no loosening remains.
- Added: five S15 tests in the earlier round, `test_s12_seed_11_deploy_failed_resume_carries_inv11`, and this round's routing test. The focused count goes from 39 to 40.

## Verification (final tree)

- `python -m unittest tests.test_state_invariants` gives `Ran 40 tests ... OK (skipped=1)` (the skip is the env-gated S14).
- `ANVIL_WORK_ORDER_ID=wo-gh-58 python -m unittest tests.test_state_invariants` gives `Ran 40 tests ... OK`.
- `python -m unittest discover -s tests -p 'test_*.py'` gives `Ran 926 tests ... FAILED (failures=6, errors=1, skipped=18)`. Summary: `runs/wo-gh-58/evidence/full-suite-summary.txt`. This is the same set of 7 the approver and reviewer-tests already traced to base and to the environment: test_autonomous_line.TestHumanGate ×3 and test_governed_delivery.TestApprovalPolicy ×2 fail under GITHUB_ACTIONS/GITHUB_ACTOR, plus test_token_efficiency.WrapperEvidenceTests ×2. None is in this order's write set. The count is one higher than last round (925 to 926) because of the new test. The checks gate previously reported the suite green on its own runner.
- `env -u GITHUB_ACTIONS -u GITHUB_ACTOR python -m unittest discover -s tests -p 'test_*.py'` gives `Ran 926 tests ... FAILED (failures=1, errors=1, skipped=18)`. Only test_token_efficiency.WrapperEvidenceTests (test_claude_correction_includes_both_attempts_s2, test_project_handoff_executes_in_target_tree_s2) remains. Reviewer-tests reproduced the same failure on a detached 13244db worktree.
- S14 write set: `git diff --name-only 13244db`, excluding `runs/` and `status/`, lists only `.openspec/specs/state-invariants/spec.md`, `anvil/line.py`, `anvil/pipeline.py`, `tests/test_state_invariants.py` and `work_orders/wo-gh-58.json`. `pyproject.toml` is unchanged (dependencies `[]`).

## Open, not done by this station

- `work_orders/wo-gh-58.json` has `spec_path: ""`. This is a side effect of the operator re-staging the order. I left it alone, as the approver advised; the operator should restore `.openspec/specs/state-invariants/spec.md` at merge.
- The wording of S15, "gives the same refusal", for an r0 approval: the code keeps R1.3/S4's base message "approval is for a different run", and the test accepts either message. The approver ruled this non-blocking; tightening the spec wording is left to a later order.
- Quality Charter (physical_product): not applicable. This order has no visual output, so I wrote no comparison JSON.
{"model": "claude-opus-5-5"}
