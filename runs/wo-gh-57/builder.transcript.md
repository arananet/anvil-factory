This attempt is blocked: the project check is still red, and I made no code changes. The 7 tests that drive a real run (S4, S5, S6, S7, S8, S13, S14) can only pass with code added to `anvil/runner.py`, and possibly `anvil/cli.py`. Neither file is in the owner's write set. The spec lists this as open item 1, and nobody has answered it on the work order, the issue or in `brain/`.

**Why I stopped there:** I looked again for a way in through the files I'm allowed to change and found none.
- `anvil/pipeline.py` only parses the pipeline file and never sees the project's config.
- The CLI uses `anvil/line.py` for git isolation, resume, approval, preview and the exit code. None of those calls happens before intake starts or after the pre-review checks.

The only way through would be patching the runner from a file I'm allowed to touch. That would get the tests green while quietly breaking the write set, so I didn't do it. I didn't edit, skip or delete any test.

**Test results on the current tree:**
- **Full suite:** `Ran 909 tests — FAILED (failures=12, errors=2, skipped=17)`, exit 1 (full log in `/tmp/wo57-suite.log`). That's 14 failures:
  - 7 are the environment failures that were there before this order.
  - 7 are the run tests above.
  - No existing test broke.
- **New test file:** 16 of 23 pass: S1–S3, S9–S12, S15, and the direct-call versions of S7 and S8.

**What's built and kept from attempt 1:** I re-read it and found no problems.
- `parse_verification_surface` and the scaffold waiver text in `anvil/config.py`.
- The three-run verification step in `anvil/quality.py`.
- The stop-at-intake outcome in `anvil/line.py`. Nothing calls it yet.
- The scaffold waiver in `anvil/scaffold.py`.

**Decisions for the owner:**
1. Add `anvil/runner.py` to the write set, limited to the calls that hook these functions into a run, plus `anvil/cli.py` only if it turns out to be needed. The report names each spot by line number. One correction to attempt 1: reading `verify` from the base commit needs no change to `anvil/gates.py`, because the existing config reader can already read `anvil.yaml`.
2. Authorize a `verify` block or waiver in the factory's own `anvil.yaml`. Without one, every executed run on this repo will stop at intake once the wiring lands.
3. Accept that some existing tests write their own `anvil.yaml` with neither key, so they will be stopped once the wiring lands. I can't count them until it exists.

The report is in `runs/wo-gh-57/builder.output.md`. Nothing is committed.