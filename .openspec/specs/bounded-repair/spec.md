# Bounded station repair

Status: review
Slug: bounded-repair

## Purpose

Apply decision 0020 to closed station outputs. The reference case is
Umbral run 52622942682, where free-form surfaces ended the run at intake.

## Requirements

- R1. Rebuild the same station packet with the validator error. Permit at
  most two corrective dispatches per station across a run. Check the
  existing packet, call, token and monetary budgets before each dispatch.
- R2. Validate the whole candidate before changing the work order or
  handing off its artifact. A valid negative verdict is a decision.
  Missing files, execution failures and quality gates retain their own
  policies. A failed parallel review cannot authorize downstream work.
- R3. Read equivalences once from the filed project spec. Apply exact
  substitutions only, reject invalid declarations, validate the result
  and record source and target. No inferred aliases or model translation.
- R4. Checkpoint the rejected output, error and each subsequent attempt.
  Summarize actual repair dispatches by station in report.json. Budget
  refusals do not consume another attempt. Fail closed when exhausted.

## Project declaration

The optional JSON block below belongs in the file named by the order's
`spec_path`. A project may declare aliases for intake's `surfaces`,
`risk` and `intake_outcome.outcome`. Keys match exactly. Already valid
values cannot be remapped. A substitution costs no model call.

```anvil-equivalences
{"surfaces":{"browser interface":"ui","service endpoint":"api"}}
```

## Scenarios

- S1. Invalid surfaces followed by valid surfaces produce one repair,
  two billed attempts and a valid handoff.
- S2. Three rejections preserve the original result and both repairs.
  The next stage remains unexecuted.
- S3. A declared mapping is recorded. An undeclared value is rejected
  even if another value in the same output has a mapping.
- S4. A reviewer corrects its own JSON file. Channel prose cannot count
  as review evidence. An exhausted panel cannot approve the run.
- S5. A station that cannot afford its next repair stops before dispatch.

Run `python -m unittest discover -s tests -p test_bounded_repair.py`.
