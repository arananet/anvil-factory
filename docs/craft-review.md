# Planning and correcting interactive work

The default line now requires a plan for executed game and interface work
when it includes a spec writer and builder. It uses the existing stations
and builder limit. Pipelines without a spec writer retain the journey checks.

## Before implementation

The runner freezes reference paths and digests before the spec writer runs.
For raster anchors it measures a five-color palette, a 3 by 3 brightness map,
luminance contrast and edge density. It samples the same features on gameplay
or active interface frames and reports the largest brightness difference per
frame and anchor. These diagnostics guide inspection. They never decide quality.

The spec writer reads the actual anchors and creates
`runs/<order>/craft.json` within 16 KiB. Its `sources` map has one entry per
reference path, or a single `spec` entry for a text-only brief. Each entry
needs composition, geometry, materials, lighting and technique. For example,
the geometry item for a bamboo grove might be

```json
{
  "component": "foreground culms",
  "observation": "Pale joints interrupt tapered silhouettes.",
  "implementation": "Construct internodes separately and offset the paired node rings.",
  "check": "At phone size, distinct rings remain visible where the avatar enters the grove."
}
```

The plan also needs two to four feasible approaches. For example

```json
{
  "approaches": [
    {
      "name": "Cached grove layers",
      "tradeoff": "Stable frame time at the cost of extra texture memory",
      "validation": "Measure peak memory at the largest supported viewport",
      "scores": {"fidelity": 5, "performance": 5, "maintainability": 3, "delivery": 4}
    },
    {
      "name": "Redraw visible stems",
      "tradeoff": "Lower memory use with more CPU work during motion",
      "validation": "Measure frame time in the densest section on mobile",
      "scores": {"fidelity": 5, "performance": 3, "maintainability": 4, "delivery": 4}
    }
  ]
}
```

Higher scores are better. The runner sums the four equally weighted scores,
breaks ties on fidelity and then uses filing order. Scores are estimates by
the planner. The runner passes the selected design and validation criteria
to the test writer, builder and relevant reviewers. Catalog references for
any domain may supply the same approaches array during `prepare`.

## Correction loop

The inspection manifest has one checks key per source and facet. The builder
must report status (pass, fixed or open), frame and evidence for each.
A fixed check must cite a changed project file in the file field. Open checks
force another attempt. On visual policy runs, missed thresholds and regressions
also produce corrections with the frame, target score, critique and relevant
component instructions. A required correction without a product delta stops
the run. The harness rerenders and regrades before advancing.

The specialist catalog routes environment art to games, state design to
interfaces, motion timing to both, backend reliability to API, payments and
data work, and rollout guidance to deployment work.

## Independent comparison

Optional for interactive visual policies. Add this to the external policy.
Replace the digest with the SHA-256 of an approved competitor overview PNG
from the same task, phase order and breakpoints. Store it outside the project.

```json
{
  "preference": {
    "goal": "Find the next checkpoint and recover after a fall",
    "baseline": "comparisons/forest-v1.png",
    "sha256": "<64 hexadecimal characters>",
    "judge": "preference-judge",
    "free": true
  }
}
```

Only declare free execution for a zero-cost adapter. For a paid judge configure
the preference fee and station partition for two calls per attempt plus
verification. Use a separate operator program from the visual judge.
The included excellence adapter supports this protocol. The judge receives
only the goal and two anonymous PNG sheets, in randomized order then swapped.
Return a JSON object with winner (A, B or tie), evidence and improvement.
Both votes must prefer the candidate. A tie, position bias, a changed fixture
or an exhausted partition blocks acceptance. This is a proxy for visible
product preference. It cannot establish actual user preference or measure
input latency. Use exploration and human validation for those questions.

## Measuring the change

Compare like-for-like orders against the previous line at equal spend.
Track quality rejections, first-pass playability, fixes per paid attempt,
owner minutes and cost per verified delivery. Keep only practices that
improve these outcomes. No benchmark or external model runs on installation.
