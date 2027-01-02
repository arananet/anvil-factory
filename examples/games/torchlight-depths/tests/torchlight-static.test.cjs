// Torchlight Depths: what the delivered files say. Spec: .openspec/specs/torchlight-depths.md
const { test } = require("node:test");
const { execFileSync } = require("node:child_process");
const os = require("node:os");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PAGE, decode } = require("./helpers/game.cjs");

const html = () => {
  assert.ok(fs.existsSync(PAGE), "public/index.html does not exist yet: the game has not been built");
  return fs.readFileSync(PAGE, "utf8");
};

test("S1 the page references no other file or host", () => {
  const markup = html().replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (s) => s.slice(0, s.indexOf(">") + 1));
  const refs = [...markup.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']|url\(\s*["']?([^"')]+)/gi)].map((m) => m[1] || m[2]);
  assert.deepEqual(refs.filter((r) => !/^(data:|blob:|#)/.test(r)), []);
});

test("S55 no audio file or audio data URI is embedded", () => {
  const found = html().match(/data:audio\/|["'][^"'\s]{1,200}\.(?:mp3|wav|ogg|m4a|flac)["']/gi);
  assert.equal(found, null);
});

test("S56 the README credits the prompt and explains opening, controls and testing", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  for (const [what, pattern] of Object.entries({
    "credit link": /https:\/\/x\.com\/loktar00/, "how to open the game": /public\/index\.html/,
    "move keys": /WASD/i, "arrow keys": /arrow/i, "attack key": /Space/i, "dodge key": /Shift/i, gamepad: /gamepad/i,
    "test command": /npm test/,
  })) assert.match(readme, pattern, `README.md lacks the ${what}`);
});

test("S1 the committed page equals a fresh build, if there is a build step", (t) => {
  html();
  const { scripts } = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  if (!fs.existsSync(path.join(ROOT, "src"))) return t.diagnostic("no src/: the page is written by hand");
  assert.ok(scripts.build, "src/ exists, so package.json needs a build script");
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "torchlight-build-"));
  try {
    fs.cpSync(ROOT, copy, { recursive: true, filter: (f) => ![".git", "runs"].includes(path.relative(ROOT, f)) });
    fs.rmSync(path.join(copy, "public/index.html"));
    execFileSync("npm", ["run", "build"], { cwd: copy, stdio: "pipe" });
    assert.ok(fs.readFileSync(path.join(copy, "public/index.html")).equals(fs.readFileSync(PAGE)), "public/index.html differs from a fresh build");
  } finally { fs.rmSync(copy, { recursive: true, force: true }); }
});

// Run evidence belongs to this order's run, so later orders skip it.
const ours = process.env.ANVIL_WORK_ORDER_ID === "torchlight-depths";
test("S18 S25 the captures the reviewers judge (E1, E2) are filed", { skip: !ours && "evidence of the torchlight-depths run only" }, () => {
  const dir = path.join(ROOT, "runs/torchlight-depths/evidence");
  const shots = fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".png")) : [];
  const sizes = shots.map((f) => { const b = fs.readFileSync(path.join(dir, f)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; });
  const count = (size) => sizes.filter((s) => s === size).length;
  assert.ok(count("1280x720") >= 9, `E1 needs 9 desktop frames (4 themes, boss, shrine, upgraded hero, hero and skeleton behind an open leaf, death card), found ${count("1280x720")}`);
  assert.ok(count("390x844") >= 2, `E1 needs 2 phone frames (fight, HUD), found ${count("390x844")}`);
  const crops = sizes.length - count("1280x720") - count("390x844");
  assert.ok(crops >= 16, `E2 needs 16 crops (4 walk phases, 3 strokes, dodge, 4 monsters lit and unlit), found ${crops}`);
  const broken = shots.filter((f) => { const i = decode(fs.readFileSync(path.join(dir, f))); return new Set([...Array(400).keys()].map((k) => i.at((k * 97) % i.w, (k * 61) % i.h).join())).size < 5; });
  assert.deepEqual(broken, [], "blank captures");
});
