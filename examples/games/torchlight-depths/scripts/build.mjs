// Bundles src/ with three.js and the fonts into the one delivered file.
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), require = createRequire(import.meta.url);
const font = (name) => readFileSync(require.resolve(`@fontsource/${name}/files/${name}-latin-400-normal.woff2`)).toString("base64");
// GLSL travels as strings; comments and indentation in it are dead weight.
const glsl = { name: "glsl", setup: (b) => b.onLoad({ filter: /src[\\/]view[\\/]shaders\.js$/ }, ({ path }) => ({ loader: "js", contents: readFileSync(path, "utf8").replace(/^[ \t]+/gm, "") })) };
const { outputFiles } = await build({ entryPoints: [join(root, "src/main.js")], bundle: true, minify: true, write: false, format: "iife", target: "es2022", legalComments: "none", absWorkingDir: root, plugins: [glsl] });
const licence = "/* three.js, MIT licence, https://github.com/mrdoob/three.js. Fonts Silkscreen and Jacquard 24, SIL Open Font License 1.1. */";
const parts = { SILKSCREEN: font("silkscreen"), JACQUARD: font("jacquard-24"), SCRIPT: `${licence}\n${outputFiles[0].text.trim().replace(/<\/script/gi, "<\\/script")}` };
const page = readFileSync(join(root, "src/page.html"), "utf8").replace(/%([A-Z]+)%/g, (_, k) => parts[k]);
mkdirSync(join(root, "public"), { recursive: true }); writeFileSync(join(root, "public/index.html"), page);
console.log(`public/index.html: ${(page.length / 1024).toFixed(0)} KB`);
