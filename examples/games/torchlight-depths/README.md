# Torchlight Depths

A hooded figure goes down with a torch. The dungeon plays itself until you touch a key, and takes the hero back four seconds after you stop.

**Based on the prompt shared by [@loktar00 on X](https://x.com/loktar00).**

| Old halls | Flooded cells | The Bone Warden | Ember forge |
| --- | --- | --- | --- |
| ![Torchlit fight by an open chest](screenshots/halls.webp) | ![The hero beside a barred cell in green light](screenshots/cells.webp) | ![The Bone Warden in its crypt](screenshots/warden.webp) | ![A fight among glowing coals](screenshots/forge.webp) |

## Play

[Download index.html](https://github.com/arananet/anvil-factory/raw/refs/heads/main/examples/games/torchlight-depths/public/index.html) and open it. It is one file. The page makes no requests. The game also has [its own repository](https://github.com/arananet/torchlight-depths).

| | Keys | Gamepad |
| --- | --- | --- |
| Move | WASD or arrows | Left stick |
| Attack | Space, up to three blows | A or X |
| Dodge | Shift | B |
| Potion | Q | Y |

On a phone the controls are on screen. Add `?seed=7` to the address to get the same dungeon again.

Skeletons lift the sword before they strike. Rats and slimes give way to fire. Traps hurt monsters too. Find the key, spend gold at the blue shrine, take the stairs. The Bone Warden waits on every third floor.

## What this shows about ANVIL

Who did what:

- **The developer, an AI assistant in a conversation with the owner**, wrote the spec, the code and the tests, and handed them to the line at the producing stations.
- **ANVIL** fixed the order of work, replayed the game in a browser at two sizes, ran the checks and sent the result to six reviewers. Each reviewer was a fresh session that saw only its packet and the repository.

So this is a game built with the ANVIL workflow. It is not a game the factory wrote unattended.

What the line caught that the developer had missed:

| Found by | Defect | Now |
| --- | --- | --- |
| Browser replay | Too little margin to finish the test floor | A dungeon the pilot finishes with time to spare |
| Inspection of the frames | The hero froze in white on death, behind the card | The fall is visible |
| Four reviewers | Holding a direction for four seconds lost control | Control stays while a key is held |
| Spec and tests | Standing near rats and slimes with the torch did nothing | They give way, and a test checks it |
| Spec | The camera was eight degrees off true isometric | Exact pitch |
| Use | Nothing on screen named the keys, and the shrine spent gold by itself | Keys shown on takeover, gold only for a deliberate blow |
| Spec | Deep floors took up to three minutes | Nine in ten end within two, measured over 16 dungeons |
| Security | The page lacked the full three.js licence | Included |
| Design | Small sound button, cluttered fights | 54 px on touch, calmer debris |
| Delivery guard | The developer changed tests in a builder correction | Run stopped, tests delivered by their own station |

Four panels read the game:

| Panel | Approved | Asked for changes |
| --- | --- | --- |
| [1](reviews/round-1.md) | 1 of 6 | Spec, tests, architecture, design, use |
| [2](reviews/round-2.md) | 3 of 6 | Spec, architecture, use |
| [3](reviews/round-3.md) | 3 of 6 | Security, design, use |
| [4](reviews/round-4.md) | 6 of 6 | |

The file in `public/` is the one the last panel approved. Three checks were added to the tests afterwards, at the panel's request.

| Artifact | What to inspect |
| --- | --- |
| [Spec](.openspec/specs/torchlight-depths/spec.md) | Sixteen requirements, eight scenarios |
| [Work order](work-orders/torchlight-depths.json) | Scope and declared gaps |
| [Rules](src/sim.js) and [pilot](src/pilot.js) | The pilot only presses inputs, with no rule of its own |
| [Rules test](tests/rules.test.mjs) and [browser test](tests/browser.test.cjs) | Minutes of play without a screen, then the delivered page |
| [Reviews](reviews/) | All four panels, as written |

## Work on it

```sh
npm ci
npm run build
npm test
```

`npm run build` joins `src/`, three.js and the font into `public/index.html`. The browser test needs Chromium: `npx playwright install chromium`.

## Not verified, and known limits

- Nobody has listened to the sound in a test.
- The frame rate was seen only on a software renderer, not on a real graphics card.
- With many hearts on a small phone, the sound button can touch the death card. On a phone held sideways, a notice can cover the invitation to play.
- The replay uses a test key for the death. The descent is played by the pilot, not by a person.

## Credits

Eduardo Arana · [ANVIL Factory](https://github.com/arananet/anvil-factory). Idea and prompt: [@loktar00](https://x.com/loktar00). [three.js](https://threejs.org), MIT. Silkscreen, SIL Open Font License, included in the page.
