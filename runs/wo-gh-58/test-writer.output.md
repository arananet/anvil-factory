I wrote `tests/test_state_invariants.py`: 33 test methods covering S1 to S14. As required before the build, the new R1/R2 tests fail because the code doesn't exist yet. The generated sequences also turned up one real disagreement between the base code and the spec's transition table, which needs your call.

**Project check:** `python -m unittest discover -s tests -p 'test_*.py'`
- **Before my change:** `Ran 886 tests`, `FAILED (failures=6, errors=1, skipped=17)`. The 7 failures were already there: `test_autonomous_line` TestHumanGate ×3, `test_governed_delivery` TestApprovalPolicy ×2 and `test_token_efficiency` WrapperEvidenceTests ×2.
- **After:** `Ran 919 tests`, `FAILED (failures=6, errors=38, skipped=18)`. The same 7 old failures, plus 37 errors from the new file.
- **Why the new tests fail:** every one of the 37 errors is an `AttributeError` for something the build has to add: `PHASES`, `TRANSITIONS`, `next_phase`, `phase_of` and `EXIT_CODE_BY_STATE` in `anvil/line.py`, and `STEP_STATUSES` in `anvil/pipeline.py`.
- **Tests that pass now, and why:** S3–S5, the S6 exit-code cases, the S10 pipeline order, S11–S13 and parts of S7/S14. They pin behaviour that must stay unchanged (R1.3, R1.4, R2.3) or check the generator and shrinker themselves. No existing test was edited, skipped or deleted.
- **Can a build pass?** I applied a throwaway implementation in memory (no file changed) and all 33 passed, so the tests ask for nothing impossible.

**Scenario → test** (each docstring names its S and INV ids)
- **S1:** the `TableTests.test_s1_*` tests (5). They check the phases, the table equal to R1.2, the guards' exit statuses equal to `EXIT_STATUSES`, `teleport` raising, and `next_phase` on every pair.
- **S2:** `PhaseOfTests.test_s2_*` (3)
- **S3, S4, S5:** `GateTests.test_s3_*`, `test_s4_*` (×2), `test_s5_*`
- **S6:** `ExitCodeTests.test_s6_*` (3): the base cases, the shape of the exit-code table, and agreement on every generated state.
- **S7:** `LifecyclePropertyTests`. Generation is deterministic; each seed gives 50 sequences of length 1–12, at least a third with an illegal move. `test_s7_lifecycle_sequences_hold_inv4_to_inv9` compares the real `record_approval`, `load_resume`, `exit_code`, `phase_of` and `next_phase` with an oracle in the test file that restates R1.2. When a sequence fails, it shrinks it and prints the minimal sequence.
- **S8, S9:** `RunPropertyTests`. There are 8 seeds × 3 scripted runs through `run_pipeline`; I checked that the seeds cover all 10 outcome kinds. Plus a builder budget death (S8) and classification frozen after filing (S9).
- **S10:** `VocabularyTests` (2)
- **S11, S12:** `ShrinkTests`: the shrinker reduces the spec's example to `[approve, deploy_fail]`, the `COUNTEREXAMPLES` replay, and the record and `expectedFailure` rules.
- **S13, S14:** `SuiteTests`. The write-set check skips unless `ANVIL_WORK_ORDER_ID=wo-gh-58`; with it set, it passes.
- **Seeds:** `SEEDS = (11, 23, 37, 41, 132, 67, 79, 97)`. 132 replaced 53, which left station timeouts out of the run plans.

**Counterexample found in the base code (for the builder and owner)**
- Minimal sequence: `[("start", {}), ("deploy_fail", {"deployment_status": "deploy_failed"}), ("resume", {})]`, from seed 11, original length 7.
- What breaks: the base `load_resume` accepts a resume from `deploy_failed` with no approval, but R1.2 has no `(deploy_failed, resume)` entry.
- It breaks no INV in the catalog, so I let `COUNTEREXAMPLES` entries carry `R1.2` or `R1.5` as well as `INV-n`. The owner either names an INV-11 for it or adds the move to R1.2.
- The run invariants INV-1, INV-2, INV-3 and INV-10 found no counterexample on the base code, once the step-status list exists.

**Choices I made where the spec is silent (stated at the top of the test file)**
1. **Names the spec doesn't give.** `next_phase(phase, event)` is the lookup S1 uses. Guards sit in `GUARDS[(phase, event)]`, or each `TRANSITIONS` value can be `{"to", "guard"}`. A guard lists the exit statuses it names under the key `"exit_status"`. The spec gives no shape for `EXIT_CODE_BY_STATE`, so the test only checks that its codes are exactly 0, 1, 3, 4. The real `exit_code` is compared with a restatement of the base logic.
2. **The spec contradicts itself on approving after a failed deploy.** R1.2 says approving a `deploy_failed` run reaches `approved`, but the order R1.5 gives means `phase_of` would still return `deploy_failed`. The tests follow R1.2.
3. **Resuming from `finished` while an old approval is on file.** I added a guard: this is refused, because the base code refuses it (S4) and R1.3 keeps that behaviour.
4. **How the test models a resume.** A successful resume moves the approval into `report.decision.human_gate.approval` and removes the file. The real runner keeps the file.
5. **The write-set check allows `status/`.** Besides `runs/`, it accepts `status/`, which the runner regenerates and the line commits on every run (commits `79b7fbe`, `adbdd81`). S14 as written lists only `runs/`.

**Not covered:** S12's report contents and S14's "full suite passes" are statements about the builder's report and the final run, so no test can check them from inside the suite.

**Files changed:** only `tests/test_state_invariants.py` (new).
{"model": "claude-opus-5-5"}
