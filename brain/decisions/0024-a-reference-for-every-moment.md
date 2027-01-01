# 0024: Every moment of the product is compared with its own reference

Status: adopted 2027-01-01 by the owner, who chose to rebuild Umbral from zero with the outside game as the exam. Operator change outside the line.

## Context

Run 28 of wo-gh-1 scored 8.64 against its reference. The reference was one screenshot of a finished game: one moment, one viewport. The line copied that moment and nothing else. The game it imitated also had a title of its own, a story, a route with height, a double jump, a duel and an ending. Nobody had asked for them and no grader could miss them. A title was graded against a picture of the forest.

## Decision

- `design/reference/scenes/WIDTHxHEIGHT-PHASE.jpg` holds the reference for a viewport and a phase of the journey. Other moments may stay in the folder, they are not graded.
- The judge receives each frame with its own scene. A frame without one is an error.
- The operator's copy and the project's scenes must be identical. Production refuses a partial set.
- The builder and the visual reviewers receive one sheet per viewport with every phase beside its scene.
- `servable.motion` names the telemetry that locates the character and a short list of poses. The harness films close crops of rest, run, jump and strike, and every grader sees them under the same moments of the reference. A still screen hides a cape that never moves.
- A phase takes up to 24 actions, so that a journey can reach a fight and an ending.
- Without that folder nothing changes.

## Consequences

- A product is approved for its whole journey, not for its best screen.
- When a finished product is the reference, capture its scenes before filing and list in the brief what it does that no screen shows.
- A grader of images still cannot feel the controls. The replay, the hidden scenarios and the owner cover that.
