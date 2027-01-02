# Spec: Torchlight Depths

- Work order: torchlight-depths
- Status: proposed (approval belongs to another station)
- Product: one file, `public/index.html`

## Purpose

A self-running isometric dungeon game to watch: a lone adventurer with a torch and a sword fights down through a stone dungeon by firelight, and a viewer can take the controls at any moment. Light is the star, a fight is on screen most of the time, and the demo must look like a skilled player. There are no reference images and the design system is still a template, so this spec carries the quality bar.

**Where the numbers come from.** Values marked † are the spec writer's measurable reading of the order's words, not owner statements. Unmarked values come from the order. The builder may not loosen a † value; if one proves wrong, report the measurement and ask for a spec change.

**This revision.** A first build is committed and is the baseline: everything it already does under this spec stays. This revision adds R53 and S59–S61 and sharpens R7, R18, R40, S8, S10, S20 and S55, because the committed build showed gaps the earlier text did not catch:

| finding on the committed build | clause |
|---|---|
| Open door leaves stand uncut in front of the hero and of the skeleton he fights (seed 1: depth 2 and depth 3, 20 s into each depth). `heroOccluded` leaves open doors out, so S8 could not see it. | R7, R53, S8, S59 |
| With no engaged monster near, the demo hero turns up to 1.5 times within 2 s on one spot (seeds 1 and 9 exceed one turn in 10 min; seeds 2–8 and 10 do not). | R40, S60 |
| The demo hero swings up to 4 times in a row at nothing (seeds 5 and 7 in 10 min; the other eight of seeds 1–10 stay at 3 or fewer). | R40, S61 |

## Decisions where the order leaves a choice or pulls two ways

- D1. Hand-back: the general text says about 15 s, the game-specific text says a few seconds. The game-specific text wins: **5 s**†. The death card likewise restarts after 4 s†, not 15.
- D2. Controls are only move, attack and dodge. Everything else happens the same way in both modes, by walking up to it: chests open, unlocked doors open, the key and coins are collected, the locked door unlocks if the hero has the key, a shrine pedestal sells its upgrade, stairs descend. A potion is drunk automatically when health is at or below 40 %† of maximum and a potion is carried.
- D3. The torch swing is the second stroke of the combo, since no separate control exists.
- D4. The shrine stands in the stairs room, behind the locked door, so spending happens between one depth and the next.
- D5. "Every core mechanic within about 60 seconds" is met by a compact depth 1 (S38). The boss (depth 3) and death cannot honestly occur in that window for a skilled hero that never cheats; they are proved over longer runs (S39, S40).
- D6. "Darker each depth" stops at the visibility floor of R8. Themes run one per depth in the order given, then repeat from depth 5. The forge has ember-coloured fire, but its ambient is still darker and colder than the crypt's.
- D7. A click on the sound hint only enables sound; it does not take over the hero.
- D8. Every monster that dies during a run counts as slain, whether the hero or a trap killed it.
- D9. The order allows no text over the scene beyond R48, so nothing on screen says that the player can take over. The controls are described in the README only.
- D10. R6 makes a room at least 60 % of the screen height, and the order wants the whole room sharp. The sharp band therefore widens with the room (R15).

Theme direction† (fire stays warm, red above blue, in all four):

| theme | stone | leading props | firelight |
|---|---|---|---|
| halls | grey-brown worn blocks | banners, barrels, crates, wooden doors | amber |
| flooded | green-grey, damp, mossy | iron-barred cells, large puddles, moss | dim yellow-amber |
| crypt | pale bone-grey, cracked | bones, cobwebs, pillars | pale gold |
| forge | charcoal, soot-stained | braziers, rubble, crates | deep ember orange |

Scale and layers† (sizes as in the committed build, kept so the picture stays coherent; the hero is 1.8 m):

| layer | form | size | edge and telling detail |
|---|---|---|---|
| subject | hero, monsters in the fight | 8–12 % of the height (R6) | sharp, in firelight, rim or torch edge |
| midground, repeated | rear room walls 3.1 m, rear corridor walls 2.1 m, camera-side walls cut to 0.5 m, pillars 2.9 m, door leaves 2.25 m | 0.3 to 1.7 heroes | uneven single blocks, chipped tops, capital and foot on each pillar, iron bands on each leaf |
| depth cue | neighbouring rooms and corridors beyond the current walls | same scale | own fire pools, softer toward the top and bottom edges, unlit rock between rooms |

Negative space: dark rock outside the walls may fill the left, right, top or bottom third, never the centre third.

## Terms and units

1 world unit = 1 m. `x`,`z` are the floor plane, `y` is up. The hero is 1.8 m tall. *Game time* is simulated time. *Luma* = 0.2126R + 0.7152G + 0.0722B on 0–255 screenshot values, with overlay elements masked. *Desktop* = 1280×720, *phone* = 390×844, both at device pixel ratio 1. *Engaged* = a living monster that has noticed the hero is inside the viewport.

## Test contract

Element ids: canvas `#game`, `#hud`, `#event-line`, `#title`, `#sound-hint`, `#death-card`. Inside `#hud`: `#hud-hearts`, `#hud-gold`, `#hud-depth`, `#hud-slain`. `#hud-hearts` draws hearts and carries an `aria-label` whose only numbers are health, then maximum health (for example `3.5 of 5 hearts`). `#boss-bar` is a text-free overlay, visible only while a living boss has noticed the hero, with `role="progressbar"`, `aria-valuemin="0"`, `aria-valuemax` = the boss's `maxHealth` and `aria-valuenow` = its `health`. It counts as an overlay element when masking.

`window.__game.state()` returns a plain JSON-serialisable snapshot:

```
{ seed, time,                     // time = game seconds since this run began
  mode: "attract" | "player",
  phase: "play" | "descending" | "dead",
  hero: { x, y, z, facing, health, maxHealth, potions, hasKey,
          action: "idle"|"walk"|"attack"|"dodge"|"flinch"|"dead",
          comboStep,              // 0 when not attacking, else 1..3
          swordLevel, torchLevel, torchRadius, radius },
  depth, theme: "halls"|"flooded"|"crypt"|"forge", gold, slain, roomId,
  ai: { goal: { kind, targetId, x, z }, lastProgressAt, watchdogCount },
  monsters: [ { id, kind: "skeleton"|"rat"|"slime"|"boss", size, x, z, facing, radius,
                health, maxHealth, noticed, blocking, recoiling, onScreen, occluded,
                action: "idle"|"move"|"windup"|"strike"|"block"|"recoil"|"flinch" } ],
  view: { heroBox, roomBox,       // {left,top,width,height} in CSS px, unclipped
          heroOccluded, elevationDeg, yawDeg, fovDeg,   // fovDeg 0 = orthographic
          sceneWidth, sceneHeight, shadowLights, drawCalls, triangles },
  audio: { enabled, contextState, played: { <sound name>: count } } }
```

Conventions:

- Hero health is in hearts: 1 = one heart, halves allowed. The hearts upgrade adds 1 to `maxHealth`.
- `facing` is in radians: 0 looks along +z, and it grows toward +x.
- `input` `x` is screen right and `z` is screen down, each -1 to 1.
- `roomBox` bounds the floor of the room the hero is in, or was last in when in a corridor.
- `heroOccluded` is true when more than 25 %† of the hero's silhouette is covered by uncut, unfaded geometry. Door leaves count, open or closed, at the place where they are drawn.
- A monster's `occluded` follows the same rule for its own silhouette.
- `onScreen` is true when the monster's centre projects inside the viewport.
- The page picks a new seed at each load. `restart` sets it.

`window.__game.act(name, args)` drives the real game. Setup helpers (marked S) exist for tests only; game and AI code never call them.

| name | args | effect and return |
|---|---|---|
| `pause` | `{on}` | stops or resumes the wall-clock loop; `step` still works while paused |
| `step` | `{seconds}` | runs the normal fixed 1/60 s updates synchronously (up to 600 s per call), renders once, returns `state()` |
| `input` | `{x, z, attack, dodge}` | sets player input through the same path as the keyboard until the next `input`; counts as input for the mode rules even when all values are zero or false |
| `map` | – | returns `{ rooms:[{id,role,x,z,w,d}], corridors:[{id,x,z,w,d}], solids:[{id,kind,shape:"box"\|"circle",x,z,w,d,r,solid}], flames:[{id,x,y,z,roomId,lit}], accents:[{id,kind:"rune"\|"moonlight",x,z,roomId}], props:[{kind,x,z,roomId}], traps:[{id,kind:"spikes"\|"blade",x,z,r,active}], doors:[{id,x,z,locked,open}], chests:[{id,x,z,open}], key, shrine:[{upgrade:"hearts"\|"sword"\|"torch",x,z,price}], stairs:{x,z}, ambient:{r,g,b} }`; `key` is `{x,z}`, or `null` while no key lies on the floor; `role` is `start`, `normal` or `stairs`; `x,z` are centres |
| `project` | `{x, y, z}` | returns `{x, y}` in CSS px |
| `events` | `{since}` | returns the log entries `{t, type, ...}` with `t >= since` of this run and the previous one |
| `inputs` | – | returns the hero input `{x, z, attack, dodge}` used at each step of this run, in order |
| `replay` (S) | `{seed, inputs}` | fresh run in player mode, steps through `inputs` on the player path without the R44 first-input rule, returns `state()` |
| `restart` (S) | `{seed, depth, empty}` | fresh run; `depth` defaults to 1; `empty: true` leaves monsters and traps out, and on a boss depth puts the key on the floor where the boss would stand, so the depth can still be finished |
| `place` (S) | `{x, z, facing}` | puts the hero on free floor |
| `spawn` (S) | `{kind, size, x, z, facing}` | adds a monster, returns its id |
| `set` (S) | `{health, gold, potions, hasKey}` | sets the given hero values; `health` is capped at `maxHealth` |
| `setGoal` (S) | `{kind, x, z}` | replaces the AI goal |

An unknown name, or a position inside a solid, throws an `Error` naming the problem.

Event types: `swing`, `hit`, `blocked`, `kill`, `hero_hurt`, `dodge`, `torch_recoil`, `split`, `trap_hit`, `chest_open`, `coin`, `potion_found`, `potion_drunk`, `key_found`, `door_unlocked`, `upgrade`, `descend`, `room_enter`, `boss_attack`, `death`, `run_start`, `mode`, `watchdog`. Hit-type events carry `sourceId` and `targetId` (`"hero"` for the hero); `swing` carries `comboStep`; `boss_attack` carries `attack`, `windup`.

## Requirements

### Delivery
- **R1** The product is one HTML file that makes no network request besides its own load. Three.js, fonts, shaders and data are inside it, and it works from `file://`.
- **R2** The game starts by itself on load in attract mode, without waiting for input or sound, with zero console errors and zero uncaught exceptions.
- **R3** The canvas fills the window, and after a resize it fills the new window undistorted with no page scrollbar.
- **R4** The game is built to run at 60 fps at 1920×1080 on a computer with an integrated graphics chip. Game time follows real time when rendering is slower, for frames up to 250 ms†; a longer gap is dropped, not simulated.

### Camera and picture
- **R5** The camera is isometric style: orthographic, or perspective with a vertical field of view of at most 25°†; elevation 30–45°†; yaw 45° ± 5°† to the room walls. It follows the hero smoothly.
- **R6** Framing is close: the hero stands 8–12 %† of viewport height on desktop (7–12 %† on phone), and the current room's floor spans at least 60 %† of both width and height on desktop.
- **R7** The hero is never hidden: every wall, door leaf (open or closed) or tall prop between camera and hero cuts down or fades.
- **R53** A monster in the fight is never hidden: while a monster within 3 m† of the hero winds up or strikes, or has been hit in the last second†, whatever wall, door leaf or tall prop stands between it and the camera cuts down or fades.
- **R8** The picture is dark but readable. What fire reaches is warm and clear; unlit areas are deep blue-grey with wall and floor shapes still visible; no flat wash lies over the frame.
- **R9** The hero's torch is a flickering warm point light that casts real moving shadows of pillars, crates, bars and monsters on floor and walls.
- **R10** Every room has 2–4 lit wall torches or braziers, each with a visible animated flame and its own warm pool on nearby wall and floor.
- **R11** Every depth has at least two† cold accents, including at least one blue rune and one moonlit grate.
- **R12** Embers rise from every flame, and dust motes show only inside firelight.
- **R13** The scene renders at half the CSS resolution on each axis (rounded up) and is enlarged with nearest filtering. The HUD is drawn at full resolution.
- **R14** One full-screen pass applies an ordered Bayer dither of at least 24† tonal levels per channel that keeps colour and shows only as fine texture in gradients, a soft vignette (corners 15–35 %† darker) and light film grain (at most ±4/255†).
- **R15** The same pass applies a depth-aware tilt-shift: no blur in a horizontal band that covers at least the central 60 %† of the height and widens to include the whole floor of the hero's room, up to the central 80 %†; blur grows only from that band toward the top and bottom edges. Sharp foreground does not bleed into blurred background.
- **R16** There is no full-screen fog, haze, glow wash or wall-smearing bloom, and no heavy screen-door dither, bright saturated palette, glossy plastic material, clean modern look or stained-glass look.

### Dungeon
- **R17** Each depth is generated in code from the seed: 4–6† rooms joined by corridors at most 8 m† long, all reachable, with a start room, a key, a locked door and a stairs room.
- **R18** The dungeon is built from modelled detail: rough stone-block walls with cut-away fronts; flagstones with cracks, moss and fire-reflecting puddles; wooden doors, iron-barred cells, pillars, stairs down, rubble, barrels, crates, bones, cobwebs, chests and banners, at the sizes and in the layers of the scale table.
- **R19** Each depth has 2–5† traps, spike plates and swinging blades, that hurt monsters as well as the hero and can be seen before they strike.
- **R20** Each new depth is darker, colder and more crowded, and changes stone, props and light colour by theme (D6).
- **R21** Nothing passes through what it should not: hero and monsters never overlap walls, pillars, closed doors, bars, solid props or each other.

### Hero and fighting
- **R22** The hero is a small, clearly built adventurer: hooded cloak, armour, torch held high in one hand, sword in the other; with a walk cycle whose feet match ground speed and a torch that sways with each step.
- **R23** Attacking chains into a three-hit combo with a visible arc per stroke. Dodge is a roll of 0.3–0.5 s† during which the hero takes no damage. Being hit plays a flinch.
- **R24** The second stroke sweeps the torch: rats and slimes within 2 m† in front recoil away.
- **R25** Every landed hit gives a hit-pause of 40–100 ms†, a screen shake of at most 300 ms† and 1 %† of viewport height, a white flash on the victim, knockback, sparks or bone chips, and a sound.
- **R26** Kills burst into bones or goo that stay on the floor at least 20 s†. Gold coins spill and are pulled to the hero.

### Monsters
- **R27** Skeletons telegraph each swing for at least 0.5 s† and can block hits from the front, never from behind.
- **R28** Rats come in packs of at least 3†, move faster than the hero walks, and dart in and back out.
- **R29** Slimes move in slow hops and split into two smaller slimes when struck; the smallest size does not split.
- **R30** Every third depth has one boss, larger than any other monster, with at least three† different attacks each telegraphed for at least 0.6 s†, and an on-screen health bar without text (`#boss-bar`).
- **R31** Every monster has glowing eyes and a faint rim of light, so it stays visible in unlit areas.
- **R32** Every room and more than half of the corridors hold monsters when a depth starts. Monsters notice, approach and attack the hero.

### Progression
- **R33** Chests and kills give gold; chests and some kills give potions. Potions restore health.
- **R34** The shrine sells three upgrades, one per pedestal: one more heart, a stronger sword, a brighter torch with a wider pool. An affordable pedestal is lit, an unaffordable one dark; each step onto a pedestal buys at most once. Each purchase shows at once: an extra heart in the HUD, a visibly changed blade, a wider pool of torchlight.
- **R35** When health reaches zero a death card shows depth reached and monsters slain for 4 s†, then a fresh run with a new seed starts by itself.

### Attract mode
- **R36** The AI only produces the same move, attack and dodge input a player can, through the same hero code and rules. It never teleports or cheats.
- **R37** The AI picks purposeful targets (most dangerous noticed monster, chest, key, locked door, affordable upgrade, stairs, unexplored room) and walks a real path around obstacles.
- **R38** Depth 1 shows every core mechanic within about 60 s, and every depth takes about one to two minutes.
- **R39** The hero plays like a skilled player, and visibly grows stronger over a run.
- **R40** The AI never stays stuck, idle, jittering, spinning or oscillating, and never repeats one action without effect. A watchdog picks a different goal after 6 s without progress. *Progress* = 0.5 m† closer by path to the goal, damage dealt, a pickup, an interaction or a new room.
- **R41** Behaviour varies by seeded generator: the same seed and steps repeat exactly, different seeds and successive minutes differ.
- **R42** A fight is on screen most of the time.

### Taking over
- **R43** WASD or arrows move relative to the screen, Space attacks, Shift dodges. On a gamepad the left stick moves, button 0 attacks, button 1 dodges. These keys never scroll the page.
- **R44** Any key, click, touch or gamepad input during attract mode hands over the hero where it stands, keeping the run. That first input causes no action: a first attack or dodge press is swallowed until released; a first movement key moves the hero only once held for 150 ms†. A stroke already in progress finishes.
- **R45** After 5 s without input and with nothing held, control returns to the AI from the hero's current place and state. Keys, clicks, touches and gamepad use count as input; mouse movement alone does not.

### HUD and text
- **R46** The HUD shows hearts, gold, depth and slain, plus one short line for 2–4 s† when the key is found or a door unlocks. The font is an embedded pixel font at 16 CSS px† or more, contrast at least 4.5:1, fully inside the viewport on desktop and phone.
- **R47** The title shows for at most 2.5 s† at page load only, in the top 30 %† of the screen, clear of the hero.
- **R48** The only texts ever shown are the HUD, the event line, the title, the sound hint and the death card.

### Sound
- **R49** A small corner hint reading "click for sound" enables audio when clicked, then disappears. No audio context exists before that. Its target is at least 44×44 CSS px and it overlaps no HUD element.
- **R50** Web Audio synthesises distinct sounds, no files: `footstep`, `torch`, `swing`, `hit`, `squeal`, `coin`, `unlock`, `stairs`, `drone`. `torch` and `drone` are continuous.

### Repository
- **R51** `README.md` credits the prompt to https://x.com/loktar00 and says how to open the game, the controls and how to test.
- **R52** `window.__game` provides the test contract above.

## Scenarios

Long runs use `pause` and `step`. "Seeds 1–5" means each of 1, 2, 3, 4, 5. *Capture* scenarios are judged by the design or UX reviewer from named evidence.

**Delivery**
- **S1** (R1) Given `public/index.html` opened from `file://` with the network blocked, when 5 s pass, then no request besides the document was attempted and `state().time > 0`.
- **S2** (R2) Given a fresh page with no input, when 10 s pass, then mode is `attract`, phase is `play`, the hero has moved at least 2 m, and console errors and page errors number zero.
- **S3** (R3) Given desktop, when the window becomes 390×844 and then 1920×1080, then within 500 ms each time the canvas box equals the window, the document does not scroll, and `heroBox.height` is within its R6 range.
- **S4** (R4) Given depth 4, seed 1, when sampled every 5 s over 60 s at 1920×1080, then `shadowLights` ≤ 2†, `drawCalls` ≤ 1500† and `triangles` ≤ 1,500,000† including shadow and post passes, and stepping 60 s takes under 15 s† of processor time here. This is a budget proxy: the machine here has no graphics card, so the 60 fps figure itself must be reported as unmeasured until someone runs it on real hardware.
- **S5** (R4) Given the page frozen for 10 s, when it resumes, then game time advances by at most 0.25 s for that gap and no body is inside a solid.

**Camera and picture**
- **S6** (R5) Given 60 s of play, when sampled each step, then elevation, yaw and field of view stay in range and, outside screen shake, the hero's screen position moves less than 2 %† of viewport height per step.
- **S7** (R6) Given seed 1, depths 1–4, when the hero stands at each room's centre, then `heroBox` and `roomBox` meet R6 on desktop, and `heroBox` meets R6 on phone.
- **S8** (R7) Given the hero placed 0.6 m inside each camera-side wall and behind each pillar, when 0.5 s pass, then `heroOccluded` is false; a capture of one wall and one pillar shows the whole hero. Given every door of seed 1, depths 1–4, opened by the hero walking up to it, when the hero is placed on each free point of a 0.5 m grid within 1.5 m of the door's centre and 0.5 s pass, then `heroOccluded` is false; a capture with the hero behind an open leaf shows the whole hero.
- **S59** (R53) Given seed 1, depth 2, without other monsters, and a skeleton spawned behind an open door leaf as seen from the camera, with the hero 1.2 m from it, when it winds up and strikes, then from 0.25 s† after the windup starts until the strike ends its `occluded` is false, and a capture shows the whole skeleton. Given seeds 1–5 for 2 min each of attract play, then no monster meeting R53's condition is `occluded` for longer than 0.25 s at a stretch.
- **S9** (R8) Given a desktop screenshot in the first normal room of each of depths 1–8, then whole-frame mean luma is 20–90†; floor within 2 m of the hero has median luma ≥ 45† and red above blue; floor farther than 2 m outside every fire pool has median luma 8–40† and blue at or above red; and the 95th minus the 5th percentile of luma is ≥ 90†.
- **S10** (R9) Given a pillar 2 m from the hero and all else still, when the hero walks a quarter circle round it, then captures show its shadow turning to stay opposite the torch, and a spawned skeleton, a crate and a set of cell bars each cast one too, away from the torch.
- **S11** (R9) Given a motionless hero for 3 s, then mean luma of the floor within 2 m varies by 2–20 %†.
- **S12** (R10) Given seeds 1–5, depths 1–4, then every room has 2–4 `flames`, all `lit`; in a capture of each theme, floor or wall within 1 m of each on-screen flame is brighter and redder than floor 5 m from any flame.
- **S13** (R11) Given seeds 1–5, depths 1–4, then `accents` holds a `rune` and a `moonlight` on each, and a capture shows blue above red at each centre.
- **S14** (R12) Given two captures 0.5 s apart beside a brazier, then ember particles are higher in the second and dust is visible in the lit area only.
- **S15** (R13) Given desktop, then `sceneWidth`×`sceneHeight` is 640×360, and in a screenshot with overlays masked all four pixels of each 2×2 block are equal. Given 391×845, then it is 196×423.
- **S16** (R14) Given a full-size crop of an evenly lit wall, then adjacent scene pixels differ by at most 16/255† per channel where no stone edge lies between them, and the crop keeps its hue.
- **S17** (R15) Given a capture with flagstones from top to bottom, then tile edges in the central 60 % are one scene pixel wide, and those in the top and bottom 5 % are softer. Given the hero at the centre of a room whose `roomBox` is 70 % of the height, then tile edges across that whole floor are one scene pixel wide. A pillar crossing the boundary has no halo.
- **S18** (R16) Given the capture set E1, then a reviewer finds none of the listed faults.

**Dungeon**
- **S19** (R17) Given seeds 1–50, depths 1–6, then each has 4–6 rooms, the key and every room and chest outside the stairs room are reachable from the start without passing the locked door, and the stairs room only through it; no corridor's longer side exceeds 8 m. On boss depths the boss drops the key.
- **S20** (R18) Given seeds 1–5, depths 1–4, then `props` and `solids` across those four depths include every kind R18 lists; a close capture per theme shows individual stone blocks, cracks, moss and a puddle with a warm reflection that moves with the torch. Given the E1 fight frames, then the three layers of the scale table can each be pointed out, the sizes measured against the hero are within 10 %† of the table, and dark rock does not fill the centre third.
- **S21** (R19) Given a skeleton and the hero each standing on an active spike plate, and then in a blade's path, then each loses health and a `trap_hit` is logged; the spikes show a warning at least 0.4 s† before rising.
- **S22** (R20) Given seed 1, depths 1–8, then themes read halls, flooded, crypt, forge, halls, flooded, crypt, forge; ambient luma never rises with depth and ambient blue÷red never falls; monsters per room at depth 4 exceed those at depth 1; four captures side by side are told apart by stone, props and light colour.
- **S23** (R21) Given seeds 1–5 for 5 min each, when every step is checked against `map().solids` and the body radii, then no body overlaps an active solid by more than 0.05 m† or another living body by more than 0.1 m†.
- **S24** (R21) Given player input held straight into a wall, a closed locked door without the key, a pillar and a skeleton for 2 s each, including while dodging, then the hero never crosses any of them.

**Hero and fighting**
- **S25** (R22) Given E2, then hood, cloak, armour, raised torch and sword are each identifiable at play size, planted feet do not slide, and the torch flame shifts with each step across the 4 walk phases.
- **S26** (R23) Given attack pressed three times 0.3 s apart, then `swing` events carry combo steps 1, 2, 3 and each shows an arc. Given one press, then only step 1 occurs.
- **S27** (R23) Given a skeleton's strike landing during a dodge, then health is unchanged and the roll lasts 0.3–0.5 s. Given the same strike without dodging, then health falls and action becomes `flinch`.
- **S28** (R24) Given a rat and a slime 1.5 m in front and a skeleton beside them, when stroke 2 lands, then rat and slime log `torch_recoil` and are farther away 0.3 s later, and the skeleton logs none.
- **S29** (R25) Given one landed hit, then captures at 1/60 s steps show victim and hero frozen 40–100 ms, a white victim, chips or sparks and a shake ending within 300 ms, and the victim ends at least 0.2 m† farther away unless a solid or its size (boss) stops it.
- **S30** (R26) Given a kill, then remains are visible 20 s later, and coins within 3 m† reach the hero within 2 s† and raise `gold`.

**Monsters**
- **S31** (R27) Given a skeleton attacking, then `windup` lasts at least 0.5 s before `strike`. Given 20 frontal first strokes on fresh skeletons, then at least one and not all are `blocked` with no health loss; given 20 from behind, then none is.
- **S32** (R28) Given seeds 1–5, depths 1–4, then every rat group at start has at least 3; given one pack attacking, then each rat retreats at least 1 m† after a bite before the next.
- **S33** (R29) Given a large slime struck once, then `split` is logged and two smaller slimes exist on free floor. Given a smallest slime struck, then it does not split.
- **S34** (R30) Given depths 1–6, then depths 3 and 6 have exactly one boss and the others none. Given a 90 s boss fight, then three different `attack` names occur, each `windup` ≥ 0.6 s, and after each hit on the boss `#boss-bar` matches its health and its filled part is narrower; the bar is hidden before the boss notices the hero and after it dies.
- **S35** (R31) Given each monster kind on unlit floor, then a capture shows two bright eye points and an outline brighter than the floor behind it, and a viewer can name the kind.
- **S36** (R32) Given seeds 1–50, depths 1–6, then each room holds at least one monster and more than half of the corridors do. Given the hero 5 m from an idle monster in clear view, then it notices within 1 s† and attacks within 6 s†.

**Progression and attract mode**
- **S37** (R33, R34) Given 1 health, 1 potion and no monsters, then a potion is drunk and health rises, never above maximum. Given gold equal to a price, when the hero steps on each pedestal in turn with gold reset, then `maxHealth`, `swordLevel` and `torchRadius` rise respectively, gold falls by the price, and staying put buys nothing more. Given gold one short, then nothing is bought and the pedestal is dark.
- **S58** (R34, R39) Given one spot without other fire within 6 m, then paired captures at upgrade level 1 and after two purchases of each upgrade show two more hearts, a blade that differs at play size, and a wider lit floor; the floor at 0.9 × the new `torchRadius` from the hero has higher median luma than before.
- **S38** (R38) Given seeds 1–5 from page start with no input, then within 70 s† of game time the log holds `swing` with steps 1–3, `hit`, `kill`, `hero_hurt`, `dodge`, `torch_recoil`, `chest_open`, `coin`, `potion_drunk`, `key_found`, `door_unlocked`, `upgrade` and `descend`.
- **S39** (R38, R39) Given seeds 1–5 over 15 min each, then the median time per completed depth from depth 2 on is 60–120 s and none exceeds 180 s†; at least 4 of 5 first runs reach depth 3†; and in each run reaching depth 3 at least two upgrades were bought.
- **S40** (R35) Given seeds 1–5 for 30 min each, then at least one death occurs in play, and after every death `#death-card` shows that run's depth and slain count for 4 s, then a new seed runs at depth 1 with slain 0 and starting health.
- **S41** (R36) Given 5 min of attract play, then no step moves the hero farther than the top walk, dodge or knockback speed allows, except on `descend` and `run_start`; and passing `inputs` from 60 s of attract play to `replay` with the same seed gives the same hero position, health, gold and slain count.
- **S42** (R37) Given a goal on the far side of a wall, then the hero arrives by a route that satisfies S23, and the goal kinds over one depth include fighting, a chest, the key, the door, the shrine and the stairs.
- **S43** (R40) Given an unreachable goal set by `setGoal` in an empty depth, then a `watchdog` event and a different goal occur 6.0–6.5 s after the last progress, and the hero moves on.
- **S44** (R40) Given seeds 1–5 for 10 min each, then no 7 s window of `play` lacks progress; outside fights the heading never reverses by more than 150° more than 4 times in 2 s†; and the goal never alternates A-B-A-B within 6 s without progress.
- **S60** (R40) Given seeds 1–10 for 10 min each, then while no monster that has noticed the hero is within 12 m†, the hero's net turn over any 2 s in which he stays within 1 m is at most 360°†.
- **S61** (R40) Given the same runs, then no more than 3 `swing` events in a row (one full combo†) pass without a `hit`, `blocked` or `torch_recoil` by the hero.
- **S45** (R41) Given seed 7 run twice for 120 s, then both event logs are equal. Given seeds 7 and 8, or minutes 2 and 3 of one run, then the sequences of events differ.
- **S46** (R42) Given seeds 1–5 for 5 min each, then the hero is *engaged* at least 60 %† of play time and no stretch without a living monster on screen exceeds 8 s†.

**Taking over**
- **S47** (R43) Given player mode, when D is held, then the hero moves right on screen; likewise for W, A, S, each arrow and the gamepad stick. Space and button 0 attack, Shift and button 1 dodge, and the page does not scroll.
- **S48** (R44) Given attract mode mid-run, when Space is tapped, then mode becomes `player`, no new swing starts, and position, depth, gold, slain and seed are kept; a second Space swings. The same holds for a canvas click, a touch and a 100 ms tap of W, with no movement caused. W held for 500 ms moves the hero.
- **S49** (R45) Given the first-time journey: a viewer presses D, walks into a wall, turns away, fights one monster, then lets go; then at 4.9 s mode is still `player`, by 5.2 s it is `attract`, no position jump occurs, and the AI makes progress within 6 s. A key held for 10 s never hands back.
- **S50** (R35, R45) Given death in player mode, then the card and fresh run follow S40, keys pressed during the card cause no action, and the AI plays if 5 s have passed without input.

**Text, sound, repository**
- **S51** (R46) Given desktop and phone, then all four HUD values match `state()` after a kill, a coin, a hurt and a descent; text is ≥ 16 px, in an embedded font, and nothing is clipped at 12 hearts, 99999 gold, depth 99 and 9999 slain. On `key_found` and `door_unlocked` the line shows for 2–4 s.
- **S52** (R47) Given page load, then `#title` is gone 2.5 s after it first shows, never intersects `heroBox`, and does not return on descent or a fresh run.
- **S53** (R48) Given 3 min including a shrine and a descent, then no visible text exists outside the five named elements, in the page or drawn in the scene.
- **S54** (R49) Given a page never clicked, then no audio context exists and play continues. When the hint is clicked, then `contextState` is `running`, the hint is gone, mode is unchanged, and no error is logged.
- **S55** (R50) Given sound enabled before S38's run, then every named sound has a count of at least 1, `played.hit` rises in every step in which a `hit` event is logged (hits in the same step may share one sound), and no audio file or audio data URI is in the HTML.
- **S56** (R51) Given `README.md`, then it contains the credit link, opening instructions, controls and the test command.
- **S57** (R52) Given the page, then `state()` has every field above and survives JSON round-trip, and `act("nope")` throws an error containing `nope`.

## Evidence the builder files under `runs/torchlight-depths/evidence/`

- **E1** Unedited play captures, not title screens: desktop frames of a fight in each of the four themes, a boss fight, the shrine, upgraded hero (S58), the hero and a fighting skeleton behind an open door leaf (S8, S59) and the death card; phone frames of a fight and the HUD.
- **E2** Full-size crops of hero walking (4 phases), each combo stroke, dodge, and each monster kind in lit and unlit floor.
- **E3** A 90 s recording or a frame every 2 s from page load without input, crossing the first descent; plus paired frames just before and after it, and before and after hand-over and hand-back.
- **E4** Measured values for S4, S9, S38, S39, S44, S46, S60 and S61, with the stated gap that 60 fps was not measured on real graphics hardware.

`runs/` is not committed, so evidence lives with the run.

## Out of scope

On-screen touch controls (a touch takes over and, as the order gives no touch controls, the hero then waits out the 5 s of R45), pause menu, mute control, settings, saved progress, high scores, more weapons or monster kinds, multiplayer, external assets, analytics, and deployment changes.

## Allowed write set

- `public/index.html` (the committed product); `public/.gitkeep` may be removed
- `src/**` and `scripts/**` only if a build step is used; the committed `public/index.html` must then equal a fresh build
- `package.json`, `package-lock.json`
- `README.md`
- `tests/**` (test station; the builder changes a test only to fix a demonstrated test fault and says so)
- `brain/decisions/**` for decision records
- `runs/torchlight-depths/**` for evidence

Everything else stays unchanged, in particular `anvil.json`, `anvil.yaml`, `work-orders/`, `work_orders/`, `.openspec/specs/`, `design/` and `status/`.
