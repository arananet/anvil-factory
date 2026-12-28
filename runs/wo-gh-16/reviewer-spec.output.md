The spec review passes, and the issue that sent this back to the builder is fixed. The full result is in `runs/wo-gh-16/reviewer-spec.review.json`.

- **Loopback finding:** attempt 1 changed no files outside `runs/`. Attempt 2 changes two files, both inside the builder's allowed write set: `docs/EXECUTION.md` and `CHANGELOG.md`.
- **The docs change matches the code:** `docs/EXECUTION.md` now says the completeness check ignores files under `runs/`. That is true: `_snapshot_working_tree` skips those paths (`anvil/runner.py:1330`), and `completeness_gaps` flags an attempt with no other changes (`anvil/runner.py:1272`). The change documents existing behaviour and does not change the gate.
- **Parser left alone:** nothing changed under `anvil/`, `tools/`, `stations/`, `pipelines/` or `anvil.json`. `tests/test_review_parsing_integrity.py` is unmodified and its 21 tests pass. The new refire test file runs 11 tests: all pass, 5 skipped.
- **Spec file:** the change only appends the new refire section; nothing earlier is rewritten.
- **Still unchecked:** the two acceptance scenarios for this run — every expected reviewer counted from its review file, and verdict approved with exit completed — can only be read from `report.json` after the reviewer panel and approver have run.

**Decision for you:** I filled `owner_ruling` because two specs contradict each other, as the builder also flagged. The completeness check from an earlier order (station-budgets-completeness R4) rejects any builder attempt that changes no files outside `runs/`. This order's spec says a builder output that only verifies and changes nothing counts as complete. Attempt 2 only gets past the check because it also fixed a real documentation gap, so the next verification-only order will hit the same wall. The builder can't fix this itself, because it would mean changing another spec and protected tests. The review lists three options:
- keep the check as it is;
- let an order whose spec allows verification-only output pass with no changed files, which needs a test-writer change;
- count the builder's report under `runs/` as a change, but only for orders flagged verification-only.
{"model": "claude-opus-5-5"}
