// Torchlight Depths: what each generated depth contains, and how the camera frames it.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { open, close, FULL, PHONE } = require("./helpers/game.cjs");
after(close);
const T = { timeout: FULL ? 1800000 : 200000 };
const SEEDS = FULL ? 50 : 8; // the spec asks for seeds 1-50 (TORCHLIGHT_FULL=1)
const THEMES = ["halls", "flooded", "crypt", "forge"];

let page;
const ready = async () => (page ??= await open());
// One read-only survey of every depth, shared by the tests below.
let survey;
const surveyed = () => (survey ??= ready().then((p) => p.evaluate((seeds) => {
  const t = window.__t, out = [];
  for (let seed = 1; seed <= seeds; seed++) for (let depth = 1; depth <= 6; depth++) {
    const s = t.fresh({ seed, depth }), map = t.act("map"), r = s.hero.radius;
    const before = t.reach(map, s.hero, r, false), beyond = t.reach(map, s.hero, r, true);
    const inside = (rect) => s.monsters.filter((m) => m.health > 0 && t.inRect(m, rect, 0.3));
    out.push({
      seed, depth, theme: s.theme, roles: map.rooms.map((q) => q.role),
      cutOff: [
        ...map.rooms.filter((q) => q.role !== "stairs" && !before(q, Math.min(q.w, q.d) / 2)).map((q) => `room ${q.id}`),
        ...map.chests.filter((c) => !t.inRect(c, map.rooms.find((q) => q.role === "stairs")) && !before(c, 1.6)).map((c) => `chest ${c.id}`),
        ...(map.key && !before(map.key) ? ["key"] : []),
      ],
      longest: Math.max(...map.corridors.map((c) => Math.max(c.w, c.d))),
      key: !!map.key, locked: map.doors.filter((d) => d.locked).length,
      stairsEarly: before(map.stairs, 1.6), stairsAfter: beyond(map.stairs, 1.6),
      flames: map.rooms.map((q) => map.flames.filter((f) => f.roomId === q.id).map((f) => f.lit)),
      accents: map.accents.map((a) => a.kind), traps: map.traps.map((a) => a.kind),
      solids: [...new Set([...map.solids.map((o) => o.kind), ...map.props.map((o) => o.kind), ...(map.chests.length ? ["chest"] : []), ...(map.doors.length ? ["door"] : []), ...(map.stairs ? ["stairs"] : [])])],
      perRoom: map.rooms.map((q) => inside(q).length), perCorridor: map.corridors.map((c) => inside(c).length),
      rats: [...map.rooms, ...map.corridors].map((q) => inside(q).filter((m) => m.kind === "rat").length),
      strayRats: s.monsters.filter((m) => m.kind === "rat" && ![...map.rooms, ...map.corridors].some((q) => t.inRect(m, q, 0.3))).length,
      bosses: s.monsters.filter((m) => m.kind === "boss").map((m) => m.radius),
      widest: Math.max(...s.monsters.filter((m) => m.kind !== "boss").map((m) => m.radius)),
    });
  }
  return out;
}, SEEDS)));
const name = (d) => `seed ${d.seed} depth ${d.depth}`;
const none = (list, bad, what) => assert.deepEqual(list.filter(bad).map(name), [], what);

test("S19 every depth is a reachable set of 4-6 rooms with its stairs behind the locked door", T, async () => {
  const all = await surveyed();
  none(all, (d) => d.roles.length < 4 || d.roles.length > 6, "4-6 rooms");
  none(all, (d) => d.roles.filter((r) => r === "start").length !== 1 || d.roles.filter((r) => r === "stairs").length !== 1, "one start and one stairs room");
  assert.deepEqual(all.filter((d) => d.cutOff.length).map((d) => `${name(d)}: ${d.cutOff}`), [], "reachable without the locked door");
  none(all, (d) => !(d.longest <= 8), "no corridor longer than 8 m");
  none(all, (d) => d.locked !== 1, "one locked door");
  none(all, (d) => d.stairsEarly, "the stairs are not reachable past the lock");
  none(all, (d) => !d.stairsAfter, "the stairs are reachable through the door");
  none(all, (d) => d.key !== (d.depth % 3 !== 0), "the key lies in the dungeon except on boss depths");
});

test("S19 on a boss depth the boss drops the key", T, async () => {
  const got = await (await ready()).evaluate(() => {
    const t = window.__t; t.fresh({ seed: 1, depth: 3 });
    const boss = t.st().monsters.find((m) => m.kind === "boss").id;
    for (let i = 0; i < 480; i++) {
      const s = t.step(0.5); t.act("set", { health: s.hero.maxHealth });
      if (t.events(s.time - 0.6).some((e) => e.type === "kill" && e.targetId === boss)) { const n = t.step(1); return { killed: true, key: !!t.act("map").key || n.hero.hasKey }; }
    }
    return { killed: false };
  });
  assert.deepEqual(got, { killed: true, key: true });
});

test("S19 an empty boss depth has its key on the floor, so it can be finished", T, async () => {
  const keys = await (await ready()).evaluate(() => [3, 6].map((depth) => {
    const t = window.__t, s = t.fresh({ seed: 1, depth, empty: true }), map = t.act("map");
    return { monsters: s.monsters.length, traps: map.traps.length, reachable: !!map.key && t.reach(map, s.hero, s.hero.radius, false)(map.key) };
  }));
  assert.deepEqual(keys, [{ monsters: 0, traps: 0, reachable: true }, { monsters: 0, traps: 0, reachable: true }]);
});

test("S12 every room has 2-4 lit flames", T, async () => {
  const all = (await surveyed()).filter((d) => d.seed <= 5 && d.depth <= 4);
  none(all, (d) => d.flames.some((f) => f.length < 2 || f.length > 4 || f.includes(false)), "2-4 flames, all lit");
});

test("S13 every depth has a blue rune and a moonlit grate", T, async () => {
  none((await surveyed()).filter((d) => d.seed <= 5 && d.depth <= 4), (d) => !d.accents.includes("rune") || !d.accents.includes("moonlight"), "both cold accents");
});

test("S20 the four themes together use every kind of detail", T, async () => {
  const seen = (await surveyed()).filter((d) => d.seed <= 5 && d.depth <= 4);
  const kinds = { wall: /wall/i, pillar: /pillar|column/i, door: /door/i, "barred cell": /^(iron[-_ ]?)?bars?$|cell/i, stairs: /stair/i, rubble: /rubble/i, barrel: /barrel/i, crate: /crate/i,
    bones: /bone/i, cobweb: /web/i, chest: /chest/i, banner: /banner/i, puddle: /puddle/i, moss: /moss/i, crack: /crack/i };
  const all = seen.flatMap((d) => d.solids);
  assert.deepEqual(Object.keys(kinds).filter((k) => !all.some((x) => kinds[k].test(x))), [], "kinds missing from map().props and map().solids");
});

test("S21 every depth has 2-5 traps, and both kinds occur", T, async () => {
  const all = await surveyed();
  none(all, (d) => d.traps.length < 2 || d.traps.length > 5, "2-5 traps");
  assert.deepEqual([...new Set(all.flatMap((d) => d.traps))].sort(), ["blade", "spikes"]);
});

test("S22 each depth changes theme, never gets brighter or warmer, and gets more crowded", T, async () => {
  const got = await (await ready()).evaluate(() => [1, 2, 3, 4, 5, 6, 7, 8].map((depth) => {
    const s = window.__t.fresh({ seed: 1, depth }), map = window.__t.act("map");
    return { theme: s.theme, ambient: map.ambient, crowd: s.monsters.length / map.rooms.length };
  }));
  assert.deepEqual(got.map((d) => d.theme), [...THEMES, ...THEMES]);
  const bright = got.map(({ ambient: a }) => 0.2126 * a.r + 0.7152 * a.g + 0.0722 * a.b), cold = got.map(({ ambient: a }) => a.b / a.r);
  for (let i = 1; i < 8; i++) {
    assert.ok(bright[i] <= bright[i - 1] + 1e-6, `ambient brightens at depth ${i + 1}: ${bright}`);
    assert.ok(cold[i] >= cold[i - 1] - 1e-6, `ambient warms at depth ${i + 1}: ${cold}`);
  }
  assert.ok(bright[3] < bright[0] && cold[3] > cold[0], "depth 4 is darker and colder than depth 1");
  assert.ok(got[3].crowd > got[0].crowd, `monsters per room: ${got.map((d) => d.crowd.toFixed(1))}`);
});

test("S32 rats always start in packs of at least 3", T, async () => {
  const all = (await surveyed()).filter((d) => d.seed <= 5 && d.depth <= 4);
  none(all, (d) => d.strayRats || d.rats.some((n) => n > 0 && n < 3), "packs of 3 or more");
  assert.ok(all.some((d) => d.rats.some((n) => n >= 3)), "rats occur");
});

test("S34 only every third depth has a boss, one, and the largest monster", T, async () => {
  const all = await surveyed();
  none(all, (d) => d.bosses.length !== (d.depth % 3 === 0 ? 1 : 0), "boss count");
  none(all.filter((d) => d.bosses.length), (d) => d.bosses[0] <= d.widest, "the boss is the largest");
});

test("S36 every room and more than half of the corridors hold monsters at the start", T, async () => {
  const all = await surveyed();
  none(all, (d) => d.perRoom.includes(0), "no empty room");
  none(all, (d) => d.perCorridor.filter(Boolean).length * 2 <= d.perCorridor.length, "occupied corridors");
});

const framing = (p) => p.evaluate(() => {
  const t = window.__t, out = [];
  for (let depth = 1; depth <= 4; depth++) {
    t.fresh({ seed: 1, depth, empty: true, player: true });
    const map = t.act("map");
    for (const room of map.rooms) {
      t.placeNear(room.x, room.z, map); t.stand(1.5);
      const v = t.st().view;
      out.push({ at: `depth ${depth} room ${room.id}`, hero: v.heroBox.height / innerHeight, w: v.roomBox.width / innerWidth, h: v.roomBox.height / innerHeight });
    }
  }
  return out;
});
test("S7 the hero and the room fill the frame on desktop", T, async () => {
  const bad = (await framing(await ready())).filter((f) => f.hero < 0.08 || f.hero > 0.12 || f.w < 0.6 || f.h < 0.6);
  assert.deepEqual(bad, []);
});
test("S7 the hero keeps its size on a phone", T, async () => {
  const bad = (await framing(await open({ viewport: PHONE }))).filter((f) => f.hero < 0.07 || f.hero > 0.12);
  assert.deepEqual(bad, []);
});

test("S8 no camera-side wall or pillar hides the hero", T, async () => {
  const got = await (await ready()).evaluate(() => {
    const t = window.__t, hidden = []; let walls = 0, pillars = 0;
    for (let depth = 1; depth <= 4; depth++) {
      t.fresh({ seed: 1, depth, empty: true, player: true });
      const map = t.act("map"), r = t.st().hero.radius, cam = t.toCamera();
      const look = (p, what) => {
        t.act("place", { x: p.x, z: p.z, facing: 0 }); t.stand(0.5);
        if (t.st().view.heroOccluded) hidden.push(`depth ${depth}: ${what}`);
      };
      for (const q of map.rooms) for (const axis of ["x", "z"]) {
        const along = axis === "x" ? "z" : "x", half = (axis === "x" ? q.w : q.d) / 2, side = (axis === "x" ? q.d : q.w) / 2;
        for (const shift of [0, 0.25, -0.25, 0.5, -0.5]) {
          const p = { [axis]: q[axis] + Math.sign(cam[axis]) * (half - Math.max(0.6, r + 0.05)), [along]: q[along] + shift * side };
          if (!t.clear(p.x, p.z, r, map)) continue;
          look(p, `wall ${axis} of room ${q.id}`); walls++; break;
        }
      }
      for (const s of map.solids.filter((o) => /pillar|column/i.test(o.kind))) {
        const d = (s.shape === "circle" ? s.r : Math.hypot(s.w, s.d) / 2) + r + 0.1, p = { x: s.x - cam.x * d, z: s.z - cam.z * d };
        if (t.onFloor(p, map) && t.clear(p.x, p.z, r, map)) { look(p, `pillar ${s.id}`); pillars++; }
      }
    }
    return { hidden, walls, pillars };
  });
  assert.ok(got.walls >= 16 && got.pillars >= 2, `tried ${got.walls} walls and ${got.pillars} pillars`);
  assert.deepEqual(got.hidden, []);
});
