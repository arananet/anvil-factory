// Torchlight Depths: the self-playing demo over time.
// Gate runs are shorter than the spec; TORCHLIGHT_FULL=1 runs S23, S39, S40,
// S41, S44 and S46 at the spec's durations and prints the figures for E4.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { open, close, FULL } = require("./helpers/game.cjs");
after(close);
const T = { timeout: FULL ? 7200000 : 280000 };
const SEEDS = [1, 2, 3, 4, 5];
const MINUTES = FULL ? 10 : 0.75;
let page;
const run = async (fn, arg) => (page ??= await open()).evaluate(fn, arg);

// One attract run per seed, checked at every simulation step, shared read-only.
let soaks;
const soaked = () => (soaks ??= (async () => {
  const out = [];
  for (const seed of SEEDS) out.push(await run((a) => window.__t.soak(a), { seed, seconds: MINUTES * 60 }));
  return out;
})());
const each = async (t, ok, show) => {
  const all = await soaked();
  t.diagnostic(all.map((r) => `seed ${r.seed}: ${show(r)}`).join("; "));
  assert.deepEqual(all.filter((r) => !ok(r)).map((r) => `seed ${r.seed}: ${show(r)}`), []);
};

test("S4 depth 4 stays inside the rendering and processor budget", T, async (t) => {
  const big = await open({ viewport: { width: 1920, height: 1080 } });
  const views = await big.evaluate(() => { const k = window.__t, out = []; k.fresh({ seed: 1, depth: 4 }); for (let i = 0; i < 12; i++) out.push(k.step(5).view); return out; });
  const top = (k) => Math.max(...views.map((v) => v[k]));
  const cdp = await big.context().newCDPSession(big);
  await cdp.send("Performance.enable", { timeDomain: "threadTicks" });
  const cpu = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "ThreadTime").value;
  await big.evaluate(() => { window.__t.fresh({ seed: 1, depth: 4 }); });
  const before = await cpu(); await big.evaluate(() => { window.__t.step(60); }); const used = (await cpu()) - before;
  t.diagnostic(`shadow lights ${top("shadowLights")}, draw calls ${top("drawCalls")}, triangles ${top("triangles")}, 60 s stepped in ${used.toFixed(1)} s of processor time; 60 fps itself is not measured here`);
  assert.ok(top("shadowLights") >= 1 && top("shadowLights") <= 2, `${top("shadowLights")} shadow lights`);
  assert.ok(top("drawCalls") > 0 && top("drawCalls") <= 1500, `${top("drawCalls")} draw calls`);
  assert.ok(top("triangles") > 0 && top("triangles") <= 1500000, `${top("triangles")} triangles`);
  assert.ok(used > 0 && used < 15, `60 s of play took ${used.toFixed(1)} s`);
  await big.context().close();
});

test("S6 the camera keeps its angle and pans smoothly", T, (t) => each(t, (r) =>
  r.camera.el[0] >= 30 && r.camera.el[1] <= 45 && r.camera.yaw[0] >= 40 && r.camera.yaw[1] <= 50 && r.camera.fov <= 25 && r.pan.by < 0.02,
(r) => `elevation ${r.camera.el}, yaw ${r.camera.yaw}, fov ${r.camera.fov}, largest pan ${(r.pan.by * 100).toFixed(2)} % at ${r.pan.t} s`));

test("S23 no body enters a solid or another body at any step", T, (t) => each(t, (r) => r.solid.by <= 0.05 && r.body.by <= 0.1,
  (r) => `solid ${r.solid.by.toFixed(3)} (${r.solid.who} in ${r.solid.what} at ${r.solid.t}), bodies ${r.body.by.toFixed(3)} (${r.body.who}, ${r.body.what} at ${r.body.t})`));

test("S41 the demo hero never moves faster than a rolling player", T, async (t) => {
  const roll = await run(() => {
    const k = window.__t; k.duel(); let top = 0, p = k.st().hero;
    k.steer(1, 0, { dodge: true });
    for (let i = 0; i < 40; i++) { const h = k.frame().hero; top = Math.max(top, Math.hypot(h.x - p.x, h.z - p.z)); p = h; }
    return top;
  });
  assert.ok(roll > 0, "the player can roll");
  // Knockback may be quicker than a roll, never several times so.
  await each(t, (r) => r.step.by <= roll * 2, (r) => `${r.step.by.toFixed(3)} m in one step at ${r.step.t} s (${r.step.action}); a roll covers ${roll.toFixed(3)}`);
});

test("S44 the hero is never stuck, reversing or torn between two goals", T, (t) => each(t, (r) => r.stall <= 7 && r.longest <= 7 && r.flips <= 4 && !r.pingpong,
  (r) => `longest without progress ${r.stall.toFixed(1)} s (reported) and ${r.longest.toFixed(1)} s (observed), ${r.flips} reversals in 2 s, goals ${JSON.stringify(r.pingpong)}`));

test("S46 a fight is on screen most of the time", T, (t) => each(t, (r) => r.play > 20 && r.engaged / r.play >= 0.6 && r.alone <= 8,
  (r) => `engaged ${((100 * r.engaged) / r.play).toFixed(0)} % of ${r.play.toFixed(0)} s, longest without a monster ${r.alone.toFixed(1)} s`));

test("S40 every monster that dies counts as slain, whoever killed it", T, (t) => each(t, (r) => !r.miscount && r.end.slain > 0,
  (r) => `${r.end.slain} slain at the end, first mismatch ${JSON.stringify(r.miscount)}`));

test("S38 depth 1 shows every core mechanic within 70 s", T, async () => {
  const wanted = ["hit", "kill", "hero_hurt", "dodge", "torch_recoil", "chest_open", "coin", "potion_drunk", "key_found", "door_unlocked", "upgrade", "descend", "stroke 1", "stroke 2", "stroke 3"];
  const missing = await run(([seeds, want]) => seeds.map((seed) => {
    const t = window.__t; t.fresh({ seed });
    for (let i = 0; i < 70; i++) t.step(1);
    const seen = new Set(t.events().filter((e) => e.t <= 70).map((e) => (e.type === "swing" ? `stroke ${e.comboStep}` : e.type)));
    return { seed, missing: want.filter((w) => !seen.has(w)) };
  }), [SEEDS, wanted]);
  assert.deepEqual(missing.filter((m) => m.missing.length), []);
});

// Runs attract mode in 1 s steps and returns what happened to each run.
const career = (seed, minutes) => run(([first, total]) => {
  const t = window.__t, out = { seed: first, floors: [], runs: [], deaths: [] }; t.fresh({ seed: first });
  let prev = t.st(), entered = 0, ups = 0, deepest = 1, card = null; const shown = document.querySelector("#death-card");
  for (let i = 0; i < total * 60 * 4; i++) {
    const s = t.step(0.25);
    if (s.seed !== prev.seed) { out.runs.push({ deepest, ups }); ups = 0; deepest = 1; entered = s.time;
      if (card) { out.deaths.push({ ...card, next: { depth: s.depth, slain: s.slain, full: s.hero.health === s.hero.maxHealth, newSeed: s.seed !== card.seed } }); card = null; } }
    else if (s.depth !== prev.depth) { out.floors.push({ depth: prev.depth, seconds: s.time - entered }); entered = s.time; }
    if (s.phase === "dead") card = { seed: s.seed, depth: s.depth, slain: s.slain, stood: (card ? card.stood : 0) + 0.25, text: shown.checkVisibility({ opacityProperty: true }) ? shown.innerText : card?.text || "" };
    ups += t.events(s.time - 0.25 + 1e-6).filter((e) => e.type === "upgrade").length; deepest = Math.max(deepest, s.depth); prev = s;
  }
  out.runs.push({ deepest, ups }); return out;
}, [seed, minutes]);

let careers;
const careersRun = () => (careers ??= (async () => { const out = []; for (const s of FULL ? SEEDS : [1, 2]) out.push(await career(s, FULL ? 30 : 4)); return out; })());

test("S39 the descent keeps moving and the hero buys upgrades", T, async (t) => {
  const all = await careersRun(), floors = all.flatMap((c) => c.floors), later = floors.filter((f) => f.depth >= 2).map((f) => f.seconds).sort((a, b) => a - b);
  t.diagnostic(`seconds per depth: ${floors.map((f) => `${f.depth}:${f.seconds.toFixed(0)}`).join(" ")}; first runs: ${all.map((c) => `depth ${c.runs[0].deepest}, ${c.runs[0].ups} upgrades`).join("; ")}`);
  assert.ok(later.length, "at least one depth from 2 on is completed");
  assert.deepEqual(floors.filter((f) => f.seconds > 180), [], "no depth takes longer than 180 s");
  const reached = all.filter((c) => c.runs[0].deepest >= 3);
  assert.ok(reached.length >= (FULL ? 4 : 1), `${reached.length} of ${all.length} first runs reach depth 3`);
  assert.deepEqual(reached.filter((c) => c.runs[0].ups < 2).map((c) => c.seed), [], "two upgrades by depth 3");
  const middle = later[Math.floor(later.length / 2)];
  if (FULL) assert.ok(middle >= 60 && middle <= 120, `the median depth takes ${middle.toFixed(0)} s`);
});

const checkCard = (d) => {
  const shown = (d.text.match(/\d+/g) || []).map(Number);
  assert.ok(shown.includes(d.depth) && shown.includes(d.slain), `card "${d.text}" for depth ${d.depth}, slain ${d.slain}`);
  assert.ok(Math.abs(d.stood - 4) <= 0.5, `the card stood ${d.stood} s`);
  assert.deepEqual(d.next, { depth: 1, slain: 0, full: true, newSeed: true });
};
test("S40 after a death the card shows and a new run starts by itself", T, async () => {
  const death = await run(() => { // weakened with the setup helper; the death itself happens in play
    const t = window.__t, shown = document.querySelector("#death-card"); t.fresh({ seed: 1, depth: 4 }); let card = null, s;
    for (let i = 0; i < 480; i++) {
      s = t.step(0.25);
      if (s.phase === "play" && !card) t.act("set", { health: 1, potions: 0 });
      if (s.phase === "dead") card = { seed: s.seed, depth: s.depth, slain: s.slain, stood: (card ? card.stood : 0) + 0.25, text: shown.innerText };
      else if (card) return { ...card, next: { depth: s.depth, slain: s.slain, full: s.hero.health === s.hero.maxHealth, newSeed: s.seed !== card.seed }, mode: s.mode };
    }
    return null;
  });
  assert.ok(death, "a hero kept at 1 health dies within 120 s at depth 4");
  assert.equal(death.mode, "attract"); checkCard(death);
});
test("S40 a hero left alone for 30 min dies in play at least once", { ...T, skip: !FULL && "30 min per seed: TORCHLIGHT_FULL=1" }, async () => {
  for (const c of await careersRun()) { assert.ok(c.deaths.length >= 1, `seed ${c.seed} never died`); c.deaths.forEach(checkCard); }
});

test("S41 replaying the demo's inputs as a player gives the same run", T, async () => {
  const [demo, again] = await run(() => {
    const t = window.__t, pick = (s) => ({ x: s.hero.x, z: s.hero.z, health: s.hero.health, gold: s.gold, slain: s.slain, depth: s.depth });
    t.fresh({ seed: 6 }); const a = t.step(60), inputs = t.act("inputs");
    if (!inputs.some((i) => i.x || i.z) || !inputs.some((i) => i.attack)) throw new Error("the demo logs no movement or attack input");
    return [pick(a), pick(t.act("replay", { seed: 6, inputs }))];
  });
  assert.deepEqual(again, demo);
});

test("S42 the hero walks around walls to a goal in another room", T, async () => {
  const got = await run(() => {
    const t = window.__t; let goal = null;
    for (let seed = 1; seed <= 10 && !goal; seed++) { // a room whose straight line from the start is blocked
      t.fresh({ seed, empty: true }); const map = t.act("map"), h = t.st().hero;
      for (const r of map.rooms.filter((q) => q.role === "normal")) for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const p = t.nearClear(r.x + u * (r.w / 2 - 1.5), r.z + v * (r.d / 2 - 1.5), map); let blocked = false;
        for (let k = 0; p && k <= 200; k++) if (!t.clear(h.x + ((p.x - h.x) * k) / 200, h.z + ((p.z - h.z) * k) / 200, 0.05, map, 0)) blocked = true;
        if (blocked && Math.hypot(p.x - h.x, p.z - h.z) > 5) goal ??= p;
      }
    }
    if (!goal) return { blocked: false };
    t.act("setGoal", { kind: "explore", ...goal }); let worst = -1, near = 99;
    for (let i = 0; i < 900 && near > 1.5; i++) { const s = t.step(0.1); near = Math.min(near, Math.hypot(s.hero.x - goal.x, s.hero.z - goal.z)); worst = Math.max(worst, t.overlap(s, t.act("map")).solid.by); }
    return { near, worst, blocked: true };
  });
  assert.ok(got.blocked, "a wall lies between hero and goal");
  assert.ok(got.near <= 1.5 && got.worst <= 0.05, JSON.stringify(got));
});

test("S42 one depth shows every kind of goal", T, async () => {
  const kinds = await run(() => {
    const t = window.__t, seen = new Set(); t.fresh({ seed: 1 });
    for (let i = 0; i < 1200 && t.st().depth === 1; i++) { const g = t.step(0.1).ai.goal; if (g) seen.add(g.kind); }
    return [...seen];
  });
  const want = { fighting: /fight|attack|monster/i, chest: /chest/i, key: /key/i, door: /door|unlock/i, shrine: /shrine|upgrade/i, stairs: /stair|descend/i };
  assert.deepEqual(Object.keys(want).filter((k) => !kinds.some((g) => want[k].test(g))), [], `goal kinds seen: ${kinds}`);
});

test("S43 the watchdog drops an unreachable goal after 6 s", T, async () => {
  const got = await run(() => {
    const t = window.__t; t.fresh({ seed: 1, empty: true }); t.step(1);
    const map = t.act("map"), x = Math.max(...map.rooms.map((r) => r.x + r.w / 2)) + 40;
    t.act("setGoal", { kind: "explore", x, z: map.rooms[0].z });
    let prev = t.st(); const from = prev.time;
    for (let i = 0; i < 1200; i++) {
      const s = t.frame(), dog = t.events(from).find((e) => e.type === "watchdog");
      if (dog) { const at = { x: s.hero.x, z: s.hero.z }, next = t.step(0.2).ai.goal, n = t.step(5); return { waited: dog.t - prev.ai.lastProgressAt, count: s.ai.watchdogCount, changed: next.x !== x, moved: Math.hypot(n.hero.x - at.x, n.hero.z - at.z), progress: n.ai.lastProgressAt > dog.t }; }
      prev = s;
    }
    return null;
  });
  assert.ok(got, "no watchdog event within 20 s");
  assert.ok(got.waited >= 5.98 && got.waited <= 6.52, `the watchdog waited ${got.waited.toFixed(2)} s`);
  assert.ok(got.count >= 1 && got.changed && got.progress && got.moved > 0.5, JSON.stringify(got));
});

test("S45 a seed repeats exactly, and seeds and minutes differ", T, async () => {
  const [a, b, c] = await run(() => [7, 7, 8].map((seed) => { const t = window.__t; t.fresh({ seed }); return t.record(180); }));
  const until = (log, from, to) => log.filter((e) => e.clock >= from && e.clock < to);
  assert.ok(until(a, 0, 120).length > 50, "the log holds the run");
  assert.deepEqual(until(a, 0, 120), until(b, 0, 120));
  const order = (log) => log.map((e) => e.type).join();
  assert.notEqual(order(until(a, 0, 120)), order(until(c, 0, 120)), "seeds 7 and 8 play alike");
  assert.notEqual(order(until(a, 60, 120)), order(until(a, 120, 180)), "minutes 2 and 3 play alike");
});
