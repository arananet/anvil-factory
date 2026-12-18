My verdict is **changes_requested**. The tests themselves are real, mapped to the spec and passing. What's blocking is one mapping issue that depends on the owner ruling reviewer-spec already raised. The review is in `runs/wo-gh-58/reviewer-tests.review.json`.

**What I re-ran on the final tree:**
- **New test file:** `tests/test_state_invariants.py` gives 33 tests, OK, with 1 skipped (the S14 write-set check). With `ANVIL_WORK_ORDER_ID=wo-gh-58` set, all 33 pass with nothing skipped.
- **Full project check:** 919 tests, `FAILED (failures=6, errors=1, skipped=18)`. These are the same 7 failures that were there before this order: 3 in `test_autonomous_line`, 2 in `test_governed_delivery` and 2 in `test_token_efficiency`. The first two modules pass when `GITHUB_ACTIONS` and `GITHUB_ACTOR` are unset. Strictly, spec R6.1 ("the full suite passes") is not met, but the cause is the runner environment, not this change.
- **Test count:** 886 before, plus 33 new, gives 919. No existing test file was modified or deleted. The only edit to the new file after the test-writer is the builder filling in `COUNTEREXAMPLES`, which the spec requires.

**Can the tests fail?** I broke a full copy of the tree on purpose six ways, and five were caught:
- allowing a resume from `deploy_failed`
- adding `budget_exceeded` to `APPROVABLE`
- dropping the override guard
- removing a status from `STEP_STATUSES`
- changing one exit code

The sixth, removing the "approval is for this run" guard on resuming an approved run, failed nothing. That guard is redundant, because approval binding is checked elsewhere and S4 and S7 still cover INV-4. I've recorded it only as a nit.

**What blocks:**
- **Counterexample label:** the one recorded counterexample is labelled `R1.2` instead of an invariant id. The well-formedness check at `tests/test_state_invariants.py:896` was loosened to accept requirement ids, which goes further than spec R4.1 allows. I agree no current invariant fits this case.
- **Owner ruling:** the fix depends on the call reviewer-spec already put to the owner. If resuming a failed deploy without approval stays illegal, add it to the catalog as INV-11, relabel the entry and restore the INV-only check. If the owner makes the move legal, the entry and the new refusal both go.

**Not blocking:**
- The recorded failing replay against the base code fails because a function is missing, not on the invariant itself. The same evidence file still shows the illegal move being accepted at base, so the counterexample stands.
- The S14 write-set check runs only when the order id is set. It also accepts `status/` as well as `runs/`, which goes beyond what the spec lists. Whether that's allowed is part of the same owner question.
{"model": "claude-opus-5-5"}
