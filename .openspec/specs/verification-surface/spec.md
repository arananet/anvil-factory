# Verification Surface

## Purpose

ANVIL requires checks and evidence, but it does not require that a project be built so the line can actually exercise it. A game can pass every station and still land on the human gate unplayed, because nothing forced a way for an agent to run it, drive it, and read the result. This spec makes a verification surface a spec-level requirement: every project declares how the line runs it headlessly, deterministically, and with scripted access to its states, or records an explicit waiver. Origin: Addy Osmani, "How I use Claude Code to build apps" (point 3), adopted by the owner 2026-12-16.

## Requirements

- R1: Every work order spec declares a verification surface or a waiver with a reason (for example docs-only). No surface and no waiver means the spec does not pass intake, and intake fails naming the missing surface before any station runs.
- R2: The surface is declared in the consumer project's anvil.yaml under a `verify` block: the command that runs it, the seed it uses, the time budget, and where the machine-readable result lands. Secrets never live in that block, the same rule as the existing deploy and verify commands.
- R3: Determinism where the domain allows it: fixed seed for randomness, a steppable or fixed clock for time-dependent logic, and scripted state injection so the line can reach states that manual play reaches slowly (late game, error paths, empty and full states).
- R4: Headless first: the surface runs without a display, a human, or network access beyond what the project already declares. A browser surface uses a headless browser with scripted flows, not screenshots judged by eye.
- R5: The result is machine-readable: pass or fail, the seed, the number of runs or scenarios executed, and the metrics the spec names (for a game, win rate per strategy; for a service, the scenario outcomes). It is recorded as a run artifact next to the existing verify findings, and the run step records runs executed and pass or fail from that result, never from the implementer's claim.
- R6: The surface must be able to fail. QA proves it with a bite test: break one named invariant on purpose in a scratch copy and show the surface reports fail and names the broken invariant. A surface that cannot fail is declared, not verified, and does not satisfy this spec; if the bite test passes against the broken copy, QA fails the work order.
- R7: Determinism is checked, not assumed: the surface runs twice with the same seed and the same code, and both results must match on every metric the spec names, or the mismatch is reported as a determinism failure.
- R8: The approver sees the surface result artifact and the bite test outcome in the assembled evidence. A missing artifact blocks approval the same way a missing verify result blocks a deployed_verified status today.
- R9: Factory wiring: the spec template gains a verification surface section (surface or waiver), scaffold seeds a `verify` block stub in new projects' anvil.yaml, intake validates R1, and the run's verify step executes the declared surface and files its result as a run artifact.
- R10: Adoption shape: existing projects are not reopened. The requirement binds new projects at scaffold time and existing projects when a work order touches their runtime behaviour, the same adoption shape as the factory layout rules.

## Out of scope

- The night patrol that runs projects on a schedule and opens pull requests with reproductions. This spec is what makes that possible later; it does not build it.
- Judging quality or taste. The surface proves behaviour and balance metrics. Taste stays with the human gate.

## Scenarios

- S1: Given a work order spec with no verification surface declared and no waiver, when intake checks it, then intake fails naming the missing surface, and no station runs.
- S2: Given a docs-only work order with a waiver and its reason, when intake checks it, then intake passes and the waiver and reason are recorded in the run envelope.
- S3: Given a project with a declared verify block, when the QA step runs, then the surface command executes headlessly with the declared seed, the machine-readable result is written as a run artifact, and the step records runs executed and pass or fail from that result.
- S4: Given the same code and the same declared seed, when the surface runs twice, then both results match on every metric the spec names, or the mismatch is reported as a determinism failure.
- S5: Given a scratch copy with one named invariant deliberately broken, when QA runs the surface against it, then the result is fail and names the broken invariant; if it passes, QA fails the work order for a surface that cannot fail.
- S6: Given a run reaching the approver, when the evidence is assembled, then it includes the surface result artifact and the bite test outcome, and a missing artifact blocks approval.
