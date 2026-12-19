# Observer report: wo-gh-58 (State invariants: catalog and property tests)

- run_id: 9564efac3a48404a96672b48d225efad
- base_ref: 13244db
- observed: 2026-12-19

## Verdict: nothing was released, so there is nothing to observe yet

My one input is the release record, and it does not exist:

- The deployer ended in `packet_ready`. There is `runs/wo-gh-58/deployer.packet.md` but no `deployer.output.md` and no release record.
- `report.json` has `deployment_status: null`, and `state.json` still says `state: running`.
- No merge or deploy commit exists past `7924aed`. The round-3 changes (spec, `anvil/line.py`, `tests/test_state_invariants.py`, `work_orders/wo-gh-58.json`) are uncommitted in the run worktree.

**What's missing:** a release record from the deployer (or the operator), saying what was merged or deployed, at which commit, and when. I can't report post-release behaviour without one, and I won't guess. Run this station again once a release is recorded.

## What I can check before release (taken from the run artifacts, not from a release)

| Item | Observed |
|---|---|
| Verdict | `approved`, `human_required: false`, loopbacks 1 of 2 |
| Reviews (final round) | spec, security, tests, architecture and design all `pass`. reviewer-ux was routed out |
| Focused suite | `python -m unittest tests.test_state_invariants` → `Ran 40 tests ... OK (skipped=1)`, rerun here |
| Fix for the reviewer-tests routing finding | `runs/wo-gh-58/evidence/routing-red-check.txt`: the new `test_s15_other_failed_deploys_keep_their_base_ref_message_inv11` fails 4 subtests against HEAD 7924aed `line.py` and passes on the final tree |
| S13 exactness | `tests/test_state_invariants.py:1060` checks exact equality with `range(1, 12)`, so the earlier loosening is gone |
| Write set (P-15 / S14) | Outside `runs/` and `status/`, the diff against 13244db touches only the spec, `anvil/line.py`, `anvil/pipeline.py`, `tests/test_state_invariants.py` and `work_orders/wo-gh-58.json`. `pyproject.toml` is unchanged (still stdlib-only) |
| Full suite | `evidence/full-suite-summary.txt` lists failures in `test_governed_delivery` (approval policy) and `test_token_efficiency` (wrapper evidence). The reviewers report that these depend on the environment (`GITHUB_ACTIONS`/`GITHUB_ACTOR`) and also fail on base. The checks gate passed |

## Still open (carry to whoever releases)

1. `work_orders/wo-gh-58.json` has `spec_path: ""`. Restore it to `.openspec/specs/state-invariants/spec.md` when merging, or later runs won't get the spec injected. reviewer-spec and reviewer-security both flagged this.
2. The S15 wording says "same refusal" for an approval from another run, but R1.3/S4 keep that case's base message. The decision is the same, only the wording differs. A later spec-writer order should tighten the wording.
3. Before calling this released, commit the round-3 changes listed above. They are currently uncommitted.

## Things to check after release (for the next observer pass)

- `main` contains the commit for INV-1..INV-11, and `python -m unittest tests.test_state_invariants` passes on `main`.
- On `main`, `anvil resume` of a `deploy_failed` run with no binding approval gives exactly: "the run's deploy failed and no human approval is recorded for this run; run anvil approve first, or run the line again". Other failed deploys keep their base messages.
- `pyproject.toml` dependencies are still `[]`.
- `spec_path` is restored in `work_orders/wo-gh-58.json`.
{"model": "claude-opus-5-5"}
