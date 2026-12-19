I couldn't fix this attempt: the 7 failing scenarios need changes to `anvil/runner.py`, which this order isn't allowed to touch. I made no code changes, only rewrote the report at `runs/wo-gh-57/builder.output.md`. The checks gate will fail again for the same reason.

**Why it's blocked:** S4, S5, S6, S7, S8, S13 and S14 all test behaviour that only the runner can produce:
- stopping a run at intake when a project has no verify block or waiver;
- running the verify step after the checks gate;
- writing a `verification_surface` record into `report.json`.

The write set doesn't include `anvil/runner.py`. Amendment 2 added only `anvil.yaml`, and both amendments say "No other protected paths." The only ways the runner calls into the allowed files are pipeline ordering, the preview step and the packet-text helpers. Hiding the checks inside one of those would make the tests pass on paper, but it bends the write set and the module boundaries, so I didn't do it. The project's practices (`brain/practices.md:151`) say a filing that doesn't cover the files the work needs goes back to the owner, not around them. I didn't edit, skip or delete any test.

**Check results on the current tree:**
- **Full suite:** `Ran 911 tests — FAILED (failures=12, errors=2, skipped=18)`. That's 14 problems: the 7 scenarios above, plus 7 older failures from before this order in `test_autonomous_line`, `test_governed_delivery` and `test_token_efficiency`.
- **No regressions:** no test that passed before this order now fails.
- **Still passing:** everything built in attempt 1 still passes its own scenarios: config parsing, the verify step at unit level, scaffold waivers and the root `anvil.yaml` waiver.

**Decision needed before attempt 3**, which will fail the same way otherwise:
1. **Add `anvil/runner.py` to the write set, for the call sites only.** The wiring is already planned out in the report: the intake stop, the verify step after the checks gate, and the report field.
2. **Or narrow this order** to what's built, and move the 7 run-path scenarios to a follow-up order that does include `runner.py`.

Nothing is committed.