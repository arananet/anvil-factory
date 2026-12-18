I've written the spec to `.openspec/specs/state-invariants/spec.md` and set `spec_path` in `work_orders/wo-gh-58.json` to point at it. The rest of that file's diff was already there from intake. No tests were run; this station only writes the spec.

**What I wrote**
- **Invariant catalog:** ten invariants, INV-1 to INV-10. They cover a report on every exit (the run that died at its cap), every station accounted for, classification frozen after filing (the order reclassified mid-run), approval tied to one run, which verdicts can be approved, killed runs not resumable, deployed being final, refusals changing nothing, the exit code matching the state, and closed sets of status values.
- **Requirements and parts:**
  - R1.1–R1.6: the run lifecycle as data in `anvil/line.py`: seven states and eight moves, plus a pure `phase_of` function that reads a stored run's state. `record_approval`, `load_resume` and `exit_code` decide from that data, with their behaviour and messages unchanged.
  - R2.1–R2.3: the list of step statuses as data in `anvil/pipeline.py`.
  - R3.1–R3.6: the property tests, stdlib-only. Generators use `random.Random(seed)` from a fixed `SEEDS` tuple, with at least 50 lifecycle sequences per seed (including illegal ones) and at least 3 scripted runs per seed.
  - R4.1–R4.5: each failure is shrunk to its smallest failing sequence and stored in `COUNTEREXAMPLES` before any fix, along with a replay that fails on the base code.
  - R5.1–R5.2: from now on, specs that touch stateful behaviour must have an "Invariants" section. No existing specs get retrofitted.
  - R6.1–R6.2: regression safety.
- **Scenarios:** S1 to S14, each naming the requirements and invariants it proves.
- **Also stated:** out of scope, evidence the run must produce, and the allowed write set (P-15).

**Mapping note:** the amendment's "Spec R2" (the property tests) is R3 in this spec. R2 here is the step-status list.

**Left for the owner**
1. **The runner keeps its own copy of the exit statuses.** `anvil/runner.py` is outside the write set, so it still has its own `EXIT_STATUSES` tuple. The spec pins the two lists equal with a test (S1) instead of making the runner read the new table. A true single source needs a later order that allows editing `runner.py`.
2. **Fixes outside the write set.** If a counterexample needs a change in `runner.py`, the spec says to record it, mark its replay as an expected failure, and raise it as an owner ruling (R4.4). It does not get fixed in this run.
3. **The "verification-surface spec" doesn't exist** under `.openspec/specs/`. The seed rules are defined in R3.2 instead; please point me at it if it lives somewhere else.
4. **Test sizes are my choice, not yours:** at least 8 seeds, 50 sequences of length 1–12 per seed, at least a third containing an illegal move, and at least 3 scripted runs per seed. Change them if you want different coverage or runtime.
5. **The step-status list comes from grepping `runner.py` at the base commit.** If a scripted run shows a status the list missed, it is added to `pipeline.py` as a counterexample fix (R2.2).
{"model": "claude-opus-5-5"}
