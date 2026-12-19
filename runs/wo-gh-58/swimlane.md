# Swimlane

Routing: 5 reviewers (reduced panel, 1 routed out)

**Exit status**: completed (run completed with verdict approved)

**Cost**: No measured steps (12 executed steps)

| Station | Status | Duration ms | Artifacts | Cost |
|---|---|---|---|---|
| intake | executed | 5529.59 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/intake.output.md | null |
| spec-writer | executed | 59488.924 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/spec-writer.output.md | null |
| test-writer | executed | 210432.918 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/test-writer.output.md | null |
| builder | executed | 167050.489 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/builder.output.md | null |
| checks-gate | passed | 85283.278 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/checks-gate.pre-review.output.md | null |
| reviewer-spec | executed | 43401.884 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-spec.output.md | null |
| reviewer-security | executed | 44752.252 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-security.output.md | null |
| reviewer-tests | executed | 225824.271 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-tests.output.md | null |
| reviewer-architecture | executed | 41299.601 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-architecture.output.md | null |
| reviewer-design | executed | 25122.788 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-design.output.md | null |
| reviewer-ux | routed_out | 1.073 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-ux.packet.md | null |
| approver | completed | 0.046 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/report.json | null |
| approver | loopback | 0.0 | - | null |
| builder | executed | 222006.622 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/builder.output.md | null |
| checks-gate | passed | 85252.125 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/checks-gate.pre-review.output.md | null |
| reviewer-spec | carried | 0.563 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-spec.review.json | null |
| reviewer-security | carried | 0.49 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-security.review.json | null |
| reviewer-tests | executed | 124507.45 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-tests.output.md | null |
| reviewer-architecture | carried | 0.556 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-architecture.review.json | null |
| reviewer-design | carried | 10.312 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-design.review.json | null |
| reviewer-ux | routed_out | 1.186 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/reviewer-ux.packet.md | null |
| approver | completed | 0.05 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/report.json | null |
| triage-human | completed | 0.023 | - | null |
| deployer | packet_ready | 0.742 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/deployer.packet.md | null |
| observer | executed | 40396.802 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/observer.output.md | null |

## Decision

- Approver: All counted reviews passed. (Expected 5 reviews after routing.)
- Human gate: Verdict approved and no risk hints matched (scanned: auth, payments, data-deletion, production-deploy, secrets, publishing), so no human is required.
