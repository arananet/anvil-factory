# Outcome controls for executable specifications

The status page shows outstanding delivery evidence for current orders. A confirmed delivery
requires an approved report, a merge record with the same nonempty run ID and
`merged: true`, a verified or healthy deployment and at least one passing verification
command with no failures. Use a live check that identifies the deployed revision.
ANVIL cannot tell whether an arbitrary command actually contacted production.
Legacy reports without dates or pricing show unknown values. The age starts at the
first successful builder execution in the run. Archived runs are excluded.

## Operator setup

For fixed-price station executions, set `ANVIL_POLICY_DIR` in the runner environment
to an absolute operator-owned directory outside the project. Keep it set on resume.
Each executed order needs a file named `<work-order-id>.json`. Missing policy files
stop execution. Local development orders can run without the variable. Production refuses missing policies.

Use a separate restricted executor identity or container with access only to the
project. Deny it access to this directory and the runner process. Run the submitted
artifact in an isolated environment behind the probe. The runner checks paths and
keeps expected private outputs out of packets. It does not establish OS isolation.
A same-user unrestricted shell can read or alter operator files. Use a trusted probe
that limits output, does not load project tests and cannot be modified by the builder.

Example for a small pipeline with intake, spec writer, builder and one reviewer

```json
{
  "anchor": "Normalize SKU text to uppercase ASCII, preserving leading zeroes.",
  "examples": [{"input": "a001\n", "expected": "A001\n"}],
  "holdouts": [{"input": "00ab9\n", "expected": "00AB9\n"}],
  "probe": "observe-sku",
  "builder_attempts": 3,
  "cap_cents": 150,
  "fixed_fee_cents": {"intake": 10, "spec-writer": 20, "builder": 30, "reviewer-spec": 30},
  "station_cents": {"intake": 10, "spec-writer": 20, "builder": 90, "reviewer-spec": 30}
}
```

The executable probe lives under the operator directory. It receives the absolute
project path as its sole argument and one scenario on stdin. It has 30 seconds to
return zero and emit the expected text on stdout, including trailing newlines.
A trusted probe could call an isolated preview service that runs the submitted
revision. Holdout inputs reach the product. Keep credentials out of scenarios.

The first execution returns public observations to the builder. A second dispatch
is mandatory. The report stores observations, builder notes and separate public
reference and private scenario verdicts. Comparison is exact text equality.
The operator supplies examples and anchors. Intake and spec writing receive
instructions to expand intent into criteria. Visual judgement still requires
a separate reviewer. A failed comparison uses another funded attempt if available.
A probe error or a change to test-writer files stops review. Approval and fresh
verification are required before deployment.

Every executor dispatch incurs its configured fixed fee, including failed calls.
Include every agent station that can run. Missing fees block dispatch. The
transaction in `charges.sqlite` commits before invocation, so a crash in that
interval conservatively consumes the fee. Preserve the ledger across restarts.
Use a dedicated directory per project and immutable order IDs. The cap covers
the sum of station fees across reruns of that order. It cannot cap variable
provider bills or individual model calls inside an executor. Never substitute an
estimated average cost for a guaranteed dispatch price.

Run `python -m unittest tests.test_outcomes` for the local regression checks.

## Production rollout

Both production workflows set `ANVIL_PRODUCTION=1`. Local development runs
remain available without an operator. A standard hosted runner has no protected
policy directory and will refuse production. Before enabling the line, provision
a trusted ephemeral runner with a project-specific, persistent POSIX volume.
Set the Actions variables `ANVIL_OPERATOR_RUNNER` to its label and
`ANVIL_POLICY_DIR` to the absolute mount outside the checkout and its worktrees.
Restrict runner access to trusted workflows and reviewed branches. Never mount
this volume for submitted programs. Use separate isolation for project commands,
checks and previews. A directory path alone cannot provide process isolation.

Run `python -m anvil.cli prepare PROJECT OPERATOR ORDER "intent"` against a
curated factory.json or trusted research adapter. Review its references and
criteria. The vocabulary fallback uses domain rubrics and reference tags.
The order policy must bind the lesson, examples, distinct private cases,
a probe, owner_minutes, release_adapter, builder_attempts and repeatable.
Repeatable orders need repeats of at least two. Interactive orders also need a
matching frozen reference, visual judge, serving configuration, spec writer,
journey and assessment budget. Reserve for rechecks at approval and release.
Production enforces this at execution. Preparing an order does not provision
adapters, supply a commercial price guarantee or resolve ambiguous intent.

Provide a pinned isolated_runtime image, or an external isolated_runtime
launcher with isolation_verified set to true. The executable receives packet
and output paths. It must isolate agent processes and forward only approved
capabilities. For remote execution use metered_gateway with
remote_isolation_verified set to true. The operator is responsible for
verifying both isolation claims. A launcher replaces the project command.
Never run untrusted code as the operator. Include contractual assessment fees
or explicitly attest that an assessment runs free.

### Operations

- `python -m anvil.cli portfolio PROJECT [PROJECT ...] --watch` shows outstanding
  orders first, flags seven-day inventory and reports missing dates and costs.
  Add --html /private/board.html for a browser dashboard. Keep the output outside submitted trees and restrict access. Omit --watch for a weekly snapshot. The monthly counts cover current reports.
  Keep ANVIL_POLICY_DIR available for reconciliation with durable release receipts.
- `python -m anvil.cli approve PROJECT ORDER --by LOGIN --release-minutes 4`
  releases the approved revision. Use actual total filing, ruling and review
  minutes. In the factory workflow use `/anvil approve 4` with the actual time.
  This requests merge, deployment and live verification. There is no automatic
  merge on an unattended successful run. The adapter must deduplicate actions
  and verify the live revision. Use `release PROJECT ORDER --monitor` to recheck.
- `python -m anvil.cli reject PROJECT ORDER --by LOGIN --minutes 4 --reason quality`
  closes that packet. Other reasons are scope and cost. File a new run to retry.
- `python -m anvil.cli metrics OPERATOR` reports iteration use, satisfaction,
  excellence and quality rejection by domain. Missing outcomes remain unresolved.
  Prompt practices with no delivery gain across both practice_window cohorts
  enter the domain's .inbox on the operator volume. Review revisions before
  reintroducing them. Deterministic safety gates are excluded.

For factory changes set changes_factory to true in the operator filing policy.
Supply mechanism with metric (delivery_rate, excellence_rate, usd_per_delivery
or owner_minutes_per_delivery), positive absolute improvement and a verify
plan describing the comparison. This classification is operator supplied.
Quarterly metrics compare settled orders in the same domain and calendar quarter,
with at least two orders in each cohort. Treat retirement suggestions as signals
for owner review. They are observational and never silently remove safety gates.
