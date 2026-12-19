I added the missing test for the approver's main finding and put the S13 check back to an exact match. The new focused suite passes, but the full project check still fails locally with the same 7 failures as last round. The reviewers had already traced those to the environment and to base, and none is in this order's write set. The only file changed this round is `tests/test_state_invariants.py`; `anvil/`, the spec and `pyproject.toml` are untouched. The report is at `runs/wo-gh-58/builder.output.md`.

**What changed**
- **New test** `test_s15_other_failed_deploys_keep_their_base_ref_message_inv11`. It sets up a failed deploy with no approval on file in four ways:
  - verdict `rejected`
  - verdict `changes_requested`
  - exit status not `completed`
  - `human_required: true`

  For each, it checks that resume is refused with the exact message base 13244db gives (not the new INV-11 message), and that `runs/wo-x/` is left byte-identical. I confirmed those four messages against base's `load_resume` directly.
- **Fails on the old code:** with last round's `anvil/line.py` (HEAD 7924aed), the new test fails on all four cases. With the current `line.py` it passes. The record is in `runs/wo-gh-58/evidence/routing-red-check.txt`.
- **S13** now requires the catalog to be exactly INV-1 to INV-11 again, so a stray or unplanned INV-12 fails the test.
- **Test accounting:** I wrote the three edits to existing tests and their reasons (the `RunDirCase` split, the S12 tightening, the S13 revert) into the builder report. They belong in the test-writer's file, but that isn't my output to edit.

**Verification**
- Focused suite: 40 tests OK (1 skipped, the env-gated S14). With `ANVIL_WORK_ORDER_ID=wo-gh-58` set, 40 OK.
- Full check `python -m unittest discover -s tests -p 'test_*.py'`: 926 tests, `FAILED (failures=6, errors=1, skipped=18)`. That is one more test than last round and the same 7 failures. The summary is in `runs/wo-gh-58/evidence/full-suite-summary.txt`.
- With `GITHUB_ACTIONS` and `GITHUB_ACTOR` unset, only the 2 `test_token_efficiency` failures remain.
- Files changed since base (outside `runs/` and `status/`) are all inside the write set.

**Left open**
- `work_orders/wo-gh-58.json` still has `spec_path: ""`. I left it as the approver advised; the operator should set it back to `.openspec/specs/state-invariants/spec.md` when merging.
- The S15 wording ("gives the same refusal") still differs slightly from R1.3/S4 for an approval recorded for another run. The approver ruled this non-blocking, so tightening the spec wording waits for a later order.