// Level generation: rooms on a 3x3 lattice, two-cell corridors, props, traps and packs.
export const SIZE = 48,
  ROCK = 0,
  FLOOR = 1,
  WALL = 2;
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = list => list[Math.floor(r() * list.length)];
  r.chance = p => r() < p;
  return r;
}
// Where a swinging blade is at a given time. The pilot reads it ahead.
export const swing = t => Math.sin(t * 2.3) * 1.15;
export const THEMES = ['OLD HALLS', 'FLOODED CELLS', 'BONE CRYPT', 'EMBER FORGE'];
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export class Level {
  constructor(depth, seed) {
    this.depth = depth;
    this.theme = (depth - 1) % 4;
    this.boss = depth % 3 === 0;
    for (let n = 0; n < 60; n++) {
      this.rand = rng(seed + n * 7919 + depth * 104729);
      if (this.build()) return;
    }
    throw new Error('no level');
  }
  i(x, z) {
    return z * SIZE + x;
  }
  get(x, z) {
    return x < 0 || z < 0 || x >= SIZE || z >= SIZE ? ROCK : this.cells[this.i(x, z)];
  }
  free(x, z) {
    return this.get(x, z) === FLOOR && !this.block[this.i(x, z)];
  }

  build() {
    const r = this.rand;
    this.cells = new Uint8Array(SIZE * SIZE);
    this.block = new Uint8Array(SIZE * SIZE);
    this.roomOf = new Int8Array(SIZE * SIZE).fill(-1);
    this.rooms = [];
    this.links = [];
    this.doors = [];
    this.props = [];
    this.lights = [];
    this.traps = [];
    this.chests = [];
    this.spawns = [];
    this.pools = [];
    const main = this.depth === 1 ? 3 : Math.min(5, 3 + (this.depth > 2)),
      used = new Map();
    let at = [r.int(0, 2), r.int(0, 2)];
    const add = (slot, parent, side) => {
      const w = r.int(9, 11),
        h = r.int(9, 10),
        x = 3 + slot[0] * 15 + Math.floor((11 - w) / 2),
        z = 3 + slot[1] * 15 + Math.floor((11 - h) / 2);
      const room = {
        id: this.rooms.length,
        slot,
        x,
        z,
        w,
        h,
        cx: x + w / 2,
        cz: z + h / 2,
        side,
        links: [],
        visited: false,
        kind: 'hall',
      };
      this.rooms.push(room);
      used.set(slot + '', room.id);
      for (let b = z; b < z + h; b++)
        for (let a = x; a < x + w; a++) {
          this.cells[this.i(a, b)] = FLOOR;
          this.roomOf[this.i(a, b)] = room.id;
        }
      if (parent) this.link(parent, room);
      return room;
    };
    const near = s =>
      DIRS.map(d => [s[0] + d[0], s[1] + d[1]]).filter(
        s => s[0] >= 0 && s[1] >= 0 && s[0] < 3 && s[1] < 3 && !used.has(s + ''),
      );
    let last = add(at, null);
    for (let n = 1; n < main; n++) {
      const open = near(last.slot);
      if (!open.length) return false;
      last = add(r.pick(open), last);
    }
    const exit = last;
    exit.kind = 'exit';
    this.exit = exit;
    this.start = this.rooms[0];
    this.start.kind = 'start';
    // One optional room, or two while the main way is short. More would push a floor past two minutes.
    const sides = this.depth === 2 && r.chance(0.5) ? 2 : 1;
    for (let n = 0; n < sides; n++) {
      const host = this.rooms.filter(q => q !== exit && !q.side && near(q.slot).length);
      if (!host.length) return false;
      const h = n ? r.pick(host) : host.find(q => q.id === main - 2) || r.pick(host);
      add(r.pick(near(h.slot)), h, true).kind = n ? 'cells' : 'vault';
    }
    const vault = this.rooms.find(q => q.kind === 'vault');
    const before = this.rooms[main - 2];
    if (this.boss) before.kind = 'boss';
    this.keyRoom = this.boss ? before : vault;
    for (let z = 0; z < SIZE; z++)
      for (let x = 0; x < SIZE; x++)
        if (!this.cells[this.i(x, z)]) {
          near: for (let b = -1; b < 2; b++)
            for (let a = -1; a < 2; a++)
              if (this.get(x + a, z + b) === FLOOR) {
                this.cells[this.i(x, z)] = WALL;
                break near;
              }
        }
    this.furnish();
    return this.connected();
  }

  link(a, b) {
    const alongX = a.slot[1] === b.slot[1],
      r = this.rand;
    const [p, q] = (alongX ? a.x < b.x : a.z < b.z) ? [a, b] : [b, a];
    const lane = alongX
      ? r.int(Math.max(a.z, b.z) + 2, Math.min(a.z + a.h, b.z + b.h) - 4)
      : r.int(Math.max(a.x, b.x) + 2, Math.min(a.x + a.w, b.x + b.w) - 4);
    const from = alongX ? p.x + p.w : p.z + p.h,
      to = alongX ? q.x : q.z;
    for (let n = from; n < to; n++)
      for (let k = 0; k < 2; k++) this.cells[alongX ? this.i(n, lane + k) : this.i(lane + k, n)] = FLOOR;
    const mid = Math.floor((from + to) / 2);
    const link = { a: a.id, b: b.id, alongX, lane, from, to, mid };
    this.links.push(link);
    a.links.push(link);
    b.links.push(link);
  }

  // Walls with floor just behind them would hide it from the camera, so they are cut down.
  low(x, z) {
    for (let b = 0; b < 4; b++)
      for (let a = 0; a < 4; a++) if ((a || b) && a + b < 6 && this.get(x - a, z - b) === FLOOR) return true;
    return false;
  }

  furnish() {
    const r = this.rand,
      D = this.depth;
    const mouth = new Uint8Array(SIZE * SIZE);
    for (const l of this.links) {
      for (let n = l.from - 3; n < l.to + 3; n++)
        for (let k = -1; k < 3; k++) mouth[l.alongX ? this.i(n, l.lane + k) : this.i(l.lane + k, n)] = 1;
      const locked = l.b === this.exit.id;
      this.doors.push({
        x: l.alongX ? l.mid + 0.5 : l.lane + 1,
        z: l.alongX ? l.lane + 1 : l.mid + 0.5,
        alongX: l.alongX,
        locked,
        open: 0,
        wanted: false,
        cells: [0, 1].map(k => (l.alongX ? [l.mid, l.lane + k] : [l.lane + k, l.mid])),
      });
    }
    const put = (kind, x, z, o = {}) => {
      this.block[this.i(x, z)] = o.soft ? 0 : 1;
      const p = { kind, x: x + 0.5, z: z + 0.5, r: 0.42, rot: r() * 6.28, seed: r(), ...o };
      this.props.push(p);
      return p;
    };
    const ok = (x, z) => this.free(x, z) && !mouth[this.i(x, z)];
    for (const q of this.rooms) {
      const X = q.x + q.w - 1,
        Z = q.z + q.h - 1;
      // Lit torches hang on the two far walls, which the camera always sees.
      const spots = [];
      for (let x = q.x + 1; x < X; x++)
        if (this.get(x, q.z - 1) === WALL && !this.low(x, q.z - 1))
          spots.push({ x: x + 0.5, z: q.z + 0.06, dx: 0, dz: 1 });
      for (let z = q.z + 1; z < Z; z++)
        if (this.get(q.x - 1, z) === WALL && !this.low(q.x - 1, z))
          spots.push({ x: q.x + 0.06, z: z + 0.5, dx: 1, dz: 0 });
      const north = spots.filter(s => s.dz),
        west = spots.filter(s => s.dx);
      for (const set of [north, west])
        if (set.length)
          this.lights.push({ kind: 'torch', room: q.id, y: 1.55, ...set[Math.floor(set.length * r.range(0.3, 0.7))] });
      const decor = spots.filter(s => this.lights.every(l => Math.hypot(l.x - s.x, l.z - s.z) > 1.3));
      for (let n = 0; n < 4 && decor.length; n++) {
        const s = decor.splice(r.int(0, decor.length - 1), 1)[0];
        this.props.push({
          kind: n < 2 ? 'banner' : this.theme === 3 ? 'chain' : 'cobweb',
          x: s.x,
          z: s.z,
          dx: s.dx,
          dz: s.dz,
          wall: true,
          seed: r(),
        });
      }
      if (q.kind === 'exit') {
        const sx = Math.floor(q.cx) - 1;
        this.stairs = { x: sx + 1, z: q.z + 1, w: 2, d: 2 };
        for (let a = -1; a < 3; a++) for (let b = 0; b < 3; b++) mouth[this.i(sx + a, q.z + b)] = 1;
        this.lights = this.lights.filter(l => !(l.room === q.id && l.dz && Math.abs(l.x - sx - 1) < 1.5));
        const px = X - 1,
          pz = q.z + Math.floor(q.h / 2);
        put('shrine', px, pz, { rot: -Math.PI / 2 });
        this.shrine = { x: px + 0.5, z: pz + 0.5 };
        for (const [a, b] of [
          [-1, 0],
          [0, 1],
          [0, -1],
          [-1, 1],
          [-1, -1],
        ])
          mouth[this.i(px + a, pz + b)] = 1;
        this.lights.push({ kind: 'rune', room: q.id, x: px + 0.5, z: pz + 0.5, y: 1.3 });
      }
      // Pillars keep to a symmetric plan, or stand aside for cells and doors.
      if ((q.kind !== 'boss' && q.kind !== 'start') || D > 1)
        for (const [a, b] of [
          [2, 2],
          [q.w - 3, 2],
          [2, q.h - 3],
          [q.w - 3, q.h - 3],
        ])
          if (r.chance(q.kind === 'boss' ? 1 : 0.6) && ok(q.x + a, q.z + b))
            put('pillar', q.x + a, q.z + b, { tall: true, rot: 0 });
      const braziers = Math.max(
        q.kind === 'boss' ? 2 : 1,
        3 - this.lights.filter(l => l.room === q.id && l.kind === 'torch').length,
      );
      for (let n = 0, t = 0; n < braziers && t < 40; t++) {
        const x = r.int(q.x + 1, X - 1),
          z = r.int(q.z + Math.floor(q.h / 2), Z - 1);
        if (ok(x, z) && !(q === this.start && Math.hypot(x - q.cx, z - q.cz) < 2)) {
          put('brazier', x, z);
          this.lights.push({ kind: 'brazier', room: q.id, x: x + 0.5, z: z + 0.5, y: 1.0 });
          n++;
        }
      }
      if ((q.kind === 'cells' || this.theme === 1) && q.kind !== 'exit' && q.kind !== 'boss')
        for (let x = q.x; x < q.x + 4; x++)
          if (ok(x, q.z + 2)) {
            if (x !== q.x + 2) put('bars', x, q.z + 2, { rot: 0, tall: true });
          }
      if (q.id % 2)
        this.lights.push({ kind: 'moon', room: q.id, x: q.cx + r.range(-2, 2), z: q.cz + r.range(-1, 2), y: 4 });
      const edge = [];
      for (let z = q.z; z <= Z; z++)
        for (let x = q.x; x <= X; x++)
          if ((x === q.x || z === q.z || x === X || z === Z) && ok(x, z)) edge.push([x, z]);
      const kinds = [
        ['crate', 'barrel', 'crate', 'rubble', 'barrel'],
        ['barrel', 'crate', 'bones', 'rubble'],
        ['sarcophagus', 'bones', 'skulls', 'rubble'],
        ['anvil', 'crate', 'coal', 'barrel'],
      ][this.theme];
      for (let n = 0, m = r.int(6, 9); n < m && edge.length; n++) {
        const [x, z] = edge.splice(r.int(0, edge.length - 1), 1)[0];
        if (!ok(x, z)) continue;
        put(r.pick(kinds), x, z);
        const next = edge.findIndex(e => Math.abs(e[0] - x) + Math.abs(e[1] - z) === 1);
        if (next >= 0 && r.chance(0.5)) {
          const [a, b] = edge.splice(next, 1)[0];
          if (ok(a, b)) put(r.pick(kinds), a, b);
        }
      }
      for (let n = 0; n < 7; n++) {
        const x = r.int(q.x, X),
          z = r.int(q.z, Z);
        if (ok(x, z))
          this.props.push({
            kind: r.chance(0.5) ? 'bones' : 'pebbles',
            x: x + r(),
            z: z + r(),
            rot: r() * 6.28,
            seed: r(),
            soft: true,
            r: 0,
          });
      }
      const pools = this.theme === 1 ? 5 : 2;
      for (let n = 0; n < pools; n++)
        this.pools.push({
          x: r.range(q.x + 1.5, X - 0.5),
          z: r.range(q.z + 1.5, Z - 0.5),
          r: r.range(0.6, this.theme === 1 ? 1.7 : 1.05),
          seed: r(),
        });
      const chests = q.kind === 'vault' ? 2 : q.kind === 'start' ? 1 : q.kind === 'exit' ? 0 : r.chance(0.6) ? 1 : 0;
      for (let n = 0, t = 0; n < chests && t < 60; t++) {
        const x = r.int(q.x + 1, X - 1),
          z = r.chance(0.6) ? q.z : r.int(q.z + 1, Z - 1);
        if (ok(x, z)) {
          this.block[this.i(x, z)] = 1;
          this.chests.push({
            x: x + 0.5,
            z: z + 0.5,
            room: q.id,
            open: false,
            t: 0,
            gold: r.int(7, 11) + D,
            potion: q.kind === 'start' || r.chance(0.45),
          });
          n++;
        }
      }
      if (q.kind !== 'start' && q.kind !== 'exit' && q.kind !== 'boss' && r.chance(0.75))
        for (let n = 0, t = 0; n < 3 && t < 50; t++) {
          const x = r.int(q.x + 2, X - 2),
            z = r.int(q.z + 2, Z - 2);
          if (ok(x, z) && !this.traps.some(p => p.x === x + 0.5 && p.z === z + 0.5)) {
            this.traps.push({ kind: 'spikes', x: x + 0.5, z: z + 0.5, t: n * 0.5, up: 0, room: q.id });
            n++;
          }
        }
      const count =
        q.kind === 'boss' ? 2 : q.kind === 'start' ? 4 : q.kind === 'exit' ? 4 : Math.min(9, 5 + Math.floor(D / 2));
      const pack = r.pick(['skeleton', 'rat', 'slime']);
      for (let n = 0, t = 0; n < count && t < 90; t++) {
        const x = r.int(q.x + 1, X - 1),
          z = r.int(q.z + 1, Z - 1);
        if (!ok(x, z) || (q === this.start && Math.hypot(x - q.cx, z - q.cz) < 2.6)) continue;
        const type =
          q === this.start
            ? ['rat', 'skeleton', 'slime', 'rat'][n]
            : r.chance(0.5)
              ? pack
              : r.pick(['skeleton', 'rat', 'slime']);
        this.spawns.push({ type, x: x + 0.5, z: z + 0.5, room: q.id });
        n++;
      }
      if (q.kind === 'boss') this.spawns.push({ type: 'boss', x: q.cx, z: q.cz, room: q.id });
    }
    for (const l of this.links)
      if (l.b !== this.exit.id) {
        const k = l.to - 0.5;
        this.spawns.push({
          type: r.pick(['rat', 'slime', 'skeleton']),
          x: l.alongX ? k : l.lane + 1,
          z: l.alongX ? l.lane + 1 : k,
          room: l.b,
        });
        if (D > 1 && l.to - l.from > 4 && r.chance(0.6))
          this.traps.push({
            kind: 'blade',
            x: l.alongX ? l.from + 1 : l.lane + 1,
            z: l.alongX ? l.lane + 1 : l.from + 1,
            alongX: l.alongX,
            t: r() * 6,
            room: -1,
          });
      }
    const s = this.start;
    this.hero = { x: Math.floor(s.cx) + 0.5, z: Math.floor(s.cz) + 0.5 };
    this.block[this.i(Math.floor(s.cx), Math.floor(s.cz))] = 0;
    this.props = this.props.filter(p => p.soft || p.wall || Math.hypot(p.x - this.hero.x, p.z - this.hero.z) > 0.9);
    for (const c of this.chests)
      if (this.keyRoom.id === c.room && !this.boss && !this.chests.some(q => q.key)) c.key = true;
  }

  // Every room, chest, the shrine and the stairs must be reachable on foot.
  connected() {
    if ((!this.boss && !this.chests.some(c => c.key)) || !this.stairs) return false;
    const seen = this.flood(Math.floor(this.hero.x), Math.floor(this.hero.z), () => true);
    const touch = (x, z) => DIRS.some(d => seen[this.i(Math.floor(x) + d[0], Math.floor(z) + d[1])] < 1e5);
    return (
      this.rooms.every(q => {
        let n = 0,
          f = 0;
        for (let z = q.z; z < q.z + q.h; z++)
          for (let x = q.x; x < q.x + q.w; x++)
            if (this.free(x, z)) {
              f++;
              if (seen[this.i(x, z)] < 1e5) n++;
            }
        return n > f * 0.93;
      }) &&
      this.chests.every(c => touch(c.x, c.z)) &&
      touch(this.shrine.x, this.shrine.z) &&
      touch(this.stairs.x - 0.5, this.stairs.z + 0.5) &&
      this.spawns.every(s => seen[this.i(Math.floor(s.x), Math.floor(s.z))] < 1e5)
    );
  }
  flood(x, z, pass) {
    const out = new Int32Array(SIZE * SIZE).fill(1e6),
      q = [this.i(x, z)];
    out[q[0]] = 0;
    for (let n = 0; n < q.length; n++) {
      const c = q[n],
        a = c % SIZE,
        b = (c - a) / SIZE;
      for (const [dx, dz] of DIRS) {
        const i = this.i(a + dx, b + dz);
        if (out[i] === 1e6 && this.free(a + dx, b + dz) && pass(a + dx, b + dz)) {
          out[i] = out[c] + 1;
          q.push(i);
        }
      }
    }
    return out;
  }
}
