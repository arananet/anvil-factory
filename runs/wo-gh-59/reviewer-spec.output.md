The spec review is done. My verdict is **pass**, written to `runs/wo-gh-59/reviewer-spec.review.json` (7 findings, all confirming the spec is met).

**Tests:**
- **New tests:** `tests/test_finding_refutation.py` passes 33 of 33. Three of those checks are written to run only for this order. They are skipped in a normal run and pass when I set `ANVIL_WORK_ORDER_ID=wo-gh-59`.
- **Full suite:** 919 tests ran, with 6 failures and 1 error. These are exactly the 7 tests the owner ruled pre-existing on 2026-12-19, so there are no new failures against base 13244db.

**What I checked against the spec:**
- **Blocking rule:** only confirmed findings block. A review whose findings were all refuted or unverifiable counts as pass. A review with an empty findings list keeps its verdict. Called without refutation results, `aggregate_explained` behaves exactly as it does at the base. The rule-not-approved-while-a-reviewer-is-uncounted still applies after refutation.
- **Broken refuter:** if the refuter crashes or answers badly, a finding inside the diff stays confirmed. A pre-existing finding is refuted instead. The failure reason is capped at 300 characters.
- **Citations and diff lines:** I ran the spec's example strings and some extra diffs myself: a deleted file, a hunk that only removes lines, an omitted line count, and a removed line starting with `--`. All came out as the spec says.
- **Refuter wiring:** the refuter is built into `anvil/stations.py` and kept out of the station registry, which still has 27 stations. Each finding gets its own fresh packet, and the diff, finding and spec text are fenced so their content can't break out of the fence.
- **Results beside the review:** results go to `<station>.refutation.json` next to the review, which is left untouched. Loopback reuse follows the spec's rules. `owner_ruling` and the decision 0019 carry rule are unchanged.
- **Noise accounting:** the functions in `anvil/quality.py` write nothing, skip reused results, and nothing displays the numbers.

**Changed files:** the diff against the base also includes `status/` and `runs/` files. Those came from the factory's own "ANVIL run wo-gh-59" commits (for example 9e67687, made before the builder ran), not from the builder. Every other change is inside the allowed write set. Protected paths such as `anvil/runner.py`, `stations/`, `brain/` and `pipelines/` are untouched.

There are no open issues and no owner ruling is needed.
{"model": "claude-opus-5-5"}
