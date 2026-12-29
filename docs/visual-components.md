# Component-based visual acceptance

Use this for visual work where a functional build can still miss the reference.
In the operator policy, add a map under `visual.components` before freezing the
order. Choose observable requirements that matter to the owner. For example:

```json
{
  "character": "The player has a readable pose, distinct limbs and a grounded silhouette.",
  "controls": "Touch controls are legible and belong to the illustrated world."
}
```

The spec writer supplies a matching `components` map in craft.json, with
observation, implementation and check strings per component. The runner
freezes the plan and adds each check to the builder's inspection. Include
the asset or drawing technique and a concrete way to detect a placeholder.
Only use assets permitted by the brief.

The independent visual adapter receives both images, viewport, phase,
rubric, component criteria and instructions. In addition to scores and
feedback, return a components map with exactly the requested names. Each
entry contains anchor, observed and correction strings plus an integer
score from 0 through 10. State what to preserve for passing components.
Compare what should be visible in this phase and viewport. Never infer
responsiveness from a lone screenshot.

A component below the visual minimum or below its previous best for that
state and viewport blocks acceptance and feeds the observation and repair
back into iteration. Missing evidence is a judge error. A high average
cannot compensate. Existing orders without components keep their contract.
The runner validates the structure of judgments. An operator must separately
calibrate the judge on known good and rejected frames. Pixel statistics alone
cannot distinguish an intentional style from an unfinished asset.

Measure owner rejections for missed visual defects, cost per accepted build
and unnecessary retries before and after enabling these criteria. Use the
same frozen brief and record both the engine and the actual evidence.

## One independent call per replay

Set visual.batch_frames to true only for an operator adapter supporting this
contract. It receives a frames map keyed by WIDTHxHEIGHT/phase. Every value
contains the original reference, full render, viewport, phase and rubric.
Return a map with the identical keys and a complete visual verdict per frame.
An omitted phase, invalid judgment or per-frame regression still fails.
Allocate one dispatch per attempt and two more for approval and release.
The provider must cover the entire batch, including output, before dispatch.
Measure cost per completed review and missed regressions against the
single-frame baseline. Retain the default per-frame mode for other adapters.
