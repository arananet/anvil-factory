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
stop execution. Existing orders run normally when the variable is unset.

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
