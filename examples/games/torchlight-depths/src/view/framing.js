// The camera as plain arithmetic: where it looks, how big a metre is on screen,
// what it cuts away. The drawing and window.__game.state() both read it.
import { DT, HERO, SHAKE_TIME } from "../core/constants.js";
import { LEAF, leavesOf } from "../core/doors.js";
const { max, min, sin, cos, abs, hypot, exp, PI } = Math;
export const ELEVATION = (35 * PI) / 180;
const S = Math.SQRT1_2, SE = sin(ELEVATION), CE = cos(ELEVATION), TE = SE / CE;
export const RIGHT = [S, 0, -S], UP = [-S * SE, CE, -S * SE], BACK = [S * CE, SE, S * CE]; // BACK points at the camera
const REAR = 3.1;     // how high the rear walls stand
const KNEE = 0.5;     // how high a cut solid still stands
const NEAR = 3;       // a fight is what happens this close to the hero
const LINGER = 1.6;   // seconds a solid stays down after it stopped hiding anyone
const FIGURES = { hero: [0.42, HERO.height], skeleton: [0.36, 1.65], rat: [0.3, 0.6], boss: [0.85, 2.6] }; // half width, height
// Where a line crosses one pair of sides of a box, as distances along it.
const slab = (at, half, u) => (abs(u) < 1e-6 ? (abs(at) < half ? [-Infinity, Infinity] : [Infinity, -Infinity]) : u > 0 ? [(at - half) / u, (at + half) / u] : [(at + half) / u, (at - half) / u]);

export class Framing {
  constructor() { this.x = 0; this.z = 0; this.shakeT = 9; this.shakeX = 0; this.shakeY = 0; this.strength = 0; this.cuts = new Map(); this.wanted = new Map(); this.leaves = []; this.blockers = []; this.level = -1; this.resize(1280, 720); }
  resize(w, h) { this.w = max(1, w); this.h = max(1, h); this.tall = max(14.7, min(20.2, 9.35 / (this.w / this.h))); }
  target(sim) {
    const h = sim.hero, r = sim.room, lean = 0.3 * min(1, this.w / this.h / 1.4);
    const inside = r && abs(h.x - r.x) < r.w / 2 + 0.4 && abs(h.z - r.z) < r.d / 2 + 0.4;
    return inside ? { x: h.x + (r.x - h.x) * lean, z: h.z + (r.z - h.z) * lean } : { x: h.x, z: h.z };
  }
  // Runs once per simulation step, so the picture is as repeatable as the game.
  step(sim) {
    const t = this.target(sim);
    if (this.level !== sim.level) { this.level = sim.level; this.stage(sim); this.x = t.x; this.z = t.z; this.recut(sim, 1); }
    const far = hypot(t.x - this.x, t.z - this.z), k = far > 7 ? 1 : 1 - exp(-4.6 * DT);
    this.x += (t.x - this.x) * k; this.z += (t.z - this.z) * k;
    this.shakeT += DT;
    const a = this.shakeT < SHAKE_TIME ? this.strength * (1 - this.shakeT / SHAKE_TIME) ** 2 : 0;
    this.shakeX = a * sin(this.shakeT * 95); this.shakeY = a * cos(this.shakeT * 78);
    this.recut(sim, 0.3);
  }
  // For jumps the game itself never makes: the camera is simply there.
  snap(sim) { const t = this.target(sim); this.x = t.x; this.z = t.z; this.wanted.clear(); }
  shake(strength) { this.strength = min(0.0085, strength) * this.tall; this.shakeT = 0; }

  // ---- what stands in the way ---------------------------------------------
  // Everything tall, door leaves at the place where they are drawn right now.
  blocks(sim) {
    for (const o of this.leaves) { const now = leavesOf(o.door, sim.time)[o.end], h = LEAF.length / 2; o.yaw = now.yaw; o.x = now.x + sin(now.yaw) * h; o.z = now.z + cos(now.yaw) * h; }
    return this.blockers;
  }
  stage(sim) {
    const tall = sim.dungeon.solids.filter((s) => s.top > 0.7 && !s.hidden && !["bars", "post", "door"].includes(s.kind));
    this.leaves = sim.dungeon.doors.flatMap((door) => [0, 1].map((end) => ({ kind: "leaf", door, end, shape: "box", w: LEAF.thick, d: LEAF.length, top: LEAF.top, x: 0, z: 0, yaw: 0 })));
    this.blockers = [...tall, ...this.leaves]; this.cuts.clear(); this.wanted.clear();
  }
  // The silhouette of the hero or a monster: where it stands, half its width, its height.
  figureOf(b) {
    const [half, height] = b.kind === "slime" ? [b.radius, b.radius * 1.1] : FIGURES[b.kind || "hero"];
    return { x: b.x, y: b.y, z: b.z, half, height };
  }
  // The hero, and every monster that is fighting him: about to strike, striking
  // or just hit. One that has him in its sights counts a little early, so the
  // view is already clear when its blow comes.
  mustSee(sim) {
    const h = sim.hero, list = [this.figureOf(h)];
    for (const m of sim.monsters) {
      const d = hypot(m.x - h.x, m.z - h.z);
      if (m.health <= 0 || d > NEAR + 0.8) continue;
      if (m.action === "windup" || m.action === "strike" || m.hurtT <= 1 || (m.noticed && sim.space.sees(h.x, h.z, m.x, m.z))) list.push(this.figureOf(m));
    }
    return list;
  }
  // Lowers what stands between the camera and the fight, and raises it again
  // once it has been out of the way for a moment. During a fight what is down
  // close by stays down, so nothing bobs up and down as the two circle.
  recut(sim, k) {
    const seen = this.mustSee(sim), h = sim.hero, fighting = seen.length > 1;
    for (const s of this.blocks(sim)) {
      if (seen.some((f) => this.covers(s, f))) this.wanted.set(s, LINGER);
      const left = this.wanted.get(s) || 0, now = this.height(s), want = left > 0 ? min(s.top, KNEE) : s.top;
      const hold = fighting && hypot(s.x - h.x, s.z - h.z) < 4.5 && !(s.kind === "wall" && seen.every((f) => this.before(s, f, 0.6)));
      if (left > 0 && !hold) this.wanted.set(s, left - DT);
      if (now !== want) { const next = now + (want - now) * (want < now ? k : k * 0.5); this.cuts.set(s, abs(next - want) < 0.01 ? want : next); }
    }
  }
  height(s) { return this.cuts.get(s) ?? s.top; }
  leafHeight(door, end) { return this.height(this.leaves.find((o) => o.door === door && o.end === end)); }
  // Does a figure stand on the camera's side of a wall, at least this far from
  // its face? Then the wall is the backdrop of the fight and never in its way.
  before(s, f, gap) { return s.w > s.d ? f.z > s.z + s.d / 2 + gap : f.x > s.x + s.w / 2 + gap; }
  // With a margin to each side, so the way is clear before he steps behind it.
  covers(s, f) {
    // The lowest line is the first to be hidden. The lines stand closer together
    // than the narrowest thing that could slip between them.
    const half = f.half + 0.45;
    if (s.kind === "wall" && this.before(s, f, 0)) return false;
    if (hypot(s.x - f.x, s.z - f.z) > half + (s.top + 0.25) / TE + (s.shape === "circle" ? s.r : hypot(s.w, s.d) / 2)) return false;
    for (let side = -half; side <= half + 1e-6; side += half / 4) if (this.rayHits(s, s.top + 0.25, f.x + side * S, f.y + 0.1, f.z - side * S)) return true;
    return false;
  }
  // Does the line from a point to the camera pass through a solid of this height?
  rayHits(s, top, x, y, z) {
    const hw = s.shape === "circle" ? s.r * 0.9 : s.w / 2, hd = s.shape === "circle" ? s.r * 0.9 : s.d / 2;
    let dx = x - s.x, dz = z - s.z, ux = S, uz = S;
    if (s.yaw !== undefined) { const c = cos(s.yaw), n = sin(s.yaw); [dx, dz, ux, uz] = [dx * c - dz * n, dx * n + dz * c, S * (c - n), S * (n + c)]; }
    const [ax, bx] = slab(-dx, hw, ux), [az, bz] = slab(-dz, hd, uz), near = max(ax, az, 0), far = min(bx, bz);
    return far > near && y + near * TE < top;
  }
  // More than a quarter of a figure behind something that is not cut down.
  occluded(f) {
    let hidden = 0, all = 0;
    for (const side of [-0.67, 0, 0.67]) for (const part of [0.08, 0.3, 0.53, 0.75, 0.94]) {
      all++;
      const u = side * f.half, y = f.y + part * f.height;
      if (this.blockers && this.blockers.some((s) => this.height(s) > KNEE + 0.02 && this.rayHits(s, this.height(s) - 0.02, f.x + u * S, y, f.z - u * S))) hidden++;
    }
    return hidden / all > 0.25;
  }

  project(x, y, z) {
    const k = this.h / this.tall, dx = x - this.x, dy = y - 0.8, dz = z - this.z;
    return {
      x: this.w / 2 + (dx * RIGHT[0] + dz * RIGHT[2] - this.shakeX) * k,
      y: this.h / 2 - (dx * UP[0] + dy * UP[1] + dz * UP[2] - this.shakeY) * k,
    };
  }
  box(points) {
    const q = points.map((p) => this.project(...p)), xs = q.map((p) => p.x), ys = q.map((p) => p.y), left = min(...xs), top = min(...ys);
    return { left, top, width: max(...xs) - left, height: max(...ys) - top };
  }
  heroBox(h) { return this.box([[h.x - 0.42 * S, h.y, h.z + 0.42 * S], [h.x + 0.42 * S, h.y + HERO.height, h.z - 0.42 * S]]); }
  roomBox(r) { return this.box([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => [r.x + (u * r.w) / 2, 0, r.z + (v * r.d) / 2])); }
  // The sharp band as fractions of the height: the middle 60 %, wider when the
  // room with its rear walls is, so its own torches never smear.
  band(r) {
    const b = this.roomBox(r);
    return [max(0.1, min(0.2, b.top / this.h - (REAR * CE) / this.tall)), min(0.9, max(0.8, (b.top + b.height) / this.h + 0.01))];
  }
}
