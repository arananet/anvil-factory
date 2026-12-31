# Recovery from the last valid state

Status: review
Slug: last-valid-state

## Purpose

Apply decision 0021. The reference case is run 24 of Umbral, which held two
valid builds and ended on the evidence of a lost dispatch.

## Requirements

- R1. Keep the files, evidence and outcome record of each build that passes
  the replay. Restore only paths the builder touched, verify their digests
  and keep the copies outside the submitted project.
- R2. When a later attempt fails the replay, restore the last kept build and
  dispatch the builder with the failure. Two equal failures in a row end the
  builder's turn.
- R3. When the builder cannot continue, hand the best kept build to the next
  station and record a `build-restored` step. A build already judged in an
  earlier round stops the run as `no_progress`.
- R4. Changed evidence, contract errors before the replay, run limits and
  refused credentials stop the run as before.
- R5. Reserve one builder attempt per loopback, leaving the first pass at
  least two. Reserve two when that leaves the first pass four. Publish both
  numbers in the envelope.
- R6. Repeat a dispatch once when its runtime states an infrastructure
  failure and the budgets allow it. Record why on the step.
- R7. Never count a reviewer without a review as a verdict. Report the gap in
  `panel` and end as `panel_incomplete` when it remains.
- R8. Size every station of an order in one function. Preflight, the visual
  budget, the envelope and operator brokers read it.
- R9. Keep the full reservation of a lost provider request. Only the
  controller may release that stop, a bounded number of times. No other stop
  can be released.
- R10. Attribute a dispatch total to its attempts when they state no usage.

- R11. Deliver every finding of the panel to the builder, up to 60, and say
  how many were left out. An operator that compacts a packet carries the
  loopback feedback and the executed evidence whole.
- R12. Give reviewers the output of the checks gate and the input the replay
  dispatched. `reviewer-tests` reports weaknesses of files the builder cannot
  edit in `test_gaps`, as warnings for the owner.
- R13. Never repeat a dispatch whose answer was cut at its output limit.
- R14. Repeat a replay once when the browser could not deliver a click or tap
  to a ready control. Bound every question put to a failed page.

## Scenarios

- S1. Attempts pass, fail, pass, fail and get lost. The checks gate judges
  attempt 3 and the report names it.
- S2. A correction after the panel breaks the replay. The next attempt starts
  from the reviewed build.
- S3. A reviewer is lost once and answers the second time. The panel is
  complete. Lost twice, the run ends as `panel_incomplete`.
- S4. Evidence of a kept build changes. The run stops without recovering.
- S5. A provider request ends with HTTP 503. Its reservation stays spent and
  the next dispatch of the station completes.
- S6. The provider reports more tokens than attested. The stop is final and
  states both numbers.
- S7. A panel files 35 findings. The builder's packet carries all of them.
- S8. A review is cut at its output limit. It is dispatched once and the run
  ends as `panel_incomplete` naming the limit.
- S9. A page blocks its main thread on the first press. The replay fails in
  under 40 seconds and says so.

Run `python -m pytest tests/test_last_valid_state.py tests/test_metering.py tests/test_production.py`.
