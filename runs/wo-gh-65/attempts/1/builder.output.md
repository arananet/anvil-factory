# Builder report: wo-gh-65 (refire), literal gate validates artifacts

## Summary

No code edits this attempt. The run-1 implementation in `anvil/gates.py` and
`anvil/runner.py` is already on this branch (commit 7ffe242, diff against base
3acc15f: 2 files, +102/-30). I re-checked it against every requirement in
`.openspec/specs/literal-gate-artifacts/spec.md` and found nothing to change,
so changing it would only add risk. This attempt touched nothing under `tests/`:
no edits, restores or checkouts. `git status --short anvil/` is empty. The only
file I wrote is this report.

## What the change does, mapped to the spec (diff vs 3acc15f)

| Req / Scenario | Where | What |
|---|---|---|
| R1, S1 | `anvil/gates.py` `_scan_delta_for_literals`, `validate_builder_report(…, changed_files, project_dir)` | Literals are matched as exact substrings (no case folding) against the text files of `changed_files`, with repo-relative paths resolved under `project_dir`. |
| R1 | `anvil/runner.py` pre-review call site (~L2553) | Passes the `gate_changed_files` list the checks gate already computed when it is on the `builder_delta` basis. No second delta is computed. If there is no builder delta, it passes `[]`, so a cumulative list holding the work-order file that declares the literals cannot satisfy itself. |
| R2, S2 | `validate_builder_report` | The report still must exist, be non-empty and be station-written when literals are declared. A literal that appears only in the report counts as missing. |
| R3 | gates result plus runner envelope | `found_in` maps each literal to a list of paths. The envelope keeps every existing `artifact_validation` field and adds `found_in`. `missing_literals` now means "found nowhere in the delta". The log shows `found in:` for each literal. |
| R4, S3 | `validate_builder_report` | Finding: `Required literal not found in full in the builder delta: <lit> (searched N of M delta files, K skipped)`. The gate verdict becomes fail. |
| R5, S5 | `_scan_delta_for_literals` | Skips and counts files over 2 MB (`LITERAL_SCAN_MAX_BYTES`), non-UTF-8 files, paths missing on disk, paths outside the project root and OSErrors, each with its reason in the log. None of these raise. |
| R6, S4 | `validate_builder_report` | With no literals there is no scan, only the report checks. `found_in` is `{}`. |
| R7 | — | No changes to `anvil/model.py`, station prompts, checks-gate verdicts, protected paths or completeness logic. |

## Verification (final tree)

- Focused suites: `python -m unittest tests.test_station_artifact_contract tests.test_station_budgets_completeness` → `Ran 56 tests … OK (skipped=6)`.
- Project check: `python -m unittest discover -s tests -p 'test_*.py'` → `Ran 898 tests in 121.806s` / `FAILED (failures=6, errors=1, skipped=17)`. All 7 are the known environment-dependent base failures that the owner amendment assigns to issue #63:
  - TestHumanGate ×3 (approval_rules_s4, approve_and_resume_deploys_s4, publisher_held_until_approved_s5)
  - TestApprovalPolicy ×2 (identity_and_policy_s5, policy_comes_from_the_operator_checkout_s5)
  - WrapperEvidenceTests ×2 (claude_correction_includes_both_attempts_s2, project_handoff_executes_in_target_tree_s2)

  None of them come from this order. Full log: `/tmp/wo65-builder-full.log`.
- Manual run in a temp project: `src/app.js` contains `window.__umbral`, and the report contains both that literal and `ONLY_IN_REPORT`. The delta also held a binary file, a 2.2 MB file, a missing path and `../etc/passwd`. Result:
  - `found_in = {"window.__umbral": ["src/app.js"], "ONLY_IN_REPORT": []}`
  - `missing_literals = ["ONLY_IN_REPORT"]`
  - finding `… ONLY_IN_REPORT (searched 1 of 5 delta files, 4 skipped)`
  - each of the 4 skips logged with its reason, nothing raised
  - with no literals: `passed=True`, `found_in={}`

## Open / unverified

- The skip counts are in the validation log and the return value (`delta_files`, `delta_files_searched`, `delta_files_skipped`), but not in the run envelope. R5 only asks for the log. Adding them to the envelope is the owner's call, as the spec-writer noted.
- `.openspec/specs/station-artifact-contract` S2/S4(c) still describe matching literals against the report text. That spec is outside the write set, so updating it needs a follow-up order.
- I did not run the end-to-end GitHub Actions line. Pipeline-level behaviour is covered only by the suite's pipeline tests (S1/S2 pipeline cases and the S9 spy).
{"model": "claude-opus-5-5"}
