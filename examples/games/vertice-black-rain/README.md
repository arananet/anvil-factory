# Vértice · Black Rain

Barcelona, 2091. A communications blackout has cut the city off. Cross the rooftops, bring three relays back online and take down the Sentinel before you extract.

![The agent fires through the rain at the Sentinel on the helipad](runs/wo-vertice-001/helipad.jpg)

## Play

Download the repository and open [public/index.html](public/index.html) in a browser. Keep the files in `public/` together. The game uses local art, Canvas 2D and Web Audio. It needs no accounts, API keys, build step or internet connection.

To run just this example from a terminal with Git and Python installed, use a sparse checkout.

```sh
git clone --filter=blob:none --sparse --single-branch --branch example/vertice-black-rain https://github.com/arananet/anvil-factory.git vertice
cd vertice
git sparse-checkout set examples/games/vertice-black-rain
cd examples/games/vertice-black-rain
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open [localhost:8000](http://127.0.0.1:8000). On a phone, landscape gives you the widest view.

| Action | Desktop | Touch |
| --- | --- | --- |
| Move | WASD or arrow keys | Left stick |
| Aim and fire | Mouse and left click | Drag the right stick |
| Auto-aim and fire | Hold F | Hold the center of the right stick |
| Dash | Space or left Shift | Double chevron |
| EMP | E or right click | Lightning bolt |
| Reload | R or empty the magazine | Automatic |
| Pause | Escape or P | Pause button |

Stand inside the cyan circle until the ring fills. Crates stop bullets, red drums explode and green cases repair armor. If you see a laser sweep across your position, dash sideways. Save the EMP for incoming volleys.

## What this shows about ANVIL

The game began as a single English HTML file. This example shows how to bring an existing prototype into the [ANVIL](https://anvil.arananet.net) static-site layout and put its behavior under test. A reviewer can follow one change from a requirement to the code that implements it and the check that exercises it.

For example, [S5](.openspec/specs/vertice-black-rain/spec.md) requires the relay to stay locked until the player captures it. The test clears the arena before capture, checks that extraction stays closed, holds the relay, and verifies the arrival of three reinforcements. The same [simulation](public/logic.js) runs in the game and in the tests.

| Artifact | What to inspect |
| --- | --- |
| [Work order](work-orders/wo-vertice-001.json) and [OpenSpec](.openspec/specs/vertice-black-rain/spec.md) | Scope and six acceptance scenarios |
| [Blueprint](BLUEPRINT.md) and [project context](brain/project.md) | File layout, constraints and design decisions |
| [Consumer config](anvil.json) | Static-site blueprint, pipeline and check command |
| [Tests](tests/game.test.mjs) | Seeded campaign, controls, combat and retry behavior |
| [Run evidence](runs/wo-vertice-001/README.md) | Before and after results, rendered frames and outstanding manual checks |

Run the checks from this directory with Node.js 22 or newer.

```sh
node --test tests/game.test.mjs
```

The work order, specification and tests cover the adaptation. The tests ran locally. An independent ANVIL reviewer panel and the owner playtest are still pending.

## Credits

Eduardo Arana · [ANVIL Factory](https://github.com/arananet/anvil-factory)

The backgrounds, cover and sprite sheet were generated for this game. The sound effects use Web Audio synthesis. Barlow Condensed and Space Grotesk ship under the [SIL Open Font License](public/assets/FONT-LICENSES.txt). See the [repository license](../../../LICENSE) for the source code.
