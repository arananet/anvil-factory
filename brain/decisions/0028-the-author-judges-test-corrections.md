# 0028, The author judges corrections to its tests

Adopted 2027-01-02.

## Context

The tests are written before the product exists, so some of them measure wrongly. A builder that touched one ended the run, even when the product was finished and the reason was sound. The first finished product of the new builder was stopped this way: one sample point of one test could lie behind a pillar.

The later passes of decision 0026 also never ran in a real project. The snapshot failed when `.gitignore` excluded `runs/`, as it does in every scaffolded project, and was reported as a missing repository.

## Decision

- The builder may correct a test that is wrong, and says why in its report.
- The filed tests are put back at once. The test-writer receives the proposal as a patch and decides each change by the spec: take it, write a better one, or refuse it.
- The product is kept in every case. Whatever else the test-writer touches is undone. Without a verdict, the filed tests stand.
- The journey stays closed: changing it still ends the run.
- Snapshots no longer depend on what `.gitignore` says about `runs/`.

## Limits

- It needs a git project and stations that write their own files. Lines with independent outcome checks or a metered operator keep the old stop.
- After `--recover-builder` the filed tests are not known, so a changed test stops the run as before.

## Evidence

tests/test_test_corrections.py runs the whole line with an author that accepts, refuses, touches the product and crashes.
