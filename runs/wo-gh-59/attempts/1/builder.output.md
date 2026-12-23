# Builder report: wo-gh-59, attempt 3

I changed no code this attempt. The build from attempt 2 is still in the tree. The spec is unchanged (spec-writer). The only test change this attempt was the test-writer's: `test_s20_only_the_allowed_write_set_changed` now also lists untracked files. Attempt 2 did not fail on a finding. It ended when the reviewer-security station got a 402 billing error and the stations after it were skipped. So no review finding is waiting on a code fix. I re-checked the final tree against the spec and the updated tests, and it passes.

## What is in the tree, by scenario (from attempt 2, re-checked now)

- **anvil/approver.py**
  - `extract_citations` and `diff_lines` parse finding citations and diff lines (R2, S8, S9, S21).
  - `refute_findings` classes each finding as confirmed, refuted or unverifiable (R1, S1 to S6). It also handles the pre-existing / exposure mode (R3, S7) and loopback reuse (R8, S10, S11).
  - `write_refutation_records` writes `<station>.refutation.json` beside the review, and the review itself is never changed (R5, S12).
  - `aggregate_explained(..., refutation=)` holds the verdict math (R6, S1 to S3, S13, S14). With no refutation passed, the result is the same as before.
  - A refuter failure keeps the finding confirmed, and the reason it records is capped in length (R1.7, S5).
- **anvil/stations.py**: the built-in finding-refuter, with `refuter_packet` and `make_refuter` (R4, S15, S16). Each finding gets a fresh packet. Untrusted text sits inside fences it cannot close. Nothing is added under `stations/` and no registry entry is made.
- **anvil/quality.py**: `reviewer_noise` counts refuted findings per reviewer station (R7, S17).
- **work_orders/wo-gh-59.json**: `spec_path` is set (order item 5).
- **Decision 0019 carrying and stop-futile-loops R1** are unchanged. `anvil/runner.py` is byte-identical to the base (R9, S18, S19).

## Verification (run on the final tree, attempt 3)

- `ANVIL_WORK_ORDER_ID=wo-gh-59 python -m unittest tests.test_finding_refutation` gave `Ran 33 tests in 0.018s OK`. This includes the guarded S15, S18 and S20 tests, so the write-set check now covers untracked files too.
- `ANVIL_WORK_ORDER_ID=wo-gh-59 python -m unittest discover -s tests -p 'test_*.py'` gave `Ran 919 tests in 107.955s FAILED (failures=6, errors=1, skipped=17)`. These 7 tests fail:
  - test_autonomous_line.TestHumanGate: test_approval_rules_s4, test_approve_and_resume_deploys_s4, test_publisher_held_until_approved_s5
  - test_governed_delivery.TestApprovalPolicy: test_identity_and_policy_s5, test_policy_comes_from_the_operator_checkout_s5
  - test_token_efficiency.WrapperEvidenceTests: test_claude_correction_includes_both_attempts_s2 (error), test_project_handoff_executes_in_target_tree_s2
- **Base comparison (S20, owner ruling 2026-12-19 (i)):** I reran the three modules this attempt in a temporary detached worktree at 13244db, which I removed afterwards. They gave `FAILED (failures=3)`, `FAILED (failures=2)` and `FAILED (failures=1, errors=1)`, with the same 7 ids. So there is no new failure compared with the base.
- **Write set:** `git status --short --untracked-files=all` shows nothing outside `runs/` except `tests/test_finding_refutation.py`, which is the test-writer's change. I made no source changes this attempt.
- **Exercised by hand** through the real functions:
  - Input: one `fail` review with an in-diff finding (`x.py:11`) and a finding outside the diff (`old.py:3`). The refuter refutes both.
  - Result: the record is marked `pre_existing` only for `old.py:3`, and `effective_verdict` is `pass`.
  - Verdicts: `aggregate_explained(reviews, refutation=recs)` returned `approved` with the rule "Reviewer reviewer-security had no confirmed blocking finding, so it counts as pass. Refutation: 0 confirmed, 2 refuted, 0 unverifiable." Without refutation, the same reviews still return `rejected`.
  - Noise: `reviewer_noise` returned `refuted: 2, pre_existing_refuted: 1` for reviewer-security.

## Unmet, unverified or open

- Nothing in the spec is unmet that I know of.
- **Open owner decision (raised by spec-writer, not decided by the spec):** if a loopback passes `previous` but no `attempt_diff`, then `attempt_spans` is empty and every earlier result is reused. Reviewer-security suggested reusing nothing in that case. I left this as it is because the spec does not decide it. It only matters once the runner-wiring follow-up calls refutation.
- R3.1: an exposure-mode "confirmed" result is supposed to name how the change exposes the code. Only the prompt asks for this, and no code checks it.
- `diff_lines` gives no lines for a pure rename or a binary change, so a finding that cites such a file is treated as pre-existing. The spec does not cover these diffs.
- The feature does not run in factory runs until a follow-up order wires it into `anvil/runner.py` (R10.1, out of scope here).
{"model": "claude-opus-5-5"}
