# Builder report: wo-gh-58 (state invariants), round after the owner ruling of 2026-12-19

The R1/R2 code landed in the previous builder round (diff vs base 13244db: `anvil/line.py`, `anvil/pipeline.py`). The spec writer and test writer already applied the ruling (INV-11, R1.3, R1.5, S12, S14, S15) and relabelled the counterexample. This round makes one code change and refreshes the evidence.

## What changed this round

| File | Change | Serves |
|---|---|---|
| `anvil/line.py` `load_resume` | Before this round, every `deploy_failed` run with no binding approval got the new INV-11 message, including runs that base already refused with a different message (for example verdict `rejected`). Now the new message goes only to the run base accepted, meaning one the `(finished, resume)` guard admits. Any other failed deploy falls through to its base refusal message. The decision is unchanged: every `deploy_failed` resume without a binding approval is refused. | R1.3 ("every other message stays as at the base ref"), INV-11, S15 |
| `anvil/line.py` comments | The module comment cites INV-1 to INV-11. The `phase_of` docstring cites the owner ruling, INV-11 and INV-7 for the R1.5 order. | R1.5, R5.1 |

I did not touch the test file, spec or work order. `pipeline.py`, `runner.py` and `pyproject.toml` are unchanged (dependencies `[]`).

## Counterexample (R4.1, R4.2, S12)

- `COUNTEREXAMPLES` holds one entry: `("INV-11", 11, 7, [("start", {}), ("deploy_fail", {"deployment_status": "deploy_failed"}), ("resume", {})], ...)`.
- The base-ref failing replay was recorded before the fix in the earlier round: `runs/wo-gh-58/evidence/counterexample-base-replay.txt`. The base `check_sequence(minimal, api=False)` returned `event 2 resume {} from phase deploy_failed: illegal move accepted`. The id was relabelled R1.2 → INV-11, and the behaviour is the same.
- No other counterexample was found with `SEEDS = (11, 23, 37, 41, 132, 67, 79, 97)`.

## Verification (final tree)

- `python -m unittest tests.test_state_invariants -v` → `Ran 39 tests ... OK (skipped=1)`. The skip is the S14 write-set test, which needs `ANVIL_WORK_ORDER_ID`. Log: `runs/wo-gh-58/evidence/state-invariants-focused.log`.
- `ANVIL_WORK_ORDER_ID=wo-gh-58 python -m unittest tests.test_state_invariants` → `Ran 39 tests ... OK`.
- Base comparison of the message change: I called `load_resume` on 36 `deploy_failed` reports (verdict × exit_status × human_required, no approval) against a detached base worktree (13244db) and against this tree. Exactly 4 cases differ. They are the ones base accepted (verdict `approved`, exit `completed`/absent, human_required `False`/absent), and they are now refused with the INV-11 message. All other 32 return the base message word for word.
- `python -m unittest discover -s tests -p 'test_*.py'` → `Ran 925 tests ... FAILED (failures=6, errors=1, skipped=18)`. Summary: `runs/wo-gh-58/evidence/full-suite-summary.txt`. **The project check is not green.** The 7 failures are the same set that fails on base 13244db, and every reviewer confirmed it:
  - `test_autonomous_line.TestHumanGate` ×3 and `test_governed_delivery.TestApprovalPolicy` ×2. They fail because this runner sets `GITHUB_ACTIONS`/`GITHUB_ACTOR`. `env -u GITHUB_ACTIONS -u GITHUB_ACTOR python -m unittest tests.test_autonomous_line tests.test_governed_delivery` → `OK`.
  - `test_token_efficiency.WrapperEvidenceTests` ×2. They fail on base too and do not touch line or pipeline.
- Exercised through `anvil.cli.main` on a temp project, with the GitHub env unset:
  - Resume of a `deploy_failed` run with verdict `approved` → `Cannot resume: the run's deploy failed and no human approval is recorded for this run; ...` (exit 2).
  - The same with verdict `rejected` → the base message `the run's verdict is rejected and no human approval is recorded; nothing to resume` (exit 2).
  - `approve --by ana` → `Approved run r1 of wo-x by ana` (exit 0). After that, `load_resume` accepts with approval `run_id` `r1`.

## Open or unverified

- **R6.1 / S14 "the full suite passes"** is not met on this runner, because of the 7 failures above that were already there before this order. They are outside the write set, and the owner has not ruled on whether they count.
- **S15, approval for `r0`:** the spec says this case "gives the same refusal". The code raises ValueError, and the run dir is untouched. The message is the base "the recorded approval is for a different run of this work order", which R1.3 and S4 keep. The test accepts either message. If the owner wants the INV-11 message there, the check order in `load_resume` and the test regex both need to change.
- **`human_required` guard `(False, None)`:** this is stricter than base, which only checked truthiness. A non-boolean falsy value such as `0` was accepted at base and is refused now. The runner writes booleans, so I left it alone. The security reviewer flagged it as a tightening, not a problem.
- **Follow-up, out of scope:** `anvil/runner.py` should use `RUN_EXIT_STATUSES` and `STEP_STATUSES` instead of its own literals (architecture reviewer).
- Quality Charter: not applicable, because this order has no visual output. No comparison file was produced.
{"model": "claude-opus-5-5"}
