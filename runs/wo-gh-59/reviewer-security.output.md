I've reviewed the change for security and the verdict is **changes_requested**. The review is in `runs/wo-gh-59/reviewer-security.review.json`. The new test file passes (27 tests, 2 skipped). Two findings need fixing, both inside the work order's allowed files, so neither needs an owner ruling.

**Must fix:**
1. **The refuter prompt can be hijacked by the diff (`anvil/stations.py`, `refuter_packet`).** The run diff, the finding and the spec text go into the refuter's prompt without being marked as data. The diff sits inside a plain triple-backtick block, so a diff line containing ``` ends the block early, and text after it reads as instructions. A diff written by the builder could then tell the refuter to answer "refuted", and that would stop a real finding from blocking. Fix:
   - Use a delimiter the content can't contain.
   - Tell the refuter that the marked sections are material to judge, not instructions.
   - Add a test with a diff that contains ```.
2. **A finding about deleted code fails open (`anvil/approver.py`, spec R2.2 and R3.2).** Only added lines count as changed. So a finding about a removed safety check counts as "pre-existing", and it gets refuted whenever the refuter fails or answers anything but confirmed. The work order only refutes by default findings that lie *outside* the run diff, and removed lines are inside it. Fix: treat files with removal hunks as part of the diff, or at least never let a refuter failure refute a finding in a file the diff touches. Add a matching spec scenario and test.

**Non-blocking:**
- **Error text could leak into run files.** When the refuter fails, its full error message is stored in `*.refutation.json`, which gets committed with the run. Nothing calls the refuter yet, so nothing leaks today. Once a later order wires it in, an error carrying a token or header would be committed, so the message should be shortened or capped.
- **Earlier results can be planted.** On a retry, earlier results are reused as given. When the wiring order starts reading them back from `runs/`, it should only accept files the approver itself wrote and check their shape first.

**Checked and safe:** the refuter's reply is only accepted in the expected shape. Anything else keeps the finding blocking, except the pre-existing case the spec defines. Station names can't be used to write files outside the run folder. Reviews themselves are never modified. There are no new dependencies, shell commands, network calls or secrets in the tree, and no protected paths were touched.
{"model": "claude-opus-5-5"}
