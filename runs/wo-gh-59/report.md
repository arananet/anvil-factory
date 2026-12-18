# Run Report

Work Order: wo-gh-59
Title: Finding refutation: a blocking finding counts only after it survives disproof
Kind: feature
Status: new

## Intake Outcome

Outcome: rescoped

This work order was rescoped at intake.

### Rescoped Description

```
Add finding refutation to the factory approver, staying inside the write set the owner set on 2026-12-17. Spec first, on the run branch: .openspec/specs/finding-refutation/spec.md, with numbered scenarios. Build: (1) anvil/approver.py gets a refutation step and the verdict math that uses it. Once the reviewers have submitted, every blocking finding is classified as confirmed, refuted or unverifiable. Only confirmed findings block. Refuted findings are recorded. Unverifiable findings become non-blocking notes. A finding is blocking when it comes from a review whose verdict is fail or changes_requested. A finding whose cited file:line lies outside the run diff counts as pre-existing and is refuted by construction, unless the refuter shows the change exposes it. On a loopback, only findings that touch the diff since the previous attempt are refuted again. Earlier results for code that did not change are reused. (2) anvil/stations.py wires up the fresh-context refuter (registry entry and loading) so the approver can call it. (3) anvil/quality.py records refuted findings per reviewer station as reviewer noise accounting. (4) The new test file tests/test_finding_refutation.py covers confirmed, refuted, unverifiable, pre-existing and loopback cases, and checks that a review with all its blocking findings refuted no longer blocks. (5) work_orders/wo-gh-59.json is updated. Fixed rules: review-parsing-integrity S2 stays as it is (a review is still one JSON object, findings are a list of strings, verdict is pass, fail or changes_requested), so refutation results live beside the review and never inside it. Decision 0019 (carry_passed_reviews) keeps its current behaviour, and the spec must say how a review whose findings were all refuted interacts with carrying. stop-futile-loops R1 (owner_ruling_needed) is not changed. Write nothing else: no pipelines/, no anvil.json, no anvil/runner.py, no existing tests, no review-parsing changes. Full suite stays green: python -m unittest discover -s tests -p 'test_*.py'. The run stops at the human gate.
```

### Rescope Reasons

- The owner amendment answers the P\-15 write\-set stop\. The listed files are the complete authorised set, and the spec\-writer and builder must not go outside it\.
- P\-14 conflict with review\-parsing\-integrity S2 is settled by the write set\. Changing reviews to carry structured findings \(blocking flag, refutation status\) would need the review parser and its existing catalog tests, and neither is authorised\. That option is cut\. S2 stays, refutation results sit beside the review, and every finding in a fail or changes\_requested review counts as blocking\.
- Cut: adding a refuter stage to pipelines/ \(sdlc\-default\.json, greenfield\.json, hotfix\.json and the others\)\. pipelines/ is protected and the owner excluded it\. The refuter is called from the approver and wired through anvil/stations\.py instead\.
- Cut: changes to anvil/runner\.py, a new decision record under brain/decisions/, and noise metrics on the status page or in brain/\. None of these is in the write set\. Noise accounting covers only recording in anvil/quality\.py\. Showing the numbers anywhere else is a later order\.
- Left to the spec\-writer and fixed in the spec: how carried reviews \(decision 0019\) treat reviews whose findings were all refuted, the diff base for re\-refutation on loopbacks \(the previous attempt's tree\), and whether the feature sits behind a switch\. Answering these needs no file outside the write set\.
- Still unanswered from the earlier stop: model tier, budget and required builder\-report literals\. Defaults apply: pipeline sdlc\-default from anvil\.json, and the standing anvil\.yaml caps \(6,000,000 tokens, 32 agent calls, 40 runtime turns\)\. The owner can override these before firing\.

Risk: medium

Surfaces: data, content

## Routing

**Decision**: Medium risk: full panel at policy models

**Selected reviewers** (5):
- reviewer-spec (model: review-balanced)
- reviewer-security (model: review-strong)
- reviewer-tests (model: review-balanced)
- reviewer-architecture (model: review-balanced)
- reviewer-design (model: review-balanced)

**Routed out** (1):
- reviewer-ux: Routed out: no UI surface

## Verdict

Verdict: changes_requested

Reviewer reviewer-security requested changes. (Expected 5 reviews after routing.)

## Steps

- intake: executed
- spec-writer: executed
- test-writer: executed
- builder: executed
- checks-gate: passed
- reviewer-spec: executed
- reviewer-security: executed
- reviewer-tests: executed
- reviewer-architecture: executed
- reviewer-design: executed
- reviewer-ux: routed_out
- approver: completed
- triage-human: not_run
- deployer: not_run
- observer: not_run

