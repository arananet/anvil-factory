I'm accepting this order at medium risk. The fix is self-contained, the write set lines up with the code, and the frozen spec is present on the run branch.

What I checked:
- **The spec** exists at `.openspec/specs/literal-gate-artifacts/spec.md` on `origin/anvil/run-literal-gate-artifacts`, covers R1 to R8 and S1 to S5, and matches the issue.
- **Write set (P-15):** the only caller of `validate_builder_report` is at `anvil/runner.py:2548`, as the filing says. The only tests that touch it are the two test files the order names, both under the protected `tests/` path. Nothing else needs changing, and `anvil.json`, `pipelines/` and `anvil/model.py` stay untouched.
- **Conflict with earlier orders (P-14):** the standing `station-artifact-contract` spec (lines 20, 21, 28 and S4(c)) still says literals are checked against the builder report text. This order deliberately replaces that, and its spec says so in the Purpose section. The order also puts that older spec off limits, so after the fix it will be out of date. That doesn't block the run, because the suite tests that would catch the change are in the authorized write set. The other overlap, `station-budgets-completeness` S9, still holds after the change.

The `notes` key in the JSON below isn't part of the intake output contract. It records the stale spec so the owner can decide on it. The runner may ignore it, so the point is repeated here.

```json
{
  "intake_outcome": {"outcome": "accepted"},
  "risk": "medium",
  "surfaces": ["api"],
  "notes": [
    "P-14: the standing .openspec/specs/station-artifact-contract/spec.md (lines 20-21, S2, S4(c)) still says required literals are matched against the builder report text. This order intentionally replaces that (literal-gate-artifacts spec, Purpose section) but keeps that spec off limits, so it will be out of date after the merge. Owner decision: leave it, or file a follow-up to update it.",
    "P-15: the write set is complete. The only call site is anvil/runner.py:2548. The only tests touching validate_builder_report are tests/test_station_artifact_contract.py and tests/test_station_budgets_completeness.py (protected tests/, explicitly named). The R8 unit tests should go in those named files.",
    "The canonical spec is only on origin/anvil/run-literal-gate-artifacts, not on main. Downstream stations must read it from the run branch.",
    "Medium risk because this changes a deterministic quality gate in the harness. A wrong change could let builder work through to review without the literal check, but the human gate stays in place."
  ]
}
```
{"model": "claude-opus-5-5"}
