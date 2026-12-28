# Task packet: spec-writer

## Station prompt

# Spec Writer

## Role
Write or revise an OpenSpec spec from a work order.

## Inputs
- work order
- brain

## Outputs
- spec

## Rules
- Work only from the inputs listed above and the work order in the packet.
- Produce the output as a file in the repo, not as chat text.
- If the inputs are not enough, say what is missing instead of guessing.
- Never approve your own work. Approval belongs to a different station.
- Keep the spec scoped to the work order. Do not add requirements the order did not ask for.

## Definition of done
- The spec is written to the spec file for this order (the path the work order or the run context names, otherwise under .openspec/specs/). A spec described only in your reply does not exist.
- Every requirement has an id and at least one scenario that names it. Every scenario is a concrete example a test or named evidence can check.
- No soft words stand in for a bar. Anything a person will see or use carries its acceptance criteria: the reference or direction, the sizes, the states, the floor.
- Out of scope and the allowed write set are stated.
- When your packet carries a Craft skills section, hold the spec to it.

## Before you hand off
Re-read the work order line by line against the spec and confirm nothing in the order is missing from it. In your reply, list the requirement and scenario ids you wrote or changed, and anything the order left open that the owner must decide.

## Consumption discipline

Read the spec and the relevant upstream artifacts first. Search before opening files; read only the relevant ranges. Bound command output and summarize long test logs with failures and a path to the full log. Run focused checks while editing and the required project checks at handoff. Reuse valid upstream work. Keep the final handoff concise, with changed files, evidence and unresolved issues. Preserve the required output contract.


## Practices

Promoted practices that resolved for this station. Follow each rule.

- P-15 (Filing completeness for protected surfaces): When an order's substance touches protected paths, packet contents or existing tests, the filing must enumerate the complete authorized write set up front: protected_paths changes, named test adaptations and packet inclusions; an under-authorized filing is returned before the run fires.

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

### Skill: spec-writing

The spec is the contract the whole line works from. A vague spec produces a vague build that still passes review, because reviewers judge against the spec. Every quality problem you leave open here is paid for downstream.

**Before writing**
- Read the existing specs and the project brain. Reuse the project's terms; do not invent a second name for a thing that already has one.
- Look for conflicts with specs that are already accepted. If this order contradicts one, name both clauses and resolve it in the spec instead of leaving it for the builder to discover.
- If the work order is missing something you need to state a requirement, say exactly what is missing. Do not fill the gap with a guess dressed as a requirement.

**Requirements**
- One requirement states one obligation. Give each a stable id (R1, R2) so tests and reviews can cite it.
- Write observable behaviour, not implementation: what the system does for which input, not which class does it. Constrain the implementation only where the order requires it.
- Replace every soft word with a number or a named condition. "Fast", "good looking", "robust", "user friendly", "responsive" are not requirements until they say what is measured: "renders with no horizontal scroll at 360 px", "p95 under 200 ms", "body text contrast at least 4.5:1".
- Use a plain trigger form where it helps: "When <trigger>, the system shall <response>." "While <state>, ...". "If <unwanted condition>, then ...".

**Scenarios**
- Every requirement has at least one scenario, and every scenario names the requirement it proves. A requirement with no scenario will not be tested.
- Write each scenario as a concrete example: given this state, when this happens, then this observable result. Use real values, not placeholders.
- Cover the unhappy paths on purpose: empty input, the boundary value, the malformed record, the missing dependency, the second call. Most defects live there.
- A scenario must be checkable by a test or by named evidence. If you cannot say how it would be checked, rewrite it.

**Quality bars belong in the spec**
- For anything a person will see or use, state the quality bar as acceptance criteria: the reference to match, the viewport range, the states that must exist, the performance or accessibility floor. If it is not written here, no reviewer can hold the build to it.
- Name the evidence the run must produce (captures, measurements, a traversal proof) so the builder knows to produce it.

**Scope**
- State what is out of scope and which files or surfaces must not change. Enumerate the full write set when protected paths are involved, including test adaptations.
- Keep the spec as short as the contract allows. Rationale goes in one Purpose paragraph, not in every requirement.

**Before you hand off, check**
- Could two builders read this and ship materially different things? Then it is not specific enough.
- Does every R have an S, and every S a named R?
- Is every number in the spec one you verified or one the owner stated?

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

## Run context

Read the upstream work before you start; it is the input your station builds on.

- Output of intake: runs/wo-gh-16/intake.output.md
