The security review passes. I wrote it to `runs/wo-gh-58/reviewer-security.review.json` with six findings and no owner ruling.

- **Approval and resume:** an approval still has to be an `anvil/approval@1` record naming this run and this work order before it counts. `load_resume` passes the work order id in explicitly rather than trusting the report's own field. A mismatched approval is refused with the same message as before. No route to resume was widened.
- **New `deploy_failed` rule (INV-11):** a failed deploy with no matching approval is always refused. The only way back is to run `anvil approve`, which still enforces the approval policy, then `anvil resume`. A run phase with no resume rule is refused, not let through. The `human_required` check is now stricter than before, which only tightens access.
- **`record_approval`:** an override is recorded only when `--override` is given and the verdict is one that allows it. The approval policy check still runs on every approval. Values read from `report.json` are only compared against fixed allowed lists, so a tampered report can't pick an arbitrary exit code.
- **Attack surface:** the change adds no dependencies, endpoints, outbound calls or file writes in `anvil/`. The only subprocess in the tests is a `git diff` run with an argument list, a timeout and no shell, in a test that only runs when `ANVIL_WORK_ORDER_ID` is set. A scan for common token patterns found nothing in the diff, the run folder or the test file.
- **Tests I ran:**
  - `tests.test_state_invariants`: 39 tests OK, with 1 skipped (that same env-gated test).
  - The approval-gate suites (`test_autonomous_line`, `test_governed_delivery`): OK with the GitHub environment variables unset. With those variables set they also fail on the base commit, so the failures don't come from this change.
- **Not a security issue:** `work_orders/wo-gh-58.json` now has `spec_path` set to an empty string. The spec reviewer flagged this too. It should be restored at merge so later runs of this order get the spec.
{"model": "claude-opus-5-5"}
