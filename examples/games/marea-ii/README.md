# Marea II · Rescue Protocol

**Bay Nine, 2097.** The seawall has failed. Three crews are calling for help. Guide Iria through ten sectors, reconnect the floodgate and bring the harbor back online.

Download the [repository ZIP](https://github.com/arananet/anvil-factory/archive/refs/heads/main.zip), extract it and open `examples/games/marea-ii/index.html`. The game runs offline with Canvas, JavaScript and local audio. On a phone, use landscape mode.

## First run

Press Enter to start. Collect the blue battery with E. Run right and jump just before the gap. Tap jump to catch the ledge, then alternate left and right to build momentum. Hold jump to climb automatically. Activate the amber terminal with E and cross the blue door.

| Input | Action |
| --- | --- |
| Left / Right or A / D | Run. Hold Shift to walk |
| Space or Up | Jump or climb |
| Down | Roll while running, crouch at rest or release a ledge |
| Down + E | Drop through to a lower platform |
| E | Use a terminal, rescue a crew or break a shield anchor |
| X or J | Shoot in bursts to avoid overheating |
| C | Clear hostile shots and disable lasers temporarily |
| P or Esc | Pause |
| H on title screen | Controls |

Rotate circuit tiles with E or a tap to connect GRID to GATE. At the lighthouse, break both anchors before firing at the core. The ending reflects the crews you reached.

## How this example fits ANVIL

This example brings an existing game into the [ANVIL](../../../README.md) workflow. The [OpenSpec requirements](openspec/specs/rescue/spec.md) capture the behavior of the English release. The [regression suite](tests/game.cjs) runs the actual simulation with a stub browser environment. No factory run or independent review is claimed for this port.

From this directory, run `node tests/game.cjs` with Node 18 or later. No packages are required.

The ledge test illustrates why a gameplay spec needs more than a state flag. Iria could be hanging and still look frozen. The test measures lateral travel while the grip stays fixed, then checks that she can climb. For visual review, watch the hands and trailing legs during a reversal. The automated tests do not check rendered pixels or audio.

`marea.js` owns the simulation. `actors.js` solves the poses, `city.js` draws the environment, `network.js` handles the circuit display and hints, and `screen.js` handles menus, input and rendering.
