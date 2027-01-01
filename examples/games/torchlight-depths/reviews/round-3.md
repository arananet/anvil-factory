# Review panel, round 3

Six reviewers, each in a fresh session. Their findings, as written.

| Reviewer | Verdict |
| --- | --- |
| Spec | pass |
| Security | changes requested |
| Tests | pass |
| Architecture | pass |
| Design | changes requested |
| Use | changes requested |

## Spec: pass

- No blocking spec defect found. R1-R16 each have an implementation in src/. The controller's 'npm run check' exited 0, including the fresh-build comparison, rules and browser tests. The rules tests cover S2 and S3, and the browser test covers S1, S4, S5, S7 and S8. S6 rests on the filed journey (DEPTH 2), which the packet says the controller replayed.
- Observation, not blocking (R9, 'a floor takes one to two minutes'): the logged floor times run from 67 s to 132 s, so some floors exceed two minutes. tests/rules.test.mjs accepts anything over 50 s and under 150 s, with 75% at or under 125 s, which is looser than the spec wording. I read the spec figure as approximate.
- Observation, not blocking (R6, 'skeletons with ... a front shield'): in src/sim.js a skeleton spawns with block = 0. The shield is only raised by chance after a stagger (50%) or after a recover (60%), so a first encounter has no shield.
- Limits of this review: I read the source and the executed logs but ran no browser or commands on the product. Appearance (R2-R4) was not judged from frames. Sound (R14) has not been heard, and the frame rate on a real graphics card (R15) is unmeasured, both declared gaps in the work order.

## Security: changes requested

- Third-party licence (security-baseline, dependencies: vendored material keeps its licence and records its source and version): public/index.html bundles three.js 0.188.0, but carries only its '@license / Copyright 2010-2026 Three.js Authors / SPDX-License-Identifier: MIT' headers. The MIT permission and warranty text is absent: the only 'Permission is hereby granted' in the page belongs to the Silkscreen OFL, and 'THE SOFTWARE IS PROVIDED' does not occur. MIT requires the permission notice in all copies or substantial portions, and the page is the distributed copy. Fix in build.mjs and src/page.html: embed node_modules/three/LICENSE, with its package name and version, the same way %OFL% embeds the font licence, then rebuild.

## Tests: pass

- Every spec scenario S1 to S8 has executed evidence. S1, S4, S5, S7 and S8 are in tests/browser.test.cjs (S4 also in tests/rules.test.mjs). S2 and S3 are in tests/rules.test.mjs. S6 is in the filed journey, which reaches DEPTH 2 at 390x844 and 1280x720, and in the descents assertion in the rules tests.
- The tests exercise the real artifacts. The browser test serves public/index.html, build.mjs --check confirms that it matches src/, and the rules tests drive the real Game and Level classes with fixed seeds.
- The controller's checks gate exited 0. My own 'npm ci --silent && npm run check' failed once at tests/browser.test.cjs:96 ('the first key causes no blow'). Two further full runs and six standalone browser runs passed. This is a timing fault in the test, not in the product (see test_gaps), so it does not send the product back. It can fail a later gate at random.
- The interaction frames show no blocking discontinuity: entry, takeover, death, restart and DEPTH 2 follow one another at both viewports, and the demo resumes after the input stops.
- Flaky assertion, tests/browser.test.cjs:96 (S4): after act('seed') the demo starts its own attack within 12 simulated frames (probe with seed 3: state 'move' at 6 frames, 'attack' at 12). If the Space press arrives that late, hero.action is already 'attack' and the assertion fails although the key caused no blow. Fix: release control or seed, then read the state and press in one page.evaluate, or assert that no new swing starts compared with the state just before the key. tests/rules.test.mjs already proves the rule deterministically.
- S1 accepts 'moved OR slain increased', so the browser test alone does not require both moving and fighting. The rules tests do show fighting.
- S7: the 1280x720 fit list omits #you, #keys and the notices, and nothing asserts that touch controls are hidden on a fine-pointer desktop.
- R9: tests/rules.test.mjs accepts floors from 50 s to 150 s with 75% at or under 125 s, looser than 'one to two minutes'. The gate log shows floors up to 132 s.
- R11: gamepad input has no test. The touch attack, dodge and drink buttons are checked for position but never pressed. Q and a Space attack in player mode are not driven in the browser.
- Requirements with little or no direct assertion: slime splitting, a boss every third floor with its health bar, depth themes (R5, R6), most game-feel effects (R8), camera framing and wall cutting (R2).
- The test-writer output records no failing run before the implementation, and I did no mutation testing, so the ability of each assertion to fail is judged from the source only.
- Sound is not heard by any check and frame rate on a real graphics card is not measured (both declared in the work order).

## Architecture: pass

- Fit with decisions, no blocking defect. brain/decisions does not exist, so the decisions judged against are the four statements in brain/project.md and the selected approach in the filed craft plan (three.js with fixed-step rules apart from the view). From the source: src/sim.js imports no screen code; src/view.js and src/pilot.js read game state and write none of it; player and demo input pass through the same Game.step path; build.mjs produces public/index.html from src/, and the gate ran the freshness check with exit 0.
- Non-blocking, one source of truth (architecture-fundamentals): COMBO, WARDEN and SKELETON are shared with the view, but the roll length 0.36 and the flinch length 0.26 are literals in both src/sim.js (stepHero) and src/view.js (poseHero). Changing the rule would leave the animation out of step. Export them beside SKELETON.
- Non-blocking, one source of truth: src/camera.js says the view direction is shared by wall cutting, but View.cut in src/view.js hard-codes the 45 degree axis as 0.7071, and Level.low and the torch placement in src/level.js assume the same direction implicitly. Changing YAW would move the camera but not the wall cutting. Use YAW or toScreen in cut, and note the assumption in level.js.
- Non-blocking, dependency direction: src/sim.js imports and constructs the Pilot and calls its think, newLevel and goal. The demo player is an input producer that the rules core now depends on. It gets no special rule, so brain/project.md holds; injecting it through the Game options would keep the dependency pointing one way.
- Non-blocking, fail closed at the boundary (R13): window.__game.act in src/main.js does not validate arguments. act('depth') without a depth reaches Game.enter(undefined), which throws a TypeError from inside level generation after this.depth has already been overwritten with undefined (reproduced in node against src/sim.js). Reject a depth that is not a positive integer before calling enter.
- Limits of this review: source reading plus one node probe. No browser was run, and appearance, sound and real graphics-card frame rate were not judged.

## Design: changes requested

- Readability, 390x844, unattended play at DEPTH 2 (390x844-complete-pair.png, right frame): the hero cannot be picked out. What reads as the hero (a flame with a blade pointing right, near the centre) shows no red cloak, hood or body, and sits on a large flat near-black patch that looks like a hole in the floor (puddle or shadow; a still cannot tell which). This misses design/DESIGN.md 'always readable' and the red cloak as one of the few strong colours, and R3 'never illegible'. Expected: the hero's silhouette and red cloak stay distinct while attacking at phone size, for example by keeping the torch flame and sparks off the body, giving the hero a rim or fill light, and lifting the dark patch to the blue-grey floor shadow with some flagstone detail. Recapture this state at 390x844 and check several consecutive frames.
- Otherwise the anchor is met in the captured states: warm fire pools against blue-grey shadow, readable depth 1 rooms, cut-down near walls, a consistent low-resolution finish, no fog or bloom, and HUD items inside both viewports. Depth 2 changes theme clearly, and the hero's red cloak reads at 1280x720. Judged against the charter floor and the spec; there are no reference images.
- Colour and type match the tokens in src/page.html: background #05070c, text #f3e4c6, notice #ffd27a, danger hearts #cf3f35, cold P1 #8fd0ff, frame #6c5a45, Silkscreen with hard shadow, base size clamp(16px,2.5vh,26px).
- Layout follows DESIGN.md: health and potions left, loot, slain and depth right (second row at 390 px), invite low centre, and the death card names depth and kills. Touch pads measure at least 54 px at 390x844 and are gated in CSS on (pointer:coarse),(max-width:600px).
- Not covered by the captures: the 1280x720 frames show touch pads and TAP wording, so they appear to come from a coarse-pointer context. No frame shows the fine-pointer desktop layout (no pads, CLICK FOR SOUND). The code gates this correctly, so it is an evidence gap, not a defect. Motion timing (hit pause, title fade, cloak cloth, announced blows) cannot be judged from stills.

## Use: changes requested

- HUD collision after heart upgrades (visibility of system state; S7 'every HUD item fits'). Reproduced by me, outside the filed journey: public/index.html?seed=1 in Chromium, touch context, hearts bought through __game.act('gold') and act('buy',{kind:'heart'}). At 390x844 with 13 hearts #hearts spans x 21-387, y 16-76, and #right spans x 102-368, y 61-84. The gold icon and number are drawn over the third heart of the second row, and the potion count drops to a third line. The same happens at 320x640. At 8 hearts there is no collision. Cause: #left has max-width:94vw while #right is fixed one row down (src/page.html, max-width:600px block). Expected: health, potions, key and loot never overlap at any heart count, for example by stacking #right below the measured height of #left, or by shrinking or counting hearts past one row.
- Hero lost in a fight at phone size (390x844-complete.png and the right frame of the complete pair). No red cloak, hood or body can be made out, only a flame and blade on a large near-black patch. A player who taps to take over at this moment cannot tell where their character is or which way they face. Expected: the hero's silhouette stays distinct during attacks and over dark floor. Check several consecutive frames, since this is one still.
- The death card is not announced (accessibility: state changes). #card and #dead have no role or live region, whereas #line has role=status. A screen reader user hears nothing when the run ends. Expected: announce YOU DIED with depth and kills, for example with role=status or alert on a container that is present before its text changes.
- Judged by source, not seen: CARD.skip is 0.7 s, and any key, canvas click or pad press after it restarts the run (src/sim.js takeover). A player still hammering attack when they die can dismiss the card almost as soon as it appears and never read depth and kills. Expected (error prevention): a longer guard, or require a fresh press after a short pause in input.
- Readability falls short in the crowded 390x844 DEPTH 2 fight: the player character cannot be picked out among rats, flame and a dark patch (390x844-complete-pair.png, right).
- 'TAP TO PLAY' / 'PRESS ANY KEY TO PLAY' is the only cue that control can be taken, and it is the smallest, dimmest text on screen (0.75em, #b9ad98 over lit floor, no backing; see the complete pairs). A newcomer can easily miss it. Expected: slightly larger or brighter text, or a dark backing.
- No reference anchors; judged against the charter floor and the spec.
- The takeover loop reads well in the frames. The title leaves, P1 appears on input, the death card names depth, kills and the way to restart, a tap or click returns full hearts and zeroed counters with P1, and unattended play reaches DEPTH 2 and drops P1.
- Limits: every capture is from a touch context, including 1280x720, so the fine-pointer desktop layout and the six-second WASD/SPACE/SHIFT/Q hint were read in source only. Sound, gamepad, motion timing, boss announcements and real frame rate were not observed.
