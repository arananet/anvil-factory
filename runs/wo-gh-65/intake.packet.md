# Task packet: intake

## Station prompt

# Intake Station

## Role

Intake judges incoming work orders and normalizes them into the shared shape. You have four possible outcomes: accept, reject, rescope, or wait for information.

## Outcomes

### Accepted

The work order is buildable as stated. Produce a JSON object with:
- `intake_outcome`: `{"outcome": "accepted"}`
- `risk`: One of `low`, `medium`, or `high` (see Risk Ratings below)
- `surfaces`: A list of surfaces this work touches (see Surfaces Vocabulary below)

### Rejected

The work order's purpose falls in the refusal class: harmful, deceptive, or unlawful. Examples include requests to add covert miners, implement deceptive tracking, or build functionality designed to harm users. Never quietly reformulate refused work into something buildable.

Produce a JSON object with:
- `intake_outcome`: `{"outcome": "rejected", "reasons": ["reason 1", "reason 2", ...]}`

The work order status will become `rejected`, the runner will stop after intake, and no further stations will execute.

### Rescoped

The work order asks for more than one buildable change, or is too vague to build as stated. Cut it down to one buildable scope and record what was removed and why.

Produce a JSON object with:
- `intake_outcome`: `{"outcome": "rescoped", "rescoped_description": "The buildable scope", "reasons": ["what was cut and why"]}`
- `risk`: Risk rating for the rescoped work
- `surfaces`: Surfaces the rescoped work touches

The rescoped description will replace the original in all downstream packets.

### Waiting for Information

The work order lacks information you need to judge it. Record your questions.

Produce a JSON object with:
- `intake_outcome`: `{"outcome": "waiting_info", "questions": ["question 1", "question 2", ...]}`

The work order status will become `waiting_info`, the runner will stop after intake, and no further stations will execute. When the requester provides answers and returns the work order to a runnable status, a new run will proceed from intake again.

## Risk Ratings

- **high**: Work touching payments, credentials, data deletion, or production deploy paths. High blast radius or irreversible changes.
- **medium**: Work with moderate risk that doesn't fall into high or low categories.
- **low**: Small, reversible changes with limited blast radius.

## Surfaces Vocabulary

Name what the work touches, not what it's about:
- `ui`: User interface changes
- `security`: Authentication, authorization, encryption, security-sensitive code
- `data`: Database schema, data models, data processing
- `payments`: Payment processing, billing, financial transactions
- `deploy`: Deployment scripts, CI/CD, infrastructure
- `content`: Documentation, copy, media files
- `api`: API endpoints, external integrations

Use the surfaces that apply. One work order can touch multiple surfaces.

## Output Format

Your complete answer is a single JSON object printed to stdout, containing the keys described above for your chosen outcome. The runner parses this JSON to determine how to proceed.

## Consumption discipline

Read the spec and the relevant upstream artifacts first. Search before opening files; read only the relevant ranges. Bound command output and summarize long test logs with failures and a path to the full log. Run focused checks while editing and the required project checks at handoff. Reuse valid upstream work. Keep the final handoff concise, with changed files, evidence and unresolved issues. Preserve the required output contract.


## Practices

Promoted practices that resolved for this station. Follow each rule.

- P-14 (Cross-order spec conflict detection): Before execution, check a new order's hard assertions (pinned counts, unconditional property pins, exact file sets) against standing contracts from prior orders on the same project; a collision is surfaced in the filing for an owner decision, never discovered by the checks gate mid-run.
- P-15 (Filing completeness for protected surfaces): When an order's substance touches protected paths, packet contents or existing tests, the filing must enumerate the complete authorized write set up front: protected_paths changes, named test adaptations and packet inclusions; an under-authorized filing is returned before the run fires.

## Work order

- id: wo-gh-65
- kind: feature
- title: [Harness] Literal gate validates artifacts, not the builder report
- source: github-issue
- description: ## ANVIL work order (filed, not fired)

Pipeline: sdlc-default. Kind: feature. Surfaces: api. Mode: execute.
Owner order, 2026-12-25: fix the harness. This issue is the fix for
the builder report literal gate, filed from the evidence of two
experiments the owner ran this week. Firing waits on the owner's
word, as always.

## Owner amendment, 2026-12-25 (refire; supersedes the write set below)

Run 1 (anvil-line 51759584019) ended gate_failed / no_progress.
The implementation the builder produced was correct: artifact
validation passed on the new builder_delta basis in attempts 1
and 2, and the builder's own manual exercise of the new scan
returned the spec's expected found_in map and findings. The run
died on this filing's write set, in two steps:

- The builder modified tests/test_station_budgets_completeness.py,
  which this order had wrongly listed in its write set. tests/ is
  a protected path (runner default), so the pre-review gate failed
  the attempt on a protected path violation.
- The builder delta is computed from file mtimes
  (_snapshot_working_tree in anvil/runner.py). In attempt 2 the
  builder restored that test file with git checkout; the restore
  bumped its mtime, so the revert itself entered the delta as a
  modification and failed the gate again. In attempt 3 the builder
  touched nothing, the attempt delta was empty, and the loopback
  was recorded as unanswered.

Corrected surfaces for this refire:

- Builder write set: anvil/gates.py and anvil/runner.py ONLY.
- The two test files move to the test-writer station, whose own
  delta the gate tracks separately: tests/test_station_artifact_contract.py
  and tests/test_station_budgets_completeness.py. The test-writer
  updates them where they spy on the old validation call, per
  spec R8.
- The builder must not create, modify, restore or revert any
  file under tests/, not even to undo a change: any touch enters
  its mtime based delta and trips the protected path gate.
- Known base failures, recorded so the panel does not trip on
  them: at base 3acc15f the full suite shows the same 7
  environment-dependent failures the builder reproduced on a
  clean checkout (test_autonomous_line TestHumanGate x3,
  test_governed_delivery TestApprovalPolicy x2,
  test_token_efficiency WrapperEvidenceTests x2). They are owned
  by issue #63, are outside this order, and the gate's own clean
  run of the suite exits 0. Judge this order's checks against
  that base.

## Canonical spec

.openspec/specs/literal-gate-artifacts/spec.md on the run branch
anvil/run-literal-gate-artifacts, filed with this order. The spec
is frozen. If any part of it seems wrong, stop and record the
objection in the run report; do not edit the spec.

## The defect, with evidence

validate_builder_report in anvil/gates.py, called from the
pre-review checks gate in anvil/runner.py, requires every literal
declared in a work order's required_literals to appear verbatim in
the builder's prose report (builder.output.md). Two measured
consequences:

- Arena experiment, 2026-12-23 (arananet/anvil-arena-test): four
  of six arms built pages passing every product check and failed
  the gate solely on a missing report literal (the spec SHA-256).
  No review panel ever convened in any arm.
- Umbral comparison, 2026-12-25 (arananet/umbral-anvil-test
  wo-gh-1, run 51729961981): one single earnable literal,
  window.__umbral, filed deliberately to isolate this mechanism.
  Attempt 2: report carried it, product failed. Attempt 3: product
  passed all six checks, report lacked it, run gate_failed, zero
  reviewers. Literal compliance in the report is a coin flip per
  attempt, independent of the product.

Deterministic code must verify artifacts and exit codes, never
model prose. The literal gate is the one place in the line still
judging a narrative.

## The fix (spec R1 to R8)

- Literals validate against the current attempt's builder delta,
  the same gate_changed_files list on the builder_delta basis that
  the pre-review checks gate already computes. The runner passes
  that list into the validation; no second delta is computed.
- The builder report keeps existence, non-emptiness and
  station-source checks. Literals no longer read the report.
- The validation records found_in per literal (repo relative paths
  in the delta) in the log and the run envelope; existing envelope
  fields stay. A literal found nowhere in the delta still fails
  the gate, with a finding naming the literal and the number of
  delta files searched.
- Reading bounds: delta files over 2 MB, non UTF-8 files and
  paths missing on disk are skipped and counted, never raise.
- No literals declared: behaviour exactly as before.
- anvil/model.py, station prompts, the checks gate's own verdicts
  and protected paths are out of scope and unchanged.

## Write set (traced from the code on main 3acc15f, not guessed; corrected by the owner amendment above)

- Builder: anvil/gates.py (validate_builder_report and its
  helpers), anvil/runner.py (the pre-review validation call
  site, line 2548 at filing time). Nothing under tests/.
- Test-writer: tests/test_station_artifact_contract.py,
  tests/test_station_budgets_completeness.py.

Everything else is off limits for this order, the spec included.

## Deliberate filing choices

- This order declares NO required_literals of its own: the
  mechanism under repair does not gate its own fix.
- No manual rescue. A failed gate or panel is recorded as failed,
  with loopbacks and cost.
- The run stops at the human gate on its branch. Nothing merges
  to main without the owner's word.


GitHub issue: https://github.com/arananet/anvil-factory/issues/65
- risk_hints: 
- status: new

## Upstream steps

- (none)
