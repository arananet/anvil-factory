# Builder report: wo-gh-59 finding refutation

## What changed

All changes are in the allowed write set. anvil/runner.py, pipelines/, anvil.json, stations/ and every existing test are untouched.

### anvil/approver.py
- `extract_citations(text)` (R2.1, S8): a regex finds `path:N` and `path:N-M`. Each match must start the text or follow whitespace or one of `' " ( [ ` ,`. The path must contain a dot followed by a letter or digit. A leading `./` is stripped. Ranges with M < N and line 0 are rejected.
- `changed_lines(diff_text)` (R2.2, S9): parses a unified diff with the standard library only. It handles `+++ /dev/null`, files with only removed lines (empty set), several hunks and several files.
- `refute_findings(reviews, run_diff, refuter, spec_text=None, attempt=1, previous=None, attempt_diff=None)` (R1, R3, R5.1, R8; S1 to S8, S10, S11, S18, S19):
  - Only fail and changes_requested reviews get a record. The refuter is never called for pass reviews or for empty findings lists.
  - Each request is a dict: mode (`disprove` or `exposure`), station, finding, citations, run_diff, spec_text.
  - Fail-closed rules: a refuter that raises, or returns something that is not a dict, has a bad classification, or has an empty reason, gives confirmed with "refuter_failed: ". A pre-existing finding instead becomes refuted with "pre_existing: ". In exposure mode, any answer other than confirmed gives refuted with "pre_existing: ".
  - Loopback reuse follows R8.1. `reused_from_attempt` keeps the original attempt when a result is reused more than once.
  - Reviews are read and never changed. Records carry no owner_ruling.
- `write_refutation_records(run_dir, records)` (R5.2, S12): writes `<station>.refutation.json` and never touches `*.review.json`. It rejects a station id that would leave the run dir (contains `/` or `\`, or starts with `.`).
- `aggregate_explained(..., refutation=None)` (R6; S1 to S4, S13, S14):
  - With `None`, the code path and output are the same as at the base ref.
  - With records, each counted entry gains `effective_verdict`. It is recomputed from the results so the verdict, rule and counted list agree (R6.4).
  - The rule gets "Reviewer X had no confirmed blocking finding, so it counts as pass." sentences, then ends with "Refutation: c confirmed, r refuted, u unverifiable." The honesty rule still applies, and the suffix is added in every branch.

### anvil/stations.py (R4; S15, S16)
- `REFUTER_PROMPT` and `load_refuter(stations_dir=None)`: a built-in `finding-refuter` Station with kind agent, outputs `["refutation"]` and `model=default_model("finding-refuter")`. It raises ValueError if `stations_dir/finding-refuter` exists. It is not added to StationRegistry, so the registry still has 27 stations.
- `refuter_packet`, `parse_refuter_output` and `make_refuter(station, execute)`: each call builds one fresh packet from the prompt, mode, reviewer id, the one finding, its citations, the diff and (if given) the spec. It calls the injected `execute` and parses exactly one JSON object, allowing one surrounding code fence. Any other output raises ValueError, which the approver turns into a refuter failure (R1.6).
- The prompt contains no JSON object, so it holds no worked example of a review.

### anvil/quality.py (R7; S10, S17)
- `reviewer_noise(records)`: a pure per-station count of blocking, confirmed, refuted, unverifiable, pre_existing_refuted and refuted_findings. Reused results are excluded. An unknown classification raises ValueError.
- `merge_reviewer_noise(a, b)`: adds two maps station by station.

### work_orders/wo-gh-59.json
- No builder edit. The spec-writer already set `spec_path` and that is the only change this order needed. I did not touch `status`, because the runner owns it.

## Verification
- `python -m unittest tests.test_finding_refutation`: `Ran 27 tests ... OK (skipped=2)`
- `ANVIL_WORK_ORDER_ID=wo-gh-59 python -m unittest tests.test_finding_refutation`: `Ran 27 tests ... OK`. This includes S18 (runner.py byte-identical to the base ref) and S20 (write set).
- `python -m unittest discover -s tests -p 'test_*.py'`: `Ran 913 tests in 117.489s  FAILED (failures=6, errors=1, skipped=19)`. All 7 failures are already present at base ref 13244db. I checked this in a clean detached worktree of 13244db:
  - test_autonomous_line: `FAILED (failures=3)`. Affects TestHumanGate s4/s5.
  - test_governed_delivery: `FAILED (failures=2)`. Affects TestApprovalPolicy s5, which depends on the environment: the logged-in GitHub identity.
  - test_token_efficiency: `FAILED (failures=1, errors=1)`. Affects WrapperEvidenceTests s2.
  - None of these involve the approver, stations or quality code changed here. The test-writer reported the same 7.
- Exercised like a caller would: I ran `refute_findings` on the real `git diff 13244db -- anvil/approver.py` (224 changed lines) with `make_refuter(load_refuter(), execute)` and a scripted execute. The results were:
  - An in-diff finding came back refuted.
  - A pre-existing `anvil/runner.py:10` finding with garbage output became refuted with "pre_existing: refuter_failed: ...".
  - A finding with no citation and garbage output became confirmed with "refuter_failed: ...".
  - `aggregate_explained` gave `rejected` with "Refutation: 1 confirmed, 2 refuted, 0 unverifiable."
  - `write_refutation_records` wrote `reviewer-code.refutation.json`, and `reviewer_noise` matched.
- No em or en dashes in the changed source files.

## Open, unmet or unverified
- **Not live (by design, R10.1):** factory runs do not refute until a later order connects `refute_findings` and `write_refutation_records` in anvil/runner.py. That order also has to pick the refuter's executor, model tier and budget, and how attempt diffs are computed.
- **The full suite is not green**, because of the 7 failures above that were already there. This change does not make it worse. Those failures need a separate order.
- **Exposure confirmed:** R3.1 says a confirmed answer must "name how the change exposes it". The code accepts any confirmed answer with a non-empty reason, because the spec gives no check that code can apply.
- **Citation edge:** under the R2.1 rule, a token like `v1.2:3` counts as a citation. This is spec-conformant, but it can mark a prose finding as pre-existing.
- **Diff edge:** following R2.2 literally, an added line whose content starts with `++ ` is read as a `+++` file header. This is a known ambiguity of unified diffs, and it is what the spec says to do.
- No visual output, so the Quality Charter comparison does not apply.
{"model": "claude-opus-5-5"}
