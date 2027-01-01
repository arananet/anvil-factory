# 0025, The owner decides the size

Adopted 2027-01-01.

## Context

Umbral run 53192717959 asked for a whole game. Intake answered `rescoped`, kept one screen and noted that the reference images were not attached. Its instructions told it to cut anything larger than one change, and nobody had told it that the owner had already approved the size. The frozen order no longer matched, so the next stations failed one by one. It cost 2 cents and built nothing. The rehearsal missed it because its intake always accepts.

## Decision

- `approved_scope` in `anvil.yaml` lists the orders whose size the owner already decided. It is read from the base ref.
- For those orders intake may accept, reject a harmful purpose or ask for a missing fact. A `rescoped` answer breaks its contract and goes back for correction, at most twice. After that the run stops at intake.
- Orders outside the list behave as before.
- A rehearsal plays the bad answer first, so the correction path runs before money does.

## Limits

A rehearsal proves the line, not the judgment of a model. A station can still answer in a way nobody has played yet.
