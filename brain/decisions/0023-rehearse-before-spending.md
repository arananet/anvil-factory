# 0023: An operator rehearses the whole line for free before the first paid call

Status: adopted 2027-01-01 by the owner, after run 53160407786 of wo-gh-1. Operator change outside the line.

## Context

That run built a game with every visual score at 8 or more and ended without a verdict. Screens in colour outgrew a reviewer's request. The request was never sent, so its usage was unknown and the line stopped. A hidden scenario still refused colour, so no faithful game could have been approved. Each limit was correct on its own and only the whole line showed the contradiction, after USD 4.63.

## Decision

- Before the first paid call the operator runs the complete line once in a disposable copy. The last good product plays the builder. The policy, the sandbox, the replay, the hidden scenarios, the project checks, the request sizes and the budgets are the real ones.
- The judge refuses the first build on purpose, so the correction path runs too.
- Anything but an approval that waits for the owner stops the run before spending and names the station.
- A station that fails before sending its request reports zero usage. Unknown usage still stops the line.
- An extra field beside a valid builder edit is ignored. A missing or ambiguous edit is still refused.
- The quality result says when the scores pass and another independent check does not.

## Consequences

- A paid run starts a few minutes later and its configuration errors cost nothing.
- The rehearsal proves that a good product can be approved. It cannot prove that a model will build one, nor that the provider will answer.
- A project without a good product yet needs a fixture in `quality/rehearsal`.
