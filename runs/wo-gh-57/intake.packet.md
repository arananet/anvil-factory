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

- id: wo-gh-57
- kind: feature
- title: Verification surface: every project declares how the line runs it, or a waiver
- source: github-issue
- description: Adopts point 3 of Addy Osmani's Claude Code practice review (owner's order, 2026-12-16): ANVIL requires checks and evidence but never required that a project be built so the line can exercise it. A game can pass every station and reach the human gate unplayed. This order makes the verification surface a spec-level requirement: a verify block in anvil.yaml (command, seed, budget, machine-readable result) or an explicit waiver, intake enforcement, a determinism double-run check, and a QA bite test proving the surface can fail. Spec first, on the run branch: .openspec/specs/verification-surface/spec.md. Staged by the operator; firing is the owner's word.

## Owner amendment, 2026-12-17 (answers the intake P-15 stop)

Write set for this order: `.openspec/specs/verification-surface/spec.md`, `anvil/config.py` (verify block parsing), `anvil/pipeline.py` and `anvil/line.py` (intake enforcement), `anvil/quality.py` (determinism double-run and bite test), `templates/` and `anvil/scaffold.py` (new scaffolds declare verify or waiver), `tests/test_verification_surface.py`, plus `work_orders/wo-gh-57.json`. No other protected paths.

## Owner amendment 2, 2026-12-19 (write set extended; refire approved)

The write set for this order additionally includes the factory root `anvil.yaml`, so the line can declare the factory's own `verify` block or waiver there, as this order's R5 enforcement requires once it lands. All other write-set entries from the 2026-12-17 amendment stand unchanged. No other protected paths.

GitHub issue: https://github.com/arananet/anvil-factory/issues/57
- risk_hints: 
- status: new

## Upstream steps

- (none)
