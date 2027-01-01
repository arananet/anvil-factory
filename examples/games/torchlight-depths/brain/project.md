# Torchlight Depths

A self-playing isometric dungeon in three.js, delivered as one HTML file, `public/index.html`.
Based on the prompt shared by https://x.com/loktar00.

- The rules (`src/sim.js`) never touch the screen and the view never changes the rules.
- The pilot only presses inputs. It gets no special rule.
- The page makes no request. Libraries and font are bundled by `build.mjs`.
- `public/index.html` is generated: edit `src/` and run `npm run build`.
