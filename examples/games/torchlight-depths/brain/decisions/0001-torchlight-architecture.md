# 0001: A pure simulation, one light model, one built page

Status: proposed with work order torchlight-depths

**Context.** The product is a single HTML file that must play itself for hours, repeat exactly for a seed, and be lit by many fires at 60 fps.

**Decisions**

1. `src/core` is a fixed 1/60 s simulation with no DOM, drawing or sound. The pilot and the player both produce the same four inputs; the pilot has its own random stream, so replaying its inputs gives the same run.
2. Only the hero's torch has a real-time shadow map (five cube faces). The wall fires do not move, so each depth gets a small table of how far each fire's light travels in every direction, which gives them shadows and stops light leaking through walls at almost no cost.
3. Figures are rigid bones read from one texture, drawn with one call per kind. Embers, dust and sparks are functions of time computed on the graphics card.
4. `scripts/build.mjs` bundles everything into `public/index.html`, which is committed. A test compares it with a fresh build.

**Consequences.** The game can be soaked in Node at several hundred times real speed. The price is a custom light model instead of three.js materials, and a build step that must be run before committing.
