// Rules of the game. No rendering here, so tests can play minutes in seconds.
import { Level, SIZE, rng, swing } from './level.js';
import { Pilot } from './pilot.js';
import { TAU, clamp, turn } from './math.js';
export const STEP = 1 / 60;
const len = Math.hypot;
export const COMBO = [
  { time: 0.36, from: 0.1, to: 0.2, arc: 1.15, reach: 1.55, dmg: 1, push: 3.2 },
  { time: 0.38, from: 0.1, to: 0.22, arc: 1.3, reach: 1.6, dmg: 1, push: 3.6, torch: true },
  { time: 0.54, from: 0.19, to: 0.31, arc: 1.5, reach: 1.8, dmg: 2, push: 7, heavy: true },
];
const WARES = { heart: 'MORE HEART', sword: 'SHARPER SWORD', torch: 'BRIGHTER TORCH' };
export const KINDS = {
  rat: { r: 0.26, hp: 2, speed: 4.3, mass: 0.5, gold: 1 },
  skeleton: { r: 0.33, hp: 4, speed: 1.9, mass: 1, gold: 2 },
  slime: { r: 0.42, hp: 3, speed: 0, mass: 1.1, gold: 2 },
  slimelet: { r: 0.27, hp: 1, speed: 0, mass: 0.5, gold: 1 },
  boss: { r: 0.72, hp: 30, speed: 1.7, mass: 8, gold: 25 },
};

// Shared with the view, so a warning never lasts longer than the blow it announces.
export const WARDEN = { radius: 1.75, slam: 1, lift: 0.6, fall: 0.8, rage: f => (f.hp < f.max / 2 ? 0.8 : 1) };
// How far the hammer is up and how far it has come down. It lands when fall reaches 1.
export const slamPose = f => {
  const t = f.t / WARDEN.rage(f);
  return {
    t: t / WARDEN.slam,
    lift: clamp(t / WARDEN.lift, 0, 1),
    fall: clamp((t - WARDEN.fall) / (WARDEN.slam - WARDEN.fall), 0, 1),
  };
};
export const SKELETON = { rise: 0.8, stagger: 0.32, windup: 0.66, recover: 0.7 };
// The death card: when a press may skip it, and when it leaves alone.
export const HERO = { roll: 0.36, flinch: 0.26 };
export const CARD = { skip: 0.7, rest: 0.6, leave: 5.5 };

export class Game {
  constructor(seed = 1, options = {}) {
    this.seed = seed >>> 0;
    this.runs = 0;
    this.events = [];
    this.options = options;
    this.input = { x: 0, z: 0 };
    this.control = 'attract';
    this.idle = 0;
    this.rest = 9;
    this.pilot = new Pilot(this);
    this.totals = { deaths: 0, descents: 0, upgrades: 0, chests: 0, potions: 0, dodges: 0, keys: 0, fight: 0, time: 0 };
    this.reset();
  }
  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }
  reset() {
    this.runs++;
    this.rand = rng(this.seed * 31 + this.runs * 977);
    this.hero = {
      x: 0,
      z: 0,
      r: 0.31,
      dir: 0.8,
      hp: 5,
      max: 5,
      sword: 0,
      torch: 0,
      heart: 0,
      gold: 0,
      potions: 2,
      key: false,
      state: 'move',
      t: 0,
      combo: 0,
      queued: false,
      cool: 0,
      safe: 0,
      vx: 0,
      vz: 0,
      walk: 0,
      speed: 0,
      kx: 0,
      kz: 0,
      roll: [0, 1],
    };
    this.depth = 1;
    this.slain = 0;
    this.mode = 'play';
    this.card = 0;
    this.freeze = 0;
    this.enter(1);
    this.hero.safe = 2;
  }
  enter(depth) {
    this.depth = depth;
    this.level = new Level(depth, this.seed + this.runs * 131);
    this.fade = 0;
    this.time = 0;
    this.quiet = 0;
    this.lull = 0;
    this.risen = 0;
    Object.assign(this.hero, {
      x: this.level.hero.x,
      z: this.level.hero.z,
      key: false,
      state: 'move',
      t: 0,
      kx: 0,
      kz: 0,
    });
    this.foes = [];
    this.drops = [];
    this.marks = [];
    this.id = 0;
    this.field = null;
    this.fieldCell = -1;
    this.boss = null;
    for (const s of this.level.spawns) this.spawn(s.type, s.x, s.z, s.room);
    this.pilot.newLevel();
    this.arrival = depth > 1 ? 2.8 : 0;
    this.emit('level', { depth });
  }
  spawn(type, x, z, room = -1) {
    const k = KINDS[type],
      scale = 1 + (this.depth - 1) * (type === 'boss' ? 0.08 : 0.06),
      hp = Math.round(k.hp * scale);
    const f = {
      id: ++this.id,
      type,
      x,
      z,
      r: k.r,
      hp,
      max: hp,
      dir: this.rand() * TAU,
      state: 'idle',
      t: this.rand() * 2,
      kx: 0,
      kz: 0,
      walk: 0,
      flash: 0,
      fear: 0,
      room,
      awake: false,
      block: 0,
      cool: this.rand(),
      side: this.rand() < 0.5 ? 1 : -1,
      y: 0,
      hx: x,
      hz: z,
      age: 0,
    };
    this.foes.push(f);
    if (type === 'boss') this.boss = f;
    return f;
  }
  say(text) {
    this.line = { text, t: 2.6 };
    this.emit('say', { text });
  }

  // --- space -----------------------------------------------------------
  doorAt(x, z) {
    for (const d of this.level.doors) if (d.open < 0.6) for (const c of d.cells) if (c[0] === x && c[1] === z) return d;
    return null;
  }
  solid(x, z) {
    return this.level.get(x, z) !== 1 || this.level.block[this.level.i(x, z)] === 1 || !!this.doorAt(x, z);
  }
  collide(e, r = e.r) {
    for (let n = 0; n < 2; n++) {
      const cx = Math.floor(e.x),
        cz = Math.floor(e.z);
      for (let z = cz - 1; z <= cz + 1; z++)
        for (let x = cx - 1; x <= cx + 1; x++)
          if (this.solid(x, z)) {
            const px = clamp(e.x, x, x + 1),
              pz = clamp(e.z, z, z + 1),
              dx = e.x - px,
              dz = e.z - pz,
              d = len(dx, dz);
            if (d >= r) continue;
            if (d > 1e-5) {
              e.x = px + (dx / d) * r;
              e.z = pz + (dz / d) * r;
            } else {
              const sides = [
                [e.x - x + r, -1, 0],
                [x + 1 - e.x + r, 1, 0],
                [e.z - z + r, 0, -1],
                [z + 1 - e.z + r, 0, 1],
              ]
                .filter(s => !this.solid(x + s[1], z + s[2]))
                .sort((a, b) => a[0] - b[0])[0];
              if (sides) {
                e.x += sides[1] * sides[0];
                e.z += sides[2] * sides[0];
              }
            }
          }
    }
  }
  clear(ax, az, bx, bz, r = 0.3) {
    const d = len(bx - ax, bz - az),
      n = Math.ceil(d / 0.2),
      ox = d ? (-(bz - az) / d) * r : 0,
      oz = d ? ((bx - ax) / d) * r : 0;
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / (n || 1),
        z = az + ((bz - az) * i) / (n || 1);
      for (const s of r ? [-1, 0, 1] : [0])
        if (this.solid(Math.floor(x + ox * s), Math.floor(z + oz * s))) return false;
    }
    return true;
  }
  move(e, dx, dz) {
    const n = Math.ceil(len(dx, dz) / 0.15) || 1;
    for (let i = 0; i < n; i++) {
      e.x += dx / n;
      e.z += dz / n;
      this.collide(e);
    }
  }

  // --- player input ----------------------------------------------------
  // Keys, touch and gamepad arrive here. The first input only hands over control.
  press(name) {
    if (this.hammering()) return;
    if (this.takeover()) return;
    if (name === 'attack') this.input.attack = true;
    if (name === 'dodge') this.input.dodge = true;
    if (name === 'drink') this.input.drink = true;
  }
  // Someone still fighting when the hero falls must not skip the card by accident: a press counts after a short rest.
  hammering() {
    const busy = this.mode === 'dead' && this.rest < CARD.rest;
    this.rest = 0;
    return busy;
  }
  takeover() {
    this.idle = 0;
    let used = false;
    if (this.mode === 'dead' && this.card > CARD.skip) {
      this.reset();
      used = true;
    }
    if (this.control === 'player') return used;
    this.control = 'player';
    this.input = { x: 0, z: 0 };
    this.emit('control', { mode: 'player' });
    return true;
  }
  release() {
    this.control = 'attract';
    this.input = { x: 0, z: 0 };
    this.pilot.goal = null;
    this.emit('control', { mode: 'attract' });
  }
  steer(x, z) {
    if (!x && !z) {
      if (this.control === 'player') {
        this.input.x = 0;
        this.input.z = 0;
      }
      return;
    }
    if (this.hammering()) return;
    this.takeover();
    this.idle = 0;
    this.input.x = x;
    this.input.z = z;
  }

  step(dt = STEP) {
    this.totals.time += dt;
    this.rest += dt;
    if (this.line && (this.line.t -= dt) <= 0) this.line = null;
    if (this.control === 'player') {
      this.idle = this.input.x || this.input.z ? 0 : this.idle + dt;
      if (this.idle > 4) {
        this.release();
        this.say('THE DEMO PLAYS ON');
      }
    }
    if (this.mode === 'dead') {
      this.card += dt;
      if (this.card > CARD.leave) this.reset();
      return;
    }
    if (this.mode === 'stairs') {
      this.fade += dt;
      if (this.fade > 0.9) {
        this.totals.descents++;
        this.mode = 'play';
        this.hero.hp = Math.min(this.hero.max, this.hero.hp + 1);
        this.enter(this.depth + 1);
      }
      return;
    }
    this.arrival = Math.max(0, this.arrival - dt);
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.time += dt;
    const input = this.control === 'player' ? this.input : this.pilot.think(dt);
    this.pray(input);
    this.stepHero(input, dt);
    this.input.attack = this.input.dodge = this.input.drink = false;
    if (this.mode !== 'play') return;
    this.stepDoors(dt);
    this.stepTraps(dt);
    this.stepFoes(dt);
    this.stepDrops(dt);
    this.stepPlaces(dt);
  }

  stepHero(input, dt) {
    const h = this.hero;
    h.t += dt;
    h.cool -= dt;
    h.safe -= dt;
    let mx = input.x || 0,
      mz = input.z || 0;
    const m = len(mx, mz);
    if (m > 1) {
      mx /= m;
      mz /= m;
    }
    if (input.dodge && h.cool <= 0 && h.state !== 'roll' && h.state !== 'hurt') {
      const d = m > 0.1 ? Math.atan2(mx, mz) : h.dir;
      h.roll = [Math.sin(d), Math.cos(d)];
      h.dir = d;
      h.state = 'roll';
      h.t = 0;
      h.cool = 0.85;
      h.safe = Math.max(h.safe, 0.34);
      this.totals.dodges++;
      this.emit('dodge', { x: h.x, z: h.z });
    } else if (input.attack && (h.state === 'move' || h.state === 'attack')) {
      if (h.state === 'attack') h.queued = true;
      else this.swing(0, mx, mz);
    } else if (input.drink && h.state === 'move') {
      if (h.potions > 0 && h.hp < h.max) {
        h.state = 'drink';
        h.t = 0;
      } else this.say(h.potions ? 'HEALTH IS FULL' : 'NO POTIONS LEFT');
    }
    let speed = 0;
    if (h.state === 'move') speed = 4;
    if (h.state === 'drink') {
      speed = 1.5;
      if (h.t > 0.55) {
        h.potions--;
        h.hp = Math.min(h.max, h.hp + 3);
        h.state = 'move';
        this.totals.potions++;
        this.emit('potion', { x: h.x, z: h.z });
      }
    }
    if (h.state === 'hurt' && h.t > HERO.flinch) h.state = 'move';
    if (h.state === 'attack') {
      const c = COMBO[h.combo];
      speed = 0.7;
      if (h.t < c.from + 0.05) this.move(h, Math.sin(h.dir) * 2.2 * dt, Math.cos(h.dir) * 2.2 * dt);
      if (h.t >= c.from && h.t <= c.to) this.sweep(c);
      if (h.t > c.time * 0.8 && h.queued && h.combo < 2) this.swing(h.combo + 1, mx, mz);
      else if (h.t > c.time) {
        h.state = 'move';
        h.t = 0;
      }
    }
    if (h.state === 'roll') {
      const k = 8.6 * (1 - h.t / 0.46);
      this.move(h, h.roll[0] * k * dt, h.roll[1] * k * dt);
      if (h.t > HERO.roll) {
        h.state = 'move';
        h.t = 0;
      }
    }
    const ox = h.x,
      oz = h.z;
    if (speed && m > 0.05) {
      this.move(h, mx * speed * dt, mz * speed * dt);
      if (h.state === 'move') h.dir += turn(h.dir, Math.atan2(mx, mz)) * Math.min(1, dt * 14);
    }
    const gone = len(h.x - ox, h.z - oz);
    h.speed += (gone / dt - h.speed) * 0.25;
    const before = Math.floor(h.walk / Math.PI);
    h.walk += gone * 3.1;
    if (Math.floor(h.walk / Math.PI) !== before) this.emit('step', { x: h.x, z: h.z });
    if (h.kx || h.kz) {
      this.move(h, h.kx * dt, h.kz * dt);
      h.kx *= 0.86;
      h.kz *= 0.86;
      if (len(h.kx, h.kz) < 0.1) h.kx = h.kz = 0;
    }
  }
  // Sword and torch share one path for the player and the pilot: a small aim help, then an arc.
  swing(n, mx, mz) {
    const h = this.hero;
    if (len(mx, mz) > 0.2) h.dir = Math.atan2(mx, mz);
    let best = null,
      bd = 2.1;
    for (const f of this.foes) {
      const d = len(f.x - h.x, f.z - h.z) - f.r;
      if (d < bd && Math.abs(turn(h.dir, Math.atan2(f.x - h.x, f.z - h.z))) < 1.25) {
        bd = d;
        best = f;
      }
    }
    if (best) h.dir = Math.atan2(best.x - h.x, best.z - h.z);
    h.state = 'attack';
    h.combo = n;
    h.t = 0;
    h.queued = false;
    h.struck = new Set();
    this.emit('swing', { n, x: h.x, z: h.z });
  }
  sweep(c) {
    const h = this.hero;
    for (const f of [...this.foes]) {
      const dx = f.x - h.x,
        dz = f.z - h.z,
        d = len(dx, dz);
      if (
        h.struck.has(f.id) ||
        d - f.r > c.reach ||
        Math.abs(turn(h.dir, Math.atan2(dx, dz))) > c.arc ||
        !this.clear(h.x, h.z, f.x, f.z, 0)
      )
        continue;
      h.struck.add(f.id);
      if (c.torch && (f.type === 'rat' || f.type.startsWith('slime'))) {
        f.fear = 1.1;
        f.state = 'flee';
        f.t = 0;
        this.emit('scorch', { x: f.x, z: f.z });
      }
      this.hit(f, c.dmg + h.sword * (c.heavy ? 1 : 0.5), dx / (d || 1), dz / (d || 1), c.push, c.heavy);
    }
  }
  hit(f, dmg, nx, nz, push = 3, heavy = false, byHero = true) {
    const front = Math.abs(turn(f.dir, Math.atan2(-nx, -nz))) < 1.1;
    if (byHero && f.type === 'skeleton' && f.block > 0 && front) {
      if (!heavy) {
        f.block -= 0.35;
        f.kx += nx * 1.6;
        f.kz += nz * 1.6;
        this.emit('block', { x: f.x - nx * 0.3, z: f.z - nz * 0.3 });
        this.freeze = 0.035;
        return;
      }
      f.block = 0;
    }
    f.hp -= dmg;
    f.flash = 0.13;
    f.awake = true;
    const mass = KINDS[f.type].mass;
    f.kx += (nx * push) / mass;
    f.kz += (nz * push) / mass;
    this.emit('hit', { x: f.x, z: f.z, kind: f.type, nx, nz, heavy, dmg });
    this.freeze = Math.max(this.freeze, heavy ? 0.085 : 0.05);
    if (f.type === 'skeleton' && (heavy || f.state !== 'swing')) {
      f.state = 'stagger';
      f.t = 0;
    }
    if (f.hp <= 0) this.kill(f, nx, nz);
    else if (f.type === 'slime' && !f.split) {
      f.split = true;
    }
  }
  kill(f, nx, nz) {
    const i = this.foes.indexOf(f);
    if (i < 0) return;
    this.foes.splice(i, 1);
    this.slain++;
    this.emit('kill', { x: f.x, z: f.z, kind: f.type, nx, nz, id: f.id });
    if (f.type === 'slime')
      for (const s of [-1, 1]) {
        const q = this.spawn('slimelet', f.x - nz * 0.3 * s, f.z + nx * 0.3 * s, f.room);
        q.awake = true;
        q.kx = -nz * s * 3 + nx * 2;
        q.kz = nx * s * 3 + nz * 2;
        q.state = 'rest';
        q.t = -0.2;
        this.collide(q);
      }
    const n = KINDS[f.type].gold;
    for (let k = 0; k < Math.min(n, 14); k++) this.drop('coin', f.x, f.z, Math.ceil(n / 14));
    if (f.type !== 'boss' && this.rand() < 0.06) this.drop('potion', f.x, f.z);
    if (f.type === 'boss') {
      this.drop('key', f.x, f.z);
      this.drop('potion', f.x, f.z);
      this.boss = null;
      this.freeze = 0.2;
    }
  }
  drop(kind, x, z, value = 1) {
    const a = this.rand() * TAU,
      s = this.rand.range(1, 2.8);
    this.drops.push({
      id: ++this.id,
      kind,
      x,
      z,
      y: 0.4,
      vy: this.rand.range(2.5, 4),
      vx: Math.sin(a) * s,
      vz: Math.cos(a) * s,
      r: 0.12,
      t: 0,
      value,
    });
  }
  hurt(dmg, x, z, cause) {
    const h = this.hero;
    if (h.safe > 0 || this.mode !== 'play') return false;
    const d = len(h.x - x, h.z - z) || 1;
    h.hp -= dmg;
    h.safe = this.depth === 1 ? 1.5 : 0.95;
    h.state = 'hurt';
    h.t = 0;
    h.kx = ((h.x - x) / d) * 5;
    h.kz = ((h.z - z) / d) * 5;
    this.freeze = 0.07;
    this.emit('hurt', { x: h.x, z: h.z, cause });
    if (h.hp <= 0) {
      h.hp = 0;
      this.mode = 'dead';
      this.card = 0;
      this.totals.deaths++;
      this.emit('dead', { x: h.x, z: h.z, depth: this.depth, slain: this.slain });
    }
    return true;
  }

  // --- monsters --------------------------------------------------------
  refreshField() {
    const h = this.hero,
      c = this.level.i(Math.floor(h.x), Math.floor(h.z));
    if (c !== this.fieldCell || (this.fieldAge = (this.fieldAge || 0) + 1) > 40) {
      this.fieldAge = 0;
      this.fieldCell = c;
      this.field = this.level.flood(Math.floor(h.x), Math.floor(h.z), (x, z) => {
        const d = this.doorAt(x, z);
        return !d || !d.locked;
      });
    }
  }
  // Bones left lying about get up again when the floor falls silent.
  rise() {
    const h = this.hero,
      L = this.level,
      spots = [];
    for (let z = -7; z < 8; z++)
      for (let x = -7; x < 8; x++) {
        const a = Math.floor(h.x) + x,
          b = Math.floor(h.z) + z,
          v = a > 0 && b > 0 && a < SIZE && b < SIZE ? this.field[L.i(a, b)] : 1e6;
        if (v > 3 && v < 8 && L.free(a, b) && len(a + 0.5 - L.stairs.x, b + 0.5 - L.stairs.z) > 2)
          spots.push([a + 0.5, b + 0.5]);
      }
    if (!spots.length) return;
    const n = this.depth > 2 && this.time < 60 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const [x, z] = this.rand.pick(spots),
        f = this.spawn('skeleton', x, z);
      f.awake = true;
      f.hunt = true;
      f.state = 'rise';
      f.t = 0;
      this.collide(f);
      this.emit('rise', { x, z });
    }
    this.risen++;
  }
  toward(f) {
    const h = this.hero;
    if (this.clear(f.x, f.z, h.x, h.z, f.r * 0.9)) {
      const d = len(h.x - f.x, h.z - f.z) || 1;
      return [(h.x - f.x) / d, (h.z - f.z) / d];
    }
    const x = Math.floor(f.x),
      z = Math.floor(f.z);
    let best = this.field[this.level.i(x, z)],
      to = null;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const v = this.field[this.level.i(x + a, z + b)];
      if (v < best) {
        best = v;
        to = [x + a + 0.5, z + b + 0.5];
      }
    }
    if (!to) return [0, 0];
    const d = len(to[0] - f.x, to[1] - f.z) || 1;
    return [(to[0] - f.x) / d, (to[1] - f.z) / d];
  }
  stepFoes(dt) {
    const h = this.hero;
    this.refreshField();
    const room = this.level.roomOf[this.fieldCell];
    let close = 0;
    // A dungeon that hears you: when it has been quiet for a while, the nearest pack comes.
    this.quiet += dt;
    if (this.quiet > 0.4) {
      this.quiet = 0;
      this.lull = (this.lull || 0) + 1;
      const next = this.foes
        .filter(f => !f.awake && f.type !== 'boss' && this.field[this.level.i(Math.floor(f.x), Math.floor(f.z))] < 60)
        .sort(
          (a, b) =>
            this.field[this.level.i(Math.floor(a.x), Math.floor(a.z))] -
            this.field[this.level.i(Math.floor(b.x), Math.floor(b.z))],
        )
        .slice(0, 3);
      for (const f of next) {
        f.awake = true;
        f.hunt = true;
      }
      if (
        !next.length &&
        this.lull > 1 &&
        ((this.risen < 14 && this.time < 75) || this.lull > 14) &&
        !this.foes.some(f => f.awake && len(f.x - this.hero.x, f.z - this.hero.z) < 10)
      )
        this.rise();
    }
    for (const f of [...this.foes]) {
      if (this.mode !== 'play') return;
      f.t += dt;
      f.age += dt;
      f.cool -= dt;
      f.fear -= dt;
      f.flash = Math.max(0, f.flash - dt);
      const dx = h.x - f.x,
        dz = h.z - f.z,
        d = len(dx, dz),
        ox = f.x,
        oz = f.z,
        k = KINDS[f.type];
      if (!f.awake) {
        if ((room >= 0 && room === f.room && d < 9) || (d < 5.5 && this.clear(f.x, f.z, h.x, h.z, 0))) {
          f.awake = true;
          this.emit('notice', { x: f.x, z: f.z, kind: f.type });
        }
      }
      if (d < 4.5) close++;
      if (f.awake) this.shrink(f, d, dt);
      if (d < 7) {
        this.quiet = 0;
        this.lull = 0;
      }
      if (!f.awake) this.wander(f, dt);
      else if (f.type === 'rat') this.rat(f, dt, d);
      else if (f.type === 'skeleton') this.skeleton(f, dt, d);
      else if (f.type === 'boss') this.warden(f, dt, d);
      else this.slime(f, dt, d);
      if (f.kx || f.kz) {
        this.move(f, f.kx * dt, f.kz * dt);
        f.kx *= 0.87;
        f.kz *= 0.87;
        if (len(f.kx, f.kz) < 0.08) f.kx = f.kz = 0;
      }
      if (f.hunt)
        for (const door of this.level.doors)
          if (!door.locked && len(door.x - f.x, door.z - f.z) < 1.5) door.wanted = true;
      if (f.hunt && d > 6 && f.type !== 'rat') {
        const [a, b] = this.toward(f);
        if (f.type === 'skeleton') this.move(f, a * 3.4 * dt, b * 3.4 * dt);
      }
      f.speed = len(f.x - ox, f.z - oz) / dt;
      f.walk += f.speed * dt * (f.type === 'rat' ? 5 : 3.4);
    }
    // Bodies keep apart. The hero is heavy but is never walked through.
    const all = this.foes;
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        this.part(a, b, KINDS[a.type].mass, KINDS[b.type].mass);
      }
      this.part(a, h, KINDS[a.type].mass, 1.6);
      this.collide(a);
    }
    this.collide(h);
    if (close) this.totals.fight += dt;
    this.close = close;
  }
  // Fire close to the face: rats and slimes give way for a moment, then find their courage.
  shrink(f, d, dt) {
    const h = this.hero,
      slime = f.type.startsWith('slime');
    if (!slime && f.type !== 'rat') return;
    f.brave = (f.brave || 0) - dt;
    if (
      f.brave > 0 ||
      d > 1.3 + h.torch * 0.3 + f.r ||
      f.state === 'dart' ||
      f.state === 'crouch' ||
      f.state === 'hop' ||
      !this.clear(h.x, h.z, f.x, f.z, 0)
    )
      return;
    f.brave = this.rand.range(2.4, 4);
    f.fear = Math.max(f.fear, 0.5);
    f.t = 0;
    if (slime) {
      f.ax = (f.x - h.x) / (d || 1);
      f.az = (f.z - h.z) / (d || 1);
      f.state = 'hop';
      this.emit('hop', { x: f.x, z: f.z });
    } else {
      f.state = 'flee';
      this.emit('squeak', { x: f.x, z: f.z });
    }
  }
  part(a, b, ma, mb) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      d = len(dx, dz),
      o = a.r + b.r - d;
    if (o <= 0) return;
    const nx = d > 1e-4 ? dx / d : 1,
      nz = d > 1e-4 ? dz / d : 0,
      t = ma + mb;
    a.x -= (nx * o * mb) / t;
    a.z -= (nz * o * mb) / t;
    b.x += (nx * o * ma) / t;
    b.z += (nz * o * ma) / t;
  }
  face(f, x, z, rate, dt) {
    f.dir += turn(f.dir, Math.atan2(x, z)) * Math.min(1, rate * dt);
  }
  wander(f, dt) {
    if (f.t > 2.2) {
      f.t = 0;
      f.goal = [f.hx + this.rand.range(-1.4, 1.4), f.hz + this.rand.range(-1.4, 1.4)];
    }
    if (f.goal && f.t < 1) {
      const x = f.goal[0] - f.x,
        z = f.goal[1] - f.z,
        d = len(x, z);
      if (d > 0.15) {
        this.face(f, x, z, 8, dt);
        this.move(f, (x / d) * 0.8 * dt, (z / d) * 0.8 * dt);
      }
    }
    f.y = 0;
  }
  rat(f, dt, d) {
    const h = this.hero,
      [tx, tz] = this.toward(f),
      s = KINDS.rat.speed;
    if (f.fear > 0 || f.state === 'flee') {
      f.state = 'flee';
      this.face(f, -tx, -tz, 16, dt);
      this.move(f, -tx * s * 0.9 * dt, -tz * s * 0.9 * dt);
      if (f.t > 0.75 && f.fear <= 0) {
        f.state = 'circle';
        f.t = 0;
        f.cool = this.rand.range(0.3, 0.9);
      }
      return;
    }
    if (f.state === 'crouch') {
      this.face(f, tx, tz, 18, dt);
      if (f.t > 0.26) {
        f.state = 'dart';
        f.t = 0;
        f.ax = tx;
        f.az = tz;
        this.emit('squeak', { x: f.x, z: f.z });
      }
      return;
    }
    if (f.state === 'dart') {
      this.move(f, f.ax * 7.4 * dt, f.az * 7.4 * dt);
      if (d < f.r + h.r + 0.16) {
        this.hurt(1, f.x, f.z, 'rat');
        f.state = 'flee';
        f.t = 0;
      } else if (f.t > 0.42) {
        f.state = 'flee';
        f.t = 0.25;
      }
      return;
    }
    if (d > 3.4) {
      this.face(f, tx, tz, 12, dt);
      this.move(f, tx * s * dt, tz * s * dt);
      return;
    }
    const want = 2.3,
      k = clamp((d - want) * 1.4, -1, 1),
      vx = tx * k - tz * f.side * 0.75,
      vz = tz * k + tx * f.side * 0.75;
    this.face(f, vx, vz, 10, dt);
    const px = f.x,
      pz = f.z;
    this.move(f, vx * s * 0.6 * dt, vz * s * 0.6 * dt);
    if (len(f.x - px, f.z - pz) < 0.004) f.side *= -1;
    const darting = this.foes.filter(q => q.type === 'rat' && (q.state === 'dart' || q.state === 'crouch')).length;
    if (f.cool <= 0 && darting < 2 && this.clear(f.x, f.z, h.x, h.z, 0.2)) {
      f.state = 'crouch';
      f.t = 0;
      f.cool = this.rand.range(1.2, 2.2);
    }
  }
  skeleton(f, dt, d) {
    const h = this.hero,
      [tx, tz] = this.toward(f);
    if (f.state === 'rise') {
      if (f.t > SKELETON.rise) {
        f.state = 'chase';
        f.t = 0;
      }
      return;
    }
    if (f.state === 'stagger') {
      if (f.t > SKELETON.stagger) {
        f.state = 'chase';
        f.t = 0;
        f.block = this.rand() < 0.5 ? 1 : 0;
      }
      return;
    }
    if (f.state === 'windup') {
      f.block = 0;
      if (f.t < 0.38) this.face(f, tx, tz, 5, dt);
      if (f.t > SKELETON.windup) {
        f.state = 'swing';
        f.t = 0;
        f.done = false;
        this.emit('bone', { x: f.x, z: f.z });
      }
      return;
    }
    if (f.state === 'swing') {
      this.move(f, Math.sin(f.dir) * 2.6 * dt, Math.cos(f.dir) * 2.6 * dt);
      if (!f.done && f.t > 0.05 && d < 1.5 && Math.abs(turn(f.dir, Math.atan2(h.x - f.x, h.z - f.z))) < 0.95) {
        f.done = true;
        this.hurt(1, f.x, f.z, 'skeleton');
      }
      if (f.t > 0.2) {
        f.state = 'recover';
        f.t = 0;
      }
      return;
    }
    if (f.state === 'recover') {
      if (f.t > SKELETON.recover) {
        f.state = 'chase';
        f.t = 0;
        f.cool = this.rand.range(0.3, 1);
        f.block = this.rand() < 0.6 ? 1 : 0;
      }
      return;
    }
    f.state = 'chase';
    this.face(f, tx, tz, f.block > 0 ? 3.6 : 7, dt);
    if (f.block > 0) {
      f.block -= dt * 0.28;
    }
    if (d > 1.12) {
      const s = KINDS.skeleton.speed * (f.block > 0 ? 0.7 : 1) * (d > 4 ? 1.5 : 1);
      this.move(f, tx * s * dt, tz * s * dt);
    }
    if (d < 1.45 && f.cool <= 0) {
      f.state = 'windup';
      f.t = 0;
      this.emit('windup', { x: f.x, z: f.z });
    }
  }
  slime(f, dt, d) {
    const h = this.hero,
      small = f.type === 'slimelet';
    if (f.state !== 'hop') {
      f.y = 0;
      const rest = small ? 0.42 : 0.62;
      if (f.t > rest) {
        const [tx, tz] = this.toward(f),
          s = f.fear > 0 ? -1 : 1;
        f.ax = tx * s;
        f.az = tz * s;
        f.state = 'hop';
        f.t = 0;
        this.emit('hop', { x: f.x, z: f.z });
      }
      return;
    }
    const T = 0.46;
    f.y = Math.sin(Math.min(1, f.t / T) * Math.PI) * (small ? 0.45 : 0.6);
    this.face(f, f.ax, f.az, 9, dt);
    this.move(f, f.ax * 3.2 * dt, f.az * 3.2 * dt);
    if (f.t > 0.12 && f.fear <= 0 && d < f.r + h.r + 0.1) this.hurt(1, f.x, f.z, 'slime');
    if (f.t > T) {
      f.state = 'rest';
      f.t = 0;
      f.y = 0;
      this.emit('splat', { x: f.x, z: f.z });
    }
  }
  warden(f, dt, d) {
    const h = this.hero,
      [tx, tz] = this.toward(f),
      rage = WARDEN.rage(f);
    if (f.state === 'slam') {
      if (slamPose(f).fall >= 1) {
        this.emit('slam', { x: f.ax, z: f.az });
        this.freeze = 0.05;
        if (len(h.x - f.ax, h.z - f.az) < WARDEN.radius) this.hurt(2, f.x, f.z, 'boss');
        for (const q of this.foes)
          if (q !== f && len(q.x - f.ax, q.z - f.az) < 1.6) this.hit(q, 2, 0, 1, 3, true, false);
        f.state = 'recover';
        f.t = 0;
      }
      return;
    }
    if (f.state === 'aim') {
      if (f.t < 0.5) {
        this.face(f, tx, tz, 9, dt);
        f.ax = Math.sin(f.dir);
        f.az = Math.cos(f.dir);
      }
      if (f.t > 0.8 * rage) {
        f.state = 'charge';
        f.t = 0;
        this.emit('roar', { x: f.x, z: f.z });
      }
      return;
    }
    if (f.state === 'charge') {
      const x = f.x,
        z = f.z;
      this.move(f, f.ax * 8 * dt, f.az * 8 * dt);
      if (d < f.r + h.r + 0.15) this.hurt(1, f.x, f.z, 'boss');
      if (f.t > 0.75 || len(f.x - x, f.z - z) < 0.03) {
        this.emit('slam', { x: f.x, z: f.z, small: true });
        f.state = 'recover';
        f.t = 0;
      }
      return;
    }
    if (f.state === 'call') {
      if (f.t > 0.9) {
        for (let n = 0; n < 3; n++) {
          const a = n * 2.1 + f.dir,
            q = this.spawn('rat', f.x + Math.sin(a) * 1.3, f.z + Math.cos(a) * 1.3, f.room);
          q.awake = true;
          q.state = 'circle';
          this.collide(q);
        }
        this.emit('roar', { x: f.x, z: f.z });
        f.state = 'recover';
        f.t = 0;
      }
      return;
    }
    if (f.state === 'recover') {
      if (f.t > 1.15 * rage) {
        f.state = 'chase';
        f.t = 0;
        f.cool = 0.5;
      }
      return;
    }
    f.state = 'chase';
    this.face(f, tx, tz, 5, dt);
    if (d > 1.5) this.move(f, tx * 1.7 * dt, tz * 1.7 * dt);
    if (f.cool <= 0 && d < 7) {
      const p = this.rand();
      f.t = 0;
      if (d < 2.4) {
        f.state = 'slam';
        f.ax = f.x + Math.sin(f.dir) * 1.25;
        f.az = f.z + Math.cos(f.dir) * 1.25;
      } else if (p < 0.6) f.state = 'aim';
      else if (this.foes.length < 9) f.state = 'call';
      if (f.state !== 'chase') this.emit('windup', { x: f.x, z: f.z, boss: true });
    }
  }

  // --- the dungeon -----------------------------------------------------
  stepDoors(dt) {
    const h = this.hero;
    for (const d of this.level.doors) {
      const near = len(d.x - h.x, d.z - h.z) < 1.7;
      if (near && d.locked && h.key) {
        d.locked = false;
        h.key = false;
        this.emit('unlock', { x: d.x, z: d.z });
        this.say('THE DOOR UNLOCKS');
      }
      if (near && d.locked && !this.line) this.say('LOCKED: FIND THE KEY');
      if (!d.locked && (near || d.wanted) && !d.opening) {
        d.opening = true;
        this.emit('door', { x: d.x, z: d.z });
      }
      if (d.opening && d.open < 1) {
        d.open = Math.min(1, d.open + dt * 2.8);
        this.fieldCell = -1;
      }
    }
  }
  stepTraps(dt) {
    const h = this.hero;
    for (const t of this.level.traps) {
      t.t += dt;
      if (t.kind === 'spikes') {
        const p = t.t % 3.4,
          was = t.up;
        t.warn = p > 1.9 && p < 2.5;
        t.up = p < 2.5 ? 0 : p < 3.2 ? Math.min(1, (p - 2.5) * 12) : 1 - (p - 3.2) * 5;
        if (t.up > 0.5 && was <= 0.5) this.emit('spikes', { x: t.x, z: t.z });
        if (t.up > 0.5) this.maim(t, 0.5, 1);
      } else {
        t.angle = swing(t.t);
        const s = Math.sin(t.angle) * 1.6;
        t.bx = t.x + (t.alongX ? 0 : s);
        t.bz = t.z + (t.alongX ? s : 0);
        if (Math.abs(t.angle) < 0.5) this.maim({ x: t.bx, z: t.bz, t: t.t, hitAt: t.hitAt, owner: t }, 0.34, 1);
      }
    }
  }
  maim(t, r, dmg) {
    const h = this.hero;
    if (len(h.x - t.x, h.z - t.z) < r + 0.1) this.hurt(dmg, t.x, t.z, 'trap');
    for (const f of [...this.foes])
      if (f.y < 0.2 && len(f.x - t.x, f.z - t.z) < r + f.r * 0.5 && !(f.trapped > this.time)) {
        f.trapped = this.time + 0.9;
        const d = len(f.x - t.x, f.z - t.z) || 1;
        this.hit(f, 2, (f.x - t.x) / d, (f.z - t.z) / d, 3, true, false);
      }
  }
  stepDrops(dt) {
    const h = this.hero;
    for (const p of [...this.drops]) {
      p.t += dt;
      const dx = h.x - p.x,
        dz = h.z - p.z,
        d = len(dx, dz) || 1;
      if (p.y > 0.08 || p.vy > 0) {
        p.vy -= 13 * dt;
        p.y += p.vy * dt;
        if (p.y < 0.08) {
          p.y = 0.08;
          p.vy = p.vy < -1.5 ? -p.vy * 0.35 : 0;
        }
      }
      if (p.t > 0.45 && d < 3.1 && this.clear(p.x, p.z, h.x, h.z, 0)) {
        p.pull = (p.pull || 0) + dt;
        const k = Math.min(1, (Math.min(12, 3 + p.pull * 14) * dt) / d);
        p.x += dx * k;
        p.z += dz * k;
        p.vx = p.vz = 0;
      } else {
        p.pull = 0;
        this.move(p, p.vx * dt, p.vz * dt);
        p.vx *= 0.94;
        p.vz *= 0.94;
      }
      if (p.t > 0.4 && d < 0.5) {
        this.drops.splice(this.drops.indexOf(p), 1);
        if (p.kind === 'coin') h.gold += p.value;
        if (p.kind === 'potion') {
          if (h.potions < 3) h.potions++;
          else h.gold += 3;
        }
        if (p.kind === 'key') {
          h.key = true;
          this.totals.keys++;
          this.say('KEY FOUND');
        }
        this.emit('pickup', { kind: p.kind, x: p.x, z: p.z });
      }
    }
  }
  price() {
    const h = this.hero;
    return 10 + 10 * (h.heart + h.sword + h.torch);
  }
  // The cheapest line of upgrades, chosen ahead so the price tag can name it.
  offer() {
    const h = this.hero,
      kinds = ['heart', 'sword', 'torch'],
      low = Math.min(...kinds.map(k => h[k])),
      from = (this.seed + this.runs + low) % 3;
    return [0, 1, 2].map(n => kinds[(from + n) % 3]).find(k => h[k] === low);
  }
  atShrine() {
    const s = this.level.shrine,
      h = this.hero;
    return len(s.x - h.x, s.z - h.z) < 1.5 && !this.foes.some(f => f.awake && len(f.x - h.x, f.z - h.z) < 3);
  }
  // Gold is only spent on a deliberate blow at the shrine.
  pray(input) {
    if (input.attack && this.hero.state === 'move' && this.hero.gold >= this.price() && this.atShrine()) {
      this.buy(this.offer());
      this.blessing = 0;
      input.attack = false;
    }
  }
  buy(kind) {
    const h = this.hero,
      cost = this.price();
    if (h.gold < cost || !['heart', 'sword', 'torch'].includes(kind)) return false;
    h.gold -= cost;
    h[kind]++;
    if (kind === 'heart') {
      h.max++;
      h.hp = h.max;
    }
    this.totals.upgrades++;
    this.emit('upgrade', { kind, x: this.level.shrine.x, z: this.level.shrine.z });
    this.say(WARES[kind] + ` FOR ${cost} GOLD`);
    return true;
  }
  stepPlaces(dt) {
    const h = this.hero,
      L = this.level,
      room = L.roomOf[L.i(Math.floor(h.x), Math.floor(h.z))];
    if (room >= 0 && !L.rooms[room].visited) {
      L.rooms[room].visited = true;
      this.emit('room', { room });
    }
    for (const c of L.chests) {
      if (c.open) {
        c.t += dt;
        continue;
      }
      if (len(c.x - h.x, c.z - h.z) < 1.15 && h.state !== 'roll') {
        c.open = true;
        this.totals.chests++;
        this.emit('chest', { x: c.x, z: c.z });
        const ox = (h.x - c.x) * 0.5,
          oz = (h.z - c.z) * 0.5,
          loot = (k, v) => {
            this.drop(k, c.x + ox, c.z + oz, v);
            const p = this.drops.at(-1);
            this.collide(p);
          };
        for (let n = 0; n < 6; n++) loot('coin', Math.ceil(c.gold / 6));
        if (c.potion) loot('potion');
        if (c.key) loot('key');
      }
    }
    this.blessing = this.atShrine() ? (this.blessing || 0) + dt : 0;
    if (!this.line && this.blessing > 0)
      this.say(
        h.gold < this.price()
          ? `SHRINE: ${this.price()} GOLD`
          : `STRIKE FOR ${WARES[this.offer()]}: ${this.price()} GOLD`,
      );
    const s = L.stairs;
    if (Math.abs(h.x - s.x) < 0.8 && h.z < s.z + 0.25 && h.z > s.z - 1.2 && h.state !== 'hurt') {
      this.mode = 'stairs';
      this.fade = 0;
      this.emit('stairs', { x: h.x, z: h.z });
    }
  }
  state() {
    const h = this.hero;
    return {
      hero: {
        x: h.x,
        z: h.z,
        health: h.hp,
        maxHealth: h.max,
        action: h.state,
        potions: h.potions,
        key: h.key,
        upgrades: { heart: h.heart, sword: h.sword, torch: h.torch },
      },
      depth: this.depth,
      theme: this.level.theme,
      gold: h.gold,
      slain: this.slain,
      goal: this.pilot.goal ? this.pilot.goal.kind : 'none',
      mode: this.control,
      phase: this.mode,
      monsters: this.foes.map(f => ({ type: f.type, x: f.x, z: f.z, health: f.hp, state: f.state })),
      near: this.close || 0,
      totals: { ...this.totals },
      runs: this.runs,
      seed: this.seed,
    };
  }
}
