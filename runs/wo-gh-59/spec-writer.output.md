I kept the existing spec at `.openspec/specs/finding-refutation/spec.md` unchanged. I checked it line by line against the current work order, and it already covers everything the order asks for, including both 2026-12-19 owner rulings. In the last attempt all five reviewers that submitted a review passed it: spec, security, tests, architecture and design.

**What I changed:** one line in `work_orders/wo-gh-59.json`. Intake had cleared `spec_path` to `""`, so I set it back to `.openspec/specs/finding-refutation/spec.md`.

**Checks:**
- The spec has no em or en dashes.
- `python -m unittest tests.test_finding_refutation` ran 33 tests, all OK. 3 were skipped because they only run when `ANVIL_WORK_ORDER_ID` is set.
- I did not run the full suite at this station.

**Where each part of the order sits in the spec (no ids were added or changed this attempt):**

| Order item | Requirements | Scenarios |
|---|---|---|
| Confirmed, refuted and unverifiable; only confirmed findings block; a refuter failure counts as confirmed | R1.1 to R1.7 | S1 to S6, S21 |
| Finding citations and diff-line parsing | R2.1 to R2.3 | S8, S9, S21 |
| Pre-existing findings: refuted unless the refuter shows the change exposes them | R3.1 to R3.3 | S7 |
| Built-in refuter in `anvil/stations.py` (ruling ii); no `stations/finding-refuter/`, no registry-count change | R4.0 to R4.4 | S15, S16 |
| Refutation results stored beside the review; review parsing S2 unchanged | R5.1 to R5.3 | S12 |
| Verdict math; unchanged when no refutation results are passed | R6.1 to R6.4 | S1 to S3, S13, S14 |
| Reviewer noise accounting in `anvil/quality.py` | R7.1 to R7.3 | S10, S17 |
| Loopback re-refutation and reuse of earlier results | R8.1 to R8.3 | S10, S11 |
| Decision 0019 carrying: a review with all findings refuted keeps its verdict on the review, so it is not carried. stop-futile-loops R1 unchanged | R9.1, R9.2 | S18, S19 |
| No new switch (`anvil.json` and `anvil/config.py` are protected) | R10.1 | S13 |
| Full suite: no new failures compared with 13244db; the 7 known failures accepted (ruling i) | (whole order) | S20 |

The spec also states what is out of scope, the allowed write set, the protected paths, and that the run stops at the human gate.

**Decisions for the owner (none block this order):**
1. **Missing loopback diff.** If a caller passes the previous attempt's results but no diff since that attempt, the spec currently lets those results be reused. Reviewer-security suggested reusing nothing in that case instead. It only matters once refutation is wired into `anvil/runner.py`, so the follow-up wiring order could pick it up, or it could be added here as R8.1(d).
2. **Untracked files in the write-set check.** S20 uses `git diff`, which doesn't list untracked files, so a stray new file outside the write set would pass. Reviewer-tests suggested the check also look at untracked files.
3. **Refutation is not live yet.** It does nothing in real factory runs until a follow-up order wires it into `anvil/runner.py` (R10.1).
{"model": "claude-opus-5-5"}
