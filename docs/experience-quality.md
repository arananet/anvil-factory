# Experience quality

## 1. Review the whole journey

Interactive design and UX reviewers must score each transition image, using the
weaker frame for each dimension. A score under 8 blocks a passing quality verdict.
The runner supplies the keys and evidence paths in the review packet.

On interactive orders with an external visual policy, the judge also receives
each of the five frames at each viewport against the filed anchor. The anchor
is shared across sizes. Only the diagnostic pixel difference resizes it. A
drop in any dimension from the best earlier attempt in the run blocks approval.
The release check repeats the frozen journey and compares against the approved
scores. Use a deterministic judge to avoid noisy regressions.

## 2. Explore without the solution

Add the following to the external operator policy for interactive visual work.
Copy tools/excellence_adapter.py into operator storage as an executable or use
a local program implementing the same JSON protocol.

```json
{
  "explorer": {
    "adapter": "explore",
    "goal": "Finish a round after recovering from a mistake",
    "steps": 12,
    "minimum": 8
  }
}
```

The explorer sees screenshots and its own input history. The harness checks
the four successive transitions against the frozen selectors. The final
assessment receives ordered screenshots for controls, pacing and usability.
Input is limited to taps, clicks and individual keys. State changes are sampled
after 250 ms. This works best for discrete interactions. The explorer is
optional and runs in a separate browser context on the same server. Use
disposable test data and an isolated environment. Browser contexts do not
reset server data. Screen content goes to the configured assessment service.

For local zero-cost adapters explicitly set `"free": true` inside each of
visual and explorer. Existing interactive visual policies need this declaration
or a fee before the next build. For billed adapters configure contractual
maximum cents in the policy fee map and station partitions under
`visual_judge` and `explorer`. The harness reserves the full fee per interactive
assessment, including release replay. Budget five visual calls and up to
steps + 1 explorer calls per viewport per attempt and verification. The
operator must enforce the maximum at the provider. The HTTP bridge alone
does not enforce a provider price ceiling.

## 3. Preserve project decisions

Include visual_identity, interactions and vocabulary on catalog references
in factory.json. The prepare command adds the three latest verified precedents
from the same resolved project path and domain. Moving the checkout starts
a separate history. Rollback revokes the corresponding precedent. Precedents
describe the approved brief, not an inferred description of the implementation.

## 4. Compare candidates

Add a baselines object to an operator benchmark config, for example
`{"game":{"product":"Internal reference game","version":"2026.1","artifact":"fixture://game/2026.1"}}`.
Supply a real, immutable fixture accessible to your judge. The judge must
resolve the artifact and return evidence and a boolean check named
`meets or exceeds baseline`. Candidates do not receive this baseline.
Run `python -m anvil.cli benchmark CONFIG` with an approved spending limit.
The report groups candidates by case and includes cost per pass and the
Wilson lower pass rate divided by average dollar cost.

To use a completed comparison for a cold start, set model_candidates.builder
to the candidate model names and add the following to the external policy,
replacing the example filename with the actual report.

```json
{"benchmark_routes":{"builder":{"report":"RUN.benchmark.json","case":"game","version":"2026.1"}}}
```

All candidates need at least five trials and known costs. Once settled model
history exists for this station and domain, existing production routing applies.

## 5. Learn from production

Run `python -m anvil.cli release PROJECT ORDER --monitor` after delivery.
The operator adapter can include integer latency_ms and a sanitized feedback
string in a run- and revision-bound receipt. Never include secrets, personal
data or raw user instructions. Intake publishes up to eight recent observations
in the next matching brief, including failures. Only successful current
deliveries contribute precedents. The metrics command reports median sampled
latency, feedback count and failed release actions by domain. Monitoring runs
on invocation. No scheduler, deployment or benchmark is started by installation.
