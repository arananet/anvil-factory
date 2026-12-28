# Umbral · Hana’s Cranes

[**Download the playable demo**](https://github.com/arananet/anvil-factory/raw/refs/heads/main/examples/games/umbral-sumi/Umbral-Sumi.zip) · [Browse the game source](public/) · [Controls](#play-offline)

![Umbral title screen with Ren facing a dense bamboo forest](screenshots/title.webp)

One wing is shorter than the other. That is how Ren knows her daughter folded the crane on the path.

Play as Ren, a samurai tracking Hana through a bamboo forest on Mount Hiei. Collect five paper cranes, survive three shadows and face Kuro at the shrine. Press **V** to switch between Ink 2.5D, Living Ink and Original without restarting.

## Play offline

Extract [Umbral-Sumi.zip](https://github.com/arananet/anvil-factory/raw/refs/heads/main/examples/games/umbral-sumi/Umbral-Sumi.zip) and open **index.html** in a browser. Keep the extracted files together. If you cloned the repository, open `public/index.html` directly. Music, sound effects and fonts are included. No build step or server is required.

| Action | Keyboard |
| --- | --- |
| Move | A / D or left / right |
| Jump | Space, W or up. Press again in midair |
| Draw katana | X or J |
| Pause | P or Escape |
| Change ink style | V |

On touchscreens, use the arrow and sword buttons. At the shrine, watch the blade. Press the sword button when it flashes, then strike again while Kuro is within reach.

## The trail

![Ren jumping across the water toward a paper crane and a stone lantern](screenshots/forest.webp)

Watch for white paper cranes above the platforms. If you reach the shrine without all five, the game takes you back to the first one you missed.

## The shrine

![Ren and Kuro facing off at the shrine while Hana waits beside the gate](screenshots/duel.webp)

## ANVIL example

The final Sumi build was adapted into an English static-site example. Start with the [blueprint](BLUEPRINT.md), then compare the [acceptance scenarios](.openspec/specs/umbral-sumi/spec.md) with the [tests](tests/game.test.mjs).

Run `node --test tests/game.test.mjs` from this directory with Node.js 20 or later. The [check record](runs/wo-umbral-001/README.md) describes what was verified locally. The separate controlled ANVIL experiment retains its own history.
