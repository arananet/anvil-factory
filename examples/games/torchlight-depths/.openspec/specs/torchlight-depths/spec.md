# Torchlight Depths

Status: approved
Slug: torchlight-depths

Based on the prompt shared by https://x.com/loktar00

## Roles
- implementer: builds the change described here
- reviewer: checks the change against this spec
- qa: checks the scenarios below with tests
- product_owner: owns the purpose and accepts the result

## Purpose
One HTML file that opens into a dark, gritty, readable isometric dungeon and plays itself. A hooded
hero with a torch fights down floor after floor. Anyone can take control at any moment and give it back.

## Requirements
- R1 One file: `public/index.html` holds code, styles, font and three.js. No request leaves the page. No console errors.
- R2 Camera: true isometric orthographic view that follows softly. The hero is about a tenth of the
  screen height on desktop and a room nearly fills it. Walls between camera and hero are cut down or sink.
- R3 Light: warm pools around fire, deep blue-grey shadow with a faint cold ambient, never illegible.
  The hero's torch is a flickering point light that casts real moving shadows. Each room has 2 to 4 burning
  torches or braziers. Cold accents: blue runes, moonlight. Embers, sparks and dust.
- R4 Finish: drawn at about half resolution, nearest filter, subtle Bayer dither with many levels, tilt-shift
  that keeps the play area sharp, soft vignette, light grain. No fog, no smearing bloom.
- R5 Dungeon: rooms joined by short corridors, block walls, cracked flagstones, moss, puddles, doors, cells,
  pillars, stairs, rubble, barrels, crates, bones, webs, chests, banners. Spikes and a swinging blade also
  hurt monsters. Themes change with depth: old halls, flooded cells, bone crypt, ember forge.
- R6 Monsters: skeletons with an announced blow and a front shield; rats in packs that dart in and out; slimes
  that hop and split; a boss every third floor with announced attacks and a health bar.
- R7 Hero: three-blow combo, dodge roll, flinch, cloak that moves as cloth. Rats and slimes recoil from a near torch.
- R8 Feel: hit pause, shake, white flash, knockback, sparks, remains that stay a while, coins that fly to the hero.
- R9 Progress: chests, gold, potions, a shrine that sells hearts, sword and torch. A floor takes one to two minutes.
- R10 Plays itself from load by producing only the input a person could. Never stuck more than 6 s.
  The first input only takes control. After 4 s without input it plays on from the same place.
- R11 WASD or arrows, Space, Shift, Q, gamepad, and touch controls on coarse pointers or narrow screens.
- R12 Small HUD: hearts, potions, gold, slain, depth, P1 while a person plays, short notices. Title gone in about 2 s.
  Death card with depth and kills, then a new run by itself; a click or key skips the wait.
- R13 `window.__game.state()` and `window.__game.act(name, args)`.
- R14 Sound is synthesised and starts only after "CLICK FOR SOUND".
- R15 Fills the window at any size. Larger pixels before a slower game on weak machines.
- R16 README, source and page header credit https://x.com/loktar00.

## Scenarios
### Scenario: It plays alone
- S1 (R1, R10): Given the page just opened, when nobody touches it, then the hero moves and fights, the title leaves and the console is clean.
### Scenario: Levels are sound
- S2 (R3, R5): Given floors 1 to 12 on several seeds, when they are made, then every room is reachable and has 2 to 4 fires.
### Scenario: The rules hold
- S3 (R6, R9, R10): Given minutes of unattended play on several seeds, then nobody is ever inside a wall, the hero is never still
  over 9 s, a monster is on screen at least 65 % of the time and floors are completed.
### Scenario: Taking over
- S4 (R10, R11): Given it is playing alone, when a key is pressed, then P1 shows and that key causes no blow; 4 s later it plays on.
### Scenario: Death and a new run
- S5 (R12): Given the hero dies, then YOU DIED shows with the depth, and a click starts a new run.
### Scenario: A floor completed
- S6 (R9): Given a run, when it is left to play, then it reaches DEPTH 2.
### Scenario: Any window
- S7 (R11, R15): Given 390x844 and 1280x720, then the canvas fills the window and every HUD item fits.
### Scenario: It can be read
- S8 (R3, R4): Given the play area on screen, then it is warm, has contrast and is neither black nor washed out.

## Out of scope
Accounts, storage, network play, levels made by hand, downloaded art or audio.

## Checks only
`?seed=N` fixes the dungeon. `?qa` enables the K key: a fatal wound through the normal `hurt` rule, so the death
card can be checked without waiting for an unlucky fight. Without `?qa` K only takes control like any key.

## Write set
`src/**`, `public/index.html`, `tests/**`, `build.mjs`.
