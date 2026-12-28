# Review Parsing Integrity

Status: approved
Slug: review-parsing-integrity

## Roles
- implementer: builds the change described here
- reviewer: checks the change against this spec
- qa: checks the scenarios below with tests
- product_owner: owns the purpose and accepts the result

## Purpose
Establish one authoritative review channel per reviewer station step, parse the whole document without scanning, fail closed on malformed reviews, and report shrinkage when counted reviews are fewer than expected.

## Requirements
- For each reviewer station step in execute mode, the runner designates runs/<work-order-id>/<station-id>.review.json as the authoritative review channel, writes the executor returned output to it verbatim before parsing, and counts reviews only by parsing that file. The free output transcript stays as provenance and is never parsed for a review.
- The review file must parse as exactly one JSON object (surrounding whitespace and one surrounding markdown code fence allowed) with station equal to the step station id, verdict one of pass, fail, changes_requested, and findings a list of strings. No code path counts a review from scanned text. Model provenance scanning is a different mechanism and stays untouched.
- A missing, empty or malformed review file records review_parse_failed in the step envelope and contributes zero reviews; a verdict is never guessed.
- When the counted review set is smaller than the expected set, the approver rule sentence in the run report decision object states both numbers.
- Reviewer packets name the review file path and state that the station complete answer is exactly one review JSON object for that file.
- Every reviewer station PROMPT.md carries the same output contract. No reviewer prompt contains a worked example that parses as a review.
- The runtime restatement in tools/claude_station.py names the same single JSON object contract and introduces no second channel.
- The deterministic reviewer-design rule for projects with no design system (project-design-system S5) is spine behavior outside the parser and stays unchanged.

## Scenarios

### Scenario: One authoritative channel
- S1: Given a reviewer station step in execute mode, when the runner processes the step, then it writes the executor output to runs/<work-order-id>/<station-id>.review.json and counts reviews only by parsing that file, never from the free output transcript.

### Scenario: Whole document parse, no scanning
- S2: Given a review file, when the runner parses it, then it must parse as exactly one JSON object (surrounding whitespace and one surrounding markdown code fence allowed) with station equal to the step station id, verdict one of pass, fail, changes_requested, and findings a list of strings, with no code path counting a review from scanned text.

### Scenario: Fail closed and reported, with shrinkage flagged in prose
- S3: Given a missing, empty or malformed review file, when the runner processes it, then it records review_parse_failed in the step envelope, contributes zero reviews, and when counted reviews are fewer than expected, the approver rule sentence states both counted and expected numbers.

### Scenario: Platform25 round 2 evidence shape counts as pass
- S4: Given output carrying a non-review example object plus the station real pass review with empty findings in the authoritative channel, when the runner parses it, then it counts the reviewer station as pass.

### Scenario: Packet and prompt contract
- S5: Given reviewer packets and PROMPT.md files, when they are checked, then packets name the review file path and state the complete answer is exactly one review JSON object, every PROMPT.md carries the same output contract, no PROMPT.md contains a worked example that parses as a review, reviewer-design has its three JSON examples removed and verdict vocabulary corrected to pass, fail, changes_requested, and tools/claude_station.py runtime restatement names the same single JSON object contract.

### Scenario: Regression tests in the factory suite
- S6: Given the factory test suite, when it runs, then it includes tests named for their scenarios: example object before the real review counts the real verdict; prose only output counts zero with review_parse_failed and the decision rule sentence stating counted and expected numbers; the platform25 evidence shape counts as pass; and a catalog test that every reviewer prompt carries the contract and none contains a JSON object that parses as a review, while keeping the whole suite green, all eight pipelines valid, no station added, removed or renamed, and model routing untouched.

## Loopback round (final, authorized at the human gate 2026-11-01)

Round 1 landed the authoritative review channel, the whole document parser, the fail closed rule, the shrinkage sentence in the decision rule, the regression tests, and the reviewer-design prompt contract. Its verdict was changes_requested on two S5 items only, counted by reviewer-spec and reviewer-architecture. This loopback closes exactly those two items and nothing else:

- L1: Every reviewer station PROMPT.md carries the same output contract section. Round 1 added the section to stations/reviewer-design/PROMPT.md only (its Output Format section, with the worked examples rewritten in non JSON form and the verdict vocabulary corrected to pass, fail, changes_requested). Add the identical section to the other eight reviewer prompts: reviewer-spec, reviewer-security, reviewer-tests, reviewer-architecture, reviewer-platform, reviewer-voice, reviewer-brand, reviewer-facts. Identical means the same section text and structure, with only the station id changed where the section names it. After this change, no reviewer prompt in any station contains a worked example that parses as a review.
- L2: One canonical contract wording. The packet output contract in anvil/runner.py, the section that names the review file path runs/<work-order-id>/<station-id>.review.json, is the canonical statement of the contract. The runtime restatement in tools/claude_station.py must not state a second, divergent contract: it either repeats the canonical statement word for word or defers to the packet section without restating contract terms. After this change the two channels cannot diverge: no channel omits the review file path while presenting itself as the complete contract, and no channel words the verdict vocabulary differently.

Tests: extend the S5 catalog coverage in the factory suite so the suite itself asserts both items: every reviewer PROMPT.md carries the output contract section, and the wrapper restatement matches the canonical packet wording or defers to it. The whole suite stays green, all eight pipelines valid.

Frozen in this round: parser behavior and the review file format; the eight pipelines; the station set (none added, removed or renamed); model routing; the round 1 implementation in anvil/runner.py apart from wording alignment required by L2; and the substance of every requirement and scenario above. The spec is not condensed or rewritten in this round; this section is the operative scope.

## Loopback round 2 (final, loopbacks 2 of max 2)

The loopback round 1 run executed the full line and returned changes_requested with 1 of 5 reviews counted. The parser fix worked as designed: parse_review failed closed on four malformed review files (prose markdown in the reviewer-spec, reviewer-tests, reviewer-architecture and reviewer-design .review.json files), named them as parse failures, contributed zero and never guessed; reviewer-security wrote one markdown fenced JSON object, which the parser explicitly allows, and it counted. Its counted finding, quoted verbatim, is the first scope item of this round:

"L2 incomplete: tools/claude_station.py REVIEW_SUFFIX defers to the packet ('The output contract is stated in the packet above') but then restates contract terms ('Your complete answer is exactly one review JSON object in this shape'). Per loopback spec L2, the wrapper must either repeat the canonical wording from anvil/runner.py word-for-word OR defer without restating. Currently it does both, creating divergent contract statements. Fix: either remove the restatement (keep only 'The output contract is stated in the packet above.') or repeat the canonical file path wording verbatim from anvil/runner.py lines 150-153."

- L2 completion: resolve tools/claude_station.py REVIEW_SUFFIX exactly as the counted finding prescribes, in one of its two compliant shapes: (i) the wrapper repeats the canonical wording from anvil/runner.py word for word, or (ii) the wrapper defers to the packet without restating contract terms. The builder states in its output which shape it chose and why, weighing this run's evidence: 4 of 5 reviewer stations ignored a contract stated once in the packet, so verbatim repetition at the wrapper level (the last text the station sees) carries a compliance argument, while pure deferral carries a single source argument. A hybrid that restates the contract in new words is the defect itself and must not recur. Word for word is read against the parameterized canonical sentence (runs/<work-order-id>/<station-id>.review.json with the parameters resolved for the station being run), not against a hardcoded literal path. The S5 catalog tests are extended to assert the chosen shape exactly.
- Reviewer compliance strengthening: within the station prompt surface only (packet assembly and packet closing line in anvil/runner.py, the wrapper suffix in tools/claude_station.py, placement or repetition of the contract inside reviewer station prompts), strengthen compliance with the existing contract so every reviewer station's complete answer is exactly one review JSON object (one surrounding markdown code fence allowed). The contract content, the review file format and the parser are frozen: no parsing prose, no extracting verdicts from text, no loosening parse_review, and every repetition of the contract is the canonical wording verbatim. If the builder concludes no prompt level lever remains beyond the L2 completion, it states that plainly in its output rather than inventing machinery.

Success measure: the compliance count in the run report (reviews counted out of 5 expected) alongside the verdict. Frozen in this round: parser behavior and the review file format; the contract content; the eight pipelines; the station set; model routing; the substance of every requirement, scenario and the loopback round 1 section above. This section is appended, nothing above is rewritten or condensed.

## Refire (verification run, owner ordered 2026-12-28)

The implementation from round 1 and loopback rounds 1 and 2 stands on main. The operator verified it against main 41c8a7819c on 2026-12-28: tests/test_review_parsing_integrity.py carries 21 regression tests and passes, the full factory suite passes (898 tests, OK, 18 skipped), and all eight pipelines validate. One success measure was never met: an executed run of this order in which every expected reviewer is counted from its review file. The 2026-11-03 run counted 2 of 5. This refire runs the order through sdlc-default on current main to produce that evidence. Every requirement, scenario and loopback section above stays unchanged and in force. This section adds only the verification obligations below.

### Requirements
- V1 (verify, do not invent): The builder checks the requirements and scenarios S1 to S6, L1 and L2 end to end against current main and changes a file only to fix a residual defect it can show from this run's own evidence. For each change, its output names the defect, the evidence path under runs/wo-gh-16/ or the failing test, and the spec clause involved. If it finds no residual defect, its output is verification only: no changed files, and a statement per scenario S1 to S6 of how it was checked. That counts as a complete, acceptable builder output.
- V2 (parser frozen): No change to parse_review behaviour, the review file format (runs/<work-order-id>/<station-id>.review.json, one JSON object with station, verdict in pass, fail, changes_requested, findings a list of strings, one surrounding markdown code fence allowed) or the canonical contract wording. No code path parses prose or pulls a verdict out of free text.
- V3 (full count from review files): In this run's runs/wo-gh-16/report.json, the station set in decision.approver.reviews_counted equals decision.approver.reviews_expected, and decision.approver.reviews_uncounted is empty. Each station in reviews_expected has a file runs/wo-gh-16/<station-id>.review.json that parse_review accepts. No step envelope records review_parse_failed. The expected set is the one routing produces for this run. With intake surfaces data and content and no ui surface, reviewer-ux is routed out, as in wo-gh-65, where the expected set was reviewer-spec, reviewer-security, reviewer-tests, reviewer-architecture and reviewer-design. The builder must not shape routing to shrink the expected set.
- V4 (run acceptance): The report shows verdict approved, exit_status completed, and a green checks-gate step.

### Scenarios
- S7 (V1): Given current main with no residual defect, when the builder runs, then git diff against base_ref shows no changes in the builder write set. The builder output lists S1 to S6, each with its check (test name or evidence path), and is accepted as complete. Given a residual defect, when the builder fixes it, then each changed file maps to a named defect with an evidence path or failing test, and every changed file is inside the builder write set below.
- S8 (V2): Given the run diff, when reviewers inspect it, then the diff has no hunk that changes parse_review or the review file format, the canonical contract sentence in anvil/runner.py and the REVIEW_SUFFIX shape in tools/claude_station.py are byte-identical to base_ref unless V1 evidence justifies the change and the change leaves the wording canonical, and tests/test_review_parsing_integrity.py still passes unmodified.
- S9 (V3): Given runs/wo-gh-16/report.json after the run, when reviews_counted is compared with reviews_expected, then the two station sets are equal, reviews_uncounted is [], each expected station has a runs/wo-gh-16/<station-id>.review.json that parse_review accepts with station equal to its file station id, and no envelope under runs/wo-gh-16/envelopes/ contains review_parse_failed. A count such as 4 of 5 fails this scenario even when the verdict is approved.
- S10 (V4): Given runs/wo-gh-16/report.json, when it is read, then verdict is "approved", exit_status is "completed", and the checks-gate step is recorded as passed.

### Write set
- Builder, only when V1 justifies a change: anvil/runner.py, anvil/approver.py, tools/claude_station.py, stations/reviewer-{spec,security,tests,architecture,design,ux,platform,voice,brand,facts}/PROMPT.md, docs/EXECUTION.md, CHANGELOG.md.
- Protected and off limits to the builder: tests/, anvil.json, pipelines/. A test change, if V1 evidence calls for one, belongs to the test-writer station and only in tests/. This filing authorizes no protected_paths change and no pipeline change.
- Run artifacts under runs/wo-gh-16/ are written by the runner and its stations as usual.

### Out of scope
New parsing behaviour or tolerance; changes to the contract content or review file format; changes to routing, model routing, the station set or the eight pipelines; changes made only to justify the run; and merging to main, which stays at the owner's gate after the deployer packages.
