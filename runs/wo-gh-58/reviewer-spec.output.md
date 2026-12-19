The spec review **passes**: the change does what the spec now requires after the owner's 2026-12-19 ruling. The review is in `runs/wo-gh-58/reviewer-spec.review.json`.

- **INV-11 (no resume after a failed deploy without approval):** the transition table has no resume step out of `deploy_failed`. `load_resume` refuses every failed-deploy run that has no approval for that run. The only way forward is approve, then resume, and the S15 tests cover that path.
- **R1.3 (messages unchanged except one):** the new refusal message goes only to the one case the base code used to accept. Every other failed-deploy refusal keeps its old wording. The builder's comparison against base found 4 of 36 cases changed and 32 identical, which matches the spec's single exception.
- **R1.5 (phase order):** `phase_of` checks phases in the amended order. An approval for the run now outranks `deploy_failed`, and `deployed` still outranks an approval.
- **S12 (counterexample label):** the recorded counterexample is now labelled `INV-11` instead of `R1.2`, its failing run against base is on record, and the catalog ends at INV-11.
- **S14 (allowed files and tests):** the diff from base touches only the allowed files plus `runs/` and `status/`, and `pyproject.toml` is unchanged. I ran the focused tests: 39 pass, with 1 skipped unless the work order id is set in the environment. The checks gate ran the full suite: 925 tests passed. The 7 failures the builder saw locally also fail on base and come from that runner's GitHub environment.

Two points I noted that don't block the pass:
1. **S15 wording:** S15 says an approval for a different run (`r0`) "gives the same refusal". The code refuses, but with the old "approval is for a different run" message, which R1.3 and S4 keep. I read "same refusal" as the same decision. If the owner meant the same message, S15 contradicts R1.3 and should be reworded.
2. **Work order file:** `spec_path` in `work_orders/wo-gh-58.json` is now empty; the last commit had the spec's path there. It looks like a side effect of re-staging the order with the owner's ruling, not a station edit. No requirement pins it, but a later run of this order would not get the spec passed in that way. The operator should restore it when merging.
{"model": "claude-opus-5-5"}
