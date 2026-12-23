# Task packet: reviewer-spec

## Station prompt

# Reviewer Spec

## Role
Check the implementation against the spec, nothing else.

## Inputs
- spec
- code change

## Outputs
- review

## Rules
- Work only from the inputs listed above and the work order in the packet.
- Produce the output as a file in the repo, not as chat text.
- If the inputs are not enough, say what is missing instead of guessing.
- Never approve your own work. Approval belongs to a different station.
- Keep the change small and mapped to a spec scenario where one applies.

## Output Format

Return a JSON object with this structure:

{
  "station": "reviewer-spec",
  "verdict": "pass | fail | changes_requested",
  "findings": [
    "Specific finding with reference to design system rule or quality bar",
    "Another finding if applicable"
  ]
}

The station field must equal "reviewer-spec", the verdict must be one of pass, fail, or changes_requested, and findings must be a list of strings.

Fill the optional field owner_ruling, a string with the question and the options you see, only when a finding cannot be resolved by the builder inside the order's guardrails (a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give); a finding the builder can fix is never an owner ruling, and the verdict stays pass, fail or changes_requested.

## Consumption discipline

Read the spec and the relevant upstream artifacts first. Search before opening files; read only the relevant ranges. Bound command output and summarize long test logs with failures and a path to the full log. Run focused checks while editing and the required project checks at handoff. Reuse valid upstream work. Keep the final handoff concise, with changed files, evidence and unresolved issues. Preserve the required output contract.


## Owner ruling

Fill the optional review field owner_ruling (a string with the question and the options you see) only when a finding cannot be resolved by the builder inside this order's guardrails: a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give. A finding the builder can fix is never an owner ruling. Your verdict stays pass, fail or changes_requested.


## Practices

Promoted practices that resolved for this station. Follow each rule.

- P-14 (Cross-order spec conflict detection): Before execution, check a new order's hard assertions (pinned counts, unconditional property pins, exact file sets) against standing contracts from prior orders on the same project; a collision is surfaced in the filing for an owner decision, never discovered by the checks gate mid-run.

## Work order

- id: wo-gh-59
- kind: feature
- title: Finding refutation: a blocking finding counts only after it survives disproof
- source: github-issue
- description: Add finding refutation to the factory approver. Stay inside the write set the owner set on 2026-12-17. Write the spec first, on the run branch: .openspec/specs/finding-refutation/spec.md, with numbered scenarios. Build: (1) anvil/approver.py gets a refutation step and the verdict math that uses it. After the reviewers submit, each blocking finding is classed as confirmed, refuted or unverifiable. Only confirmed findings block. Refuted findings are recorded. Unverifiable findings become non-blocking notes. A finding is blocking when its review's verdict is fail or changes_requested. A finding whose cited file:line lies outside the run diff is pre-existing and counts as refuted by construction, unless the refuter shows the change exposes it. On a loopback, only findings that touch the diff since the previous attempt are refuted again. Earlier results for code that did not change are reused. (2) anvil/stations.py wires in the fresh-context refuter so the approver can call it. Owner ruling 2026-12-19 (ii): a built-in finding-refuter defined inside anvil/stations.py is accepted for this order. Do not create stations/finding-refuter/, a manifest, a prompt file or registry-count test changes. A follow-up order owns those. (3) anvil/quality.py records refuted findings per reviewer station as reviewer noise accounting. (4) The new file tests/test_finding_refutation.py covers the confirmed, refuted, unverifiable, pre-existing and loopback cases. It also checks that a review whose blocking findings were all refuted no longer blocks. (5) Update work_orders/wo-gh-59.json. Fixed rules: review-parsing-integrity S2 stays as it is. A review is still one JSON object, findings are a list of strings, and the verdict is pass, fail or changes_requested. Refutation results sit beside the review, never inside it. Decision 0019 (carry_passed_reviews) keeps its current behaviour. The spec must say how carrying treats a review whose findings were all refuted. stop-futile-loops R1 (owner_ruling_needed) does not change. Write nothing else: no pipelines/, no anvil.json, no anvil/runner.py, no existing tests, no review-parsing changes. Test suite: python -m unittest discover -s tests -p 'test_*.py'. Owner ruling 2026-12-19 (i): 7 tests in test_autonomous_line, test_governed_delivery and test_token_efficiency already fail at base 13244db. They are accepted as pre-existing for this order, and S20 is judged against that base: no new failures compared with 13244db. Do not edit those tests or widen the write set to fix them. A separate order owns that. The run stops at the human gate.
- risk_hints: 
- status: new

## Upstream steps

- intake: executed
- spec-writer: executed
- test-writer: executed
- builder: executed
- checks-gate: passed
- loopback: loopback
- builder: executed
- checks-gate: passed

## Run context

Read the upstream work before you start; it is the input your station builds on.

- Output of intake: runs/wo-gh-59/intake.output.md
- Output of spec-writer: runs/wo-gh-59/spec-writer.output.md
- Output of test-writer: runs/wo-gh-59/test-writer.output.md
- Output of builder: runs/wo-gh-59/builder.output.md
- Output of builder: runs/wo-gh-59/builder.output.md

## Loopback feedback (attempt 2 of 3)

This is a re-review. The previous attempt was sent back by checks-gate to builder. Judge the work as it is now, and check that each finding below is resolved; do not pass a finding that is still open.

Reason: Completeness precondition failed: run delta file list for attempt 1 is empty: the builder changed no file

- completeness gap: run delta file list for attempt 1 is empty: the builder changed no file
- # Checks Gate: pre-review
  Basis: builder_delta
  Attempt: 1
  
  # Protected Path Additions (Observed, Not Violations)
  Protected path addition (observed): tests/test_finding_refutation.py (matches tests/)
  
  # Check Commands
  ## Command 1: python -m unittest discover -s tests -p 'test_*.py'
  Exit code: 0
  Output:
  ```
  .0. To configure the initial branch name
  hint: to use in all of your new repositories, which will suppress this warning,
  hint: call:
  hint:
  hint: 	git config --global init.defaultBranch <name>
  hint:
  hint: Names commonly chosen instead of 'master' are 'main', 'trunk' and
  hint: 'development'. The just-created branch can be renamed via this command:
  hint:
  hint: 	git branch -m <name>
  hint:
  hint: Disable this message with "git config set advice.defaultBranchName false"
  Switched to a new branch 'work-branch'
  .................................................s.................................................................................................../opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/unittest/case.py:589: ResourceWarning: unclosed <socket.socket fd=3, family=2, type=1, proto=0, laddr=('127.0.0.1', 33043)>
    if method() is not None:
  ResourceWarning: Enable tracemalloc to get the object allocation traceback
  .../opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/unittest/case.py:589: ResourceWarning: unclosed <socket.socket fd=3, family=2, type=1, proto=0, laddr=('127.0.0.1', 45543)>
    if method() is not None:
  ResourceWarning: Enable tracemalloc to get the

## Output contract

Your complete answer is exactly one review JSON object written to runs/wo-gh-59/reviewer-spec.review.json. The free output transcript stays as provenance and is never parsed for a review.
