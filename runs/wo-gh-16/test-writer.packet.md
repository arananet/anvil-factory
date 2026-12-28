# Task packet: test-writer

## Station prompt

# Test Writer

## Role
Write tests that map to spec scenarios before implementation.

## Inputs
- spec

## Outputs
- tests

## Rules
- Work only from the inputs listed above and the work order in the packet.
- Produce the output as a file in the repo, not as chat text.
- If the inputs are not enough, say what is missing instead of guessing.
- Never approve your own work. Approval belongs to a different station.
- Keep the tests scoped to the spec scenarios for this work order.

## Definition of done
- Each spec scenario has at least one test that names it, written as a file in the project's test layout and framework.
- The tests exercise the real artifact the order produces (the real file, function or command). A test that never touches the real artifact is a facade and fails the order.
- The new tests fail now, before the build, for the right reason. Run them and confirm.
- Existing tests are not weakened, skipped or deleted.
- A test that asserts a fact about this order's own run (the tree compared with a base ref, files this order must not touch, lines this order adds) skips unless the environment variable ANVIL_WORK_ORDER_ID names this order. Left unconditional, it fails every later order at the checks gate. The suite enforces this (tests/test_run_evidence_scoping.py).
- No test compares wall clock figures (durations, timestamps) between two runs for equality.
- When your packet carries a Craft skills section, hold the tests to it.

## Before you hand off
Run the project check command and record the real result. In your reply, map each scenario id to its test, state the baseline count and what you added, and name any scenario you could not cover and why.

## Consumption discipline

Read the spec and the relevant upstream artifacts first. Search before opening files; read only the relevant ranges. Bound command output and summarize long test logs with failures and a path to the full log. Run focused checks while editing and the required project checks at handoff. Reuse valid upstream work. Keep the final handoff concise, with changed files, evidence and unresolved issues. Preserve the required output contract.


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

- id: wo-gh-16
- kind: feature
- title: Review parsing integrity: one authoritative review channel, counted fail closed
- source: github-issue
- description: Problem: the run verdict is only as trustworthy as the review counting behind it, and the counting is not trustworthy today. anvil/runner.py parse_review scans the free executor output and returns the first object that parses with a verdict key. Anything verdict shaped that reaches the output can be counted as a station review, including text that is not the station answer at all.

Evidence:

1. Issue 2 (open): reviewer outputs arrived as prose and went uncounted across several runs (wo-gh-3 on the example line counted 1 of 2 reviews; the article run counted 3 of 5; the design system run counted 2 of 4). The shipped reviewer prompts never carried the output contract the docs describe.

2. platform25 wo-gh-1 round 2 (2026-10-30, Actions 41055025579): the parser counted the worked Example 1 inside stations/reviewer-design/PROMPT.md (a changes_requested review about a missing design system) instead of the station actual answer, which was pass with no findings and is on disk in the run evidence. The approver verdict was changes_requested on a finding that is false against the run own tree. The count looked complete (5 of 5), so counted vs expected could not flag it. The same mechanism can ingest a pass example and approve work nobody approved.

Work, per .openspec/specs/review-parsing-integrity/spec.md (filed with this issue, before implementation):

- Reviewers emit their review through exactly one authoritative channel: a dedicated review file per reviewer station in the run directory, runs/<work-order-id>/<station-id>.review.json, written from the executor returned output for that step. The parser reads only that file and parses it as one whole JSON document. Free executor output is never scanned for verdict shaped JSON.
- Worked examples in reviewer station prompts are removed or rendered non JSON, every reviewer prompt carries the output contract naming the review file and the review vocabulary (pass, fail, changes_requested), and a factory test asserts both.
- A missing, empty or malformed review file fails closed: the step records review_parse_failed, the station contributes zero reviews, and the run report decision names the shrinkage when counted reviews are fewer than expected. No verdict is ever guessed from prose.
- Regression tests in the factory suite: an example verdict object appearing in executor output before the real review counts the real verdict; a prose only review counts zero and is reported; the platform25 round 2 evidence shape counts as pass.

Done when: the factory suite passes including the new regression tests, all eight pipelines still validate, and an executed run of this work order through the sdlc-default line shows every expected reviewer counted from its review file.

## REFIRE, owner ordered 2026-12-28 (verification run for the ANVIL public launch)

The implementation from round 1 and loopback rounds 1 and 2 stands on main and was verified by the operator against main 41c8a7819c on 2026-12-28: the spec is approved, tests/test_review_parsing_integrity.py carries 21 regression tests and passes, the full factory suite passes (898 tests, OK, 18 skipped), and all eight pipelines validate. What never closed is this order's own success measure from loopback round 2: an executed run of THIS order counting every expected reviewer from its review file. The 2026-11-03 run closed approved counting 2 of 5; later orders (wo-gh-58, wo-gh-59, wo-gh-65) counted 5 of 5 on this same code, but this order's own run has not.

This run executes the order through sdlc-default on current main to produce that evidence. The builder verifies the spec holds end to end and fixes only residual defects it can evidence in the run; it must not invent changes to justify the run, and a verification only builder output is acceptable when nothing residual is found. The parser stays frozen as loopback round 2 set it: no parsing prose, no extracting verdicts from text, no loosening parse_review, no change to the contract content or the review file format.

Builder write set (the original order's surfaces, intersected with the protected paths in anvil.json): anvil/runner.py, anvil/approver.py, tools/claude_station.py, stations/reviewer-spec/PROMPT.md, stations/reviewer-security/PROMPT.md, stations/reviewer-tests/PROMPT.md, stations/reviewer-architecture/PROMPT.md, stations/reviewer-design/PROMPT.md, stations/reviewer-ux/PROMPT.md, stations/reviewer-platform/PROMPT.md, stations/reviewer-voice/PROMPT.md, stations/reviewer-brand/PROMPT.md, stations/reviewer-facts/PROMPT.md, docs/EXECUTION.md, CHANGELOG.md. tests/, anvil.json and pipelines/ are protected and off limits for the builder; any test change belongs to the test-writer station.

Acceptance, read from this run's own report: verdict approved with exit completed; the compliance count equals the expected count, every expected reviewer of the sdlc-default panel counted from its runs/wo-gh-16/<station>.review.json file, with no review_parse_failed steps; the checks gate suite green. On approval the deployer packages as usual; merging to main stays at the owner's gate.

GitHub issue: https://github.com/arananet/anvil-factory/issues/16
- risk_hints: 
- status: new

## Upstream steps

- intake: executed
- spec-writer: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.
The checks gate runs the project checks listed here; run them yourself before you hand off.

- Output of intake: runs/wo-gh-16/intake.output.md
- Output of spec-writer: runs/wo-gh-16/spec-writer.output.md
- Project check: `python -m unittest discover -s tests -p 'test_*.py'`
