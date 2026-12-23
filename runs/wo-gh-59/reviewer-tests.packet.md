# Task packet: reviewer-tests

## Station prompt

# Reviewer Tests

## Role
Check that tests are real, mapped, and passing.

## Inputs
- spec
- tests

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
  "station": "reviewer-tests",
  "verdict": "pass | fail | changes_requested",
  "findings": [
    "Specific finding with reference to design system rule or quality bar",
    "Another finding if applicable"
  ]
}

The station field must equal "reviewer-tests", the verdict must be one of pass, fail, or changes_requested, and findings must be a list of strings.

Fill the optional field owner_ruling, a string with the question and the options you see, only when a finding cannot be resolved by the builder inside the order's guardrails (a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give); a finding the builder can fix is never an owner ruling, and the verdict stays pass, fail or changes_requested.

## Consumption discipline

Read the spec and the relevant upstream artifacts first. Search before opening files; read only the relevant ranges. Bound command output and summarize long test logs with failures and a path to the full log. Run focused checks while editing and the required project checks at handoff. Reuse valid upstream work. Keep the final handoff concise, with changed files, evidence and unresolved issues. Preserve the required output contract.


## Owner ruling

Fill the optional review field owner_ruling (a string with the question and the options you see) only when a finding cannot be resolved by the builder inside this order's guardrails: a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give. A finding the builder can fix is never an owner ruling. Your verdict stays pass, fail or changes_requested.


## Practices

Promoted practices that resolved for this station. Follow each rule.

- P-12 (Evidence must reproduce against the final tree): An evidence file whose claims do not reproduce against the final tree is itself a finding; the reviewers' own rerun is the authority over any recorded evidence.
- P-13 (Test accounting names baseline, additions and edits): Test accounting must name the baseline count, the added test files and the edited test files, with a justification for each edit; an unaccounted change is a finding.

## Craft skills

Curated craft guidance resolved for this station and this work order. Order of authority: the work order and its spec, then the project design system and decisions, then promoted practices, then these skills. Where a skill conflicts with any of those, the skill yields. Apply what fits the work in front of you; a skill is a bar to meet, not a checklist to recite.

### Skill: test-design

A test is evidence only if it would fail when the behaviour is wrong. A suite that passes against an empty implementation, or that never touches the real artifact, is a facade and is worse than no suite because it is trusted.

**Map to the spec**
- One spec scenario, at least one test, named after the scenario it proves (S3 in the test name or docstring). A reader should be able to go from a scenario id to its test and back.
- Test the behaviour the scenario states, through the public interface. Do not assert private structure, call order or exact log text unless the spec requires it.

**Make the test able to fail**
- Before the implementation exists the new tests must fail, and fail for the right reason (the behaviour is missing, not an import error). Run them and record that.
- Exercise the real thing: read the real file the order produces, call the real function, run the real command. A test that builds its own copy of the expected output and checks the copy proves nothing.
- Assert specific values. `assertTrue(result)` and "does not raise" are rarely enough; state the expected value, count or message.
- Do not mock the unit under test, and do not mock so much that the test only checks the mocks. Fake the edges (network, clock, randomness), keep the logic real.

**Cover what breaks**
- For each scenario ask: empty, one, many; the boundary and one past it; malformed input; missing file or dependency; repeated call; wrong type. Write the cases that could plausibly fail.
- For every validation rule, test one input that passes and one that is rejected with the named reason.
- For anything computed from the tree (counts, lists, versions), compute the expected value in the test at run time instead of hard coding a number that will go stale.

**Keep tests trustworthy**
- Deterministic: no dependence on wall clock, test order, network or leftover files. Use temporary directories and fixed seeds.
- Isolated: each test sets up what it needs and cleans up. No test depends on another having run.
- Fast and readable: arrange, act, assert, with one clear reason to fail per test. Use helpers for setup so the body shows only what matters.
- Follow the project's existing test framework, layout and naming. Do not add a test dependency the project does not already use.

**Account for the suite honestly**
- State the baseline count before your change, the tests you added and the tests you edited, and why each edit was needed.
- Never weaken, skip or delete an existing test to make a run pass. If an existing test is wrong, say so and name it; that is a finding, not a cleanup.
- Reported results must reproduce against the final tree. Run the full project check command last and quote its real summary line.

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
- reviewer-spec: executed
- reviewer-security: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.
The checks gate runs the project checks listed here; run them yourself before you hand off.

- Output of intake: runs/wo-gh-59/intake.output.md
- Output of spec-writer: runs/wo-gh-59/spec-writer.output.md
- Output of test-writer: runs/wo-gh-59/test-writer.output.md
- Output of builder: runs/wo-gh-59/builder.output.md
- Output of builder: runs/wo-gh-59/builder.output.md
- Output of reviewer-spec: runs/wo-gh-59/reviewer-spec.output.md
- Output of reviewer-security: runs/wo-gh-59/reviewer-security.output.md
- Project check: `python -m unittest discover -s tests -p 'test_*.py'`

## TDD red check

The project checks passed before the builder ran: the new tests did not fail first. Verify that the tests exercise the new behavior and would fail without the change.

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

Your complete answer is exactly one review JSON object written to runs/wo-gh-59/reviewer-tests.review.json. The free output transcript stays as provenance and is never parsed for a review.
