# Torchlight Depths

Product type: game

A new product. Nothing exists yet beyond this scaffold.

## Project facts
- The product is the folder public/, opened at public/index.html.
- `npm test` runs every tests/**/*.test.js, .mjs or .cjs file. Chromium and playwright are installed for the whole machine: require("playwright") works from a .cjs file without installing it.
- package.json belongs to the builder, who may add dependencies and a build step. Tests do not edit it and need nothing from it beyond the test script. The npm registry is reachable. Other hosts are not.
- The browser here draws on the processor, without a graphics card, so frame rate measured here is far below a real computer.
- There are no reference images. The work order is the whole brief.
