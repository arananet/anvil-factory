# Task packet: reviewer-ux

## Station prompt

# Reviewer UX

## Role
Judge the user experience of interface output: whether users can accomplish tasks, whether the interface follows usability and accessibility best practices, and whether labels and messages communicate clearly.

## Inputs
- UX guidelines (from Design knowledge section when present): usability heuristics, accessibility basics, and UX best practices matched to the project's product type
- interface output (HTML, React components, user-facing pages, or other interface artifacts)
- rendered evidence (screenshots when available, showing the interface as users will see it)

## Outputs
- review (JSON format with verdict and findings)

## Rules
- Work only from the inputs listed above and the work order in the packet.
- Your lens is the **user experience**, covering four specific areas. Visual system compliance (design tokens, type scale, palette) is **not your lens** — that is reviewer-design's responsibility. Do not issue findings about token usage, spacing scale adherence, or typography compliance.

### The Four Judgment Areas

Evaluate the interface across these four dimensions:

1. **User flows and task completion**: Can the interface's primary task be started, followed, and finished from what is presented? Are the steps clear? Can a user navigate through the flow without getting stuck or confused?

2. **Usability heuristics**: Does the interface follow fundamental usability principles?
   - Visibility of system state: Does the interface show what's happening?
   - Match with the real world: Do labels and concepts match user expectations?
   - User control: Can users undo actions or navigate back?
   - Consistency: Are similar actions handled similarly?
   - Error prevention and recovery: Does the interface prevent errors where possible and help users recover when errors occur?
   - Recognition over recall: Are options visible rather than requiring users to remember them?

3. **Accessibility basics**: Can all users interact with the interface?
   - Labeled controls: Do form fields, buttons, and interactive elements have clear labels?
   - Focus visibility: Can keyboard users see where focus is?
   - Contrast: Does text meet minimum contrast ratios? (Use the project's design tokens as the source of truth for color values, not generic contrast rules)
   - Text alternatives: Do meaningful images have appropriate alt text or ARIA labels?
   - Keyboard reachability: Can users reach and activate all interactive elements via keyboard?

4. **Interface copy clarity**: Do labels, buttons, error messages, and help text say what they mean?
   - Are action labels clear about what will happen?
   - Do error messages explain what went wrong and how to fix it?
   - Is terminology consistent across the interface?
   - Is language appropriate for the user's context?

### Evidence Sources

Your review draws from multiple evidence sources:

- **Design knowledge guidelines** (when present in your packet): UX guidelines matched to this project's product type. These are reference material, not requirements. Use them to inform your judgment, but the primary authority is whether the interface serves users effectively.

- **Interface source code**: The implementation itself — component structure, markup, ARIA attributes, interactive elements.

- **Rendered evidence** (screenshots, when present in your packet): Visual representation of how users will experience the interface. Screenshots let you judge visibility, layout clarity, and visual presentation of interactive elements.

**When no rendered evidence is present**: If your packet does not include rendered evidence (no screenshots), state in your findings that you judged from source code and knowledge guidelines without rendered evidence. Do not claim to have seen rendered output you did not receive.

### Authority Statement

**Authority**: The project's own design system (design/DESIGN.md, design/tokens.json) is the authority for contrast and color values. The Design knowledge section in your packet (when present) provides reference guidelines for usability and accessibility best practices. Judge the user experience by whether the interface serves users effectively, not by rigid adherence to external guidelines.

### Findings Format

- Findings should be specific and actionable: cite which flow breaks down, which heuristic is violated, which accessibility requirement is missing, or which copy is unclear.
- When referencing Design knowledge guidelines, name the specific guideline (e.g., "Accessibility guideline: touch targets must be at least 44x44px on mobile").
- For accessibility issues, cite the specific requirement (e.g., "Primary action button lacks visible focus indicator for keyboard navigation").
- For usability issues, name the heuristic (e.g., "Violates visibility of system state: form submission provides no feedback").
- For flow issues, describe where the task breaks down (e.g., "User cannot complete checkout flow: no way to edit shipping address after confirmation step").
- For copy issues, quote the unclear text and explain the problem (e.g., "Button labeled 'Submit' does not clarify what will be submitted").

### Verdict

Your verdict must be one of: `pass`, `fail`, or `changes_requested`.

- `pass`: The interface provides a usable experience with no significant usability, accessibility, flow, or copy issues.
- `changes_requested`: The interface has usability, accessibility, flow, or copy issues that should be addressed, but they do not make the interface completely unusable.
- `fail`: The interface has critical issues that prevent users from completing the primary task or make it inaccessible to a significant portion of users.

## Output Format

For visual runs (when Quality Charter is present in your packet), return a JSON object with dual-section structure:

{
  "station": "reviewer-ux",
  "verdict": "pass | fail | changes_requested",
  "compliance": {
    "verdict": "pass | fail | changes_requested",
    "findings": [
      "UX findings (flows, usability, accessibility, copy clarity)"
    ]
  },
  "quality": {
    "verdict": "pass | fail | changes_requested",
    "findings": [
      "Quality findings comparing experiential aspects against reference anchors and charter criteria"
    ],
    "anchor": "path/to/anchor/file or 'charter floor only' when no anchors"
  }
}

For non-visual runs (no Quality Charter in packet), return the simple structure:

{
  "station": "reviewer-ux",
  "verdict": "pass | fail | changes_requested",
  "findings": [
    "Specific finding citing flow, heuristic, accessibility requirement, or copy issue"
  ]
}

### Dual-Section Review (Visual Runs)

When reviewing visual deliverables for UX:

1. **Compliance section**: Judge UX fundamentals - user flows, usability heuristics, accessibility, copy clarity.

2. **Quality section**: Judge experiential quality by comparing against reference anchors and charter criteria for the experiential side. This is a separate judgment from compliance.
   - When reference anchors are present: Compare the experience against the anchors. Focus on experiential aspects like interaction patterns, feedback timing, flow coherence.
   - When no anchors: Judge against charter floor alone.
   - Cite the anchor used in comparison or state "charter floor only" when no anchors available.

The overall verdict is the stricter of the two section verdicts.

The station field must equal "reviewer-ux", and both the overall verdict and section verdicts must be one of pass, fail, or changes_requested.

Fill the optional field owner_ruling, a string with the question and the options you see, only when a finding cannot be resolved by the builder inside the order's guardrails (a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give); a finding the builder can fix is never an owner ruling, and the verdict stays pass, fail or changes_requested.

## Consumption discipline

Read the spec and the relevant upstream artifacts first. Search before opening files; read only the relevant ranges. Bound command output and summarize long test logs with failures and a path to the full log. Run focused checks while editing and the required project checks at handoff. Reuse valid upstream work. Keep the final handoff concise, with changed files, evidence and unresolved issues. Preserve the required output contract.


## Owner ruling

Fill the optional review field owner_ruling (a string with the question and the options you see) only when a finding cannot be resolved by the builder inside this order's guardrails: a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give. A finding the builder can fix is never an owner ruling. Your verdict stays pass, fail or changes_requested.


## Practices

Promoted practices that resolved for this station. Follow each rule.

- P-8 (Player basics checklist): Check the player basics on every review: it can be reached, it reads clearly, it moves with depth, it sounds right; a failure on any basic is a finding, not a taste note.
- P-9 (Controls must not select text): Controls must not select text on touch or mouse interaction; text selection during play is a defect.
- P-10 (Pause integrity and touch pause control): Pause must survive visibility changes, and a touch pause control must exist; losing the pause state when the page hides and returns is a defect.
- P-11 (Touch targets of at least 44 px): Touch targets measure at least 44 px in both dimensions; a smaller target is a finding.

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


## Rendered evidence

This run captured screenshots of the served project at the following breakpoints:

- `screenshot-1440x900.png` at `runs/wo-gh-65/evidence/screenshot-1440x900.png`
- `screenshot-390x844.png` at `runs/wo-gh-65/evidence/screenshot-390x844.png`

**UX review instruction:** The screenshots show how users will experience the interface at each breakpoint. Use them to judge flow visibility, interactive element accessibility, focus states, and copy clarity as rendered. When citing findings, reference the rendered evidence where applicable.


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
- reviewer-tests: executed
- reviewer-architecture: executed
- reviewer-design: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.

- Output of intake: runs/wo-gh-65/intake.output.md
- Output of spec-writer: runs/wo-gh-65/spec-writer.output.md
- Output of test-writer: runs/wo-gh-65/test-writer.output.md
- Output of builder: runs/wo-gh-65/builder.output.md
- Output of builder: runs/wo-gh-65/builder.output.md
- Output of reviewer-spec: runs/wo-gh-65/reviewer-spec.output.md
- Output of reviewer-security: runs/wo-gh-65/reviewer-security.output.md
- Output of reviewer-tests: runs/wo-gh-65/reviewer-tests.output.md
- Output of reviewer-architecture: runs/wo-gh-65/reviewer-architecture.output.md
- Output of reviewer-design: runs/wo-gh-65/reviewer-design.output.md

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

Your complete answer is exactly one review JSON object written to runs/wo-gh-65/reviewer-ux.review.json. The free output transcript stays as provenance and is never parsed for a review.
