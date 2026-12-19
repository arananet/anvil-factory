I updated `tests/test_state_invariants.py` for the owner's 2026-12-19 ruling. Its 39 tests pass, but the full project check still fails on 7 tests outside this order that also fail on the base commit.

**Project check:** `python -m unittest discover -s tests -p 'test_*.py'` → `Ran 925 tests ... FAILED (failures=6, errors=1, skipped=18)`. None of the failures is in the new file:
- **5 depend on the runner environment** (`test_autonomous_line.TestHumanGate` ×3, `test_governed_delivery.TestApprovalPolicy` ×2). They fail because `GITHUB_ACTIONS` and `GITHUB_ACTOR` are set; with those unset, both classes pass.
- **2 in `test_token_efficiency.WrapperEvidenceTests`** fail on the base commit too.

**What changed in the test file:**
- **Counterexample label:** the seed 11 entry `[start, deploy_fail, resume]` is now labelled `INV-11` instead of `R1.2`, and an illegal resume from `deploy_failed` is now reported as INV-11.
- **S12:** a counterexample id must match `^INV-\d+$` and be in the spec's catalog. A new test checks that the seed 11 entry carries INV-11.
- **S13:** now checks that the catalog holds INV-1 to INV-11. This S13 check was the one failure in the file at the start of this round.
- **S15:** a new class with 5 tests that call the real `phase_of`, `load_resume`, `record_approval`, `next_phase` and `TRANSITIONS`. They cover:
  - the refusal with no approval: exact message, run folder unchanged byte for byte;
  - the refusal when the approval is for run `r0`;
  - approve, then the run is `approved`, then resume is accepted;
  - a `deployed` run stays `deployed` even with a matching approval;
  - there is no `(deploy_failed, resume)` entry.
- **Shared setup:** I moved the setup used by the existing gate tests into a base class (`RunDirCase`) so the new class could reuse it without running those tests twice. No existing assertion changed.

**Counts:** 33 tests before, 39 now (6 added, none removed). The file passes with `ANVIL_WORK_ORDER_ID=wo-gh-58` set as well.

**Fail before the build:** the builder had already landed the code in an earlier round, so I ran the tests against the base commit's `anvil/line.py` and `anvil/pipeline.py` in a scratch copy: 43 errors. Most are missing names like `phase_of`. Checking only the base functions, the INV-11 sequence fails for the right reason: `('INV-11', '... resume {} from phase deploy_failed: illegal move accepted')`.

**Decisions for the owner:**
- **S15 wording:** the spec says an approval for run `r0` "gives the same refusal". The code raises the older "approval is for a different run" message first, which R1.3 and S4 keep. I made that test accept either message, as long as the run is refused and its folder is unchanged. If the owner means the new message is required there too, the check needs narrowing.
- **R6.1:** it asks for a fully passing suite, which the 7 failures above block on the CI runner. The owner still has to decide whether that counts as met.

The station write-up with the scenario-to-test map is in `runs/wo-gh-58/test-writer.output.md`.