# 0029, Keep finished work

Adopted 2027-01-02.

## Context

A line that stopped for a reason of its own had to start from intake again. It paid for the spec and the tests a second time, and the second version could differ from the first. One restart stopped again because the test-writer had read the existing journey, found it right and left it unchanged, and the runner only accepted a new one.

## Decision

- `anvil run --keep-plan` starts at the builder with the finished plan and the product as it stands.
- It refuses when a station before the builder did not finish, when the order changed or when the tests changed. The check comes before the run writes its record, so a refusal destroys nothing.
- The test-writer's step records the digest of every test file it filed.
- A journey its author read and left alone counts as filed.

## Limits

- Runs recorded before this decision have no digests, so their plan cannot be kept.
- The tokens of the kept stations count towards the limits of the new run.
