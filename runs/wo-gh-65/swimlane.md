# Swimlane

Routing: 5 reviewers (reduced panel, 1 routed out)

**Exit status**: completed (run completed with verdict approved)

**Cost**: No measured steps (11 executed steps)

| Station | Status | Duration ms | Artifacts | Cost |
|---|---|---|---|---|
| intake | executed | 11619.603 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/intake.output.md | null |
| spec-writer | executed | 24639.029 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/spec-writer.output.md | null |
| test-writer | executed | 214310.514 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/test-writer.output.md | null |
| builder | executed | 169352.666 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/builder.output.md | null |
| checks-gate | failed | 119668.864 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/checks-gate.pre-review.output.md | null |
| loopback | loopback | 0.0 | - | null |
| builder | executed | 196181.415 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/builder.output.md | null |
| checks-gate | passed | 127826.351 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/checks-gate.pre-review.output.md | null |
| reviewer-spec | executed | 40945.373 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/reviewer-spec.output.md | null |
| reviewer-security | executed | 28261.192 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/reviewer-security.output.md | null |
| reviewer-tests | executed | 205400.16 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/reviewer-tests.output.md | null |
| reviewer-architecture | executed | 32725.625 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/reviewer-architecture.output.md | null |
| reviewer-design | executed | 15731.573 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/reviewer-design.output.md | null |
| reviewer-ux | routed_out | 1.26 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/reviewer-ux.packet.md | null |
| approver | completed | 0.078 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/report.json | null |
| triage-human | completed | 0.035 | - | null |
| deployer | packet_ready | 0.852 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/deployer.packet.md | null |
| observer | executed | 45562.668 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-65/runs/wo-gh-65/observer.output.md | null |

## Decision

- Approver: All counted reviews passed. (Expected 5 reviews after routing.)
- Human gate: Verdict approved and no risk hints matched (scanned: auth, payments, data-deletion, production-deploy, secrets, publishing), so no human is required.
