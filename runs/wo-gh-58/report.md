# Run Report

Work Order: wo-gh-58
Title: State invariants: a named catalog and property tests for the run lifecycle
Kind: feature
Status: waiting_info

## Intake Outcome

Outcome: waiting_info

This work order is waiting for additional information.

### Questions

- This order is back unchanged\. The description is identical to the filing that went to waiting\_info on 2026\-12\-17T02:16Z, and the issue body visible to intake has no answers, so the earlier questions still stand\. Please put the answers in the issue or the work\-order description before the next firing\.
- Spec conflict \(P\-14\), needs an owner decision: the order requires Hypothesis, but standing specs pin 'Python standard library only' \(station\-timeout, governed\-delivery, autonomous\-line, runtime\-selection\)\. pyproject\.toml has \`dependencies = \[\]\`, and the checks gate runs only \`python \-m unittest discover \-s tests \-p 'test\_\*\.py'\`, with no install step\. Choose one: \(a\) allow Hypothesis as a test\-only exception, recorded in the spec and a decision record, with a declared test extra and a checks/CI install step; or \(b\) stay stdlib\-only, with seeded generated\-sequence tests in unittest\.
- Authorized write set \(P\-15\): \`tests/\` and \`anvil\.json\` are protected paths\. Please list every path this run may write: the new test file names under \`tests/\`, whether any existing tests may change, whether \`anvil\.json\` \(the checks command\), \`pyproject\.toml\` or \`\.github/workflows/\` may change, and where the transition table lives \(a new anvil/ module, a JSON/YAML data file, or the spec\)\.
- Fix scope: should this run only write the catalog, the transition table and the property tests, recording any counterexamples as expected failures or findings with fixes filed as follow\-up orders? Or may it also fix runner or state code in this run, and if so, which modules? If the runner must be refactored to read the single transition declaration, please say so explicitly\.
- 'Consumer specs that touch stateful behaviour must name their invariants': is this a rule for future specs only \(station guidance or a check\), or must this run edit existing specs? If existing specs are in scope, which ones \(for example status\-lifecycle\-stages, continuous\-run\-accounting, intake\-outcomes, bounded\-supervisor\)?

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

