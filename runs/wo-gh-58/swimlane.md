# Swimlane

**Status**: waiting for information

Routing: 5 reviewers (reduced panel, 1 routed out)

**Exit status**: intake_stopped (intake outcome waiting_info: Spec conflict (P-14): this order requires Hypothesis for the property tests. Several earlier orders on this project pin 'Python standard library only': station-timeout spec line 44, governed-delivery line 30, autonomous-line line 34 and runtime-selection line 28. pyproject.toml declares `dependencies = []`, and the checks gate runs only `python -m unittest discover -s tests -p 'test_*.py'`, with no install step for Hypothesis. Which should apply: (a) allow Hypothesis as a test-only exception, written into the spec and a decision record, with the dependency declaration (for example an optional `test` extra in pyproject.toml) and the CI/checks install step that makes the gate run it, or (b) stay stdlib-only and generate sequences with a seeded generator in unittest?; Write set (P-15): `tests/` and `anvil.json` are protected paths, and this order writes new property tests under `tests/`. Please list the full authorized write set: the new test file names, whether any existing tests may be changed, and whether `anvil.json` (the checks command) or `.github/workflows/` may change to install Hypothesis. Earlier orders (for example issue-43) listed an 'AUTHORISED SURFACE' block, and this filing has none.; Code changes are open-ended: 'counterexample recorded before any fix' suggests runner or state code may be fixed in this same run. Should this run only write the catalog, the transition table and the property tests, recording counterexamples as expected failures or findings with fixes filed as follow-up orders? Or is it allowed to fix runner code, and if so, which modules (for example anvil/runner.py, the status/lifecycle module)?; Where should the allowed transitions live as data: a new anvil/ module, a JSON or YAML file, or inside the spec? And must existing runner code be refactored to read that single declaration, or is it only a reference checked by the tests?; 'Consumer specs that touch stateful behaviour must name their invariants.' Should this run go back and edit existing specs (status-lifecycle-stages, continuous-run-accounting, intake-outcomes, bounded-supervisor and others)? Or does it only set the rule for future specs, enforced by station guidance or a check? If existing specs are in scope, which ones?; Run limits: which token cap applies, and is it the standing anvil.yaml configuration unchanged? Which literals are required in the builder report (spec path, invariant IDs, suite result line)?)

**Cost**: No measured steps (1 executed steps)

| Station | Status | Duration ms | Artifacts | Cost |
|---|---|---|---|---|
| intake | executed | 24600.233 | /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-58/runs/wo-gh-58/intake.output.md | null |
| spec-writer | not_run | 0 | - | null |
| test-writer | not_run | 0 | - | null |
| builder | not_run | 0 | - | null |
| checks-gate | not_run | 0 | - | null |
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

- Approver: The run ended (intake_stopped) before the approver step, so no reviews were aggregated into a verdict.
- Human gate: No approver verdict was produced by this pipeline and no risk hints matched (scanned: auth, payments, data-deletion, production-deploy, secrets, publishing), so no human is required.
