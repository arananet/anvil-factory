# Umbral · Hana’s Cranes

One wing is shorter than the other. That is how Ren knows her daughter folded the crane on the path.

Play as Ren, a samurai tracking Hana through a bamboo forest on Mount Hiei. Collect five paper cranes, survive three shadows and face Kuro at the shrine. Press **V** to switch between Ink 2.5D, Living Ink and Original without restarting.

## Play offline

Extract the [repository ZIP](https://github.com/arananet/anvil-factory/archive/refs/heads/main.zip) and open `examples/games/umbral-sumi/public/index.html`. Keep the public folder together. The game includes its music, sound effects and font. No build step or server is required.

| Action | Keyboard |
| --- | --- |
| Move | A / D or left / right |
| Jump | Space, W or up. Press again in midair |
| Draw katana | X or J |
| Pause | P or Escape |
| Change ink style | V |

On touchscreens, use the arrow and sword buttons. At the shrine, watch the blade. Press the sword button when it flashes, then strike again while Kuro is within reach.

## ANVIL example

The final Sumi build was adapted into an English static-site example. Start with the [blueprint](BLUEPRINT.md), then compare the [acceptance scenarios](.openspec/specs/umbral-sumi/spec.md) with the [tests](tests/game.test.mjs).

Run `node --test tests/game.test.mjs` from this directory with Node.js 20 or later. The [check record](runs/wo-umbral-001/README.md) describes what was verified locally. The separate controlled ANVIL experiment retains its own history.
