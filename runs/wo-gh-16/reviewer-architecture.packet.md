# Task packet: reviewer-architecture

## Station prompt

# Reviewer Architecture

## Role
Check fit with the project structure and decisions.

## Inputs
- code change
- brain/decisions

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
  "station": "reviewer-architecture",
  "verdict": "pass | fail | changes_requested",
  "findings": [
    "Specific finding with reference to design system rule or quality bar",
    "Another finding if applicable"
  ]
}

The station field must equal "reviewer-architecture", the verdict must be one of pass, fail, or changes_requested, and findings must be a list of strings.

Fill the optional field owner_ruling, a string with the question and the options you see, only when a finding cannot be resolved by the builder inside the order's guardrails (a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give); a finding the builder can fix is never an owner ruling, and the verdict stays pass, fail or changes_requested.

## Consumption discipline

Read the spec and the relevant upstream artifacts first. Search before opening files; read only the relevant ranges. Bound command output and summarize long test logs with failures and a path to the full log. Run focused checks while editing and the required project checks at handoff. Reuse valid upstream work. Keep the final handoff concise, with changed files, evidence and unresolved issues. Preserve the required output contract.


## Owner ruling

Fill the optional review field owner_ruling (a string with the question and the options you see) only when a finding cannot be resolved by the builder inside this order's guardrails: a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give. A finding the builder can fix is never an owner ruling. Your verdict stays pass, fail or changes_requested.


## Craft skills

Curated craft guidance resolved for this station and this work order. Order of authority: the work order and its spec, then the project design system and decisions, then promoted practices, then these skills. Where a skill conflicts with any of those, the skill yields. Apply what fits the work in front of you; a skill is a bar to meet, not a checklist to recite.

### Skill: architecture-fundamentals

Good architecture is the cheapest structure that makes the next change easy. Judge every structural choice by what it costs the next person who has to read or change it.

**Start from what exists**
- Read the project brain (brain/project.md, brain/decisions/) and the neighbouring code before you propose anything. Follow the existing structure and naming unless you can name the concrete problem that breaking it solves.
- A decision record that is already accepted is a constraint. If the work needs to break one, say so and record a new decision; do not quietly work around it.

**Boundaries**
- Give each module one reason to exist and a small interface that hides how it works. A module is deep when a lot of behaviour sits behind few entry points.
- Dependencies point one way: domain logic knows nothing about delivery (HTTP, CLI, UI) or storage; the edges depend on the core, never the reverse.
- Keep input and output at the edges. Parse and validate once at the boundary, then pass typed, trusted data inward. Pure functions in the middle are the ones you can test without a harness.
- One source of truth for every fact: a constant, a schema, a config value. A second copy is a future bug.

**Size the design to the problem**
- Choose the smallest stack and the fewest moving parts that ship the stated scope. Name what version one deliberately leaves out.
- Do not build for a requirement nobody has stated. No plugin system for one plugin, no abstraction with one implementation, no config flag for a value that never changes.
- Prefer boring, well documented technology already used in the project over a new dependency. Every new dependency needs a reason that a standard library or existing module cannot meet.

**State, failure and operation**
- Say where every piece of state lives, who owns it and how long it lives. Shared mutable state is the first place to look for a defect.
- Fail closed and loudly: an unknown input, a missing file or a malformed record is an error with a named reason, never a silent default.
- Make behaviour deterministic where it can be. Anything that can be decided by plain code should not be left to a model or to timing.
- Configuration comes from the environment or a config file, secrets never from the tree.

**Record the decision**
- When you make a choice that a reasonable engineer could have made differently, write down the context, the decision and the consequence in a few lines, where the project keeps decisions.
- State the trade off honestly: what this choice makes harder.

**Before you hand off, check**
- Can you describe each new module in one sentence without the word "and"?
- Does any new code reach across a boundary it should not?
- Is there a simpler structure that satisfies the same spec scenarios? If yes, use it.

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
- test-writer: executed
- builder: executed
- checks-gate: passed
- loopback: loopback
- builder: executed
- checks-gate: passed
- reviewer-spec: executed
- reviewer-security: executed
- reviewer-tests: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.

- Output of intake: runs/wo-gh-16/intake.output.md
- Output of spec-writer: runs/wo-gh-16/spec-writer.output.md
- Output of test-writer: runs/wo-gh-16/test-writer.output.md
- Output of builder: runs/wo-gh-16/builder.output.md
- Output of builder: runs/wo-gh-16/builder.output.md
- Output of reviewer-spec: runs/wo-gh-16/reviewer-spec.output.md
- Output of reviewer-security: runs/wo-gh-16/reviewer-security.output.md
- Output of reviewer-tests: runs/wo-gh-16/reviewer-tests.output.md

## Loopback feedback (attempt 2 of 3)

This is a re-review. The previous attempt was sent back by checks-gate to builder. Judge the work as it is now, and check that each finding below is resolved; do not pass a finding that is still open.

Reason: Completeness precondition failed: run delta file list for attempt 1 is empty: the builder changed no file

- completeness gap: run delta file list for attempt 1 is empty: the builder changed no file
- # Checks Gate: pre-review
  Basis: builder_delta
  Attempt: 1
  
  # Protected Path Additions (Observed, Not Violations)
  Protected path addition (observed): tests/test_review_parsing_integrity_refire.py (matches tests/)
  
  # Check Commands
  ## Command 1: python -m unittest discover -s tests -p 'test_*.py'
  Exit code: 0
  Output:
  ```
  n" in Git 3.0. To configure the initial branch name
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
  .................................................s.................................................................................................../opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/unittest/case.py:589: ResourceWarning: unclosed <socket.socket fd=3, family=2, type=1, proto=0, laddr=('127.0.0.1', 32917)>
    if method() is not None:
  ResourceWarning: Enable tracemalloc to get the object allocation traceback
  .../opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/unittest/case.py:589: ResourceWarning: unclosed <socket.socket fd=3, family=2, type=1, proto=0, laddr=('127.0.0.1', 45689)>
    if method() is not None:
  ResourceWarning: Enabl

## Output contract

Your complete answer is exactly one review JSON object written to runs/wo-gh-16/reviewer-architecture.review.json. The free output transcript stays as provenance and is never parsed for a review.
