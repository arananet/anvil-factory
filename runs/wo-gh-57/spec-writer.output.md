I've written the spec to `.openspec/specs/verification-surface/spec.md` and set `spec_path` in `work_orders/wo-gh-57.json`. The build can't start yet: the parts of the spec that change what a run actually does need files the owner hasn't authorized.

**What I wrote (all new):**
- **Requirements R1–R11:**
  - R1–R4 define the `verify` block (`command`, `seed`, `budget_seconds`, `result`), the `verify_waiver` (`reason`, `approved_by`), one parser that returns `declared`, `waived`, `missing` or `invalid` with a named reason, and the result file format.
  - R5–R6 stop an executed run at intake as `waiting_info` (exit 4) when the declaration is missing or invalid. The block is read from the base ref, so the builder can't weaken it mid-run.
  - R7–R10 run the surface twice with the same seed and require identical results. A third run with `ANVIL_VERIFY_BITE=1` must report `fail`. Each invocation has its own time limit, and a failure sends the work back to the builder the same way a checks gate failure does. The run report gets a `verification_surface` record.
  - R11 makes new scaffolds write a waiver signed `"scaffold"`.
- **Scenarios S1–S15:** each names its requirements and uses concrete fixture values. They cover the unhappy paths too: malformed fields, both keys or neither, a stale result file, a wrong seed, bad JSON, an exceeded budget, a surface that always says pass, a surface that isn't deterministic, and a builder trying to swap in a waiver mid-run. S4 and S5 drive the real CLI entry.
- Out of scope, the write set as filed and the required evidence are stated in the spec.

**What the owner must decide before the build (also in the spec's "Open" section):**
1. **Missing call sites.** The owner placed intake enforcement in `line.py` and `pipeline.py`, but nothing on the run path calls either before intake. The intake stop, the post-builder step and its loopback, and the report record all have to be wired from `anvil/runner.py`, and possibly `anvil/cli.py`. Neither file is in the write set. Without them, S4–S14 can't pass on a real run.
2. **The factory's own `anvil.yaml`** has no `verify` block or waiver, and the file isn't in the write set. Once R5 lands, every executed run on this repo stops at intake.
3. **Existing tests.** About 22 existing tests write their own `anvil.yaml`, and several run `anvil run --execute`. R5 would stop them with exit 4. Either those test changes go into the write set (P-15), or the owner picks a narrower trigger for R5.
4. **Choices I made that the owner may overturn:**
   - the bite protocol (`ANVIL_VERIFY_BITE=1` must produce `status: "fail"`);
   - a `fail` on the first verify run gates the run like a checks gate failure;
   - scaffolds write a waiver signed `"scaffold"`, not a stub `verify` block;
   - the waiver has only `reason` and `approved_by`, with no expiry;
   - `anvil resume` doesn't repeat the intake check;
   - packet-only runs aren't stopped.

The earlier intake questions about the status projects (sentia, platform25, taskline) and about which station owns the bite test still have no recorded answer. In the spec, the status projects are out of scope and the bite test sits in the pre-review step.
{"model": "claude-opus-5-5"}
