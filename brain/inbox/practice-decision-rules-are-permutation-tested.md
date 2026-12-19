Kind: practice
Topic: Decision rules are permutation-tested
Rule: Where a station or a project function reduces an ordered event stream to a decision set (queues, gates, aggregations), the test suite replays the events in every permutation of the stream (or a seeded sample when the stream is too large to enumerate) and asserts the decision set is identical in all of them; any conflict at the winning key resolves to an explicit hold outcome, never to whichever row arrived last.
Languages: 
Surfaces: 
Stations: test-writer, builder, checks-gate
Enforcement: gate
Source: decision brain/decisions/0006-owner-authored-changes-intake.md
Provenance: external validation adopted on the owner's order of 2026-12-19 ("Aplica si tiene sentido"), from the replay method demonstrated in Lummox, "How to Build a One-Person Company With GPT-6.3 Astra" (2026-12-12): on a four-row inbox, a last-row-wins shortcut scored 6 of 24 under permutation, a highest-revision rule scored 24 of 24, and adding conflict detection at the winning revision with a hold outcome passed 10 of 10 synthetic cases. The line neither produced nor reviewed that work. Deposited as a candidate practice under decision 0006 intake; promotion to brain/practices.md awaits the owner's word.
