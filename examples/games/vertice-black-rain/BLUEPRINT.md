# Static game blueprint

Serve only `public/`. A Canvas 2D render loop follows the player. Small simulation steps drive movement, collision, sight lines, enemy pursuit and the extraction gates. Web Audio produces weapon, rain and interface effects after user interaction.

| File | Responsibility |
| --- | --- |
| public/index.html, public/style.css | English menus, accessibility labels and responsive layout |
| public/game.js | Shared state, sound, campaign setup and controls |
| public/logic.js | Navigation, combat, enemy decisions and mission progression |
| public/render.js | Sprites, lighting, weather, HUD and animation loop |
| public/assets/ | Local WebP art, WOFF fonts and license notices |
| tests/game.test.mjs | Seeded input and scenario checks against the shipped scripts |

The page loads the three scripts in order. Tests substitute the browser surface while running the same JavaScript. Keep rendering separate from the test clock. Browser audio, compositing and physical input latency need a human playthrough.
