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
- spec-writer: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.
The checks gate runs the project checks listed here; run them yourself before you hand off.

- Output of intake: runs/wo-gh-65/intake.output.md
- Output of spec-writer: runs/wo-gh-65/spec-writer.output.md
- Project check: `python -m unittest discover -s tests -p 'test_*.py'`
