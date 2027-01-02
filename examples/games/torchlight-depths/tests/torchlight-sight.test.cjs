// Torchlight Depths: open door leaves, walls and props never hide a fight
// (S8 for doors, S59). The contract does not say where a leaf is drawn, so the
// tests find the places a leaf hides by comparing one spot with the door shut
// and open: what is hidden only when it is open is hidden by a leaf. That also
// proves the page reports leaves at all. The cut itself needs some steps, so a
// state read right after `place` or `spawn` still shows the leaf standing.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { open, close, shot } = require("./helpers/game.cjs");
after(close);
const T = { timeout: 280000 };

const helpers = () => {
  const t = window.__t, S = (window.__sight = {});
  S.near = (d, reach, grid, map, r) => {
    const out = [], n = Math.floor(reach / grid);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const p = { x: d.x + i * grid, z: d.z + j * grid };
      if (Math.hypot(i, j) * grid <= reach && t.onFloor(p, map) && t.clear(p.x, p.z, r, map)) out.push(p);
    }
    return out;
  };
  // The two sides a door can be walked up to from, as unit directions.
  S.sides = (d, map) => {
    const s = map.solids.find((o) => /door/i.test(o.kind) && Math.hypot(o.x - d.x, o.z - d.z) < 0.5);
    return s.w < s.d ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
  };
  S.doors = (depth) => { t.fresh({ seed: 1, depth, empty: true }); const map = t.act("map"); return map.doors.flatMap((d) => S.sides(d, map).map((side) => ({ depth, id: d.id, side }))); };
  // A fresh empty depth in which the hero has walked up to one door and opened it.
  S.opened = ({ depth, id, side }, shut = false) => {
    t.fresh({ seed: 1, depth, empty: true, player: true });
    const d = t.act("map").doors.find((o) => o.id === id);
    if (shut) return d;
    t.act("set", { hasKey: true });
    t.placeNear(d.x + side[0] * 2.3, d.z + side[1] * 2.3, t.act("map"));
    for (let i = 0; i < 40 && !t.act("map").doors.find((o) => o.id === id).open; i++) { const h = t.st().hero; t.steer(d.x - h.x, d.z - h.z); t.step(0.05); }
    t.idle(); t.step(1);
    const now = t.act("map").doors.find((o) => o.id === id);
    if (!now.open) throw new Error(`test setup: walking up to door ${id} of depth ${depth} did not open it`);
    return now;
  };
  // Spots behind a leaf for a skeleton, each with a free hero spot 1.2 m away.
  S.stage = (limit) => {
    const out = [];
    for (const way of S.doors(2)) {
      S.opened(way, true); const shutMap = t.act("map");
      const d = S.opened(way), map = t.act("map"), hero = t.st().hero; let mine = 0;
      for (const p of S.near(d, 1.5, 0.5, map, 0.4)) {
        if (mine >= limit) break;
        const spots = [...Array(16).keys()].map((i) => ({ x: p.x + 1.2 * Math.sin((i * Math.PI) / 8), z: p.z + 1.2 * Math.cos((i * Math.PI) / 8) }))
          .filter((q) => t.onFloor(q, map) && t.clear(q.x, q.z, hero.radius + 0.02, map) && t.sees(q, p, map));
        if (!spots.length) continue;
        const look = (shut) => { // nobody is near him and no time passes, so nothing is cut for him
          S.opened(way, shut); const far = t.act("map").rooms.map((r) => t.nearClear(r.x, r.z)).filter(Boolean).sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z))[0];
          t.act("place", { ...far, facing: 0 }); t.stand(0.5);
          const id = t.act("spawn", { kind: "skeleton", ...p, facing: 0 }), m = t.monster(id);
          if (typeof m.occluded !== "boolean") throw new Error(`a monster's occluded is ${m.occluded}, the contract says true or false`);
          return m.occluded;
        };
        if (!look(false) || !t.clear(p.x, p.z, 0.05, shutMap) || look(true)) continue;
        // Best a hero who is in clear view himself: then only the skeleton asks for the cut.
        S.opened(way); let q = spots.find((c) => { t.act("place", { ...c, facing: 0 }); return !t.st().view.heroOccluded; });
        out.push({ way, p, q: q || spots[0], clear: !!q }); mine++;
      }
    }
    return out;
  };
  S.begin = ({ way, p, q }) => {
    S.opened(way);
    t.act("place", { ...q, facing: t.facing(p.x - q.x, p.z - q.z) }); t.idle();
    return t.act("spawn", { kind: "skeleton", ...p, facing: t.facing(q.x - p.x, q.z - p.z) });
  };
};
const ready = async (options) => { const page = await open(options); await page.evaluate(helpers); await page.evaluate(() => void window.__t.calibrate()); return page; };

test("S8 no open door leaf hides the hero", T, async (t) => {
  const page = await ready();
  const got = await page.evaluate(() => {
    const k = window.__t, S = window.__sight, out = { doors: 0, spots: 0, behindLeaf: 0, hidden: [] };
    for (let depth = 1; depth <= 4; depth++) for (const way of S.doors(depth)) {
      const r = k.st().hero.radius, put = (p) => { k.act("place", { ...p, facing: 0 }); return k.st().view.heroOccluded; };
      S.opened(way, true); // the same spots with the door still shut; no time passes
      const d0 = k.act("map").doors.find((d) => d.id === way.id), shutMap = k.act("map");
      const shut = new Map(S.near(d0, 1.5, 0.5, shutMap, r).map((p) => [`${p.x},${p.z}`, put(p)]));
      const d = S.opened(way); out.doors++;
      for (const p of S.near(d, 1.5, 0.5, k.act("map"), r)) {
        k.stand(0.5); // whatever the last spot had cut is settling again
        if (put(p) && shut.get(`${p.x},${p.z}`) === false) out.behindLeaf++;
        k.stand(0.5); out.spots++;
        if (k.st().view.heroOccluded) out.hidden.push(`depth ${depth}, door ${way.id} opened from ${way.side}: hero at ${(p.x - d.x).toFixed(1)}, ${(p.z - d.z).toFixed(1)} from its centre`);
      }
    }
    return out;
  });
  t.diagnostic(`${got.doors} openings, ${got.spots} spots, ${got.behindLeaf} of them behind a standing leaf`);
  assert.ok(got.doors >= 16 && got.spots >= 100, `tried ${got.doors} openings and ${got.spots} spots`);
  assert.ok(got.behindLeaf > 0, `heroOccluded never counts an open door leaf: ${got.spots} spots round ${got.doors} openings, none reported as hidden while the leaf still stands`);
  assert.deepEqual(got.hidden, []);
});

// Found once, without drawing, and used by both tests of a staged fight.
let places;
const staged = () => (places ??= ready().then((page) => page.evaluate(() => window.__sight.stage(2))));

test("S59 a skeleton behind an open door leaf is in view while he winds up and strikes", T, async (t) => {
  const list = await staged(), page = await ready();
  const fights = await page.evaluate((found) => {
    const k = window.__t, S = window.__sight;
    return found.map((f) => {
      const id = S.begin(f), out = { where: `door ${f.way.id} opened from ${f.way.side}, skeleton at ${f.p.x.toFixed(1)}, ${f.p.z.toFixed(1)}`, clear: f.clear, struck: false, hiddenFor: 0 };
      let since = null;
      k.stand(8, (s) => {
        k.act("set", { health: s.hero.maxHealth });
        const m = s.monsters.find((o) => o.id === id);
        if (m.action === "windup") since ??= s.time;
        else if (m.action === "strike") out.struck = true;
        else if (out.struck) return true;
        else since = null;
        if (since !== null && s.time - since >= 0.25 && m.occluded) out.hiddenFor += k.DT;
      });
      return out;
    });
  }, list);
  t.diagnostic(`${fights.length} fights behind a leaf, ${fights.filter((f) => f.clear).length} with the hero himself in clear view`);
  assert.ok(fights.length >= 2 && fights.some((f) => f.clear), `found only ${fights.length} places behind a leaf: ${JSON.stringify(fights)}`);
  assert.deepEqual(fights.filter((f) => !f.struck).map((f) => f.where), [], "every skeleton strikes within 8 s");
  assert.deepEqual(fights.filter((f) => f.hiddenFor > 0).map((f) => `${f.where}: hidden for ${f.hiddenFor.toFixed(2)} s`), []);
});

test("S59 in the demo no fighting monster near the hero stays hidden for more than 0.25 s", T, async (t) => {
  const page = await ready();
  const runs = await page.evaluate((seeds) => seeds.map((seed) => {
    const k = window.__t, out = { seed, seen: 0, longest: 0, at: null }; k.fresh({ seed });
    const hitAt = new Map(), hidden = new Map(); let run = seed, depth = 1, from = 0, near = false, left = 120;
    while (left > 0) { // every step during a fight, otherwise 20 times a second
      const STEP = near ? k.DT : 0.05, s = k.step(STEP); left -= STEP; near = false;
      if (s.seed !== run || s.depth !== depth) { if (s.seed !== run) from = 0; run = s.seed; depth = s.depth; hitAt.clear(); hidden.clear(); }
      for (const e of k.events(from)) if (e.type === "hit") hitAt.set(e.targetId, e.t);
      from = s.time;
      if (s.phase !== "play") continue;
      for (const m of s.monsters) {
        const fights = m.health > 0 && Math.hypot(m.x - s.hero.x, m.z - s.hero.z) <= 3 && (m.action === "windup" || m.action === "strike" || s.time - (hitAt.get(m.id) ?? -9) <= 1);
        if (fights) { near = true; out.seen += STEP; if (typeof m.occluded !== "boolean") throw new Error(`a monster's occluded is ${m.occluded}, the contract says true or false`); }
        const time = fights && m.occluded ? (hidden.get(m.id) || 0) + STEP : 0; hidden.set(m.id, time);
        if (time > out.longest) { out.longest = time; out.at = { depth, time: +s.time.toFixed(2), kind: m.kind, action: m.action }; }
      }
    }
    return out;
  }), [1, 2, 3, 4, 5]);
  const show = (r) => `seed ${r.seed}: ${r.seen.toFixed(0)} s of fighting watched, longest hidden ${r.longest.toFixed(2)} s ${JSON.stringify(r.at)}`;
  t.diagnostic(runs.map(show).join("; "));
  assert.deepEqual(runs.filter((r) => r.seen < 10).map(show), [], "every run holds fights");
  assert.deepEqual(runs.filter((r) => r.longest > 0.25 + 1e-6).map(show), []);
});

// What state() says must also be drawn: the picture of the skeleton's place
// with the leaf standing, and again once he winds up, must differ there.
test("S59 the leaf is cut in the picture, not only in the report", T, async (t) => {
  const fight = (await staged()).find((f) => f.clear), page = await ready({ pixels: true });
  assert.ok(fight, "no leaf hides a skeleton at depth 2");
  const box = (id) => page.evaluate((i) => {
    const k = window.__t, m = k.monster(i), a = k.act("project", { x: m.x, y: 0.2, z: m.z }), b = k.act("project", { x: m.x, y: 1.5, z: m.z }), w = Math.abs(a.y - b.y) * 0.22;
    return { x0: a.x - w, x1: a.x + w, y0: b.y, y1: a.y };
  }, id);
  const changed = (one, two, b) => { let n = 0, all = 0;
    for (let x = b.x0; x < b.x1; x += 2) for (let y = b.y0; y < b.y1; y += 2) { const p = one.at(x, y), q = two.at(x, y); all++; if (Math.max(...p.map((v, i) => Math.abs(v - q[i]))) > 30) n++; }
    return n / all; };
  const id = await page.evaluate((f) => window.__sight.begin(f), fight);
  const standing = await shot(page), b = await box(id);
  const struck = await page.evaluate((i) => { const k = window.__t; let since = null;
    return k.stand(8, (s) => { k.act("set", { health: s.hero.maxHealth }); const m = s.monsters.find((o) => o.id === i); if (m.action === "windup") since ??= s.time; else since = null; return since !== null && s.time - since >= 0.3; }).monsters.find((o) => o.id === i); }, id);
  assert.equal(struck.action, "windup", "the skeleton winds up within 8 s");
  const open0 = await shot(page), b2 = await box(id), share = changed(standing, open0, b);
  t.diagnostic(`${(share * 100).toFixed(0)} % of the skeleton's place changed when the leaf went down; he moved ${Math.hypot(b2.x0 - b.x0, b2.y0 - b.y0).toFixed(0)} px`);
  assert.ok(share >= 0.4, `only ${(share * 100).toFixed(0)} % of the picture changed where the leaf stood before the skeleton`);
});
