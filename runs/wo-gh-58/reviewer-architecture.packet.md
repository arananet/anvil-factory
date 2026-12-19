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
- test-writer: executed
- builder: executed
- checks-gate: passed
- reviewer-spec: executed
- reviewer-security: executed
- reviewer-tests: executed
- reviewer-architecture: executed
- reviewer-design: executed
- reviewer-ux: routed_out
- approver: completed
- approver: loopback
- builder: executed
- checks-gate: passed
- reviewer-spec: carried
- reviewer-security: carried
- reviewer-tests: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.

- Output of intake: runs/wo-gh-58/intake.output.md
- Output of spec-writer: runs/wo-gh-58/spec-writer.output.md
- Output of test-writer: runs/wo-gh-58/test-writer.output.md
- Output of builder: runs/wo-gh-58/builder.output.md
- Output of reviewer-spec: runs/wo-gh-58/reviewer-spec.output.md
- Output of reviewer-security: runs/wo-gh-58/reviewer-security.output.md
- Output of reviewer-tests: runs/wo-gh-58/reviewer-tests.output.md
- Output of reviewer-architecture: runs/wo-gh-58/reviewer-architecture.output.md
- Output of reviewer-design: runs/wo-gh-58/reviewer-design.output.md
- Output of builder: runs/wo-gh-58/builder.output.md
- Output of reviewer-spec: runs/wo-gh-58/reviewer-spec.output.md
- Output of reviewer-security: runs/wo-gh-58/reviewer-security.output.md
- Output of reviewer-tests: runs/wo-gh-58/reviewer-tests.output.md

## Loopback feedback (attempt 2 of 3)

This is a re-review. The previous attempt was sent back by approver to builder. Judge the work as it is now, and check that each finding below is resolved; do not pass a finding that is still open.

Reason: INV-11 (owner ruling 2026-12-19): TRANSITIONS in anvil/line.py has no (deploy_failed, resume) entry, and load_resume refuses every deploy_failed run that has no binding approval. The only route is deploy_failed -> approve -> approved -> resume. This is confirmed by DeployFailedResumeTests (S15) and by the COUNTEREXAMPLES replay.; R1.3: the new message, exactly 'the run's deploy failed and no human approval is recorded for this run; run anvil approve first, or run the line again', goes only to the case base accepted (verdict approved, exit completed or absent, human_required false or absent). It is chosen by reusing the (finished, resume) guard, not a copied conditional. Every other deploy_failed refusal falls through to its base message. The builder's 36-case base comparison (4 changed, 32 identical) agrees with the spec's 'one exception'.; R1.5: phase_of applies its rules in the amended order: filed, intake_stopped, deployed, approved (binding, INV-4), deploy_failed, running, finished

- INV-11 (owner ruling 2026-12-19): TRANSITIONS in anvil/line.py has no (deploy_failed, resume) entry, and load_resume refuses every deploy_failed run that has no binding approval. The only route is deploy_failed -> approve -> approved -> resume. This is confirmed by DeployFailedResumeTests (S15) and by the COUNTEREXAMPLES replay.
- R1.3: the new message, exactly 'the run's deploy failed and no human approval is recorded for this run; run anvil approve first, or run the line again', goes only to the case base accepted (verdict approved, exit completed or absent, human_required false or absent). It is chosen by reusing the (finished, resume) guard, not a copied conditional. Every other deploy_failed refusal falls through to its base message. The builder's 36-case base comparison (4 changed, 32 identical) agrees with the spec's 'one exception'.
- R1.5: phase_of applies its rules in the amended order: filed, intake_stopped, deployed, approved (binding, INV-4), deploy_failed, running, finished. A binding approval outranks deploy_failed, and deployed outranks an approval (INV-7). S15's last clause is covered.
- R4.1 / S12: COUNTEREXAMPLES has one entry, labelled INV-11 (seed 11, length 7, minimal [start, deploy_fail, resume]). The relabel from R1.2 is done, and the S12 test now rejects non-catalog ids. The base-ref failing replay is on record in runs/wo-gh-58/evidence/counterexample-base-replay.txt (R4.2).
- R5.1 / S13: the catalog defines INV-1 to INV-11, the next free id is INV-12, and the line.py module comment cites INV-1 to INV-11.
- S14: git diff --name-only 13244db lists only write-set paths plus runs/ and status/, which the owner ruling now allows. pyproject.toml is unchanged. Focused run here: 'python -m unittest tests.test_state_invariants' gives 39 tests OK (1 skipped). With ANVIL_WORK_ORDER_ID=wo-gh-58 it gives 39 tests OK. The checks gate reports the full suite at 925 tests OK (17 skipped) on its runner, so R6.1 holds at the gate. The 7 failures in the builder's local run depend on the environment and also fail on base.
- Non-blocking, spec wording: S15 says an approval file for run r0 'gives the same refusal'. R1.3 and S4 keep the base message 'the recorded approval is for a different run of this work order' for a non-binding approval, and the code returns that message. The decision (ValueError, runs/wo-x/ untouched) is the same. I read 'same refusal' as the same decision, which is consistent with R1.3. The test accepts either message. If the owner meant the same message, S15 contradicts R1.3/S4, and the spec writer should tighten the S15 wording in a later order.
- Non-blocking, outside the spec's requirements: work_orders/wo-gh-58.json now has spec_path set to '' (HEAD 7924aed had '.openspec/specs/state-invariants/spec.md'). This looks like a side effect of the operator re-staging the order text with the owner ruling, not a station edit. No requirement of this spec pins spec_path, but a later run of this order will not get the spec injected through spec_path. The operator should restore it when merging.
- Approval and resume authorization (anvil/line.py load_resume): the binding check still requires the approval file to have schema anvil/approval@1, the same run_id and the same work_order_id. _approval_binds is called with the explicit work_order_id, so it does not fall back to the report's own field. A non-binding approval still raises before any phase decision, with the base message. No route was widened.
- INV-11 fails closed. TRANSITIONS has no (deploy_failed, resume) entry, so a deploy_failed run with no binding approval is always refused. The only route back is approve, which keeps check_approval_policy, the identity check and the override record, then resume. A phase with no resume entry (running) falls back to failing=['verdict'] and is refused, not accepted. The human_required guard (False, None) is stricter than the old truthiness test, which is a fail-closed tightening.
- record_approval: phase 'deployed' is refused as before. The approve and override decisions come from TRANSITIONS guards, and is_override is set only on the approve_override edge, which requires override is True and a verdict in APPROVABLE_WITH_OVERRIDE. The policy check still runs on every approval. Untrusted report fields (verdict, exit_status, human_required) are only compared against allow lists. exit_code checks isinstance(str) before using the verdict as a key, so a crafted report.json cannot pick an arbitrary table row.
- Attack surface: no new dependency (pyproject dependencies stay []), no new endpoint, no outbound call, no new file write in anvil/. The tests use tempfile directories and mock.patch.dict(os.environ). The only subprocess is an argument-list git diff with a 30 s timeout in the env-gated S14 test, with no shell and no untrusted input. A token-pattern scan of the diff, runs/wo-gh-58 and the test file found no secrets.
- Verified here: 'python -m unittest tests.test_state_invariants' gives 39 tests OK (1 skipped, the env-gated S14). The approval-gate suites 'env -u GITHUB_ACTIONS -u GITHUB_ACTOR python -m unittest tests.test_autonomous_line tests.test_governed_delivery' give OK. Their failures under the CI environment variables also happen on base and do not come from this change.
- Non-blocking: work_orders/wo-gh-58.json has spec_path set to ''. This is not a security issue, but the operator should restore it so later runs get the spec injected (also noted by reviewer-spec).
- Untested change (R1.3, S15, test-design rule 'a test is evidence only if it would fail when the behaviour is wrong'): this round's only code change is in anvil/line.py load_resume. It sends the INV-11 message only to the deploy_failed run that base would have accepted, and every other failed deploy keeps its base message. No test pins that routing. I put HEAD 7924aed's line.py (the previous round, which gave every deploy_failed run the INV-11 message) together with the current pipeline.py. tests.test_state_invariants still gave 'Ran 39 tests ... OK (skipped=1)'. A direct probe shows what changes. A deploy_failed report with verdict 'rejected' or 'changes_requested' gets the base message "the run's verdict is rejected and no human approval is recorded; nothing to resume" on the final tree, and the INV-11 message on HEAD. The suite misses this R1.3 regression. Fix: in DeployFailedResumeTests, add a test (or subTests) for deploy_failed with verdict rejected, deploy_failed with verdict changes_requested, and deploy_failed with exit_status not completed, with no approval on file. Each case must assert a ValueError, the exact base-ref message (not DEPLOY_FAILED_REFUSAL), and a byte-identical runs/wo-x/. Then confirm the new test fails with HEAD's line.py.
- Test accounting (P-13): test-writer.output.md gives the baseline (33), the additions (6: five S15 tests and test_s12_seed_11_deploy_failed_resume_carries_inv11) and the focused totals, but it does not justify the edits to existing tests one by one. (a) GateTests was split into a RunDirCase base class. This is a behaviour-neutral refactor and is acceptable, but it should be stated. (b) test_s12_counterexample_records_are_well_formed was tightened: the regex no longer accepts R1.x, and the id must be in the catalog. This follows from the owner ruling and is fine. (c) test_s13_every_catalog_invariant_is_named_by_a_test was loosened from an exact equality (INV-1..INV-10) to issubset(INV-1..INV-11). A catalog that gains stray ids, or an INV-12 nobody added on purpose, would now pass silently. Either restore exact equality with range(1, 12), or record why the loosening is needed. Add all three edits and their reasons to the test-writer accounting.
- Red check (TDD): the project checks passed before the builder ran because the R1 code landed in an earlier round. I reran the focused suite against base 13244db's anvil/line.py and anvil/pipeline.py: 'FAILED (errors=43, skipped=1)', which matches the test-writer's record. The S15 tests and the INV-11 counterexample replay do exercise the new behaviour against base. The gap is only the round-specific message routing described in the first finding.
- Real and mapped: the S15 tests call the real load_resume, record_approval, phase_of and next_phase on temp-dir run directories. They assert the exact INV-11 message and byte-identical run dirs (snapshot), and they check TRANSITIONS as data. Every scenario S1 to S15 maps to named tests in the module docstring, and S13 enforces that each catalog INV id is named by a test. The S15 r0-approval test accepts either message by regex. That matches the R1.3/S4 reading the spec reviewer accepted, so it is not blocking.
- Reproduced on the final tree (P-12): 'python -m unittest tests.test_state_invariants' gives 'Ran 39 tests ... OK (skipped=1)'. With ANVIL_WORK_ORDER_ID=wo-gh-58 it gives 'Ran 39 tests ... OK'. The full check 'python -m unittest discover -s tests -p test_*.py' gives 'Ran 925 tests ... FAILED (failures=6, errors=1, skipped=18)', which agrees with runs/wo-gh-58/evidence/full-suite-summary.txt. With GITHUB_ACTIONS and GITHUB_ACTOR unset it gives 'FAILED (failures=1, errors=1)'. Only test_token_efficiency.WrapperEvidenceTests (test_claude_correction_includes_both_attempts_s2, test_project_handoff_executes_in_target_tree_s2) remains, and in a detached 13244db worktree tests.test_token_efficiency gives the same 'FAILED (failures=1, errors=1)'. These failures exist on base, depend on the environment, and lie outside this order's write set.
- Fit with structure (unchanged from the previous round, re-checked): the lifecycle tables (PHASES, EVENTS, TRANSITIONS, EXIT_CODE_BY_STATE) sit in anvil/line.py next to record_approval, load_resume and exit_code, which use them. STEP_STATUSES and RAN_STATUSES sit in anvil/pipeline.py beside the Pipeline model. Imports still point one way: runner imports line, and neither line.py nor pipeline.py imports runner. There is no new module and no new dependency, and pyproject.toml dependencies stay [], as the owner amendment of 2026-12-17 requires. Outside runs/, the code diff against main touches only write-set paths (P-15): the spec, anvil/line.py, anvil/pipeline.py, tests/test_state_invariants.py and work_orders/wo-gh-58.json. It also touches status/, which the owner ruling of 2026-12-19 allows.

## Output contract

Your complete answer is exactly one review JSON object written to runs/wo-gh-58/reviewer-architecture.review.json. The free output transcript stays as provenance and is never parsed for a review.
