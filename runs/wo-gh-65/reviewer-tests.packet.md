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
- test-writer: executed
- builder: executed
- checks-gate: failed
- loopback: loopback
- builder: executed
- checks-gate: passed
- reviewer-spec: executed
- reviewer-security: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.
The checks gate runs the project checks listed here; run them yourself before you hand off.

- Output of intake: runs/wo-gh-65/intake.output.md
- Output of spec-writer: runs/wo-gh-65/spec-writer.output.md
- Output of test-writer: runs/wo-gh-65/test-writer.output.md
- Output of builder: runs/wo-gh-65/builder.output.md
- Output of builder: runs/wo-gh-65/builder.output.md
- Output of reviewer-spec: runs/wo-gh-65/reviewer-spec.output.md
- Output of reviewer-security: runs/wo-gh-65/reviewer-security.output.md
- Project check: `python -m unittest discover -s tests -p 'test_*.py'`

## TDD red check

The project checks passed before the builder ran: the new tests did not fail first. Verify that the tests exercise the new behavior and would fail without the change.

## Loopback feedback (attempt 2 of 3)

This is a re-review. The previous attempt was sent back by checks-gate to builder. Judge the work as it is now, and check that each finding below is resolved; do not pass a finding that is still open.

Reason: Gate failure: Protected path violation: tests/test_station_artifact_contract.py (base ref file modified/deleted, matches tests/); Protected path violation: tests/test_station_budgets_completeness.py (base ref file modified/deleted, matches tests/); completeness: run delta file list for attempt 1 is empty: the builder changed no file; checks gate verdict for attempt 1 is fail, not pass

- completeness gap: run delta file list for attempt 1 is empty: the builder changed no file
- completeness gap: checks gate verdict for attempt 1 is fail, not pass
- # Checks Gate: pre-review
  Basis: builder_delta
  Attempt: 1
  
  # Protected Path Violations
  Protected path violation: tests/test_station_artifact_contract.py (base ref file modified/deleted, matches tests/)
  Protected path violation: tests/test_station_budgets_completeness.py (base ref file modified/deleted, matches tests/)
  
  # Check Commands
  ## Command 1: python -m unittest discover -s tests -p 'test_*.py'
  Exit code: 0
  Output:
  ```
  ge to "main" in Git 3.0. To configure the initial branch name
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
  .................................................s.................................................................................................../opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/unittest/case.py:589: ResourceWarning: unclosed <socket.socket fd=3, family=2, type=1, proto=0, laddr=('127.0.0.1', 39269)>
    if method() is not None:
  ResourceWarning: Enable tracemalloc to get the object allocation traceback
  .../opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/unittest/case.py:589: ResourceWarning: unclosed <socket

## Output contract

Your complete answer is exactly one review JSON object written to runs/wo-gh-65/reviewer-tests.review.json. The free output transcript stays as provenance and is never parsed for a review.
