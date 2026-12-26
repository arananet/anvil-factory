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

- id: wo-gh-65
- kind: feature
- title: [Harness] Literal gate validates artifacts, not the builder report
- source: github-issue
- description: ## ANVIL work order (filed, not fired)

Pipeline: sdlc-default. Kind: feature. Surfaces: api. Mode: execute.
Owner order, 2026-12-25: fix the harness. This issue is the fix for
the builder report literal gate, filed from the evidence of two
experiments the owner ran this week. Firing waits on the owner's
word, as always.

## Owner amendment, 2026-12-25 (refire; supersedes the write set below)

Run 1 (anvil-line 51759584019) ended gate_failed / no_progress.
The implementation the builder produced was correct: artifact
validation passed on the new builder_delta basis in attempts 1
and 2, and the builder's own manual exercise of the new scan
returned the spec's expected found_in map and findings. The run
died on this filing's write set, in two steps:

- The builder modified tests/test_station_budgets_completeness.py,
  which this order had wrongly listed in its write set. tests/ is
  a protected path (runner default), so the pre-review gate failed
  the attempt on a protected path violation.
- The builder delta is computed from file mtimes
  (_snapshot_working_tree in anvil/runner.py). In attempt 2 the
  builder restored that test file with git checkout; the restore
  bumped its mtime, so the revert itself entered the delta as a
  modification and failed the gate again. In attempt 3 the builder
  touched nothing, the attempt delta was empty, and the loopback
  was recorded as unanswered.

Corrected surfaces for this refire:

- Builder write set: anvil/gates.py and anvil/runner.py ONLY.
- The two test files move to the test-writer station, whose own
  delta the gate tracks separately: tests/test_station_artifact_contract.py
  and tests/test_station_budgets_completeness.py. The test-writer
  updates them where they spy on the old validation call, per
  spec R8.
- The builder must not create, modify, restore or revert any
  file under tests/, not even to undo a change: any touch enters
  its mtime based delta and trips the protected path gate.
- Known base failures, recorded so the panel does not trip on
  them: at base 3acc15f the full suite shows the same 7
  environment-dependent failures the builder reproduced on a
  clean checkout (test_autonomous_line TestHumanGate x3,
  test_governed_delivery TestApprovalPolicy x2,
  test_token_efficiency WrapperEvidenceTests x2). They are owned
  by issue #63, are outside this order, and the gate's own clean
  run of the suite exits 0. Judge this order's checks against
  that base.

## Canonical spec

.openspec/specs/literal-gate-artifacts/spec.md on the run branch
anvil/run-literal-gate-artifacts, filed with this order. The spec
is frozen. If any part of it seems wrong, stop and record the
objection in the run report; do not edit the spec.

## The defect, with evidence

validate_builder_report in anvil/gates.py, called from the
pre-review checks gate in anvil/runner.py, requires every literal
declared in a work order's required_literals to appear verbatim in
the builder's prose report (builder.output.md). Two measured
consequences:

- Arena experiment, 2026-12-23 (arananet/anvil-arena-test): four
  of six arms built pages passing every product check and failed
  the gate solely on a missing report literal (the spec SHA-256).
  No review panel ever convened in any arm.
- Umbral comparison, 2026-12-25 (arananet/umbral-anvil-test
  wo-gh-1, run 51729961981): one single earnable literal,
  window.__umbral, filed deliberately to isolate this mechanism.
  Attempt 2: report carried it, product failed. Attempt 3: product
  passed all six checks, report lacked it, run gate_failed, zero
  reviewers. Literal compliance in the report is a coin flip per
  attempt, independent of the product.

Deterministic code must verify artifacts and exit codes, never
model prose. The literal gate is the one place in the line still
judging a narrative.

## The fix (spec R1 to R8)

- Literals validate against the current attempt's builder delta,
  the same gate_changed_files list on the builder_delta basis that
  the pre-review checks gate already computes. The runner passes
  that list into the validation; no second delta is computed.
- The builder report keeps existence, non-emptiness and
  station-source checks. Literals no longer read the report.
- The validation records found_in per literal (repo relative paths
  in the delta) in the log and the run envelope; existing envelope
  fields stay. A literal found nowhere in the delta still fails
  the gate, with a finding naming the literal and the number of
  delta files searched.
- Reading bounds: delta files over 2 MB, non UTF-8 files and
  paths missing on disk are skipped and counted, never raise.
- No literals declared: behaviour exactly as before.
- anvil/model.py, station prompts, the checks gate's own verdicts
  and protected paths are out of scope and unchanged.

## Write set (traced from the code on main 3acc15f, not guessed; corrected by the owner amendment above)

- Builder: anvil/gates.py (validate_builder_report and its
  helpers), anvil/runner.py (the pre-review validation call
  site, line 2548 at filing time). Nothing under tests/.
- Test-writer: tests/test_station_artifact_contract.py,
  tests/test_station_budgets_completeness.py.

Everything else is off limits for this order, the spec included.

## Deliberate filing choices

- This order declares NO required_literals of its own: the
  mechanism under repair does not gate its own fix.
- No manual rescue. A failed gate or panel is recorded as failed,
  with loopbacks and cost.
- The run stops at the human gate on its branch. Nothing merges
  to main without the owner's word.


GitHub issue: https://github.com/arananet/anvil-factory/issues/65
- risk_hints: 
- status: new

## Upstream steps

- intake: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.

- Output of intake: runs/wo-gh-65/intake.output.md
