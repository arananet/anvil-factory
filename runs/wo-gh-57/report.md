# Run Report

Work Order: wo-gh-57
Title: Verification surface: every project declares how the line runs it, or a waiver
Kind: feature
Status: waiting_info

## Intake Outcome

Outcome: waiting_info

This work order is waiting for additional information.

### Questions

- Write set \(P\-15\): this order changes protected and contract surfaces, but the filing doesn't list what it is allowed to write\. Please list the full authorized write set up front\. Candidates are: anvil\.yaml \(new verify block or waiver schema\), anvil\.json \(protected\_paths are tests/, anvil\.json and pipelines/; say whether either file is touched\), pipelines/ \(does the determinism double\-run become a pipeline step or a checks\-gate check?\), stations/intake/PROMPT\.md, the check module under anvil/ \(gates\.py, executor\.py or a new module\), the station that owns the 'QA bite test', the new spec \.openspec/specs/verification\-surface/spec\.md and a brain/decisions record\. Also name any existing tests that need adapting, as opposed to new tests written by test\-writer\.
- Conflict with the intake\-outcomes contract \(P\-14\): \.openspec/specs/intake\-outcomes/spec\.md allows four outcomes and limits 'rejected' to harmful, deceptive or unlawful work\. When a project has no verify block and no waiver, which outcome should intake give: waiting\_info, rescoped, or something else? If it should be 'rejected', the owner has to approve amending the intake\-outcomes spec, and the write set must include that amendment\.
- Projects already in place: anvil\-factory's own anvil\.yaml has no verify block, and neither do the status projects \(sentia, platform25, taskline\) as far as I can tell\. If intake starts enforcing on day one, every later order on these projects stops at intake, including the follow\-up orders\. Should this order add a verify block or an explicit waiver to anvil\-factory's anvil\.yaml in the same change? And is there a grace period or default for the other projects, or should they get their own orders?
- Where 'QA' lives: the line has no QA station \(stations/ has test\-writer, reviewer\-tests and checks\-gate\)\. Which station or gate owns the bite test, which proves the verify command can fail? And does the determinism double\-run go in the checks\-gate \(run the verify command twice with the same seed and compare the machine\-readable results\), or somewhere else?
- Verify block shape: please confirm the required fields and result format\. The issue names command, seed, budget and a machine\-readable result\. Is the budget a time limit, a token limit or an iteration count? Is the result a JSON file path, stdout JSON, or an exit code plus a JSON summary? And what must a waiver contain \(reason, owner, expiry\)?
- Scope: this filing bundles five changes: the spec, the anvil\.yaml schema, intake enforcement, the determinism check and the bite test\. Should one run deliver all five, or should this order deliver the spec plus the schema and its validation, with enforcement and the checks split into follow\-up orders?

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

