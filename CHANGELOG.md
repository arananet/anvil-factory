# Changelog

## Unreleased

### Example: Torchlight Depths made by the factory

- The gallery entry is now the game the factory wrote from a prompt alone. It replaces the one written by an assistant in a conversation.

### README

- Describes how the builder looks at its own work and improves it, and shows Umbral as an example made beside a reference.
- Corrects the number of reviewers in each line and the number of tests.

### Keep finished work (decision 0029)

- `anvil run --keep-plan` starts again at the builder and keeps the intake, the spec, the tests and the product.
- A journey that the test-writer leaves unchanged no longer stops the run.
- Tests: tests/test_keep_plan.py.

### The author judges corrections to its tests (decision 0028)

- A builder that corrects a wrong test no longer ends the run. The test-writer accepts or refuses the change, and the product is kept.
- Fixed: the later passes of the builder never started in projects whose `.gitignore` excludes `runs/`.
- Tests: tests/test_test_corrections.py, tests/test_builder_rounds.py.

### The replay plays by what it sees (decision 0027)

- `play` in a journey: rules that pick the next input by what is visible, until the outcome shows. A journey no longer needs to guess the timings of a product that does not exist yet.
- `anvil look --journey`: the builder takes the exam before it delivers.
- Touches reach narrow screens about twice as fast.
- Tests: tests/test_journey_play.py.

### Build, look, improve (decision 0026)

- The builder works in several sessions per delivery: each one uses the product, compares it with the order and improves it. `efficiency.builder_passes` sets how many. A session that is cut off is undone.
- `anvil look` opens the product, captures several moments at every size, can use it, and measures errors, brightness, movement and frame time.
- The builder has no turn limit and is no longer told to keep a new product small.
- A journey can fix the seed and the pace with `query`.
- Tests: tests/test_builder_rounds.py.

### The owner decides the size (decision 0025)

- `approved_scope` in `anvil.yaml` lists the orders intake may accept, refuse or question, but not cut.
- Tests: tests/test_bounded_repair.py.

### A reference for every moment (decision 0024)

- `design/reference/scenes/1280x800-entry.jpg` and its siblings: the judge, the builder and the visual reviewers compare each phase with its own scene.
- `servable.motion`: close crops of the character at rest, running, jumping and striking, under the same moments of the reference.
- A journey phase takes up to 24 actions instead of 12.
- Tests: tests/test_reference_scenes.py.

### Rehearsal before spending (decision 0023)

- Operators rehearse the whole line with the last good product before the first paid call.
- An extra field beside a valid builder edit no longer loses a paid attempt.
- `quality.reason` names the independent check that failed when every visual score passes.
- `anvil.file_builder.request` takes the image `detail`.

### Quality without supervision (decision 0022)

- The verdict `below_reference`: a panel pass never covers a failed independent grade. A human can accept it with `--override`.
- Two graded attempts without improvement make the builder change technique. A third ends the run before the panel is paid.
- The brief and the reference are compared before building. The reference rules by default (`reference_authority`), and the owner is asked only when a project check enforces the other side.
- The report field `quality` says met, below_reference, not_measured or not_applicable. Visible work nobody graded now waits for a human.
- `quality.png` shows the reference and every delivered screen. `anvil quality` records the owner's answer and `anvil quality-cases` checks the judge against those answers.
- Spec: .openspec/specs/quality-standard-of-delivery/spec.md. Tests: tests/test_standard.py.

### Recovery from the last valid state (decision 0021)

- A revision that fails the replay is discarded. The next attempt starts from the last build that passed, with the failure as feedback, and the checks gate receives the best verified build of the run instead of the last one tried.
- A dispatch lost to infrastructure is repeated once. A runtime states it in its usage sidecar as `failure`. Executor errors now keep the start and the end of stderr.
- Builder attempts are planned: part of the total is held for corrections the checks or the panel request (`envelope.correction_reserve`).
- A reviewer that never answered is a gap in the panel, not a verdict. It is asked once more, and a run whose panel stays incomplete ends as `panel_incomplete`. See the report field `panel`.
- One function sizes an order (`anvil.production.dispatches`). `preflight`, the visual budget, the report's `envelope.funding` and operator brokers read it.
- A dispatch total without per-attempt usage is attributed to its attempts, so `require_usage` works behind a metering broker (#89).
- `anvil.metering`: `ProviderLost` keeps the full reservation and stops with `infrastructure`, which only the controller can release. Every other stop stays final and now says why.
- Spec: .openspec/specs/last-valid-state/spec.md. Tests: tests/test_last_valid_state.py, tests/test_metering.py, tests/test_production.py. Docs: docs/EXECUTION.md, docs/INTERACTION-GATE.md.

### Corrections that reach the station that can make them

- Loopback feedback carries up to 60 findings. At 20, the last reviewer of a full panel was dropped.
- Reviewers receive `Executed evidence`, the output of the checks gate, and the trace states in `dispatched` the real input of each action. Not being able to run a browser is a limit of the review, not a finding.
- `reviewer-tests` lists weaknesses of the test files, which the builder cannot edit, in `test_gaps`. They become report warnings. It still requests changes when the product fails or a scenario has no executed evidence.
- A runtime can state a failure of kind `output_limit`. The same request is not paid again and the report names the limit.
- A click or tap the browser could not deliver is replayed once from a fresh page before it costs a builder attempt. A failed replay reports the page's telemetry and frame time to the next attempt.
- Orders with room for it hold two builder attempts per loopback.
- A finding sends the work back to the spec-writer only when it says the spec is missing, not whenever both words appear.

### Bounded contract repair

- Stations can correct a rejected structured output twice within their existing budgets. The run report records original outputs, errors, corrections and per-station counts. See the [project equivalence format](.openspec/specs/bounded-repair/spec.md#project-declaration).

### Builder iteration

- Interactive builds now return to the builder with rendered evidence before panel review. Configure the attempt limit and inspection artifact as described in [builder inspection](docs/INTERACTION-GATE.md#builder-inspection-before-review).

### Reviewer reliability

- Interactive reviews now cite current replay evidence. The station wrapper and runner share validation, and reports show panel completion, corrections and recoveries. See [review requirements](docs/INTERACTION-GATE.md#countable-reviews).

### Interaction replay before review

- Game and interface runs now require browser evidence of a transition, failure, recovery and completion. See [setup and migration](docs/INTERACTION-GATE.md).

### Interaction continuity

- Game and interface packets now ask six stations to check transitions, recovery, and visual consistency before owner review.

### Review parsing integrity refire (wo-gh-16, verification run)

- Verification run of the order through sdlc-default on main 41c8a7819c. The parser, the review file format and the contract wording are unchanged.
- docs/EXECUTION.md: the completeness precondition now states that its delta leaves out `runs/`, so a verification-only builder attempt fails it. Attempt 1 of this run was verification only and went back to the builder with "run delta file list for attempt 1 is empty". The overlap between station-budgets-completeness R4 and verification-only orders is open for an owner ruling.

### Operator change: selective re-review (decision 0019)

- `efficiency.carry_passed_reviews` (boolean, default false): after the approver returns the work to the builder, a review that passed is counted again without a dispatch; only the reviewers that did not pass run on the next attempt. Kept steps have status `carried`, the decision record lists `reviews_carried`. A loopback to the spec-writer drops every kept review; the checks gate always runs.
- Factory: on. Tests: tests/test_selective_rereview.py. Docs: docs/EXECUTION.md.

### Operator change: run evidence stays with its run (decision 0018)

- tests/test_run_evidence_scoping.py: a test file that carries a full commit id or a comparison with factory main must carry a guard binding it to its order (a skip unless `ANVIL_WORK_ORDER_ID` names it, or a run branch check). Unconditional evidence tests of wo-gh-42 cost wo-gh-47 two runs.
- stations/test-writer/PROMPT.md states the rule, names the check and forbids comparing wall clock figures between runs for equality.

### Operator change: token budgets follow cost (budget tokens, decision 0017)

- `efficiency.cache_read_weight` (0 to 1, default 1.0): what a token read from the prompt cache counts for against `max_run_tokens`, the station partitions and the in-flight ceiling. Reports keep raw counts. Unset, nothing changes.
- Factory: weight 0.1 and a recalibrated table, `max_run_tokens` 3000000 (intake 100000, spec-writer 250000, test-writer 600000, builder 1000000, reviewers 120000 each, approver 30000, triage-human 20000, deployer 80000, observer 200000). In the measured runs about 95 percent of tokens were cache reads, so the old limits tracked turns, not cost.
- The progress comment shows the runtime's own cost estimate when no price table is recorded, and the budget tokens beside the raw tokens.
- Tests: tests/test_cache_read_weight.py. Two tests that pinned the factory cap at 15000000 now assert the partitions add up to the cap. Docs: docs/EXECUTION.md.

### Stop futile loops: three deterministic stops (stop-futile-loops, wo-gh-49)

- New exit statuses `owner_ruling_needed`, `no_progress` and `checks_stuck`: a reviewer asking for an owner ruling (optional review field `owner_ruling`), a builder attempt that answers a loopback without changing any file, or the same gate failure signature twice in a row ends the run instead of spending another attempt. No model call in any of them.
- Switches under `efficiency`, all on by default: `stop_on_owner_ruling`, `stop_on_no_progress`, `stop_on_repeated_gate_failure`; `gate_failure_patterns` sets the lines that name a failing test.
- Built by the line up to the checks gate (run 45086042758, which ended budget_exceeded after the same ten gate failures twice) and finished by the operator: `no_progress` applies only once an earlier attempt of the run has changed the tree, and the project fixture of tests/test_station_budgets_completeness.py turns that stop off because its scripted builder rewrites the same files.
- Two operator test fixes ride along: the tree evidence of wo-gh-41 (tests/test_continuous_run_accounting.py) is asserted only in that order's run, and the descriptor count of tests/test_live_progress_sink_errors.py waits for the in-process collector to close its last socket (it failed about one run in three).
- Spec: .openspec/specs/stop-futile-loops/spec.md. Tests: tests/test_stop_futile_loops.py. Decision: brain/decisions/0016-stop-futile-loops.md. Docs: docs/EXECUTION.md, docs/OPERATIONS.md.

### Operator fix: the intake partition covers the factory as it stands

- `efficiency.station_budgets` in anvil.yaml: intake 200000 -> 400000, builder 5800000 -> 5600000; the partitions still add up to `max_run_tokens` 15000000. Run 45079024072 (wo-gh-49) stopped at intake after 212779 tokens, almost all cache reads of a repo that grew with wo-gh-47; no work was done and nothing was wrong with the order.
- docs/EXECUTION.md: the partition table follows.

### Live progress sinks: a run seen while it runs (live-progress-sinks, wo-gh-47)

- `observability.sinks` in anvil.yaml: an ordered list of progress sinks, validated at load (`anvil.config.validate_sinks`), each called with the run state record at every state write: run start, before each station, after the last one, the finished write (any exit status) and the crashed write. A failing sink is one `export_errors` entry; it never decides a run. No sink, no extra network call. Code in `anvil/sinks.py`; the runner only passes the pipeline order to the recorder.
- `github-issue`: one comment on the work order's issue, created at the first call and edited afterwards, found again by a hidden marker with the run id. Enabled in the factory anvil.yaml and in the scaffold for new projects.
- `github-project`: the status of the issue's item on a GitHub Projects board, set when the phase changes; documented in docs/OPERATIONS.md and enabled nowhere. It never changes the board's shape and needs a token the workflow does not have.
- A sink request that gets an HTTP error closes the response before the status is recorded, so an API that keeps failing holds no connection open across state writes.
- state.json gains `stations`, `total_tokens` per step, `exit_status` and `sinks`. events.jsonl, the webhook, the OTLP trace, report.json and the final line report comment are unchanged.
- Spec: .openspec/specs/live-progress-sinks/spec.md. Tests: tests/test_live_progress_sinks.py, tests/test_live_progress_project_sink.py, tests/test_live_progress_sink_errors.py. Docs: docs/OPERATIONS.md, docs/EXECUTION.md, README.md. Decision 0015.

### Operator fix: the configuration evidence of wo-gh-42 binds that order's run only

- tests/test_station_budgets_completeness.py compared the factory anvil.yaml with the copy at the fixed base ref of wo-gh-42 and required them equal apart from the partition keys. Any later order that adds a key to anvil.yaml failed it: it stopped the checks gate of wo-gh-47 on all three builder attempts (run 45046566131, 8051180 tokens), because that order adds observability.sinks. The test now runs only inside the run of wo-gh-42, the pattern tests/test_landing_page.py already uses for wo-gh-35. Owner-authorized, outside the line (decision 0006).

### Operator recalibration: the spec-writer partition

- efficiency.station_budgets in the factory anvil.yaml: spec-writer 600000 to 1200000, builder 6400000 to 5800000; the table still sums to 15000000. The first run under the accepted table (wo-gh-47, run 45042545362) was stopped in the spec-writer at 653517 tokens, 599136 of them cache reads.
- tests/test_station_budgets_completeness.py no longer pins the figures of the factory table: it asserts which stations carry a partition and that the table sums to the run cap, so a recalibration is a configuration change. Owner-authorized, outside the line (decision 0006).
- The same file's tree evidence (changed paths against the fixed base ref of wo-gh-42) is asserted only inside that order's run. In a checkout with full history, the line's checks gate included, it failed for every order after wo-gh-42, because any later change falls outside that order's write set.

### Per-station token budgets and a completeness gate before review (station-budgets-completeness, wo-gh-42)

- `efficiency.station_budgets` and `efficiency.default_station_budget` in anvil.yaml divide `max_run_tokens` per station. Configuration is validated at run start against the run cap for the pipeline and fails naming the pipeline and the excess (`anvil.config.validate_station_budgets`). The factory ships sdlc-default partitions summing to exactly 15000000. The top level `station_budgets` packet cap is unchanged.
- A pre-call check refuses the dispatch (first attempt, loopback, or a reviewer's in-session correction) of a station that has spent its partition, with zero model calls. Unmeasured usage counts as exhausted under `require_usage` and is recorded as `proceeded_unmeasured` without it. tools/claude_station.py streams usage and kills a session at what is left of its partition, recording `budget_exceeded` with partial usage. Both end the run with exit_status budget_exceeded.
- In a project with partitions, a deterministic completeness precondition runs after the pre-review checks gate. It requires the builder report, the test-writer's files and a non-empty attempt delta, a pass verdict, and no earlier station failed without its artifact. A failure loops back to the builder with the named gaps and dispatches no reviewer.
- report.json gains `budgets`, `completeness` and `cost.stations` (money next to tokens where the recorded price table covers the station, never an invoice).
- Spec: .openspec/specs/station-budgets-completeness/spec.md. Tests: tests/test_station_budgets_completeness.py. Docs: docs/EXECUTION.md. Decision 0014.

### Operator fix: a runtime refusal ends the run at the first refused station

- A station the model runtime refuses with HTTP 401, 402 or 403 (bad credentials, no billing balance, no access) ends the run there with exit_status runtime_refused: no later station and no loopback is called. Runs of wo-gh-41 on 2026-11-20 made seven refused calls against a gateway with no balance before ending no_reviews. Rate limits and overloads (429, 5xx) are not refusals and the line goes on as before.
- Tests: tests/test_runtime_refusal_stop.py. Docs: docs/EXECUTION.md. Authored outside the line at the owner's request (decision 0006).

### Continuous run accounting: checkpointed after every station, completed on every exit (continuous-run-accounting)

- runs/<id>/report.json is written atomically (sibling temporary file, then rename) after every station, in the final report's shape plus a `checkpoint` object (last completed station, elapsed milliseconds, measured usage so far). A failed write keeps the previous record and says why on stderr.
- Every exit path completes the record with `exit_status` (completed, budget_exceeded, station_timeout, turn_limit, checks_stopped, intake_stopped, error, signal) and `termination_reason`. Unreached stations are recorded as `not_run`; a budget death carries `budget_death` with the measured consumption, the cap and the station in flight with its partial usage. SIGTERM and SIGINT are trapped for the run.
- A crossed run token cap, a station timeout, the runtime turn limit and a failed pre-review gate with no attempt left end the line at that station.
- `anvil.runner.render_swimlane(report)` and tools/line_comment.py render a killed run from report.json alone; `anvil resume` names a killed run's exit status. Earlier reports render unchanged.
- Spec: .openspec/specs/continuous-run-accounting/spec.md. Tests: tests/test_continuous_run_accounting.py. Docs: docs/EXECUTION.md. Decision 0013.

### Operator fix: the station wrapper starts without a local copilot_runtime.py

- tools/claude_station.py no longer imports copilot_runtime unconditionally. It loads it from beside the wrapper, else from the factory's tools (ANVIL_FACTORY_ROOT/tools, or next to the running anvil package), else falls back to the gateway runtime and fails only ANVIL_RUNTIME=copilot, naming the missing file. Run wo-gh-1 on ascii-aurora ended no_reviews, 0 of 6, with every station dead on ModuleNotFoundError: the project runs the line from a pinned factory checkout and executes stations through its own synced wrappers, which lacked copilot_runtime.py.
- Tests: tests/test_station_runtime_import.py. Authored outside the line at the owner's request (decision 0006).

### Operator fix: a failed station names its reason

- tools/claude_station.py puts the runtime's own reason (is_error, subtype, api_error_status, stop_reason, num_turns and the first 300 characters of result) ahead of the raw envelope in a station failure message. The command executor keeps the first 500 characters of a failure and the envelope's reason fields follow its usage block, so runs wo-gh-44 and wo-gh-41 ended no_reviews with no reason on record.
- Tests: tests/test_station_failure_reason.py. Authored outside the line at the owner's request (decision 0006).

### Station timeout: configurable, with a ceiling and honest records (station-timeout)

- The hardcoded 1500 second station cap in tools/claude_station.py is gone. The timeout resolves from ANVIL_STATION_TIMEOUT_SECONDS, then runtime.station_timeout_seconds in anvil.yaml, then the class default: 3600 seconds for producing stations, 1500 for the others. The ceiling is 7200 seconds; a larger value is clamped to it.
- The command executor timeout is never below the largest station timeout in effect (plus 60 seconds). The factory anvil.yaml runtime.timeout_seconds is 7200 and the anvil-line job allows 360 minutes.
- A station killed at its timeout is recorded as timed_out with station, elapsed milliseconds, timeout value and reason, the dispatched model and any partial usage, instead of nulls.
- Spec: .openspec/specs/station-timeout/spec.md. Tests: tests/test_station_timeout.py, tests/test_station_timeout_config.py. Docs: docs/EXECUTION.md. Decision 0011.

### Runtime selection: Claude Code through the gateway, or GitHub Copilot CLI

- New variable ANVIL_RUNTIME: claude-gateway (default, unchanged) or copilot (GitHub Copilot CLI with the Anthropic models of a GitHub account, credential COPILOT_GITHUB_TOKEN). runtime.provider in anvil.yaml sets a project default; the variable wins.
- tools/copilot_runtime.py builds the Copilot command per station (producers every tool; other stations read, shell and writes only inside their run directory; built-in MCP servers off; credentials withheld from agent shells), maps model names (claude-opus-5-5 to claude-opus-5.5, overridable) and reads token usage from the --usage-output-file statistics.
- The station wrapper keeps one contract over both runtimes: review file check, one correction, usage ledger, loud failures.
- The workflow installs and smoke tests only the selected runtime; the sandbox image carries both CLIs.
- Spec: .openspec/specs/runtime-selection/spec.md. Tests: tests/test_runtime_selection.py. Decision 0010.
- Checked against the real Copilot CLI 1.0.109 for argument parsing; not yet run authenticated.

### Governed delivery: live state, events, verified approvals, contained stations, previews

Owner-authored outside the line (decision 0006, record 0009).

- Live state: runs/<id>/state.json is rewritten before every station (running, finished, crashed; stalled when abandoned). A run that dies halfway no longer leaves nothing behind.
- Events: runs/<id>/events.jsonl, one structured line per run boundary, step and loopback, scalar facts only.
- Export: each event to a webhook (observability.events_url) and the finished run as one OpenTelemetry trace (observability.otlp_endpoint). A failed export never changes a run.
- `anvil runs`: every run's state plus approval rate, loopbacks, reviewer rejections, tokens and cost across runs.
- Approvals carry an identity (verified inside GitHub Actions) and obey an approvals policy in anvil.yaml: approvers, per risk hint lists, who may override, verified identity required. The policy is read from the operator's checkout.
- Stations and project checks no longer receive repository, deploy or workflow identity tokens. Optional container sandbox for stations (runtime.sandbox, kind docker; image in tools/sandbox). The workflow persists no credentials and sets no token at job level.
- A preview deployment per work order, once per attempt before review (deploy.preview), with `anvil preview-cleanup` and `anvil provision`. The workflow removes the preview when the order's pull request closes.
- Blueprints carry deploy targets: `anvil new-project --deploy-target cloudflare|github`. New tool tools/deploy_github_pages.py (production at the root, previews under previews/<name>/).
- Spec: .openspec/specs/governed-delivery/spec.md. Tests: tests/test_governed_delivery.py. Docs: docs/OPERATIONS.md.
- Not verified against real services: the Cloudflare commands and the Docker sandbox (no Cloudflare account or Docker daemon was available where this was built).

### Single runtime: Codex and the OpenAI route removed

Owner's order 2026-11-12 ("Quitemos codex de la ecuación"). Decision 0008, which supersedes the OpenAI part of decision 0004.

- Every station runs on the Claude runtime. reviewer-design, reviewer-ux and the builder on UI surfaces use claude-opus-5-5 (was openai/gpt-6.1-sol through Codex). The benchmark recorded in decision 0004 measured Opus 5.5 level with Sol on design quality, at a higher cost per task (0.137 against 0.038 USD).
- Removed tools/codex_station.py and its tests; tools/dispatch_station.py fails loudly on any non Anthropic model; CONCRETE_MODELS is the two Anthropic models.
- tools/model_route_smoke.py probes the Anthropic route only: text for both models and vision for the design model, sending the gateway headers from ANTHROPIC_CUSTOM_HEADERS.
- The anvil-line workflow no longer installs Codex.
- efficiency.tool_output_tokens stays a valid key but the supplied wrapper does not apply it.
- tests/test_landing_page.py: the wo-gh-35 fence test now binds only its own run branch; it failed on any later branch with full history.

### Autonomous line: real loopbacks, a resumable human gate, one workflow

Owner-authored outside the line (decision 0006, record 0007). The line neither produced nor reviewed this change.

- Loopbacks re-execute. In execute mode a rejected or changes_requested verdict, or a failed pre-review checks gate, sends the work back to the return station with the findings in the packets of the next attempt. The replaced attempt is archived under runs/<id>/attempts/ and its reviews never count. Before this the report recorded a loopback and no station ran again.
- A new attempt starts only when the call and token thresholds leave room for it; otherwise the verdict stands and the step says why. Default max_agent_calls rises from 16 to 32.
- `anvil run` exits 0, 1, 3 or 4 by outcome instead of always 0.
- New commands: `anvil approve` (a recorded approval bound to one run, `--override` explicit and recorded), `anvil resume` (re-enters after the gate, earlier stations never run again), `anvil work-order-from-issue`, and `--isolate` (branch anvil/<id> in its own worktree, committed by the engine).
- The publisher is held behind the human gate in execute mode. It used to run regardless of the gate.
- Routing no longer drops reviewers it does not know. Every content run in execute mode used to end no_reviews because the content reviewers were in neither routing panel.
- The intake worker forwards work orders as repository_dispatch (type anvil-work-order) for verified deliveries labeled anvil, and for POST /work-orders with the INTAKE_TOKEN bearer. Issue work orders are now wo-gh-<number> with kind and risk hints from labels (default kind feature, was bug).
- One workflow, .github/workflows/anvil-line.yml, serves every work order (label, dispatch, `/anvil approve` comment, manual). The 24 per order anvil-execute-*.yml workflows are removed.
- The project checks run once before the builder and the result is recorded on the test-writer step (red_check); a green result warns and is flagged to reviewer-tests.
- `anvil check` review gate: a reviewer file on record beyond the core four must pass too.
- Spec: .openspec/specs/autonomous-line/spec.md. Tests: tests/test_autonomous_line.py, intake-worker/dispatch.test.js. Docs: docs/EXECUTION.md, The autonomous line.

### Token consumption and project pages

- Capture Claude JSON and Codex JSONL usage per attempt, including corrections, errors and timeouts; preserve usage through command executor failures. Cache and reasoning counts are not added twice, and missing usage stays unknown.
- Hand the target project root to station wrappers explicitly, so runtime execution and review artifacts stay in the project when the factory code is in a separate checkout.
- Apply configurable context limits to every agent station, omit interface context from backend packets, bound Claude turns and retained Codex tool output, and stop further agent calls when a run token threshold, call limit or required-usage policy is reached.
- Preserve prior run reports and include them in project token totals. Project pages show measurement coverage, station/model breakdowns and expandable attempt details, plus a downloadable public usage record. New projects receive a page and executed runs refresh it.
- Add linked project pages and sanitized public report snapshots for Sentia, Platform25 and Taskline, a GitHub refresh tool with no model calls, and consumption controls on the ANVIL landing page.
- Replace the README test's recursive suite execution with discovery-only counting; tolerate disappearing temporary folders during render-statistics discovery.
- Spec: .openspec/specs/token-efficiency/spec.md. Tests: tests/test_token_efficiency.py.

### Output quality: curated skills and producer fixes

- Curated craft skills: a catalog under skills/ with 13 skills across architecture, design, web, gaming and content, resolved deterministically per station, surfaces, product type and kind, injected into packets as a Craft skills section and recorded in report.json. Projects can add, replace or switch off skills. New command: `anvil check-skills`.
- Producer write access: spec-writer, blueprint, brief-writer, researcher, writer and media-producer now receive edit tools. They were told to produce files and could not (run wo-gh-35, spec-writer).
- Interface product type: the quality charter no longer judges web pages as physical products. Product type is taken from the work order declaration, the project declaration, keywords, then the ui surface.
- Run context: packets list the spec, the upstream outputs that exist and, for test-writer, builder and reviewer-tests, the project check commands.
- Producer prompts state a definition of done and a handoff check.
- Spec: .openspec/specs/curated-skills/spec.md. Tests: tests/test_curated_skills.py.
- Operator requirements documented: docs/OPERATOR-REQUIREMENTS.md records the verified credential and permission requirements for running the factory. GitHub: the fine-grained PAT in the Secure Vault (custom.github) and each repository permission with its proving operation and the 403 seen without it, the write-only nature of Actions secrets, the merges API, what the PAT cannot do, the social preview Settings UI limit, and the GitHub App client secret versus personal access token distinction. Cloudflare: the vault user token (custom.cloudflare), the AI Gateway authorization shape (x-api-key plus cf-aig-authorization Bearer), why the placeholder shape must not be used to judge a credential, per-repo CF_AIG_TOKEN delivery, and gateway settings on record. Closes with placement and care and two never-again lessons. Documentation only; README Documentation table gains a row. No credential values appear.
- Tier map totality: MODEL_TIER_MAP in anvil/config.py now resolves review-cheap (the reduced reviewer panel label from routing) to claude-sonnet-5-5, so low risk runs no longer fail at dispatch on an unresolved label. A new regression test (tests/test_tier_map_totality.py) reads the vocabulary from anvil.routing (MODEL_HIERARCHY, MODEL_POLICY values and the default routing table model values) and asserts every label resolves to a member of CONCRETE_MODELS, so any future unmapped label fails the suite. Routing vocabulary and rules are unchanged and the dispatcher still fails loudly on unmapped non-concrete values.
- **Runtime model migration**: The factory's runtime now uses per-station models with claude-opus-5-5 for builders, claude-sonnet-5-5 for spec-writer/test-writer and most reviewers, and openai/gpt-6.1-sol for design stations (reviewer-design, reviewer-ux, builder on UI surfaces). Retired models claude-sonnet-4-5 (retires 2026-11-30) and openai/gpt-6-astra (retired 2026-11-03) are removed from standing wiring. Runtime dispatch is model-based: Anthropic models run through Claude Code print mode via the gateway Anthropic route; openai/gpt-6.1-sol runs through an agentic OpenAI runtime (Codex) via the gateway OpenAI route. Unknown models fail loudly with no fallback. The configured model and executed model must agree or the step fails; the executed model recorded in run reports comes from runtime evidence (what the runtime reports), never copied from the configured label. New dispatcher (tools/dispatch_station.py) routes to claude_station.py or codex_station.py based on model family. The three new models stay unpriced until a verifiable source is recorded; their steps record cost measured false with the reason. Review channel invariants hold for both runtimes: reviewers write exactly their own review file through the scoped channel; wrapper validation and one in-session correction behave the same. The report field astra_measured_tokens_total keeps its name (test suite pins it) with comments updated to say interface stations. Decision record at brain/decisions/0004-model-migration.md. Model route smoke script at tools/model_route_smoke.py probes the four routes (Anthropic text for claude-sonnet-5-5 and claude-opus-5-5, OpenAI text and vision for gpt-6.1-sol).
- Runtime model migration loopback round 3: tier resolution at hand-off. One total map in anvil/config.py (MODEL_TIER_MAP, resolve_model) resolves every tier label the runner can produce (review-balanced and review-strong to claude-sonnet-5-5; fast-builder and reasoning-strong to claude-opus-5-5; writing-strong, fast-reader, media-gen and default to claude-sonnet-5-5); concrete models pass through. The runner hands the runtime only the resolved model, and routed stations record a concrete configured_model; unrouted stations keep their configured label in the report as agent-execution S8 pins. The dispatcher still rejects any value that is not a known concrete model. The OpenAI runtime (tools/codex_station.py) and the smoke script's OpenAI probes now build their endpoint from the gateway environment the line already supplies: the OpenAI provider route derived from ANTHROPIC_BASE_URL (or ANVIL_GATEWAY_OPENAI_URL when set), authorized with CF_AIG_TOKEN, called with the bare id gpt-6.1-sol; no OPENAI_* variables are required, and absence of the gateway environment fails loudly naming the missing variables without their values.
- Runtime model migration loopback round 5: the OpenAI station runtime is agentic. tools/codex_station.py now runs the Codex CLI headlessly (codex exec, stdin closed) in the repo working tree with the packet as the task, against a custom Codex provider for the gateway OpenAI route (derived from ANTHROPIC_BASE_URL or ANVIL_GATEWAY_OPENAI_URL) with the bare model id gpt-6.1-sol. The credential (CF_AIG_TOKEN, or the cf-aig-authorization header in ANTHROPIC_CUSTOM_HEADERS) reaches Codex only through child environment variables named by the provider's env_key and env_http_headers; it is never in argv, output or any file, and runtime stderr is redacted. All stations bypass Codex approvals and sandbox, mirroring the Claude wrapper's skip-permissions on the throwaway runner. Builder and test-writer may write; every other station gets no-edit developer instructions (Codex 0.166 has no setting that drops its apply_patch tool short of replacing the model catalog), and a reviewer is also held after each attempt to changing nothing in the tree under judgment besides its own review file, failing loudly otherwise. Review validation and the one in-session correction match the Claude wrapper; the dispatcher self-reports openai/gpt-6.1-sol only after a successful run. An absent codex CLI or gateway environment fails the station with no completion fallback; the plain completion now lives only in tools/model_route_smoke.py (route_completion), and codex_station.call_openai_api survives solely as a delegate to that probe for the pinned round 3 and 4 tests, never called by station execution.
- Render crash tolerance: video line render wrapper (content/youtube-anvil-v2/blender/render_all.sh) now judges chunks by output files and DONE lines instead of exit codes, tolerates Blender crashes after work completes, prevents single chunk failures from aborting the queue, and runs up to 2 completion sweeps to recover missing frames. Per-chunk outcomes (clean_exit, tolerated_crash, requeued, failed) are recorded in frames/logs/outcome-*.json and aggregated into render-stats.json by tools/render_stats.py. Fixes intermittent Blender 4.5.15 exit crashes that killed two full renders of the wo-gh-18 film at 2,359 of 2,515 frames.
- Render crash tolerance loopback round 2: fixed film.py invocation to use all 6 arguments (section, total frames, outdir, resolution percent, first frame, last frame) restoring compatibility with frozen film.py interface; aligned outcome record and statistics script on "attempts" field; added section ID integer validation in both render_all.sh and render_stats.py to prevent path traversal; replaced heredoc JSON construction with proper json.dumps() encoding to prevent JSON injection; added VIDEO_CONTENT_DIR validation requiring existing directory with durations.json. Tests updated to match real film.py interface and pin the 6-argument invocation contract.
- Render crash tolerance tests: deterministic test suite (T1-T5) for the video line render wrapper's crash tolerance features, verifying output-based chunk judgment (not exit codes), queue continuation despite failures, completion sweeps for missing frame ranges, and per-chunk outcome statistics (clean_exit, tolerated_crash, requeued, failed). Tests drive render_all.sh with fake Blender binaries via BLENDER environment variable, requiring no real Blender installation.
- **Quality standard for visual deliverables**: A standing factory-level charter defines production quality per product type with observable criteria. For physical consumer products: materials (surfaces read as their actual materials), light (one coherent light story with consistent shadows and reflections), contact (objects meet surfaces with weight and pressure), and scale (size reads true against context and human anatomy). For game and illustration products, the project states its own standard in the design system using the same observable form. Reference anchors (owner-supplied boards under design/reference/) carry the quality bar into every visual run; the scaffolding creates the directory alongside design/DESIGN.md and never overwrites existing contents. reviewer-design and reviewer-ux contracts gain a quality section separate from compliance: the reviewer compares outputs against anchors and charter criteria, naming specific gaps by category, with a deliverable able to pass compliance yet fail quality in one run. The quality sections cite the anchor used in comparison or state "charter floor only" when no anchors available. Generating stations (builder, media-producer, brief-writer) verify each output against anchors and charter criteria before review runs per their station contracts, recording the comparison in run evidence (anchor cited, criteria checked, gaps found or explicit none). The composition order is anchors first, then design system and verified learnings, then charter floor; deliberately stylized anchors make stylized the bar. A visual run with no anchors proceeds under the charter floor alone with a visible warning in the report. Runs with no visual surfaces never receive the charter in any packet. For sets of related deliverables (multiple images of one product), the work order designates a canonical identity reference and enumerates identity traits the set must hold constant (finish, detail colors, mounting, proportions, markings for physical products; equivalents stated for other types). reviewer-design runs a same-subject test comparing every asset against the identity reference on each trait; any divergence fails the quality section with asset and trait named, even when each asset individually passes anchor comparison. Work order model gains anchors, identity_reference, identity_traits and deliverable_set fields with path traversal validation (rejects parent directory references, backslashes, absolute paths). Quality module wired into runner: packet_quality_charter_section and packet_anchor_section are called by packet_step and their results passed to _packet_text for imagery stations on visual runs. Control character sanitization protects work order controlled strings in packet output. Status page contrast fixed (secondary text reaches 4.5:1 against dark background) and responsive treatment added for mobile (sticky first column, touch-friendly scrollbar). Quality charter document at docs/QUALITY_CHARTER.md, implementation in anvil/quality.py, 37 tests (23 unit + 14 integration) covering scenarios S1-S7 from quality-standard spec.
- **Post-deploy health verification**: After a run's deploy step completes, the factory verifies the deployed application's health from live signals and records the outcome (healthy, unhealthy, or unknown) with the same honesty as every other verdict. Health verification runs for any run whose project declares a health target: the deployed base URL, key routes to check with expected HTTP statuses, and optionally a platform signal source (Cloudflare Workers analytics via API). Route checks record observed status or transport errors and latency; platform signals record request and error counts for the window since deploy. Healthy requires all route checks passing and platform errors within acceptable limits; unhealthy quotes failing signals in the record and forces the human gate with the health reason even when the approver verdict was approved; unknown (no target, or all signal sources failed to read) is never rendered or aggregated as healthy anywhere. The outcome lands in the run report's health section and modifies the deployment status (deployed and healthy, deployed and unhealthy, deployed with health unknown); the swimlane shows health as a step after deploy. Security hardening includes URL scheme validation (http/https only), SSRF protection (rejects private IPs, loopback, link-local including cloud metadata endpoints), input validation for API parameters (alphanumerics, hyphens, underscores only), HTTP status validation (100-599 range), and exception sanitization to prevent credential or topology leakage. Documentation warns against putting credentials in config files. Projects gain an opt-in application metrics slot in configuration (endpoint and provider_key fields, provider agnostic, no vendor names in factory core or generated configs). Onboard never overwrites existing configurations. Status page rendering includes responsive table handling with overflow containers and mobile media queries to prevent horizontal scrolling at 390x844. Demonstrated on a factory-owned target (status page or intake worker) with health evidence in the demonstration run's report. Supports scenarios S1-S7 from post-deploy-health spec.
- **Design knowledge base and UX module**: ANVIL's design work now runs through a two-layer UX module: a knowledge base layer (reference data for interface styles, color palettes by product type, font pairings, UX guidelines, and product type notes) and a guide layer (design stations that apply the knowledge base on the design model from the routing policy). The factory ships a starter knowledge dataset at design-knowledge/ authored for ANVIL in the factory's voice. Operators can supply runtime knowledge packs (directories outside the repo tree with manifest.json and data files) via work order fields; packs are validated at load, recorded in run reports as operator-supplied inputs, and never written to the project or factory tree. Product type matching is deterministic: the same project product type and pack always select the same slice (product type note, referenced styles/palettes/fonts, general guidelines). Design station packets (reviewer-design, builder for UI surfaces, design authoring paths) gain a Design knowledge section with the matched slice and an authority statement: the project's own design system (design/DESIGN.md, tokens.json) wins on any conflict, and a deviation from the knowledge base alone is never a finding. Design authoring contracts require citation of knowledge sources in DESIGN.md; reviewer-design names the entry behind any suggestion. The catalog marks guided design stations with the designation, and the runner applies the design model (openai/gpt-6-astra) from the routing policy to guided stations at runtime (reviewer-design and writer always; builder only for UI surface work). Supports scenarios S1-S10 from design-knowledge spec.
- Per job cost measurement: Each run step gains a cost record with measured flag, input and output token usage when reported, the model priced from, and the amount when measured. For stations executed by a runtime that leaves session transcripts with token usage, the executor sums the usage attributable to the step's execution window; usage that cannot be attributed to a step is not spread across steps. For HTTP gateway executions, the executor reads the usage object from the gateway response when present and attaches it. A step with no usage source, or an executed model with no price table entry, records measured false, a null amount, and the stated reason. The run report gains a cost section whose total is the sum of measured steps only, with measured and unmeasured step counts; the swimlane shows the total with its coverage counts. Prices live in configuration as a price table mapping model names to input and output prices per million tokens, every entry labelled with its source and the date recorded; the loader rejects an entry missing either label. Cost measurement changes no verdict: the approver, the gates and the human gate read nothing from the cost section. Supports scenarios S1-S5 from cost-measurement spec.
- **Rendered design review**: reviewer-design now judges screenshots of the built page at defined breakpoints, not just source code. Projects can declare a servable web page in anvil.yaml with serve command or static root, page path, and breakpoints (defaults 390x844 and 1440x900). After builder completes, the runner serves the project locally, captures PNG screenshots per breakpoint into runs/<id>/evidence/, and includes them in reviewer-design's packet with citation instructions for layout/spacing findings. When serving or capture fails, the review states that rendered evidence could not be captured and gives the reason. Run reports list screenshot evidence with paths. Configuration-driven, security-hardened (prevents command injection, path traversal, URL injection, validates dimensions, uses dynamic ports, cleans up process groups, sets secure evidence directory permissions). Factory's own status page serves as demonstration.
- **UX reviewer (reviewer-ux)**: A second design lens that judges user experience separately from visual system compliance. reviewer-ux evaluates four dimensions: user flows and task completion (can the primary task be started, followed and finished), usability heuristics (visibility of state, real-world match, user control, consistency, error prevention/recovery, recognition over recall), accessibility basics (labeled controls, focus visibility, contrast per design tokens, text alternatives, keyboard reachability), and interface copy clarity (labels, buttons and messages that say what they mean). The station explicitly excludes visual system compliance (tokens, type scale, palette) as reviewer-design's lens. reviewer-ux is a guided design station receiving the UX guidelines slice from the knowledge base, rendered evidence when screenshots exist, and the design model from routing policy. Added to the reviewer groups of sdlc-default, content-default and content-short pipelines. Routing activates reviewer-ux only when the work order carries a UI surface; on work with no UI surface it is routed out before execution with the surface rule named, and non-UI work pays nothing for the lens. Run reports and swimlanes list reviewer-design and reviewer-ux as separate entries with independent verdicts and findings. When no rendered screenshots exist, reviewer-ux states it judged from source and knowledge slice without rendered evidence.
- Risk and surface routing: A deterministic routing step runs after intake and before reviewers, selecting which reviewers run and which models are used based on the work order's risk rating and surfaces. Low risk work with no UI or security surface runs a reduced reviewer panel (reviewer-spec and reviewer-tests) at a cheaper configured model. Security surfaces always keep reviewer-security in the set at a strong model; UI surfaces keep reviewer-design. Medium and high risk work runs the full panel at policy models, with high risk explicitly recording no reduction applied. Null risk (unrated work) defaults to the full panel. Routing rules live in project configuration with a factory-shipped default table. The routing record (selected reviewers, routed out reviewers with reasons, model assignments, and decision rationale) is written to the run directory and rendered in the report with a dedicated section and swimlane summary. Routed out reviewers are recorded as expected absences, never counted as failures. The approver aggregates only the reviews from selected reviewers, and its verdict rule states the expected count after routing. Model routing policy defines a ceiling: routing may reduce models below the policy but never exceed it. Configuration loading validates all model assignments against the policy ceiling, validates reviewer lists contain only valid reviewer station IDs, and validates all model references exist in the model hierarchy; violations fail at load with the offending value named. Policy ceilings can be overridden in project configuration with factory defaults applied as fallback when absent. Routing trusts intake outcomes as authoritative (documented security consideration: intake owns risk assessment, routing owns panel selection). Gates (checks and scenario-to-test) are unaffected by routing and always run as configured. Supports scenarios S1-S7 from risk-routing spec.
- Intake outcomes: Intake can now reject, rescope, or park work orders with recorded reasons and questions. The work order model gains intake_outcome (outcome, reasons, questions, rescoped_description), risk rating (low/medium/high) and surfaces list. Rejected outcomes (harmful, deceptive or unlawful purposes) are terminal - the runner stops after intake, status becomes rejected, and no downstream stations execute. Rescoped outcomes rewrite the work order description to buildable scope with the cut recorded, and downstream packets carry the rescoped description. Waiting_info outcomes park work orders until questions are answered, status becomes waiting_info, and a later run can proceed from intake again. Accepted and rescoped work orders carry intake's risk rating and surfaces from the defined vocabulary (ui, security, data, payments, deploy, content, api). Run reports and swimlanes render rejected and waiting states honestly with reasons and questions shown. Intake station prompt documents all four outcomes, the refusal class, rescope discipline, and risk/surface vocabulary. Supports scenarios S1-S5 from intake-outcomes spec. Input validation enforces the intake outcome vocabulary (accepted, rejected, rescoped, waiting_info), risk levels (low, medium, high), and surfaces vocabulary (ui, security, data, payments, deploy, content, api), with required field validation for each outcome type (reasons for rejected, rescoped_description for rescoped, questions for waiting_info). Report rendering escapes markdown and HTML special characters in user-provided content (reasons, questions) and fences rescoped_description in code blocks to prevent content injection.
- Deterministic checks gate: a new station that runs project-configured check commands and validates protected paths before reviewers see the work and again before deploy. Check commands and protected paths are resolved from the base ref snapshot (never from builder-modified files), protected paths default to `tests/` and the checks config itself, and gate failures trigger loopback to the builder or block deployment. Runs twice per pipeline: pre-review (after builder, before reviewers) and pre-deploy (after approval, before deployer/publisher). Projects with no checks configured record the gate as `not_configured` and proceed normally. The gate is visible in the swimlane and fully recorded in the run report. Documentation: `docs/CHECKS-GATE.md`.
- Checks gate protected path semantics clarification: The gate judges only the builder station's changes for each attempt (working tree delta across builder execution), not cumulative changes from all stations. Builder modifications or deletions of base ref files under protected paths are violations; builder additions to protected paths are recorded as observations, not violations. Test-writer output (scenario tests written from the spec) is part of the judging apparatus, not the work under review. Each attempt is judged on its own delta. The gate output records the basis judged (builder_delta with attempt number) and observed additions.
- Checks gate CLI base ref derivation: When running in a git repository, the CLI automatically derives the base ref as the merge base of HEAD and the project's base branch (configurable via `base_branch` in anvil.json, defaulting to the repository's default branch). The `anvil run` command accepts `--base-ref` to override automatic derivation. The base ref used is recorded in the run report for auditable configuration provenance. This ensures the S4 control (base ref resolution) is wired through the CLI execution path, not only the module API.
- Review producer: reviewer stations write their own review file at `runs/<work-order-id>/<station-id>.review.json`. The runner never transcribes executor output to the review file; it reads the file the reviewer wrote. Before a reviewer step executes, the runner removes any pre-existing review file at that path so presence at exit means produced in this run. Missing review files record `review_file_missing` (distinct from `review_parse_failed`) in the step envelope, and the station contributes zero reviews. The wrapper validates the review file at station exit and allows one in-session correction attempt when the file is missing or malformed; a second failure stands as recorded. Path validation prevents work order IDs or station IDs with path separators or parent references from escaping the intended directory. Reviewers use Edit, Write and NotebookEdit tools are disallowed for reviewer stations; reviewers write the review file via Bash.
- Review parsing integrity: one authoritative review channel per reviewer station step (`runs/<work-order-id>/<station-id>.review.json`), whole document parse (no scanning), fail closed on malformed reviews with `review_parse_failed` in the step envelope, and approver rule states both counted and expected numbers when counted reviews are fewer than expected. Reviewer packets and prompts updated to name the review file path and state the complete answer is exactly one review JSON object. Verdict vocabulary standardized to pass, fail, changes_requested across all reviewer stations.
- Project design systems: Every project can define its own design system at design/DESIGN.md (brand identity, art direction, component rules, motion rules, quality bars) and design/tokens.json (machine-readable token values). Scaffolded by anvil init, anvil new-project and anvil onboard; never overwrites existing files. Interface-producing station packets (builder, writer, media-producer, brief-writer, reviewer-design) carry a Project design section with tokens and quality bars. New reviewer-design station judges interface output against the project's design system; added to sdlc-default, content-default and content-short pipelines. Missing design systems produce run warnings and reviewer-design findings instead of silent passes.
- Verified memory gate: brain/learnings.md is a verified store behind a provenance check. Proposals wait quarantined in brain/inbox/ and are promoted only when deterministic code confirms the cited run report exists, the cited artifact exists, and the evidence matches the report. Packets carry a Verified learnings section sourced only from non demoted verified entries; demotions are recorded as decisions. New commands: check-brain, promote-learning, demote-learning.
- Bounded supervisor: a 24th station that runs between runs. Deterministic stall signals over the run record (repeated reviewer fails, exhausted loopbacks, repeated no_reviews, deployed_unverified) trigger a supervisor packet; executed proposals are validated against the catalog plus a constitution (intake, approver and triage-human required, reviewer coverage may not shrink) and filed under pipelines/proposals/. Nothing auto applies.
- Model provenance: every step and envelope records configured_model in all modes; executed steps record executed_model and an executor object {kind, detail}. An http executor's executed model is its configured endpoint model; a command runtime's model is recorded only when its own output reports one, never guessed. The status page shows the model under each station name.
- Agent execution: `anvil run --execute` with a `runtime` object in anvil.yaml. Command executors (shell template with {packet} and {output}) and HTTP executors (OpenAI style endpoint, key from a named environment variable) run station packets, write output artifacts, and record reported usage tokens while cost stays null unless reported.
- Run scoped approver: the approver now aggregates only reviews produced during the same run. A run whose reviewers only produce packets ends with verdict no_reviews; standing project reviews remain the record read by `anvil check`.
- Automatic deploy and verification: a `deploy` object in anvil.yaml lets an approved execute mode run with no human gate blocking run its deploy command, then a deterministic verification gate. Deployment status is reported as deployed_verified, deployed_unverified or deploy_failed, with verify findings written for failed verification.
- Intake worker: POST /github accepts GitHub webhook deliveries for issues, with optional HMAC signature verification through GITHUB_WEBHOOK_SECRET, mapping opened or anvil labeled issues to work orders.
- Run status page: `anvil status-page <project>` renders every run report in a project into one self contained HTML page (Arananet style, inline CSS, no external assets) for Cloudflare Pages, GitHub Pages or any static host, with skipped unreadable runs noted in the footer.
- **Status dashboard lifecycle stages**: The status page now shows a lifecycle board with each work order's stage progression. Stages (SPEC, BUILD, REVIEW, APPROVED, MERGED) are derived from evidence in run reports: spec-writer executed for SPEC, builder executed for BUILD, reviewer steps executed for REVIEW, approved verdict for APPROVED, and merge records for MERGED. Intake states (PARKED from waiting_info verdict, REJECTED from rejected verdict) are shown instead of stage progression when applicable. NEEDS HUMAN badge appears when decision.human_gate.required is true. The board is one row per work order with ID (as a real anchor link to the detailed run section), title, stage sequence showing reached stages marked and current stage highlighted, reproducible from the same data, and generated from run reports plus merge_records/ data with no network calls or inference. Board styling uses a consistent spacing scale defined via CSS custom properties, adapts to narrow viewports (below 400px) without horizontal scrolling via flex-wrap, and all text/background pairs meet WCAG 4.5:1 contrast minimums for accessibility. Supports scenarios S1-S9 from status-lifecycle-stages spec.

## 0.1.0 - 2026-10-28
- First release: deterministic pipeline engine, gates, approver and runner.
- 23 stations and 8 pipelines: sdlc-default, hotfix, docs-only, scout, plan-build-test, greenfield, content-default and content-short.
- Content domain on the same core: 9 content stations, brief and disclosure gates, publishing as a human gate risk hint, a content brief template and a worked content example.
- License: Apache 2.0, matching the OpenSpec template (LICENSE carries Copyright 2026 Eduardo Arana).
- Existing project onboarding: anvil onboard analyzes a codebase read only, adds only missing factory files, drafts a baseline spec and reports gaps as suggested first work orders. The intake worker is deployed live at anvil-intake on Cloudflare (workers.dev).
- Greenfield mode: idea work orders, a blueprint station, a blueprint catalog (python-service, cloudflare-worker, static-site) and the anvil new-project command that scaffolds a project from zero.
- Core Four project config in anvil.yaml with per station overrides.
- Runner packets, typed envelopes, gate loopback and swimlane observability.
- Project scaffolding, spec templates and brain structure.
- Cloudflare intake worker with node tests.
- Taskline example built on the line, in its own repo.
