// The demo player. It only produces the same input a person does: a direction and three buttons.
import { SIZE, rng, swing } from './level.js';
import { turn } from './math.js';
const len = Math.hypot;
export class Pilot {
  constructor(game) {
    this.g = game;
    this.rand = rng(game.seed ^ 0x51ed);
    this.newLevel();
  }
  newLevel() {
    this.goal = null;
    this.path = null;
    this.avoid = new Map();
    this.still = 0;
    this.mark = null;
    this.back = 0;
    this.react = 0;
    this.plan = 0;
  }

  route(tx, tz) {
    const g = this.g,
      L = g.level,
      h = g.hero,
      sx = Math.floor(h.x),
      sz = Math.floor(h.z),
      ex = Math.floor(tx),
      ez = Math.floor(tz),
      cost = new Float64Array(SIZE * SIZE).fill(1e9),
      from = new Int32Array(SIZE * SIZE).fill(-1);
    const pass = (x, z) => {
      if (x === ex && z === ez) return L.get(x, z) === 1;
      if (!L.free(x, z)) return false;
      const d = g.doorAt(x, z);
      return !d || !d.locked || h.key;
    };
    const spikes = new Set(L.traps.filter(t => t.kind === 'spikes').map(t => L.i(Math.floor(t.x), Math.floor(t.z))));
    const open = [[0, L.i(sx, sz)]];
    cost[L.i(sx, sz)] = 0;
    const done = new Uint8Array(SIZE * SIZE);
    while (open.length) {
      let b = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[b][0]) b = i;
      const c = open[b][1];
      open[b] = open.at(-1);
      open.pop();
      if (done[c]) continue;
      done[c] = 1;
      const x = c % SIZE,
        z = (c - x) / SIZE;
      if (x === ex && z === ez) break;
      for (let a = -1; a < 2; a++)
        for (let d = -1; d < 2; d++) {
          if ((!a && !d) || !pass(x + a, z + d) || (a && d && (!pass(x + a, z) || !pass(x, z + d)))) continue;
          const i = L.i(x + a, z + d);
          if (done[i]) continue;
          const v = cost[c] + (a && d ? 1.42 : 1) + (spikes.has(i) ? 12 : 0);
          if (v < cost[i]) {
            cost[i] = v;
            from[i] = c;
            open.push([v + len(x + a - ex, z + d - ez), i]);
          }
        }
    }
    const end = L.i(ex, ez);
    if (cost[end] > 1e8) return null;
    const out = [];
    for (let c = end; c !== L.i(sx, sz); c = from[c]) out.unshift([(c % SIZE) + 0.5, Math.floor(c / SIZE) + 0.5]);
    out.cost = cost[end];
    return out;
  }
  follow(goal, dt) {
    const g = this.g,
      h = g.hero;
    this.plan -= dt;
    if (!this.path || this.plan <= 0) {
      this.path = this.route(goal.x, goal.z);
      this.plan = 0.35;
      if (!this.path) {
        this.avoid.set(goal.key, g.time + 6);
        this.goal = null;
        return [0, 0];
      }
    }
    const p = this.path;
    while (p.length > 1 && len(p[0][0] - h.x, p[0][1] - h.z) < 0.35) p.shift();
    let to = p[0] || [goal.x, goal.z];
    const safe = (x, z) => !g.level.traps.some(t => t.kind === 'spikes' && this.cross(h.x, h.z, x, z, t.x, t.z) < 0.85);
    for (let i = Math.min(6, p.length - 1); i > 0; i--)
      if (g.clear(h.x, h.z, p[i][0], p[i][1], 0.36) && safe(...p[i])) {
        to = p[i];
        break;
      }
    const dx = to[0] - h.x,
      dz = to[1] - h.z,
      d = len(dx, dz) || 1;
    // Waits for a blade to swing past, and for spikes to fall.
    for (const t of g.level.traps) {
      const q = len(t.x - h.x, t.z - h.z);
      if (t.kind === 'blade' && q < 2.3 && q > 0.9 && (t.x - h.x) * dx + (t.z - h.z) * dz > 0) {
        const next = swing(t.t + 0.3);
        if (Math.abs(next) < 0.95 && this.held < 2.5) {
          this.held += dt;
          return [0, 0];
        }
      }
      if (t.kind === 'spikes' && q < 1.15 && q > 0.7 && (t.up > 0 || t.warn) && (t.x - h.x) * dx + (t.z - h.z) * dz > 0)
        return [0, 0];
    }
    this.held = Math.max(0, (this.held || 0) - dt * 0.5);
    return [dx / d, dz / d];
  }
  cross(ax, az, bx, bz, x, z) {
    const dx = bx - ax,
      dz = bz - az,
      l = dx * dx + dz * dz || 1,
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
    return len(ax + dx * t - x, az + dz * t - z);
  }

  choose() {
    const g = this.g,
      h = g.hero,
      L = g.level,
      list = [],
      add = (kind, x, z, bias, key = kind + x + ',' + z) => {
        if ((this.avoid.get(key) || 0) > g.time) return;
        const r = this.route(x, z);
        if (r) list.push({ kind, x, z, key, score: r.cost + bias });
      };
    for (const p of g.drops)
      if (p.t > 0.5)
        add(
          p.kind === 'key' ? 'take the key' : p.kind === 'potion' ? 'take a potion' : 'collect gold',
          p.x,
          p.z,
          p.kind === 'coin' ? 1 : -4,
          'drop' + p.id,
        );
    for (const c of L.chests) if (!c.open && L.rooms[c.room].visited) add('open a chest', c.x, c.z, -3);
    for (const r of L.rooms)
      if (!r.visited && (r !== L.exit || h.key || !g.level.doors.some(d => d.locked))) {
        const spot = this.spot(r);
        add(
          r === L.exit ? 'unlock the stairs' : 'explore',
          spot[0],
          spot[1],
          r === L.exit ? 14 : 4 + this.rand() * 4,
          'room' + r.id,
        );
      }
    if (L.exit.visited && h.gold >= g.price()) add('pray at the shrine', L.shrine.x, L.shrine.z, -20);
    if (L.exit.visited) add('descend', L.stairs.x - 0.5, L.stairs.z - 0.3, 9);
    if (g.boss && g.boss.awake) add('slay the warden', g.boss.x, g.boss.z, -8, 'boss');
    const awake = g.foes.filter(f => f.awake);
    if (awake.length) {
      const f = awake.sort((a, b) => len(a.x - h.x, a.z - h.z) - len(b.x - h.x, b.z - h.z))[0];
      add('hunt', f.x, f.z, 2, 'foe' + f.id);
    }
    if (!list.length) {
      this.avoid.clear();
      return null;
    }
    return list.sort((a, b) => a.score - b.score)[0];
  }
  spot(r) {
    const L = this.g.level;
    for (let k = 0; k < 6; k++)
      for (let a = -k; a <= k; a++)
        for (let b = -k; b <= k; b++) {
          const x = Math.floor(r.cx) + a,
            z = Math.floor(r.cz) + b;
          if (L.free(x, z)) return [x + 0.5, z + 0.5];
        }
    return [r.cx, r.cz];
  }

  think(dt) {
    const g = this.g,
      h = g.hero,
      out = { x: 0, z: 0 };
    // Watchdog: six seconds without progress pick a new goal.
    const sum =
      g.slain * 50 +
      h.gold +
      g.level.chests.filter(c => c.open).length * 9 +
      g.level.rooms.filter(r => r.visited).length * 30 -
      g.foes.reduce((s, f) => s + f.hp, 0) +
      h.hp +
      h.potions;
    const m = this.mark;
    if (!m || sum !== m.sum || len(h.x - m.x, h.z - m.z) > 2.5) {
      this.mark = { sum, x: h.x, z: h.z };
      this.still = 0;
    } else if ((this.still += dt) > 6) {
      this.still = 0;
      if (this.goal) this.avoid.set(this.goal.key, g.time + 8);
      this.goal = null;
      this.path = null;
      this.shun = this.target;
      this.shunUntil = g.time + 4;
    }
    const seen = g.foes
      .filter(
        f =>
          f.awake &&
          len(f.x - h.x, f.z - h.z) < 6.5 &&
          !(f === this.shun && g.time < this.shunUntil) &&
          g.clear(h.x, h.z, f.x, f.z, 0.12),
      )
      .map(f => ({ f, d: len(f.x - h.x, f.z - h.z) }));
    if (this.dodge(seen, out, dt)) return out;
    if (h.hp <= Math.max(2, h.max * 0.4) && h.potions > 0) {
      const near = seen.some(s => s.d < 1.9);
      if (!near || this.rand() < 0.03) {
        this.goal = { kind: 'drink a potion', key: 'drink', x: h.x, z: h.z };
        out.drink = true;
        if (near) this.away(seen, out);
        return out;
      }
      this.away(seen, out);
      if (h.cool <= 0 && this.rand() < 0.08) out.dodge = true;
      if (h.state === 'move' && (this.flee = (this.flee || 0) + dt) < 1.6) return out;
      out.drink = true;
      if (this.flee > 2.4) this.flee = 0;
      return out;
    }
    if (seen.length) {
      this.fight(seen, out, dt);
      return out;
    }
    if (this.goal && (this.goal.kind.startsWith('fight') || this.goal.key === 'drink')) {
      this.goal = null;
      this.path = null;
    }
    this.review = (this.review || 0) - dt;
    if (!this.goal || this.review <= 0 || this.reached()) {
      const was = this.goal && this.goal.key;
      this.review = 1.1;
      const next = this.choose();
      if (
        next &&
        (!this.goal || this.reached() || next.score < (this.goal.score || 0) - 3 || (next.key !== was && this.gone()))
      ) {
        this.goal = next;
        this.path = null;
      } else if (!next) this.goal = null;
    }
    if (this.goal) [out.x, out.z] = this.follow(this.goal, dt);
    if (this.goal && this.goal.kind === 'pray at the shrine' && g.blessing > 0.7) {
      out.attack = true;
      out.x = out.z = 0;
    }
    return out;
  }
  gone() {
    const g = this.goal,
      G = this.g;
    if (g.key.startsWith('drop')) return !G.drops.some(d => 'drop' + d.id === g.key);
    if (g.kind === 'open a chest') return G.level.chests.some(c => c.open && c.x === g.x && c.z === g.z);
    if (g.key.startsWith('room')) return G.level.rooms[+g.key.slice(4)].visited;
    if (g.key.startsWith('foe') || g.key === 'boss') return true;
    if (g.kind === 'pray at the shrine') return G.hero.gold < G.price();
    return false;
  }
  reached() {
    const g = this.goal,
      h = this.g.hero;
    return this.gone() || g.key === 'drink' || (!g.kind.startsWith('pray') && len(g.x - h.x, g.z - h.z) < 0.25);
  }
  away(seen, out) {
    const h = this.g.hero;
    let x = 0,
      z = 0;
    for (const s of seen) {
      const w = 1 / (s.d * s.d + 0.1);
      x += (h.x - s.f.x) * w;
      z += (h.z - s.f.z) * w;
    }
    this.open(out, Math.atan2(x, z));
  }
  // The most open heading close to the wanted one.
  open(out, a) {
    const g = this.g,
      h = g.hero;
    let best = -1e9,
      pick = a;
    for (let n = -4; n <= 4; n++) {
      const b = a + n * 0.5,
        x = Math.sin(b),
        z = Math.cos(b);
      let free = 0;
      for (let k = 0.5; k <= 2.5; k += 0.5) {
        if (!g.clear(h.x, h.z, h.x + x * k, h.z + z * k, 0.3)) break;
        free = k;
      }
      for (const t of g.level.traps)
        if (t.kind === 'spikes' && this.cross(h.x, h.z, h.x + x * 2, h.z + z * 2, t.x, t.z) < 0.7) free -= 1;
      const s = free - Math.abs(n) * 0.32;
      if (s > best) {
        best = s;
        pick = b;
      }
    }
    out.x = Math.sin(pick);
    out.z = Math.cos(pick);
  }
  dodge(seen, out, dt) {
    const g = this.g,
      h = g.hero;
    if (h.cool > 0 || h.state === 'roll' || h.state === 'hurt') return false;
    let danger = null;
    for (const { f, d } of seen) {
      if (
        f.type === 'skeleton' &&
        f.state === 'windup' &&
        f.t > 0.46 &&
        d < 1.7 &&
        Math.abs(turn(f.dir, Math.atan2(h.x - f.x, h.z - f.z))) < 1.1
      )
        danger = f;
      if (f.type === 'rat' && f.state === 'dart' && d < 1.5) danger = f;
      if (
        f.type === 'boss' &&
        ((f.state === 'slam' && f.t > 0.45 && len(h.x - f.ax, h.z - f.az) < 2.1) || (f.state === 'charge' && d < 3.4))
      )
        danger = f;
      if (f.type.startsWith('slime') && f.state === 'hop' && f.t < 0.25 && d < 1.3 && h.state !== 'attack') danger = f;
    }
    if (!danger) return false;
    // A good player, not a perfect one: each threat is judged once.
    const key = danger.id + ':' + Math.floor(danger.age - danger.t);
    if (this.judged === key) return false;
    this.judged = key;
    if (this.rand() > (danger.type === 'boss' ? 0.88 : 0.68)) return false;
    const a = Math.atan2(h.x - danger.x, h.z - danger.z),
      through = danger.type === 'skeleton' && this.rand() < 0.35;
    this.open(
      out,
      danger.state === 'charge' || danger.state === 'dart'
        ? a + (Math.PI / 2) * (this.rand() < 0.5 ? 1 : -1)
        : through
          ? a + 2.3
          : a + (this.rand() - 0.5) * 1.2,
    );
    out.dodge = true;
    return true;
  }
  fight(seen, out, dt) {
    const g = this.g,
      h = g.hero;
    for (const s of seen)
      s.v =
        s.d +
        (s.f === this.target ? -0.7 : 0) +
        (s.f.type === 'skeleton' && s.f.state === 'windup' ? -0.4 : 0) +
        (s.f.type === 'boss' ? 0.5 : 0) +
        s.f.hp * 0.03;
    seen.sort((a, b) => a.v - b.v);
    const { f, d } = seen[0];
    this.target = f;
    const name = { rat: 'a rat', skeleton: 'a skeleton', slime: 'a slime', slimelet: 'a slime', boss: 'the warden' }[
      f.type
    ];
    if (!this.goal || this.goal.key !== 'foe!' + f.id) {
      this.goal = { kind: 'fight ' + name, key: 'foe!' + f.id, x: f.x, z: f.z };
      this.path = null;
    }
    const dx = f.x - h.x,
      dz = f.z - h.z,
      reach = 1.28 + f.r;
    this.back -= dt;
    const bossBusy = f.type === 'boss' && (f.state === 'slam' || f.state === 'aim');
    if (bossBusy && d < 2.9) {
      this.away(seen, out);
      return;
    }
    if (h.state === 'attack') {
      if (d < reach + 0.35) out.attack = true;
      out.x = dx / d;
      out.z = dz / d;
      return;
    }
    if (this.back > 0) {
      this.away(seen, out);
      out.x *= 0.8;
      out.z *= 0.8;
      return;
    }
    if (this.fought && h.state === 'move') {
      this.fought = false;
      if (this.rand() < 0.35) {
        this.back = 0.22 + this.rand() * 0.2;
        return;
      }
    }
    if (d < reach) {
      out.attack = true;
      out.x = dx / d;
      out.z = dz / d;
      this.fought = true;
      return;
    }
    // Steps around a raised shield instead of beating on it.
    if (f.type === 'skeleton' && f.block > 0.3 && d < 2.4) {
      const s = f.side,
        a = Math.atan2(-dx, -dz) + s * 0.9,
        x = f.x + Math.sin(a) * 1.25,
        z = f.z + Math.cos(a) * 1.25;
      if (g.clear(h.x, h.z, x, z, 0.3)) {
        const l = len(x - h.x, z - h.z);
        if (l > 0.2) {
          out.x = (x - h.x) / l;
          out.z = (z - h.z) / l;
          return;
        }
      }
    }
    if (g.clear(h.x, h.z, f.x, f.z, 0.34)) {
      out.x = dx / d;
      out.z = dz / d;
    } else {
      this.goal.x = f.x;
      this.goal.z = f.z;
      const goal = this.goal;
      [out.x, out.z] = this.follow(goal, dt);
    }
  }
}
