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

- .openspec/specs/review-parsing-integrity/spec.md: +24, -0
- CHANGELOG.md: +5, -0
- docs/EXECUTION.md: +6, -1
- runs/wo-gh-16/builder.output.md: +20, -37
- runs/wo-gh-16/builder.packet.md: +297, -36
- runs/wo-gh-16/envelopes/builder.envelope.json: +23, -5
- runs/wo-gh-16/envelopes/intake.envelope.json: +9, -4
- runs/wo-gh-16/envelopes/reviewer-architecture.envelope.json: +35, -5
- runs/wo-gh-16/envelopes/reviewer-security.envelope.json: +30, -5
- runs/wo-gh-16/envelopes/reviewer-spec.envelope.json: +35, -5
- runs/wo-gh-16/envelopes/reviewer-tests.envelope.json: +34, -5
- runs/wo-gh-16/envelopes/spec-writer.envelope.json: +22, -4
- runs/wo-gh-16/envelopes/test-writer.envelope.json: +22, -4
- runs/wo-gh-16/report.json: +1043, -126
- runs/wo-gh-16/reviewer-architecture.output.md: +13, -19
- runs/wo-gh-16/reviewer-architecture.packet.md: +123, -24
- runs/wo-gh-16/reviewer-architecture.review.json: +13, -19
- runs/wo-gh-16/reviewer-security.output.md: +12, -7
- runs/wo-gh-16/reviewer-security.packet.md: +121, -24
- runs/wo-gh-16/reviewer-security.review.json: +8, -3
- runs/wo-gh-16/reviewer-spec.output.md: +13, -25
- runs/wo-gh-16/reviewer-spec.packet.md: +88, -24
- runs/wo-gh-16/reviewer-spec.review.json: +13, -25
- runs/wo-gh-16/reviewer-tests.output.md: +19, -1
- runs/wo-gh-16/reviewer-tests.packet.md: +127, -24
- runs/wo-gh-16/reviewer-tests.review.json: +12, -1
- runs/wo-gh-16/spec-writer.output.md: +13, -1
- runs/wo-gh-16/spec-writer.packet.md: +117, -25
- runs/wo-gh-16/test-writer.output.md: +26, -7
- runs/wo-gh-16/test-writer.packet.md: +78, -25

## File access allowlist

This packet may only embed content from:
- design/DESIGN.md
- design/tokens.json
- .openspec/specs/review-parsing-integrity/spec.md
- CHANGELOG.md
- docs/EXECUTION.md
- runs/wo-gh-16/builder.output.md
- runs/wo-gh-16/builder.packet.md
- runs/wo-gh-16/envelopes/builder.envelope.json
- runs/wo-gh-16/envelopes/intake.envelope.json
- runs/wo-gh-16/envelopes/reviewer-architecture.envelope.json
- runs/wo-gh-16/envelopes/reviewer-security.envelope.json
- runs/wo-gh-16/envelopes/reviewer-spec.envelope.json
- runs/wo-gh-16/envelopes/reviewer-tests.envelope.json
- runs/wo-gh-16/envelopes/spec-writer.envelope.json
- runs/wo-gh-16/envelopes/test-writer.envelope.json
- runs/wo-gh-16/report.json
- runs/wo-gh-16/reviewer-architecture.output.md
- runs/wo-gh-16/reviewer-architecture.packet.md
- runs/wo-gh-16/reviewer-architecture.review.json
- runs/wo-gh-16/reviewer-security.output.md
- runs/wo-gh-16/reviewer-security.packet.md
- runs/wo-gh-16/reviewer-security.review.json
- runs/wo-gh-16/reviewer-spec.output.md
- runs/wo-gh-16/reviewer-spec.packet.md
- runs/wo-gh-16/reviewer-spec.review.json
- runs/wo-gh-16/reviewer-tests.output.md
- runs/wo-gh-16/reviewer-tests.packet.md
- runs/wo-gh-16/reviewer-tests.review.json
- runs/wo-gh-16/spec-writer.output.md
- runs/wo-gh-16/spec-writer.packet.md
- runs/wo-gh-16/test-writer.output.md
- runs/wo-gh-16/test-writer.packet.md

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

## Owner ruling

Fill the optional review field owner_ruling (a string with the question and the options you see) only when a finding cannot be resolved by the builder inside this order's guardrails: a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give. A finding the builder can fix is never an owner ruling. Your verdict stays pass, fail or changes_requested.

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

- `screenshot-1440x900.png` at `runs/wo-gh-16/evidence/screenshot-1440x900.png`
- `screenshot-390x844.png` at `runs/wo-gh-16/evidence/screenshot-390x844.png`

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

