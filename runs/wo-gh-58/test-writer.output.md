# Test writer: wo-gh-58 (state invariants), round after the owner ruling of 2026-12-19

I updated `tests/test_state_invariants.py` to match the amended spec (INV-11, R1.3, R1.5, S12, S14, S15). No other test file was touched.

## Changes
- `COUNTEREXAMPLES`: the seed 11 entry `[start, deploy_fail, resume]` is now labelled `INV-11` instead of `R1.2`.
- `phase_violation_label`: an illegal `resume` from `deploy_failed` is labelled `INV-11`.
- S12: the id check is back to `^INV-\d+$`, and the id must also appear in the spec's catalog (new helper `catalog_ids()`). A new test `test_s12_seed_11_deploy_failed_resume_carries_inv11` checks the seed 11 entry carries INV-11.
- S13: the catalog must now contain INV-1 to INV-11. It is checked as a subset, so a later INV-12 does not break this test.
- S7: the docstring and the scenario map now cite INV-11.
- S15: new class `DeployFailedResumeTests`, which calls the real `phase_of`, `load_resume`, `record_approval`, `next_phase` and `TRANSITIONS`.
- I moved the GateTests setup into a shared base class, `RunDirCase`. No assertion changed, and the GateTests methods are unchanged.

## Scenario to test map
| Scenario | Tests |
|---|---|
| S1 | `TableTests.test_s1_*` (5) |
| S2 | `PhaseOfTests.test_s2_*` (3) |
| S3 | `GateTests.test_s3_budget_exceeded_is_not_approvable_and_writes_nothing` |
| S4 | `GateTests.test_s4_*` (2) |
| S5 | `GateTests.test_s5_deployed_run_refuses_approve_and_resume` |
| S6 | `ExitCodeTests.test_s6_*` (3) |
| S7 | `LifecyclePropertyTests.test_s7_*` (3, INV-4 to INV-9 and INV-11) |
| S8 | `RunPropertyTests.test_s8_*` (3) |
| S9 | `RunPropertyTests.test_s9_classification_frozen_after_filing` |
| S10 | `VocabularyTests.test_s10_*` (2) |
| S11 | `ShrinkTests.test_s11_*` (2) |
| S12 | `ShrinkTests.test_s12_*` (3, including the new seed 11 INV-11 test) |
| S13 | `SuiteTests.test_s13_every_catalog_invariant_is_named_by_a_test` |
| S14 | `SuiteTests.test_s14_*` (4; the write-set test skips unless `ANVIL_WORK_ORDER_ID=wo-gh-58`) |
| S15 | `DeployFailedResumeTests.test_s15_*` (5): refusal with no approval (exact message, run dir byte-identical); refusal with an approval for `r0`; `record_approval`, then phase `approved`, then resume accepted; `deployed` outranks a binding approval; no `(deploy_failed, resume)` entry |

## Counts
- Baseline in this file: 33 tests, with S13 failing on the new INV-11 catalog entry.
- Now: 39 tests. 6 added (5 for S15, 1 for S12), 0 removed, 0 skipped beyond the scoped S14 test.
- Focused: `python -m unittest tests.test_state_invariants` gives `Ran 39 tests ... OK (skipped=1)`. With `ANVIL_WORK_ORDER_ID=wo-gh-58` it gives `Ran 39 tests ... OK`.

## Fail before the build
The builder already landed the R1 code in an earlier round, so I ran the new tests against the base ref's `anvil/line.py` and `anvil/pipeline.py` (13244db) in a scratch copy:
- Result: `FAILED (errors=43, skipped=1)`. All 5 S15 tests and the S11 replay of the INV-11 entry error at base.
- To show the behaviour fails at base, not just a missing name, I ran `check_sequence(seq, api=False)` on the INV-11 sequence. It checks only the base functions and returns `('INV-11', 'event 2 resume {} from phase deploy_failed: illegal move accepted')`. At base, `load_resume` accepts that resume, and INV-11 forbids it.

## Project check
`python -m unittest discover -s tests -p 'test_*.py'` gives `Ran 925 tests ... FAILED (failures=6, errors=1, skipped=18)`. Full log: `/tmp/wo58full.log`.
- None of the 7 failures is in `test_state_invariants`. They are the ones the reviewers already found failing on the base commit:
  - 5 depend on the runner environment: `test_autonomous_line.TestHumanGate` (3) and `test_governed_delivery.TestApprovalPolicy` (2). With `GITHUB_ACTIONS` and `GITHUB_ACTOR` unset, both classes pass (`OK`).
  - 2 are in `test_token_efficiency.WrapperEvidenceTests` and fail on base too.

## Open points
- S15 says an approval file for `r0` "gives the same refusal". The current code raises the base-ref message "approval is for a different run" first, and R1.3 and S4 keep that message. The test accepts either message, but requires a ValueError and a byte-identical run dir. If the owner wants the INV-11 message there too, the regex in `test_s15_deploy_failed_with_approval_for_another_run_is_refused_inv4_inv11` should be narrowed.
- R6.1 asks for a fully passing suite. The 7 base-ref failures above still block that on the CI runner, and the owner has not ruled on it.
{"model": "claude-opus-5-5"}
