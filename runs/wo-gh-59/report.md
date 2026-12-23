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
Add finding refutation to the factory approver. Stay inside the write set the owner set on 2026-12-17. Write the spec first, on the run branch: .openspec/specs/finding-refutation/spec.md, with numbered scenarios. Build: (1) anvil/approver.py gets a refutation step and the verdict math that uses it. After the reviewers submit, each blocking finding is classed as confirmed, refuted or unverifiable. Only confirmed findings block. Refuted findings are recorded. Unverifiable findings become non-blocking notes. A finding is blocking when its review's verdict is fail or changes_requested. A finding whose cited file:line lies outside the run diff is pre-existing and counts as refuted by construction, unless the refuter shows the change exposes it. On a loopback, only findings that touch the diff since the previous attempt are refuted again. Earlier results for code that did not change are reused. (2) anvil/stations.py wires in the fresh-context refuter so the approver can call it. Owner ruling 2026-12-19 (ii): a built-in finding-refuter defined inside anvil/stations.py is accepted for this order. Do not create stations/finding-refuter/, a manifest, a prompt file or registry-count test changes. A follow-up order owns those. (3) anvil/quality.py records refuted findings per reviewer station as reviewer noise accounting. (4) The new file tests/test_finding_refutation.py covers the confirmed, refuted, unverifiable, pre-existing and loopback cases. It also checks that a review whose blocking findings were all refuted no longer blocks. (5) Update work_orders/wo-gh-59.json. Fixed rules: review-parsing-integrity S2 stays as it is. A review is still one JSON object, findings are a list of strings, and the verdict is pass, fail or changes_requested. Refutation results sit beside the review, never inside it. Decision 0019 (carry_passed_reviews) keeps its current behaviour. The spec must say how carrying treats a review whose findings were all refuted. stop-futile-loops R1 (owner_ruling_needed) does not change. Write nothing else: no pipelines/, no anvil.json, no anvil/runner.py, no existing tests, no review-parsing changes. Test suite: python -m unittest discover -s tests -p 'test_*.py'. Owner ruling 2026-12-19 (i): 7 tests in test_autonomous_line, test_governed_delivery and test_token_efficiency already fail at base 13244db. They are accepted as pre-existing for this order, and S20 is judged against that base: no new failures compared with 13244db. Do not edit those tests or widen the write set to fix them. A separate order owns that. The run stops at the human gate.
```

### Rescope Reasons

- The 2026\-12\-17 owner amendment answers the P\-15 write\-set stop\. The listed files are the full authorised set\.
- The P\-14 conflict with review\-parsing\-integrity S2 is settled by the write set\. Structured findings would need the review parser and its catalog tests, and neither is authorised\. So S2 stays, refutation results sit beside the review, and every finding in a fail or changes\_requested review counts as blocking\.
- Cut: a refuter stage in pipelines/\. That directory is protected and excluded\. The refuter is called from the approver and wired through anvil/stations\.py\.
- Cut, per owner ruling 2026\-12\-19 \(ii\): a standalone stations/finding\-refuter/ directory, its manifest, prompt and registry wiring under decision 0001, and the registry count test\. A follow\-up order owns these\. The built\-in refuter in anvil/stations\.py is accepted\.
- Cut, per owner ruling 2026\-12\-19 \(i\): fixing the 7 pre\-existing failures in test\_autonomous\_line, test\_governed\_delivery and test\_token\_efficiency\. They fail at base 13244db, S20 is judged against that base, and a separate order owns the fix\.
- Cut: changes to anvil/runner\.py, a new decision record under brain/decisions/, and showing noise metrics on the status page or in brain/\. None of these is in the write set\.
- Left to the spec\-writer: how carried reviews \(decision 0019\) treat reviews whose findings were all refuted, the diff base for loopback re\-refutation \(the previous attempt's tree\), and whether the feature sits behind a switch\. All of these can be answered inside the write set\.
- Defaults apply for budget and pipeline: sdlc\-default from anvil\.json and the standing anvil\.yaml caps \(6,000,000 tokens, 32 agent calls, 40 runtime turns\)\.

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

Verdict: approved

All counted reviews passed. (Expected 5 reviews after routing.)

## Steps

- intake: executed
- spec-writer: executed
- test-writer: executed
- builder: executed
- checks-gate: passed
- loopback: loopback
- builder: executed
- checks-gate: passed
- reviewer-spec: executed
- reviewer-security: executed
- reviewer-tests: executed
- reviewer-architecture: executed
- reviewer-design: executed
- reviewer-ux: routed_out
- approver: completed
- triage-human: completed
- deployer: packet_ready
- observer: executed

