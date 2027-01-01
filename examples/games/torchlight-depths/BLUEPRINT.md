# Blueprint: Torchlight Depths

Catalog blueprint: Static site (static-site)

## Idea
A self-playing 3D isometric dungeon action game in three.js, one HTML file

## Stack
- three.js and vanilla JavaScript, bundled with esbuild
- Cloudflare Pages

## Structure
- public/ with the site files
- src/ bundled by build.mjs into public/index.html, because the delivery must be one file
- .openspec/specs/ with one spec per section or feature
- brain/ seeded from the idea brief

## First specs
- torchlight-depths

## Notes
Default for sites and landing pages. Keep it build free as long as possible.

Pipeline: greenfield. Next station after intake is blueprint review of this file, then spec-writer.
