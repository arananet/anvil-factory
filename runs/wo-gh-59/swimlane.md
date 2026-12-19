# Swimlane

Routing: 5 reviewers (reduced panel, 1 routed out)

**Exit status**: runtime_refused (the model runtime refused station reviewer-security: insufficient billing balance (HTTP 402); no later station was called)

**Cost**: No measured steps (5 executed steps)

| Station | Status | Duration ms | Artifacts | Cost |
|---|---|---|---|---|
| intake | executed | 18064.417 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-59/runs/wo-gh-59/intake.output.md | null |
| spec-writer | executed | 86714.353 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-59/runs/wo-gh-59/spec-writer.output.md | null |
| test-writer | executed | 277087.815 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-59/runs/wo-gh-59/test-writer.output.md | null |
| builder | executed | 241965.514 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-59/runs/wo-gh-59/builder.output.md | null |
| checks-gate | passed | 106934.604 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-59/runs/wo-gh-59/checks-gate.pre-review.output.md | null |
| reviewer-spec | executed | 157940.574 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-59/runs/wo-gh-59/reviewer-spec.output.md | null |
| reviewer-security | failed | 36024.616 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-59/runs/wo-gh-59/reviewer-security.packet.md | null |
| reviewer-tests | not_run | 0 | - | null |
| reviewer-architecture | not_run | 0 | - | null |
| reviewer-design | not_run | 0 | - | null |
| reviewer-ux | not_run | 0 | - | null |
| approver | not_run | 0 | - | null |
| triage-human | not_run | 0 | - | null |
| deployer | not_run | 0 | - | null |
| observer | not_run | 0 | - | null |

## Decision

- Approver: The run ended (runtime_refused) before the approver step, so no reviews were aggregated into a verdict.
- Human gate: No approver verdict was produced by this pipeline and no risk hints matched (scanned: auth, payments, data-deletion, production-deploy, secrets, publishing), so no human is required.
