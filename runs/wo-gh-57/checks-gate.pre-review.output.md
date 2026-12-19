# Checks Gate: pre-review
Basis: builder_delta
Attempt: 1

# Check Commands
## Command 1: python -m unittest discover -s tests -p 'test_*.py'
Exit code: 1
Output:
```
ng_surface_lets_reviewers_run_s7 (test_verification_surface.TestVerificationOnTheLine.test_passing_surface_lets_reviewers_run_s7)
S7: on an executed run a passing surface is recorded and the reviewers run
----------------------------------------------------------------------
Traceback (most recent call last):
  File "/home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/tests/test_verification_surface.py", line 419, in test_passing_surface_lets_reviewers_run_s7
    record = surface_record(p.report("wo-vs-s7"))
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "/home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/tests/test_verification_surface.py", line 409, in surface_record
    raise AssertionError("report.json has no verification_surface record")
AssertionError: report.json has no verification_surface record

======================================================================
FAIL: test_waived_project_runs_no_command_and_says_so_s13 (test_verification_surface.TestVerificationOnTheLine.test_waived_project_runs_no_command_and_says_so_s13)
S13: a waived project runs no verify command, reaches reviewers, reports the waiver
----------------------------------------------------------------------
Traceback (most recent call last):
  File "/home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/tests/test_verification_surface.py", line 454, in test_waived_project_runs_no_command_and_says_so_s13
    record = surface_record(p.report("wo-vs-s13"))
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "/home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/tests/test_verification_surface.py", line 409, in surface_record
    raise AssertionError("report.json has no verification_surface record")
AssertionError: report.json has no verification_surface record

----------------------------------------------------------------------
Ran 911 tests in 94.549s

FAILED (failures=6, errors=1, skipped=17)

```

## Gate practices

Gate enforced practices this run resolved. The gate is accountable for them:

- P-1: Traversal proof for platformer orders
- P-2: Deterministic validation of builder reports with declared literals
- P-3: Capture evidence must exist before design review

## Artifact validation

- builder report: /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-57/runs/wo-gh-57/builder.output.md
- observed: present
- report source: station
- required literals declared: 0
- result: pass
