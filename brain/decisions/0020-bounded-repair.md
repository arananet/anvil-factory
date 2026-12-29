# 0020: Closed-contract violations are repaired within a bound, never waved through

Status: adopted 2026-12-29 by the owner, after the failed production run of wo-gh-1. Operator change outside the line.

## Context

The first configured production run of wo-gh-1 (umbral-anvil-test, Actions run 52622942682) died at the intake station in 17 seconds, billed USD 0.008. Intake emitted free-form surface values such as "Monochrome ink bamboo forest and layered parallax" and "Live window.__umbral telemetry". The station contract requires values from the closed list api, content, data, deploy, payments, security, ui. The ValueError was uncaught, so one vocabulary slip ended the whole run before any other station started.

The failure is a class, not an incident. Any station can emit output outside a closed contract: an enum value, a field shape, a required key. Fixing only the intake surface list leaves every other station one slip away from the same dead run.

Considered and rejected: prevention by prompt alone (cheap, and the model still drifts), a model judge translating values into the contract (a second model in the critical path, and the translation itself becomes unverifiable evidence), and fail-fast always (the behaviour above).

## Decision

- Bounded repair is the single mechanism for closed-contract violations in any station. When a validator rejects a station output, the station is re-dispatched with the validator error as corrective feedback, at most 2 repair attempts, charged to that station's existing budget reservation. Only contract-valid output proceeds; nothing invalid is ever waved through.
- Deterministic mapping into a closed contract is allowed only from an equivalence table declared in the project spec, versioned and reviewable like any other spec content. No silent mapping, and no equivalence invented at runtime.
- When the repair attempts are exhausted, the run fails closed exactly as it does today, and the run evidence carries the original output, the validator error and every repair attempt.
- Repetition is a defect, not a retry problem. The same violation appearing in distinct runs opens a work order against that station's contract or prompt. Repair counts are never raised to compensate.

## Consequences

- A wording slip costs one station re-dispatch (cents at current prices) instead of a whole run.
- Contracts stay strict: the repair loop can only produce output the validator accepts, so the evidence a run leaves is unchanged in kind.
- Repair attempts are visible in the run report, so a station that needs constant repair is measurable and becomes a work order under the fourth rule.
- The failed wo-gh-1 run stands as the reference case: under this decision it would have re-dispatched intake with the enum error as feedback and continued.
