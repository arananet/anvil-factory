I've applied the owner's 2026-12-19 ruling (Option 1) to `.openspec/specs/state-invariants/spec.md`. No tests were run, because this station only edits the spec.

**Changed ids**
- **INV-11 (new):** `load_resume` refuses a run whose `deployment_status` is `deploy_failed` unless an approval for that same run is recorded. After that approval the run is in phase `approved` and resumes from there. `TRANSITIONS` has no `(deploy_failed, resume)` entry. The Invariants footer now says INV-1 to INV-11, and the next free id is INV-12.
- **R1.2:** the `resume` entry now states that there is no resume from `deploy_failed`, citing INV-11.
- **R1.3:** names the one exception to "behaviour and messages as at base": the refusal, with its exact new message ("the run's deploy failed and no human approval is recorded for this run; run anvil approve first, or run the line again").
- **R1.5:** `phase_of` now applies its rules in an explicit order: filed, intake_stopped, deployed, then a binding approval, then deploy_failed, running, finished. So an approval for the run outranks `deploy_failed`, and `deployed` still outranks an approval.
- **R3.3 and S7:** the per-event checks now cover INV-11 as well as INV-4 to INV-9.
- **R4.1:** a counterexample entry must carry a catalog INV id, never a requirement id like `R1.2`. If a broken transition rule has no INV yet, the rule is added to the catalog with the next free id.
- **S12:** the INV-only check is back: every `COUNTEREXAMPLES` id must match `^INV-\d+$` and appear in the catalog. The seed 11 entry `[start, deploy_fail, resume]` is labelled `INV-11`.
- **S14 and the allowed write set:** the allow-list is now `runs/` plus `status/`, the line's generated status pages.
- **S15 (new):** a `deploy_failed` run with no approval, or with an approval for another run, is refused with the exact message and its run directory is left byte-identical. After `record_approval` it is `approved` and resumes, and a `deployed` run with an approval is still `deployed`.

**Follow-up for the builder (within the write set):** in `tests/test_state_invariants.py`, relabel the `COUNTEREXAMPLES` entry from `R1.2` to `INV-11`, and change the S12 test's id pattern back to `^INV-\d+$`. Also cite INV-11 and S15 in a test so that S13 passes.

**Still open for the owner:**
- R6.1 requires the full suite to pass, and on the CI runner it doesn't. All three reviewers confirmed the 7 failing tests also fail on the base commit and are outside this change. 5 of them only fail because `GITHUB_ACTIONS`/`GITHUB_ACTOR` are set on the runner, and the other 2 (`test_token_efficiency` WrapperEvidenceTests) fail on base too. The order doesn't say whether that counts as meeting R6.1.
- The architecture reviewer suggested a follow-up order to make `anvil/runner.py` use `EXIT_STATUSES` and `STEP_STATUSES` from the new tables, instead of keeping its own copies. That is out of scope here.
{"model": "claude-opus-5-5"}
