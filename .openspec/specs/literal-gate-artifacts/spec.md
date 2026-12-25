# Literal gate validates artifacts, not the builder report

Status: filed (work order pending, repo and spec only, no implementation run yet)
Slug: literal-gate-artifacts

## Roles
- implementer: builds the change described here
- reviewer: checks the change against this spec
- qa: checks the scenarios below with tests
- product_owner: owns the purpose and accepts the result

## Purpose

The pre-review artifact validation (station artifact contract S2) requires every literal a work order declares in required_literals to appear verbatim in the builder's prose report. The evidence says this gates on the wrong surface:

- Arena experiment, 2026-12-23 (arananet/anvil-arena-test, six arms on one spec): four arms built pages that passed every product check and failed the gate solely because the builder report omitted the declared spec SHA-256 literal. The two arms that failed on product were the cheapest; the gate measured report prose, not the artifact.
- Umbral comparison, 2026-12-25 (arananet/umbral-anvil-test, wo-gh-1, run 51729961981): the order declared a single earnable literal, window.__umbral. Attempt 2's report carried the literal and the product failed its checks; attempt 3's product passed all six checks and that attempt's report lacked the literal. The run ended gate_failed with zero reviewers convened. Report literal compliance is a coin flip per attempt, independent of the product and of which literal is chosen.

The principle the rest of the line already follows: deterministic code verifies artifacts and exit codes, never model prose. The checks gate judges the product by running it; protected paths judge the delta; the literal gate is the one place still judging a narrative. This order moves literal validation onto the attempt's artifacts.

## Requirements

- R1, literals validate against the attempt's builder delta. A declared literal passes when it appears in full (exact substring, no abbreviation or case folding) in at least one text file of the current attempt's builder delta, the same gate_changed_files list, on the same builder_delta basis, that the pre-review checks gate already computes. The runner passes that list into the validation; no second delta is computed.
- R2, the report keeps its own checks. The builder report must still exist, be non-empty, and be station written (the transcript rule stands for the report itself). Literals no longer read the report: presence in the report neither passes nor is required.
- R3, the evidence names where. The validation result records, per literal, the repo relative paths of the delta files where it was found (found_in), or that it is missing. The run envelope keeps every existing artifact_validation field and adds found_in; missing_literals keeps its meaning, now listing literals found nowhere in the delta.
- R4, the gate keeps its teeth. A literal found nowhere in the delta still fails the pre-review gate, with a finding that names the literal and how many delta files were searched. The requirement now proves the builder actually produced the thing in this attempt's work, which is what it was always meant to prove.
- R5, reading bounds. Delta files over 2 MB, files that do not decode as UTF-8, and delta paths no longer present on disk are skipped, counted in the validation log as searched or skipped, and never raise.
- R6, no literals, no change. A work order declaring no required_literals behaves exactly as before: existence, non-emptiness and source checks only.
- R7, scope fence. The WorkOrder model field and its validation in anvil/model.py do not change. No station prompt changes. The checks gate's own verdicts, protected paths and the completeness precondition are untouched, except that the completeness precondition now consumes a gate verdict decided by artifact based validation.
- R8, tests. Unit tests cover: (a) literal present in a delta file and absent from the report passes; (b) literal present only in the report fails; (c) literal nowhere fails with the R4 finding; (d) no literals declared leaves behaviour unchanged; (e) binary, oversize and missing delta files are skipped without error. The existing suites stay green, updating the artifact contract and station budgets tests where they spy on the old call.

## Scenarios

### Scenario: The product carries the literal, the report does not
- S1: Given a builder delta whose files contain a declared literal and a builder report that does not mention it, when the pre-review validation runs, then validation passes and found_in names the file.

### Scenario: The report carries the literal, the product does not
- S2: Given a builder report containing a declared literal and a delta that does not, when validation runs, then validation fails and the literal is listed missing.

### Scenario: The literal is nowhere
- S3: Given a declared literal absent from report and delta, when validation runs, then validation fails with a finding naming the literal and the number of delta files searched.

### Scenario: No literals declared
- S4: Given a work order with no required_literals, when validation runs, then only existence, non-emptiness and source are judged, exactly as before this change.

### Scenario: Unreadable delta members
- S5: Given a delta containing a binary file, a file over 2 MB and a path missing on disk, when validation runs, then those members are skipped and counted, and validation completes without raising.
