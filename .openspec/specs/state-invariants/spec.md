# State Invariants

## Purpose

ANVIL's run lifecycle is a state machine: a filed order moves through intake, stations, checks, review, gate and merge, with loopbacks, budget stops and resume along the way. The factory's worst historical failures were state and accounting failures, not code failures: a run that died at its budget cap without a complete report, a filed order reclassified mid-run, accounting that silently stopped. This spec gives the lifecycle a named invariant catalog and proves the invariants with property tests that generate transition sequences, including illegal ones, instead of only testing the paths someone remembered to write down. Origin: Addy Osmani, "How I use Claude Code to build apps" (point 6, TLA+ and property tests), adopted by the owner 2026-12-16.

## Requirements

- R1: The factory keeps a written invariant catalog for the run lifecycle at brain/invariants.md (or the factory's equivalent decisions location), each invariant stated in one plain sentence, for example: a finished run always has a complete, parseable report; recorded station tokens never exceed the station's cap; the effective work order record never changes after intake completes; a gate verdict counts only reviewers from the filed panel; a resumed run continues the same run identity and accounting, never a second silent run.
- R2: Every catalog invariant has at least one automated property test. Property tests generate transition sequences over the run state machine (legal and illegal orders, loopbacks, budget stops, kills, resumes) with a property library (Hypothesis) and assert the invariant holds for every generated sequence, not only for hand-written cases.
- R3: The allowed state transitions are declared once as data (a transition table the runner consults or that tests enumerate exhaustively). A transition not in the table is rejected and recorded; the table and the runner cannot drift apart without a test failing.
- R4: Counterexample first: when a property test fails, the minimal failing sequence is recorded verbatim in the test output and in the run evidence before any fix is attempted, and the fix is accepted only when the same generated sequence passes. A fix without its recorded counterexample does not satisfy this spec.
- R5: The invariant tests run in the factory's normal test suite and in the checks gate, so a change that breaks an invariant fails like any other failing check, with the invariant named.
- R6: Consumer inheritance: the spec template gains an invariants section. A work order whose change touches a state machine, a lifecycle, sync, retries, autosave or persistence in any project must name its invariants in its spec in plain sentences, and its tests must include at least one generated-sequence or generated-input property test per named invariant. Orders that touch no stateful behaviour say so in one line instead.
- R7: Scope discipline: this spec covers the factory's own run lifecycle first. It does not require formal TLA+ or Lean models; the transition table plus property tests are the required floor. A full formal model stays a per-order option the owner can ask for.

## Scenarios

- S1: Given the invariant catalog, when the test suite runs, then every catalog invariant maps to at least one property test, and a catalog entry without a test fails the suite.
- S2: Given generated sequences that include illegal transitions (for example review before checks, or a second intake after the freeze), when the runner processes them, then each illegal transition is rejected and recorded, and no sequence leaves the run in an unnamed state.
- S3: Given a run killed at its budget cap at a generated point in the lifecycle, when accounting closes, then the report is complete and parseable and the invariant holds for every generated kill point.
- S4: Given a property test failure, when the failure is reported, then it includes the minimal failing sequence verbatim, and the same sequence passes after the fix.
- S5: Given a work order spec that touches sync or persistence behaviour with no invariants section, when intake checks it, then intake fails naming the missing invariants, the same way a missing verification surface fails under the verification-surface spec.
