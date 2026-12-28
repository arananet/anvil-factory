# Vértice · Black Rain

Status: Proposed

Work order: [wo-vertice-001](../../../work-orders/wo-vertice-001.json)

## Scope

Bring an existing English game into the static-site example layout. This specification covers the adaptation. The original prototype already exists. Keep the game playable offline and separate the assets from the code so someone can inspect a change to a single rule or image.

## Roles

- implementer: game maintainer
- reviewer: independent maintainer
- qa: scenario suite and browser playtester
- product_owner: Eduardo Arana

## Acceptance scenarios

- S1. Open the packaged page. All local scripts, styles, artwork, fonts and font notices resolve. The start screen, controls, mission prompts and outcomes are in English. Gameplay requires no external requests.
- S2. Begin Rooftop 07. Moving, firing, reloading and pausing work from the keyboard. Resume returns to the same sector. A mouse click fires even if released between frames.
- S3. In portrait and landscape, one touch steers while a second aims or auto-fires. Releasing both ends both inputs. Dash and EMP activate from their own buttons and respect cooldowns.
- S4. A crate blocks line of sight. A close-range shot hits the first enemy in its path. EMP clears nearby hostile rounds and stuns a surviving enemy.
- S5. Destroying all hostiles cannot bypass an inactive relay. Once the player holds a relay, reinforcements arrive. A failed attempt resets the sector timer and kill count to their entry values.
- S6. A seeded input trace completes Rooftop 07, Cargo Terminal and Helipad in order, including the Sentinel encounter. Each extraction requires clearance. Completing the last sector stores the best time.

## Human check

Play the page on desktop and on a physical touch device. Check sound after the first gesture, aim under fire, HUD readability, pause, rotation, retry and extraction. Independent review and the owner's playthrough remain open.
