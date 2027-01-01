# Builder report

Based on the prompt shared by https://x.com/loktar00. Prepared by the developer and delivered by tools/anvil_station.py.

- `src/level.js`: R5, S2. `src/sim.js`: R6 to R9, S3. `src/pilot.js`: R10, S1, S6.
- `src/view.js`, `src/art.js`: R2 to R4, S8. `src/main.js`, `src/page.html`: R11 to R13, S4, S5, S7. `src/sound.js`: R14.
- Verify: `npm ci && npm run check`. It compares the page with a fresh build, then runs the rules and the browser tests.

Open: nobody has listened to the sound in this environment. Frame rate was measured on a software renderer only, never on a real graphics card.

## Correction after the first review
- R10, S4: a held direction keeps control; the 4 s count starts on release (`src/sim.js`), with rules and browser checks.
- R7: rats and slimes give way to a near torch without a blow (`Game.shrink`), with a check.
- R2: exact isometric pitch. The view direction lives once, in `src/camera.js`. Pillars in front of the hero sink.
- Warden, skeleton and blade timings are shared, not copied. One `Game.release`.
- Design rules: notices low, boss bar at the bottom, 54 px sound button on touch, token colours, 16 px type, calmer debris, brighter hero rim, chests never face the camera flat.
- Use: keys named on takeover, locked door and shrine price notices, restart hint, mute, Space works on buttons, reduced motion.
- Security: content policy in the page, font licence inside the file, `?debug` removed.
- Tests: reachability with and without the key, real screen bounds, stillness by the hero's own progress, death card text and click, HUD fit at both sizes.
- Left open: playwright is not in package.json, because that file is outside the write set. README says it is needed.

## Correction after the second panel
- R9: one optional room on most floors, gentler monster health growth, a slightly faster hero and no late reinforcements. 16 seeds, 14 minutes each: nine floors in ten end within two minutes, the longest took 141 s (188 s before). Floor time is now checked, depths 1 to 6.
- S7: long notices wrap. The longest ones are measured at 390x844.
- Warden: one clock for the blow and for its drawing (`slamPose`), calm or enraged, with a check.
- Shrine: names the upgrade and its price, and takes gold only for a blow struck there. The demo player uses the same press.
- Invitation to play, key help in seconds and again after each takeover, notice when the demo returns, reasons for a refused potion, two safe seconds at the start of a run.
- Touch: a thumb can slide between arrows. Keyboard focus works on the pad. Counters have labels.
- One `src/math.js`, shared death card times, formatted source. Playwright is pinned in package.json by the owner side, outside the builder.
- Journey seed is now 30: 12 of 12 simulated journeys reach DEPTH 2, in 97 s at most.

## Correction after the third panel
- The page carries the full three.js MIT licence and version.
- Phone HUD: the second row starts below the hearts, however many there are.
- Hero: softer torch shadow on the floor, cooler rim so the cloak stays red, smaller pixel growth on slow machines.
- Death: announced to screen readers. A player still pressing attack does not skip the card; a click on it always does.
- Invitation to play is brighter, on a dark backing. Roll and flinch lengths are shared with the view. `act('depth')` rejects bad values.
