// The cast: each figure is a list of bones, a mesh built once, and a pose
// function that reads the simulation. Figures face +z; their right hand is at -x.
import { Mesher, MAT, hex, shade } from "./mesh.js";
import { BOSS_ATTACKS, STROKES, HERO } from "../core/constants.js";
import { LEAF } from "../core/doors.js";
const { sin, cos, PI, max, min, abs } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), out = (t) => 1 - (1 - t) ** 3;
const STEEL = hex(0x8f97a2), DARK = hex(0x3a3d46), LEATHER = hex(0x5b4030), BONE = hex(0xdcd2b4), RUST = hex(0x8c7a6a);
const white = [255, 255, 255];

// A pose: per bone rotation x, y, z, then offset x, y, z, then scale x, y, z.
export class Pose {
  constructor(bones) { this.bones = bones; this.v = new Float32Array(bones.length * 9); this.world = new Float32Array(bones.length * 12); }
  clear() { this.v.fill(0); for (let i = 0; i < this.bones.length; i++) this.v[i * 9 + 6] = this.v[i * 9 + 7] = this.v[i * 9 + 8] = 1; }
  rot(b, x = 0, y = 0, z = 0) { const i = b * 9; this.v[i] += x; this.v[i + 1] += y; this.v[i + 2] += z; }
  off(b, x = 0, y = 0, z = 0) { const i = b * 9 + 3; this.v[i] += x; this.v[i + 1] += y; this.v[i + 2] += z; }
  size(b, x, y = x, z = x) { const i = b * 9 + 6; this.v[i] *= x; this.v[i + 1] *= y; this.v[i + 2] *= z; }
  // Writes each bone's matrix as three rows of four, parents first.
  solve() {
    const { bones, v, world: w } = this;
    for (let b = 0; b < bones.length; b++) {
      const i = b * 9, [parent, rx, ry, rz] = bones[b], cx = cos(v[i]), sx = sin(v[i]), cy = cos(v[i + 1]), sy = sin(v[i + 1]), cz = cos(v[i + 2]), sz = sin(v[i + 2]), X = v[i + 6], Y = v[i + 7], Z = v[i + 8];
      const tx = rx + v[i + 3], ty = ry + v[i + 4], tz = rz + v[i + 5];
      // Y * X * Z order
      const m = [(cy * cz + sy * sx * sz) * X, (sy * sx * cz - cy * sz) * Y, sy * cx * Z, tx, cx * sz * X, cx * cz * Y, -sx * Z, ty, (cy * sx * sz - sy * cz) * X, (sy * sz + cy * sx * cz) * Y, cy * cx * Z, tz];
      const o = b * 12;
      if (parent < 0) { for (let k = 0; k < 12; k++) w[o + k] = m[k]; continue; }
      const p = parent * 12;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) w[o + r * 4 + c] = w[p + r * 4] * m[c] + w[p + r * 4 + 1] * m[4 + c] + w[p + r * 4 + 2] * m[8 + c] + (c === 3 ? w[p + r * 4 + 3] : 0);
    }
  }
  point(b, x, y, z) { const w = this.world, o = b * 12; return [w[o] * x + w[o + 1] * y + w[o + 2] * z + w[o + 3], w[o + 4] * x + w[o + 5] * y + w[o + 6] * z + w[o + 7], w[o + 8] * x + w[o + 9] * y + w[o + 10] * z + w[o + 11]]; }
}
const rig = (bones, draw, pose) => { const M = new Mesher(); draw(M); return { bones, mesh: M, pose }; };
const part = (M, bone, color, mat = MAT.plain, tint = 0) => M.set({ bone, color, mat, moss: tint, seed: bone * 0.13 });

// ---- the adventurer ---------------------------------------------------------
const H = { root: 0, body: 1, head: 2, armR: 3, handR: 4, sword: 5, armL: 6, handL: 7, torch: 8, legR: 9, shinR: 10, legL: 11, shinL: 12, cape: 13, hem: 14 };
const CLOAK = hex(0x86352a), HOOD = hex(0x943f30);
const hero = rig([
  [-1, 0, 0, 0], [0, 0, 0.74, 0], [1, 0, 0.53, 0.02], [1, -0.27, 0.42, 0], [3, 0, -0.27, 0], [4, 0, -0.27, 0.03], [1, 0.27, 0.42, 0], [6, 0, -0.27, 0], [7, 0, -0.25, 0],
  [0, -0.12, 0.74, 0], [9, 0, -0.36, 0], [0, 0.12, 0.74, 0], [11, 0, -0.36, 0], [1, 0, 0.46, -0.12], [13, 0, -0.52, -0.05],
], (M) => {
  // mail and breastplate, belt and skirt
  part(M, H.body, shade(DARK, 1.2)).box(0.36, 0.2, 0.26, { at: [0, -0.06, 0], top: 1.05 }); part(M, H.body, STEEL, MAT.metal).box(0.4, 0.3, 0.3, { at: [0, 0.14, 0.01], top: [1.1, 0.82] }).box(0.05, 0.28, 0.06, { at: [0, 0.14, 0.14] });
  part(M, H.body, LEATHER).box(0.42, 0.08, 0.31, { at: [0, 0.07, 0] }); part(M, H.body, hex(0xc59a48), MAT.metal).box(0.09, 0.09, 0.04, { at: [0, 0.065, 0.16] });
  for (const s of [-1, 0, 1]) part(M, H.body, s ? shade(CLOAK, 0.8) : LEATHER).box(0.14, 0.26, 0.05, { at: [s * 0.14, -0.2, 0.12], rx: -0.1 });
  // hood with a point, face in its shade
  part(M, H.head, hex(0x2a1c18)).ball(0.13, 0.15, 0.13, 8, 4, { at: [0, 0.16, 0.03] }); part(M, H.head, hex(0xe0ae84)).box(0.2, 0.17, 0.08, { at: [0, 0.05, 0.13] });
  part(M, H.head, hex(0x241815)).box(0.21, 0.045, 0.05, { at: [0, 0.145, 0.165] }).box(0.2, 0.06, 0.06, { at: [0, 0.215, 0.15] });
  part(M, H.head, HOOD).ball(0.215, 0.23, 0.215, 9, 5, { at: [0, 0.17, -0.045], from: -0.55 }).drum(0.16, 0.02, 0.27, 7, { at: [0, 0.24, -0.13], rx: -1.15 });
  part(M, H.head, shade(HOOD, 1.25)); for (const s of [-1, 1]) M.box(0.06, 0.28, 0.08, { at: [s * 0.15, 0.04, 0.1], rz: s * 0.14 }); M.box(0.28, 0.06, 0.09, { at: [0, 0.31, 0.1], rx: 0.3 });
  part(M, H.body, shade(CLOAK, 0.62)).drum(0.27, 0.15, 0.13, 9, { at: [0, 0.42, -0.04], squash: 0.8 }); part(M, H.body, hex(0xc59a48), MAT.metal).box(0.08, 0.08, 0.05, { at: [0, 0.43, 0.16] });
  // arms, with plates on the shoulders
  for (const [arm, hand, s] of [[H.armR, H.handR, -1], [H.armL, H.handL, 1]]) {
    part(M, arm, STEEL, MAT.metal).ball(0.14, 0.12, 0.15, 8, 4, { at: [s * 0.03, 0.0, 0], from: -0.2 }); part(M, arm, shade(STEEL, 0.75), MAT.metal).drum(0.15, 0.13, 0.06, 8, { at: [s * 0.03, -0.06, 0] });
    part(M, arm, shade(DARK, 1.3)).drum(0.065, 0.075, 0.26, 6, { at: [0, -0.28, 0] }); part(M, hand, LEATHER).drum(0.065, 0.075, 0.2, 6, { at: [0, -0.22, 0] }); part(M, hand, shade(LEATHER, 1.3)).ball(0.07, 0.07, 0.07, 6, 3, { at: [0, -0.25, 0.01] });
  }
  // sword: the blade takes the instance tint, so a better one looks better
  part(M, H.sword, LEATHER).box(0.05, 0.05, 0.2, { at: [0, -0.02, -0.07], centre: true }); part(M, H.sword, hex(0xc59a48), MAT.metal).box(0.26, 0.06, 0.06, { at: [0, -0.02, 0.05], centre: true }).ball(0.045, 0.045, 0.045, 6, 3, { at: [0, -0.02, -0.19] });
  part(M, H.sword, hex(0xdfe4ea), MAT.metal, 1).box(0.105, 0.035, 0.78, { at: [0, -0.02, 0.46], centre: true }).box(0.04, 0.055, 0.7, { at: [0, -0.02, 0.43], centre: true }).drum(0.055, 0.004, 0.16, 4, { at: [0, -0.02, 0.84], rx: PI / 2 });
  // torch
  part(M, H.torch, hex(0x6a4a2e), MAT.wood).drum(0.035, 0.05, 0.56, 6, { at: [0, -0.16, 0] }); part(M, H.torch, hex(0x3a2a20)).drum(0.075, 0.085, 0.15, 7, { at: [0, 0.36, 0] }); part(M, H.torch, hex(0x8a8d92), MAT.metal).drum(0.085, 0.085, 0.035, 7, { at: [0, 0.34, 0] });
  // legs
  for (const [leg, shin] of [[H.legR, H.shinR], [H.legL, H.shinL]]) {
    part(M, leg, hex(0x4a4038)).drum(0.075, 0.105, 0.36, 6, { at: [0, -0.36, 0] }); part(M, shin, hex(0x7a7f88), MAT.metal).drum(0.08, 0.09, 0.2, 6, { at: [0, -0.18, 0.01] });
    part(M, shin, hex(0x46301f)).drum(0.09, 0.085, 0.2, 6, { at: [0, -0.37, 0] }).box(0.16, 0.11, 0.27, { at: [0, -0.38, 0.05], top: [0.85, 0.7] });
  }
  // the cloak, flaring from the shoulders
  const sheet = (bone, c, w0, w1, h, d0, d1) => { part(M, bone, c); const n = 6, P = (i, low) => { const u = i / n - 0.5, w = low ? w1 : w0, d = low ? d1 : d0; return [u * w, low ? -h : 0, -d * (1 - (2 * u) ** 2) + 0.02 * (i % 2) * (low ? 1 : 0.4)]; };
    for (let i = 0; i < n; i++) { M.set({ color: shade(c, i % 2 ? 0.82 : 1.08) }); M.quad(P(i, 0), P(i + 1, 0), P(i + 1, 1), P(i, 1)); M.set({ color: shade(c, 0.45) }); M.quad(P(i, 1), P(i + 1, 1), P(i + 1, 0), P(i, 0)); } };
  sheet(H.cape, CLOAK, 0.56, 0.72, 0.52, 0.16, 0.2); sheet(H.hem, shade(CLOAK, 0.86), 0.72, 0.86, 0.5, 0.2, 0.24);
}, (p, h, t) => {
  const walk = h.action === "walk" ? 1 : 0, stride = h.walked * (2 * PI) / 1.5, s = sin(stride), c = cos(stride), breath = sin(t * 1.9) * 0.012;
  p.off(H.root, h.x, h.y, h.z); p.rot(H.root, 0, h.facing, 0);
  // at rest: torch arm up high, sword low and out
  p.rot(H.armL, -2.62, 0, 0.34); p.rot(H.handL, -0.18, 0, 0.1); p.rot(H.torch, 2.92, 0, -0.34);
  p.rot(H.armR, 0.25, 0, -0.42); p.rot(H.handR, -0.5, 0, 0); p.rot(H.sword, 0.72, -0.5, 0);
  p.off(H.body, 0, breath, 0); p.rot(H.cape, 0.14 + breath, 0, 0); p.rot(H.hem, 0.06, 0, 0);
  if (h.action === "idle") { p.rot(H.legR, 0.06, 0, -0.1); p.rot(H.legL, -0.12, 0, 0.1); p.rot(H.shinL, 0.1); p.rot(H.head, 0, sin(t * 0.7) * 0.25, 0); p.off(H.root, 0, -0.01, 0); }
  if (walk) {
    // Feet: one cycle covers 1.5 m, so a planted foot moves back exactly as fast as the floor.
    for (const [leg, shin, k] of [[H.legR, H.shinR, 1], [H.legL, H.shinL, -1]]) { const a = k * s * 0.56, lift = max(0, k * c); p.rot(leg, -a); p.rot(shin, 0.1 + lift * 0.95); }
    p.off(H.body, 0, abs(c) * 0.045 - 0.02, 0); p.rot(H.body, 0.14, -s * 0.12, c * 0.035); p.rot(H.head, -0.08, s * 0.1, 0);
    p.rot(H.armR, s * 0.38, 0, 0); p.rot(H.armL, c * 0.05, 0, s * 0.13); p.rot(H.torch, abs(c) * 0.08, 0, -s * 0.1); p.rot(H.cape, 0.3 + abs(s) * 0.08, 0, s * 0.05); p.rot(H.hem, 0.22 + abs(c) * 0.16, 0, -s * 0.07);
  }
  if (h.action === "attack" && h.stroke) {
    const S = STROKES[h.stroke - 1], a = h.t < S.land ? -0.35 + 1.35 * (h.t / S.land) ** 2 : 1, rest = clamp((h.t - S.land - 0.08) / (S.time - S.land - 0.08)), k = a * (1 - ease(rest) * 0.55);
    p.rot(H.legR, -0.25 + 0.2 * k, 0, -0.16); p.rot(H.legL, 0.1 - 0.5 * k, 0, 0.12); p.rot(H.shinL, 0.35 * k); p.rot(H.cape, 0.5 * (1 - rest)); p.rot(H.hem, 0.3 * (1 - rest));
    if (h.stroke === 1) { p.rot(H.body, 0.16, mix(-0.95, 0.75, (k + 0.35) / 1.35), 0); p.rot(H.armR, -1.5, mix(-1.1, 1.1, (k + 0.35) / 1.35), 0.42); p.rot(H.handR, 0.42); p.rot(H.sword, 0.2, 0.5, 0); }
    if (h.stroke === 2) { const q = (k + 0.35) / 1.35; p.rot(H.body, 0.2, mix(0.95, -0.85, q), 0); p.rot(H.armL, 1.15, mix(0.9, -0.9, q), 0); p.rot(H.torch, 0.1, 0, 0); p.rot(H.armR, 0.5, 0, -0.4); }
    if (h.stroke === 3) { const q = clamp((k + 0.35) / 1.35); p.rot(H.body, mix(-0.3, 0.5, q), mix(-0.5, 0.35, q), 0); p.rot(H.armR, mix(-3.1, -0.75, q), 0.3, 0.4); p.rot(H.handR, 0.45); p.rot(H.sword, mix(-0.5, 0.2, q), 0.5, 0); p.off(H.root, 0, sin(clamp(h.t / S.land) * PI) * 0.1 - 0.04 * q, 0); }
  }
  if (h.action === "dodge") {
    const k = h.t / HERO.rollTime, a = ease(clamp(k)) * 2 * PI, y = 0.46; // tucked, turning about his own middle
    p.off(H.root, 0, y - cos(a) * 0.62, 0); const back = -sin(a) * 0.62; p.off(H.root, sin(h.facing) * back, 0, cos(h.facing) * back); p.rot(H.root, a);
const tuck = clamp(k / 0.16) * clamp((1 - k) / 0.22);
    for (const [l, n] of [[H.legR, H.shinR], [H.legL, H.shinL]]) { p.rot(l, -2.15 * tuck); p.rot(n, 2.3 * tuck); } p.rot(H.body, 1.0 * tuck); p.off(H.body, 0, -0.1 * tuck, -0.08 * tuck); p.rot(H.head, 0.75 * tuck);
    // the torch arm points along the axis he turns about, so the flame rides beside him; the cloak wraps his back
    p.rot(H.armL, 2.62 * tuck, 0, 0.95 * tuck); p.rot(H.armR, -0.5 * tuck, 0, 0.3 * tuck); p.rot(H.sword, 0.5 * tuck); p.rot(H.cape, -0.16 * tuck); p.rot(H.hem, -1.0 * tuck); p.size(H.hem, 1 - 0.3 * tuck, 1 - 0.45 * tuck, 1);
  }
  if (h.action === "flinch") { const k = 1 - clamp(h.t / HERO.flinch); p.rot(H.body, -0.5 * k, 0.25 * k, 0); p.rot(H.head, 0.35 * k); p.rot(H.armR, -0.5 * k, 0, -0.5 * k); p.rot(H.armL, 0.3 * k, 0, 0.35 * k); p.rot(H.legR, 0.35 * k); p.rot(H.legL, -0.3 * k); p.rot(H.cape, -0.1 * k); }
  if (h.action === "dead") { const k = ease(clamp(h.t / 0.7)); p.rot(H.root, 0, 0, 0); p.off(H.root, 0, -0.5 * k, 0); p.rot(H.legR, -1.1 * k); p.rot(H.shinR, 2 * k); p.rot(H.legL, -0.4 * k); p.rot(H.shinL, 1.6 * k); p.rot(H.body, 0.95 * k); p.rot(H.head, 0.5 * k); p.rot(H.armL, 1.9 * k, 0, 0.2 * k); p.rot(H.armR, 0.2 * k); p.rot(H.torch, 0.9 * k); }
  p.size(H.sword, 1 + 0.16 * min(4, h.swordLevel - 1), 1, 1 + 0.13 * min(4, h.swordLevel - 1));
});
export const HERO_TORCH = { bone: H.torch, y: 0.52 };

// ---- skeleton ---------------------------------------------------------------
const K = { root: 0, body: 1, head: 2, armR: 3, handR: 4, blade: 5, armL: 6, handL: 7, legR: 8, shinR: 9, legL: 10, shinL: 11 };
const skeleton = rig([[-1, 0, 0, 0], [0, 0, 0.78, 0], [1, 0, 0.56, 0.02], [1, -0.23, 0.46, 0], [3, 0, -0.28, 0], [4, 0, -0.27, 0.02], [1, 0.23, 0.46, 0], [6, 0, -0.28, 0], [0, -0.1, 0.78, 0], [8, 0, -0.38, 0], [0, 0.1, 0.78, 0], [10, 0, -0.38, 0]], (M) => {
  const b = (bone, k = 1) => part(M, bone, shade(BONE, k));
  b(K.body, 0.9).box(0.24, 0.09, 0.14, { at: [0, -0.04, 0] }); b(K.body, 0.8).drum(0.035, 0.035, 0.5, 5, { at: [0, 0.02, -0.03] });
  for (let i = 0; i < 4; i++) b(K.body, 1 - i * 0.07).drum(0.17 - i * 0.022, 0.175 - i * 0.022, 0.045, 8, { at: [0, 0.42 - i * 0.09, 0], squash: 0.72 });
  part(M, K.body, [30, 26, 24]).drum(0.1, 0.12, 0.3, 6, { at: [0, 0.15, 0], squash: 0.6 }); b(K.body).box(0.42, 0.05, 0.07, { at: [0, 0.46, -0.01] });
  b(K.head, 1.06).ball(0.155, 0.15, 0.17, 8, 5, { at: [0, 0.18, 0] }); b(K.head, 0.95).box(0.17, 0.1, 0.15, { at: [0, 0.01, 0.06], top: 1.1 }); part(M, K.head, [22, 18, 18]).box(0.24, 0.085, 0.06, { at: [0, 0.12, 0.13] }).box(0.13, 0.02, 0.04, { at: [0, 0.055, 0.13] });
  part(M, K.head, [255, 96, 40], MAT.glow); for (const s of [-1, 1]) M.box(0.07, 0.065, 0.06, { at: [s * 0.065, 0.13, 0.15] });
  for (const [arm, hand] of [[K.armR, K.handR], [K.armL, K.handL]]) { b(arm).stick([0, 0, 0], [0, -0.28, 0], 0.035, 0.03).ball(0.05, 0.05, 0.05, 5, 3, { at: [0, 0, 0] }); b(hand).stick([0, 0, 0], [0, -0.25, 0], 0.032, 0.028).ball(0.045, 0.045, 0.045, 5, 3).ball(0.05, 0.05, 0.05, 5, 3, { at: [0, -0.27, 0] }); }
  for (const [leg, shin] of [[K.legR, K.shinR], [K.legL, K.shinL]]) { b(leg).stick([0, 0, 0], [0, -0.38, 0], 0.042, 0.034); b(shin).stick([0, 0, 0], [0, -0.36, 0], 0.036, 0.03).ball(0.05, 0.05, 0.05, 5, 3).box(0.09, 0.05, 0.2, { at: [0, -0.4, 0.05] }); }
  part(M, K.blade, RUST, MAT.metal).box(0.09, 0.03, 0.68, { at: [0, 0, 0.42], centre: true }).box(0.24, 0.05, 0.05, { at: [0, 0, 0.08], centre: true });
  // round shield, held to the front
  part(M, K.handL, hex(0x6a4d33), MAT.wood).drum(0.27, 0.25, 0.06, 10, { at: [0.07, -0.2, 0.0], rz: -PI / 2 }); part(M, K.handL, shade(RUST, 0.9), MAT.metal).drum(0.1, 0.03, 0.07, 8, { at: [0.12, -0.2, 0], rz: -PI / 2 }).drum(0.28, 0.28, 0.035, 10, { at: [0.06, -0.2, 0], rz: -PI / 2 });
}, (p, m, t) => {
  const moving = m.action === "move" ? 1 : 0, s = sin(m.walked * 5.4), c = cos(m.walked * 5.4), idle = sin(t * 2.3 + m.born);
  p.off(0, m.x, m.y, m.z); p.rot(0, 0, m.facing, 0); p.off(K.body, 0, -0.03 + abs(c) * 0.04 * moving, 0); p.rot(K.body, 0.16, 0, idle * 0.03); p.rot(K.head, -0.1, idle * 0.1, 0);
  p.rot(K.legR, -s * 0.55 * moving, 0, -0.05); p.rot(K.shinR, 0.12 + max(0, c) * 0.7 * moving); p.rot(K.legL, s * 0.55 * moving - 0.08, 0, 0.05); p.rot(K.shinL, 0.12 + max(0, -c) * 0.7 * moving);
  p.rot(K.armR, -0.25 + s * 0.2 * moving, 0, -0.25); p.rot(K.handR, -0.75); p.rot(K.blade, 0.55, 0, 0); p.rot(K.armL, -0.5, 0, 0.3); p.rot(K.handL, -0.85, -0.9, 0);
  if (m.state === "windup") { const k = out(clamp(m.t / 0.3)), shiver = sin(m.t * 60) * 0.03 * k; p.rot(K.armR, -2.55 * k + shiver, 0, 0.1 * k); p.rot(K.handR, -0.35 * k); p.rot(K.blade, -0.7 * k); p.rot(K.body, -0.3 * k, -0.45 * k, 0); p.rot(K.legR, 0.3 * k); p.rot(K.legL, -0.3 * k); p.rot(K.armL, 0.2 * k); }
  if (m.state === "strike" || (m.state === "recover" && m.t < 0.35)) { const k = m.state === "strike" ? clamp(m.t / 0.07) : 1 - ease(m.t / 0.35); p.rot(K.armR, mix(-2.5, -0.7, k) * (m.state === "strike" ? 1 : k), 0.3 * k, 0); p.rot(K.blade, 0.5 * k); p.rot(K.body, 0.5 * k, 0.55 * k, 0); p.rot(K.legL, -0.5 * k); p.rot(K.legR, 0.4 * k); }
  if (m.state === "block") { const k = clamp(m.t / 0.06); p.rot(K.armL, -0.85 * k, 0, -0.25 * k); p.rot(K.handL, 0.25 * k, -0.6 * k, 0); p.rot(K.body, 0.1, 0.35 * k, 0); p.off(K.body, 0, -0.06 * k, 0); p.rot(K.legR, -0.25 * k); p.rot(K.shinR, 0.3 * k); p.rot(K.legL, 0.15 * k); }
  if (m.state === "flinch") { const k = 1 - clamp(m.t / 0.3); p.rot(K.body, -0.55 * k, 0.3 * k, 0); p.rot(K.head, -0.4 * k); p.rot(K.armR, 0, 0, -0.8 * k); p.rot(K.armL, 0, 0, 0.7 * k); }
  rise(p, K.root, m);
});
function rise(p, root, m) { if (m.rising > 0) { p.off(root, 0, -1.9 * ease(clamp(m.rising / 0.9)), 0); } }

// ---- giant rat ----------------------------------------------------------------
const R = { root: 0, body: 1, head: 2, tail: 3, tip: 4, fr: 5, fl: 6, br: 7, bl: 8 };
const FUR = hex(0xa68a6e);
const rat = rig([[-1, 0, 0, 0], [0, 0, 0.27, 0], [1, 0, 0.05, 0.3], [1, 0, 0.02, -0.32], [3, 0, 0, -0.34], [0, -0.13, 0.24, 0.2], [0, 0.13, 0.24, 0.2], [0, -0.14, 0.24, -0.2], [0, 0.14, 0.24, -0.2]], (M) => {
  part(M, R.body, FUR).ball(0.19, 0.18, 0.25, 8, 4, { at: [0, 0.02, 0.12] }); part(M, R.body, shade(FUR, 0.88)).ball(0.225, 0.22, 0.27, 8, 4, { at: [0, 0.03, -0.12] }); part(M, R.body, shade(FUR, 0.62)).ball(0.1, 0.1, 0.36, 6, 4, { at: [0, 0.16, -0.05] });
  part(M, R.head, shade(FUR, 1.1)).ball(0.13, 0.125, 0.16, 7, 4, { at: [0, 0.04, 0.06] }).drum(0.1, 0.035, 0.22, 6, { at: [0, 0.0, 0.12], rx: PI / 2 }); part(M, R.head, hex(0xc08878)).ball(0.035, 0.03, 0.03, 5, 3, { at: [0, 0.005, 0.35] });
  for (const s of [-1, 1]) { part(M, R.head, hex(0xb07a6c)).drum(0.075, 0.06, 0.02, 7, { at: [s * 0.1, 0.16, 0.0], rx: 1.2, rz: s * 0.4 }); part(M, R.head, [255, 60, 40], MAT.glow).box(0.065, 0.065, 0.065, { at: [s * 0.075, 0.07, 0.15] }); part(M, R.head, [235, 225, 190]).box(0.02, 0.06, 0.02, { at: [s * 0.02, -0.07, 0.3] }); }
  part(M, R.tail, hex(0xb08072)).drum(0.045, 0.03, 0.36, 5, { rx: -PI / 2 }); part(M, R.tip, hex(0xa07266)).drum(0.03, 0.008, 0.42, 5, { rx: -PI / 2 });
  for (const b of [R.fr, R.fl, R.br, R.bl]) part(M, b, shade(FUR, 0.7)).box(0.07, 0.22, 0.08, { at: [0, -0.22, 0], top: 1.3 }).box(0.08, 0.04, 0.13, { at: [0, -0.24, 0.04] });
}, (p, m, t) => {
  const run = m.walked * 7.5, go = m.action === "idle" || m.action === "windup" ? 0 : 1, s = sin(run), c = cos(run);
  p.off(0, m.x, m.y + go * abs(s) * 0.07, m.z); p.rot(0, 0, m.facing, 0); p.size(0, 1.28); p.rot(R.body, go * c * 0.14);
  p.rot(R.fr, s * 0.9 * go); p.rot(R.fl, sin(run + 0.7) * 0.9 * go); p.rot(R.br, -s * 0.9 * go); p.rot(R.bl, -sin(run + 0.7) * 0.9 * go);
  const w = sin(t * 7 + m.born * 9); p.rot(R.tail, -0.12, w * 0.4, 0); p.rot(R.tip, 0.2, w * 0.6, 0); p.rot(R.head, 0.1 + go * s * 0.08, go ? 0 : sin(t * 3 + m.born) * 0.3, 0);
  if (m.state === "windup") { const k = clamp(m.t / 0.16); p.off(R.body, 0, -0.07 * k, -0.08 * k); p.rot(R.body, -0.18 * k); p.rot(R.head, -0.3 * k); }
  if (m.state === "dart") { p.rot(R.body, -0.22); p.rot(R.head, -0.25); p.off(R.root, 0, 0.1, 0); }
  if (m.recoiling) { p.rot(R.head, 0.4); p.off(R.body, 0, -0.04, 0); }
  rise(p, 0, m);
});

// ---- slime ---------------------------------------------------------------------
const slime = rig([[-1, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0.3, 0.2]], (M) => {
  const c = hex(0x5f8f4a);
  part(M, 1, shade(c, 0.62)).ball(0.56, 0.16, 0.56, 12, 3, { at: [0, 0.07, 0], from: -0.4 }); part(M, 1, c, MAT.metal).ball(0.46, 0.56, 0.46, 11, 6, { at: [0, 0.06, 0], from: 0 });
  part(M, 1, shade(c, 1.5)).ball(0.13, 0.09, 0.1, 6, 3, { at: [-0.17, 0.46, 0.12] }); for (let i = 0; i < 6; i++) part(M, 1, shade(c, 0.75)).ball(0.1, 0.07, 0.1, 6, 3, { at: [sin(i * 1.05 + 0.4) * 0.52, 0.04, cos(i * 1.05 + 0.4) * 0.52] });
  part(M, 1, BONE).stick([0.1, 0.5, -0.12], [0.24, 0.62, -0.2], 0.03, 0.03, 4).ball(0.05, 0.05, 0.05, 5, 3, { at: [0.25, 0.63, -0.21] });
  part(M, 2, [220, 255, 120], MAT.glow); for (const s of [-1, 1]) M.box(0.11, 0.13, 0.08, { at: [s * 0.15, -0.02, 0.17] }); part(M, 2, [20, 34, 16]).box(0.22, 0.045, 0.06, { at: [0, -0.13, 0.25] });
}, (p, m, t) => {
  const k = m.radius / 0.56, air = m.y > 0.01 ? 1 : 0; let squash = 1 + sin(t * 4 + m.born * 3) * 0.05;
  if (m.state === "windup") squash = 1 - 0.42 * ease(clamp(m.t / 0.45)); else if (air) squash = 1.22; else if (m.state === "rest") squash = 1 - 0.35 * max(0, 1 - m.t * 3); else if (m.state === "gather") squash = 1 - 0.28 * sin(clamp(m.t / 0.42) * PI);
  if (m.hurtT < 0.2) squash *= 0.8;
  p.off(0, m.x, m.y, m.z); p.rot(0, 0, m.facing, 0); p.size(0, k * (2 - squash) ** 0.6, k * squash, k * (2 - squash) ** 0.6);
  if (m.rising > 0) p.size(0, 1, 1 - clamp(m.rising / 0.9) * 0.95, 1);
});

// ---- the warden: every third depth --------------------------------------------
const B = { root: 0, body: 1, head: 2, armR: 3, handR: 4, maul: 5, armL: 6, handL: 7, legR: 8, shinR: 9, legL: 10, shinL: 11, cape: 12 };
const PLATE = hex(0x77757f), HORN = hex(0xd8c8a0);
const boss = rig([[-1, 0, 0, 0], [0, 0, 1.02, 0], [1, 0, 0.98, 0.22], [1, -0.62, 0.82, 0.02], [3, 0, -0.52, 0], [4, 0, -0.5, 0.05], [1, 0.62, 0.82, 0.02], [6, 0, -0.52, 0], [0, -0.28, 1.0, 0], [8, 0, -0.48, 0], [0, 0.28, 1.0, 0], [10, 0, -0.48, 0], [1, 0, 0.9, -0.34]], (M) => {
  part(M, B.body, hex(0x6d5d50)).box(0.72, 0.4, 0.5, { at: [0, -0.1, 0], top: 1.2 }); part(M, B.body, PLATE, MAT.metal).box(0.9, 0.62, 0.62, { at: [0, 0.3, 0.02], top: [1.22, 0.95] }); part(M, B.body, shade(PLATE, 1.5), MAT.metal).box(0.16, 0.6, 0.08, { at: [0, 0.3, 0.33] }); part(M, B.body, hex(0x9a7a3e), MAT.metal).box(0.84, 0.12, 0.6, { at: [0, 0.12, 0] });
  part(M, B.body, [255, 110, 30], MAT.glow).box(0.1, 0.24, 0.04, { at: [-0.22, 0.46, 0.35], rz: 0.4 }).box(0.1, 0.24, 0.04, { at: [0.22, 0.46, 0.35], rz: -0.4 });
  part(M, B.head, BONE).ball(0.25, 0.26, 0.26, 8, 5, { at: [0, 0.16, 0.02] }).box(0.28, 0.16, 0.22, { at: [0, -0.1, 0.1] }); part(M, B.head, PLATE, MAT.metal).ball(0.29, 0.27, 0.29, 8, 4, { at: [0, 0.2, -0.02], from: 0.05 }).box(0.08, 0.24, 0.07, { at: [0, 0.1, 0.27] }); part(M, B.head, [18, 14, 14]).box(0.42, 0.13, 0.06, { at: [0, 0.1, 0.24] });
  for (const s of [-1, 1]) { part(M, B.head, [255, 130, 30], MAT.glow).box(0.12, 0.09, 0.06, { at: [s * 0.12, 0.12, 0.27] }); part(M, B.head, HORN).stick([s * 0.24, 0.3, 0], [s * 0.54, 0.38, 0.02], 0.1, 0.075, 6).stick([s * 0.54, 0.38, 0.02], [s * 0.7, 0.74, 0.1], 0.075, 0.012, 6); }
  for (const [arm, hand, s] of [[B.armR, B.handR, -1], [B.armL, B.handL, 1]]) {
    part(M, arm, shade(PLATE, 1.15), MAT.metal).ball(0.32, 0.27, 0.32, 8, 4, { at: [s * 0.06, 0.02, 0], from: -0.25 }); part(M, arm, HORN).drum(0.07, 0.005, 0.28, 5, { at: [s * 0.14, 0.2, 0], rz: -s * 0.5 }); part(M, arm, hex(0x7c6a5a)).drum(0.14, 0.17, 0.5, 7, { at: [0, -0.52, 0] });
    part(M, hand, PLATE, MAT.metal).drum(0.15, 0.19, 0.36, 7, { at: [0, -0.4, 0] }); part(M, hand, hex(0x7c6a5a)).ball(0.16, 0.16, 0.16, 7, 4, { at: [0, -0.5, 0] });
  }
  for (const [leg, shin] of [[B.legR, B.shinR], [B.legL, B.shinL]]) { part(M, leg, hex(0x6d5d50)).drum(0.17, 0.22, 0.5, 7, { at: [0, -0.5, 0] }); part(M, shin, PLATE, MAT.metal).drum(0.2, 0.19, 0.42, 7, { at: [0, -0.44, 0] }).box(0.34, 0.16, 0.5, { at: [0, -0.52, 0.08], top: 0.8 }); }
  part(M, B.maul, hex(0x4c3623), MAT.wood).drum(0.055, 0.055, 1.7, 6, { at: [0, 0, -0.5], rx: PI / 2 }); part(M, B.maul, shade(PLATE, 0.9), MAT.metal).box(0.44, 0.44, 0.66, { at: [0, 0, 1.16], centre: true, rough: 0.02, rng: { next: () => 0.5 } }).box(0.5, 0.5, 0.1, { at: [0, 0, 0.9], centre: true }).box(0.5, 0.5, 0.1, { at: [0, 0, 1.42], centre: true }); part(M, B.maul, [255, 110, 30], MAT.glow).box(0.46, 0.1, 0.3, { at: [0, 0, 1.16], centre: true });
  const c = hex(0x4a2a34), n = 6; for (let i = 0; i < n; i++) { const P = (k, low) => { const u = k / n - 0.5; return [u * (low ? 1.3 : 1.0), low ? -1.35 - 0.2 * (k % 2) : 0, -0.18 * (1 - 4 * u * u) - (low ? 0.15 : 0)]; }; part(M, B.cape, shade(c, i % 2 ? 0.8 : 1.15)).quad(P(i, 0), P(i + 1, 0), P(i + 1, 1), P(i, 1)); M.set({ color: shade(c, 0.5) }).quad(P(i, 1), P(i + 1, 1), P(i + 1, 0), P(i, 0)); }
}, (p, m, t) => {
  const moving = m.action === "move" ? 1 : 0, s = sin(m.walked * 2.9), c = cos(m.walked * 2.9), idle = sin(t * 1.6);
  p.off(0, m.x, m.y, m.z); p.rot(0, 0, m.facing, 0); p.size(0, 1.08); p.rot(B.body, 0.24 + idle * 0.02, s * 0.1 * moving, 0); p.off(B.body, 0, abs(c) * 0.05 * moving - 0.03 + idle * 0.012, 0); p.rot(B.head, -0.18, 0, 0);
  p.rot(B.legR, -0.12 - s * 0.5 * moving, 0, -0.08); p.rot(B.shinR, 0.2 + max(0, c) * 0.6 * moving); p.rot(B.legL, -0.12 + s * 0.5 * moving, 0, 0.08); p.rot(B.shinL, 0.2 + max(0, -c) * 0.6 * moving);
  p.rot(B.armR, -0.35 + s * 0.12 * moving, 0, -0.18); p.rot(B.handR, -0.7); p.rot(B.maul, 0.35, 0.35, 0); p.rot(B.armL, -0.3 - s * 0.2 * moving, 0, 0.3); p.rot(B.handL, -0.7); p.rot(B.cape, 0.1 + 0.18 * moving, 0, idle * 0.03);
  const A = m.attack && BOSS_ATTACKS[m.attack], up = m.state === "windup" ? out(clamp(m.t / (A.windup * 0.6))) : 0, hit = m.state === "strike" ? clamp(m.t / 0.09) : m.state === "recover" && m.attack !== "charge" ? 1 - ease(clamp((m.t - 0.2) / 0.5)) : 0;
  if (m.attack === "cleave") { p.rot(B.body, 0.2 * hit, -1.05 * up + (m.state === "windup" ? 0 : 0.95 * hit), 0); p.rot(B.armR, -0.9 * (up + hit), -0.6 * up + 0.7 * hit, -0.3 * up); p.rot(B.handR, 0.5 * (up + hit)); p.rot(B.legL, -0.35 * hit); }
  if (m.attack === "quake") { p.rot(B.armR, -2.3 * up - 0.5 * hit, 0, 0.3 * up); p.rot(B.armL, -2.2 * up - 0.5 * hit, 0, -0.3 * up); p.rot(B.body, -0.45 * up + 0.75 * hit); p.rot(B.maul, 0.2 * hit); p.off(B.body, 0, 0.1 * up - 0.22 * hit, 0); p.rot(B.legR, -0.4 * hit); p.rot(B.legL, -0.4 * hit); p.rot(B.shinR, 0.6 * hit); p.rot(B.shinL, 0.6 * hit); }
  if (m.attack === "charge") { const run = m.state === "strike" ? 1 : 0, q = up + run, paw = m.state === "windup" ? max(0, sin(m.t * 14)) * 0.5 : 0; p.rot(B.body, 0.55 * q); p.rot(B.head, -0.45 * q); p.rot(B.legR, paw); p.rot(B.armR, 0.7 * q); p.rot(B.armL, 0.7 * q); if (run) { const g = sin(m.walked * 3.4); p.rot(B.legR, -g * 0.8); p.rot(B.legL, g * 0.8); p.rot(B.cape, 0.7); } }
  if (m.t < 0 && m.state === "recover") p.rot(B.body, 0.3, sin(t * 9) * 0.15, 0);
});

// ---- things with a moving part --------------------------------------------------
const WOOD = hex(0x7a5836), IRON = hex(0x57565c), GOLD = hex(0xd8a53c);
const chest = rig([[-1, 0, 0, 0], [0, 0, 0.4, -0.3]], (M) => {
  part(M, 0, WOOD, MAT.wood).box(0.94, 0.4, 0.62); part(M, 1, shade(WOOD, 1.12), MAT.wood).drum(0.31, 0.31, 0.94, 8, { at: [-0.47, 0, 0.31], rz: -PI / 2, turn: PI / 8, squash: 0.8 });
  for (const x of [-0.36, 0.36]) { part(M, 0, IRON, MAT.metal).box(0.1, 0.42, 0.66, { at: [x, 0, 0] }); part(M, 1, IRON, MAT.metal).drum(0.33, 0.33, 0.1, 8, { at: [x - 0.05, 0, 0.31], rz: -PI / 2, turn: PI / 8, squash: 0.8 }); }
  part(M, 1, GOLD, MAT.metal).box(0.16, 0.2, 0.06, { at: [0, -0.12, 0.62] }); part(M, 0, [34, 24, 18]).box(0.8, 0.02, 0.48, { at: [0, 0.392, 0] });
  // what he left at the bottom: a few coins that shine when the light is on them, and only then
  for (let i = 0; i < 13; i++) part(M, 0, shade(GOLD, 0.85 + 0.12 * (i % 4)), MAT.metal).drum(0.075, 0.07, 0.03, 6, { at: [-0.27 + ((i * 0.37) % 0.56), 0.41 + 0.012 * (i % 3), -0.14 + ((i * 0.23) % 0.29)] });
}, (p, c, t) => { p.off(0, c.x, 0, c.z); p.rot(0, 0, c.facing, 0); if (c.open) { const k = clamp((t - c.openedAt) / 0.35); p.rot(1, -1.9 * out(k) + 0.12 * sin(k * 9) * (1 - k)); } });
// One leaf, standing in its hinge and pointing along +z.
const doorLeaf = (locked) => rig([[-1, 0, 0, 0]], (M) => {
  for (let i = 0; i < 4; i++) part(M, 0, shade(WOOD, 0.85 + 0.1 * ((i * 7) % 4)), MAT.wood).box(0.1, LEAF.top - 0.02, 0.27, { at: [0, 0.02, 0.17 + i * 0.285] });
  part(M, 0, IRON, MAT.metal); for (const y of [0.35, 1.1, 1.85]) M.box(LEAF.thick, locked ? 0.14 : 0.09, 1.1, { at: [0, y, 0.6] }); if (locked) for (const y of [0.42, 1.17, 1.92]) for (let i = 0; i < 4; i++) M.box(0.17, 0.05, 0.05, { at: [0, y, 0.2 + i * 0.27] });
  part(M, 0, locked ? GOLD : IRON, MAT.metal).box(0.2, locked ? 0.34 : 0.12, locked ? 0.2 : 0.07, { at: [0, 0.95, 1.06] });
}, (p, leaf) => { p.off(0, leaf.x, 0, leaf.z); p.rot(0, 0, leaf.yaw, 0); });
const spikes = rig([[-1, 0, 0, 0], [0, 0, 0, 0]], (M) => {
  part(M, 0, hex(0x4e4c50), MAT.metal).box(1.66, 0.05, 1.66, { at: [0, -0.045, 0], top: 0.97 }); part(M, 0, hex(0x77747a), MAT.metal); for (const s of [-1, 1]) M.box(1.68, 0.04, 0.09, { at: [0, -0.01, s * 0.79] }).box(0.09, 0.04, 1.68, { at: [s * 0.79, -0.01, 0] });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = (i - 1.5) * 0.4, z = (j - 1.5) * 0.4; part(M, 0, [14, 13, 16]).drum(0.085, 0.085, 0.012, 6, { at: [x, 0.0, z] }); part(M, 1, hex(0xc2c4c8), MAT.metal).drum(0.06, 0.004, 0.72, 5, { at: [x, -0.02, z] }); }
}, (p, t) => { p.off(0, t.x, 0, t.z); const up = t.phase === "up" ? clamp(t.t / 0.06) : t.phase === "warn" ? 0.17 + 0.04 * sin(t.t * 55) : t.phase === "cool" ? max(0, 1 - t.t / 0.5) : 0.0; p.off(1, 0, (up - 1) * 0.74, 0); if (t.phase === "warn") p.off(0, sin(t.t * 70) * 0.008, -0.012, 0); });
const blade = rig([[-1, 0, 0, 0], [0, 0, 2.68, 0]], (M) => {
  part(M, 1, hex(0x6c6a70), MAT.metal).drum(0.035, 0.035, 1.75, 5, { at: [0, -1.75, 0] }); part(M, 1, hex(0xc8ccd2), MAT.metal); const n = 8, P = (i, k) => { const a = -1.15 + (2.3 * i) / n; return [sin(a) * k, -1.55 - cos(a) * k * 0.92, 0]; };
  for (let i = 0; i < n; i++) for (const s of [1, -1]) { const q = [P(i, 0.24), P(i + 1, 0.24), P(i + 1, 0.78), P(i, 0.78)], e = q.map((v, j) => [v[0], v[1], j < 2 ? s * 0.05 : 0]); M.set({ color: hex(0x8d9096) }); if (s > 0) M.quad(e[3], e[2], e[1], e[0]); else M.quad(e[0], e[1], e[2], e[3]); M.set({ color: hex(0xe8ecf0) }); const f = [P(i, 0.66), P(i + 1, 0.66), P(i + 1, 0.79), P(i, 0.79)].map((v) => [v[0], v[1], s * 0.02]); if (s > 0) M.quad(f[3], f[2], f[1], f[0]); else M.quad(f[0], f[1], f[2], f[3]); }
}, (p, t) => { p.off(0, t.x, 0, t.z); if (!t.dx) p.rot(0, 0, -PI / 2, 0); p.rot(1, 0, 0, Math.asin(clamp((t.offset || 0) / 2.3, -1, 1))); });
const key = rig([[-1, 0, 0, 0]], (M) => { part(M, 0, GOLD, MAT.metal, 1); const n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI, b = ((i + 1) / n) * 2 * PI; M.stick([0, 0.24 + sin(a) * 0.13, cos(a) * 0.13], [0, 0.24 + sin(b) * 0.13, cos(b) * 0.13], 0.035, 0.035, 5); } M.box(0.06, 0.42, 0.06, { at: [0, -0.3, 0] }).box(0.05, 0.06, 0.15, { at: [0, -0.3, 0.09] }).box(0.05, 0.06, 0.11, { at: [0, -0.18, 0.07] }); }, (p, k, t) => { p.off(0, k.x, 0.62 + sin(t * 2.4) * 0.07, k.z); p.rot(0, 0, t * 1.8, 0); p.size(0, 1.25); });
// What each pedestal sells floats over it: a heart, a blade, a flame.
const icon = (draw) => rig([[-1, 0, 0, 0]], (M) => { part(M, 0, white, MAT.glow); draw(M); }, (p, s, t) => { p.off(0, s.x, 0.72 + sin(t * 1.7 + s.x) * 0.05, s.z); p.rot(0, 0, PI / 4 + sin(t * 0.9 + s.z) * 0.55, 0); p.size(0, 1.15 + 0.5 * max(0, 1 - (t - s.boughtAt) * 2.5)); });
const RED = [214, 52, 46], ORANGE = [255, 140, 40];
const hearts = icon((M) => { M.set({ color: RED }); const rows = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"]; rows.forEach((r, j) => [...r].forEach((c, i) => c === "1" && M.set({ color: j === 0 || (j === 1 && i < 2) ? [255, 130, 110] : RED }).box(0.085, 0.085, 0.13, { at: [(i - 3) * 0.085, 0.24 - j * 0.085, 0] }))); });
const sword = icon((M) => { M.set({ color: [190, 205, 225] }).box(0.11, 0.46, 0.05, { at: [0, -0.04, 0] }).drum(0.055, 0.004, 0.12, 4, { at: [0, 0.42, 0] }); M.set({ color: [230, 170, 60] }).box(0.32, 0.07, 0.08, { at: [0, -0.1, 0] }).box(0.07, 0.16, 0.07, { at: [0, -0.26, 0] }); });
const torch = icon((M) => { M.set({ color: ORANGE }).ball(0.13, 0.15, 0.13, 7, 4, { at: [0, 0.14, 0] }).drum(0.12, 0.004, 0.26, 7, { at: [0, 0.2, 0] }); M.set({ color: [255, 220, 120] }).ball(0.08, 0.09, 0.14, 6, 3, { at: [0, 0.12, 0.04] }); M.set({ color: [120, 82, 50] }).drum(0.045, 0.06, 0.28, 6, { at: [0, -0.24, 0] }); });

export const RIGS = { hero, skeleton, rat, slime, boss, chest, door: doorLeaf(false), lockedDoor: doorLeaf(true), spikes, blade, key, hearts, sword, torch };
