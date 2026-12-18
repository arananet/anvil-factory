I've built finding refutation and all 27 new tests pass. The full project check does not pass: `python -m unittest discover -s tests -p 'test_*.py'` gives `Ran 913 tests, FAILED (failures=6, errors=1, skipped=19)`. All 7 failures happen the same way on a clean checkout of the base commit 13244db: 3 in `test_autonomous_line`, 2 in `test_governed_delivery`, 2 in `test_token_efficiency`. None of them touch the approver, stations or quality code.

The builder report is in `runs/wo-gh-59/builder.output.md`.

**What changed:**
- **`anvil/approver.py`:** after reviews come in, each finding from a fail or changes_requested review is sent to the refuter and classified as confirmed, refuted or unverifiable.
  - **Blocking:** only confirmed findings block. A review whose findings are all refuted or unverifiable now counts as pass.
  - **Pre-existing code:** a finding that cites a line the run diff did not change is refuted unless the refuter says the change exposes it.
  - **Loopbacks:** an earlier result is reused when none of the files the finding cites changed since the previous attempt.
  - **Records:** results are written beside each review as `<station>.refutation.json`. The review file and the review itself are never changed.
  - **Verdict:** `aggregate_explained` takes a new optional `refutation` argument. Left out, the output is exactly what it was before.
- **`anvil/stations.py`:** the refuter is a built-in `finding-refuter` station with its own prompt. It is kept out of the station registry because an existing test requires exactly 27 stations. Each finding gets its own fresh packet, and the model call is passed in by the caller.
- **`anvil/quality.py`:** `reviewer_noise` and `merge_reviewer_noise` count each reviewer station's findings by outcome. Results reused on a loopback are not counted twice.
- **`work_orders/wo-gh-59.json`:** I made no edit. The spec-writer had already set `spec_path`, the only change it needed.

`anvil/runner.py` and everything else outside the write set are untouched; the write-set test confirms this. I also ran the full flow against the real git diff of `anvil/approver.py`, using a fake model call. Classification, the fallbacks when the refuter fails, the verdict sentence, the record files and the noise counts all came out as the spec says.

**Open items:**
- **Not live yet:** factory runs won't refute anything until a later order connects it in `anvil/runner.py`. The spec planned it this way, because that file is outside the write set. That order also has to pick the refuter's model, its budget and how the diff since the previous attempt is computed.
- **Exposure answers:** the spec says the refuter may confirm a pre-existing finding only if its reason explains how the change exposes it. Code can't check that, so any confirmed answer with a non-empty reason is accepted.
- **Citation matching:** by the spec's own rule, a token like `v1.2:3` counts as a file:line citation. That can wrongly mark a plain-prose finding as pre-existing.
- **Diff parsing:** following the spec literally, an added line whose text starts with `++ ` is read as a file header.