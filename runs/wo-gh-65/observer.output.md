# Observer report: wo-gh-65, literal gate validates artifacts

## Verdict: nothing was released, so there is no released behaviour to observe

My input is the release record. **There is no release record.**

- The deployer ended as `packet_ready` (`envelopes/deployer.envelope.json`, `events.jsonl` 2026-12-26T00:09:15Z). It only wrote `deployer.packet.md`. There is no `deployer.output.md`.
- `report.json` has `deployment_status: null` and `verify_results: []`.
- The change is not on `main`. `origin/main` is still at base `3acc15f`. Run 1's commit `7ffe242` is not an ancestor of main. This run's attempt-2 edits (`anvil/runner.py`, plus the test-writer's `tests/test_station_budgets_completeness.py`) are uncommitted in the worktree on `anvil/wo-gh-65`.

This matches the work order: "The run stops at the human gate on its branch. Nothing merges to main without the owner's word." Because nothing shipped, I cannot report how the change behaves in real runs, for example whether the literal gate now uses the builder delta on a real order with `required_literals`. **Missing:** a release record (merge commit or deploy record) and at least one later run where the order declares `required_literals`.

## What the run record shows (pre-release facts only)

| Item | Observed | Source |
|---|---|---|
| Final verdict | `approved`, 1 loopback (max 2) | `state.json`, `report.json` |
| Attempt 1 gate | fail: protected-path violations on the two test-writer test files, plus an empty builder delta | `attempts/1/checks-gate.pre-review.output.md` |
| Attempt 2 gate | pass. Basis `builder_delta (attempt 2)`, exit code 0, protected paths pass, `artifact_validation.passed=true`, `required_literals=[]` | `envelopes/checks-gate.envelope.json` |
| Review panel | 5 of 5 passed (spec, security, tests, architecture, design). UX routed out | `report.json` decision, `reviewer-*.review.json` |
| Diff vs base 3acc15f | `anvil/gates.py` 119 lines, `anvil/runner.py` 18 lines, two test files, spec added | `git diff --stat 3acc15f` |
| Tokens | 2,414,065 total against a budget figure of 510,785. Runtime estimate $2.45 | `state.json` token_usage |

## Things the owner should look at before giving the word

1. **The human gate auto-completed.** `triage-human` finished in 0.035 ms with detail "Human review: not_required", and `human_required: false`. The order says the run stops at the human gate. In practice the stop happened only because the deployer is packet-only, not because a human gate held.
2. **The fix was never tested against a real literal.** This order deliberately declares no `required_literals`. So the gate pass in attempt 2 only exercised the "no literals declared" path (R6). The new found-in-delta path (R1, R3, R4, R5) has been exercised only by unit tests and by the builder's manual harness run, which the builder reports itself (`builder.output.md`). It has not been exercised by a real gate in a real run.
3. **The attempt-2 change exists partly to make the delta non-empty.** The builder says attempt 1 changed nothing, because the implementation was already on the branch from run 1. It also says attempt 2 added `delta_files`, `delta_files_searched` and `delta_files_skipped` to the envelope so that the builder delta would be non-empty. The change is within the write set and fits R3/R5, but its main purpose was to satisfy the gate.
4. **There is a harness defect outside this order's scope, reported by the builder and consistent with the attempt-1 record.** When the builder delta is empty, the gate keeps the label `builder_delta` but judges the cumulative change list. That list includes the test-writer's sanctioned `tests/` edits, which then get blamed on the builder. Worth a separate order.
5. **The suite fails locally but the gate passes.** The builder's full local run showed 7 failures/errors. The gate's run exited 0. This matches the 7 known base failures the amendment assigns to issue #63. They are not attributable to this order.
6. **A spec is out of date.** `.openspec/specs/station-artifact-contract` S2/S4(c) still describe matching literals against the report (builder report, "Open"). It needs a follow-up order.

## Not done by this station

- I made no code, spec or test change. I did not approve anything.
- I did not run the line end to end and did not observe production. There is nothing deployed to observe.
{"model": "claude-opus-5-5"}
