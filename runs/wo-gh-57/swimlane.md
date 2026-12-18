# Swimlane

Routing: 5 reviewers (reduced panel, 1 routed out)

**Exit status**: no_progress (builder attempt 2 changed no file outside runs/ after the loopback from checks-gate, so the checks-gate loopback was not answered; no checks gate and no reviewer was dispatched for attempt 2)

**Cost**: No measured steps (5 executed steps)

| Station | Status | Duration ms | Artifacts | Cost |
|---|---|---|---|---|
| intake | executed | 18871.131 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/runs/wo-gh-57/intake.output.md | null |
| spec-writer | executed | 188145.778 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/runs/wo-gh-57/spec-writer.output.md | null |
| test-writer | executed | 464592.29 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/runs/wo-gh-57/test-writer.output.md | null |
| builder | executed | 246735.104 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/runs/wo-gh-57/builder.output.md | null |
| checks-gate | failed | 95474.333 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/runs/wo-gh-57/checks-gate.pre-review.output.md | null |
| loopback | loopback | 0.0 | - | null |
| builder | executed | 169561.624 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/runs/wo-gh-57/builder.output.md | null |
| reviewer-spec | not_run | 0 | - | null |
| reviewer-security | not_run | 0 | - | null |
| reviewer-tests | not_run | 0 | - | null |
| reviewer-architecture | not_run | 0 | - | null |
| reviewer-design | not_run | 0 | - | null |
| reviewer-ux | not_run | 0 | - | null |
| approver | not_run | 0 | - | null |
| triage-human | not_run | 0 | - | null |
| deployer | not_run | 0 | - | null |
| observer | not_run | 0 | - | null |

## Decision

- Approver: The run ended (no_progress) before the approver step, so no reviews were aggregated into a verdict.
- Human gate: The run stopped with no_progress because another attempt could not change the outcome, so the human gate stays closed until a human decides.
