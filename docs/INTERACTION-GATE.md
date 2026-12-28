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
runs. The runner accepts a fresh test-writer delta or a plan filed under
`journeys` in the starting anvil.yaml, keyed by order ID. Use the latter for
pipelines without a test-writer. The value of each plan has this shape.

```json
{
  "entry": "#home",
  "changed": {"actions": [{"click": "#play"}], "visible": "#trail"},
  "failure": {"actions": [{"wait_ms": 6000}, {"click": "#wrong-turn"}], "visible": "#lost"},
  "recovery": {"actions": [{"click": "#retry"}], "visible": "#trail"},
  "complete": {"actions": [{"click": "#cross"}], "visible": "#homecoming"}
}
```

Choose selectors that identify meaningful visible states. Canvas projects
can expose visible HUD controls or status text. Each phase after entry takes
1–12 actions with at least one input. Use CSS selectors for click or tap,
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
