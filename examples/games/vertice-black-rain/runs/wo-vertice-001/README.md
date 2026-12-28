# Local evidence for wo-vertice-001

The [spec](../../.openspec/specs/vertice-black-rain/spec.md) and [test suite](../../tests/game.test.mjs) preceded the packaging change. The English prototype existed before the work order.

| Stage | Result |
| --- | --- |
| [Before import](red.txt) | Seven failures. The expected public entry point was missing. This is a layout baseline, not seven gameplay defects. |
| [After import](green.txt) | Seven passes across six scenarios. S3 runs twice for portrait and landscape. |

The command was `node --test tests/game.test.mjs` on Node.js 24.24.0. The harness loads the page scripts in order, seeds the random number generator and steps the simulation at 10 ms intervals. S6 steers using ordinary movement and fire inputs and advances through the in-game sector buttons. S4 and S5 set up controlled situations to isolate collision and checkpoint behavior.

The images below are renders of the shipped Canvas code using a local Node canvas adapter. Each sector starts from its own setup and uses scripted inputs. The automated tests use a DOM substitute and do not measure rendering performance, audio or device latency.

## Rooftop 07

![The player fires toward a reinforcement on the wet roof](rooftop.jpg)

## Cargo Terminal

![The player holds a relay under fire at the cargo terminal](terminal.jpg)

## Helipad

![The Sentinel exchange on the helipad](helipad.jpg)

## Open checks

- [ ] Play the full campaign in a desktop browser and check audio, aim, pause and retry.
- [ ] Check simultaneous touches, rotation and HUD readability on a physical phone.
- [ ] Obtain independent review and the owner's decision before merging.

This folder contains local verification evidence. No factory execution report or approval has been issued.
