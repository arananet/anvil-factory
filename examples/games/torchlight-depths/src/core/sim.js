// The rules of the game: one run, stepped at 1/60 s from a hero input. No DOM,
// no drawing, no sound and no idea whether a person or the pilot is playing.
import { DT, HERO, STROKES, COMBO_GRACE, TORCH_REACH, HIT_PAUSE, MODE, MONSTERS, TRAPS, DESCEND_TIME, priceOf } from "./constants.js";
import { Rng, hash } from "./rng.js";
import { buildDungeon } from "./dungeon.js";
import { swungOpen, openLeaves } from "./doors.js";
import { Space } from "./space.js";
import { think } from "./monsters.js";

const { hypot, abs, max, min, atan2, sin, cos, PI, exp } = Math;
const R2 = Math.SQRT1_2;
// Screen axes on the floor: the camera looks down the (1, 1) diagonal.
export const toWorld = (x, z) => ({ x: (x + z) * R2, z: (z - x) * R2 });
export const toScreen = (x, z) => ({ x: (x - z) * R2, z: (x + z) * R2 });
export const turnTo = (from, to, most) => { const d = atan2(sin(to - from), cos(to - from)); return from + max(-most, min(most, d)); };
export const angleOff = (a, b) => abs(atan2(sin(a - b), cos(a - b)));
export const torchRadiusAt = (level) => HERO.torchRadius + 5 * (1 - 0.84 ** (level - 1));
const half = (v) => max(0.5, Math.round(v * 2) / 2);
const round = (v) => Math.round(v * 1000) / 1000;

export class Sim {
  constructor() { this.events = []; this.past = []; this.total = 0; this.level = 0; }

  // ---- runs and depths ---------------------------------------------------
  restart({ seed, depth = 1, empty = false }) {
    this.past = this.events; this.events = [];
    this.seed = seed; this.time = 0; this.phase = "play"; this.phaseT = 0; this.empty = empty;
    this.rng = new Rng(hash(seed, "play"));
    this.cameDown = false; this.inputs = []; this.gold = 0; this.slain = 0; this.ids = 0; this.pause = 0; this.serial = 0;
    this.bought = { hearts: 0, sword: 0, torch: 0 };
    this.hero = { id: "hero", x: 0, y: 0, z: 0, vx: 0, vz: 0, kx: 0, kz: 0, facing: 0, radius: HERO.radius, health: HERO.hearts, maxHealth: HERO.hearts, potions: HERO.potions, hasKey: false,
      action: "idle", t: 0, stroke: 0, landed: false, grace: 0, want: 0, cooldown: 0, mercy: 0, hurtT: 9, drinkT: 0, drankAt: -9, walked: 0, swordLevel: 1, torchLevel: 1, torchRadius: HERO.torchRadius, strokes: 0 };
    this.last = { attack: false, dodge: false };
    this.enter(depth);
    this.log("run_start", { seed, depth });
  }
  enter(depth) {
    const D = (this.dungeon = buildDungeon(this.seed, depth, this.empty)), h = this.hero;
    this.depth = depth; this.theme = D.theme; this.space = D.space; this.level++; this.entered = this.time; this.quiet = 0; this.lone = 0; this.hunterAt = this.time;
    Object.assign(h, { x: D.start.x, z: D.start.z, y: 0, facing: D.start.facing, vx: 0, vz: 0, kx: 0, kz: 0, hasKey: false, action: "idle", t: 0, stroke: 0 });
    this.key = D.key && { ...D.key }; this.coins = []; this.monsters = [];
    for (const s of D.spawns) this.addMonster(s);
    this.room = D.rooms[0]; this.seen = new Set([this.room.id]);
    this.calm = 0; this.reprice(); this.heroField = null; this.heroFieldAt = -9;
  }
  // An event happens during a step, so its time lies between the clock before and after.
  log(type, more = {}) { const e = { t: max(0, this.time - DT / 2), type, ...more }; this.events.push(e); return e; }
  get bodies() { return [this.hero, ...this.monsters]; }
  reprice() { for (const p of this.dungeon.shrine) p.price = priceOf(p.upgrade, this.bought[p.upgrade]); }

  addMonster({ kind, size = 1, x, z, facing = 0, rising = 0, noticed = false, health }) {
    const K = MONSTERS[kind];
    if (kind === "slime") size = max(1, min(3, Math.round(size)));
    const radius = kind === "slime" ? K.radius[size] : K.radius, base = kind === "slime" ? K.hp[size] : K.hp;
    const p = this.space.freeSpot(x, z, radius + 0.01, this.bodies, 4);
    if (!p) return null;
    const hp = health || Math.round(base * (1 + 0.15 * (this.depth - 1)) * (kind === "boss" ? 1 - 0.09 * min(5, this.depth - 3) : 1));
    const m = { id: `m${++this.ids}`, kind, size, x: p.x, z: p.z, y: 0, facing, radius, health: hp, maxHealth: hp, noticed, seenFor: 0, blocking: false, recoiling: false,
      action: "idle", state: "roam", t: 0, kx: 0, kz: 0, mass: K.mass, turn: K.turn, speed: K.speed * this.rng.range(0.94, 1.06), damage: half(K.damage * (1 + 0.13 * (this.depth - 1))), walked: 0, hurtT: 9, rising, born: this.time,
      home: { x: p.x, z: p.z }, goal: null, wait: this.rng.range(0.3, 2), serial: 0, side: this.rng.chance(0.5) ? 1 : -1, poise: 0, bite: null, way: null, wayAt: -9, attack: null, last: "" };
    this.monsters.push(m);
    return m;
  }

  // ---- one step ----------------------------------------------------------
  step(input) {
    this.time += DT; this.total += DT;
    this.inputs.push({ x: input.x, z: input.z, attack: input.attack, dodge: input.dodge });
    if (this.phase === "dead") { this.phaseT += DT; this.hero.t += DT; if (this.phaseT >= MODE.card - 1e-9) this.restart({ seed: hash(this.seed, "next") % 1000000 }); return; }
    if (this.phase === "descending") return this.descend();
    const press = { attack: input.attack && !this.last.attack, dodge: input.dodge && !this.last.dodge };
    this.last = { attack: input.attack, dodge: input.dodge };
    const h = this.hero;
    if (press.attack) h.want = 0.22;
    if (press.dodge) h.roll = 0.16;
    if (this.pause > 0) { this.pause--; return; }
    this.moveHero(input);
    const bodies = this.bodies;
    for (const m of [...this.monsters]) if (m.health > 0 && this.phase === "play") { think(this, m, bodies); this.slide(m, bodies); }
    h.struck = false;
    this.runTraps(); this.runItems(); this.runPlaces(); this.runLeaves();
    if (!this.empty) { this.runEars(); this.runHunters(); }
    this.monsters = this.monsters.filter((m) => m.health > 0);
  }

  moveHero(input) {
    const h = this.hero, w = toWorld(input.x, input.z), size = hypot(w.x, w.z), k = size > 1 ? 1 / size : 1;
    const wish = { x: w.x * k, z: w.z * k }, pushing = size > 0.15;
    h.t += DT; h.hurtT += DT; h.grace -= DT; h.want -= DT; h.roll = (h.roll || 0) - DT; h.cooldown -= DT; h.mercy -= DT;
    if (h.action === "flinch" && h.t >= HERO.flinch) this.act("idle");
    if (h.action === "dodge" && h.t >= HERO.rollTime - 1e-9) { this.act("idle"); h.cooldown = HERO.rollCooldown; h.stroke = 0; }
    if (h.action === "attack" && h.t >= STROKES[h.stroke - 1].time) { this.act("idle"); h.grace = COMBO_GRACE; }
    if (h.action !== "attack" && h.grace <= 0) h.stroke = 0;

    const S = h.stroke ? STROKES[h.stroke - 1] : null, busy = h.action === "flinch" || h.action === "dodge";
    if (h.roll > 0 && !busy && h.cooldown <= 0) {
      const a = pushing ? atan2(wish.x, wish.z) : h.facing;
      h.facing = a; h.rollX = sin(a); h.rollZ = cos(a); h.roll = 0; h.stroke = 0;
      this.act("dodge"); this.log("dodge", { sourceId: "hero" });
    } else if (h.want > 0 && !busy && (h.action !== "attack" || (h.t >= S.chain && h.stroke < 3))) this.swing(pushing ? atan2(wish.x, wish.z) : h.facing);

    let vx = 0, vz = 0;
    if (h.action === "dodge") {
      const ease = 1.25 - 0.75 * (h.t / HERO.rollTime); vx = h.rollX * HERO.rollSpeed * ease; vz = h.rollZ * HERO.rollSpeed * ease;
      h.vx = vx * 0.3; h.vz = vz * 0.3;
    } else if (h.action === "attack") {
      const s = STROKES[h.stroke - 1], go = h.t < s.land + 0.03 ? s.lunge : 0;
      h.vx *= 0.8; h.vz *= 0.8; vx = h.vx + sin(h.facing) * go; vz = h.vz + cos(h.facing) * go;
      if (!h.landed && h.t >= s.land) { h.landed = true; this.land(s); }
    } else {
      const top = HERO.walk * (h.action === "flinch" ? 0.4 : 1), tx = wish.x * top, tz = wish.z * top, d = hypot(tx - h.vx, tz - h.vz), most = HERO.accel * DT;
      const f = d > most ? most / d : 1; h.vx += (tx - h.vx) * f; h.vz += (tz - h.vz) * f; vx = h.vx; vz = h.vz;
      if (pushing && h.action !== "flinch") h.facing = turnTo(h.facing, atan2(wish.x, wish.z), 16 * DT);
    }
    const fade = exp(-9 * DT); vx += h.kx; vz += h.kz; h.kx *= fade; h.kz *= fade;
    const went = this.space.move(h, vx * DT, vz * DT, this.bodies);
    if (pushing && h.action !== "attack" && h.action !== "dodge" && went < 0.03) this.shoulder(wish);
    if (h.action === "idle" || h.action === "walk") {
      const walking = pushing && went > 0.012;
      if (walking !== (h.action === "walk")) this.act(walking ? "walk" : "idle");
      if (walking) h.walked += went; else if (pushing) { h.vx *= 0.7; h.vz *= 0.7; }
    }
  }
  // Leaning on foes moves them aside, the farthest first, so a ring of them
  // can slow him down but never pin him in a corner.
  shoulder(wish) {
    const h = this.hero, far = (m) => hypot(m.x - h.x, m.z - h.z), ahead = (m) => ((m.x - h.x) * wish.x + (m.z - h.z) * wish.z) / (far(m) || 1);
    const ring = this.monsters.filter((m) => m.kind !== "boss" && far(m) < 1.7 && ahead(m) > 0.1).sort((p, q) => far(q) - far(p));
    for (const m of ring) this.space.move(m, (wish.x * 1.4 + ((m.x - h.x) / (far(m) || 1)) * 1.2) * DT, (wish.z * 1.4 + ((m.z - h.z) / (far(m) || 1)) * 1.2) * DT, this.bodies);
  }
  act(action) { this.hero.action = action; this.hero.t = 0; }

  swing(aim) {
    const h = this.hero; h.want = 0; h.stroke = (h.stroke % 3) + 1; h.landed = false; h.struck = true; h.strokes++;
    // A light pull toward the nearest foe in front, the same for player and pilot.
    let best = null;
    for (const m of this.monsters) {
      const d = hypot(m.x - h.x, m.z - h.z) - m.radius, a = atan2(m.x - h.x, m.z - h.z);
      if (m.health > 0 && d < 1.9 && angleOff(a, aim) < 0.95 && (!best || d + angleOff(a, aim) * 0.6 < best.d)) best = { d: d + angleOff(a, aim) * 0.6, a };
    }
    h.facing = best ? best.a : aim;
    this.act("attack"); this.log("swing", { sourceId: "hero", comboStep: h.stroke });
  }
  land(s) {
    const h = this.hero, torch = h.stroke === 2;
    let hits = 0;
    for (const m of [...this.monsters]) {
      if (m.health <= 0) continue;
      const dx = m.x - h.x, dz = m.z - h.z, d = hypot(dx, dz) || 1e-6, off = angleOff(atan2(dx, dz), h.facing);
      if (off > s.arc + m.radius / max(d, 0.5) * 0.5 || !this.space.sees(h.x, h.z, m.x, m.z)) continue;
      const scared = torch && (m.kind === "rat" || m.kind === "slime") && d <= TORCH_REACH + m.radius && off <= 1.15;
      if (scared) { m.recoiling = true; m.state = "recoil"; m.action = "recoil"; m.t = 0; m.noticed = true; this.log("torch_recoil", { sourceId: "hero", targetId: m.id }); }
      if (d - m.radius > s.reach) { if (scared) { m.kx += (dx / d) * 3; m.kz += (dz / d) * 3; } continue; }
      if (m.blocking && angleOff(atan2(-dx, -dz), m.facing) < 1.25) {
        this.log("blocked", { sourceId: "hero", targetId: m.id, x: m.x, z: m.z }); hits++;
        m.kx += (dx / d) * 2; m.kz += (dz / d) * 2;
        if (h.stroke === 3) { m.blocking = false; m.state = "flinch"; m.action = "flinch"; m.t = -0.35; } // the heavy stroke breaks the guard
        continue;
      }
      hits++; this.wound(m, HERO.sword * (1 + HERO.swordStep * (h.swordLevel - 1)) * s.power, dx / d, dz / d, s.push, "hero");
    }
    if (hits) this.pause = HIT_PAUSE;
  }

  wound(m, damage, dx, dz, push, sourceId) {
    m.health = round(max(0, m.health - damage)); m.hurtT = 0; m.noticed = true;
    m.kx += (dx * push) / max(0.8, m.mass); m.kz += (dz * push) / max(0.8, m.mass);
    this.log("hit", { sourceId, targetId: m.id, kind: m.kind, x: m.x, z: m.z, dx, dz, damage });
    if (m.kind === "slime" && m.size > 1) return this.split(m, dx, dz);
    if (m.health <= 0) return this.kill(m, sourceId, dx, dz);
    if (m.kind === "skeleton" && !(m.state === "windup" && m.t > 0.26)) { m.state = "flinch"; m.action = "flinch"; m.t = 0; m.blocking = false; }
    if (m.kind === "rat" && m.state !== "recoil") { m.state = "recoil"; m.action = "flinch"; m.t = 0.5; }
  }
  split(m, dx, dz) {
    const kids = []; m.health = 0;
    for (const side of [1, -1]) {
      const kid = this.addMonster({ kind: "slime", size: m.size - 1, x: m.x + dx * 0.15 - dz * 0.34 * side, z: m.z + dz * 0.15 + dx * 0.34 * side, facing: m.facing, noticed: true });
      if (!kid) continue;
      kid.kx = dx * 3.4 - dz * 2.2 * side; kid.kz = dz * 3.4 + dx * 2.2 * side; kid.hurtT = 0; kid.state = "recoil"; kid.action = "recoil"; kid.recoiling = m.recoiling; kids.push(kid.id);
    }
    this.log("split", { targetId: m.id, x: m.x, z: m.z, size: m.size, kids });
  }
  kill(m, sourceId, dx, dz) {
    this.slain++; this.log("kill", { sourceId, targetId: m.id, kind: m.kind, size: m.size, x: m.x, z: m.z, dx, dz });
    const gold = Math.round(MONSTERS[m.kind].gold * (1 + 0.14 * (this.depth - 1)) * (m.hunter ? 0.5 : 1)) || 1;
    this.spill(m.x, m.z, gold, m.kind === "boss" ? 14 : min(4, gold));
    if (m.kind === "boss") { this.key = this.space.freeSpot(m.x, m.z, 0.4, [], 3); this.spill(m.x, m.z, 0, 0, 1); }
    else if (this.rng.chance(m.kind === "skeleton" ? 0.13 : 0.04)) this.spill(m.x, m.z, 0, 0, 1);
  }
  spill(x, z, gold, pieces, potions = 0) {
    for (let i = 0; i < pieces + potions; i++) {
      const a = this.rng.range(0, 2 * PI), v = this.rng.range(0.8, 2.4);
      this.coins.push({ id: ++this.ids, kind: i < pieces ? "coin" : "potion", value: i < pieces ? Math.floor(gold / pieces) + (i < gold % pieces ? 1 : 0) : 0, x, y: 0.5, z, vx: cos(a) * v, vy: this.rng.range(3, 4.6), vz: sin(a) * v, t: 0, pulled: false });
    }
  }

  hurt(damage, sourceId, dx, dz, push) {
    const h = this.hero;
    if (this.phase !== "play" || h.action === "dodge" || h.mercy > 0 || h.health <= 0) return false;
    h.health = max(0, h.health - damage); h.mercy = HERO.mercy; h.hurtT = 0; h.kx += dx * push; h.kz += dz * push; h.stroke = 0; h.want = 0;
    this.act("flinch"); this.pause = HIT_PAUSE;
    this.log("hero_hurt", { sourceId, targetId: "hero", damage, x: h.x, z: h.z });
    if (h.health <= 0) { this.act("dead"); this.phase = "dead"; this.phaseT = 0; this.pause = 0; this.log("death", { depth: this.depth, slain: this.slain, sourceId }); }
    return true;
  }
  slide(m, bodies) {
    if (m.health <= 0) return;
    m.hurtT += DT;
    if (abs(m.kx) + abs(m.kz) > 0.05) this.space.move(m, m.kx * DT, m.kz * DT, bodies);
    const fade = exp(-9 * DT); m.kx *= fade; m.kz *= fade;
  }

  // ---- traps, items and places -------------------------------------------
  runTraps() {
    for (const t of this.dungeon.traps) {
      const T = TRAPS[t.kind];
      t.t += DT;
      if (t.kind === "spikes") {
        const on = this.bodies.filter((b) => b.health > 0 && !(b.y > 0.2) && hypot(b.x - t.x, b.z - t.z) < t.r + b.radius * 0.4);
        if (t.phase === "rest" && on.length) { t.phase = "warn"; t.t = 0; }
        else if (t.phase === "warn" && t.t >= T.warn) { t.phase = "up"; t.t = 0; t.hit = []; }
        else if (t.phase === "up" && t.t >= T.up) { t.phase = "cool"; t.t = 0; }
        else if (t.phase === "cool" && t.t >= T.rest) { t.phase = "rest"; t.t = 0; }
        t.active = t.phase === "up";
        if (t.active && t.t < 0.25) for (const b of on) this.bitten(t, T, b, 0, 0);
      } else {
        const a = (t.t / T.period) * 2 * PI; t.swing = sin(a); t.offset = t.swing * t.r; t.active = abs(t.swing) < 0.8;
        const x = t.x + t.dx * t.offset, z = t.z + t.dz * t.offset, way = Math.sign(cos(a)) || 1;
        if (!t.hit || t.way !== way) { t.hit = []; t.way = way; }
        if (t.active) for (const b of this.bodies) if (b.health > 0 && hypot(b.x - x, b.z - z) < T.bite + b.radius) this.bitten(t, T, b, t.dx * way, t.dz * way);
      }
    }
  }
  bitten(t, T, b, dx, dz) {
    if (t.hit.includes(b.id)) return;
    if (b === this.hero) { if (this.hurt(T.damage, t.id, dx, dz, 4)) { t.hit.push(b.id); this.log("trap_hit", { sourceId: t.id, targetId: "hero", trap: t.kind, x: b.x, z: b.z }); } return; }
    t.hit.push(b.id); this.log("trap_hit", { sourceId: t.id, targetId: b.id, trap: t.kind, x: b.x, z: b.z });
    this.wound(b, T.monster, dx, dz, 4, t.id);
  }
  runItems() {
    const h = this.hero, free = (x, z) => this.space.onFloor(x, z) && !this.space.near(x, z, 0.08, (s) => s.top > 0.3 && Math.abs(s.x - x) < 9 && hitsPoint(s, x, z));
    for (const c of this.coins) {
      c.t += DT;
      const dx = h.x - c.x, dz = h.z - c.z, d = hypot(dx, dz);
      if (!c.pulled && c.t > 0.5 && d < 3.3 && (d < 0.9 || this.space.sees(c.x, c.z, h.x, h.z, 1))) { c.pulled = true; c.v = 2; }
      if (c.pulled) {
        c.v = min(13, c.v + 26 * DT); const k = min(1, (c.v * DT) / (d || 1e-6)); c.x += dx * k; c.z += dz * k; c.y += (0.7 - c.y) * 0.15;
        if (d < 0.45) { c.taken = true; this.collect(c); }
        continue;
      }
      if (c.y <= 0.07 && c.vy <= 0 && abs(c.vx) + abs(c.vz) < 0.05) continue;
      if (free(c.x + c.vx * DT, c.z)) c.x += c.vx * DT; else c.vx *= -0.4;
      if (free(c.x, c.z + c.vz * DT)) c.z += c.vz * DT; else c.vz *= -0.4;
      c.vy -= 13 * DT; c.y += c.vy * DT;
      if (c.y < 0.07) { c.y = 0.07; c.vy = c.vy < -1.5 ? -c.vy * 0.4 : 0; c.vx *= 0.6; c.vz *= 0.6; }
    }
    this.coins = this.coins.filter((c) => !c.taken);
    if (h.potions > 0 && h.health > 0 && h.health <= h.maxHealth * HERO.potionAt) {
      if ((h.drinkT += DT) > 0.3) { h.potions--; h.health = min(h.maxHealth, h.health + HERO.potionHeals); h.drinkT = 0; h.drankAt = this.time; this.log("potion_drunk", { x: h.x, z: h.z }); }
    } else h.drinkT = 0;
  }
  collect(c) {
    const h = this.hero;
    if (c.kind === "coin") { this.gold += c.value; this.log("coin", { value: c.value, x: c.x, z: c.z }); return; }
    if (h.potions < HERO.maxPotions) h.potions++; else this.gold += 8;
    this.log("potion_found", { x: c.x, z: c.z });
  }
  runPlaces() {
    const h = this.hero, D = this.dungeon, close = (p, r) => hypot(p.x - h.x, p.z - h.z) < r;
    for (const c of D.chests) if (!c.open && close(c, 1.3)) {
      c.open = true; c.openedAt = this.time; this.log("chest_open", { targetId: c.id, x: c.x, z: c.z });
      const first = D.chests.every((o) => o === c || !o.open);
      this.spill(c.x + sin(c.facing) * 0.75, c.z + cos(c.facing) * 0.75, Math.round(this.rng.range(18, 24) * (1 + 0.18 * (this.depth - 1))), 7, first || this.rng.chance(0.55) ? 1 : 0);
    }
    if (this.key && close(this.key, 0.85)) { h.hasKey = true; this.log("key_found", { x: this.key.x, z: this.key.z }); this.key = null; }
    for (const d of D.doors) {
      if (d.open) continue;
      if (d.locked) { if (!h.hasKey || !close(d, 1.5)) continue; d.locked = false; h.hasKey = false; this.log("door_unlocked", { targetId: d.id, x: d.x, z: d.z }); }
      else if (!close(d, 1.45) && !this.monsters.some((m) => m.noticed && hypot(m.x - d.x, m.z - d.z) < 1.5)) continue;
      const by = close(d, 2.4) ? h : this.monsters.find((m) => m.noticed && hypot(m.x - d.x, m.z - d.z) < 1.5);
      d.open = true; d.openedAt = this.time; d.toward = Math.sign(d.alongX ? d.x - by.x : d.z - by.z) || 1; d.solidRef.solid = false; d.solidRef.door = "open-able"; this.space.regauge(d.x, d.z, 2); this.heroFieldAt = -9;
      this.log("door_open", { targetId: d.id, x: d.x, z: d.z });
    }
    for (const p of D.shrine) {
      const on = close(p, 0.55);
      if (!on) { if (!close(p, 0.8)) p.stepped = false; continue; }
      if (p.stepped) continue;
      p.stepped = true;
      if (this.gold >= p.price) this.upgrade(p);
    }
    const room = D.rooms.find((r) => abs(h.x - r.x) <= r.w / 2 && abs(h.z - r.z) <= r.d / 2);
    if (room && room !== this.room) { this.room = room; this.seen.add(room.id); this.log("room_enter", { roomId: room.id }); }
    if (close(D.stairs, 0.8)) { this.phase = "descending"; this.phaseT = 0; h.stroke = 0; this.act("walk"); this.log("stairs", { x: h.x, z: h.z }); }
  }
  // An open leaf is as solid as the door was. Whoever stands where it comes to
  // rest is shouldered aside first; only then does it count.
  runLeaves() {
    for (const d of this.dungeon.doors) {
      if (!swungOpen(d, this.time)) continue;
      d.leaves ??= openLeaves(d).map((s, i) => ({ id: `${d.id}-leaf${i}`, kind: "door", top: s.h, solid: false, ...s }));
      for (const s of d.leaves) {
        if (s.solid) continue;
        const caught = this.bodies.filter((b) => b.health > 0 && Space.depth(b.x, b.z, b.radius, s) > 0);
        for (const b of caught) {
          const side = s.w < s.d ? { x: Math.sign(b.x - s.x) || 1, z: 0 } : { x: 0, z: Math.sign(b.z - s.z) || 1 };
          // Against the jamb there is only one side to go to: into the passage.
          if (this.space.move(b, side.x * 2.4 * DT, side.z * 2.4 * DT, this.bodies) < 0.01) this.space.move(b, Math.sign(d.x - s.x) * abs(side.x) * 2.4 * DT, Math.sign(d.z - s.z) * abs(side.z) * 2.4 * DT, this.bodies);
        }
        if (!caught.length) { s.solid = true; this.space.add(s); this.heroFieldAt = -9; }
      }
    }
  }
  upgrade(p) {
    const h = this.hero; this.gold -= p.price; this.bought[p.upgrade]++; p.boughtAt = this.time;
    if (p.upgrade === "hearts") { h.maxHealth++; h.health = min(h.maxHealth, h.health + 1); }
    if (p.upgrade === "sword") h.swordLevel++;
    if (p.upgrade === "torch") { h.torchLevel++; h.torchRadius = torchRadiusAt(h.torchLevel); }
    this.log("upgrade", { upgrade: p.upgrade, price: p.price, x: p.x, z: p.z }); this.reprice();
  }
  descend() {
    const h = this.hero, pit = this.dungeon.pit, v = 1.7;
    this.phaseT += DT; h.t += DT; h.walked += v * DT;
    const along = pit.sx ? "x" : "z", over = pit.sx ? "z" : "x", way = pit.sx || pit.sz;
    h[along] += way * v * DT; h[over] += (pit[over] - h[over]) * 0.12; h.facing = turnTo(h.facing, atan2(pit.sx, pit.sz), 9 * DT); h.y = -max(0, this.phaseT - 0.18) * 1.15;
    if (this.phaseT >= DESCEND_TIME) { this.log("descend", { depth: this.depth + 1 }); this.phase = "play"; this.enter(this.depth + 1); this.cameDown = true; }
  }

  // Steps, chests and doors are heard: with no foe on him, the nearest pack not
  // too far away comes to look.
  runEars() {
    const h = this.hero, far = (m) => hypot(m.x - h.x, m.z - h.z);
    this.calm = this.monsters.some((m) => m.noticed && far(m) < 11) ? 0 : (this.calm || 0) + DT;
    if (this.calm < 0.9) return;
    this.calm = 0.5;
    const first = this.monsters.filter((m) => !m.noticed && m.kind !== "boss" && far(m) < 14 && this.space.distance(this.heroWay(), m.x, m.z) < 19).sort((a, b) => far(a) - far(b))[0];
    if (first) for (const m of this.monsters) if (!m.noticed && m.kind !== "boss" && hypot(m.x - first.x, m.z - first.z) < 3) { m.noticed = true; m.state = "chase"; m.t = 0; }
  }
  // Monsters roam: when the hero has had no foe near for a while, something that
  // wandered the halls climbs up nearby and comes for him; sooner when nothing
  // at all is in view, so he never walks an empty dungeon for long.
  runHunters() {
    const h = this.hero, near = this.monsters.some((m) => hypot(m.x - h.x, m.z - h.z) < (m.noticed ? 11 : 6.5) && (m.noticed || this.space.sees(h.x, h.z, m.x, m.z)));
    this.quiet = near ? 0 : this.quiet + DT;
    this.lone = this.monsters.some((m) => hypot(m.x - h.x, m.z - h.z) < 10) ? 0 : this.lone + DT;
    // Late on the first floor they hold back a little: it is the short one.
    const late = this.depth === 1 && this.time - this.entered > 40;
    if (this.quiet < 1.8 || (this.lone < (late ? 5.5 : 3.5) && this.time - this.hunterAt < (late ? 22 : this.depth === 1 ? 14 : 6)) || this.time - this.entered < 3) return;
    const field = this.heroWay(), spots = [], { space } = this;
    for (let i = 0; i < 40 && spots.length < 1; i++) {
      const a = this.rng.range(0, 2 * PI), d = this.rng.range(4.5, 8.5), x = h.x + cos(a) * d, z = h.z + sin(a) * d, walk = space.distance(field, x, z);
      if (space.onFloor(x, z, -0.5) && !space.blocked(x, z, 0.6) && walk < 12 && !this.dungeon.traps.some((t) => hypot(t.x - x, t.z - z) < 1.6)) spots.push({ x, z });
    }
    this.hunterAt = this.time; this.quiet = 0;
    if (!spots.length) { this.hunterAt -= 5; return; }
    const pack = this.rng.chance(0.4), n = pack ? 3 : this.depth > 4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const m = this.addMonster({ kind: pack ? "rat" : "skeleton", ...spots[0], facing: atan2(h.x - spots[0].x, h.z - spots[0].z), rising: pack ? 0.5 : 0.9, noticed: true });
      if (m) { m.hunter = true; this.log("rise", { targetId: m.id, x: m.x, z: m.z }); }
    }
  }
  // Walking distances to the hero, shared by everything that hunts him.
  heroWay() {
    if (this.time - this.heroFieldAt > 0.3) { this.heroField = this.space.field(this.hero.x, this.hero.z); this.heroFieldAt = this.time; }
    return this.heroField;
  }
}
function hitsPoint(s, x, z) { return s.shape === "circle" ? hypot(x - s.x, z - s.z) < s.r : abs(x - s.x) < s.w / 2 + 0.05 && abs(z - s.z) < s.d / 2 + 0.05; }
