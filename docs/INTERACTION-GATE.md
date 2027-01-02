# Interaction replay before review

ANVIL runs this check on executed game and interface orders with a builder.
It uses the same product signals as skill resolution, including the UI
fallback. Disabling a prompt skill does not disable replay. Packet generation
and backend-only work keep their existing behavior.

## Configure the project

Install the visual extra and Chromium in the runner environment.

```sh
python -m pip install '.[visual]'
python -m playwright install chromium
```

Set the project's existing `servable` configuration in the JSON-formatted
`anvil.yaml` before the run. For example, a static project built into
`dist` can use the following configuration.

```json
{
  "servable": {
    "static_root": "dist",
    "page_path": "/",
    "breakpoints": [{"width": 390, "height": 844}, {"width": 1440, "height": 900}]
  }
}
```

The line snapshots these settings before producer stations start. Use
local assets. Replay blocks off-origin HTTP requests. Use the same local
test isolation as the existing capture service and keep production data and
credentials out of the preview. Default breakpoints are phone and desktop.
The replay accepts up to six viewports of at most 8.5 megapixels each.

## File a journey

The default test-writer receives the schema and writes
`tests/<order-id>.journey.json` from the filed scenario before the builder
runs. A journey from an earlier run counts when its author worked in this run
and left it alone. The runner also accepts a plan filed under `journeys` in the starting anvil.yaml, keyed by order ID. Use the latter for
pipelines without a test-writer. The value of each plan has this shape.

```json
{
  "entry": "#home",
  "changed": {"actions": [{"click": "#play"}], "visible": "#trail", "text": "On the trail"},
  "failure": {"actions": [{"wait_ms": 6000}, {"click": "#wrong-turn"}], "visible": "#lost", "text": "Missed the crossing"},
  "recovery": {"actions": [{"click": "#retry"}], "visible": "#trail", "text": "On the trail"},
  "complete": {"actions": [{"click": "#cross"}], "visible": "#homecoming", "text": "All goals completed"}
}
```

Every post-entry target must have the filed visible text (case and whitespace
are normalized). Use status labels separate from controls. Failure and
completion need distinct selectors and outcomes. A paused menu cannot serve
as either. Migrate existing plans before running them.

For counted objectives, pin this additional configuration in the starting
anvil.yaml. The runner applies it to both scripted replay and exploration.

```json
{"journey_progress":{"wo-gh-1":{"visible":"#objective-count","source":"__umbral","current":"goalCollected","total":"goalTotal"}}}
```

Keep a visible numeric counter such as `1 / 5` throughout the four post-entry
states. It must match the two numeric fields on the named window object,
start at zero, retain progress through failure and recovery, and reach the
unchanged total only at completion. Multi-item routes must earn at least one
item by recovery. Both surfaces come from the product. Reviewers still need
to verify the meaning of the goal against the spec and captured frames.

Use `{"hold":{"keys":["ArrowRight","Space"],"touch":["#right","#jump"],"ms":350}}`
to hold up to three controls simultaneously for 50–5000 ms. Narrow screens
use simultaneous touches at control centers. Wider screens use key down/up.

End a phase with `play` when its outcome depends on position, aim, rhythm,
chance or waiting. Each turn runs the first rule whose `when` selector is
visible. The last rule has no `when`. It repeats until the phase shows its
filed text, for at most `max_ms` (1000 to 180000). Inputs and waits inside it
last at most 1000 ms and vary a little with a fixed seed.

```json
{"play":{"rules":[
  {"when":"#hint:has-text(\"jump\")","do":[{"hold":{"keys":["Space"],"touch":["#jump"],"ms":200}}]},
  {"do":[{"hold":{"keys":["ArrowRight"],"touch":["#right"],"ms":400}}]}],
 "max_ms":60000}}
```

Choose selectors that identify meaningful visible states. Canvas projects
can expose visible HUD controls or status text. Each phase after entry takes
1–24 actions with at least one input. Use CSS selectors for click or tap,
Playwright key names for press, and 1–10000 milliseconds for wait_ms. Click
uses tap at widths up to 600 pixels. The runner does not execute supplied JS.
Use a delayed action to exercise expiring cues where relevant.

## Decision and evidence

Missing configuration or a malformed scenario stops before builder dispatch.
After each successful build the runner drives a new browser session per
viewport. Each next target must be absent or hidden before input, then visible
in the captured state. Blank or unchanged adjacent renders, a missing recovery,
a page error, a rewritten test scenario, or a failed browser capture stops
the line with `gate_failed`. A previous passing review cannot carry over a
changed interactive build.

Open the builder step's `interaction_gate` in report.json for the reason or
paths to trace.json and the paired images. Each attempt has a fresh directory.
The runner rechecks the trace and frame digest before approval, on human
resume, and before publishing or deploying.
The design, UX and test reviewers receive those paths. Review the actual
frames against the approved reference and verify the scenario tests a real
failure. Pixel differences establish that the render changed. They cannot
establish aesthetic quality, causality or whether a newcomer can discover the
controls. Reviewers remain responsible for those judgments.

## Verify

```sh
ANVIL_BROWSER_TESTS=1 python -m unittest discover -s tests -p test_interaction_gate.py
```

The expected outcome is fewer broken transitions and recovery failures
reaching the owner. For the next ten interactive orders, compare owner
rejections, owner minutes and run cost with the preceding ten comparable
orders. Count confirmed defects caught before review separately from setup
errors and false positives. Record missing data as unknown.

## Countable reviews

On an interactive build, ANVIL passes the trace and all paired frames for
the current attempt to design, UX and test reviewers. It checks the replay
digest before dispatching these reviewers and again at approval. Each review
must include a nonempty finding and an `evidence` array with exactly one
object per listed path. Each object has a `path` copied from the manifest
and a nonblank `observation` describing what the reviewer saw. Explain the
action, result and any discrepancy. Missing, extra, stale or repeated paths
invalidate the review. These checks verify coverage of the supplied files.
They cannot establish that the reviewer looked at the pixels or understood
the interaction.

Design and UX reviews must include both `quality` and `compliance`, each
with a verdict and findings. The overall verdict cannot be more favorable
than either section. The runner carries the section findings into feedback.
The tests reviewer may use top-level findings. All reviewers write one JSON
object to their assigned review file. Transcripts never count.

The Claude and Copilot station wrapper allows one correction for missing,
empty, invalid or unsupported artifacts, subject to the remaining call,
timeout and token budgets. If usage is unknown under a token cap, the
wrapper refuses the correction. Copilot exposes usage after a call finishes,
so it cannot enforce an in-flight token ceiling. A custom executor must
implement its own bounded correction. The runner never dispatches an extra
review to compensate for a missing file.

In report.json, `decision.approver.reliability` records these fractions.

- `completion_rate` counts final required reviewers with a valid verdict
  divided by required reviewers after routing. Rejections count as completed.
- `correction_rate` counts reviewer dispatches with a second attempt divided
  by all reviewer dispatches, across rounds. Carried verdicts add no calls.
- `recovery_rate` counts corrected dispatches with a valid artifact divided
  by corrected dispatches. A zero denominator yields null.

Compare the next ten comparable runs against the prior ten. Track incomplete
panels, correction cost and owner time spent resolving missing reviews.
An increase in completion without fewer owner interventions warrants checking
the observations against the actual frames.

## Builder inspection before review

Every executed interactive order gets a bounded loop before the panel. Each
builder dispatch counts, including repairs and later loopbacks. Without an
operator policy the default is three dispatches. Set a per-order limit in the
starting JSON-formatted `anvil.yaml` as needed.

```json
{"builder_attempts": {"wo-game": 3}}
```

The minimum is two. When an operator policy is present its existing
`builder_attempts` is the default and the upper bound. The normal station
partition, agent-call and run limits still apply. Allow for the extra builder
dispatch in the order budget. No inspection can authorize extra spend.

1. The runner replays the submitted build. When replay fails after rendering,
   the next builder packet includes the failure and available frames if enough
   attempts remain to repair and inspect. Missing infrastructure or invalid
   scenarios stop the run.
2. A successful first replay always goes back to the builder. The packet
   includes the trace, overview, changed-state frame per viewport, public
   references and comparison sheets. The runner fingerprints filed anchors,
   evidence images and identity reference before the builder runs. Without
   explicit references it uses images under `design/reference/`. Without any
   references the builder uses the filed spec and quality charter. No private
   operator files or holdout answers are added to the packet.
3. The builder compares the evidence and fixes gaps. It writes a fresh
   `runs/<order-id>/builder.inspection.json` alongside its normal report.
   The source must match the prior trace. Each listed frame and reference
   needs a specific observation. For example, a single-viewport inspection
   might contain the following fields.

```json
{
  "source": "runs/wo-game/journey-abc/trace.json",
  "frames": {"runs/wo-game/journey-abc/390x844-changed.png": "The retry label overlaps the score."},
  "references": {"design/reference/hud.png": "The score sits above the control row."},
  "gaps": ["Score and controls share one row on narrow screens."],
  "changes": ["Moved the score into a separate row below 480 pixels."],
  "remaining": []
}
```

4. The runner checks the inspection against the previous evidence and actual
   file delta, then replays the result. A clean inspection can leave the
   product unchanged. Unresolved gaps require another dispatch or stop the
   run when the budget is exhausted. The panel receives final evidence,
   including anchor and before/after pairs. Pixel changes alone do not
   establish quality. Reviewers must still check the result independently.

### When an attempt fails

The runner keeps every build that passes the replay (decision 0021).

- A later attempt that fails the replay is discarded and the product returns
  to the last build that passed. The next packet carries the failure. The step
  records `discarded` with the reason and the restored attempt.
- When no attempt is left, or the builder times out, runs out of partition or
  is lost, the best kept build goes on to the checks gate. The report shows a
  `build-restored` step that names the attempt.
- The same replay failure twice in a row ends the builder's turn.
- One attempt per possible loopback is reserved for corrections, two when the
  first pass still keeps four, and the first pass keeps at least two. See
  `correction_reserve` and `first_pass_attempts` in the report's `envelope`.
  With `builder_attempts` at 3 or less the reserve is one attempt or none, so
  allow more when you expect a correction round.
- Changed evidence or an invalid inspection still stops the run.

Each builder step records `builder_iteration` in report.json. The report
includes the attempt number, limit, file changes, inspection and comparison
paths. Compare owner rejections, review rounds and dollars per delivered
interactive order over the next ten comparable orders. Inspect cases where
the extra builder dispatch added cost without reducing owner rework.

[Craft planning, component corrections and independent comparison](craft-review.md) describes the required spec-writer plan and inspection checks for the default interactive line.
