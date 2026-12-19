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

- id: wo-gh-58
- kind: feature
- title: State invariants: a named catalog and property tests for the run lifecycle
- source: github-issue
- description: Adopts point 6 of the Osmani review (owner's order, 2026-12-16): the run lifecycle is a state machine and the factory's worst failures were state and accounting failures (a run dead at its cap without a report, a filed order reclassified mid-run). This order writes the invariant catalog, declares the allowed transitions once as data, and proves the invariants with generated-sequence property tests (Hypothesis), counterexample recorded before any fix. Consumer specs that touch stateful behaviour must name their invariants. Spec first, on the run branch: .openspec/specs/state-invariants/spec.md. Staged by the operator; firing is the owner's word.

## Owner amendment, 2026-12-17 (answers the intake P-14 stop; owner decision)

The property tests do NOT use Hypothesis. The factory stays stdlib-only: `pyproject.toml` dependencies remain []. Spec R2 is amended accordingly: property tests generate transition sequences with a seeded standard-library generator (deterministic, the same seed discipline as the verification-surface spec), covering legal and illegal sequences, with the minimal failing sequence recorded before any fix, as the spec requires.

Write set for this order (P-15): `.openspec/specs/state-invariants/spec.md`, `anvil/pipeline.py` and `anvil/line.py` (transitions as data), `tests/test_state_invariants.py`, plus `work_orders/wo-gh-58.json`. No other protected paths.

## Owner ruling, 2026-12-19 (answers the approver's owner_ruling_needed)

Option 1. A run in `deploy_failed` may NOT resume without a recorded approval: the builder's refusal stands. Record the rule as INV-11 in the invariant catalog and relabel the COUNTEREXAMPLES entry accordingly, restoring S12's INV-only check. Amend R1.3 to note the refusal and its message change. Amend R1.5 so a binding approval outranks `deploy_failed` in the phase order. Confirmed: `status/` may join `runs/` in the S14 allow-list.

GitHub issue: https://github.com/arananet/anvil-factory/issues/58
- risk_hints: 
- status: new

## Upstream steps

- intake: executed
- spec-writer: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.
The checks gate runs the project checks listed here; run them yourself before you hand off.

- Output of intake: runs/wo-gh-58/intake.output.md
- Output of spec-writer: runs/wo-gh-58/spec-writer.output.md
- Project check: `python -m unittest discover -s tests -p 'test_*.py'`
