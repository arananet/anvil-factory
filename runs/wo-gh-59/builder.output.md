# Builder report: wo-gh-59, attempt 2 of 3 (this run)

The checks gate sent this back because attempt 1 changed no file. The refutation build from the earlier run (approver, stations, quality, work order) is still in the tree, and every check that applies to it passes. Rather than make a cosmetic edit, this attempt closes the one fail-open path the earlier reports left open, and adds tests for it.

## What changed, by scenario

- **anvil/approver.py, `refute_findings` (R8.1, S10):** if a caller passes `previous` records but no `attempt_diff` (None), the function now raises `ValueError` naming `attempt_diff` and R8.1. It used to treat the missing diff as an empty map, so every cited path looked unchanged and every earlier result was reused without checking. The spec says the loopback caller passes both values (R8.1), so this only makes a broken call fail loudly. It doesn't pick between the two policies the spec-writer left open. An empty `attempt_diff` (`""`) is still a real diff with no changes, and the behaviour R8.1 states for it is unchanged: cited results are reused. `previous=None` still reuses nothing (R8.3, S11).
- **tests/test_finding_refutation.py:** added two tests to the `Loopback` class. No existing test was edited, skipped or deleted.
  - `test_s10_previous_without_attempt_diff_is_refused`: the call raises, and the refuter is never called.
  - `test_s10_empty_attempt_diff_reuses_cited_results`: with `attempt_diff=""` both cited findings are reused from attempt 1 and the refuter is not called.
  - The test-writer's untracked-files tightening of `test_s20_only_the_allowed_write_set_changed` stays as it was.

Everything else from the earlier build is unchanged and still meets R1 to R10 and S1 to S21. See the scenario-to-test map in `runs/wo-gh-59/test-writer.output.md`.

## Verification (run on the final tree)

- `ANVIL_WORK_ORDER_ID=wo-gh-59 python -m unittest tests.test_finding_refutation` gave `Ran 35 tests in 0.018s OK`. That is 33 earlier tests plus the 2 new ones, including the guarded S15, S18 and S20 tests.
- `ANVIL_WORK_ORDER_ID=wo-gh-59 python -m unittest discover -s tests -p 'test_*.py'` gave `Ran 921 tests in 105.758s FAILED (failures=6, errors=1, skipped=17)`. Full log at /tmp/full.log (not committed). The 7 failing ids are the ones owner ruling 2026-12-19 (i) accepted as pre-existing at 13244db, so there are no new failures (S20):
  - test_autonomous_line.TestHumanGate: approval_rules_s4, approve_and_resume_deploys_s4, publisher_held_until_approved_s5
  - test_governed_delivery.TestApprovalPolicy: identity_and_policy_s5, policy_comes_from_the_operator_checkout_s5
  - test_token_efficiency.WrapperEvidenceTests: claude_correction_includes_both_attempts_s2 (error), project_handoff_executes_in_target_tree_s2
  - The same 7 ids failed at base 13244db in the earlier attempt's worktree comparison. I did not rerun the base this attempt, because this change touches nothing those tests import.
- **Mutation check:** with the new guard turned off, `python -m unittest tests.test_finding_refutation` gave `FAILED (failures=1, skipped=3)`, from the refused-call test. With the guard restored, it passes again.
- **Write set:** `git diff --name-only 13244db`, leaving out runs/ and status/, lists only `.openspec/specs/finding-refutation/spec.md`, `anvil/approver.py`, `anvil/quality.py`, `anvil/stations.py`, `tests/test_finding_refutation.py` and `work_orders/wo-gh-59.json`. `git ls-files --others --exclude-standard` lists nothing. anvil/runner.py, pipelines/, anvil.json, stations/, brain/ and the existing tests are untouched.
- No em dash or en dash in the changed files.
- No visual output. This order is backend Python, so the Quality Charter comparison step does not apply, and no comparison.json was written.

## Unmet, unverified or open

- **Owner or spec-writer decision, now narrower:** the spec doesn't say what happens when `previous` is given without `attempt_diff`. The code now refuses that call instead of reusing everything. If the owner wants "reuse nothing" there instead, it is a one-line change. It would be worth stating as R8.1(d) in the spec. I left the spec text alone because it belongs to the spec-writer.
- R3.1: an exposure-mode `confirmed` must name how the change exposes the code. Only the prompt asks for that; no code checks it.
- A pure rename or a binary change has no hunks, so `diff_lines` gives no lines for it, and a finding that cites such a file is treated as pre-existing. The spec doesn't cover these diffs. This is for the runner-wiring follow-up.
- Refutation is still not live in factory runs until the follow-up order wires it into anvil/runner.py (R10.1).
{"model": "claude-opus-5-5"}
