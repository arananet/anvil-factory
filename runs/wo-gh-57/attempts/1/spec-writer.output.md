I've updated the spec for amendment 2, but **the order will fail the checks gate again if it's refired as it stands.** Amendment 2 added the factory's root `anvil.yaml` to the write set. It did not answer the earlier blocker that failed the gate on 2026-12-18: there is still nowhere in the write set to hook the new checks into a real run.

**What changed in `.openspec/specs/verification-surface/spec.md`**
- **New R12:** the factory's root `anvil.yaml` gets a waiver. It is signed `"owner (wo-gh-57 amendment 2, 2026-12-19)"` and says the factory's unit tests (already run by the checks gate) are its verification. No other key in that file changes. Without this, every run on this repository would stop at intake once R5 lands.
- **New S16 (checks R12 and R5):** the root `anvil.yaml` reads as waived, and the git diff shows only the added waiver key.
- **Other sections:** the out-of-scope list no longer excludes the factory's own `anvil.yaml`. The write set now includes it. The required tests now cover S1 to S16.
- R1–R11 and S1–S15 are unchanged.

**Resolved since the last run**
- **The factory's own `anvil.yaml`:** covered by R12 and S16.
- **Existing tests:** no changes needed. Only two test files run `--execute` and write their own `anvil.yaml`: `tests/test_autonomous_line.py` and `tests/test_governed_delivery.py`. Both create their project with `init_project`, so they get the scaffold waiver from R11 and won't be stopped. This only holds if the intake check sits in the command-line entry rather than inside `run_pipeline`.

**What you need to decide before refiring**
1. **Where the checks plug in.** The intake stop (R5), the verification step (R7–R9) and the report record (R10) need hooks in `anvil/runner.py`, and possibly `anvil/cli.py`. Neither file is in the write set. I checked the files that are: `pipeline.py` only parses pipeline files, and nothing in `runner.py` or `cli.py` calls `line.py` or `quality.py` at the right moments. That is why scenarios S4–S8, S13 and S14 failed. You can either:
   - **(a)** add `anvil/runner.py` to the write set, limited to hook calls (I'd put the intake stop in `cli.py`, so add that too), or
   - **(b)** drop R5–R10 and S4–S14 from this order and file them as a follow-up that includes `runner.py`.
2. **Design choices you can overturn:**
   - the factory gets a waiver signed in your name rather than a `verify` block; a block would need a result-writing script that is outside the write set
   - the bite protocol (`ANVIL_VERIFY_BITE=1` must report `fail`)
   - a failing verification step sends the work back to the builder, the same way a checks-gate failure does
   - new scaffolds get a waiver signed `"scaffold"`
   - the waiver has two fields, `reason` and `approved_by`
   - `anvil resume` does not repeat the intake check

I haven't run any tests or committed anything; the only file changed is the spec.
{"model": "claude-opus-5-5"}
