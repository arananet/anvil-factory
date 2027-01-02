// Builds one depth from a seed: rooms on a lattice, corridors, walls, props,
// fires, traps, chests, the key, the locked door, the shrine and the stairs.
// Pure data. The same seed and depth always give the same dungeon.
import { Rng, hash } from "./rng.js";
import { Space } from "./space.js";
import { TRAPS, MONSTERS, themeOf } from "./constants.js";

export const WALL = { thick: 0.7, tall: 3.1, low: 0.5, corridor: 2.1 };
const PITCH = 16.7, LANE = 2.4;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const { abs, hypot, min, max } = Math;

export function buildDungeon(seed, depth, empty = false) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const d = attemptDungeon(new Rng(hash(seed, "depth", depth, attempt)), depth, empty);
    if (d) return d;
  }
  throw new Error(`no dungeon could be built for seed ${seed}, depth ${depth}`);
}

function attemptDungeon(rng, depth, empty) {
  const theme = themeOf(depth), boss = depth % 3 === 0;
  const plan = layRooms(rng, depth);
  const D = { theme, depth, boss, rooms: plan.rooms, corridors: [], solids: [], flames: [], accents: [], props: [], traps: [], doors: [], chests: [], shrine: [], key: null, stairs: null, spawns: [], decor: [] };
  let id = 0;
  const solid = (kind, shape, o) => { const s = { id: `s${id++}`, kind, shape, solid: true, h: 3, top: 3, ...o }; D.solids.push(s); return s; };
  const ctx = { rng, D, solid, theme, depth, empty, prop: (kind, room, x, z, o = {}) => D.props.push({ kind, x, z, roomId: room.id, rot: rng.range(0, 6.28), size: 1, seed: rng.int(0, 1e6), ...o }) };

  plan.links.forEach((l, i) => addCorridor(ctx, l, i));
  for (const room of D.rooms) addWalls(ctx, room);
  for (const room of D.rooms) room.taken = room.doors.map((d) => ({ x: d.x - d.sx * 0.9, z: d.z - d.sz * 0.9, r: 1.75 }));
  if (!furnish(ctx, plan)) return null;
  if (!empty) populate(ctx);

  D.space = new Space(D.solids, [...D.rooms, ...D.corridors]);
  for (const t of D.traps) D.space.avoid(t.x, t.z, t.kind === "spikes" ? 1.25 : t.dx ? 2.1 : 0.9, t.kind === "spikes" ? 1.25 : t.dx ? 0.9 : 2.1);
  return proven(D) ? D : null;
}

// Everything the hero needs must be reachable, in the right order.
function proven(D) {
  const start = D.start, before = D.space.field(start.x, start.z), lock = D.doors.find((d) => d.locked);
  const can = (f, p, reach = 1.1) => { const k = D.space.cellNear(p.x, p.z, reach); return k >= 0 && f.dist[k] < Infinity; };
  const stairsRoom = D.rooms.find((r) => r.role === "stairs");
  if (D.rooms.some((r) => r !== stairsRoom && !can(before, r, 2)) || D.chests.some((c) => !can(before, c, 1.5))) return false;
  if ((D.key && !can(before, D.key)) || can(before, D.stairs)) return false;
  lock.solidRef.door = "open-able"; D.space.regauge(lock.x, lock.z, 2);
  const after = D.space.field(start.x, start.z);
  const ok = can(after, D.stairs) && D.shrine.every((p) => can(after, p)) && can(after, stairsRoom, 2);
  // No sealed nooks behind the furniture: every spot someone could stand on leads on.
  if (D.space.nooks(after) > 0) return false;
  D.space.keepOnly(after);
  lock.solidRef.door = "locked"; D.space.regauge(lock.x, lock.z, 1.3);
  return ok;
}

// ---- layout ---------------------------------------------------------------
function layRooms(rng, depth) {
  const count = depth === 1 ? 4 : depth === 2 ? rng.int(4, 5) : rng.int(4, depth > 5 ? 6 : 5);
  const cells = new Map(), rooms = [], links = [];
  const add = (gx, gz, role) => {
    const w = rng.range(11.4, 13), d = max(23.4 - w, rng.range(11.4, 13));
    const room = { id: `r${rooms.length}`, role, x: gx * PITCH, z: gz * PITCH, w, d, gx, gz, hops: 0, doors: [] };
    rooms.push(room); cells.set(`${gx},${gz}`, room); return room;
  };
  const sprout = (from, role) => {
    for (const [sx, sz] of rng.shuffle(SIDES)) {
      if (cells.has(`${from.gx + sx},${from.gz + sz}`)) continue;
      const to = add(from.gx + sx, from.gz + sz, role);
      to.hops = from.hops + 1; links.push({ a: from, b: to, sx, sz });
      return to;
    }
    return null;
  };
  let last = add(0, 0, "start");
  // Mostly a chain with a side branch now and then, so there is little walking back.
  while (rooms.length < count - 1) {
    const branch = depth > 1 && rooms.length > 1 && rng.chance(0.3);
    last = sprout(branch ? rng.pick(rooms.filter((r) => r !== last)) : last, "normal") || sprout(rng.pick(rooms), "normal") || last;
  }
  const normal = rooms.filter((r) => r.role === "normal"), far = max(...normal.map((r) => r.hops));
  const keyRoom = rng.pick(normal.filter((r) => r.hops === far));
  const hosts = depth === 1 ? [keyRoom] : rng.shuffle(normal.filter((r) => r.hops >= far - 1));
  let stairs = null;
  for (const host of [...hosts, ...normal]) if ((stairs = sprout(host, "stairs"))) break;
  return { rooms, links, keyRoom, stairs };
}

function addCorridor({ rng, D, solid, theme }, { a, b, sx, sz }, i) {
  const alongX = sx !== 0, T = WALL.thick, off = rng.chance(0.35) ? 0 : rng.pick([-1, 1]) * rng.range(0.85, 1.5);
  const from = alongX ? a.x + (sx * a.w) / 2 : a.z + (sz * a.d) / 2, to = alongX ? b.x - (sx * b.w) / 2 : b.z - (sz * b.d) / 2;
  const mid = (from + to) / 2, length = abs(to - from), cross = (alongX ? a.z : a.x) + off;
  const c = { id: `c${i}`, x: alongX ? mid : cross, z: alongX ? cross : mid, w: alongX ? length : LANE, d: alongX ? LANE : length, alongX, a: a.id, b: b.id };
  D.corridors.push(c);
  a.doors.push({ x: alongX ? from : cross, z: alongX ? cross : from, sx, sz }); b.doors.push({ x: alongX ? to : cross, z: alongX ? cross : to, sx: -sx, sz: -sz });
  for (const side of [-1, 1]) {
    const at = side * (LANE / 2 + T / 2), run = length - 2 * T;
    solid("wall", "box", { x: c.x + (alongX ? 0 : at), z: c.z + (alongX ? at : 0), w: alongX ? run : T, d: alongX ? T : run, top: side < 0 ? WALL.corridor : WALL.low, face: alongX ? [0, -side] : [-side, 0], area: c.id });
  }
  const locked = b.role === "stairs";
  if (!locked && !rng.chance(theme === "halls" ? 0.8 : 0.45)) return;
  const line = from + (alongX ? sx : sz) * (T / 2), x = alongX ? line : cross, z = alongX ? cross : line;
  const s = solid("door", "box", { x, z, w: alongX ? 0.24 : LANE, d: alongX ? LANE : 0.24, h: 2.3, top: 2.3, door: locked ? "locked" : "open-able" });
  D.doors.push({ id: `d${D.doors.length}`, x, z, locked, main: locked, open: false, alongX, sx, sz, solidRef: s, openedAt: -1 });
}

function addWalls({ solid }, room) {
  const T = WALL.thick;
  for (const [sx, sz] of SIDES) {
    const alongX = sx === 0, half = (alongX ? room.w : room.d) / 2 + (alongX ? T : 0), centre = alongX ? room.x : room.z;
    const at = alongX ? room.z + sz * (room.d / 2 + T / 2) : room.x + sx * (room.w / 2 + T / 2);
    const gate = room.doors.find((d) => d.sx === sx && d.sz === sz), edges = [-half];
    if (gate) edges.push((alongX ? gate.x : gate.z) - centre - LANE / 2, (alongX ? gate.x : gate.z) - centre + LANE / 2);
    edges.push(half);
    for (let i = 0; i < edges.length; i += 2) {
      const mid = centre + (edges[i] + edges[i + 1]) / 2, run = edges[i + 1] - edges[i];
      solid("wall", "box", { x: alongX ? mid : at, z: alongX ? at : mid, w: alongX ? run : T, d: alongX ? T : run, top: sx + sz < 0 ? WALL.tall : WALL.low, face: [-sx, -sz], area: room.id });
    }
  }
}

// ---- furniture ------------------------------------------------------------
const clear = (room, x, z, r) => room.taken.every((t) => hypot(t.x - x, t.z - z) >= t.r + r);
const claim = (room, x, z, r) => room.taken.push({ x, z, r });

// A free place along the walls; `inset` is the distance of its centre from the wall.
function wallSpot(ctx, room, r, { inset = r + 0.12, sides = SIDES, tries = 40, middle = 3.2, spread = 1 } = {}) {
  const { rng } = ctx;
  for (let i = 0; i < tries; i++) {
    const [sx, sz] = rng.pick(sides), run = ((sx ? room.d : room.w) / 2 - r - 0.15) * spread, t = rng.range(-run, run);
    const x = room.x + (sx ? sx * (room.w / 2 - inset) : t), z = room.z + (sz ? sz * (room.d / 2 - inset) : t);
    if (hypot(x - room.x, z - room.z) < middle + r || !clear(room, x, z, r)) continue;
    claim(room, x, z, r);
    return { x, z, sx, sz };
  }
  return null;
}
function openSpot(ctx, room, r, from, to, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const a = ctx.rng.range(0, 6.283), d = ctx.rng.range(from, to), x = room.x + d * Math.cos(a), z = room.z + d * Math.sin(a);
    if (abs(x - room.x) > room.w / 2 - r - 0.1 || abs(z - room.z) > room.d / 2 - r - 0.1 || !clear(room, x, z, r)) continue;
    claim(room, x, z, r);
    return { x, z };
  }
  return null;
}
const back = (room) => SIDES.filter(([x, z]) => x + z < 0).filter(([x, z]) => room.w && (x || z));

function furnish(ctx, plan) {
  const { D, rng, theme, empty } = ctx, normal = D.rooms.filter((r) => r.role === "normal");
  const start = D.rooms[0], { stairs, keyRoom } = plan;
  // The hero begins beside the wall farthest from the first door.
  const gate = start.doors[0];
  D.start = { x: start.x - gate.sx * 2.4, z: start.z - gate.sz * 2.4, facing: Math.atan2(gate.sx, gate.sz) };

  if (!addStairsAndShrine(ctx, stairs)) return false;
  const runeRoom = rng.pick([start, ...normal]), moonRoom = rng.pick(D.rooms.filter((r) => r !== runeRoom && r !== stairs)) || start;
  addAccent(ctx, runeRoom, "rune"); addAccent(ctx, moonRoom, "moonlight");
  if (D.accents.length < 2) return false;
  if (D.rooms.length > 4) addAccent(ctx, rng.pick(D.rooms.filter((r) => r !== runeRoom && r !== moonRoom && r !== stairs)), rng.chance(0.5) ? "rune" : "moonlight");
  for (const room of D.rooms) if (!addFires(ctx, room)) return false;
  if (theme === "flooded" || rng.chance(0.25)) addCell(ctx, rng.pick(normal));

  // Pillars stand clear of the middle, where the fighting is.
  for (const room of D.rooms) {
    const p = { halls: 0.55, flooded: 0.4, crypt: 1, forge: 0.35 }[theme];
    if (room.role === "stairs" || !rng.chance(room === normal[0] ? 1 : p)) continue;
    const spots = rng.shuffle([[1, 1], [1, -1], [-1, 1], [-1, -1]]).slice(0, theme === "crypt" ? 4 : rng.int(2, 3));
    for (const [u, v] of spots) {
      const x = room.x + u * 3.5, z = room.z + v * 3.5;
      if (!clear(room, x, z, 0.5)) continue;
      claim(room, x, z, 0.95);
      ctx.solid("pillar", "circle", { x, z, r: 0.44, top: 2.9, area: room.id });
    }
  }
  // Traps, two to four on most depths.
  if (!empty) {
    const rooms = rng.shuffle(D.rooms.filter((r) => r.role === "normal")), want = min(5, 2 + (ctx.depth > 2 ? 1 : 0) + (ctx.depth > 5 ? 1 : 0) + (rng.chance(0.3) ? 1 : 0));
    if (rng.chance(0.75)) addBlade(ctx, rooms[0]);
    for (let n = 0; D.traps.length < want && n < 30; n++) {
      const room = rng.pick([...rooms, ...rooms, start]), p = openSpot(ctx, room, 0.95, 3.3, 5.2, 12);
      if (!p) continue;
      room.taken[room.taken.length - 1].r = 1.75; // a lane stays free round every trap
      D.traps.push({ id: `t${D.traps.length}`, kind: "spikes", x: p.x, z: p.z, r: TRAPS.spikes.r, active: false, phase: "rest", t: 0 });
    }
    if (D.traps.length < 2) return false;
  }
  // Chests: one in the room after the start, one more further on.
  const chestRooms = [normal[0], ...(normal.length > 1 ? [rng.pick(normal.slice(1))] : []), ...(rng.chance(0.45) ? [rng.pick(normal)] : [])];
  for (const room of chestRooms) {
    const p = wallSpot(ctx, room, 0.62, { inset: 0.6, tries: 80 });
    if (!p) continue;
    const turned = p.sx !== 0;
    const s = ctx.solid("chest", "box", { x: p.x, z: p.z, w: turned ? 0.66 : 0.98, d: turned ? 0.98 : 0.66, h: 0.7, top: 0.7, area: room.id });
    D.chests.push({ id: `h${D.chests.length}`, x: p.x, z: p.z, open: false, openedAt: -1, facing: Math.atan2(-p.sx, -p.sz), roomId: room.id, solidRef: s });
  }
  if (!D.chests.length) return false;
  const spot = wallSpot(ctx, keyRoom, 0.5, { inset: 1.15, tries: 80 }) || openSpot(ctx, keyRoom, 0.5, 3, 4.6, 80);
  if (!spot) return false;
  D.keyRoom = keyRoom.id;
  D.bossSpot = D.boss ? { x: keyRoom.x, z: keyRoom.z } : null;
  if (!D.boss) D.key = spot; else if (empty) D.key = { ...D.bossSpot };
  for (const room of D.rooms) dress(ctx, room);
  return true;
}

function addStairsAndShrine(ctx, room) {
  const { D, rng } = ctx, door = room.doors[0];
  const free = SIDES.filter(([x, z]) => !(x === door.sx && z === door.sz));
  const wall = rng.pick(free.filter(([x, z]) => x + z < 0)), [sx, sz] = wall, alongX = sx !== 0;
  const width = 2.1, length = 2.9, slide = rng.pick([-1.6, 0, 1.6]);
  const cx = room.x + (alongX ? sx * (room.w / 2 - length / 2) : slide), cz = room.z + (alongX ? slide : sz * (room.d / 2 - length / 2));
  D.pit = { x: cx, z: cz, w: alongX ? length : width, d: alongX ? width : length, sx, sz, roomId: room.id };
  D.stairs = { x: cx - sx * (length / 2 - 0.45), z: cz - sz * (length / 2 - 0.45) };
  for (const side of [-1, 1]) {
    const off = side * (width / 2 + 0.14);
    ctx.solid("stairs", "box", { x: cx + (alongX ? 0 : off), z: cz + (alongX ? off : 0), w: alongX ? length : 0.28, d: alongX ? 0.28 : length, h: 0.6, top: 0.6, area: room.id });
  }
  // The pit itself: nobody walks on the lower steps.
  ctx.solid("stairs", "box", { x: cx + sx * 0.75, z: cz + sz * 0.75, w: alongX ? length - 1.5 : width, d: alongX ? width : length - 1.5, h: 0, top: 0, hidden: true, area: room.id });
  for (const k of [-1, 0, 1]) claim(room, cx + (alongX ? k : 0), cz + (alongX ? 0 : k), 1.5);
  claim(room, D.stairs.x - sx * 1.3, D.stairs.z - sz * 1.3, 1);

  const [px, pz] = free.find((w) => w !== wall && (w[0] + w[1] > 0 || free.every((f) => f === wall || f[0] + f[1] < 0)));
  const order = rng.shuffle(["hearts", "sword", "torch"]);
  order.forEach((upgrade, i) => {
    const t = (i - 1) * 2, x = room.x + (px ? px * (room.w / 2 - 1.75) : t), z = room.z + (pz ? pz * (room.d / 2 - 1.75) : t);
    D.shrine.push({ upgrade, x, z, price: 0, stepped: false, boughtAt: -9 });
    claim(room, x, z, 1.05);
  });
  return D.shrine.every((p) => hypot(p.x - D.stairs.x, p.z - D.stairs.z) > 2.2 && hypot(p.x - door.x, p.z - door.z) > 2);
}

function addAccent(ctx, room, kind) {
  const { D } = ctx;
  if (!room) return;
  // Moonlight falls from a barred window in a back wall; a rune is carved in the floor.
  const sides = back(room).filter(([x, z]) => !room.doors.some((d) => d.sx === x && d.sz === z));
  const p = kind === "moonlight" ? wallSpot(ctx, room, 1.1, { inset: 2, sides: sides.length ? sides : back(room), middle: 1.6, tries: 80 }) : openSpot(ctx, room, 1.05, 3, 4.6, 80);
  if (!p) return;
  const last = room.taken[room.taken.length - 1]; last.accent = true;
  D.accents.push({ id: `a${D.accents.length}`, kind, x: p.x, z: p.z, roomId: room.id, sx: p.sx || 0, sz: p.sz || 0 });
}

function addFires(ctx, room) {
  const { D, rng, theme } = ctx, cold = D.accents.filter((a) => a.roomId === room.id);
  const fits = (x, z) => cold.every((a) => hypot(a.x - x, a.z - z) > 4.1) && D.flames.every((f) => hypot(f.x - x, f.z - z) > 4.2);
  let count = 0;
  const torchOn = ([sx, sz]) => {
    for (let i = 0; i < 40; i++) {
      const run = (sx ? room.d : room.w) / 2 - 1.1, t = rng.range(-run, run);
      const x = room.x + (sx ? sx * (room.w / 2 - 0.3) : t), z = room.z + (sz ? sz * (room.d / 2 - 0.3) : t);
      if (room.doors.some((d) => hypot(d.x - x, d.z - z) < 1.8) || !fits(x, z)) continue;
      D.flames.push({ id: `f${D.flames.length}`, kind: "torch", x, y: 2.05, z, sx, sz, roomId: room.id, lit: true, power: 1 });
      count++; return;
    }
  };
  const brazier = () => {
    for (let i = 0; i < 30; i++) {
      const u = rng.pick([1, 1, -1]), v = u < 0 ? 1 : rng.pick([1, 1, -1]), x = room.x + u * (room.w / 2 - 0.95), z = room.z + v * (room.d / 2 - 0.95);
      if (!fits(x, z) || !clear(room, x, z, 0.5)) continue;
      claim(room, x, z, 0.5);
      ctx.solid("brazier", "circle", { x, z, r: 0.36, h: 0.9, top: 0.9, area: room.id });
      D.flames.push({ id: `f${D.flames.length}`, kind: "brazier", x, y: 1.15, z, sx: 0, sz: 0, roomId: room.id, lit: true, power: 1.25 });
      count++; return;
    }
  };
  for (const side of rng.shuffle(back(room))) torchOn(side);
  const want = room.role === "stairs" ? 3 : theme === "forge" ? 3 : rng.int(2, 3);
  for (let i = 0; i < 4 && count < want; i++) brazier();
  for (let i = 0; i < 4 && count < 2; i++) torchOn(rng.pick(back(room)));
  return count >= 2 && count <= 4;
}

// A barred cell in a corner, its gate hanging open.
function addCell(ctx, room) {
  const { D, rng } = ctx, size = 2.9;
  for (const [u, v] of rng.shuffle([[-1, -1], [1, -1], [-1, 1]])) {
    const cx = room.x + u * (room.w / 2 - size / 2), cz = room.z + v * (room.d / 2 - size / 2);
    if (!clear(room, cx, cz, 1.5) || D.flames.some((f) => hypot(f.x - cx, f.z - cz) < 1.6)) continue;
    claim(room, cx, cz, 2.1);
    const ix = room.x + u * (room.w / 2 - size), iz = room.z + v * (room.d / 2 - size);
    const bars = (x, z, w, d) => ctx.solid("bars", "box", { x, z, w, d, h: 0, top: 2.3, area: room.id });
    bars(ix, cz, 0.14, size);
    const gap = 1.35, side = (size - gap) / 2;
    bars(cx - size / 2 + side / 2, iz, side, 0.14); bars(cx + size / 2 - side / 2, iz, side, 0.14);
    D.decor.push({ kind: "gate", x: cx - gap / 2, z: iz, v });
    room.cell = { x: cx, z: cz };
    ctx.prop("bones", room, cx + rng.range(-0.6, 0.6), cz + rng.range(-0.6, 0.6));
    ctx.prop("bars", room, cx, cz);
    return;
  }
}

function addBlade(ctx, room) {
  const { D, rng } = ctx;
  for (const [sx, sz] of rng.shuffle(SIDES)) {
    const x = room.x + sx * (room.w / 2 - 2.1), z = room.z + sz * (room.d / 2 - 2.1), dx = sz !== 0 ? 1 : 0, dz = sx !== 0 ? 1 : 0;
    if (![-1.9, -0.9, 0, 0.9, 1.9].every((k) => clear(room, x + dx * k, z + dz * k, 0.45))) continue;
    for (const k of [-1.5, 0, 1.5]) claim(room, x + dx * k, z + dz * k, 1.6);
    for (const k of [-1, 1]) ctx.solid("post", "circle", { x: x + dx * k * 2.1, z: z + dz * k * 2.1, r: 0.16, h: 0, top: 2.8, area: room.id });
    D.traps.push({ id: `t${D.traps.length}`, kind: "blade", x, z, dx, dz, r: TRAPS.blade.r, active: false, offset: 0, t: rng.range(0, TRAPS.blade.period) });
    return;
  }
}

function dress(ctx, room) {
  const { D, rng, theme, solid, prop } = ctx;
  const few = (a, b, what) => { for (let n = rng.int(a, b); n > 0; n--) what(); };
  const barrel = () => { const p = wallSpot(ctx, room, 0.42); if (p) solid("barrel", "circle", { x: p.x, z: p.z, r: 0.38, h: 0.95, top: 0.95, area: room.id, rot: rng.range(0, 6) }); };
  const crate = () => { const p = wallSpot(ctx, room, 0.56, { inset: 0.52 }); if (p) { const high = rng.chance(0.35); solid("crate", "box", { x: p.x, z: p.z, w: 0.84, d: 0.84, h: high ? 1.45 : 0.8, top: high ? 1.45 : 0.8, area: room.id }); } };
  const rubble = () => { const p = wallSpot(ctx, room, 0.55, { inset: 0.5 }); if (p) { solid("rubble", "circle", { x: p.x, z: p.z, r: 0.45, h: 0.5, top: 0.5, area: room.id }); prop("rubble", room, p.x, p.z); } };
  const coffin = () => { const p = wallSpot(ctx, room, 1, { inset: 0.75 }); if (p) { const t = p.sx !== 0; solid("coffin", "box", { x: p.x, z: p.z, w: t ? 0.9 : 1.9, d: t ? 1.9 : 0.9, h: 0.75, top: 0.75, area: room.id }); } };
  const loose = (kind, r, o) => { const x = room.x + rng.range(-1, 1) * (room.w / 2 - r - 0.2), z = room.z + rng.range(-1, 1) * (room.d / 2 - r - 0.2); const b = D.pit; if (b && abs(x - b.x) < b.w / 2 + r && abs(z - b.z) < b.d / 2 + r) return; if (D.shrine.some((p) => hypot(p.x - x, p.z - z) < 0.8 + r) || D.accents.some((a) => hypot(a.x - x, a.z - z) < 1.1 + r) || D.traps.some((t) => hypot(t.x - x, t.z - z) < 1 + r)) return; prop(kind, room, x, z, o); };
  const onWall = (kind, y, clearance) => {
    for (let i = 0; i < 14; i++) {
      const [sx, sz] = rng.pick(back(room)), run = (sx ? room.d : room.w) / 2 - 0.9, t = rng.range(-run, run);
      const x = room.x + (sx ? sx * (room.w / 2 - 0.05) : t), z = room.z + (sz ? sz * (room.d / 2 - 0.05) : t);
      const busy = [...room.doors.map((d) => ({ x: d.x, z: d.z, r: 1.3 })), ...D.flames, ...D.props.filter((p) => p.y), ...D.accents.map((a) => ({ x: a.x + a.sx * 2, z: a.z + a.sz * 2, r: 1 }))];
      if (busy.some((b) => hypot(b.x - x, b.z - z) < (b.r || 0.7) + clearance)) continue;
      prop(kind, room, x, z, { y, sx, sz, rot: 0 }); return;
    }
  };
  const web = () => { for (const [u, v] of rng.shuffle([[-1, -1], [-1, 1], [1, -1]]).slice(0, theme === "crypt" ? 2 : 1)) prop("cobweb", room, room.x + u * (room.w / 2 - 0.04), room.z + v * (room.d / 2 - 0.04), { y: 1.6, u, v, rot: 0 }); };
  const puddle = (near) => loose("puddle", near ? 3.2 : 1.1, { size: rng.range(0.8, theme === "flooded" ? 1.7 : 1.15) });
  const lead = {
    halls: () => { few(2, 3, () => onWall("banner", 2.35, 0.55)); few(1, 3, barrel); few(1, 2, crate); few(0, 1, rubble); few(0, 1, () => puddle()); few(1, 2, () => loose("bones", 0.3)); few(0, 1, web); },
    flooded: () => { few(1, 1, () => puddle(true)); few(2, 4, () => puddle()); few(1, 2, barrel); few(0, 1, crate); few(0, 1, rubble); few(0, 1, () => loose("bones", 0.3)); },
    crypt: () => { few(1, 2, coffin); web(); few(4, 7, () => loose("bones", 0.3)); few(0, 1, rubble); few(0, 1, () => onWall("banner", 2.35, 0.55)); },
    forge: () => { few(1, 3, rubble); few(1, 3, crate); few(0, 1, barrel); few(0, 1, () => loose("bones", 0.3)); },
  };
  lead[theme]();
  few(theme === "flooded" ? 6 : 2, theme === "flooded" ? 9 : 4, () => loose("moss", 0.4, { size: rng.range(0.5, 1.2) }));
  few(3, theme === "crypt" ? 8 : 5, () => loose("crack", 0.5, { size: rng.range(0.7, 1.3) }));
}

// ---- monsters -------------------------------------------------------------
function populate(ctx) {
  const { D, rng, depth } = ctx, flat = [];
  const put = (kind, size, room, x, z) => flat.push({ kind, size, x, z, facing: rng.range(-3.14, 3.14), area: room.id });
  const spot = (room, r, away) => {
    for (let i = 0; i < 60; i++) {
      const x = room.x + rng.range(-1, 1) * (room.w / 2 - r - 0.5), z = room.z + rng.range(-1, 1) * (room.d / 2 - r - 0.5);
      if (D.solids.some((s) => s.solid && Space.depth(x, z, r + 0.15, s) > 0) || flat.some((m) => hypot(m.x - x, m.z - z) < r + 0.7)) continue;
      if (D.traps.some((t) => hypot(t.x - x, t.z - z) < 1.9) || (away && hypot(away.x - x, away.z - z) < 4.6)) continue;
      return { x, z };
    }
    return null;
  };
  const pack = (room, count, away) => {
    const c = spot(room, 0.9, away);
    if (!c) return false;
    const found = [];
    for (let i = 0; i < 40 && found.length < count; i++) {
      const a = rng.range(0, 6.283), x = c.x + Math.cos(a) * rng.range(0, 1.3), z = c.z + Math.sin(a) * rng.range(0, 1.3);
      if (abs(x - room.x) > room.w / 2 - 0.4 || abs(z - room.z) > room.d / 2 - 0.4) continue;
      if (D.solids.some((s) => s.solid && Space.depth(x, z, 0.35, s) > 0) || [...flat, ...found].some((m) => hypot(m.x - x, m.z - z) < 0.75)) continue;
      found.push({ x, z });
    }
    if (found.length < 3) return false;
    for (const p of found) put("rat", 1, room, p.x, p.z);
    return true;
  };
  const one = (kind, size, room, away) => { const p = spot(room, 0.6, away); if (p) put(kind, size, room, p.x, p.z); return !!p; };

  D.rooms.forEach((room, i) => {
    const away = room.role === "start" ? D.start : null;
    if (depth === 1) { // the first depth introduces one kind at a time
      if (i === 0) { one("skeleton", 1, room, away); one("skeleton", 1, room, away); }
      else if (i === 1) { pack(room, 3, null); one("skeleton", 1, room, null); }
      else if (room.role === "stairs") one("slime", 1, room, null);
      else { one("skeleton", 1, room, null); one("slime", 2, room, null); }
    } else if (D.boss && room.id === D.keyRoom) {
      put("boss", 1, room, D.bossSpot.x, D.bossSpot.z);
      if (depth > 3) one("skeleton", 1, room, null);
    } else {
      let budget = min(9, 3.4 + depth * 0.55) * (room.role === "normal" ? 1 : room.role === "start" ? 0.75 : 0.55);
      for (let n = 0; budget > 0.9 && n < 12; n++) {
        const kind = rng.pick(D.theme === "crypt" ? ["skeleton", "skeleton", "rat", "slime"] : D.theme === "flooded" ? ["slime", "slime", "rat", "skeleton"] : ["skeleton", "rat", "slime"]);
        if (kind === "rat") { if (budget >= 2 && !flat.some((m) => m.kind === "rat" && m.area === room.id) && pack(room, budget > 5 ? 4 : 3, away)) budget -= 2.4; }
        else if (kind === "slime") { const size = budget > 3 && rng.chance(0.4) ? 3 : 2; if (one("slime", size, room, away)) budget -= size * 0.8; }
        else if (one("skeleton", 1, room, away)) budget -= 1.4;
      }
    }
    if (!flat.some((m) => m.area === room.id)) put("skeleton", 1, room, room.x + (away ? 2 * (room.x - away.x) : 0), room.z + (away ? 2 * (room.z - away.z) : 0));
  });
  const lanes = rng.shuffle(D.corridors), keep = Math.floor(lanes.length / 2) + 1;
  lanes.forEach((c, i) => {
    if (i >= keep && (depth === 1 || rng.chance(0.45))) return;
    const x = c.x, z = c.z, kind = rng.chance(0.5) ? "slime" : "skeleton";
    put(kind, kind === "slime" ? (depth > 2 ? 2 : 1) : 1, c, x, z);
  });
  D.spawns = flat;
  if (MONSTERS.boss.radius * 2 > LANE) throw new Error("the boss does not fit its corridors");
}
