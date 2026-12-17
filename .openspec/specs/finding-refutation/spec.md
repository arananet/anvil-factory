# Finding Refutation

## Purpose

Reviewer noise is a measured cost in the factory: findings about pre-existing code, plausible findings that are wrong, and findings nobody can reproduce burn loopbacks and human attention. Anthropic's code review practice verifies findings by vote before posting them, and Addy Osmani's sweep pattern goes further: each finding goes to a fresh agent that tries to disprove it, and only reproducible findings survive. This spec adopts the stronger form for ANVIL: a blocking finding counts only after it survives a refutation attempt with evidence. Origin: Osmani point 5, cross-checked against Anthropic's "How the Claude Code team does code review", adopted by the owner 2026-12-16.

## Requirements

- R1: After the reviewers submit and before the gate aggregates a verdict, every blocking finding passes through a refutation step run with fresh context (no access to the finding author's reasoning, only the finding, the diff and the tree). The refuter's job is to disprove the finding, not to re-review the change.
- R2: The refuter must engage the actual code or spec: for a code finding, locate the cited code and either reproduce the claimed behaviour or show why it cannot occur; for a spec finding, cite the spec text the change violates or show the text does not say that. A refutation that engages neither the tree nor the spec text is itself invalid and the finding stays unrefuted.
- R3: Each finding leaves refutation with exactly one status: confirmed (with the reproduction or citation evidence attached), refuted (with the reason and the evidence that disproves it), or unverifiable (the claim could not be reproduced or disproved with the available means). Only confirmed findings count as blocking toward a changes_requested verdict.
- R4: Refuted and unverifiable findings are not deleted. They are recorded in the run report with their status and evidence, refuted findings feed the reviewer noise accounting (per reviewer, per run), and unverifiable findings are downgraded to non-blocking notes the human gate can see.
- R5: Refutation runs once per finding per review round. On a loopback round, only new findings and findings whose cited code changed are re-refuted; unchanged confirmed findings keep their status. This mirrors diff-only re-review and keeps the loop convergent.
- R6: Pre-existing code rule: a finding whose cited code is unchanged by the run's diff and unrelated to the change is refuted by construction unless the refuter shows the change activates or exposes it. This encodes the factory's known noise class (reviewers flagging code that was already there) as a rule, not a hope.
- R7: The gate's verdict math reads finding statuses, not raw findings: a run with zero confirmed blocking findings cannot be changes_requested on findings alone. The run report schema gains the per-finding status and refutation evidence fields, and older reports without them still parse.
- R8: The refutation step has its own station budget and counts in the run accounting like any other step; a refutation step that fails to run leaves findings unrefuted, and unrefuted findings do not block (the run reports the gap instead of silently treating them as confirmed).

## Scenarios

- S1: Given a planted false finding (cites behaviour the code does not have), when refutation runs, then the finding is refuted with evidence, does not block, and appears in the report as refuted.
- S2: Given a planted true finding, when refutation runs, then the finding is confirmed with reproduction or citation evidence attached and counts toward the verdict.
- S3: Given a finding about code the diff does not touch, when refutation runs, then it is refuted by construction under R6 unless the refuter shows the change exposes it.
- S4: Given a loopback round where one finding's cited code changed and another's did not, when refutation runs, then only the changed finding is re-refuted and the other keeps its prior status.
- S5: Given a run whose reviewers produced only refuted and unverifiable findings, when the gate aggregates, then the verdict is not changes_requested on findings alone, and the report shows every finding with its status.
- S6: Given a refutation step that errors out, when the gate aggregates, then the affected findings are recorded as unrefuted, do not block, and the gap is named in the report.
