# Run Report

Work Order: wo-gh-59
Title: Finding refutation: a blocking finding counts only after it survives disproof
Kind: feature
Status: waiting_info

## Intake Outcome

Outcome: waiting_info

This work order is waiting for additional information.

### Questions

- Which protected paths may this run change? Under P\-15 the filing has to list its writes up front, and this one lists none\. A refutation step that sits between the reviewers and the approver most likely needs a new step in pipelines/sdlc\-default\.json, and maybe in hotfix\.json, plan\-build\-test\.json and the other review\-bearing pipelines\. pipelines/ is protected in anvil\.json\. Please name each pipeline file to edit, or say the step must live in the runner only, with no pipeline edits\.
- Which tests may be adapted, and is adding new test files under tests/ allowed? tests/ is protected\. The existing suites that look at pipeline shape, review counting and loopback order are likely to be affected by a new step and by findings that block or downgrade\. These include tests/test\_anvil\.py, test\_autonomous\_line\.py, test\_review\_parsing\_integrity\.py, test\_station\_budgets\_completeness\.py and test\_reviewer\_ux\.py\.
- Is the refuter a new station, with its own stations/\<name\>/ prompt, model tier, budget and packet contents? Or is it a runner\-side call with no station? If it is a station, should its packet hold the full tree, or only the finding, the diff and the spec text it cites? Fresh context argues for the smaller packet\.
- Reviewer noise accounting does not exist in any current spec\. Should this order define it, and if so, where is it recorded and what fields does it have? Or should the order only record refuted findings and leave the accounting to a later order?
- How should the order combine with decision 0019 \(efficiency\.carry\_passed\_reviews\)? On a loopback, should diff\-only re\-refutation also re\-check confirmed findings from carried reviews, or only new and changed blocking findings? And does a refuted finding turn a changes\_requested review into one that counts as a pass for carrying?
- What counts as the change exposing a pre\-existing finding? For example: the changed lines call the flawed code, or the diff makes a new path reachable\. Without a definition, this exception decides whether real defects get refuted by construction\.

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

