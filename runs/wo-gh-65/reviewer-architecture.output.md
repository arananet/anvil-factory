I passed this change on architecture. The review is in `runs/wo-gh-65/reviewer-architecture.review.json`. I read the diff and checked it against the decision records; I didn't rerun the test suite myself.

**The loopback is fixed.** In attempt 2 the builder changed only `anvil/runner.py`, adding three counts to the run envelope. It touched nothing under `tests/`, so the protected-path violations and the empty-change gap from attempt 1 no longer apply.

**Why it fits the project structure:**
- **Stayed in its lane:** compared with base `3acc15f`, the code changes are only in `anvil/gates.py` and `anvil/runner.py`. The literal search is a separate helper in `gates.py`. It takes a plain file list and a project root, and it knows nothing about how the runner works.
- **Uses the list the gate already has:** the literal check searches the same file list the pre-review gate just judged, as the spec requires. It doesn't build a second one.
- **Fails safe:** when the builder changed nothing, the runner gives the check an empty list instead of the fallback list, so the work order file that declares the literals can't satisfy itself. A code comment explains this.
- **Doesn't break existing callers:** the new arguments are optional, every existing result field is kept, and a work order with no literals behaves exactly as before.
- **Matches the decisions:** it follows the existing rule that plain code checks artifacts rather than model prose, and it breaks no accepted decision record.

**Non-blocking notes:**
- **Minor:** in `runner.py` the code reads the new result fields with fallback defaults. The validation always returns those fields, so a strict lookup would fail loudly if that ever changed.
- **Out of scope for this order:**
  - The `station-artifact-contract` spec (S2, S4(c)) still says literals are matched against the builder report.
  - `brain/decisions/0005-review-layer-practice-seeding.md` (line 18) still lists validating builder reports for declared literals as a practice.
  - No decision record captures the switch from checking the report to checking the changed files.

  I recommend a follow-up order to update that spec and record a short decision. It should note the trade-off: any text file the builder changes, a scratch file included, can now carry the literal. The protected-path gate and the review panel are what limit that.
{"model": "claude-opus-5-5"}
