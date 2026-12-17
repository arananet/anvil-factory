# Run Report

Work Order: wo-gh-59
Title: Finding refutation: a blocking finding counts only after it survives disproof
Kind: feature
Status: waiting_info

## Intake Outcome

Outcome: waiting_info

This work order is waiting for additional information.

### Questions

- P\-15, write set: the filing does not list which files the order is allowed to change\. Adding a refutation step after the reviewers touches protected paths: tests/ \(new tests, and possibly changes to existing review\-parsing and approver tests\), and likely pipelines/ \(a new station or stage in sdlc\-default\.json, greenfield\.json, hotfix\.json, docs\-only\.json and the content pipelines\) or anvil\.json\. Please list every file the order may write, in the same form as wo\-gh\-43\. Name the anvil/ modules \(runner, approver/review counting\), the new station directory \(for example stations/refuter/\), the decision record number \(0020?\), the spec path \.openspec/specs/finding\-refutation/spec\.md, and state per protected path whether it may change or stays untouched\. If existing tests may change, name each one\.
- P\-14, conflict with review\-parsing\-integrity S2: that spec requires a review to be exactly one JSON object whose findings field is a list of strings, with verdict one of pass, fail or changes\_requested\. Nothing in that contract marks a finding as 'blocking', and a finding cannot carry a status of confirmed, refuted or unverifiable\. Which do you want? \(a\) Change the review contract to structured findings \(with severity or blocking, and refutation status\), which amends S2 and its catalog tests\. \(b\) Keep S2 as it is and keep refutation results in a separate artifact, for example runs/\<wo\>/\<station\>\.refutation\.json\. If \(b\), how is a blocking finding told apart from a non\-blocking one: is every finding in a fail or changes\_requested review treated as blocking?
- P\-14, conflict with decision 0019 \(carry\_passed\_reviews\): how should refutation work with carried reviews? Is a review whose blocking findings were all refuted counted as a pass, and so eligible to be carried on the next loopback? Does a loopback to the spec\-writer also drop earlier refutation results, the way it drops kept reviews? 'Diff\-only re\-refutation on loopbacks' needs a defined diff base: the previous attempt's tree, or the run branch base?
- Verdict effect: if every blocking finding in a changes\_requested or fail review is refuted or downgraded to a note, does the runner rewrite that review's effective verdict to pass for the approver, or does the approver read the refutation artifact itself? Does stop\-futile\-loops R1 \(owner\_ruling\_needed\) bypass refutation, or is it refuted too?
- Reviewer noise accounting: where should refuted findings be recorded, and in what shape? Options include the run report, brain/ reviewer stats, or a status page metric\. Is the accounting in scope for this order, or only the recording, with the accounting as a later order?
- Pre\-existing code: 'refuted by construction unless the change exposes them' needs a test the runner can check\. Is a finding pre\-existing when its cited file:line is outside the run diff? Who decides that the change 'exposes' it: the refutation station's judgment, or a deterministic rule?
- Run parameters: which pipeline does this order run on \(sdlc\-default?\), which model tier and budget does the refutation station get, and is the token cap the standing 6,000,000 from anvil\.yaml? Should the feature sit behind a switch that defaults to off \(like efficiency\.carry\_passed\_reviews\), with the factory turning it on? Which literals must appear in the builder report?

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

