// How each monster behaves. `think` runs one monster for one step.
import { DT, SKELETON, BOSS_ATTACKS } from "./constants.js";
import { turnTo, angleOff } from "./sim.js";
const { hypot, atan2, sin, cos, max, PI } = Math;

export function think(sim, m, bodies) {
  const h = sim.hero, dx = h.x - m.x, dz = h.z - m.z, d = hypot(dx, dz) || 1e-6;
  m.t += DT; m.action = "idle";
  if (m.rising > 0) { m.rising -= DT; return; }
  if (!m.noticed) {
    notice(sim, m, d);
    if (!m.noticed) return roam(sim, m, bodies);
  }
  const me = { d, gap: d - m.radius - h.radius, a: atan2(dx, dz), dx: dx / d, dz: dz / d, bodies };
  MINDS[m.kind](sim, m, me);
}

function notice(sim, m, d) {
  const range = m.kind === "boss" ? 7.5 : 10;
  m.seenFor = d < range && sim.space.sees(m.x, m.z, sim.hero.x, sim.hero.z) ? m.seenFor + DT : 0;
  if (!m.seenFor || (m.seenFor < (d < 3 ? 0.05 : 0.3) && !(sim.hero.struck && d < 3))) return;
  m.noticed = true; m.state = "chase"; m.t = 0; sim.log("notice", { targetId: m.id });
  for (const o of sim.monsters) if (!o.noticed && o.kind !== "boss" && hypot(o.x - m.x, o.z - m.z) < 7 && sim.space.sees(o.x, o.z, m.x, m.z)) { o.noticed = true; o.state = "chase"; o.t = 0; }
}

// Before it has noticed anyone, a monster wanders about its place.
function roam(sim, m, bodies) {
  if (m.goal) {
    const x = m.goal.x - m.x, z = m.goal.z - m.z, d = hypot(x, z);
    m.facing = turnTo(m.facing, atan2(x, z), m.turn * 0.5 * DT);
    const went = stride(sim, m, x / d, z / d, m.kind === "rat" ? 2 : 0.9, bodies);
    if (d < 0.2 || went < 0.002 || m.t > 5) { m.goal = null; m.wait = sim.rng.range(0.8, 3); }
    return;
  }
  if ((m.wait -= DT) > 0 || m.kind === "boss") return;
  const a = sim.rng.range(0, 2 * PI), r = sim.rng.range(0.6, 2), x = m.home.x + cos(a) * r, z = m.home.z + sin(a) * r;
  m.t = 0;
  if (sim.space.straight(m.x, m.z, x, z)) m.goal = { x, z }; else m.wait = 0.5;
}

function stride(sim, m, ux, uz, speed, bodies) {
  const went = sim.space.move(m, ux * speed * DT, uz * speed * DT, bodies);
  m.walked += went; if (went > 0.004) m.action = "move";
  return went;
}
// The way to the hero: straight when nothing stands between, else along the halls.
function way(sim, m, me) {
  if (sim.time - m.wayAt > 0.12) {
    m.wayAt = sim.time;
    if (me.d < 1.6 || sim.space.straight(m.x, m.z, sim.hero.x, sim.hero.z, false, 99)) m.way = null;
    else m.way = sim.space.heading(sim.heroWay() || { dist: [], wide: false }, m.x, m.z);
  }
  return m.way || { x: me.dx, z: me.dz };
}
const clearWay = (m) => !m.way;
function attackers(sim) { return sim.monsters.filter((o) => o.kind !== "boss" && o.kind !== "rat" && (o.state === "windup" || o.state === "strike")).length; }
// Deeper down they give him less time between attacks; the warnings stay as long.
const haste = (sim) => max(0.45, 1 - 0.07 * (sim.depth - 1));
function begin(sim, m, state, attack = null) { m.state = state; m.t = 0; m.hitDone = false; m.attack = attack; if (state === "windup") m.serial = ++sim.serial; }

const MINDS = {
  // Walks up, raises its blade for all to see, swings. Holds its shield to the front.
  skeleton(sim, m, me) {
    const h = sim.hero, S = SKELETON, { bodies } = me;
    m.blocking = m.state === "block";
    if (h.struck && !["windup", "strike", "flinch", "block"].includes(m.state) && me.gap < 1.8 && angleOff(me.a, m.facing) < S.front && sim.rng.chance(S.blockChance)) { begin(sim, m, "block"); m.blocking = true; }
    switch (m.state) {
      case "flinch": m.action = "flinch"; if (m.t > 0.3) begin(sim, m, "chase"); return;
      case "block": m.action = "block"; m.facing = turnTo(m.facing, me.a, 3 * DT); if (m.t > S.block) { m.blocking = false; begin(sim, m, "chase"); } return;
      case "windup":
        m.action = "windup"; if (m.t < S.windup - 0.25) m.facing = turnTo(m.facing, me.a, 4 * DT);
        if (m.t >= S.windup) begin(sim, m, "strike");
        return;
      case "strike":
        m.action = "strike";
        if (m.t < 0.1) sim.space.move(m, sin(m.facing) * 4 * DT, cos(m.facing) * 4 * DT, bodies);
        if (!m.hitDone && m.t >= 0.07) { m.hitDone = true; if (me.gap < S.reach && angleOff(me.a, m.facing) < S.arc && sim.space.sees(m.x, m.z, h.x, h.z)) sim.hurt(m.damage, m.id, me.dx, me.dz, 5); }
        if (m.t >= S.strike) begin(sim, m, "recover");
        return;
      case "recover": if (m.t > S.recover * haste(sim)) begin(sim, m, "chase"); return;
      default: {
        m.facing = turnTo(m.facing, m.way ? atan2(m.way.x, m.way.z) : me.a, m.turn * DT);
        const w = way(sim, m, me), turn = attackers(sim) < (sim.depth > 3 ? 3 : 2);
        if (me.gap < 1.5 && clearWay(m)) { if (turn && angleOff(me.a, m.facing) < 0.5 && m.t > 0.12) begin(sim, m, "windup"); if (me.gap < 0.8 || turn) return; }
        if (!turn && me.gap < 1.9) { stride(sim, m, me.dz * m.side, -me.dx * m.side, 1.1, bodies); return; }
        if (stride(sim, m, w.x, w.z, m.speed, bodies) < 0.004) stride(sim, m, w.z * m.side, -w.x * m.side, m.speed, bodies) || (m.side *= -1);
      }
    }
  },

  // Circles, darts in, bites, and is gone again before the sword comes round.
  rat(sim, m, me) {
    const { bodies } = me;
    m.recoiling = m.state === "recoil" && m.t < 1.1;
    switch (m.state) {
      case "recoil": case "retreat": {
        const from = m.state === "recoil" ? 1.1 : 0.9;
        const a = me.a + PI + m.side * 0.5; m.facing = turnTo(m.facing, a, m.turn * DT);
        const went = stride(sim, m, sin(a), cos(a), m.speed * 1.05, bodies);
        if (went < 0.02) m.side *= -1;
        if (m.recoiling) m.action = "recoil";
        if (m.bite !== null && me.d > m.bite + 1.15) m.bite = null;
        if (m.t > from && m.bite === null) { begin(sim, m, "circle"); m.wait = sim.rng.range(0.15, 0.8) * haste(sim); }
        else if (m.t > from + 1.2) m.side = -m.side, (m.t = from - 0.3);
        return;
      }
      case "windup": m.action = "windup"; m.facing = turnTo(m.facing, me.a, m.turn * DT); if (m.t > 0.24) begin(sim, m, "dart"); return;
      case "dart": {
        const a = me.a; m.action = "strike"; m.facing = turnTo(m.facing, a, m.turn * DT);
        const went = sim.space.move(m, me.dx * m.speed * 1.35 * DT, me.dz * m.speed * 1.35 * DT, bodies); m.walked += went;
        if (me.gap < 0.14) { sim.hurt(m.damage, m.id, me.dx, me.dz, 2); m.bite = me.d; m.side = sim.rng.chance(0.5) ? 1 : -1; begin(sim, m, "retreat"); m.action = "strike"; }
        else if (m.t > 0.9) { m.bite = null; begin(sim, m, "circle"); m.wait = 0.2; }
        return;
      }
      case "circle": {
        const a = me.a + m.side * (me.d > 2.9 ? 0.5 : 1.5); m.facing = turnTo(m.facing, a, m.turn * DT);
        if (stride(sim, m, sin(a), cos(a), m.speed * 0.6, bodies) < 0.01) m.side *= -1;
        if ((m.wait -= DT) < 0) begin(sim, m, me.d < 3.6 && sim.space.sees(m.x, m.z, sim.hero.x, sim.hero.z) ? "windup" : "chase");
        return;
      }
      default: {
        const w = way(sim, m, me); m.facing = turnTo(m.facing, atan2(w.x, w.z), m.turn * DT);
        if (stride(sim, m, w.x, w.z, m.speed * 0.92, bodies) < 0.01) stride(sim, m, w.z * m.side, -w.x * m.side, m.speed * 0.6, bodies) || (m.side *= -1);
        if (me.d < 2.7 && clearWay(m)) { begin(sim, m, "circle"); m.wait = sim.rng.range(0, 0.7); }
      }
    }
  },

  // Gathers itself, hops, gathers itself. Close enough, the hop is at the hero.
  slime(sim, m, me) {
    const { bodies } = me, small = 1.25 - 0.13 * m.size;
    m.recoiling = m.state === "recoil";
    switch (m.state) {
      case "recoil": { m.action = "recoil"; if (m.t < 0.45) { m.y = sin((m.t / 0.45) * PI) * 0.25; sim.space.move(m, -me.dx * 2.2 * DT, -me.dz * 2.2 * DT, bodies); } else m.y = 0; if (m.t > 0.9) begin(sim, m, "gather"); return; }
      case "windup": m.action = "windup"; m.facing = turnTo(m.facing, me.a, 3 * DT); if (m.t > 0.5) { begin(sim, m, "leap"); m.dir = { x: me.dx, z: me.dz }; } return;
      case "leap": {
        m.action = "strike"; const T = 0.38; m.y = max(0, sin((m.t / T) * PI)) * 0.55; m.facing = atan2(m.dir.x, m.dir.z);
        sim.space.move(m, m.dir.x * 4.4 * DT, m.dir.z * 4.4 * DT, bodies);
        if (!m.hitDone && m.t > 0.12 && me.gap < 0.16) { m.hitDone = true; sim.hurt(m.damage * (m.size > 1 ? 2 : 1), m.id, me.dx, me.dz, 3.4); }
        if (m.t >= T) { m.y = 0; begin(sim, m, "rest"); }
        return;
      }
      case "hop": {
        m.action = "move"; const T = 0.4; m.y = max(0, sin((m.t / T) * PI)) * 0.3;
        const w = m.dir; sim.space.move(m, w.x * m.speed * small * 0.72 * DT, w.z * m.speed * small * 0.72 * DT, bodies);
        if (m.t >= T) { m.y = 0; begin(sim, m, "gather"); }
        return;
      }
      case "rest": if (m.t > 0.75 * haste(sim)) begin(sim, m, "gather"); return;
      default: {
        m.y = 0; const w = way(sim, m, me); m.facing = turnTo(m.facing, atan2(w.x, w.z), m.turn * DT);
        if (m.t < 0.42) return;
        if (me.gap < 1.25 && clearWay(m)) begin(sim, m, "windup"); else { begin(sim, m, "hop"); m.dir = w; m.walked += 1; }
      }
    }
  },

  // Three attacks, each announced: a wide cleave, a straight charge, a stomp all round.
  boss(sim, m, me) {
    const h = sim.hero, { bodies } = me, angry = m.health < m.maxHealth * 0.45, A = m.attack && BOSS_ATTACKS[m.attack];
    switch (m.state) {
      case "windup":
        m.action = "windup"; if (m.t < A.windup - 0.35) m.facing = turnTo(m.facing, me.a, 3.4 * DT);
        if (m.t >= A.windup) { const name = m.attack; begin(sim, m, "strike", name); m.dir = { x: sin(m.facing), z: cos(m.facing) }; if (name !== "charge") sim.log("boss_strike", { sourceId: m.id, attack: name, x: m.x, z: m.z }); }
        return;
      case "strike":
        m.action = "strike";
        if (m.attack === "cleave") {
          if (m.t < 0.12) sim.space.move(m, m.dir.x * 3 * DT, m.dir.z * 3 * DT, bodies);
          if (!m.hitDone && m.t > 0.08) { m.hitDone = true; if (me.gap < A.reach - 0.5 && angleOff(me.a, m.facing) < A.arc) sim.hurt(m.damage, m.id, me.dx, me.dz, 8); }
        } else if (m.attack === "quake") {
          if (!m.hitDone && m.t > 0.04) { m.hitDone = true; if (me.d - h.radius < A.radius) sim.hurt(m.damage, m.id, me.dx, me.dz, 7); }
        } else {
          const went = sim.space.move(m, m.dir.x * A.speed * DT, m.dir.z * A.speed * DT, bodies); m.walked += went;
          if (!m.hitDone && me.gap < 0.3 && angleOff(me.a, m.facing) < 1.2) { m.hitDone = true; sim.hurt(m.damage * 1.5, m.id, m.dir.x, m.dir.z, 9); }
          if (went < 0.05 && m.t > 0.06) { sim.log("boss_strike", { sourceId: m.id, attack: "charge", x: m.x, z: m.z }); begin(sim, m, "recover", "charge"); m.t = -0.5; return; }
        }
        if (m.t >= A.strike) begin(sim, m, "recover", m.attack);
        return;
      case "recover": if (m.t > A.recover * (angry ? 0.6 : 1)) begin(sim, m, "chase"); return;
      default: {
        const w = way(sim, m, me); m.facing = turnTo(m.facing, atan2(w.x, w.z), m.turn * DT);
        const close = me.gap < 1.5, options = close ? ["cleave", "quake"] : me.d < 9 && clearWay(m) && m.t > 0.9 ? ["charge", ...(me.d < 4 ? ["quake"] : [])] : [];
        if (options.length && m.t > 0.25 && angleOff(me.a, m.facing) < 0.6) {
          const fresh = options.filter((a) => a !== m.last), name = sim.rng.pick(fresh.length ? fresh : options);
          m.last = name; begin(sim, m, "windup", name); sim.log("boss_attack", { sourceId: m.id, attack: name, windup: BOSS_ATTACKS[name].windup });
          return;
        }
        if (me.gap > 0.5) stride(sim, m, w.x, w.z, m.speed * (angry ? 1.35 : 1), bodies);
      }
    }
  },
};
