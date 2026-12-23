# Checks Gate: pre-review
Basis: builder_delta
Attempt: 2

# Protected Path Additions (Observed, Not Violations)
Protected path addition (observed): tests/test_finding_refutation.py (matches tests/)
Protected path addition (observed): tests/__pycache__/test_finding_refutation.cpython-312.pyc (matches tests/)

# Check Commands
## Command 1: python -m unittest discover -s tests -p 'test_*.py'
Exit code: 0
Output:
```
. To configure the initial branch name
hint: to use in all of your new repositories, which will suppress this warning,
hint: call:
hint:
hint: 	git config --global init.defaultBranch <name>
hint:
hint: Names commonly chosen instead of 'master' are 'main', 'trunk' and
hint: 'development'. The just-created branch can be renamed via this command:
hint:
hint: 	git branch -m <name>
hint:
hint: Disable this message with "git config set advice.defaultBranchName false"
Switched to a new branch 'work-branch'
.................................................s.................................................................................................../opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/unittest/case.py:589: ResourceWarning: unclosed <socket.socket fd=3, family=2, type=1, proto=0, laddr=('127.0.0.1', 45881)>
  if method() is not None:
ResourceWarning: Enable tracemalloc to get the object allocation traceback
.../opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/unittest/case.py:589: ResourceWarning: unclosed <socket.socket fd=3, family=2, type=1, proto=0, laddr=('127.0.0.1', 38793)>
  if method() is not None:
ResourceWarning: Enable tracemalloc to get the object allocation traceback
.......................................................................................................................s.........................................s..s......................ss.........................................................................................................................................................s......s......................................................................................................s..............................................................................s........ss.sss.........................................................s.s............................................................
----------------------------------------------------------------------
Ran 921 tests in 117.745s

OK (skipped=17)

```

## Gate practices

Gate enforced practices this run resolved. The gate is accountable for them:

- P-1: Traversal proof for platformer orders
- P-2: Deterministic validation of builder reports with declared literals
- P-3: Capture evidence must exist before design review

## Artifact validation

- builder report: /home/runner/work/anvil-factory/.anvil-worktrees/anvil-factory/wo-gh-59/runs/wo-gh-59/builder.output.md
- observed: present
- report source: station
- required literals declared: 0
- result: pass
