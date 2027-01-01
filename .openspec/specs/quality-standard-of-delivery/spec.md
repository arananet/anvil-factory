# Quality standard of delivery

Status: review
Slug: quality-standard-of-delivery

## Purpose

Apply decision 0022 to every project without setup. The reference case is run
53055190116 of Umbral, approved by the panel and refused by the owner.

## Requirements

- R1. Before the first paid call, refuse an order whose brief forbids colour
  while its reference has colour, unless `reference_authority` is set.
- R2. Require `conflicts` in the craft plan when there is a reference. Apply
  the ruling side to test-writer, builder and every reviewer.
- R3. Stop with `owner_ruling_needed` before building when an existing project
  file enforces the brief against the reference.
- R4. Count graded attempts that raise neither the lowest score nor the mean
  by 0.15. At two, ask for a change of technique. At three, end the run as
  `below_reference` with the best build and no panel.
- R5. Turn `approved` into `below_reference` when the independent checks did
  not pass and no human approved.
- R6. Report `quality` as met, below_reference, not_measured or
  not_applicable. A visible product that is not measured requires a human.
- R7. Write `quality.png` with the references and all recorded screens. Name
  screens that differ 5 percent or more from the accepted ones.
- R8. Keep the owner's answers under `quality/`. Exit 1 when the judge
  accepts a case the owner refused.

## Scenarios

- S1. The six score sets of the reference run count 0, 0, 0, 1, 2, 3.
- S2. All reviewers pass and the lowest score is 6 of 8. The verdict is
  `below_reference` and the exit code is 1.
- S3. Four attempts score the same. The fourth is told to change technique and
  no reviewer is called.
- S4. The brief is monochrome and the reference teal. Nothing is dispatched.
- S5. An interface order has no grader. It is approved with a human required.

Run `python -m pytest tests/test_standard.py` with the visual extra.
