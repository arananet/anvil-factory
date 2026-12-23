I've made one real code fix this attempt instead of a cosmetic edit. The check suite shows the same 7 failures you already accepted, and nothing new fails. The report is at `runs/wo-gh-59/builder.output.md`.

The gate sent this back only because attempt 1 changed no file. The refutation code from the earlier run is still in the tree and its tests pass.

**What changed:**
- **`anvil/approver.py`:** `refute_findings` now raises `ValueError` if a loopback passes the previous attempt's results but no diff since that attempt. Before, the missing diff made every cited file look unchanged, so every earlier result was reused without being checked. The spec already says a loopback passes both, so this just makes a broken call fail loudly. An empty diff (`""`) still reuses results, and passing no previous results still reuses nothing.
- **`tests/test_finding_refutation.py`:** two new tests, one for the refused call and one for the empty diff. I didn't edit any existing test.

**Checks:**
- **New tests:** `tests.test_finding_refutation` ran 35 tests, all OK.
- **Full suite:** `Ran 921 tests ... FAILED (failures=6, errors=1, skipped=17)`. The 7 failing tests are the ones in `test_autonomous_line`, `test_governed_delivery` and `test_token_efficiency` from the 2026-12-19 ruling. I didn't rerun the base commit this time because the change touches nothing those tests use.
- **Do the new tests bite:** with the check turned off, exactly one new test fails.
- **Allowed files:** only the six allowed files differ from the base, and there are no stray untracked files.

**Decision for you:** the spec doesn't say what should happen when that diff is missing. The code now refuses the call. If you'd rather it reuse nothing in that case, it's a one-line change. Either way it's worth adding to the spec as R8.1(d); I left the spec alone because the spec-writer owns it.

**Still open:**
- Nothing in the code checks that a refuter's "confirmed" for older code actually says how the change exposes it. Only the prompt asks for that.
- A pure rename or binary change produces no diff lines, so a finding that cites such a file is treated as pre-existing.
- Refutation does nothing in real factory runs until a follow-up order wires it into `anvil/runner.py`.