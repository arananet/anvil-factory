# Verification Surface

Status: draft
Slug: verification-surface
Work order: wo-gh-57 (GitHub issue #57)

## Roles
- implementer: builds the change described here
- reviewer: checks the change against this spec
- qa: checks the scenarios below with tests in tests/test_verification_surface.py
- product_owner: owns the purpose and accepts the result

## Purpose
ANVIL asks for checks and evidence, but it has never asked that a project be built so the line can run it. A game can pass every station and reach the human gate without anyone playing it. This spec makes the verification surface a project-level contract. Every project's anvil.yaml declares either a `verify` block or an explicit `verify_waiver`: the `verify` block names a command, a seed, a time budget and a machine-readable result file. The line enforces the declaration deterministically before intake spends any budget. Where a surface is declared, the line runs it twice with the same seed to prove it is deterministic. It then runs a bite test to prove the surface can report a failure, so a surface that always says pass counts as no surface. Everything here is plain code. No model decides any part of it. The surface complements the checks gate (.openspec/specs/checks-gate/spec.md): it sits in the same pre-review position, resolves its configuration from the same base ref snapshot and uses the same loopback.

## Terms
- verify block: the `verify` object in a project's anvil.yaml.
- waiver: the `verify_waiver` object in a project's anvil.yaml.
- surface status: one of `declared`, `waived`, `missing`, `invalid`.
- verification step: the post-builder run of the declared surface, made up of a normal run, a determinism re-run and a bite run.

## Requirements

### Declaration (anvil/config.py)
- R1: The verify block is a JSON object with exactly these keys, and all of them are required:
  - `command`: a non-empty string, run as a shell command from the project root.
  - `seed`: a non-negative integer. A bool is rejected.
  - `budget_seconds`: a positive integer, the wall-clock limit for each single invocation. A bool is rejected.
  - `result`: a relative path inside the project. It must not be absolute and must contain no `..` segment. It names the JSON file the command writes.

  A missing key, an unknown key or a wrong type is invalid.
- R2: The waiver is a JSON object with exactly the keys `reason` and `approved_by`. Both are required and both must be non-empty strings after trimming whitespace. A missing key, an unknown key, an empty value or a wrong type is invalid.
- R3: One pure function in anvil/config.py takes a loaded config and returns the surface status with its parsed block or waiver. It is the only parser of these keys: anvil/line.py and anvil/quality.py consume its result and never read the raw keys. It returns:
  - `declared` when only a valid verify block is present.
  - `waived` when only a valid waiver is present.
  - `missing` when neither key is present.
  - `invalid` when both keys are present, or when either one is malformed under R1 or R2. Every `invalid` result carries a reason string that names the offending key path, for example `verify.budget_seconds must be a positive integer`.

  The function never fills in a default for a missing or malformed field.
- R4: The result file the command writes is a JSON object. Its `status` is `"pass"` or `"fail"`, and its `seed` equals the declared seed. Any other keys are allowed and count in the determinism comparison (R7). A result file that is missing, that is not valid JSON, that is not an object, whose `status` is not one of the two values, or whose `seed` does not match the declared seed is an unreadable result.

### Intake enforcement (anvil/line.py, anvil/pipeline.py)
- R5: When an executed run starts (`anvil run --execute`), the line computes the surface status from the project's anvil.yaml through R3 before the intake station is spawned. If the status is `missing` or `invalid`, then:
  - the run stops before any station executes;
  - the work order's intake_outcome becomes `waiting_info`, with `questions` holding one entry that tells the owner to add a `verify` block or a `verify_waiver` to anvil.yaml, and `reasons` holding the surface status (plus the R3 reason when the status is `invalid`);
  - the work order status becomes `waiting_info`;
  - the process exits with code 4 (EXIT_INTAKE_STOPPED).

  Packet-only runs (no `--execute`) are not stopped, but their report records the surface status (R10). `anvil resume` of a run that already passed this check does not repeat it.
- R6: The verify block and the waiver come from the same base ref snapshot the checks gate uses (checks-gate S4 and its loopback round 3), never from the work branch. A builder edit to `verify` or `verify_waiver` during the run does not change what the verification step runs or whether a waiver applies.

### Verification step (anvil/quality.py)
- R7: When the surface status is `declared`, the verification step runs once per builder attempt. It runs after the builder station and after the pre-review checks gate passes, and before any reviewer station is spawned. It invokes the command twice, each time with environment variable `ANVIL_VERIFY_SEED` set to the declared seed and `ANVIL_VERIFY_BITE` unset. The line deletes the result file before each invocation, so a stale file never counts. Determinism passes when both invocations produce readable results (R4) and the two parsed JSON objects are equal.
- R8: The bite test then invokes the command a third time with `ANVIL_VERIFY_SEED` set to the declared seed and `ANVIL_VERIFY_BITE=1`, again deleting the result file first. The project's contract is that bite mode injects a known fault and reports it. The bite passes only when the result is readable and its `status` is `"fail"`. A bite result of `"pass"` fails the step with the reason `surface cannot fail`.
- R9: Every invocation is killed when it reaches `budget_seconds`, and the step records that invocation as `budget_exceeded`. The verification verdict is `pass` only when all of these hold:
  - the first invocation's status is `pass`;
  - determinism passes (R7);
  - the bite passes (R8);
  - no invocation exceeded its budget or produced an unreadable result.

  Any other outcome is `fail`, and its reason names the first failing condition, checked in that order. A `fail` verdict is handled exactly like a pre-review checks gate failure: the work returns to the builder with the step log in the builder feedback, no reviewer is spawned for that attempt, one loopback is consumed, and max loopbacks still bound the run.
- R10: The run report carries a `verification_surface` record holding:
  - the surface status;
  - the base ref it was resolved from;
  - for `waived`: the waiver's `reason` and `approved_by`;
  - for `declared`, once per attempt: the command, the seed, and for each of the three invocations its exit code, elapsed seconds, parsed result or unreadable reason, and budget_exceeded flag; then the determinism verdict, the bite verdict and the overall verdict.

  When the status is `waived`, no command runs and the run proceeds. The waiver never appears as a pass.

### Scaffolding (anvil/scaffold.py, templates/)
- R11: Every project written by `init_project`, and by `new_project` through it, has an anvil.yaml that R3 reads as `declared` or `waived`, never as `missing`. A new scaffold has no runnable product yet, so it writes a waiver with `approved_by` set to `"scaffold"` and a `reason` stating that the project was scaffolded with no verification surface yet and that a `verify` block replaces the waiver when the first runnable build lands. The waiver text is defined once, as a constant in anvil/config.py, and both the scaffold and the tests read that constant.

### The factory's own declaration (anvil.yaml at the factory root)
- R12: The factory root anvil.yaml carries a `verify_waiver` that R3 reads as `waived`, with:
  - `approved_by` set to `"owner (wo-gh-57 amendment 2, 2026-12-19)"`;
  - `reason` stating that the factory's verification is its unittest suite, which the checks gate already runs, and that a `verify` block replaces the waiver once a result-writing verify script exists.

  No other key in the factory anvil.yaml changes. With this waiver in place, R5 does not stop executed line runs on this repository. A verify block is not chosen here because it needs a script that writes the R4 result file and honours `ANVIL_VERIFY_BITE`, and no such script is in this order's write set.

## Scenarios

### Scenario: A valid verify block parses as declared
- S1 (R1, R3): Given an anvil.yaml containing `"verify": {"command": "python3 tools/verify.py", "seed": 42, "budget_seconds": 60, "result": "out/verify.json"}` and no `verify_waiver`, when the R3 function reads it, then the status is `declared` and the parsed block carries exactly those four values.

### Scenario: Malformed verify blocks are invalid with a named reason
- S2 (R1, R3): Each of the following is run as its own case through the R3 function. Each returns `invalid` with a reason naming the stated key path, and none returns `declared`:
  - `budget_seconds: 0` names `verify.budget_seconds`;
  - `seed: -1` names `verify.seed`;
  - `seed: true` names `verify.seed`;
  - `command: "  "` names `verify.command`;
  - `result: "../escape.json"` names `verify.result`;
  - `result: "/tmp/verify.json"` names `verify.result`;
  - a missing `result` key names `verify.result`;
  - an extra key `retries` names `verify.retries`.

### Scenario: Waiver parsing and the both-or-neither cases
- S3 (R2, R3): Given `"verify_waiver": {"reason": "content project, no runnable surface", "approved_by": "owner"}` alone, the status is `waived`. Given `"verify_waiver": {"reason": "", "approved_by": "owner"}`, the status is `invalid` naming `verify_waiver.reason`. Given both a valid verify block and a valid waiver, the status is `invalid` with a reason naming both `verify` and `verify_waiver`. Given an anvil.yaml with neither key, the status is `missing`.

### Scenario: A project with no declaration is stopped at intake
- S4 (R5): Given a scratch project whose anvil.yaml has a runtime but neither `verify` nor `verify_waiver`, when `anvil run --execute` is invoked through the CLI entry (the run command's own argument handling, not an injected call to run_pipeline), then the process exits with code 4, no station executes (the intake station's executor is never called), the saved work order has status `waiting_info` and an intake_outcome whose `questions` names `verify` and `verify_waiver`, and the run report records surface status `missing`.

### Scenario: An invalid declaration is stopped at intake with its reason
- S5 (R5, R3): Given the same scratch project with `"verify": {"command": "x", "seed": 1, "budget_seconds": 0, "result": "r.json"}`, when `anvil run --execute` is invoked through the CLI entry, then the exit code is 4, no station executes, and the intake_outcome `reasons` contains `invalid` and the text `verify.budget_seconds`.

### Scenario: A packet-only run is not stopped but records the status
- S6 (R5, R10): Given the scratch project with neither key, when `anvil run` is invoked without `--execute`, then the run produces its packets as before, the exit code is 0, and the report's `verification_surface.status` is `missing`.

### Scenario: A deterministic surface that can fail passes the step
- S7 (R7, R8, R9, R10): Given a fixture verify script that writes `{"status": "pass", "seed": <ANVIL_VERIFY_SEED>, "score": 100}` normally and `{"status": "fail", "seed": <ANVIL_VERIFY_SEED>, "score": 0}` when `ANVIL_VERIFY_BITE=1`, declared with seed 7 and budget_seconds 30, when the verification step runs, then:
  - it records three invocations;
  - determinism is pass;
  - bite is pass;
  - the overall verdict is pass;
  - the reviewers are spawned.

### Scenario: A non-deterministic surface fails the step
- S8 (R7, R9): Given a fixture verify script that writes a `"run_id"` key holding a fresh random value on every invocation, with `status` `"pass"` and the matching seed, when the verification step runs, then determinism is fail, the overall verdict is fail with a reason naming determinism, no reviewer is spawned for that attempt, the work returns to the builder with the step log in its feedback, and the loopback count increases by one.

### Scenario: A surface that cannot fail is caught by the bite test
- S9 (R8, R9): Given a fixture verify script that ignores `ANVIL_VERIFY_BITE` and always writes `{"status": "pass", "seed": <seed>}`, when the verification step runs, then determinism is pass, bite is fail with reason `surface cannot fail`, and the overall verdict is fail.

### Scenario: A stale result file never passes
- S10 (R4, R7): Given a result file already on disk containing `{"status": "pass", "seed": 7}` and a fixture command that exits 0 without writing the result file, when the verification step runs, then the first invocation is recorded as an unreadable result (missing file) and the overall verdict is fail.

### Scenario: Wrong seed and malformed results are unreadable
- S11 (R4, R9): Given a declared seed of 7, when the fixture command writes `{"status": "pass", "seed": 8}`, then the invocation is unreadable with a reason naming `seed`. When the command writes `not json`, then the invocation is unreadable with a reason naming JSON. When the command writes `{"status": "ok", "seed": 7}`, then the invocation is unreadable with a reason naming `status`. In all three cases the overall verdict is fail.

### Scenario: The budget is enforced per invocation
- S12 (R9): Given budget_seconds 1 and a fixture command that sleeps 5 seconds before writing a passing result, when the verification step runs, then the first invocation is killed and recorded `budget_exceeded`, and the overall verdict is fail with a reason naming the budget.

### Scenario: A waived project runs no command and says so
- S13 (R10, R5): Given a project with a valid waiver (`reason` "content project, no runnable surface", `approved_by` "owner"), when an executed run reaches the verification position, then no verify command is invoked, the run proceeds to the reviewers, and the report's `verification_surface` shows status `waived` with that reason and approver and no `pass` verdict.

### Scenario: The builder cannot weaken the surface mid-run
- S14 (R6): Given a project whose base ref anvil.yaml declares the S7 verify block, and a builder that rewrites anvil.yaml on the work branch to replace the verify block with a waiver, when the verification step runs, then it runs the base ref verify block (three invocations are recorded) and the report's `verification_surface` names the base ref it resolved from.

### Scenario: New scaffolds declare a waiver
- S15 (R11): Given a fresh directory, when `init_project` runs, and separately when `new_project` runs with a catalog blueprint, then in both cases the R3 function reads the written anvil.yaml as `waived`, with `approved_by` `"scaffold"` and a `reason` equal to the anvil/config.py constant.

### Scenario: The factory declares its own surface
- S16 (R12, R5): Given the factory root anvil.yaml at the end of the build, when the R3 function reads it, then the status is `waived`, `approved_by` is `"owner (wo-gh-57 amendment 2, 2026-12-19)"` and `reason` is non-empty. `git diff <base> -- anvil.yaml` shows only the added `verify_waiver` key, and every other top-level key keeps its base value.

## Evidence the run must produce
- tests/test_verification_surface.py, with one or more tests per scenario S1 to S16. Each test names its scenario id in its name or docstring.
- S4 and S5 drive the CLI entry path, following the precedent of checks-gate loopback round 3.
- The checks gate passes with the full existing suite green.

## Out of scope
- Writing verify blocks or waivers for existing projects (project-reports/*, onboarded projects). The factory's own anvil.yaml is covered by R12 and is the only existing config this order touches.
- Changing anvil/onboard.py or anvil/blueprints.py so that blueprints carry their own verify blocks.
- Swimlane rendering of the verification step, and any change to reviewer packets.
- What a project's bite fault is. The project chooses it, and ANVIL only requires that bite mode reports `fail`.
- Protecting the project's verify script from builder edits beyond R6. The script is project code, and the reviewers judge it.

## Write set
As filed in the owner amendment of 2026-12-17, extended by owner amendment 2 of 2026-12-19:
- anvil.yaml at the factory root (R12, only the added `verify_waiver` key)
- .openspec/specs/verification-surface/spec.md
- anvil/config.py (R1 to R4, R11 constant)
- anvil/pipeline.py and anvil/line.py (R5)
- anvil/quality.py (R7 to R9)
- templates/ and anvil/scaffold.py (R11)
- tests/test_verification_surface.py (new)
- work_orders/wo-gh-57.json

No existing test may be edited. No other protected path may change.

## Open: blocks the build until the owner decides
1. **Call-site gap (still open after amendment 2).** R5, R7 to R10 and scenarios S4 to S8, S13 and S14 need call sites on the real run path. No file in the write set has one:
   - `anvil/pipeline.py` only parses the pipeline file. It never sees the project config or the run state.
   - `anvil/runner.py` uses `anvil/line.py` only for `run_preview` (runner.py:2122, a preview step that runs only when one is configured). It imports only packet-section helpers from `anvil/quality.py`.
   - `anvil/cli.py` calls `line` only for isolate, resume, approval and `exit_code`. None of these sits before intake spawns or after the pre-review gate.

   Attempt 1 of this run failed the checks gate on exactly these 7 scenarios, and attempt 2 stayed blocked for the same reason (runs/wo-gh-57/builder.output.md). The owner must do one of two things:
   - (a) Add `anvil/runner.py` (call sites only) to the write set. The R5 stop can sit in runner.py next to `resolve_base_ref_config` (around runner.py:1863), or in `anvil/cli.py` just before `run_pipeline` is called. Putting it in cli.py limits R5 to CLI-executed runs, which is what R5 says.
   - (b) Drop R5 to R10 and S4 to S14 from this order and file them as a follow-up order that carries runner.py.

   Refiring without one of these repeats the gate failure.

## Resolved
- **Item 2, the factory's own anvil.yaml:** amendment 2 put it in the write set. R12 and S16 cover it.
- **Item 3, existing CLI tests:** no adaptation is needed. Only `tests/test_autonomous_line.py` (13 `--execute` uses) and `tests/test_governed_delivery.py` (4) both drive `--execute` and write anvil.yaml. Both build their project with `init_project` (test_autonomous_line.py:71) and read-modify-write its anvil.yaml, so R11 gives them the scaffold waiver and R5 does not stop them. If the R5 stop is placed inside `run_pipeline` instead of at the CLI, tests that call `run_pipeline` directly with an executor on a hand-written anvil.yaml would also be affected and would need re-counting.

## Design choices the owner may overturn
- the bite protocol (`ANVIL_VERIFY_BITE=1` must yield `status: "fail"`);
- a `fail` from the first invocation gates the run like a checks gate failure (R9);
- the scaffold writes a waiver signed `"scaffold"` instead of a stub verify block (R11);
- the waiver fields `reason` and `approved_by`;
- resume does not repeat the R5 check;
- the factory gets a waiver signed in the owner's name under amendment 2, not a verify block (R12).
