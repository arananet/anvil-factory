// Torchlight Depths: bodies and solids, strokes, dodges, monsters, traps, potions and the shrine.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { open, close, decode, median } = require("./helpers/game.cjs");
after(close);
const T = { timeout: 150000 };
let page;
const run = async (fn, arg) => (page ??= await open()).evaluate(fn, arg);

test("S21 spikes and blades hurt the hero and a skeleton, and spikes warn for 0.4 s", T, async () => {
  const got = await run(() => {
    const t = window.__t, out = {}; t.calibrate();
    for (const kind of ["spikes", "blade"]) {
      let trap;
      for (let n = 0; n < 24 && !trap; n++) { t.fresh({ seed: 1 + (n >> 2), depth: 1 + (n % 4), player: true }); trap = t.act("map").traps.find((k) => k.kind === kind); }
      if (!trap) { out[kind] = "none found"; continue; }
      const live = () => t.act("map").traps.find((k) => k.id === trap.id);
      const hitOn = (id, from) => t.events(from).find((e) => e.type === "trap_hit" && e.targetId === id);
      const p = t.nearClear(trap.x, trap.z, t.act("map"), trap.r);
      // Wait for the trap to rest, then step onto it: the next strike must leave time to react.
      for (let i = 0; i < 600 && live().active; i++) { t.idle(); t.frame(); }
      t.act("set", { health: t.st().hero.maxHealth }); t.act("place", { x: p.x, z: p.z, facing: 0 });
      const from = t.st().time; let hero, lost = 0;
      for (let i = 0; i < 900 && !hero; i++) {
        t.idle(); const before = t.st().hero; t.act("place", { x: p.x, z: p.z, facing: 0 });
        if (before.health <= before.maxHealth / 2) t.act("set", { health: before.maxHealth });
        const h0 = t.st().hero.health, s = t.frame(); hero = hitOn("hero", s.time - 0.02); lost = h0 - s.hero.health;
      }
      // The same plate under fresh skeletons, with the hero out of the way.
      const room = t.act("map").rooms.find((r) => r.role === "start"); let bone;
      t.placeNear(room.x, room.z);
      for (let n = 0; n < 12 && !bone; n++) {
        const id = t.act("spawn", { kind: "skeleton", x: p.x, z: p.z, facing: 0 }), full = t.monster(id).health;
        for (let i = 0; i < 40 && !bone; i++) {
          t.idle(); const s = t.frame(); if (i % 20 === 0) t.act("set", { health: s.hero.maxHealth });
          if (hitOn(id, s.time - 0.02)) { const m = t.monster(id); bone = { lost: full - (m ? m.health : 0) }; }
        }
      }
      out[kind] = { warned: hero ? hero.t - from : null, lost, bone };
    }
    return out;
  });
  for (const kind of ["spikes", "blade"]) {
    const k = got[kind];
    assert.ok(k.warned !== null && k.warned !== undefined && k.lost > 0, `${kind} hurt the hero: ${JSON.stringify(k)}`);
    assert.ok(k.bone && k.bone.lost > 0, `${kind} hurt a skeleton: ${JSON.stringify(k)}`);
  }
  assert.ok(got.spikes.warned >= 0.4, `spikes struck ${got.spikes.warned.toFixed(2)} s after coming to rest`);
});

test("S24 holding into a wall, a locked door, a pillar or a skeleton never gets through", T, async () => {
  const got = await run(() => {
    const t = window.__t, out = []; t.calibrate();
    const push = (what, from, dir, barrier) => {
      for (const dodge of [false, true]) {
        t.act("place", { x: from.x, z: from.z, facing: 0 }); t.idle(); t.frame();
        let solid = -1, body = -1, crossed = false;
        for (let i = 0; i < 120; i++) {
          if (i % 15 === 0) t.steer(dir.x, dir.z, { dodge: dodge && i % 30 === 0 });
          if (i % 30 === 0) t.act("set", { health: t.st().hero.maxHealth, hasKey: false });
          const s = t.frame(), o = t.overlap(s, t.act("map"));
          solid = Math.max(solid, o.solid.by); body = Math.max(body, o.body.by);
          if (barrier && (s.hero.x - barrier.x) * dir.x + (s.hero.z - barrier.z) * dir.z > 0 && Math.abs((s.hero.x - barrier.x) * dir.z - (s.hero.z - barrier.z) * dir.x) < 1) crossed = true;
        }
        out.push({ what: what + (dodge ? " while dodging" : ""), solid, body, crossed });
      }
    };
    t.fresh({ seed: 1, empty: true, player: true });
    const map = t.act("map"), r = t.st().hero.radius, room = map.rooms[0];
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const edge = (x ? room.w : room.d) / 2;
      for (const k of [0.3, -0.3, 0.6, -0.6]) { // off-centre, so doorways are avoided
        const p = { x: room.x + x * (edge - 1) + (z ? k * room.w / 2 : 0), z: room.z + z * (edge - 1) + (x ? k * room.d / 2 : 0) };
        const beyond = { x: room.x + x * (edge + 0.4) + (z ? k * room.w / 2 : 0), z: room.z + z * (edge + 0.4) + (x ? k * room.d / 2 : 0) };
        if (t.clear(p.x, p.z, r, map) && !t.clear(beyond.x, beyond.z, 0.05, map, 0)) { push(`wall ${x},${z}`, p, { x, z }, beyond); break; }
      }
    }
    const door = map.doors.find((d) => d.locked);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = { x: door.x - x * 1.2, z: door.z - z * 1.2 }, b = { x: door.x + x * 1.2, z: door.z + z * 1.2 };
      if (t.clear(a.x, a.z, r, map) && t.clear(b.x, b.z, r, map)) { push("locked door", a, { x, z }, door); break; }
    }
    const pillar = map.solids.find((s) => /pillar|column/i.test(s.kind) && t.nearClear(s.x + 1.6, s.z, map, 0.5));
    if (pillar) { const p = t.nearClear(pillar.x + 1.6, pillar.z, map, 0.5); push("pillar", p, { x: pillar.x - p.x, z: pillar.z - p.z }); }
    const a = t.duel(); t.spawn("skeleton", a.x + 1.4, a.z); push("skeleton", a, { x: 1, z: 0 });
    return out;
  });
  const tried = got.map((g) => g.what).join();
  for (const what of ["wall", "locked door", "pillar", "skeleton"]) assert.ok(tried.includes(what), `${what} was tried; got ${tried}`);
  assert.deepEqual(got.filter((g) => g.solid > 0.05 || g.body > 0.1 || g.crossed), []);
});

test("S26 three presses chain strokes 1, 2, 3; one press gives stroke 1 only", T, async () => {
  const [three, one] = await run(() => [3, 1].map((presses) => {
    const t = window.__t; t.duel(); const from = t.st().time;
    for (let i = 0; i < presses; i++) { t.tap("attack", 2); t.step(0.3 - 2 * t.DT); }
    t.stand(1.5);
    return t.events(from).filter((e) => e.type === "swing").map((e) => e.comboStep);
  }));
  assert.deepEqual(three, [1, 2, 3]); assert.deepEqual(one, [1]);
});

test("S27 a strike misses a rolling hero and hurts a standing one", T, async () => {
  const got = await run(() => {
    const t = window.__t;
    const attempt = (dodgeAt) => {
      const a = t.duel({ seed: 4 }); t.spawn("skeleton", a.x + 1.2, a.z);
      const actions = [], start = t.st(), blows = []; let wind = null;
      for (let i = 0; i < 600; i++) {
        if (i % 60 === 0) t.idle();
        if (i === dodgeAt) t.steer(1, 0, { dodge: true }); // into the skeleton, so only the roll itself can save him
        if (i === dodgeAt + 2) t.idle();
        const s = t.frame(); actions.push(s.hero.action);
        if (wind === null && s.monsters[0].action === "windup") wind = i;
        if (blows.length === 0 && s.monsters[0].action === "strike") blows.push(i);
        const hurt = t.events(s.time - 0.01).find((e) => e.type === "hero_hurt");
        if (hurt) return { hurtAt: i, wind, lost: start.hero.health - s.hero.health, next: [s, t.frame(), t.frame()].map((k) => k.hero.action), actions, blows };
        if (dodgeAt !== undefined && i > dodgeAt + 40) return { hurtAt: null, lost: start.hero.health - s.hero.health, actions, blows };
      }
      return { hurtAt: null, lost: 0, actions, blows };
    };
    const hit = attempt();
    return { hit, rolled: hit.hurtAt === null ? null : attempt(hit.hurtAt - 6) }; // the same seed and steps: the same strike
  });
  assert.ok(got.hit.hurtAt !== null && got.hit.lost > 0, "a standing hero is hurt within 10 s");
  assert.ok(got.hit.next.includes("flinch"), `after the hit: ${got.hit.next}`);
  assert.equal(got.rolled.lost, 0, "no damage during the roll"); assert.ok(got.rolled.blows.length, "the strike happened");
  const roll = got.rolled.actions.filter((a) => a === "dodge").length / 60;
  assert.ok(roll >= 0.28 && roll <= 0.52, `the roll lasts ${roll.toFixed(2)} s`);
});

test("S28 the torch stroke makes a rat and a slime recoil, not a skeleton", T, async () => {
  const got = await run(() => {
    const t = window.__t, a = t.duel(); const at = (deg, d) => [a.x + d * Math.cos((deg * Math.PI) / 180), a.z + d * Math.sin((deg * Math.PI) / 180)];
    t.tap("attack", 2); t.step(0.3 - 2 * t.DT);
    const ids = { rat: t.spawn("rat", ...at(-28, 1.5)), slime: t.spawn("slime", ...at(0, 1.5)), skeleton: t.spawn("skeleton", ...at(38, 1.5)) };
    const from = t.st().time, dist = (id) => { const s = t.st(), m = s.monsters.find((k) => k.id === id) || (id === ids.slime && s.monsters.find((k) => k.kind === "slime")); return m ? Math.hypot(m.x - s.hero.x, m.z - s.hero.z) : null; };
    t.tap("attack", 2);
    let first = null, seen = [];
    for (let i = 0; i < 30 && !first; i++) { t.frame(); seen = t.events(from).filter((e) => e.type === "torch_recoil"); if (seen.length) first = { rat: dist(ids.rat), slime: dist(ids.slime) }; }
    t.step(0.3);
    seen = t.events(from).filter((e) => e.type === "torch_recoil").map((e) => e.targetId);
    return { first, later: { rat: dist(ids.rat), slime: dist(ids.slime) }, hit: Object.keys(ids).filter((k) => seen.includes(ids[k])) };
  });
  assert.deepEqual(got.hit.sort(), ["rat", "slime"]);
  for (const kind of ["rat", "slime"]) assert.ok(got.later[kind] > got.first[kind], `${kind}: ${got.first[kind]} m, then ${got.later[kind]} m`);
});

test("S29 a landed hit freezes, knocks back and shakes briefly", T, async () => {
  const got = await run(() => {
    const t = window.__t, a = t.duel(), id = t.spawn("skeleton", a.x + 1.2, a.z, 1); // its back to the hero
    const from = t.st().time, spot = () => t.act("project", { x: a.x, y: 0, z: a.z });
    t.act("input", { x: 0, z: 0, attack: true, dodge: false });
    let at = null; const victim = [], cam = [];
    for (let i = 0; i < 90; i++) {
      if (i === 2) t.idle();
      const s = t.frame(), m = s.monsters.find((k) => k.id === id);
      if (at === null && t.events(from).some((e) => e.type === "hit" && e.targetId === id)) at = i;
      if (at !== null) { victim.push(m ? [m.x, m.z] : null); cam.push(spot()); }
    }
    return { at, victim, cam, vh: innerHeight, hero: [a.x, a.z] };
  });
  assert.notEqual(got.at, null, "the stroke hits");
  const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), v = got.victim.filter(Boolean);
  const frozen = v.findIndex((p) => gap(p, v[0]) > 0.005);
  assert.ok(frozen >= 2 && frozen <= 7, `the victim stands still for ${frozen} steps of 1/60 s (40-100 ms wanted)`);
  const back = gap(v[Math.min(30, v.length - 1)], got.hero) - gap(v[0], got.hero);
  assert.ok(back >= 0.2, `knockback is ${back.toFixed(2)} m`);
  const jolt = got.cam.slice(2).map((p, i) => Math.hypot(p.x - 2 * got.cam[i + 1].x + got.cam[i].x, p.y - 2 * got.cam[i + 1].y + got.cam[i].y));
  const early = Math.max(...jolt.slice(0, 17)), late = Math.max(...jolt.slice(20, 60));
  assert.ok(early > 0.5 && late < 0.5, `camera jolts: ${early.toFixed(2)} px in the first 300 ms, ${late.toFixed(2)} px after`);
  const rest = got.cam[40], far = Math.max(...got.cam.slice(0, 18).map((p) => Math.hypot(p.x - rest.x, p.y - rest.y)));
  assert.ok(far <= got.vh * 0.02, `the shake moves the picture ${far.toFixed(1)} px`); // 1 % either way, plus the follow
});

test("S30 a kill spills coins that reach the hero within 2 s", T, async () => {
  const got = await run(() => {
    const t = window.__t, a = t.duel(), id = t.spawn("skeleton", a.x + 1.3, a.z), before = t.st().gold;
    const kill = t.slay(id); t.step(Math.max(0, kill.t + 2 - t.st().time));
    return { before, after: t.st().gold, coins: t.events(kill.t).filter((e) => e.type === "coin").length, slain: t.st().slain };
  });
  assert.ok(got.coins >= 1 && got.after > got.before, JSON.stringify(got)); assert.equal(got.slain, 1);
});

test("S31 a skeleton winds up for at least 0.5 s", T, async () => {
  const ups = await run(() => {
    const t = window.__t, a = t.duel(), id = t.spawn("skeleton", a.x + 1.3, a.z), out = []; let n = 0;
    t.stand(14, (s) => {
      t.act("set", { health: s.hero.maxHealth });
      const k = s.monsters.find((m) => m.id === id).action;
      if (k === "windup") n++; else { if (k === "strike") { out.push(n / 60); n = 0; if (out.length === 3) return true; while (t.monster(id).action === "strike") t.frame(); } n = 0; }
    });
    return out;
  });
  assert.ok(ups.length >= 2, `${ups.length} strikes in 14 s`);
  assert.ok(ups.every((u) => u >= 0.49), `windups: ${ups.map((u) => u.toFixed(2))}`);
});

test("S31 skeletons sometimes block from the front and never from behind", T, async () => {
  const got = await run(() => [-1, 1].map((towards) => {
    const t = window.__t, out = { blocked: 0, hit: 0, lost: 0 };
    for (let i = 0; i < 20; i++) {
      const a = t.duel({ seed: 100 + i }), id = t.spawn("skeleton", a.x + 1.2, a.z, towards), full = t.monster(id).health, from = t.st().time;
      t.tap("attack", 2); t.step(0.4);
      const log = t.events(from).filter((e) => e.targetId === id), m = t.monster(id);
      if (log.some((e) => e.type === "blocked")) { out.blocked++; if (!m || m.health < full) out.lost++; }
      else if (log.some((e) => e.type === "hit")) out.hit++;
    }
    return out;
  }));
  const [front, behind] = got;
  assert.equal(front.blocked + front.hit, 20, `every frontal stroke lands or is blocked: ${JSON.stringify(front)}`);
  assert.ok(front.blocked >= 1 && front.blocked < 20, `${front.blocked} of 20 blocked`); assert.equal(front.lost, 0, "a block costs no health");
  assert.deepEqual(behind, { blocked: 0, hit: 20, lost: 0 });
});

test("S32 rats outrun the walking hero and retreat at least 1 m after each bite", T, async () => {
  const got = await run(() => {
    const t = window.__t, a = t.duel({ radius: 3 }), ids = [-1, 0, 1].map((k) => t.spawn("rat", a.x + 2.5, a.z + k * 0.9));
    const track = Object.fromEntries(ids.map((id) => [id, { bites: 0, short: [], far: 0, at: null }])); let fast = 0, prev = t.st();
    t.stand(20, (s) => {
      t.act("set", { health: s.hero.maxHealth });
      const bites = t.events(s.time - 0.01).filter((e) => e.type === "hero_hurt");
      for (const id of ids) {
        const m = s.monsters.find((k) => k.id === id), p = prev.monsters.find((k) => k.id === id), r = track[id], d = Math.hypot(m.x - s.hero.x, m.z - s.hero.z);
        if (p) fast = Math.max(fast, Math.hypot(m.x - p.x, m.z - p.z) * 60);
        r.far = Math.max(r.far, d);
        if (bites.some((e) => e.sourceId === id)) { if (r.at !== null && r.far - r.at < 1) r.short.push(r.far - r.at); r.bites++; r.at = r.far = d; }
      }
      prev = s;
    });
    return { fast, walk: t.calibrate().speed, track: Object.values(track) };
  });
  assert.ok(got.fast > got.walk, `rats reach ${got.fast.toFixed(1)} m/s, the hero walks ${got.walk.toFixed(1)}`);
  assert.ok(got.track.some((r) => r.bites >= 2), `bites: ${got.track.map((r) => r.bites)}`);
  assert.deepEqual(got.track.flatMap((r) => r.short), [], "bites without a retreat of 1 m");
});

test("S33 a struck slime splits in two smaller ones, the smallest does not", T, async () => {
  const got = await run(() => {
    const t = window.__t, sizes = new Set(); t.calibrate();
    for (let seed = 1; seed <= 3; seed++) for (let depth = 1; depth <= 4; depth++) for (const m of t.fresh({ seed, depth }).monsters) if (m.kind === "slime") sizes.add(m.size);
    const strike = (size) => {
      const a = t.duel({ radius: 3 }), id = t.spawn("slime", a.x + 1.2, a.z, -1, size), from = t.st().time;
      for (let i = 0; i < 12; i++) {
        const m = t.monster(id); if (!m) break;
        t.steer(m.x - t.st().hero.x, m.z - t.st().hero.z); t.step(0.05); t.tap("attack", 2);
        for (let k = 0; k < 20; k++) { t.frame(); if (t.events(from).some((e) => e.type === "hit" || e.type === "split")) break; }
        if (t.events(from).some((e) => e.type === "hit")) break;
      }
      const s = t.frame(), kids = s.monsters.filter((m) => m.kind === "slime" && m.health > 0 && m.id !== id);
      return { size, split: t.events(from).filter((e) => e.type === "split").length, struck: t.events(from).some((e) => e.type === "hit"), kids: kids.map((m) => m.size), overlap: t.overlap(s, t.act("map")).solid.by };
    };
    const chain = []; let size = Math.max(...sizes);
    for (let i = 0; i < 6; i++) { const r = strike(size); chain.push(r); if (!r.split) break; size = Math.min(...r.kids); }
    return chain;
  });
  const last = got.pop();
  assert.ok(got.length >= 1, `the largest slime did not split: ${JSON.stringify(last)}`);
  for (const r of got) assert.ok(r.split === 1 && r.kids.length === 2 && r.kids.every((k) => k < r.size) && r.overlap <= 0.05, JSON.stringify(r));
  assert.ok(last.struck && last.split === 0 && last.kids.length === 0, `the smallest: ${JSON.stringify(last)}`);
});

test("S34 a boss uses three attacks, each telegraphed for at least 0.6 s", T, async () => {
  const got = await run(() => {
    const t = window.__t, a = t.duel({ depth: 3, radius: 3 }); t.spawn("boss", a.x + 3, a.z); const seen = [];
    for (let i = 0; i < 180; i++) {
      t.idle(); const s = t.step(0.5); t.act("set", { health: s.hero.maxHealth }); seen.push(...t.events(s.time - 0.5 + 1e-6).filter((e) => e.type === "boss_attack"));
      if (i % 12 === 11) { const b = s.monsters.find((m) => m.kind === "boss"), d = [1.8, 4, 6][((i + 1) / 12) % 3]; const p = t.nearClear(b.x + d, b.z) || t.nearClear(b.x - d, b.z); if (p) t.act("place", { ...p, facing: t.facing(-1, 0) }); }
    }
    return seen.map((e) => ({ attack: e.attack, windup: e.windup }));
  });
  assert.ok(new Set(got.map((e) => e.attack)).size >= 3, `attacks: ${[...new Set(got.map((e) => e.attack))]}`);
  assert.deepEqual(got.filter((e) => !(e.windup >= 0.6)), []);
});

test("S34 the boss bar follows the boss's health and shows only during the fight", T, async () => {
  await run(() => 0); // opens the page
  const bar = page.locator("#boss-bar");
  const read = () => page.evaluate(() => {
    const e = document.querySelector("#boss-bar"), b = window.__t.st().monsters.find((m) => m.kind === "boss" && m.health > 0), a = (k) => e.getAttribute(k);
    return { boss: b && { health: b.health, maxHealth: b.maxHealth, noticed: b.noticed }, role: a("role"), min: a("aria-valuemin"), max: Number(a("aria-valuemax")), now: Number(a("aria-valuenow")), text: e.innerText.trim() };
  });
  // Mid-height colours of the bar; the fill is whatever fills most of it at full health.
  const row = async () => { await page.waitForTimeout(400); const i = decode(await bar.screenshot()); return Array.from({ length: i.w }, (_, x) => i.at(x, i.h >> 1)); };
  await run(() => { window.__t.calibrate(); window.__t.fresh({ seed: 1, depth: 3, player: true }); });
  assert.equal((await read()).boss.noticed, false, "the boss starts unaware of the hero");
  assert.equal(await bar.isVisible(), false, "the bar shows before the boss notices the hero");
  const id = await run(() => {
    const t = window.__t, a = t.duel({ depth: 3, radius: 3 }), boss = t.spawn("boss", a.x + 3, a.z);
    t.stand(3, (s) => s.monsters[0].noticed); t.frame(); return boss;
  });
  const first = await read();
  assert.ok(first.boss.noticed && (await bar.isVisible()), "the bar shows once the boss has noticed the hero");
  assert.deepEqual([first.role, first.min, first.text], ["progressbar", "0", ""]);
  const agrees = (r) => assert.deepEqual([r.now, r.max], [r.boss.health, r.boss.maxHealth], "the bar's values are the boss's health");
  agrees(first);
  const full = await row(), fill = [0, 1, 2].map((k) => median(full.map((c) => c[k])));
  const filled = (cells) => cells.filter((c) => Math.hypot(...c.map((v, k) => v - fill[k])) < 45).length;
  let width = filled(full), health = first.boss.health, now = first, hits = 0;
  assert.ok(width > full.length / 2, "a full bar is mostly filled");
  for (; hits < 400 && now.boss; hits++) {
    await run((k) => window.__t.strike(k), id);
    now = await read();
    if (!now.boss) break;
    agrees(now); assert.ok(now.boss.health < health, "a hit costs the boss health");
    if (hits < 8) {
      const w = filled(await row()), due = (full.length * (health - now.boss.health)) / now.boss.maxHealth;
      assert.ok(due < 2 ? w <= width : w < width, `hit ${hits + 1}: the filled part went from ${width} to ${w} px, health from ${health} to ${now.boss.health}`);
      width = w;
    }
    health = now.boss.health;
  }
  assert.equal(now.boss, undefined, `the boss survived ${hits} hits`);
  await run(() => window.__t.stand(0.5));
  assert.equal(await bar.isVisible(), false, "the bar outlives the boss");
});

test("S36 an idle monster 5 m away notices within 1 s and attacks within 6 s", T, async () => {
  const got = await run(() => ["skeleton", "rat", "slime"].map((kind) => {
    const t = window.__t; t.calibrate(); let a, dir;
    for (let seed = 1; seed <= 10 && !dir; seed++) {
      a = t.duel({ seed, radius: 2 }); const map = t.act("map");
      dir = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([x, z]) => Array.from({ length: 21 }, (_, i) => i / 4).every((d) => t.onFloor({ x: a.x + x * d, z: a.z + z * d }, map) && t.clear(a.x + x * d, a.z + z * d, 0.5, map)));
    }
    if (!dir) return { kind, setup: "no clear 5 m line" };
    const id = t.act("spawn", { kind, x: a.x + dir[0] * 5, z: a.z + dir[1] * 5, facing: t.facing(-dir[0], -dir[1]) }), from = t.st().time; let noticed = null, attacked = null;
    t.stand(7, (s) => {
      const m = s.monsters.find((k) => k.id === id);
      if (noticed === null && m.noticed) noticed = s.time - from;
      if (/windup|strike/.test(m.action) || t.events(from).some((e) => e.type === "hero_hurt" && e.sourceId === id)) { attacked = s.time - from; return true; }
    });
    return { kind, noticed, attacked };
  }));
  for (const m of got) assert.ok(m.noticed !== null && m.noticed <= 1.02 && m.attacked !== null && m.attacked <= 6.02, JSON.stringify(m));
});

test("S37 a hurt hero drinks a potion, never above full health", T, async () => {
  const got = await run(() => {
    const t = window.__t; t.fresh({ seed: 1, empty: true, player: true });
    t.act("set", { health: 1, potions: 1 }); const s = t.step(1);
    t.act("set", { health: s.hero.maxHealth, potions: 1 }); const full = t.step(1).hero;
    return { hero: s.hero, drunk: t.events().filter((e) => e.type === "potion_drunk").length, full };
  });
  assert.ok(got.hero.health > 1 && got.hero.health <= got.hero.maxHealth); assert.equal(got.hero.potions, 0);
  assert.equal(got.drunk, 1); assert.equal(got.full.potions, 1, "a healthy hero keeps the potion");
});

test("S37 each pedestal sells its upgrade once per step, and only for the full price", T, async () => {
  const got = await run(() => {
    const t = window.__t, out = []; t.calibrate();
    for (const upgrade of ["hearts", "sword", "torch"]) for (const short of [0, 1]) {
      t.fresh({ seed: 1, empty: true, player: true });
      const map = t.act("map"), p = map.shrine.find((s) => s.upgrade === upgrade), room = map.rooms.find((r) => r.role === "stairs");
      const d = Math.hypot(room.x - p.x, room.z - p.z) || 1; t.placeNear(p.x + ((room.x - p.x) / d) * 2, p.z + ((room.z - p.z) / d) * 2, map);
      t.act("set", { gold: p.price - short }); const a = t.st();
      for (let i = 0; i < 15; i++) { const h = t.st().hero; if (Math.hypot(p.x - h.x, p.z - h.z) > 0.1) t.steer(p.x - h.x, p.z - h.z); else t.idle(); t.step(0.1); }
      t.idle(); const b = t.step(0.2), goldThen = b.gold;
      t.act("set", { gold: p.price * 20 }); const c = short ? null : t.step(2);
      out.push({ upgrade, short, paid: a.gold - goldThen, price: p.price, again: c && p.price * 20 - c.gold,
        gain: { hearts: b.hero.maxHealth - a.hero.maxHealth, sword: b.hero.swordLevel - a.hero.swordLevel, torch: b.hero.torchRadius - a.hero.torchRadius } });
    }
    return out;
  });
  assert.equal(got.length, 6);
  for (const g of got) {
    assert.ok(g.price > 0);
    assert.equal(g.paid, g.short ? 0 : g.price, `${g.upgrade}: paid ${g.paid} of ${g.price}`);
    for (const k of ["hearts", "sword", "torch"]) assert.equal(g.gain[k] > 0, !g.short && k === g.upgrade, `${g.upgrade} with ${g.short} gold short changed ${k} by ${g.gain[k]}`);
    if (!g.short) assert.equal(g.again, 0, `${g.upgrade}: staying put bought again`);
  }
});
