# Task packet: reviewer-design

## Station prompt

# Reviewer Design

## Role
Judge interface output against the project's own design system: its design tokens, component and layout rules, motion rules, and quality bars.

## Inputs
- design system (tokens, rules, quality bars from design/DESIGN.md and design/tokens.json)
- interface output (HTML, React components, CSS, user-facing pages, or other interface artifacts)

## Outputs
- review (JSON format with verdict and findings)

## Rules
- Work only from the inputs listed above and the work order in the packet.
- If the project has no design system (no design/DESIGN.md), your verdict MUST be `changes_requested` with a finding stating that no design system exists for the project.
- If the project has a design system, review the interface output against:
  - Design tokens: Are the correct colors, typography, spacing values being used?
  - Component and layout rules: Do components follow the documented patterns?
  - Motion rules: Does any animation or transition follow the motion guidelines?
  - Quality bars: Does the interface meet the stated quality bars for visual hierarchy, scale contrast, spacing rhythm, and responsive behavior?
- **Authority**: The project's own design system (design/DESIGN.md, design/tokens.json) is the authority for this project. The Design knowledge section in your packet (when present) is reference material that the design system may draw from. On any conflict between the project's design system and the knowledge base, the project's design system wins. A deviation from the knowledge base alone is never a finding; a deviation from the project's design system is.
- Focus on the design system the project has defined. Do not impose external design opinions or preferences that are not documented in the project's design system.
- A design token marked as "TODO" or placeholder means the project hasn't defined that value yet. Flag missing values as findings only if the interface output actually uses undefined tokens.
- Findings should be specific and actionable: cite which quality bar was violated, which token was used incorrectly, or which rule was not followed. When referencing the Design knowledge base in a finding or suggestion, name the specific knowledge entry (e.g., "metrics-blue palette", "data-dense style", "accessibility guideline for contrast").
- Your verdict must be one of: `pass`, `fail`, or `changes_requested`.
- Produce the output as a JSON object, not as chat text.

## Output Format

For visual runs (when Quality Charter is present in your packet), return a JSON object with dual-section structure:

{
  "station": "reviewer-design",
  "verdict": "pass | fail | changes_requested",
  "compliance": {
    "verdict": "pass | fail | changes_requested",
    "findings": [
      "Design system compliance findings (tokens, rules, component patterns)"
    ]
  },
  "quality": {
    "verdict": "pass | fail | changes_requested",
    "findings": [
      "Quality findings comparing output against reference anchors and charter criteria"
    ],
    "anchor": "path/to/anchor/file or 'charter floor only' when no anchors"
  }
}

For non-visual runs (no Quality Charter in packet), return the simple structure:

{
  "station": "reviewer-design",
  "verdict": "pass | fail | changes_requested",
  "findings": [
    "Specific finding with reference to design system rule or quality bar"
  ]
}

### Dual-Section Review (Visual Runs)

For visual runs:

1. **Compliance section**: Judge design system adherence - tokens, component patterns, layout rules, motion guidelines.

2. **Quality section**: Judge visual quality by comparing the output against reference anchors and charter criteria. This is a separate judgment from compliance.
   - When reference anchors are present: Compare the output against the anchors. Name gap categories from the charter criteria (materials, light, scale, contact for physical products; stated criteria for games/illustrations).
   - When no anchors: Judge against charter floor alone.
   - Cite the anchor used in comparison or state "charter floor only" when no anchors available.

The overall verdict is the stricter of the two section verdicts. An output can pass compliance but fail quality, and such a case must be reported as changes_requested or fail at the overall level.

**Same-Subject Identity Consistency (S7)**: When the work order declares an `identity_reference` for runs producing multiple related visual outputs, the quality section may extend beyond individual anchor evaluation to include same-subject identity consistency verification across deliverable outputs. Your packet will specify this requirement when applicable. You must verify that all outputs maintain identical subject identity traits enumerated in the work order (examples for physical products: finish, detail colors, mounting or attachment, proportions and markings; stated equivalents apply for other product types). Divergence in these traits constitutes a quality failure even when each output individually meets anchor criteria. Such failures must name the specific output and trait in your findings, with ruling and evidence recorded in the quality section. This verification is part of quality section judgment, not a separate verdict.

### Quality Criteria by Product Type

When judging quality section findings, name specific criteria gaps:

**Physical products**: materials, light, contact, scale
**Games/Illustrations**: Apply the project's stated standard from the design system

The station field must equal "reviewer-design", and both the overall verdict and section verdicts must be one of pass, fail, or changes_requested.

Fill the optional field owner_ruling, a string with the question and the options you see, only when a finding cannot be resolved by the builder inside the order's guardrails (a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give); a finding the builder can fix is never an owner ruling, and the verdict stays pass, fail or changes_requested.

## Examples

Example 1: No design system exists
- verdict: changes_requested
- finding: "No design system exists for this project. The project must define design/DESIGN.md and design/tokens.json before interface output can be reviewed against design standards."

Example 2: Interface violates quality bar
- verdict: changes_requested
- findings:
  * "Quality bar violation: Scale Contrast - The button text has only 2.8:1 contrast ratio against its background, failing the minimum 4.5:1 requirement stated in the quality bars."
  * "Token usage: The page uses hardcoded color '#FF5733' instead of the defined primary color token."

Example 3: Interface meets design system
- verdict: pass
- findings: (empty list)


<!-- source: design/DESIGN.md -->
## Project design

### Design tokens

```json
{
  "colors": {
    "primary": "TODO",
    "secondary": "TODO",
    "accent": "TODO",
    "background": "TODO",
    "surface": "TODO",
    "text": "TODO",
    "text-secondary": "TODO",
    "error": "TODO",
    "warning": "TODO",
    "success": "TODO",
    "info": "TODO"
  },
  "typography": {
    "font-family-base": "TODO",
    "font-family-heading": "TODO",
    "font-family-mono": "TODO",
    "font-size-base": "TODO",
    "font-size-scale": "TODO",
    "line-height-base": "TODO",
    "line-height-heading": "TODO"
  },
  "spacing": {
    "unit": "TODO",
    "scale": [
      "TODO"
    ]
  },
  "layout": {
    "max-width": "TODO",
    "breakpoint-mobile": "TODO",
    "breakpoint-tablet": "TODO",
    "breakpoint-desktop": "TODO"
  },
  "motion": {
    "duration-fast": "TODO",
    "duration-base": "TODO",
    "duration-slow": "TODO",
    "easing-standard": "TODO",
    "easing-enter": "TODO",
    "easing-exit": "TODO"
  }
}
```

### Quality bars

for Product Pages

These bars apply to every product page or interface this project ships.

### Visual Hierarchy
- [ ] Clear content hierarchy with size, weight, and spacing
- [ ] Important actions are visually prominent
- [ ] Related elements are grouped

### Scale Contrast
- [ ] Minimum 4.5:1 contrast ratio for normal text
- [ ] Minimum 3:1 contrast ratio for large text (18pt+)
- [ ] Interactive elements have sufficient contrast

### Spacing Rhythm
- [ ] Consistent spacing scale used throughout
- [ ] Whitespace creates clear content boundaries
- [ ] Spacing adapts appropriately to different screen sizes

### Responsive Behavior
- [ ] Layout works on mobile, tablet, and desktop
- [ ] Touch targets are at least 44x44px on mobile
- [ ] Text is readable without zooming on any device
- [ ] No horizontal scrolling on standard viewports


## Spec



## Diff summary

- .openspec/specs/state-invariants/spec.md: +13, -10
- anvil/line.py: +15, -8
- runs/wo-gh-58/builder.output.md: +28, -41
- runs/wo-gh-58/builder.output.md.usage.json: +13, -13
- runs/wo-gh-58/builder.packet.md: +47, -0
- runs/wo-gh-58/builder.transcript.md: +19, -18
- runs/wo-gh-58/checks-gate.pre-review.output.md: +7, -7
- runs/wo-gh-58/envelopes/approver.envelope.json: +1, -1
- runs/wo-gh-58/envelopes/builder.envelope.json: +11, -11
- runs/wo-gh-58/envelopes/checks-gate.envelope.json: +4, -4
- runs/wo-gh-58/envelopes/intake.envelope.json: +1, -1
- runs/wo-gh-58/envelopes/reviewer-architecture.envelope.json: +4, -41
- runs/wo-gh-58/envelopes/reviewer-design.envelope.json: +11, -11
- runs/wo-gh-58/envelopes/reviewer-security.envelope.json: +4, -40
- runs/wo-gh-58/envelopes/reviewer-spec.envelope.json: +4, -43
- runs/wo-gh-58/envelopes/reviewer-tests.envelope.json: +18, -22
- runs/wo-gh-58/envelopes/reviewer-ux.envelope.json: +1, -1
- runs/wo-gh-58/envelopes/spec-writer.envelope.json: +11, -11
- runs/wo-gh-58/envelopes/test-writer.envelope.json: +11, -11
- runs/wo-gh-58/events.jsonl: +20, -0
- runs/wo-gh-58/evidence/full-suite-summary.txt: +2, -2
- runs/wo-gh-58/evidence/screenshot-1440x900.png: +0, -0
- runs/wo-gh-58/evidence/screenshot-390x844.png: +0, -0
- runs/wo-gh-58/evidence/state-invariants-focused.log: +15, -3
- runs/wo-gh-58/intake.output.md: +1, -14
- runs/wo-gh-58/intake.output.md.usage.json: +12, -12
- runs/wo-gh-58/intake.packet.md: +4, -0
- runs/wo-gh-58/report.json: +519, -343
- runs/wo-gh-58/reviewer-architecture.output.md: +17, -15
- runs/wo-gh-58/reviewer-architecture.output.md.usage.json: +13, -13
- runs/wo-gh-58/reviewer-architecture.packet.md: +47, -0
- runs/wo-gh-58/reviewer-architecture.review.json: +10, -9
- runs/wo-gh-58/reviewer-design.output.md: +8, -5
- runs/wo-gh-58/reviewer-design.output.md.usage.json: +13, -13
- runs/wo-gh-58/reviewer-design.packet.md: +94, -10
- runs/wo-gh-58/reviewer-design.review.json: +4, -5
- runs/wo-gh-58/reviewer-security.output.md: +9, -12
- runs/wo-gh-58/reviewer-security.output.md.usage.json: +12, -12
- runs/wo-gh-58/reviewer-security.packet.md: +47, -0
- runs/wo-gh-58/reviewer-security.review.json: +6, -7
- runs/wo-gh-58/reviewer-spec.output.md: +9, -18
- runs/wo-gh-58/reviewer-spec.output.md.usage.json: +13, -13
- runs/wo-gh-58/reviewer-spec.packet.md: +47, -0
- runs/wo-gh-58/reviewer-spec.review.json: +10, -12
- runs/wo-gh-58/reviewer-tests.output.md: +9, -21
- runs/wo-gh-58/reviewer-tests.output.md.usage.json: +13, -13
- runs/wo-gh-58/reviewer-tests.packet.md: +51, -0
- runs/wo-gh-58/reviewer-tests.review.json: +7, -11
- runs/wo-gh-58/reviewer-ux.packet.md: +4, -0
- runs/wo-gh-58/routing.json: +3, -3
- runs/wo-gh-58/spec-writer.output.md: +15, -19
- runs/wo-gh-58/spec-writer.output.md.usage.json: +13, -13
- runs/wo-gh-58/spec-writer.packet.md: +4, -0
- runs/wo-gh-58/state.json: +53, -30
- runs/wo-gh-58/test-writer.output.md: +45, -31
- runs/wo-gh-58/test-writer.output.md.usage.json: +13, -13
- runs/wo-gh-58/test-writer.packet.md: +4, -0
- tests/test_state_invariants.py: +142, -14
- work_orders/wo-gh-58.json: +2, -2

## File access allowlist

This packet may only embed content from:
- design/DESIGN.md
- design/tokens.json
- .openspec/specs/state-invariants/spec.md
- anvil/line.py
- runs/wo-gh-58/builder.output.md
- runs/wo-gh-58/builder.output.md.usage.json
- runs/wo-gh-58/builder.packet.md
- runs/wo-gh-58/builder.transcript.md
- runs/wo-gh-58/checks-gate.pre-review.output.md
- runs/wo-gh-58/envelopes/approver.envelope.json
- runs/wo-gh-58/envelopes/builder.envelope.json
- runs/wo-gh-58/envelopes/checks-gate.envelope.json
- runs/wo-gh-58/envelopes/intake.envelope.json
- runs/wo-gh-58/envelopes/reviewer-architecture.envelope.json
- runs/wo-gh-58/envelopes/reviewer-design.envelope.json
- runs/wo-gh-58/envelopes/reviewer-security.envelope.json
- runs/wo-gh-58/envelopes/reviewer-spec.envelope.json
- runs/wo-gh-58/envelopes/reviewer-tests.envelope.json
- runs/wo-gh-58/envelopes/reviewer-ux.envelope.json
- runs/wo-gh-58/envelopes/spec-writer.envelope.json
- runs/wo-gh-58/envelopes/test-writer.envelope.json
- runs/wo-gh-58/events.jsonl
- runs/wo-gh-58/evidence/full-suite-summary.txt
- runs/wo-gh-58/evidence/screenshot-1440x900.png
- runs/wo-gh-58/evidence/screenshot-390x844.png
- runs/wo-gh-58/evidence/state-invariants-focused.log
- runs/wo-gh-58/intake.output.md
- runs/wo-gh-58/intake.output.md.usage.json
- runs/wo-gh-58/intake.packet.md
- runs/wo-gh-58/report.json
- runs/wo-gh-58/reviewer-architecture.output.md
- runs/wo-gh-58/reviewer-architecture.output.md.usage.json
- runs/wo-gh-58/reviewer-architecture.packet.md
- runs/wo-gh-58/reviewer-architecture.review.json
- runs/wo-gh-58/reviewer-design.output.md
- runs/wo-gh-58/reviewer-design.output.md.usage.json
- runs/wo-gh-58/reviewer-design.packet.md
- runs/wo-gh-58/reviewer-design.review.json
- runs/wo-gh-58/reviewer-security.output.md
- runs/wo-gh-58/reviewer-security.output.md.usage.json
- runs/wo-gh-58/reviewer-security.packet.md
- runs/wo-gh-58/reviewer-security.review.json
- runs/wo-gh-58/reviewer-spec.output.md
- runs/wo-gh-58/reviewer-spec.output.md.usage.json
- runs/wo-gh-58/reviewer-spec.packet.md
- runs/wo-gh-58/reviewer-spec.review.json
- runs/wo-gh-58/reviewer-tests.output.md
- runs/wo-gh-58/reviewer-tests.output.md.usage.json
- runs/wo-gh-58/reviewer-tests.packet.md
- runs/wo-gh-58/reviewer-tests.review.json
- runs/wo-gh-58/reviewer-ux.packet.md
- runs/wo-gh-58/routing.json
- runs/wo-gh-58/spec-writer.output.md
- runs/wo-gh-58/spec-writer.output.md.usage.json
- runs/wo-gh-58/spec-writer.packet.md
- runs/wo-gh-58/state.json
- runs/wo-gh-58/test-writer.output.md
- runs/wo-gh-58/test-writer.output.md.usage.json
- runs/wo-gh-58/test-writer.packet.md
- tests/test_state_invariants.py
- work_orders/wo-gh-58.json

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

## Owner ruling

Fill the optional review field owner_ruling (a string with the question and the options you see) only when a finding cannot be resolved by the builder inside this order's guardrails: a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give. A finding the builder can fix is never an owner ruling. Your verdict stays pass, fail or changes_requested.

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

## Practices

Promoted practices that resolved for this station. Follow each rule.

- P-4 (Fidelity to anchors and the committed asset pack): Judge rendered captures against both the project anchors and the committed asset pack; if the rendered game does not visibly use the pack art, fidelity fails.
- P-5 (Parallax depth must be demonstrated between layers): Parallax depth must be demonstrated between layers in captures, by measured displacement or visible relative motion; a single panning plate is not depth.
- P-6 (Cross-set coherence check): Run an explicit cross-set coherence check on every review: same character, proportions, palette, motifs and light logic across all stages or scenes; style drift is a changes requested finding.
- P-7 (Genre coherence): Judge the work against the genre declared in the project spec, never against imported standards from other genres; an old school 2D platformer is judged on genre craft: full-screen playable density, readable floors, big legible sprites.

## Craft skills

Curated craft guidance resolved for this station and this work order. Order of authority: the work order and its spec, then the project design system and decisions, then promoted practices, then these skills. Where a skill conflicts with any of those, the skill yields. Apply what fits the work in front of you; a skill is a bar to meet, not a checklist to recite.

### Skill: explainer-video

One idea, one short video, two layers. The content method governs what each scene's animation must obey; the production pipeline governs how the video is made. They compose: the pipeline renders what the method specifies, and the method alone is enough when a capable model renders the animation from one prompt. This skill is for the explainer format only: media-production remains the general media skill (quality bar, inspection, delivery, provenance) and applies alongside it. Where the two overlap, this skill states the format rules and media-production states everything else.

**Inputs**
- A text that has to be visualized (a script, a narration, a section of an article), or simply a concept to explain. Paste the whole text into the prompt; do not summarize it first.
- The output is a short video that explains one idea. If the text carries several ideas, split it and make one video per idea.

**The prompt (content method)**
Paste this block to a capable model, with the text or concept where marked. This layer is model-agnostic: any model that can build and render the animation from one prompt can run it, and the skill names no model for it.

```
Turn the text below into a short animated explainer video.

Style: flat, minimal 2D animation on a black background. Build it from recurring simple elements: circles and dots, thin lines, simple icons. On-screen labels are large, bold and short. Subtitles carrying the narration run under the animation.

Follow these instructions, in order:
1. First propose one visual action per block of the text, as a short list. Build the animation only after that, from the list.
2. Use at most four words per scene on screen, apart from the subtitles.
3. Turn ideas into actions: show things happening, not concepts sitting still.
4. Draw the analogies in the script literally. If the text says "a needle in a haystack", draw an actual needle in hay.
5. Show magnitudes with scale, and focus on what matters.
6. Keep elements across scenes, so the viewer sees how they transform.
7. Synchronize each key action with the corresponding spoken word.
8. Leave a clear final image at the end of each scene, and hold it.

Text to visualize:
[paste the text, or state the concept to explain]
```

**The review point**
- The proposal list from instruction 1 is the checkpoint. Read it before the build starts: one action per block, each action drawable, no block skipped, no action that needs more than four on-screen words. Correct the list, not the finished video.
- Record the proposal list with the station output, so a reviewer can check the video against what was proposed.

**Production pipeline**
When the video is produced as a repeatable line rather than a single generation, build the factory once and run every video through it, in this order:
1. Set up: install Claude Code and have it prepare Node and FFmpeg.
2. Voice: get an ElevenLabs API key, so the videos have voice.
3. References: feed it reference videos, the ones whose result you want to match, so it knows what to aim at. Reject references that do not match the target.
4. Engine: have it build an engine with HyperFrames that draws each frame with code and assembles them into a video.
5. Rules from references: have it extract the rules from those reference videos: how they hook in the first second, when scenes change, where each sound hit lands.
6. Review loop: review every video and correct what fails. The named failure modes are six-fingered hands, eyes leaving the face, and subtitles arriving late. Loop until it comes out right the first time.

**Motion techniques (hard requirement, both layers)**
Scenes draw and build themselves, not by camera movement over a finished image. Strokes draw on along their path (SVG stroke-dashoffset or canvas equivalent); elements build one at a time in narration order, outline before fill; lines (cables, trails, timelines) trace themselves. Time it from the words: transcribe the narration locally (faster-whisper) and land each draw-on on the word that names it. A generated still is look and layout reference, or background only under drawn foreground action; pan or zoom (Ken Burns) over a full-frame still as primary motion fails this skill.

**Check the result against the method**
- Scenes carry at most four words on screen besides the subtitles; labels are large and bold.
- Analogies are drawn literally; magnitudes are shown by scale; the same elements persist and transform across scenes instead of being replaced.
- Key actions land on the spoken word they belong to, and every scene ends on a clear final image that holds.
- On pipeline output: voice is present, subtitles land on time, and hands, eyes and faces survive inspection.

**Provenance**
- Content method by Alan Daitch (@alandaitch), taught in an Instagram reel published around 2026-11-03: https://www.instagram.com/reel/DfSzHquzV1v/
- Extracted from the video itself; the full prompt lives in its comments, which were not accessible, so the skill carries the method as spoken and shown on screen. The model named in the reel could not be verified, so the content layer names no model.
- Production pipeline from the reel "Cómo montar tu fábrica de reels con Claude code" by @unminutodeporques (Un minuto de porqués), published 2026-11-10: https://www.instagram.com/reel/DfkY1E1AYW_/
- Also extracted from the video itself; the tool names (Claude Code, ElevenLabs, HyperFrames, FFmpeg) were confirmed from on-screen text. The reference-rules document shown was not legible, so the only rules claimed from it are the three it names: the first-second hook, scene-change timing and sound-hit placement. The account sells a packaged folder; this skill does not depend on it.
- Motion layer (2026-11-15), restated, nothing copied or vendored: draw-on mechanics from iart-ai/explainer-video-skills (MIT); word cueing from owlinthebarnai/video-studio-kit (no license file; technique only); frame-deterministic drawing from illodev/drawn-by-code (MIT).

## Rendered evidence

This run captured screenshots of the served project at the following breakpoints:

- `screenshot-1440x900.png` at `runs/wo-gh-58/evidence/screenshot-1440x900.png`
- `screenshot-390x844.png` at `runs/wo-gh-58/evidence/screenshot-390x844.png`

**Design review instruction:** When judging layout, scale, spacing, or visual hierarchy findings, cite the rendered evidence screenshots where applicable. The screenshots show what the page actually looks like at each breakpoint, not just what the source implies.


## Design knowledge

**Authority**: The project's own design system (design/DESIGN.md, design/tokens.json) is the authority for this project. The knowledge base below is reference material that the design system may draw from. On any conflict, the project's design system wins. A deviation from the knowledge base alone is not a finding; a deviation from the project's design system is.

**Note**: No product type slice matched. General guidelines only.

### Product Type: Undeclared

No specific product type declared. Using general guidelines only.

### UX Guidelines

**Accessibility:**
- Maintain minimum 4.5:1 contrast ratio for normal text, 3:1 for large text (18pt+)
- Touch targets must be at least 44x44px on mobile devices

**Feedback:**
- Loading states should appear after 300ms delay to avoid flashing
- Provide immediate visual feedback for user actions

**Forms:**
- Form fields should have clear labels and validation feedback
- Error messages should explain what went wrong and how to fix it

**Hierarchy:**
- Establish clear visual hierarchy using size, weight, and color
- Important actions should be visually prominent and easy to locate

**Motion:**
- Keep animation durations between 200-400ms for most transitions
- Provide reduced motion alternatives for users with vestibular sensitivity

**Responsive:**
- Test layouts at mobile (320-768px), tablet (768-1024px), and desktop (1024px+) breakpoints
- Avoid horizontal scrolling on standard viewports

**Spacing:**
- Use consistent spacing scale throughout (e.g., 4px, 8px, 16px, 24px, 32px)
- Group related elements together with whitespace separating distinct sections


## Quality Charter

Product type: physical_product

Observable criteria:

- **Materials**: Surfaces read as the materials the product is actually made of
- **Light**: One coherent light story, with shadows and reflections that agree with it
- **Contact**: Objects meet skin, surfaces and each other the way physical things do
- **Scale**: The object's size reads true against its context and human anatomy


## Reference Anchors

⚠️ **WARNING**: This run has no reference anchors.

The review will proceed under the charter floor alone.

