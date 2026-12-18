# Builder report: wo-gh-58 (state invariants)

## What changed

| File | Change | Serves |
|---|---|---|
| `anvil/pipeline.py` | `STEP_STATUSES` (frozenset, 13 statuses) and `RAN_STATUSES` (all except `not_run`, `skipped`, `routed_out`). `Pipeline` and `load_pipeline` are unchanged. | R2.1, R2.3, INV-10, S10, S8 |
| `anvil/line.py` | `PHASES`, `EVENTS`, `TRANSITIONS` (each value `{"to", "guard"}`, guards are data that reference `APPROVABLE` / `APPROVABLE_WITH_OVERRIDE`, not copies of them), `RUN_EXIT_STATUSES`, `EXIT_CODE_BY_STATE`, `next_phase(phase, event)`, `phase_of(report, work_order_status=None, approval=None)`. | R1.1, R1.2, R1.4, R1.5, R1.6, S1, S2, S6 |
| `anvil/line.py` | `record_approval` and `load_resume` take their accept or refuse decision from `phase_of`, `TRANSITIONS` and the guards. Signatures, the approval record (`anvil/approval@1`) and every base error message are unchanged. `exit_code` reads `EXIT_CODE_BY_STATE`, and its values are unchanged. | R1.3, R1.4, INV-4 to INV-9, S3, S4, S5, S6, S7 |
| `tests/test_state_invariants.py` | Only `COUNTEREXAMPLES` was edited: it records the one counterexample (below), before any change to `anvil/`. | R4.1, S11, S12 |

No other file was touched by this station. `work_orders/wo-gh-58.json` and `runs/wo-gh-58/` were already modified by the line before this station ran. `anvil/runner.py` and `pyproject.toml` are unchanged, and dependencies are still `[]`.

## Counterexample (R4.1, R4.2)

- Id: `R1.2`. This is the label the test file allows for a table disagreement that breaks no catalog INV.
- Seed: `11`. Original length: 7.
- Minimal sequence: `[("start", {}), ("deploy_fail", {"deployment_status": "deploy_failed"}), ("resume", {})]`
- What broke: the base `load_resume` accepted a resume from `deploy_failed` with no approval on file, but R1.2 declares no `(deploy_failed, resume)` pair.
- Failing replay against the base code, recorded before the fix (`anvil/line.py` and `anvil/pipeline.py` identical to 13244db at that moment). Full output in `runs/wo-gh-58/evidence/counterexample-base-replay.txt`:
  - `check_sequence(minimal, api=False)` -> `('R1.2', 'event 2 resume {} from phase deploy_failed: illegal move accepted')`
  - `python -m unittest tests.test_state_invariants.ShrinkTests.test_s11_replay_every_recorded_counterexample` -> `FAILED (errors=1)` (`module 'anvil.line' has no attribute 'next_phase'`)
- Fix: the fix is in `anvil/line.py`, which is in the write set, so no `expectedFailure` was needed (R4.4 does not apply). `load_resume` now refuses a `deploy_failed` run that has no approval for this run, with the new message: "the run's deploy failed and no human approval is recorded for this run; run anvil approve first, or run the line again". After `anvil approve`, the run is in phase `approved` and resumes as before. The replay test now passes.
- No other counterexample was found. Seeds used: `SEEDS = (11, 23, 37, 41, 132, 67, 79, 97)`, with 50 lifecycle sequences per seed and 3 scripted runs per seed.

## Decisions an owner or reviewer should check

1. **This is a behaviour change, against R1.3's "behaviour as at base".** A failed deploy whose report reads verdict `approved`, `exit_status` `completed`, gate open, could be resumed with no approval before. Now it needs one. This is the counterexample fix. R1.2 says the pair is illegal, while R1.3 says behaviour is kept, and I followed R1.2. If the owner would rather keep the old move, the alternative is to add `("deploy_failed", "resume")` to R1.2 and `TRANSITIONS` and drop the refusal.
2. **`phase_of` ordering differs from R1.5's literal order.** An approval that binds the report's run is checked before `deploy_failed`, as the test-writer noted. Otherwise R1.2's `deploy_failed -> approve -> approved -> resume` path could never be taken. A `deployed` run (any status other than `deploy_failed`) still outranks an approval.
3. **`RUN_EXIT_STATUSES` is a literal in `anvil/line.py`, not imported from the runner.** `anvil/runner.py` imports `anvil.line` at module level, so importing back would be circular, and the runner may not be edited (R6.2). S1 pins the two tuples equal.
4. **The `finished -> resume` guard admits a missing `exit_status` and a missing `human_required` (as `None`).** Base `load_resume` accepted reports written before continuous-run-accounting, and this keeps that.
5. **Approval binding (INV-4) also checks `work_order_id`.** `phase_of` checks it only when the report carries `work_order_id`. `load_resume` always checks it against the requested id, as the base code did.

## Verification (final tree)

- `python -m unittest tests.test_state_invariants -v` -> `Ran 33 tests ... OK (skipped=1)`. The skipped test is the S14 write-set check, which needs `ANVIL_WORK_ORDER_ID`. Log: `runs/wo-gh-58/evidence/state-invariants-focused.log`
- `ANVIL_WORK_ORDER_ID=wo-gh-58 python -m unittest tests.test_state_invariants.SuiteTests` -> `OK` (S13, S14 including the write-set check).
- `python -m unittest discover -s tests -p 'test_*.py'` -> `Ran 919 tests`, `FAILED (failures=6, errors=1, skipped=18)`. Summary: `runs/wo-gh-58/evidence/full-suite-summary.txt`. **The project check is not green.** These 7 failures were there before this order and are not caused by this change:
  - `test_autonomous_line` TestHumanGate x3 and `test_governed_delivery` TestApprovalPolicy x2: this runner has `GITHUB_ACTIONS=true` and `GITHUB_ACTOR` set, so `--by ana` is refused as "does not match the authenticated GitHub actor". With `env -u GITHUB_ACTIONS -u GITHUB_ACTOR python -m unittest tests.test_autonomous_line tests.test_governed_delivery` the result is `Ran 32 tests ... OK` on the final tree.
  - `test_token_efficiency` WrapperEvidenceTests x2: they cover the station wrapper and do not touch line or pipeline.
  - On a detached worktree of base 13244db, the same three modules give `FAILED (failures=6, errors=1)`, the identical set. The test-writer's pre-change run reported the same 7.
- Exercised the way an operator would, using `anvil.cli.main` on a temporary project with `GITHUB_ACTIONS` unset:
  - resume of an unapproved failed deploy -> `Cannot resume: the run's deploy failed and no human approval ...` (exit 2)
  - `approve --by ana` -> `Approved run r1` (exit 0), after which `phase_of` gives `approved` and `load_resume` accepts it
  - approve `budget_exceeded` -> the base message (exit 1)
  - approve `rejected` without `--override` -> the base "needs --override" message (exit 1); with `--override` -> `Approved ... (override)` (exit 0)

## Open or unverified

- The full suite is red because of the 7 environment and pre-existing failures above. This station did not fix them, because they are outside the write set.
- Decisions 1 and 2 above need the owner's confirmation. The spec contradicts itself on these two points (R1.2 vs R1.3 and R1.5).
- Quality Charter and visual verification: not applicable. This order has no visual output, so no comparison file was produced.
{"model": "claude-opus-5-5"}
