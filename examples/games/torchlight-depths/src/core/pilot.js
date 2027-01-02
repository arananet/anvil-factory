// The demo player. It looks at the run, chooses what to do next and returns the
// same four inputs a person has: a direction, attack and dodge. It has its own
// random stream, so the run itself is the same whoever produced the inputs.
import { DT, STROKES, SKELETON, MONSTERS, BOSS_ATTACKS, WATCHDOG } from "./constants.js";
import { Rng, hash } from "./rng.js";
import { toScreen, angleOff } from "./sim.js";
const { hypot, atan2, sin, cos, max, PI } = Math;
const USEFUL = /^(hit|chest_open|coin|potion_found|potion_drunk|key_found|door_unlocked|door_open|upgrade|descend|room_enter|run_start|kill|split)$/;

export class Pilot {
  constructor(sim) { this.sim = sim; this.reset(); }
  reset() {
    this.rng = new Rng(hash(this.sim.seed, "pilot")); this.goal = null; this.field = null; this.fieldAt = -9; this.best = Infinity;
    this.lastProgressAt = this.sim.time; this.watchdogCount = 0; this.shun = new Map(); this.read = 0; this.verdicts = new Map();
    this.seed = this.sim.seed; this.level = this.sim.level; this.pressed = false; this.rest = 0; this.combo = 3; this.sway = 1; this.rolledAt = -12; this.braveUntil = -1; this.stuck = 0; this.forced = false; this.pads = new Set(); this.nextLook = 0; this.track = null;
  }
  get mood() { const h = this.sim.hero; return h.health / h.maxHealth; }

  // ---- progress and goals ------------------------------------------------
  // Runs every step, whoever plays, so the watchdog's clock is always honest.
  watch() {
    const { sim } = this;
    if (this.seed !== sim.seed || sim.time < this.lastProgressAt - 1) { this.seed = sim.seed; this.reset(); }
    if (this.level !== sim.level) { this.level = sim.level; this.goal = null; this.field = null; this.shun.clear(); this.pads.clear(); this.lastProgressAt = sim.time; this.read = 0; }
    if (this.read > sim.events.length) this.read = 0;
    for (; this.read < sim.events.length; this.read++) if (USEFUL.test(sim.events[this.read].type)) this.lastProgressAt = sim.time;
    if (sim.phase !== "play") this.lastProgressAt = sim.time;
    // One purchase per pedestal and visit, however he came to step on it.
    for (const p of sim.dungeon.shrine) if (p.stepped) this.pads.add(p.upgrade);
  }
  setGoal({ kind, x, z, targetId = null }) { this.goal = { kind, targetId, x, z }; this.forced = true; this.aim(true); }
  take(goal) {
    const g = this.goal;
    if (g && g.kind === goal.kind && g.targetId === goal.targetId) { g.x = goal.x; g.z = goal.z; return; }
    this.goal = goal; this.chosenAt = this.sim.time; this.forced = false; this.aim(true);
  }
  // Foes come first, but an errand once begun is not dropped at once for
  // another: that would send him to and fro on the spot.
  settle(next) {
    const g = this.goal;
    if (g && g.kind !== "fight" && next.kind !== "fight" && this.sim.time - this.chosenAt < 2 && !this.done()) return;
    this.take(next);
  }
  aim(fresh) {
    const { sim, goal } = this;
    this.field = sim.space.field(goal.x, goal.z); this.fieldAt = sim.time;
    if (fresh) this.best = sim.space.distance(this.field, sim.hero.x, sim.hero.z);
  }
  measure() {
    const d = this.sim.space.distance(this.field, this.sim.hero.x, this.sim.hero.z);
    if (d < this.best - 0.5) { this.best = d; this.lastProgressAt = this.sim.time; }
    return d;
  }
  key(g) { return `${g.kind}:${g.targetId}`; }
  shunned(g) { return (this.shun.get(this.key(g)) || 0) > this.sim.time; }

  choose() {
    const { sim } = this, h = sim.hero, D = sim.dungeon, { space } = sim;
    const home = space.field(h.x, h.z), foe = this.pickFoe(home);
    if (foe) return { kind: "fight", targetId: foe.id, x: foe.x, z: foe.z };
    const dist = (p) => space.distance(home, p.x, p.z), ok = (g) => !this.shunned(g) && dist(g) < Infinity;
    const nearest = (list) => list.filter(ok).sort((a, b) => dist(a) - dist(b))[0];
    const late = sim.time - sim.entered > 95, options = [];
    // Gold that has come to rest and will not fly to him by itself.
    const loot = sim.coins.filter((c) => c.t > 0.9 && !c.pulled && (hypot(c.x - h.x, c.z - h.z) > 3 || !space.sees(c.x, c.z, h.x, h.z, 1)) && dist(c) < 9);
    const errands = loot.map((c) => ({ kind: "loot", targetId: String(c.id), x: c.x, z: c.z }));
    const inRoom = (p) => D.rooms.find((r) => Math.abs(p.x - r.x) <= r.w / 2 && Math.abs(p.z - r.z) <= r.d / 2);
    const known = (p) => { const r = inRoom(p); return !r || sim.seen.has(r.id); };
    errands.push(...D.chests.filter((c) => !c.open && known(c) && (!late || dist(c) < 9)).map((c) => ({ kind: "chest", targetId: c.id, ...this.beside(c, h) })));
    options.push(nearest(errands));
    if (sim.key && known(sim.key)) options.push(nearest([{ kind: "key", targetId: "key", x: sim.key.x, z: sim.key.z }]));
    const lock = D.doors.find((d) => d.locked), rooms = D.rooms.filter((r) => !sim.seen.has(r.id) && r.role !== "stairs");
    const explore = nearest(rooms.map((r) => ({ kind: "explore", targetId: r.id, x: r.x, z: r.z })));
    if (lock && h.hasKey) {
      if (explore && !late && sim.depth > 1 && sim.time - sim.entered < 42 && dist(explore) < 24) options.push(explore);
      options.push(nearest([{ kind: "door", targetId: lock.id, x: lock.x - lock.sx * 0.95, z: lock.z - lock.sz * 0.95 }]));
    }
    if (!lock) {
      const buys = D.shrine.filter((p) => sim.gold >= p.price && !p.stepped && !this.pads.has(p.upgrade)).map((p) => ({ kind: "shrine", targetId: p.upgrade, x: p.x, z: p.z, n: sim.bought[p.upgrade] * 3 + this.taste(p.upgrade) }));
      // What he wants most, or, when the purse covers them all, along the row from one end.
      const rich = buys.reduce((s, b) => s + D.shrine.find((p) => p.upgrade === b.targetId).price, 0) <= sim.gold;
      options.push(rich ? nearest(buys.length > 2 ? [buys[0], buys[2]] : buys) : buys.filter(ok).sort((a, b) => a.n - b.n)[0]);
      options.push(nearest([{ kind: "stairs", targetId: "stairs", x: D.stairs.x, z: D.stairs.z }]));
    }
    options.push(explore);
    // Nothing urgent is left: look in on rooms again, never the one just shunned.
    options.push(...this.rng.shuffle(D.rooms.filter((r) => r !== sim.room && (r.role !== "stairs" || !lock)).map((r) => ({ kind: "patrol", targetId: r.id, x: r.x, z: r.z }))).filter(ok).slice(0, 1));
    return options.find(Boolean) || { kind: "patrol", targetId: sim.room.id, x: sim.room.x, z: sim.room.z };
  }
  taste(upgrade) { return { hearts: 0, sword: 1, torch: 2 }[upgrade] * 0.9 + (hash(this.sim.seed, this.sim.depth, upgrade) % 100) / 50; }
  beside(c, h) { // a free place in front of a chest
    const f = this.sim.space.freeSpot(c.x + sin(c.facing) * 0.95, c.z + cos(c.facing) * 0.95, h.radius + 0.05, [], 1);
    return f || { x: c.x, z: c.z };
  }

  // The most dangerous foe worth fighting now.
  pickFoe(home) {
    const { sim } = this, h = sim.hero, { space } = sim, g = this.goal;
    let best = null, low = Infinity;
    for (const m of sim.monsters) {
      const d = hypot(m.x - h.x, m.z - h.z);
      if (m.health <= 0 || d > 11 || this.shunned({ kind: "fight", targetId: m.id })) continue;
      const sees = space.sees(h.x, h.z, m.x, m.z), mine = m.home && sim.room && Math.abs(m.x - sim.room.x) < sim.room.w / 2 && Math.abs(m.z - sim.room.z) < sim.room.d / 2;
      if (!sees && !(m.noticed && d < 6) && !(mine && d < 9)) continue;
      if (!m.noticed && !mine && d > 7.5) continue;
      // One behind the locked door may rage there; there is no way to him yet.
      if (space.cellNear(m.x, m.z, 1.2) < 0 || space.distance(home, m.x, m.z) === Infinity) continue;
      let score = d + (sees ? 0 : 3) + (m.noticed ? 0 : 2) - (1 - m.health / m.maxHealth) * 1.2;
      if (m.state === "windup" && d < 3) score -= 1;
      if (m.kind === "boss") score -= 0.5;
      if (g && g.targetId === m.id) score -= 1.6;
      if (score < low) { low = score; best = m; }
    }
    return best;
  }

  // ---- one step ----------------------------------------------------------
  think() {
    const { sim } = this, h = sim.hero, out = { x: 0, z: 0, attack: false, dodge: false };
    if (sim.phase !== "play" || sim.pause > 0) { this.pressed = false; return out; }
    if (sim.time - this.lastProgressAt >= WATCHDOG) this.bark();
    if (!this.goal || (!this.forced && (sim.time >= this.nextLook || this.done()))) { this.nextLook = sim.time + 0.2; this.settle(this.choose()); }
    else if (this.forced && this.field && hypot(this.goal.x - h.x, this.goal.z - h.z) < 0.5) { this.lastProgressAt = sim.time; this.forced = false; }

    let move = this.dodgeThreats(out);
    if (!move) {
      const foe = this.goal.kind === "fight" && sim.monsters.find((m) => m.id === this.goal.targetId);
      move = foe ? this.fight(foe, out) : this.travel();
    }
    if (!out.dodge) move = this.mindTraps(move, out);
    if (move) { const s = toScreen(move.x, move.z); out.x = s.x; out.z = s.z; }
    this.pressed = out.attack;
    return out;
  }
  bark() {
    const { sim } = this, old = this.goal;
    this.watchdogCount++; sim.log("watchdog", { goal: old && old.kind, targetId: old && old.targetId });
    if (old) this.shun.set(this.key(old), sim.time + 12);
    this.forced = false; this.goal = null; this.lastProgressAt = sim.time; this.rest = 0; this.braveUntil = sim.time + 2.5;
    this.take(this.choose());
  }
  done() {
    const { sim, goal } = this;
    switch (goal.kind) {
      case "fight": return !sim.monsters.some((m) => m.id === goal.targetId);
      case "chest": return sim.dungeon.chests.find((c) => c.id === goal.targetId).open;
      case "key": return !sim.key;
      case "door": return !sim.dungeon.doors.find((d) => d.id === goal.targetId).locked;
      case "loot": return !sim.coins.some((c) => String(c.id) === goal.targetId && !c.pulled);
      case "explore": return sim.seen.has(goal.targetId);
      case "shrine": { const p = sim.dungeon.shrine.find((s) => s.upgrade === goal.targetId); return p.stepped || sim.gold < p.price; }
      default: return hypot(goal.x - sim.hero.x, goal.z - sim.hero.z) < 0.6;
    }
  }

  travel() {
    const { sim, goal } = this, h = sim.hero;
    if (sim.time - this.fieldAt > 0.8 && (goal.kind === "fight" || !this.field || hypot(this.field.x - goal.x, this.field.z - goal.z) > 0.3)) this.aim();
    this.measure();
    if (!this.field) return null;
    const way = sim.space.heading(this.field, h.x, h.z);
    if (!way) return null;
    if (way.dear) this.braveUntil = sim.time + 0.8;
    return this.unstick(way);
  }
  // Never onto a plate or under the blade; off them at once if pushed there.
  mindTraps(move, out) {
    const { sim } = this, h = sim.hero;
    if (sim.time < this.braveUntil) return move; // no other way was left: across it, quickly
    for (const t of sim.dungeon.traps) {
      const blade = t.kind === "blade", far = blade ? 0.85 : 1.1;
      const nearest = (x, z) => { const k = blade ? Math.max(-1.6, Math.min(1.6, (x - t.x) * t.dx + (z - t.z) * t.dz)) : 0, ox = x - t.x - (blade ? t.dx * k : 0), oz = z - t.z - (blade ? t.dz * k : 0), d = hypot(ox, oz) || 1e-6; return { d, x: ox / d, z: oz / d }; };
      const here = nearest(h.x, h.z);
      if (here.d < far - 0.02) {
        if (h.cooldown <= 0 && h.action !== "flinch" && (t.phase === "warn" ? t.t > 0.25 : blade && t.active) && sim.space.straight(h.x + here.x * far, h.z + here.z * far, h.x + here.x * 2.4, h.z + here.z * 2.4)) { out.dodge = true; out.attack = false; this.rolledAt = sim.time; }
        return here;
      }
      if (!move || here.d > far + 0.14) continue;
      const into = -(move.x * here.x + move.z * here.z);
      if (into > 0) { const k = Math.min(1, (far + 0.14 - here.d) / 0.12); move = { x: move.x + here.x * into * k, z: move.z + here.z * into * k }; }
    }
    return move;
  }
  // When something keeps him from moving, step round it.
  unstick(way) {
    const { sim } = this, h = sim.hero;
    this.stuck = h.action === "idle" || (h.action === "walk" && hypot(h.x - (this.px ?? 1e9), h.z - (this.pz ?? 1e9)) < 0.02) ? this.stuck + DT : max(0, this.stuck - DT * 2);
    this.px = h.x; this.pz = h.z;
    if (this.stuck > 0.3) { if (this.stuck > 0.9) { this.stuck = 0; this.sway *= -1; } return { x: way.z * this.sway + way.x * 0.3, z: -way.x * this.sway + way.z * 0.3 }; }
    return way;
  }

  // ---- fighting ----------------------------------------------------------
  fight(m, out) {
    const { sim, rng } = this, h = sim.hero, { space } = sim;
    const dx = m.x - h.x, dz = m.z - h.z, d = hypot(dx, dz) || 1e-6, ux = dx / d, uz = dz / d, gap = d - m.radius;
    this.goal.x = m.x; this.goal.z = m.z;
    const wary = m.kind === "boss" && m.state === "windup", clear = space.sees(h.x, h.z, m.x, m.z, 0.4);
    const reach = STROKES[0].reach - 0.14, drift = this.follow(m);
    if (this.rest > 0) {
      // A breath between combos: circle, facing nothing in particular, then back in.
      this.rest -= DT; if (this.field) this.measure();
      const in_ = gap < 1.5 ? -0.8 : gap > 2.6 ? 0.8 : 0, side = this.safeSide(ux, uz);
      return side ? { x: uz * side * 0.75 + ux * in_, z: -ux * side * 0.75 + uz * in_ } : { x: -ux * 0.6, z: -uz * 0.6 };
    }
    if (gap < reach && clear && !wary) {
      const S = h.action === "attack" ? STROKES[h.stroke - 1] : null;
      if (!this.pressed && h.action !== "flinch" && h.action !== "dodge" && (!S || (h.t > S.chain - 0.06 && h.stroke < this.combo)) && this.lands(m, S, drift)) { out.attack = true; if (!S) this.combo = rng.chance(0.8) ? 3 : 2; }
      else if (S && h.stroke >= this.combo && h.t > S.time - 0.03) {
        this.rest = this.mood > 0.6 ? rng.range(0.03, this.fresh ? 0.1 : 0.35) : rng.range(0.25, 0.7); this.sway = rng.chance(0.5) ? 1 : -1;
        // Crowded, he rolls out of the ring instead of walking.
        const ring = sim.monsters.filter((o) => hypot(o.x - h.x, o.z - h.z) < 2.3).length;
        if (ring > 1 && h.cooldown <= 0 && rng.chance(0.4)) { const a = this.rollTo(-ux, -uz, m); if (a !== null) { out.dodge = true; out.attack = false; this.rolledAt = sim.time; return { x: sin(a), z: cos(a) }; } }
      }
      // Too late for a stroke, and hurt enough to mind: out of the way of the blow.
      if (!out.attack && !S && !this.fresh && this.mood < 0.67 && h.action !== "flinch" && h.cooldown <= 0 && h.mercy <= 0) {
        const o = sim.monsters.find((q) => this.blowIn(q) <= STROKES[0].land + DT * 2), a = o && this.reacts(o) ? this.rollTo((h.x - o.x) || ux, (h.z - o.z) || uz, o) : null;
        if (a !== null) { out.dodge = true; this.rolledAt = sim.time; this.rest = 0; return { x: sin(a), z: cos(a) }; }
      }
      // Face him; a step in only when there is room between.
      return { x: ux * (gap > 0.7 || angleOff(h.facing, atan2(ux, uz)) > 0.2 ? 1 : 0.1), z: uz * (gap > 0.7 || angleOff(h.facing, atan2(ux, uz)) > 0.2 ? 1 : 0.1) };
    }
    if (wary && gap < 3) return this.backOff(ux, uz);
    if (space.straight(h.x, h.z, m.x - ux * (m.radius + 0.4), m.z - uz * (m.radius + 0.4))) {
      if (sim.time - this.fieldAt > 0.5) this.aim();
      this.measure();
      // Now and then he closes the last few metres with a roll.
      if (gap > 2.6 && gap < 4.6 && m.noticed && h.cooldown <= 0 && h.action === "walk" && sim.time - this.rolledAt > 24) { out.dodge = true; this.rolledAt = sim.time + rng.range(0, 14); return { x: ux, z: uz }; }
      return this.unstick({ x: ux, z: uz });
    }
    if (sim.time - this.fieldAt > 0.35) this.aim();
    return this.travel();
  }
  // How fast a foe is moving, judged as an onlooker would: from where it just was.
  follow(m) {
    const { sim } = this, was = this.track, dt = was && was.id === m.id ? sim.time - was.time : 0;
    this.track = { id: m.id, x: m.x, z: m.z, time: sim.time };
    return dt > 0 && dt < DT * 1.5 ? { x: (m.x - was.x) / dt, z: (m.z - was.z) / dt } : { x: 0, z: 0 };
  }
  // Is a stroke begun now worth it? It must come down before a blow that is
  // already on its way breaks it off, and on a foe that is still within reach.
  lands(m, S, drift) {
    const { sim } = this, h = sim.hero, next = STROKES[S ? h.stroke : 0], t = (S ? max(0, S.chain - h.t) : 0) + next.land + DT;
    if (h.mercy < t && sim.monsters.some((o) => this.blowIn(o) <= t + DT)) return false;
    return hypot(m.x + drift.x * t - h.x, m.z + drift.z * t - h.z) - m.radius < next.reach;
  }
  // Whether he gets out of the way in time, settled once for each blow. Deeper
  // down they come faster, and he is less often quick enough.
  reacts(m) {
    const id = `${m.id}:${m.serial}:late`;
    if (!this.verdicts.has(id)) this.verdicts.set(id, this.rng.chance(max(0.4, 0.95 - 0.16 * (this.sim.depth - 1))));
    return this.verdicts.get(id);
  }
  // Seconds until this monster's present attack would reach him.
  blowIn(m) {
    const h = this.sim.hero, gap = hypot(m.x - h.x, m.z - h.z) - m.radius - h.radius, strikes = m.state === "strike" && !m.hitDone;
    if (m.health <= 0 || (m.state !== "windup" && m.state !== "dart" && m.state !== "leap" && !strikes)) return Infinity;
    if (m.kind === "rat") return (m.state === "windup" ? 0.24 - m.t : 0) + max(0, gap - 0.14) / (MONSTERS.rat.speed * 1.35);
    if (m.kind === "slime") return m.state === "leap" && m.hitDone ? Infinity : (m.state === "windup" ? 0.5 - m.t : 0) + max(0.12 - (m.state === "leap" ? m.t : 0), (gap - 0.16) / 4.4);
    if (m.kind === "skeleton") return gap > SKELETON.reach || angleOff(atan2(h.x - m.x, h.z - m.z), m.facing) > SKELETON.arc ? Infinity : (strikes ? 0 : SKELETON.windup) + 0.07 - m.t;
    return gap > 3 ? Infinity : (strikes ? 0 : BOSS_ATTACKS[m.attack].windup) + 0.08 - m.t;
  }
  safeSide(ux, uz) {
    const { sim } = this, h = sim.hero, ok = (s) => sim.space.straight(h.x, h.z, h.x + uz * s * 1.1, h.z - ux * s * 1.1);
    if (ok(this.sway)) return this.sway;
    if (ok(-this.sway)) return (this.sway *= -1);
    return 0;
  }
  backOff(ux, uz) {
    const { sim } = this, h = sim.hero;
    if (sim.space.straight(h.x, h.z, h.x - ux, h.z - uz)) return { x: -ux, z: -uz };
    const s = this.safeSide(ux, uz);
    return s ? { x: uz * s, z: -ux * s } : null;
  }

  // Reads each telegraph once, as a player does, and decides whether to roll.
  dodgeThreats(out) {
    const { sim, rng } = this, h = sim.hero;
    if (h.action === "dodge" || h.action === "flinch" || h.cooldown > 0) return null;
    for (const m of sim.monsters) {
      if (m.health <= 0 || (m.state !== "windup" && !(m.kind === "boss" && m.state === "strike" && m.attack === "charge"))) continue;
      const dx = h.x - m.x, dz = h.z - m.z, d = hypot(dx, dz) || 1e-6, gap = d - m.radius - h.radius;
      const total = m.kind === "skeleton" ? SKELETON.windup + 0.07 : m.kind === "slime" ? 0.62 : m.kind === "rat" ? 0.4 : BOSS_ATTACKS[m.attack].windup + 0.06;
      const reach = m.kind === "skeleton" ? SKELETON.reach + 0.25 : m.kind === "slime" ? 1.7 : m.kind === "rat" ? 2.6 : m.attack === "charge" ? 8 : m.attack === "quake" ? BOSS_ATTACKS.quake.radius : 2.4;
      if (gap > reach || (m.kind !== "rat" && m.attack !== "quake" && angleOff(atan2(dx, dz), m.facing) > 1.15)) continue;
      const left = m.state === "strike" ? 0 : total - m.t;
      const id = m.serial || `${m.id}:${m.state}`;
      if (!this.verdicts.has(id)) this.verdicts.set(id, rng.next() < this.care(m) ? rng.range(0.1, 0.2) : -1);
      const when = this.verdicts.get(id) + (m.attack === "charge" ? 0.05 : 0);
      if (when < 0 || left > when) continue;
      this.verdicts.set(id, -1);
      const a = this.rollTo(dx / d, dz / d, m);
      if (a === null) continue;
      out.dodge = true; this.rest = 0; this.rolledAt = sim.time; this.sway = rng.chance(0.5) ? 1 : -1;
      return { x: sin(a), z: cos(a) };
    }
    return null;
  }
  // A full flask and no scare yet: he trades blow for blow.
  get fresh() { const h = this.sim.hero; return h.potions > 0 && h.drankAt < 0 && this.mood > 0.6; }
  // How likely he is to respect an attack: bold when fresh, careful when hurt.
  care(m) {
    const { sim } = this, hurt = 1 - this.mood, flask = sim.hero.potions > 0;
    if (m.kind === "rat") return sim.time - this.rolledAt > 18 ? 0.5 : this.fresh ? 0 : 0.1 + 0.3 * hurt;
    if (this.fresh) return sim.time - this.rolledAt > 22 ? 0.9 : 0;
    const base = m.kind === "boss" ? 0.76 : 0.6;
    return Math.min(0.76, base + hurt * (flask ? 0.25 : 0.6));
  }
  // The best direction to roll: room to land, off the line, away from others.
  rollTo(ax, az, from) {
    const { sim } = this, h = sim.hero, base = atan2(ax, az);
    let best = null, top = -Infinity;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 2 * PI, x = h.x + sin(a) * 2.5, z = h.z + cos(a) * 2.5;
      if (!sim.space.straight(h.x, h.z, x, z)) continue;
      const off = angleOff(a, base);
      let score = from.attack === "quake" ? 2 - off : 1.6 - Math.abs(off - 1.35);
      for (const m of sim.monsters) { const d = hypot(m.x - x, m.z - z); if (d < 2) score -= 2 - d; }
      score += this.rng.next() * 0.4;
      if (score > top) { top = score; best = a; }
    }
    return best;
  }
}

