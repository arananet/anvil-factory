Nothing was released for wo-gh-59, so there was no live change to watch. The deployer stopped at `packet_ready`: it wrote its task packet (`deployer.packet.md`) but no release record. I wrote down what the run left behind instead, in `runs/wo-gh-59/observer.output.md`.

**What the run produced:**
- All five reviewers that ran at attempt 2 returned `pass`; the UX reviewer was routed out. The approver gave `approved`.
- **The human gate was skipped.** The human-review step recorded "Human review: not_required", but the work order says "The run stops at the human gate." That needs an owner check.

**Tests I ran:**
- The new `tests/test_finding_refutation.py`: 35 tests passed, 3 skipped.
- The full suite: 921 tests, with 6 failures and 1 error. All 7 are in `test_autonomous_line`, `test_governed_delivery` and `test_token_efficiency`, the three modules covered by the owner's ruling that 7 failures there are pre-existing at 13244db. The count matches, so there's no sign of a new failure. I didn't run the suite at 13244db to confirm the test names are the same.

**Things that don't line up:**
- `anvil/approver.py` has a change that isn't in any commit. It's a guard that raises an error in `refute_findings` when previous results are passed without the diff since the last attempt. Whoever releases needs to decide whether it ships.
- `report.md` is out of date: it says "Verdict: failed". `report.json` and `state.json` both say approved. The last commit message (b700ee7, "verdict failed") matches the old report, not the current state.

To observe a real release, this station needs a release record from the deployer and a decision at the human gate.