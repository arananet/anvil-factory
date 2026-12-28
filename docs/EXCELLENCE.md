# Running the six factory phases

Start from the repository root with Python 3.11 or newer.

```bash
python tools/demo_excellence.py
python -m unittest tests.test_excellence tests.test_outcomes
```

The demonstration creates a temporary project and operator directory. A scripted
builder makes a casing error, receives its execution result, then fixes it.
Three hidden checks run. A fixture owner approves and a local adapter copies
a fingerprint into a temporary file to simulate deployment and health checks.
The example uses synthetic prices and minutes. It contacts no model or hosting service.

## 1. Intake and references

Keep a dedicated operator directory per project, inaccessible to stations.
The runner needs an absolute path in `ANVIL_POLICY_DIR`. Leave it unset for
legacy runs. Use the same directory with prepare, run, approve and release.

```bash
export ANVIL_POLICY_DIR=/srv/anvil/operator/inventory
anvil prepare ./inventory "$ANVIL_POLICY_DIR" wo-100 'Normalize SKU values'
anvil run ./inventory --pipeline pipelines/sdlc-default.json --work-order ./inventory/work-orders/wo-100.json --execute
```

Prepare uses `factory.json` in the operator directory. See the complete fixture
in [the walkthrough](../tools/demo_excellence.py). The following fragment
shows the reference format. Supply a complete policy as the top-level
`policy` field using [the dispatch settings](OUTCOME-CONTROLS.md). Fund all
agents in the chosen pipeline and install a trusted executable probe.

```json
{
  "references": [{
    "tags": ["sku", "inventory"],
    "domain": "service",
    "source": "Inventory contract version 2",
    "standard": "Case-insensitive identifiers in canonical uppercase",
    "architecture": "Pure transform at ingestion",
    "criteria": ["Keep leading zeroes"],
    "examples": [{"input": "a01", "expected": "A01"}],
    "holdouts": [{"input": "00z", "expected": "00Z"}]
  }]
}
```

Reference ranking counts matching terms and takes up to three sources in the
best domain. Supported domains are visual, service, migration and product.
Ties across domains or missing references stop filing. Clarify intent or add
a source. Review the resulting scenario contract before funding a run.

Optional `research` and `specify` fields name operator executables. Each reads
one JSON request on stdin and returns JSON on stdout. Research receives
intent and domains and returns reference records. Specify receives the
public brief and returns examples and holdouts. The public order contains
the brief. The external order JSON contains both scenario sets.

[The optional bridge](../tools/excellence_adapter.py) implements these protocols
and visual review. Install a reviewed copy in the operator directory and
use its filename as the adapter name. Configure CATALOG_SEARCH_URL for an
HTTPS catalog endpoint accepting intent and domains. ASSESSMENT_URL points to
a chat completions endpoint supporting structured JSON and image input.
Set ASSESSMENT_MODEL and, when needed, CATALOG_SEARCH_TOKEN and ASSESSMENT_TOKEN
in the operator environment. These integrations send brief or image data to
the configured services. Use approved providers and separate service limits.
Their charges are outside the station ledger.

## 2. Visual assessment

Install the visual extra with `python -m pip install '.[visual]'`. Configure
[render capture](RENDERED-DESIGN-REVIEW.md) and a policy section like this.

```json
{"visual":{"reference":"target.png","width":1280,"height":800,
           "judge":"excellence_adapter.py","minimum":8}}
```

Prepare copies the public PNG into the work order and pins the operator
original by digest. Each attempt requires a fresh capture at this viewport.
The first feedback includes the frame path and mean absolute channel
differences. Later calls send base64 PNGs named reference and render plus
rubric keys to the judge. Return integer scores from 0 to 10 for every key
in a scores object and a nonempty feedback string. Every dimension must meet
the threshold. This checks one viewport. Evaluate responsive behaviour at
other sizes separately. A missing image, invalid assessment or changed
reference blocks the run. Execution scenarios still apply independently.

## 3. Isolation, spend and restart

Choose the execution mode appropriate for the station runtime.

- Fixed dispatch pricing supports `isolated_runtime` with an `image` pinned by
  Docker digest. The strict command executor mounts the project, drops
  capabilities, disables networking and rejects extra mounts. Use a local
  model or offline tool inside the image. Do not mount credentials, use a
  linked Git worktree or keep private material inside the checkout.
  Review all project checks and preview commands. Host tools, probes and
  release adapters still run outside the station container. Run untrusted
  products in separate sandboxes behind the probe.
- For the HTTP executor, set `metered_gateway.endpoint` to the exact approved
  runtime endpoint and supply `max_call_cents` per station in place of
  `fixed_fee_cents`. The endpoint must enforce max_cost_cents before spending,
  deduplicate request_id and return an integer cost_cents. ANVIL reserves
  before dispatch and credits unused cents after a valid receipt. Missing
  receipts retain the reservation. An ordinary chat endpoint provides no
  such guarantee. HTTP execution only returns text. Multi-call command
  runtimes require their own provider-side limits.

After an interrupted builder, repeat the run command with `--recover-builder`.
The external checkpoint retains earlier steps, original work order, intake
result and inspection history. ANVIL checks the run identity, stage sequence,
policy digest and file contents. Changed trees stop recovery. Only builder
boundaries before reviewer loopbacks are recoverable. A partially executed
call may still have incurred a charge. Use one active runner per order.

## 4. Human decision and delivery

```bash
anvil board ./inventory --watch
anvil approve ./inventory wo-100 --by edu
anvil release ./inventory wo-100 --minutes 4
anvil release ./inventory wo-100 --monitor
```

The board refreshes every five seconds. Review the diff summary, preview
when available, cost, reviewer findings, comparisons and time budget.
Git diff statistics cover tracked changes. Inspect new files separately.
Only approve when the packet and artifact are satisfactory.

Release requires a positive policy `owner_minutes` and a trusted
`release_adapter`. Without that adapter use the existing resume workflow.
Record total active owner minutes with the first release. Elapsed decision
latency is calculated independently. Schedule repeated monitor calls with
your operations scheduler for continuing health coverage.

The adapter receives action, run_id, order, fingerprint, revision and
idempotency_key. Return a JSON object with ok (boolean), run_id and revision.
Merge must identify and merge the approved artifact and return its immutable
revision. Deploy, verify, health, health/<timestamp> and rollback must return
that revision. Verify must query the actual live target. The adapter is
responsible for revision binding, credentials and deduplication of keys,
including retries after network failures. A negative verification or health
receipt invokes rollback. A transport error leaves an outstanding action
for retry. Check the external .release journal before intervening. Failed
receipts are retained. Do not delete journals to repeat a failed operation.

## 5. Feedback and economics

```bash
anvil metrics "$ANVIL_POLICY_DIR"
```

Set `repeats` between 1 and 100 and `satisfaction` in (0, 1] to evaluate the
fraction of matching private executions. The default requires every check.
Use 1 for critical scenarios. The report includes sample sizes and Wilson
intervals. Repeating correlated checks can overstate statistical certainty.

The metrics command totals dispatch ledger charges across reruns and divides
by distinct delivered orders. Owner averages stay unknown with incomplete
records. Delivery comparisons use resolved samples with release receipts
or terminal failure verdicts. Legacy runs are outside this cohort.

Optional settings in each policy

- `architecture: true` refreshes the Python module map in architecture.json
  and adds a bounded excerpt to packets.
- `model_candidates` maps stations to allowed model names. After at least five
  resolved samples per candidate in the domain, command handoff favours the
  highest lower confidence bound on delivery per dollar.
- `review_prompts` lists practice IDs and `practice_window` sets the minimum
  sample size per cohort. Nonpositive observed uplift suppresses selected
  prompt practices in this policy and recommends inbox review. This leaves
  the shared brain and deterministic gates intact. Check for confounding
  before changing global practice rules.

## 6. Comparative trials

```bash
anvil benchmark /srv/anvil/bench/config.json
```

```json
{
  "cap_cents": 500,
  "repeats": 3,
  "candidates": {"factory":"run-factory","baseline":"run-baseline"},
  "judge":"independent-judge",
  "fixtures":{"migration":"dataset-v1"},
  "labels":[{"owner":false,"judge":true}]
}
```

Provide distinct executables beside the configuration file. The ten briefs
and grading dimensions are in [benchmark.py](../anvil/benchmark.py). Supply
versioned fixtures appropriate to each brief or select a subset with
`cases`. Candidates get the same brief, case, fixture identifier, repeat and
cap. Each must enforce its cap, isolate its workspace, and return measured
cents and a nonempty artifact identifier. The judge receives the task,
artifact and criteria without the candidate name. Use opaque artifact IDs
for blind trials. Return checks keyed by every criterion with boolean values
and an evidence reference. Use trusted independent inspection of actual
artifacts. Adapters have a 90-second timeout. For long jobs use previously
completed submissions with their recorded costs.

The benchmark writes a per-trial journal and summaries. Failed trials count
against the pass rate. Missing cost prevents computing dollars per pass.
Optional owner and judge labels produce agreement and confusion counts.
Use a separate adjudicated dataset to calibrate. Fixture results alone
cannot establish market leadership.

See the [interaction replay gate](INTERACTION-GATE.md) for required browser evidence on game and interface runs.
