# 0022: The line measures quality itself and never approves what it did not measure

Status: adopted 2027-01-01 by the owner, after run 53055190116 of wo-gh-1. Operator change outside the line.

## Context

That run ended `approved` and the owner saw at once that the game looked nothing like the reference. The line already knew. The judge needed 8 and gave 5 to 7 in every attempt. The planner had written that the colours of the reference were incompatible with the monochrome brief, in a field nobody reads. Three paid attempts moved the mean score from 7.28 to 7.35. At the attempt limit the 2026-12-30 ruling let the build go on to the panel, and the pass of the panel became the verdict of the run.

The owner does not want to watch each project, whether it is a game, a web page or a desktop program.

## Decision

- **The reference rules by default.** The planner lists every trait where the brief and the reference disagree. The line applies the reference and tells every station, without asking. An order can set `reference_authority` to `brief`.
- **One question, before building.** The owner is asked only when a check of the project enforces the side that loses. A brief without colour beside a coloured reference is found before the first paid call, without a model.
- **No endless polish.** Two graded attempts without improvement make the builder change technique once. If that does not help the run ends, before paying a panel.
- **A panel pass never covers a failed grade.** The verdict is `below_reference`. The 2026-12-30 ruling stands in the rest: the panel still reviews the build at the attempt limit and a human can accept it with an override.
- **Silence is not approval.** When nobody graded something people will look at, the report says `not_measured` and a human looks before delivery.
- **The owner sees one picture.** `quality.png` holds the reference and every delivered screen at every size.
- **An answer is given once.** `anvil quality` keeps a yes or a no with its evidence. A yes is the pattern for later runs. Both are cases the judge must agree with, and `anvil quality-cases` fails when a judge accepts what the owner refused.

## Consequences

- A desktop program is always `not_measured` for now, because the replay drives web pages only. That is stated, not hidden.
- Interface orders without an operator policy now wait for a human where they ended without one.
- `craft.json` needs `conflicts` when there is a reference. An older planner gets one contract repair.
- A judge that runs on the same model as the builder shares its blind spots. Using another provider is an operator choice and needs its own credential.
