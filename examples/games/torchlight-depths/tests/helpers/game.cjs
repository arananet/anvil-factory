// Shared helpers for the Torchlight Depths tests. They drive the real
// public/index.html in Chromium; nothing of the product is mocked.
//
// `npm test` runs bounded versions of the long scenarios, because the project
// checks are killed after 300 s. TORCHLIGHT_FULL=1 runs the spec's durations.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

const ROOT = path.resolve(__dirname, "../..");
const PAGE = path.join(ROOT, "public/index.html");
const FULL = process.env.TORCHLIGHT_FULL === "1";
const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };
// The only places for text (R48); the boss bar is an overlay too, but text-free.
const TEXTS = ["#hud", "#event-line", "#title", "#sound-hint", "#death-card"];
const OVERLAYS = [...TEXTS, "#boss-bar"];

// The simulation tests never look at pixels, so the draw calls (the edge to the
// graphics card) are dropped there. Scene, camera and counters stay real.
function dropDraws() {
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"])
      if (C.prototype[name]) C.prototype[name] = function () {};
  }
}

let browser;
async function open({ viewport = DESKTOP, pixels = false, query = "", init, context = {}, paused = true } = {}) {
  assert.ok(fs.existsSync(PAGE), "public/index.html does not exist yet: the game has not been built");
  const { chromium } = require("playwright");
  browser ??= await chromium.launch();
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...context });
  const page = await ctx.newPage();
  page.problems = [];
  page.requests = [];
  page.on("console", (m) => m.type() === "error" && page.problems.push(m.text()));
  page.on("pageerror", (e) => page.problems.push(String(e)));
  page.on("request", (r) => /^(data|blob):/.test(r.url()) || page.requests.push(r.url()));
  await page.addInitScript({ path: path.join(__dirname, "in-page.js") });
  if (!pixels) await page.addInitScript(dropDraws);
  if (init) await page.addInitScript(init);
  await page.goto(pathToFileURL(PAGE).href + (query ? `?${query}` : ""));
  await page.waitForFunction(() => typeof window.__game?.state === "function" && typeof window.__game.act === "function", null, { timeout: 20000 })
    .catch(() => assert.fail(`window.__game did not appear within 20 s; page errors: ${page.problems.join(" | ") || "none"}`));
  if (paused) await page.evaluate(() => void window.__game.act("pause", { on: true }));
  return page;
}
const close = async () => { await browser?.close(); browser = undefined; };

// ---- pixels ---------------------------------------------------------------
function decode(png) {
  let at = 8, w, h, channels; const data = [];
  while (at < png.length) {
    const size = png.readUInt32BE(at), type = png.toString("latin1", at + 4, at + 8), body = png.subarray(at + 8, at + 8 + size);
    if (type === "IHDR") {
      w = body.readUInt32BE(0); h = body.readUInt32BE(4); channels = { 2: 3, 6: 4 }[body[9]];
      assert.ok(body[8] === 8 && channels && !body[12], "unsupported PNG layout");
    }
    if (type === "IDAT") data.push(body);
    at += size + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(data)), stride = w * channels, px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? px[y * stride + x - channels] : 0, up = y ? px[(y - 1) * stride + x] : 0;
      const corner = y && x >= channels ? px[(y - 1) * stride + x - channels] : 0;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up;
      else if (filter === 3) add = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
        add = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      px[y * stride + x] = raw[y * (stride + 1) + 1 + x] + add;
    }
  }
  const image = { w, h, at: (x, y) => { const i = Math.floor(y) * stride + Math.floor(x) * channels; return [px[i], px[i + 1], px[i + 2]]; } };
  image.has = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  return image;
}
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const quantile = (list, q) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const median = (list) => quantile(list, 0.5);

// The current frame without overlays. step 0 draws the present state once.
async function shot(page) {
  await page.evaluate((ids) => {
    if (!document.getElementById("t-mask")) {
      const style = document.createElement("style");
      style.id = "t-mask"; style.textContent = `${ids.join(",")}{visibility:hidden!important}${ids.map((i) => i + " *").join(",")}{visibility:hidden!important}`;
      document.head.append(style);
    }
    window.__t.step(0);
  }, OVERLAYS);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  return decode(await page.screenshot());
}
// Colours at floor points, each averaged over one 2x2 scene pixel neighbourhood.
function colours(image, points) {
  const out = [];
  for (const p of points) {
    if (!image.has(p.sx - 2, p.sy - 2) || !image.has(p.sx + 2, p.sy + 2)) continue;
    const near = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => image.at(p.sx + a, p.sy + b));
    out.push([0, 1, 2].map((k) => mean(near.map((c) => c[k]))));
  }
  return out;
}

module.exports = { ROOT, PAGE, FULL, DESKTOP, PHONE, TEXTS, OVERLAYS, open, close, shot, decode, colours, luma, mean, median, quantile };
