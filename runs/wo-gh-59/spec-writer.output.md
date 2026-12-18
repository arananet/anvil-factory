I've written the spec to `.openspec/specs/finding-refutation/spec.md`. It has 32 requirements (R1.1 to R10.1) and 20 scenarios (S1 to S20). Every requirement is named by at least one scenario, and each scenario maps to a named test in `tests/test_finding_refutation.py`. The only change to `work_orders/wo-gh-59.json` is that `spec_path` now points at the spec. I did not run the test suite, because this station changes no code.

**The main constraint:** `anvil/runner.py` is outside the write set, and it is the only thing that calls `aggregate_explained`. So the spec builds refutation as functions the caller has to invoke: `refute_findings`, `changed_lines`, `extract_citations` and `write_refutation_records`, plus a new `refutation=None` parameter on `aggregate_explained`. With that parameter left out, the output is exactly what it is today (R6.1, S13). As a result, **factory runs will not refute anything until a follow-up order connects the runner** (R10.1, listed under Out of scope).

**Requirements and scenarios written (all new):**
- **R1, which findings block (S1 to S6):** findings from fail or changes_requested reviews are classified, and only confirmed ones block. A review whose findings are all refuted or unverifiable counts as pass. A blocking review with no findings keeps its verdict.
- **R2, file:line citations and diff parsing (S8, S9):** both are plain code with no model involved.
- **R3, code the change didn't touch (S7):** the refuter is asked only whether the change exposes the cited code. Any other answer, including a refuter error, makes the finding refuted.
- **R4, the refuter (S15, S16):** a built-in `finding-refuter` station defined in `anvil/stations.py`, with `load_refuter` and `make_refuter`. It is kept out of the station registry because `tests/test_anvil.py:68` requires exactly 27 stations. Each finding gets its own fresh packet.
- **R5, results beside the review (S1, S12):** they go to `<station>.refutation.json`. The review file and the Review object are not changed.
- **R6, verdict math and the rule sentence (S1 to S4, S13, S14):** the rule sentence reports the confirmed, refuted and unverifiable counts.
- **R7, reviewer noise in `anvil/quality.py` (S10, S17, S20):** `reviewer_noise` and `merge_reviewer_noise`. Results reused from an earlier attempt are not counted again.
- **R8, loopbacks (S10, S11):** a finding keeps its earlier result when its text is identical and none of the files it cites changed since the previous attempt. A finding with no citation is always checked again. A loopback to the spec-writer reuses nothing.
- **R9, decision 0019 and stop-futile-loops R1 (S18, S19):** both stay as they are. A review whose findings were all refuted still has its original verdict, so it is not carried and is sent to the reviewer again. Its owner ruling stays as it is.

**Decisions you need to make:**
1. **The feature stays off in live runs** until an order that is allowed to change `anvil/runner.py` connects it. That order would also settle how diffs are computed, which executor and model the refuter uses, its token budget, and how the run report shows the result.
2. **A refuter failure counts as confirmed** (R1.6). If the refuter crashes or returns something it shouldn't, an in-diff finding keeps blocking. The order only said that unverifiable findings become notes, so I chose this to avoid a broken refuter approving everything. Pre-existing findings are the exception and still default to refuted.
3. **No configuration switch** (R10.1), because `anvil.json` and `anvil/config.py` are excluded. Only the caller turns it on.
4. **Reuse on a loopback works per file** (R8.1). I chose this over per line because line numbers shift between attempts. It is cautious, so it may call the refuter more often than strictly needed.
5. Still open from intake: the refuter's model tier (it uses `default_model`, which resolves to "default") and its budget.
{"model": "claude-opus-5-5"}
