// Torchlight Depths: the demo hero neither spins on the spot nor fights the air
// (S60, S61), over seeds 1-10.
//
// Both rules are checked in the real page and on the same game code in Node
// (src/core, which torchlight-static proves to be what the page is built from).
// Chrome and Node round sin and cos differently in the last digit, so a seed
// plays out differently in each: two samples of the same hero. The Node sample
// always runs the spec's 10 min per seed. The gate runs of the page are shorter
// (S60 2 min, S61 4 min per seed); TORCHLIGHT_FULL=1 runs its 10.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { open, close, FULL, ROOT } = require("./helpers/game.cjs");
after(close);
const T = { timeout: FULL ? 3600000 : 280000 };
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// The two measures, self-contained so the page can run them as well.
const meters = () => ({
  // Largest net turn, in full turns, within any span of up to 2 s that stays
  // within 1 m. Call `see` once per step, `skip` when a step does not count.
  spin() {
    let trail = [], turned = 0, last = null; const most = { turns: 0, at: null, steps: 0 };
    return { most, skip() { trail = []; last = null; }, see(x, z, facing, at) {
      if (last !== null) { turned += Math.atan2(Math.sin(facing - last), Math.cos(facing - last)); most.steps++; }
      last = facing; trail.push({ x, z, turned }); if (trail.length > 121) trail.shift();
      for (let i = trail.length - 1; i >= 0 && Math.hypot(trail[i].x - x, trail[i].z - z) <= 1; i--) {
        const turns = Math.abs(turned - trail[i].turned) / (2 * Math.PI);
        if (turns > most.turns) { most.turns = turns; most.at = at; }
      }
    } };
  },
  // Longest row of swings that touched nothing. A swing is judged when the next
  // one starts or the run ends, because its hit is logged after it.
  misses() {
    let row = 0, pending = null; const most = { row: 0, at: null, swings: 0 };
    const judge = () => { if (pending && ++row > most.row) { most.row = row; most.at = pending; } pending = null; };
    return { most, judge, read(e) {
      if (e.type === "run_start") { judge(); row = 0; }
      else if (e.type === "swing") { judge(); most.swings++; pending = `${e.t.toFixed(1)} s`; }
      else if (/^(hit|blocked|torch_recoil)$/.test(e.type) && e.sourceId === "hero") { row = 0; pending = null; }
    } };
  },
});

const noSpin = (t, all) => {
  const show = (r) => `seed ${r.seed}: ${r.turns.toFixed(2)} turns at ${r.at}, ${(r.steps / 60).toFixed(0)} s without a foe`;
  t.diagnostic(all.map(show).join("; "));
  assert.ok(all.every((r) => r.turns > 0), "the hero turns while nobody is near");
  assert.deepEqual(all.filter((r) => r.turns > 1).map(show), []);
};
const noAir = (t, all) => {
  const show = (r) => `seed ${r.seed}: ${r.row} of ${r.swings} swings in a row touched nothing, the last at ${r.at}`;
  t.diagnostic(all.map(show).join("; "));
  assert.ok(all.every((r) => r.swings >= 100), "every run holds sword fights");
  assert.deepEqual(all.filter((r) => r.row > 3).map(show), []);
};

let page;
const run = async (fn, arg) => {
  if (!page) { page = await open(); await page.evaluate(`window.__meters = (${meters})()`); }
  return page.evaluate(fn, arg);
};
test("S60 with no foe near, the hero turns at most once round within 2 s on one spot", T, async (t) => noSpin(t, await run(([seeds, seconds]) => seeds.map((seed) => {
  const k = window.__t, spin = window.__meters.spin(); let prev = k.fresh({ seed }), calm = false;
  for (let left = seconds; left > 0;) { // single steps while calm; a fight is passed over quickly
    const by = calm ? k.DT : 0.1, s = k.step(by), h = s.hero; left -= by;
    calm = s.phase === "play" && !s.monsters.some((m) => m.health > 0 && m.noticed && Math.hypot(m.x - h.x, m.z - h.z) <= 12);
    if (!calm || s.seed !== prev.seed || s.depth !== prev.depth) spin.skip();
    if (calm) spin.see(h.x, h.z, h.facing, `${s.time.toFixed(1)} s, depth ${s.depth}, goal ${s.ai.goal.kind}`);
    prev = s;
  }
  return { seed, ...spin.most };
}), [SEEDS, FULL ? 600 : 120])));

test("S61 the hero never swings more than three times in a row at nothing", T, async (t) => noAir(t, await run(([seeds, seconds]) => seeds.map((seed) => {
  const k = window.__t, air = window.__meters.misses(); let prev = k.fresh({ seed });
  for (let i = 0; i < seconds; i++) { const s = k.step(1); k.events(s.seed === prev.seed ? prev.time + 1e-9 : 0).forEach(air.read); prev = s; }
  air.judge(); return { seed, ...air.most };
}), [SEEDS, FULL ? 600 : 240])));

let sample;
const inNode = () => (sample ??= (async () => {
  const load = (file) => import(pathToFileURL(path.join(ROOT, "src/core", file)).href);
  const [{ Sim }, { Pilot }] = [await load("sim.js"), await load("pilot.js")];
  return SEEDS.map((seed) => {
    const sim = new Sim(); sim.restart({ seed }); const pilot = new Pilot(sim), spin = meters().spin(), air = meters().misses();
    let log = null, read = 0, run = seed, depth = 1;
    for (let i = 0; i < 36000; i++) {
      pilot.watch(); sim.step(pilot.think()); pilot.watch();
      if (log !== sim.events) { log = sim.events; read = 0; }
      for (; read < log.length; read++) air.read(log[read]);
      const h = sim.hero, calm = sim.phase === "play" && !sim.monsters.some((m) => m.health > 0 && m.noticed && Math.hypot(m.x - h.x, m.z - h.z) <= 12);
      if (!calm || sim.seed !== run || sim.depth !== depth) { spin.skip(); run = sim.seed; depth = sim.depth; }
      if (calm) spin.see(h.x, h.z, h.facing, `${sim.time.toFixed(1)} s, depth ${depth}, goal ${pilot.goal?.kind}`);
    }
    air.judge(); return { seed, spin: spin.most, air: air.most };
  });
})());
test("S60 the same holds for 10 min per seed of the game code in Node", T, async (t) => noSpin(t, (await inNode()).map((r) => ({ seed: r.seed, ...r.spin }))));
test("S61 the same holds for 10 min per seed of the game code in Node", T, async (t) => noAir(t, (await inNode()).map((r) => ({ seed: r.seed, ...r.air }))));
