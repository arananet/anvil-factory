I put the frozen canonical spec on this branch without changing a word. I didn't write a new one, because the order says the spec is frozen and must not be edited.

**Spec file:** `.openspec/specs/literal-gate-artifacts/spec.md`. It is copied byte for byte from `origin/anvil/run-literal-gate-artifacts` (commit 1aba774); a diff against the original shows no differences. Its SHA-256 is `bce8605589281b138f2652c835d6724704fe88858c9141383751d72b3400d9ca`.

**Requirement and scenario ids (carried over, none written or changed by me):** R1 to R8 and S1 to S5.

**Order against spec, line by line:** every point in the order's "The fix" section maps to a requirement:
- validate against the builder delta, using the runner's `gate_changed_files` list with no second delta: R1
- the report keeps existence, non-emptiness and source checks, and literals stop reading it: R2
- `found_in` recorded and existing envelope fields kept: R3
- a missing literal still fails, with a finding naming the literal and the number of files searched: R4
- reading bounds (over 2 MB, not UTF-8, missing on disk): R5
- no literals declared means no change: R6
- `anvil/model.py`, station prompts, the checks gate verdicts and protected paths stay unchanged: R7
- tests: R8

I checked the code on this branch. `validate_builder_report` is at `anvil/gates.py:497` and is called only from `anvil/runner.py:2548`. `gate_changed_files` is computed just above it, at `anvil/runner.py:2498-2505`. That matches the filing.

**Allowed write set** (stated in the order; the spec's R7 states what must stay unchanged):
- `anvil/gates.py`
- `anvil/runner.py`
- `tests/test_station_artifact_contract.py`
- `tests/test_station_budgets_completeness.py`

Everything else is off limits, including the spec.

**Gaps against this station's done criteria.** I'm recording these here rather than editing the frozen spec:
1. The scenarios don't name their requirement ids. The intended mapping is: S1 covers R1, R3 and R8a; S2 covers R2, R3 and R8b; S3 covers R4 and R8c; S4 covers R6 and R8d; S5 covers R5 and R8e. R7 (scope) has no scenario and can only be checked against the diff.
2. R5 says skipped files are "counted … as searched or skipped" but doesn't say whether R4's "number of delta files searched" includes the skipped ones.
3. When the builder delta is empty, the pre-review gate falls back to the cumulative changed files but still labels the basis "builder_delta" (`anvil/runner.py:2503-2505`). The spec's "same list" wording means literals would be validated against that fallback list too.
4. The spec doesn't say whether `gate_changed_files` entries are repo-relative or absolute. R3 requires repo-relative `found_in`, so the builder may have to normalise the paths.

**Open for the owner:**
- Settle points 2 to 4 above, or accept the builder's reading of them.
- Decide what to do about `.openspec/specs/station-artifact-contract/spec.md`. Its S2 and S4(c) still say literals are matched against the report text, so it will be out of date after this change. Intake raised this too. Leave it, or file a follow-up to update it.
{"model": "claude-opus-5-5"}
