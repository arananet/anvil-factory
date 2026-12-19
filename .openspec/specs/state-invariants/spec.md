# State Invariants: a Named Catalog and Property Tests for the Run Lifecycle

Status: proposed
Slug: state-invariants
Work order: wo-gh-58 (https://github.com/arananet/anvil-factory/issues/58), with the owner amendment of 2026-12-17 and the owner ruling of 2026-12-19 (INV-11, R1.3, R1.5, S12, S14, S15)
Base ref: factory main 13244db35475b9a19dbd041bc69cf6487d806a45 (PR #55, decision 0019, merged)

## Roles
- implementer: builds the change described here
- reviewer: checks the change against this spec
- qa: checks the scenarios below with tests
- product_owner: owns the purpose and accepts the result

## Purpose

A run is a state machine: it is filed, it runs, it exits, a human may approve it, it may resume, it may deploy. The factory's worst failures were failures of state and accounting: a run that died at its token cap without a report, and a filed order reclassified mid-run. Today the legal moves are spread across anvil/runner.py and anvil/line.py as conditionals, and no test checks sequences of moves, only hand-picked single paths. This order does three things. It names the invariants in a catalog, so a spec, a test and a review can cite them by id. It declares the allowed lifecycle transitions once, as data. It proves the invariants with seeded, generated transition sequences built from the standard library only (owner amendment: no Hypothesis, `pyproject.toml` dependencies stay `[]`). When a generated sequence breaks an invariant, the smallest failing sequence is recorded as a test before any fix lands.

## Terms
- phase: one of the run lifecycle states in R1.1.
- event: one of the lifecycle moves in R1.2.
- transition table: the data declared by R1 in anvil/line.py.
- step status: the `status` value of one entry in a report's `steps` list.
- scripted run: a run driven through `anvil.runner.run_pipeline` with a fake runtime (no network, no model), as tests/test_continuous_run_accounting.py does.
- counterexample: a generated sequence, with the seed that produced it, that breaks a named invariant.
- minimal failing sequence: a counterexample from which no single event can be removed with the sequence still breaking the same invariant (1-minimal, R4.3).

## Invariant catalog

Each invariant has a stable id. Specs, tests and reviews cite these ids. The ids never change meaning: if an invariant is retired, its id is retired with it and never reused.

- INV-1 (report on every exit): once a run leaves phase running, by any exit status, `runs/<id>/report.json` exists and parses as a JSON object, its `exit_status` is a member of `anvil.runner.EXIT_STATUSES`, and its `termination_reason` is a non-empty string.
- INV-2 (every station accounted): in a finished report, every station of the pipeline's `topological_order()` has at least one step entry. No station that comes after the station in flight at the exit has a step status other than `not_run`.
- INV-3 (classification frozen after filing): across a run, the work order's `id`, `kind`, `title`, `source`, `description` and `risk_hints` in `work_orders/<id>.json` equal their filed values. `risk` and `surfaces` change only through the intake step, and once intake has run they do not change again in that run.
- INV-4 (approval binds one run): an approval record is honoured only when its `run_id` and `work_order_id` equal the current report's. A new run of the same work order voids every earlier approval for resume.
- INV-5 (approval needs an approvable verdict): `record_approval` succeeds only for a verdict in `APPROVABLE`, or in `APPROVABLE_WITH_OVERRIDE` with the override flag. Every other verdict is refused, and so is any run already deployed with a status other than `deploy_failed`.
- INV-6 (a killed run is not resumed): `load_resume` refuses a run whose `exit_status` is present and not `completed` unless an approval for that run is recorded.
- INV-7 (deployed is terminal): once `deployment_status` is set to anything other than `deploy_failed`, every approve and every resume is refused.
- INV-8 (refusal changes nothing): when `record_approval` or `load_resume` refuses (raises ValueError), the bytes of every file under `runs/<id>/` are what they were before the call.
- INV-9 (exit code agrees with phase): `exit_code(report, executed=True, work_order_status)` returns the code the transition table assigns to the report's phase and verdict (R1.4) for every reachable state.
- INV-10 (closed vocabularies): every exit status in a report is in `anvil.runner.EXIT_STATUSES`, and every step status is in `anvil.pipeline.STEP_STATUSES` (R2). The exit statuses the transition table names are exactly the members of `anvil.runner.EXIT_STATUSES`.
- INV-11 (a failed deploy is not resumed without approval): `load_resume` refuses a run whose `deployment_status` is `deploy_failed` unless an approval binding that run (INV-4) is recorded, whatever the report's verdict, `exit_status` and `human_required`. Once such an approval is recorded the run is in phase `approved` and resumes through `(approved, resume)`. `TRANSITIONS` has no `(deploy_failed, resume)` entry. (Owner ruling 2026-12-19.)

## Requirements

### R1. The run lifecycle is declared once, as data, in anvil/line.py
- R1.1: anvil/line.py declares the phases as a module-level constant `PHASES`, exactly: `filed`, `running`, `intake_stopped`, `finished`, `approved`, `deploy_failed`, `deployed`.
- R1.2: anvil/line.py declares a module-level constant `TRANSITIONS`: a mapping from (phase, event) to the next phase. It contains exactly these entries. Each guard names the report fields the move requires and is declared alongside the entry as data, never as code elsewhere.
  - `start`: from every phase except `running` and `deployed`, to `running`. The move mints a new `run_id`, which voids earlier approvals (INV-4).
  - `intake_stop`: `running` to `intake_stopped`, with work order status `rejected` or `waiting_info` and exit status `intake_stopped`.
  - `exit`: `running` to `finished`, with an exit status from `anvil.runner.EXIT_STATUSES` other than `intake_stopped`, and a verdict.
  - `approve`: `finished`, `approved` or `deploy_failed` to `approved`, guarded by verdict in `APPROVABLE`.
  - `approve_override`: the same source phases to `approved`, guarded by verdict in `APPROVABLE_WITH_OVERRIDE` with the override flag.
  - `resume`: `approved` to `running` when the approval's `run_id` equals the report's. Also `finished` to `running` when exit status is `completed`, verdict is `approved` and `human_required` is false. There is no `resume` from `deploy_failed` (INV-11): a failed deploy is approved first, then resumed from `approved`.
  - `deploy_ok`: `running` to `deployed`, with a `deployment_status` other than `deploy_failed`.
  - `deploy_fail`: `running` to `deploy_failed`, with `deployment_status` `deploy_failed`.

  Any (phase, event) pair not in `TRANSITIONS` is illegal.
- R1.3: `record_approval` and `load_resume` take their accept or refuse decision from `TRANSITIONS` and its guards, not from separate conditionals. Their error messages, the approval record they write (schema `anvil/approval@1`, every field as at the base ref) and their signatures stay as at the base ref, with one exception the owner ruled on 2026-12-19 (INV-11). At the base ref, `load_resume` accepted a `deploy_failed` run with verdict `approved`, exit status `completed` and `human_required` false when no approval was on file. It now refuses that run with ValueError and this new message, exactly: "the run's deploy failed and no human approval is recorded for this run; run anvil approve first, or run the line again". Every other accept or refuse decision and every other message stays as at the base ref. `APPROVABLE`, `APPROVABLE_WITH_OVERRIDE` and `BAD_DEPLOYS` keep their names and members. The guards reference them; they are not copied.
- R1.4: anvil/line.py declares `EXIT_CODE_BY_STATE`, a data mapping from phase (and, for `finished`, verdict, `human_required` and step failure) to the exit code `exit_code` returns today. `exit_code` reads it. Its return value for every input stays what it was at the base ref.
- R1.5: anvil/line.py exposes `phase_of(report, work_order_status=None, approval=None)`, a pure function returning the phase of a stored run. It applies these rules in this order and returns the first that matches: `filed` for `report is None`; `intake_stopped` for work order status `rejected` or `waiting_info`; `deployed` when `deployment_status` is set and is not `deploy_failed`; `approved` when an approval binding the report's run (INV-4) is given; `deploy_failed` when `deployment_status` is `deploy_failed`; `running` when `exit_status` is absent and `verdict` is empty; `finished` otherwise. A binding approval therefore outranks `deploy_failed` (owner ruling 2026-12-19, so that `deploy_failed`, `approve`, `approved`, `resume` is reachable), and `deployed` outranks a binding approval (INV-7). A report that is not a dict raises ValueError naming the type.
- R1.6: An event or phase name that is not declared raises ValueError naming it. There is never a silent default.

### R2. The step-status vocabulary is declared once, as data, in anvil/pipeline.py
- R2.1: anvil/pipeline.py declares `STEP_STATUSES`, a frozenset of every step status the runner writes at the base ref: `executed`, `failed`, `timed_out`, `budget_exceeded`, `loopback`, `not_run`, `packet_ready`, `skipped`, `routed_out`, `carried`, `completed`, `interrupted`, `not_configured`. It also declares `RAN_STATUSES`: every member except `not_run`, `skipped` and `routed_out`.
- R2.2: If a scripted run produces a step status outside `STEP_STATUSES`, that is a counterexample to INV-10 (R4). The fix adds the status to `STEP_STATUSES` in anvil/pipeline.py; anvil/runner.py is not edited.
- R2.3: `Pipeline.topological_order()` and `Pipeline.validate()` behave exactly as at the base ref.

### R3. Every invariant is proved by seeded, generated sequences
- R3.1: tests/test_state_invariants.py is a new standard-library `unittest` file. It imports nothing outside the standard library, the `anvil` package and the existing `tests/` helpers. `pyproject.toml` dependencies stay `[]`.
- R3.2 (seed discipline): every generator is a `random.Random(seed)` instance built from a seed listed in a module-level tuple `SEEDS` in the test file. The tuple holds at least 8 integer seeds. No test reads the clock, `os.urandom`, the module-level `random` functions or an environment variable to choose a seed. Two runs of the file on the same tree generate byte-identical sequences.
- R3.3 (lifecycle sequences): for each seed, the file generates at least 50 event sequences of length 1 to 12 over the events of R1.2. Event arguments (exit status, verdict, override flag, `human_required`, deployment status, approving `run_id`) are drawn from the declared vocabularies. At least a third of the sequences contain at least one illegal (phase, event) pair. The file applies each sequence to a temporary project directory by writing `report.json` and the approval file the way the runner and `record_approval` do, then calls the real `record_approval`, `load_resume`, `exit_code` and `phase_of`. It checks INV-4 through INV-9 and INV-11 after every event: a legal event per `TRANSITIONS` succeeds and reaches the declared phase, and an illegal one raises ValueError and changes nothing.
- R3.4 (run sequences): for each seed in `SEEDS`, the file drives at least 3 scripted runs of the sdlc-default pipeline through `anvil.runner.run_pipeline`, using the fake runtime technique of tests/test_continuous_run_accounting.py. Each run's sequence of station outcomes is drawn by the seed from: executed, failed, station timeout, budget death mid-station, turn limit, uncaught error, intake rejected, intake waiting_info, checks gate failure, and an intake that returns `risk` and `surfaces`. After each run the file checks INV-1, INV-2, INV-3 and INV-10.
- R3.5: every test method names, in its name or docstring, the invariant ids and scenario ids it proves. Every INV id in this catalog is named by at least one test method.
- R3.6: tests/test_state_invariants.py contains no dash characters used as prose punctuation (the house rule the existing new test files keep): no "—", "–", or " - " in comments and docstrings.

### R4. A counterexample is recorded before any fix
- R4.1: When a generated sequence breaks an invariant, the builder records it in tests/test_state_invariants.py before changing anvil/line.py or anvil/pipeline.py to fix it. The record is an entry of a module-level tuple `COUNTEREXAMPLES`, each entry holding: the INV id (an id of this catalog, never a requirement id such as `R1.2`), the seed, the original sequence length, the minimal failing sequence as literal data, and one sentence of what broke. A dedicated test replays every entry and asserts the invariant holds. If a counterexample breaks a rule of `TRANSITIONS` that no catalog invariant states, the rule is added to the catalog with the next free INV id (R5.1) and the entry carries that id, as INV-11 was for the seed 11 counterexample `[start, deploy_fail, resume]`.
- R4.2: The builder report lists each counterexample: INV id, seed, the minimal sequence, and the output of the replay test run against the base ref's anvil/line.py and anvil/pipeline.py showing it fails there. A fix lands only with that failing replay on record.
- R4.3 (shrinking): the minimal failing sequence is produced deterministically by the test file's own shrinker. Starting from the counterexample, repeatedly remove the first single event whose removal still breaks the same invariant, until no single removal does. No randomness is used while shrinking.
- R4.4: If the fix a counterexample needs lies outside the write set (for example in anvil/runner.py), the builder does not fix it. It keeps the `COUNTEREXAMPLES` entry, marks the replay test `unittest.expectedFailure` with a reason naming the INV id and the file that needs the change, and says so in the builder report as a question for the owner. Reviewers treat this as an owner ruling (stop-futile-loops R1).
- R4.5: When no generated sequence breaks an invariant, `COUNTEREXAMPLES` is an empty tuple and the builder report says that no counterexample was found, with the seeds used.

### R5. Consumer specs name their invariants
- R5.1: From this spec on, a spec that adds or changes stateful run behaviour (a phase, an event, an exit status, a step status, the approval or resume rules, the report or state record) carries a section titled "Invariants". It lists each INV id it relies on, and states any new invariant with the next free INV id, which it adds to this catalog in the same order. Reviewer-spec holds new specs to this.
- R5.2: This order edits no existing spec other than this one. Specs that already exist are not retrofitted by this order.

### R6. Regression safety
- R6.1: The full factory suite (`python -m unittest discover -s tests -p 'test_*.py'`) passes. No existing file under tests/ is modified or deleted, measured by `git diff --diff-filter=MD` from the merge base of the run branch with factory main (13244db35475b9a19dbd041bc69cf6487d806a45 at this revision).
- R6.2: anvil/runner.py, anvil/observe.py, anvil/model.py and every file outside the write set are unchanged.

## Scenarios

- S1 (R1.1, R1.2, R1.6, INV-10): Given anvil/line.py, then `PHASES` equals the seven names of R1.1, every (phase, event) key of `TRANSITIONS` uses a declared phase and one of the eight events of R1.2, the set of exit statuses the table names (including `intake_stopped`) equals `set(anvil.runner.EXIT_STATUSES)`, and a lookup with event `"teleport"` raises ValueError whose message contains `teleport`.
- S2 (R1.5): Given `phase_of(None)` it returns `filed`. Given a report `{"run_id": "r1", "verdict": "approved", "exit_status": "completed", "human_required": True}` and no approval, it returns `finished`. The same report with approval `{"schema": "anvil/approval@1", "run_id": "r1", "work_order_id": "wo-x"}` returns `approved`. A report with `"deployment_status": "deployed_verified"` returns `deployed`. `phase_of([])` raises ValueError naming `list`.
- S3 (R1.3, INV-5, INV-8): Given a report with verdict `budget_exceeded` and exit status `budget_exceeded`, when `record_approval(project, "wo-x", "alice")` is called, then it raises ValueError with the base-ref message "the run ended budget_exceeded, which is not a decision a human can approve; fix the cause and run the line again", and no `human-approval.json` exists afterwards.
- S4 (R1.3, INV-4, INV-6): Given a report for run `r2` with exit status `owner_ruling_needed` and an approval file for run `r1`, when `load_resume` is called, then it raises ValueError containing "approval is for a different run". With no approval file, it raises ValueError containing "exit status owner_ruling_needed".
- S5 (R1.3, INV-7, INV-8): Given a report with `deployment_status` `deployed_and_healthy`, then `record_approval` with override and `load_resume` both raise ValueError containing "already deployed", and the bytes of `runs/wo-x/` are unchanged.
- S6 (R1.4, INV-9): For every combination drawn in R3.3, `exit_code` equals the value `EXIT_CODE_BY_STATE` assigns. The base-ref cases hold: `exit_code({}, False)` is 0, a work order status of `waiting_info` gives 4, verdict `approved` with `human_required` true gives 3, and verdict `packet_ready` with a failed step gives 1.
- S7 (R3.2, R3.3, INV-4 to INV-9, INV-11): Running `python -m unittest tests.test_state_invariants` twice on the same tree generates identical sequences, which a test proves by hashing the generated sequences of every seed and comparing two generations in one process. Every legal event succeeds, every illegal event raises ValueError and leaves the run directory byte-identical, and at least a third of the sequences contain an illegal pair.
- S8 (R3.4, INV-1, INV-2, INV-10): Given a seeded scripted run whose builder station dies at the token cap, then `report.json` parses, `exit_status` is `budget_exceeded`, `termination_reason` is non-empty, every station after the builder has status `not_run`, and every step status is in `STEP_STATUSES`. The same checks hold for every other seeded run sequence of R3.4.
- S9 (R3.4, INV-3): Given a filed work order with kind `feature` and `risk_hints` `[]`, and a scripted intake returning `{"intake_outcome": {"outcome": "accepted"}, "risk": "medium", "surfaces": ["data"]}`, then after the run `work_orders/<id>.json` still has kind `feature`, the filed title, source, description and `risk_hints` `[]`, and `risk` `medium` and `surfaces` `["data"]` as set by intake. No later station's step changes them.
- S10 (R2.1, R2.2, R2.3): `STEP_STATUSES` contains the thirteen statuses of R2.1, `RAN_STATUSES` equals it minus `not_run`, `skipped` and `routed_out`, and `load_pipeline` on pipelines/sdlc-default.json returns the same `topological_order()` as at the base ref.
- S11 (R4.1, R4.3): Given a synthetic invariant check that fails whenever a sequence contains both `approve` and `deploy_fail`, applied to the sequence `[start, exit, approve, resume, deploy_fail, start]`, the shrinker returns `[approve, deploy_fail]`. Given the same input twice, it returns the same output. The replay test runs every `COUNTEREXAMPLES` entry, and passes when the tuple is empty.
- S12 (R4.1, R4.2, R4.4, R4.5, INV-11): Every `COUNTEREXAMPLES` entry's id matches `^INV-\d+$` and is an id in the Invariant catalog of this spec; no other label (such as `R1.2`) is accepted. The seed 11 entry with minimal sequence `[("start", {}), ("deploy_fail", {"deployment_status": "deploy_failed"}), ("resume", {})]` carries `INV-11`. The builder report contains either the list of counterexamples with a failing base-ref replay for each, or the sentence that none was found with the `SEEDS` used. Any `expectedFailure` in the file names an INV id and a file outside the write set in its reason.
- S13 (R3.5, R5.1): A test parses this spec, collects every `INV-<n>` id in the Invariant catalog section, and asserts each appears in at least one test method name or docstring in tests/test_state_invariants.py. This spec itself carries the catalog that R5.1 requires.
- S14 (R3.1, R3.6, R6.1, R6.2): `pyproject.toml` dependencies are `[]`. tests/test_state_invariants.py imports only the standard library, `anvil` and `tests/` helpers, and contains none of "—", "–", " - " in comments or docstrings. The full suite passes. `git diff --name-only` from the merge base 13244db35475b9a19dbd041bc69cf6487d806a45 lists only paths in the allowed write set plus `runs/` and `status/` (the line's generated status pages, owner ruling 2026-12-19).
- S15 (R1.2, R1.3, R1.5, INV-4, INV-11): Given a report for run `r1` of `wo-x` with verdict `approved`, exit status `completed`, `human_required` false and `deployment_status` `deploy_failed`, and no approval file: `phase_of` returns `deploy_failed`, and `load_resume` raises ValueError with the message "the run's deploy failed and no human approval is recorded for this run; run anvil approve first, or run the line again", leaving `runs/wo-x/` byte-identical. An approval file for run `r0` gives the same refusal. After `record_approval(project, "wo-x", "alice")` succeeds, `phase_of` with that approval returns `approved` and `load_resume` accepts the run. The same report with `deployment_status` `deployed_and_healthy` and a binding approval gives `phase_of` `deployed`.

## Evidence the run must produce
- The full suite output (pass count, zero failures) and the focused `python -m unittest tests.test_state_invariants -v` output, in the builder report.
- The `SEEDS` used, and the counterexample list or the statement that none was found (R4.2, R4.5).
- For each counterexample, the replay test's failing output against the base ref's anvil/line.py and anvil/pipeline.py.

## Out of scope
- Any edit to anvil/runner.py, including making it read `EXIT_STATUSES` or `STEP_STATUSES` from the new tables. Until a later order allows that, the runner keeps its own tuple and S1 pins the two equal.
- Hypothesis or any other third-party dependency.
- Retrofitting "Invariants" sections into existing specs.
- New exit statuses, verdicts, phases visible to users, CLI flags or configuration keys.
- Changes to the live progress record (anvil/run-state@1), the events contract or the sinks.

## Allowed write set (P-15)
- `.openspec/specs/state-invariants/spec.md` (this file)
- `anvil/line.py` (R1)
- `anvil/pipeline.py` (R2)
- `tests/test_state_invariants.py` (new; R3, R4)
- `work_orders/wo-gh-58.json`
- `runs/wo-gh-58/` (the line's own run record)
- `status/` (generated by the line's own run commits, not by a station edit; owner ruling 2026-12-19)

No other protected path is touched. No existing test file is adapted.

## Invariants
This spec defines INV-1 to INV-11. The next free id is INV-12.
