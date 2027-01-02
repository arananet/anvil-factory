# Torchlight Depths

A self-playing isometric dungeon game to watch. A lone adventurer with a torch in one hand and a sword in the other fights down through a stone dungeon, room by room, by firelight: old halls, flooded cells, a bone crypt, an ember forge, and then deeper.

**Based on the prompt shared by [@loktar00 on X](https://x.com/loktar00).** The game was made by the [ANVIL](https://github.com/arananet/anvil-factory) factory from that prompt alone, with no reference images.

| Old halls | Flooded cells |
|---|---|
| ![A fight in the old halls](screenshots/halls.webp) | ![A fight in the flooded cells](screenshots/cells.webp) |
| **Bone crypt** | **Ember forge** |
| ![A fight in the bone crypt](screenshots/crypt.webp) | ![A fight in the ember forge](screenshots/forge.webp) |

## Open it

[Download index.html](https://github.com/arananet/anvil-factory/raw/refs/heads/main/examples/games/torchlight-depths/public/index.html) and open it in a browser. The game also has [its own repository](https://github.com/arananet/torchlight-depths). It is one file with everything inside and needs no server and no network. The game starts by itself.

- `public/index.html?seed=7` always plays the same first run.
- "click for sound" in the corner turns the sound on. The game never waits for it.

## Play it

Any key, click, touch or gamepad button hands you the hero where he stands. That first press does nothing else. Five seconds after you let go, he plays on by himself.

| | keyboard | gamepad |
|---|---|---|
| move | WASD or arrow keys | left stick |
| attack; press again for a three-stroke combo | Space | button 0 |
| dodge roll | Shift | button 1 |

On a phone the game plays itself. Touch has no control to move the hero.

Everything else happens by walking up to it: chests, doors, the key, the three pedestals of the shrine, the stairs. A potion is drunk when he is badly hurt. The second stroke swings the torch, and rats and slimes shrink from it. Spikes and blades hurt monsters too.

## Change it

```
npm install
npm run build     # src/ -> public/index.html
npm test          # needs playwright with Chromium on the machine
TORCHLIGHT_FULL=1 npm test    # the long soak runs, a good while
node scripts/soak.mjs 5 10    # 5 seeds, 10 minutes each, without a browser
```

`src/core` holds the rules and knows nothing of drawing, `src/view` draws them with three.js, `src/ui` has the HUD, sound and devices, and `src/main.js` joins them and offers `window.__game` for tests. The reasons are in `brain/decisions/`. Commit `public/index.html` together with the source: a test compares it with a fresh build.

## How it was made

The factory's stations wrote the specification, the tests, the game and its decision records. The builder came back to its own game several times, looked at it and improved it. Six reviewers then read the result and all six passed it: their reports are in `reviews/`, next to the builder's own.

The line stopped along the way because of faults in the factory. Those were fixed in the factory and the line went on. Nobody edited the game by hand. The screenshots, the licence file and parts of this page were added when it was published.

An earlier game with the same name, written by an AI assistant with the same workflow, is in the [game repository's history](https://github.com/arananet/torchlight-depths/tree/426374d).

## Not verified, and known limits

- 60 frames per second has not been measured on a real graphics card.
- Nobody has listened to the sound. Once on, it cannot be turned off from the page.
- A cut wall sometimes drops and rises again within seconds.
- The hero is half transparent while a boss stands in front of him.
- Screen shake ignores the reduced motion setting.

## Licences

three.js is under the MIT licence. The fonts Silkscreen and Jacquard 24 are under the SIL Open Font License 1.1. The full texts are in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
