# Review panel, round 2

Six reviewers, each in a fresh session. Their findings, as written.

| Reviewer | Verdict |
| --- | --- |
| Spec | changes requested |
| Security | pass |
| Tests | pass |
| Architecture | changes requested |
| Design | pass |
| Use | changes requested |

## Spec: changes requested

- S7 and R12 (every HUD item fits at 390x844): short notices run off the screen. They cannot wrap (`#line`, `#arrive` use white-space:nowrap in src/page.html). Measured on the delivered public/index.html in headless Chromium at 390x844: 'SHARPER SWORD FOR 20 GOLD' and 'BRIGHTER TORCH FOR 30 GOLD' span x=-45 to 435, and 'DEPTH 2: FLOODED CELLS' spans x=-2 to 392 (a screenshot shows its ends cut at both edges). tests/browser.test.cjs passes because it never measures #line or #arrive, and its 390x844 HUD list also omits #depth. Keep these notices inside the viewport (wrap or smaller type on narrow screens) and add them to the S7 check.
- R9 (a floor takes one to two minutes): from depth 3 on, most floors take longer under unattended play. Running src/sim.js for 14 game minutes on seeds 1-16, 47 of 59 completed floors at depths 3-6 took more than 120 s, up to 188 s; on the depth 3 boss floor it was 13 of 16. The project check (4 game minutes) prints floor times only for depths 1-2 and asserts nothing about them. Bring deeper floors within the range (for example fewer rooms, shorter routes or less monster health scaling) and assert floor duration in tests/rules.test.mjs.

## Security: pass

- No blocking security defect. Address input: ?seed is coerced to an unsigned 32-bit number and ?qa and ?low are only tested for presence (src/main.js); none reaches markup, code or a path. The one innerHTML sink (hearts, src/main.js hud()) is built from numeric game state only; the other HUD text uses textContent.
- No outbound surface seen: a source search found no fetch, XHR, WebSocket, beacon, storage, cookie or postMessage use. src/page.html sets a CSP with default-src 'none' (inline script and style, data: images and fonts only), and the browser test asserts no outside requests and no console errors.
- Secrets and dependencies: a pattern search of src, tests, build.mjs, package.json and work_orders found no secret. package.json pins its three dev dependencies to exact versions, and package-lock.json resolves from registry.npmjs.org. The delivered page carries the Silkscreen OFL text and the three.js MIT notice.
- Non-blocking: window.__game.act (src/main.js) lets any same-page script change game state without the ?qa gate. R13 requires it, and with no storage, accounts or network the effect stays in the local session.
- Non-blocking hardening: the test server in tests/browser.test.cjs calls listen(0) with no host, so it listens on all interfaces while the test runs. It serves only the built page and reads no request path; binding to 127.0.0.1 would narrow it.
- Non-blocking supply chain gap: tests/browser.test.cjs requires playwright, which package.json does not declare or pin (the builder reports package.json is outside the write set). The browser check therefore depends on whatever version the environment provides. This does not affect the delivered page.
- Limit of this review: I ran no build, test or browser. Behaviour rests on the controller's checks gate (exit code 0) and on reading the source; three.js inside the bundle was not audited.

## Tests: pass

- Ran npm run check on the tree under review: the build matches src/, both rules runs (seeds 1-4, 4 minutes each) print 'rules pass' and the browser test prints 'browser pass', which agrees with the controller's gate output.
- All scenarios S1-S8 have executed evidence. S1, S4, S5, S7 and S8 are in tests/browser.test.cjs; S2 and S3 in tests/rules.test.mjs; S6 in the rules run (2 descents per seed) and in the filed journey reaching DEPTH 2.
- The tests exercise the delivered artifacts: the browser test serves public/index.html, the rules test imports src/, and build --check ties the two together.
- The journey replay shows takeover, death, restart and floor completion at 390x844 and 1280x720 with no break in the HUD or controls. The death is forced with the ?qa K key, and the floor is completed by the pilot, not by player input.
- No requirement failure and no scenario without evidence was found; the weaknesses of the test files are listed in test_gaps.
- Scenario ids are not used in test names; only one comment names S2, so the mapping from scenario to test has to be worked out by reading.
- The tests were first run with no product in the tree, so their initial failure was a missing-file or import failure, not a behaviour failure.
- S5: tests/browser.test.cjs asserts the new run within 4 s of the click, but the card restarts by itself when game.card passes 5.5 s (src/sim.js:74). If the click did nothing, the test could still pass when enough of that wait had already elapsed. The journey recovery step has no time bound either. Assert on a tighter limit or on game.card at the moment of the restart.
- S5: the death card's kill count (#cardslain) is not asserted.
- S3/R10: the stillness counter in tests/rules.test.mjs resets whenever the attack or drink state toggles, so a hero swinging in place would not count as still. R10's 6 s limit is tested only as 9 s, the S3 figure.
- S4: 'that key causes no blow' is asserted on Game.press in the rules test, not through the keyboard in the browser.
- S7: the 390x844 fits() list omits #depth. The filed frames show it inside the window.
- R11: no executed input for WASD, Shift, Q or gamepad.
- R14: only the button label is checked; that no audio context exists before the click is not asserted, and no check hears the sound (declared gap).
- R6, R7, R9: boss attacks, three-blow combo, dodge i-frames and shrine purchases have no direct assertions; the run logs only show that events such as roar, slam and upgrade occur.
- R15: the switch to larger pixels on a slow machine is untested. R16: the README credit is present (README.md:5) but no check asserts it.

## Architecture: changes requested

- Blocking, one source of truth (architecture-fundamentals; src/sim.js says timings are shared so a warning never lasts longer than its blow): the Warden slam is timed twice and the copies disagree. src/sim.js warden() lands the blow at t > 1.0*WARDEN.rage(f), which is 0.8 s below half health. src/view.js poseFoe() raises the hammer over t/.6 and swings it down at (t-.78)/.2 with no rage scaling. When enraged, damage and the 'slam' event fire while the arm is still almost fully raised (about 3% into the downswing), then the state becomes 'recover' and the downswing is never drawn. The ring in stepActors() is already scaled by rage. Put the slam duration and strike point in WARDEN, derive the pose from them with the same rage factor, and add a rules check for the shared value.
- One source of truth: SKELETON.recover = .7 is exported from src/sim.js but never read; skeleton() hard-codes f.t > .7. Changing the constant would do nothing, and the builder report states these timings are shared. Use the constant or remove it. The death-card skip threshold .7 is likewise copied between src/sim.js takeover() and src/main.js hud().
- Duplicate logic: turn() is written twice, in src/sim.js (exported, TAU) and src/pilot.js (literal 6.283185), and clamp in src/sim.js and src/view.js. sim.js imports pilot.js, so move these into a small math module that both import, not an import of sim.js from the pilot.
- Non-blocking maintainability: src/view.js, src/sim.js and src/main.js pack many statements into single lines, some of them hundreds or thousands of characters long (for example view.js stepFire, stepActors, frame and the water material; main.js window.__game and hud). The next change is hard to read and review. build.mjs already minifies the output, so the source does not need to be compressed.
- Fit with the recorded decisions in brain/project.md holds on reading the source: src/sim.js and src/level.js have no screen access, src/view.js only reads game state and events, the pilot returns a direction and three buttons and writes no game state, and build.mjs bundles one page whose match with src/ the checks gate confirmed. This matches the selected approach (three.js, fixed-step rules apart from the view).
- Outside the builder's write set: tests/browser.test.cjs requires playwright, which package.json and package-lock.json do not declare, although `npm test` runs it. The checks gate passed because the environment provides it; `npm ci && npm run check` on a clean machine is expected to fail. See owner_ruling.
- Limits of this review: brain/decisions does not exist, so only brain/project.md served as the decision record. I ran no build, test or browser; runtime behaviour rests on the controller's checks gate (exit 0) and on reading the source. The slam timing finding is derived from the source, not observed in a frame.

## Design: pass

- Compliance and quality both pass: the captures follow design/DESIGN.md and stay readable through takeover, death, restart and floor completion at 390x844 and 1280x720. Remaining notes are non-blocking and listed in the two sections.
- Charter floor only (no reference images; the spec is the anchor). Warm pools against blue-grey shadow, block walls, flagstones and props read clearly at both sizes, and the red cloak and torch pick out the hero. No fog, smearing bloom or blur over the fight was seen.
- Non-blocking: in the depth 2 complete frames the floor is busier and dimmer (stains, sparks, remains and a large dark cast shadow below the hero), so the hero is less prominent than at depth 1, though still findable by cloak and torch.
- Non-blocking: during the death card the depth and P1 items leave the right HUD; the card states the depth reached, so nothing is lost to the player.
- Not verified from stills: motion (announced blows, cloth cloak, hit pause, shake) and sound. Blue runes and moonlight do not appear in the captured rooms.
- Tokens: the CSS in src/page.html uses the token values for background, surface, text, text-secondary, accent, notice, danger, cold (P1) and frame, Silkscreen at clamp(16px,2.5vh,26px), and the 600px breakpoint. The title is removed at 2.2 s in src/main.js, matching the motion token.
- Layout and touch rules hold in the frames: health and potions left, gold, slain and depth right, HUD and controls at the edges, touch buttons 54 px or larger (attack 72 px). The 1280x720 journey frames show the touch pad because the capture context matches the touch media query. My own extra 1280x720 fine-pointer capture (not a filed artifact) hid the pad and showed the key hint low centre and CLICK FOR SOUND bottom right.
- Non-blocking: a few supporting shades are hard-coded and have no token (#0a0708 text shadow, #1d1214 boss-bar track, #38282b lost heart, #f5a08c heart shine, #6c4a2ab0 pressed button). They agree with the dark, fire-lit look; adding them to design/tokens.json would keep the token list complete.

## Use: changes requested

- The core journey works at both sizes, but four issues should be fixed: the shrine spends a player's gold automatically on a random upgrade; the key help is frame-timed and never returns; desktop self-play never says how to take control or that it has resumed; and a refused potion gives no feedback.
- Charter floor only (no reference anchors). Takeover, death, restart and floor change are continuous in the frames, with readable HUD and feedback at both sizes.
- The experience falls short for a newcomer after the start: desktop self-play gives no invitation to play, the key help fades for the rest of the page session, and shrine spending happens without the player choosing it (details and expected behaviour in compliance).
- Non-blocking: the recovery frame at 1280x720 already shows one heart lost in the new run, so enemies can strike almost at once after a restart. A short grace period would give the player time to orient.
- Evidence limits: I judged from source and the filed frames and did not run the game. Both journey viewports show the touch layout, so the fine-pointer desktop wording and key help are not visible in them (the executed browser test asserts the help appears on takeover). DEPTH 2 was reached by self-play after 300 ms of input, so a floor completed by a person is untested. Motion, sound and gamepad were not observed.
- User control (src/sim.js stepPlaces): standing within 1.5 tiles of the shrine for 0.7 s with enough gold spends it on a randomly picked upgrade, also while a person plays. There is no choice, confirmation or undo, and 'SHRINE: N GOLD' appears only when the player cannot afford it. Expected under player control: show the price, say how to buy, and spend only on a deliberate press. The demo player can buy through the same press.
- Recognition over recall (src/main.js hud): the only key help, #keys, is limited by `taught`, which counts drawn frames while a person is in control and is never reset. It lasts about 6 s at 60 Hz and under 3 s at 144 Hz, keeps counting while a notice or depth banner hides it, and does not return after a death, a new run or a later takeover. Expected: time it in seconds, count only while it is visible, and show it again on a later takeover or new run.
- Discoverability (src/page.html, src/main.js): on a fine-pointer desktop, nothing during self-play says that a key or click takes control; the key help appears only after the player has already done so. When 4 s without input hands control back, the only sign is that the small P1 disappears. Expected: a short prompt such as 'PRESS ANY KEY TO PLAY' during self-play, and a brief notice when self-play resumes.
- Visibility of system state (src/sim.js stepHero): Q or the drink button does nothing and says nothing when health is full or no potions remain. Expected: a short notice such as 'HEALTH FULL' or 'NO POTIONS'.
- Non-blocking, accessibility: the #pad buttons can be reached with Tab but act only on pointerdown, and the keydown handler returns early for Space and Enter on a button, so a focused control does nothing. Handle click or key activation as well.
- Non-blocking, touch controls: each arrow captures its pointer, so sliding a thumb from one arrow to another keeps the first direction, and a diagonal needs two fingers on the arrows. Expected: direction follows the thumb across the pad.
- Non-blocking, accessibility: the gold and slain numbers have no text label (only icons, with none on the key icon either), and the aria-label on the plain potion span may not be announced. Hearts are labelled correctly.
- What works: the title leaves, P1 marks takeover, the death card states depth and kills in plain words with touch or desktop wording, a tap or click restarts, CLICK/TAP FOR SOUND reads as the control's state, shake respects reduced motion, and the HUD and 54 px or larger touch buttons fit at 390x844 and 1280x720.
