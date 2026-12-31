# 0021: A run recovers from its last valid state, and never blames the product for the runtime

Status: adopted 2026-12-31 by the owner, after run 24 of wo-gh-1. Operator change outside the line.

## Context

Run 24 of wo-gh-1 paid five builder attempts. Attempts 1 and 3 passed the replay on every viewport. Attempts 2 and 4, asked to improve them, broke the desktop route. Attempt 5 was lost with its provider request. The checks gate judged the last attempt, so the run ended `gate_failed` while it held two valid builds. In runs 16 and 21 one reviewer exceeded its attested input bound, the broker stopped and every later reviewer failed in cascade. The report showed a rejection where there was no verdict.

Nothing in the line knew which build was good, and a lost request, a refused one and a bad answer all read the same.

## Decision

- The runner keeps every build that passes the replay. A revision that fails it is discarded whole, and the next attempt starts from the last build that passed, with the failure as feedback. The functional replay always decides before the visual inspection.
- The checks gate and the panel receive the best verified build of the run. Builds rank by correction round, then independent outcome checks, score, inspection and order. A build made after a review round answers its findings, so it ranks over an earlier one.
- The builder ending is not the product ending. Attempts used up, a timeout, the turn limit, an exhausted partition or an exhausted contract repair hand over the best build. The run says so in a `build-restored` step.
- These still stop the run: changed evidence, a missing or invalid inspection before the replay, the run's own token and money limits, a runtime that refuses credentials, and a best build the checks or the panel already judged.
- The same replay failure twice in a row from the same build ends the builder's turn. A third attempt is the loop 0016 exists to prevent.
- Builder attempts are planned. The first pass gets the total less one per possible loopback, and always at least two. Each correction round releases one.
- An infrastructure failure is stated by the runtime, never guessed. The dispatch is repeated once, inside the same budgets. For a reviewer, any dispatch that ends without a review is a gap in the panel. It is asked once more and never counted as a verdict. A panel that stays incomplete ends the run as `panel_incomplete`.
- One function sizes an order. Everyone else checks against its number.

## Relation to earlier decisions

0020 repairs an output outside a closed contract, with the validator error as feedback. This decision repeats a dispatch that produced no output, with the same packet. The two counts are separate. 0016 keeps its three stops. 0014 keeps its partitions: a repeated dispatch is refused when its partition is empty.

## Consequences

- Human approval is still required. A restored build is a candidate, not an approval.
- A lost provider request costs its full reservation, since the provider may have billed it. A run can therefore cost slightly more than it measures, never more than its cap.
- A run that ends with a valid build says which attempt it is, so the owner judges that build and not the last failure.
