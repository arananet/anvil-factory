# Observer: wo-gh-59 (attempt 2)

## Status: no release took place. A release record is missing.

The deployer step ended as `packet_ready`. It wrote `runs/wo-gh-59/deployer.packet.md`
and no `deployer.output.md`. No release record exists in the repo for this order,
so there is no released change to observe. What follows describes the state of the
run branch, not a release.

## What actually happened (from run artifacts)
- state.json: `verdict: approved`, `current_station: observer`, loopbacks 1.
- Reviews at attempt 2: spec, security, tests, architecture and design all returned `pass`. UX was routed out.
- approver: `completed`, "Approver verdict: approved".
- triage-human: `completed`, **"Human review: not_required"**. The work order says
  "The run stops at the human gate". The gate was skipped, not held. This needs an owner check.
- deployer: `packet_ready` (no release step carried out).

## Checks I ran myself (worktree at b700ee7 plus uncommitted changes)
- `python -m unittest tests.test_finding_refutation`: 35 tests, OK (3 skipped).
- Full suite `python -m unittest discover -s tests -p 'test_*.py'`: 921 tests, 6 failures and 1 error (7 total), 20 skipped.
  All 7 are in the modules the owner accepted as pre-existing at 13244db (ruling 2026-12-19 (i)):
  - test_autonomous_line.TestHumanGate: approval_rules_s4, approve_and_resume_deploys_s4, publisher_held_until_approved_s5
  - test_governed_delivery.TestApprovalPolicy: identity_and_policy_s5, policy_comes_from_the_operator_checkout_s5
  - test_token_efficiency.WrapperEvidenceTests: claude_correction_includes_both_attempts_s2 (error), project_handoff_executes_in_target_tree_s2
  The count matches the 7 the owner accepted. I did not re-run the base commit to check that the test names are the same.

## Inconsistencies seen
1. `anvil/approver.py` has an **uncommitted** change: a ValueError guard in
   `refute_findings` when `previous` is given without `attempt_diff` (R8.1). It is not in any commit
   on the branch. Whoever releases must decide whether it ships.
2. `runs/wo-gh-59/report.md` is stale. It says "Verdict: failed … runtime_refused before the approver",
   and lists triage-human/deployer as not_run. `report.json` and state.json say approved.
   The last commit message, b700ee7 "verdict failed", matches the stale report and does not match the current state.
3. Human gate: see above. It was `not_required`, against the work order's instruction to stop at it.

## Missing to complete observation
- A release record from the deployer (what was released, where, which commit).
- An owner or human decision at the gate the work order requires.
- With those in place, this station can check the released commit against the 7 accepted failures and the spec scenarios.
{"model": "claude-opus-5-5"}
