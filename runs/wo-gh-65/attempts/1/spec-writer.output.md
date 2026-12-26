I left the spec unchanged. It already exists at `.openspec/specs/literal-gate-artifacts/spec.md`, it matches the run branch `origin/anvil/run-literal-gate-artifacts` (git diff is empty), and the work order says it is frozen: "do not edit the spec … record the objection." So I changed no files. Below are the problems I would otherwise have fixed, for the run report.

**Requirement and scenario ids written or changed:** none.

**Checked against the order, line by line:** every part of the fix (R1 to R8) is in the spec:
- **R1:** literals are checked against this attempt's builder file list (`gate_changed_files`). The runner passes that list in, and no second list is computed.
- **R2:** the report still has to exist, be non-empty and be written by the builder, but literals no longer read it.
- **R3 and R4:** each literal records where it was found (`found_in`); a literal found nowhere fails, with a finding that names it and the number of files searched.
- **R5:** files over 2 MB, non-UTF-8 files and missing paths are skipped and counted, never raise.
- **R6 to R8:** no declared literals means no change in behaviour; `anvil/model.py`, station prompts and protected paths are out of scope; R8 lists the required tests.

**Where the frozen spec falls short of the spec-writer bar:**
1. **Scenarios don't name their requirements.** S1 to S5 never cite an R id. Implied mapping: S1 covers R1 and R3, S2 covers R2, S3 covers R4, S4 covers R6, S5 covers R5.
2. **R7 and R8 have no scenario.** R7 (scope fence) can only be checked through the diff. R8 (tests) is checked by the test-writer's own tests (a) to (e) and a green suite. Neither is written down as a scenario.
3. **The write set is not in the spec.** It is only in the owner amendment:
   - Builder: `anvil/gates.py` and `anvil/runner.py` only.
   - Test-writer: `tests/test_station_artifact_contract.py` and `tests/test_station_budgets_completeness.py`.

   Under P-15 that set should appear in the spec too. The amendment's ban on the builder touching anything under `tests/`, even to restore a file, is also only in the order. Reviewers should take both from the order.
4. **The spec's status line is stale.** It still reads "filed … no implementation run yet", but run 1 has already happened.
5. **It conflicts with an accepted spec without naming it.** `.openspec/specs/station-artifact-contract/spec.md`, line 21 and scenarios S2 and S4(c), still says literals are matched against "the report text" and that a report lacking a literal is bounced. The new spec replaces that rule but doesn't name those clauses, and the order doesn't allow editing the other spec. Reviewers should treat literal-gate-artifacts R1 and R2 as overriding those clauses for this order.
6. **Minor gaps:**
   - S5 says skipped files are "counted" but doesn't say where; R5 says the validation log. Whether the counts also go into the run envelope is not stated.
   - R3 doesn't define how `found_in` is shaped in the envelope (for example, a map from literal to a list of paths).

**Decisions left to the owner:**
- Whether to update `station-artifact-contract` S2 and S4(c) in a follow-up order.
- Whether the skip counts must appear in the run envelope or only in the log.
- The exact shape of `found_in` in the envelope.
- Whether to unfreeze the spec to add the requirement ids to scenarios and state the write set, or let the order stand in for them.
{"model": "claude-opus-5-5"}
