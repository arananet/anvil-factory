# Run Report

Work Order: wo-gh-57
Title: Verification surface: every project declares how the line runs it, or a waiver
Kind: feature
Status: waiting_info

## Intake Outcome

Outcome: waiting_info

This work order is waiting for additional information.

### Questions

- Nobody has answered the previous intake's questions\. The order went back to a runnable status, but its description is unchanged and no answers are recorded on the work order, in brain/decisions or in brain/inbox\. Please record the answers below on the work order, or in the issue body that gets synced into it, before you fire it again\.
- Scope: should this run deliver only the spec \(\.openspec/specs/verification\-surface/spec\.md, which is not a protected path, with low risk and content surface only\), with intake enforcement, the determinism double\-run and the bite test split into follow\-up orders? If one run should deliver all five pieces, answer the questions below\.
- Write set \(P\-15\): list the full authorized write set\. That covers anvil\.yaml \(verify/waiver schema\); anvil\.json and pipelines/, which are protected, and whether either one is touched; stations/intake/PROMPT\.md; the check module under anvil/ \(gates\.py or a new module\); brain/decisions; and any existing tests under tests/, which is protected, that need adapting rather than new tests\.
- Conflict with the intake\-outcomes contract \(P\-14\): \.openspec/specs/intake\-outcomes/spec\.md allows exactly four outcomes and limits 'rejected' to harmful, deceptive or unlawful work\. When a project has no verify block and no waiver, which outcome should intake give? If the answer needs a new outcome, or a non\-refusal 'rejected', the owner has to approve amending the intake\-outcomes spec in the same write set\.
- Projects already in place: anvil\-factory's anvil\.yaml has no verify block, and neither do the status projects \(sentia, platform25, taskline\)\. Should this change also add a verify block or waiver to anvil\-factory? And what should happen to the other projects: a grace period, a default, or separate orders? Without one of these, enforcement stops every later order at intake\.
- Ownership: the line has no QA station\. Which station or gate owns the bite test, the proof that the verify command can fail? And is the determinism double\-run part of checks\-gate, i\.e\. run the verify command twice with the same seed and compare the machine\-readable results?
- Verify block shape: is 'budget' a time limit, a token limit or an iteration count? Is the machine\-readable result stdout JSON, a JSON file path, or an exit code plus a JSON summary? And what fields must a waiver carry \(reason, owner, expiry\)?

## Routing

**Decision**: Default applied: work is unrated, using full panel at policy models

**Selected reviewers** (5):
- reviewer-spec (model: review-balanced)
- reviewer-security (model: review-strong)
- reviewer-tests (model: review-balanced)
- reviewer-architecture (model: review-balanced)
- reviewer-design (model: review-balanced)

**Routed out** (1):
- reviewer-ux: Routed out: no UI surface

## Verdict

Verdict: packet_ready

The run ended (intake_stopped) before the approver step, so no reviews were aggregated into a verdict.

## Steps

- intake: executed
- spec-writer: not_run
- test-writer: not_run
- builder: not_run
- checks-gate: not_run
- reviewer-spec: not_run
- reviewer-security: not_run
- reviewer-tests: not_run
- reviewer-architecture: not_run
- reviewer-design: not_run
- reviewer-ux: not_run
- approver: not_run
- triage-human: not_run
- deployer: not_run
- observer: not_run

