# Builder: wo-gh-16 refire, attempt 2 (loopback from checks-gate completeness)

## Outcome
The parser, the review file format, the canonical contract wording, routing and the pipelines are **unchanged** (spec Refire V2, S8). I verified that every scenario S1 to S6, L1 and L2 still holds on current main. Attempt 1 has the full per-scenario evidence: `runs/wo-gh-16/attempts/1/builder.output.md`. I re-ran it on this tree (see Verification).

Attempt 1 was verification only, as Refire V1 allows. The completeness precondition (station-budgets-completeness R4, `anvil/runner.py` `completeness_gaps`) still sent it back: "run delta file list for attempt 1 is empty: the builder changed no file". That precondition snapshots the tree outside `runs/`, so a builder report alone never counts as a change. This attempt fixes the residual defect that this run's evidence shows, inside the builder write set.

## Changed files, each mapped to a defect
- **docs/EXECUTION.md** (the completeness precondition list). Defect: the docs said only "the attempt's delta file list is not empty". They did not say that the delta leaves out `runs/`, or that a verification-only builder attempt therefore fails the precondition even when its spec accepts verification-only output. Evidence: `runs/wo-gh-16/attempts/1/checks-gate.pre-review.output.md` and the loopback reason in `runs/wo-gh-16/builder.packet.md`. Spec clause: Refire V1 and S7 (a verification-only output is complete). This conflicts with station-budgets-completeness R4 and S8 (an empty delta fails). The change is documentation only, and gate behaviour is unchanged.
- **CHANGELOG.md** (Unreleased). Records the refire and the documentation fix above, and flags the R4 versus verification-only overlap for an owner ruling.

## What I deliberately did not change
- I left `completeness_gaps` in `anvil/runner.py` alone. Relaxing the empty-delta rule would change another spec's requirement (station-budgets-completeness R4, S8) without that spec's authority, and its tests are protected. The owner should rule on this. See Open.
- Parser functions (`parse_review`, `_review_object`, `owner_ruling_value`), `validate_review_file` in `tools/claude_station.py` and the reviewer prompts are untouched.

## Verification commands (final tree)
- `env -i PATH=$PATH HOME=$HOME python -m unittest discover -s tests -p 'test_*.py'`: `Ran 909 tests in 84.153s` / `OK (skipped=28)`
- `env -i PATH=$PATH HOME=$HOME python -m unittest tests.test_review_parsing_integrity`: `Ran 21 tests in 1.264s` / `OK` (S1 to S6, L1, L2)
- `ANVIL_WORK_ORDER_ID=wo-gh-16 python -m unittest tests.test_review_parsing_integrity_refire`: `Ran 11 tests in 0.111s` / `OK (skipped=5)`. S7 and S8 run now. S9 and S10 skip until report.json records an exit_status.
- `git diff --name-only 41c8a7819c -- anvil tools stations pipelines anvil.json`: empty.

## Open / not verified here
- **S9 and S10** (every expected reviewer counted from its review file, verdict approved, exit completed) can only be read after the reviewer panel and the approver have run. The builder cannot verify them.
- **Owner ruling needed**: station-budgets-completeness R4 rejects any builder attempt that changes no file outside `runs/`. That makes a verification-only output, which Refire V1 explicitly accepts, structurally unable to pass the gate. This attempt passes only because the documentation fix is a real change. A future verification-only order will hit the same wall.
- Follow up, unchanged from attempt 1: unreachable duplicate reviewer contract block after `return text` in the `anvil/runner.py` packet builder. Removing it would change the canonical fragment count that S8 checks.
{"model": "claude-opus-5-5"}
