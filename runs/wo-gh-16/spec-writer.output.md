I added a Refire section to the end of `.openspec/specs/review-parsing-integrity/spec.md` for this verification run. Everything above it, including the approved status, R/S1–S6 and loopback rounds 1 and 2, is unchanged and still applies, the same way earlier rounds only ever added sections.

**Requirements and scenarios I wrote** (nothing existing was changed):
- **V1 / S7 – check, don't invent:** the builder only changes a file to fix a leftover defect it can point to in this run's evidence, and must name the evidence path or failing test. If it finds nothing, an output with no changed files that says how each of S1–S6 was checked counts as complete.
- **V2 / S8 – parser stays as it is:** no changes to `parse_review`, the review file format or the canonical contract wording, and no code that reads a verdict out of prose. `tests/test_review_parsing_integrity.py` must still pass without edits.
- **V3 / S9 – every expected reviewer counted:** in `runs/wo-gh-16/report.json`, the reviewers in `reviews_counted` must match `reviews_expected` exactly and `reviews_uncounted` must be empty. Every expected reviewer must have a `runs/wo-gh-16/<station>.review.json` that the parser accepts, and no envelope may record `review_parse_failed`. A short count fails S9 even if the verdict is approved.
- **V4 / S10 – run result:** verdict `approved`, `exit_status` `completed`, and the checks gate green.
- **Write set and out of scope:** the order's 15 builder paths, all ten reviewer prompts included. `tests/`, `anvil.json` and `pipelines/` are off limits to the builder; any test change goes to test-writer. This filing approves no change to protected paths or pipelines.

**For the owner to decide:**
1. **How many reviewers count as "every expected reviewer".** The sdlc-default panel lists six reviewers, but routing drops reviewer-ux when there's no `ui` surface. Intake gave this order `data` and `content`, so I expect 5, the same five as wo-gh-65. The spec ties acceptance to the run's own `reviews_expected` list rather than a fixed number, and forbids adjusting routing to make that list shorter. If you meant all six, that needs a routing change, which this order puts out of scope.
2. **Requirement numbering.** The original requirements have no ids of their own; they're only cited through S1–S6. I left them as they are because earlier rounds froze that text against rewriting. If you want R ids added, that's a rewrite you'd need to approve.
{"model": "claude-opus-5-5"}
