# Review panel, round 4

Six reviewers, each in a fresh session. Their findings, as written.

| Reviewer | Verdict |
| --- | --- |
| Spec | pass |
| Security | pass |
| Tests | pass |
| Architecture | pass |
| Design | pass |
| Use | pass |

## Spec: pass

- No blocking spec defect found in this re-review. The source has an implementation for R1-R16, and the controller's 'npm run check' exited 0 (fresh-build comparison, rules tests, browser test). S2 and S3 are covered by tests/rules.test.mjs; S1, S4, S5, S7 and S8 by tests/browser.test.cjs; S6 by the descents assertion in the rules tests and by the filed journey.
- Resolved, HUD collision after heart upgrades (R12, S7): reproduced with my own probe of public/index.html after 12 heart purchases (17 hearts). The second HUD row starts below the hearts at 390x844 (#left bottom 114, #right top 126) and at 320x640 (86 and 99); at 1280x720 the two groups are on opposite sides.
- Resolved, third-party licence: public/index.html now contains the three.js 0.188.0 name and version and the MIT permission and warranty text, embedded by build.mjs through %MIT%.
- Resolved in source: the death result is announced through #news (src/main.js), an attack, dodge, drink or movement press made while the player is still pressing no longer skips the death card (Game.hammering in src/sim.js), a click still does (S5), and the invitation to play is brighter on a dark backing (src/page.html).
- Not confirmed here, hero readability at 390x844 (R3 'never illegible'): the builder reports a softer torch shadow, a cooler rim and smaller pixel growth on slow machines. I judged no frames, so whether the hero is distinct in a crowded DEPTH 2 fight rests with the design and UX reviewers.
- Observation, not blocking (R9, 'a floor takes one to two minutes'): logged floor times run from 67 s to 132 s, so a few exceed two minutes. tests/rules.test.mjs accepts 50 to 150 s with at least 75% at or under 125 s. I read the spec figure as approximate.
- Observation, not blocking (R6, 'skeletons with ... a front shield'): in src/sim.js a skeleton spawns with block = 0 and raises the shield only by chance after a stagger or a recover, so a first encounter has no shield.
- Limits: source reading, the controller's logs and one HUD probe. Appearance (R2-R4) was not judged, sound (R14) has not been heard, and frame rate on a real graphics card (R15) is unmeasured; the last two are gaps the work order declares.

## Security: pass

- Resolved, previous security finding (third-party licence): public/index.html now carries the whole node_modules/three/LICENSE text with 'three.js 0.188.0, https://threejs.org', and the whole Silkscreen OFL. build.mjs embeds both, and 'node build.mjs --check' reports that the page matches src/.
- No blocking defect. The only input from the address bar is seed (coerced to an unsigned integer) and the presence of qa and low; none reaches a markup, script or path sink. The single innerHTML use (src/main.js, hearts) is built from game numbers only. A search of the built page found no eval, new Function, fetch, XMLHttpRequest, WebSocket, sendBeacon, localStorage or postMessage.
- The page's Content-Security-Policy is default-src 'none' with inline script and style and data: images and fonts only. The URLs found in the page are credit, licence and namespace strings.
- Supply chain: the four dev dependencies are pinned to exact versions, and the lockfile entries resolve to registry.npmjs.org with integrity hashes. The secret-pattern search of src, tests and build.mjs found nothing. The browser test server binds to 127.0.0.1 only.
- Note, not blocking: window.__game.act (required by R13) validates depth and the shop kind, but not frames, x, z or amount. Only script already running in the page can call it, so the effect is limited to that tab's own game.
- Limits: source reading, searches of the built page and the build freshness check. No browser was run in this review and no dependency vulnerability audit was done.

## Tests: pass

- Every spec scenario S1 to S8 has executed evidence: S1, S4, S5, S7 and S8 in tests/browser.test.cjs (S4 also in tests/rules.test.mjs), S2 and S3 in tests/rules.test.mjs, and S6 in the filed journey (DEPTH 2 at 390x844 and 1280x720) and the descents assertion of the rules tests.
- The tests exercise the real artifacts: the browser test serves public/index.html, build.mjs --check confirms it matches src/, and the rules tests drive the real Game and Level classes with fixed seeds.
- My own 'npm ci --silent && npm run check' exited 0, and six further standalone browser runs passed. The S4 failure seen once in the previous attempt did not recur.
- Mutation check on a copy of src: letting the first key also strike, and stretching the 4 s return to 40 s, each made tests/rules.test.mjs fail. Both S4 rules are guarded.
- Loopback items probed here and resolved: at 390x844 and 320x640 with 8 and 13 hearts the second HUD row starts below the hearts with no overlap; attack pressed every 0.2 s for 3 s after death kept the card, and a press after a pause started a new run; public/index.html now contains the MIT permission and warranty text; the death announcement element (#news, role=alert) exists before its text changes.
- The interaction frames show no blocking discontinuity: entry, takeover, death, restart and DEPTH 2 follow one another at both viewports, and the demo plays on after input stops. Visual quality is left to the design and UX reviewers.
- The death-card guard added for the last review has no test: removing both 'if (this.hammering()) return;' lines in src/sim.js leaves tests/rules.test.mjs passing.
- No test buys hearts and checks the phone HUD for overlap, so the fixed collision can come back unseen; S7 fit checks run with 5 hearts and test window bounds only, not overlap.
- No test asserts the death announcement in #news, the rejection of a bad depth by act('depth'), or the licence text in the built page.
- The previous S4 flake in tests/browser.test.cjs ('the first key causes no blow') is unchanged in form: the state is read after act('seed') and a separate key press, so a demo swing in between can fail it at random. It passed 7 of 7 runs here.
- S1 accepts 'moved OR slain increased', so the browser test alone does not require both moving and fighting.
- R9: the rules test accepts floors from 50 s to 150 s with 75% at or under 125 s, looser than 'one to two minutes'; this run logged a floor of 132 s.
- R11: gamepad has no test, and the touch attack, dodge and drink buttons are checked for position but never pressed.
- No filed frame shows a fine-pointer desktop (no touch pads, CLICK FOR SOUND), and no test asserts the pads are hidden there.
- Sound is not heard by any check and frame rate on a real graphics card is not measured (both declared in the work order).

## Architecture: pass

- Fit with decisions, no blocking defect. brain/decisions does not exist, so the decisions judged against are the four statements in brain/project.md and the selected approach in the filed craft plan (three.js with fixed-step rules apart from the view). The changes since the last review keep them: the new death-card guard lives in the rules (Game.hammering in src/sim.js), the view only imports the new HERO timings, the HUD and announcement changes stay in src/main.js and src/page.html, and build.mjs still generates public/index.html from src/ (node build.mjs --check: matches).
- Resolved, one source of truth: roll and flinch lengths are now HERO in src/sim.js and imported by src/view.js, and View.cut takes its axis from YAW in place of the 0.7071 literals.
- Resolved, fail closed (R13): window.__game.act('depth') in src/main.js now rejects anything but a whole number from 1 before Game.enter is called.
- Resolved from the security review (vendored licence): build.mjs reads the three.js LICENSE and version from node_modules and src/page.html embeds them through %MIT%, the same way as the font licence.
- Non-blocking, still open from the last review: src/sim.js still imports and constructs the Pilot, so the rules core depends on the demo input producer. The pilot gets no special rule, so brain/project.md holds; injecting it through the Game options would keep the dependency pointing one way.
- Non-blocking, still open in part: Level.low and the torch placement in src/level.js assume the camera direction of src/camera.js without saying so. A one-line note there would keep a change of YAW from being missed.
- Non-blocking, readability: in src/sim.js the new HERO export was placed between the 'death card' comment and CARD, so the comment now describes the wrong constant. Move HERO above the comment.
- Limits of this review: source reading, a diff against commit 362824e and the build freshness check. The controller's gate output stands for the tests; no browser was run, and appearance, sound and real graphics-card frame rate were not judged.

## Design: pass

- No reference anchors: judged against the charter floor, design/DESIGN.md and the spec. Warm fire pools, blue-grey shadow, cut-down near walls and a consistent low-resolution finish hold in every captured state. I saw no fog or smearing bloom.
- Earlier finding, hero lost at 390x844 in the DEPTH 2 fight, is resolved in the filed complete frame: red hood, torch, blade and legs stand clear of the floor. In eight further frames of mine at 390x844 and eight at 1280x720 (seed 1, depth 2, about 1.7 s apart) the red cloak or torch locates the hero in most.
- Earlier finding on the take-over cue is resolved: TAP TO PLAY and PRESS ANY KEY TO PLAY are now cream on a dark backing and read clearly over the floor.
- Non-blocking: at crowded moments the hero is briefly hard to read. In the filed 1280x720 complete frame a white-flashing skeleton and a pedestal cover most of the body, leaving mainly the orange hood. The flash is short and required by R8, so I do not treat it as a failure of 'always readable'.
- Non-blocking (R2): door frame posts and door leaves never sink; only wall cells and the sink list do (src/view.js stepWalls). In one of my 390x844 depth 2 frames a tall dark door element covered much of the hero in a doorway. Expected: lower or fade it while it stands between camera and hero.
- Limits: motion timing, sound and real graphics-card frame rate were not judged. I ran node build.mjs --check (page matches src/) but not npm run check. Earlier non-design observations were not re-reviewed as design criteria; in passing, the skeleton still spawns with block = 0.
- Colour and type in src/page.html follow the project tokens: background #05070c, text #f3e4c6, secondary #b9ad98, notice #ffd27a, danger #cf3f35, cold P1 #8fd0ff, frame #6c5a45, accent #ffc069, Silkscreen with a hard shadow, base size clamp(16px,2.5vh,26px).
- Layout follows design/DESIGN.md: health and potions left, loot and depth right, notices low centre, death card with depth and kills. Touch pads are 54 px or more. A fine-pointer 1280x720 run of mine, which the filed captures lack, shows no pads, CLICK FOR SOUND and PRESS ANY KEY TO PLAY.
- Earlier HUD collision after heart upgrades is resolved. With hearts bought up through __game.act, the right-hand row starts below the left block at 390x844 (left ends y=146, right starts y=159) and at 320x640 (111 and 123). At 1280x720 the two blocks do not overlap.
- Earlier death-card findings are resolved by source: #news has role=alert and is in the DOM before its text changes, and key and pad presses must follow a 0.6 s rest before they can skip the card (src/sim.js hammering). The announcement was not heard with a screen reader.

## Use: pass

- Earlier finding resolved, HUD collision after heart upgrades: with 13 hearts at 390x844 and 320x568 the health, potion and loot rows no longer overlap each other.
- Earlier finding resolved, hero lost at phone size: the red hood and cloak can be picked out in the 390x844 DEPTH 2 frame. Stills only; consecutive frames were not checked.
- Earlier finding resolved, death card announcement: #news (role=alert) held 'You died. Depth reached 1. Monsters slain 9.' in my desktop browser run. No screen reader was used.
- Earlier finding resolved, card skipped by accident: src/sim.js hammering() ignores presses until input has rested 0.6 s, while a click on the card still skips after 0.7 s. In my run a Space press about 1.2 s after death restarted the run. Rapid hammering was judged from source.
- Earlier finding resolved, weak invitation to play: TAP TO PLAY / PRESS ANY KEY TO PLAY is now light text on a dark backing and reads at both viewports.
- Desktop fine-pointer journey, which the filed captures do not cover, run by me in Chromium at 1280x720: the invitation shows, the first key gives P1 and the WASD/SPACE/SHIFT/Q hint, the demo and invitation return after idling, and death and restart work by keyboard. No console errors.
- Minor, not blocking (error prevention, consistency): on narrow touch screens #sound moves down with the second HUD row (src/main.js hud) and is drawn over the death card. With 13 hearts it overlaps the card's top corner at 390x844 and covers part of YOU DIED at 320x568; a tap there toggles sound instead of restarting. At 320x568 with 5 hearts it already overlaps the card's top edge, by position. Expected: hide or move the sound button while the card is up.
- Minor, not blocking (visibility of system state): on a landscape phone (844x390 touch) a notice (#line) is drawn through TAP TO PLAY, so both are hard to read while the notice lasts. Expected: lift #line above #invite on short screens.
- Limits: sound, gamepad, motion timing, boss announcements and frame rate on a real graphics card were not judged. The failure step uses the ?qa K key, so that death is a forced check and not observed play.
- The loop reads coherently in the frames: title leaves, P1 appears on takeover, the death card gives depth, kills and how to go again, restart returns full hearts and zeroed counters, and unattended play reaches DEPTH 2 with the invitation back.
- Controls, HUD placement and rendering style carry over between adjacent states at both viewports.
- Minor: in the 1280x720 DEPTH 2 frame a brightly lit block and a white flash partly cover the hero; the orange hood and torch still locate them.
- No reference anchors; judged against the charter floor and the spec.
