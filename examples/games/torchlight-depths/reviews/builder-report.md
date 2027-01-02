# Builder report: Torchlight Depths

The faults the revised spec names are fixed in `public/index.html`: open doors no longer hide the fight, and the demo hero no longer spins on the spot or swings at nothing. `npm test` passes: tests 104, pass 102, fail 0, skipped 2 (223 s). I changed no tests.

**Passes so far**

- **Before this one.** The lens blur smeared the rear walls of the hero's room, a boss hid the hero, sword arcs were faint, slime remains looked like yellow paint, and puddles looked like flat grey stains. All were changed in the drawing only.
- **This pass (4).** I saw whole rear walls lying flat behind the fight, black slabs where walls end, black holes on top of cut pillars, and puddles that were brown stains with a hard zigzag. Rear walls now stay up unless someone is really behind them, wall ends show stone, cut tops are lit, and water is dark with broken firelight that follows the torch. Rules and pilot are as they were.

## What changed

| Change | Files | Serves |
|---|---|---|
| A door leaf, wall or tall prop that hides the hero or a monster fighting him drops to a stump and keeps its shadow | `src/view/framing.js`, `rigs.js`, `view.js`, `src/core/doors.js` | R7, R53, S8, S59 |
| `state()` reports `occluded` for each monster, and counts open leaves | `src/main.js`, `src/view/framing.js` | S57, S59 |
| Open leaves are solid once they have swung; whoever stands there is pushed aside first | `src/core/doors.js`, `sim.js`, `space.js` | R21, S23 |
| The demo hero only swings when the stroke can land, finishes an errand he began, and ignores foes he cannot walk to | `src/core/pilot.js` | R40, S44, S60, S61 |
| A wandering monster comes sooner when none is near, and less often late on depth 1 | `src/core/sim.js` | R42, S38, S46 |
| Puddles are a see-through film that mirrors the flames; opened chests hold coins that shine only when lit | `src/view/shaders.js`, `level.js`, `rigs.js`, `view.js` | R8, R18, S20 |
| Puddles are cold, dark water with irregular glints, thickest on the side of the flame | `src/view/shaders.js` | R18, S20 |
| A wall that hero and monsters stand in front of is not cut, and a fight no longer holds it down | `src/view/framing.js` | R7, R18, R53 |
| Wall ends show stone courses; the top of a cut is lit and no longer flickers | `src/view/level.js`, `shaders.js` | R8, R18 |
| The hero's own hit flash is 0.5 of full white, so he stays readable | `src/view/view.js` | R25 |
| The sharp band includes the rear walls of the room; blurred embers no longer speckle | `src/view/framing.js`, `shaders.js`, `view.js` | R15, R16, S17 |
| The hero shows through a boss who stands in front of him | `src/view/view.js`, `shaders.js` | R7 |
| Brighter sword and torch arcs with a crisp edge; boss flash at 0.3 of full white; darker slime remains | `src/view/fx.js`, `shaders.js`, `view.js` | R16, R23, R25 |

Decisions: `0002-torchlight-clear-view.md`, `0003-torchlight-water-film.md` and `0004-torchlight-boss-and-lens.md` in `brain/decisions/`. Stone, wood and fire colours are those of the first build.

## Verification

| Command | Result |
|---|---|
| `npm install --silent --no-audit --no-fund` | exit 0 |
| `npm test -- --test-concurrency=4` (final tree) | tests 104, pass 102, fail 0, skipped 2 (223 s) |
| `TORCHLIGHT_FULL=1 node --test tests/torchlight-sight.test.cjs` (final tree) | tests 4, pass 4, fail 0 |
| `TORCHLIGHT_FULL=1` for `torchlight-attract`, `-hesitation`, `-page` (earlier pass) | 16 of 16, 4 of 4, 22 of 22 |
| `anvil look . --order torchlight-depths --journey` (final tree) | passed, phone and desktop |

The last three full-length files were not repeated, because no rule or pilot code changed since. The cut-away rule did change, so its full-length tests were.

Over seeds 1-6, 4 minutes each, rear and corridor walls were down for 642 wall-seconds (949 before this pass). The part with nobody behind them fell from 471 to 208; what is left is the 1.6 s a wall stays down after someone leaves, plus nearby fights. The hero was never occluded.

Over seeds 1-10, 10 minutes each, the hero now misses with 2.7 % of his swings (first build: 11.2 %) and lands about as many hits (5869 against 5794). All figures are in `evidence/E4-measurements.md`.

## Evidence

In `runs/torchlight-depths/evidence/`: E1-E3 were retaken from the final build with `capture.cjs`. `P-rear-walls-before-after.png` shows this pass's changes. The other `P-` frames are older, so they lack the latest walls and water. They answer the craft plan: doors in four states, shadows round a crate and bars, 20 s into depths 2 and 3, and the four themes before and after.

## Open

- **60 fps is unmeasured.** This machine has no graphics card.
- **The potion can come late.** S38 holds for its seeds 1-5. Over seeds 1-160, five runs drink the first potion after 70 s.
- **A swinging leaf can brush a figure.** Leaves become solid when they stop, 0.5 s after opening. The hero touched one in 2 of 8 five-minute runs.
- **Cut walls still bob sometimes**: over seeds 1-6, 4 minutes each, a wall dropped again within 3 s of rising 26 times (30 before this pass).
- **Near a strong wall fire the torch's reflection barely moves.** Measured as in S20 on seeds 1-8, the glints shift by more than the test's 0.1 m on six puddles and by 0.05 and 0.02 m on seeds 5 and 6. The test itself uses seed 1 (0.20 m).
- **The hero behind a boss is half transparent**, not fully clear, and `heroOccluded` does not count bodies.
- **A skeleton behind the locked door** can still swing at the hero through it. It does no damage.

## For the test-writer

S23 can report up to 0.05 m of overlap with a door that has just opened, because it reuses a map up to 30 steps old. Checked against the live solids at every step, seeds 1-9 for 10 minutes each, the real overlap is 0.00001 m at most.
