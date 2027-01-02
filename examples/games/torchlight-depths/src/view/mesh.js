// A small kit for building flat-shaded geometry out of code: boxes, drums and
// lumps with a colour, a material and a bone each.
import * as THREE from "three";
import { BACK } from "./framing.js";

export const MAT = { stone: 0, wood: 1, plain: 2, water: 3, glow: 4, metal: 5, floor: 6 };
const { sin, cos, PI, hypot } = Math;
export const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
export const shade = (c, k) => c.map((v) => Math.max(0, Math.min(255, v * k)));
export const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Rotation (x, then z, then y) followed by a move, as a function on points.
export function place({ at = [0, 0, 0], rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
  const [cx, sx, cy, sy, cz, sz] = [cos(rx), sin(rx), cos(ry), sin(ry), cos(rz), sin(rz)];
  const k = Array.isArray(s) ? s : [s, s, s];
  return ([x, y, z]) => {
    x *= k[0]; y *= k[1]; z *= k[2];
    [y, z] = [y * cx - z * sx, y * sx + z * cx];
    [x, y] = [x * cz - y * sz, x * sz + y * cz];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    return [x + at[0], y + at[1], z + at[2]];
  };
}

export class Mesher {
  // With `still` set, faces the fixed camera can never see are left out.
  constructor({ still = false } = {}) { this.still = still; this.pos = []; this.nor = []; this.col = []; this.mat = []; this.bon = []; this.now = { color: [128, 128, 128], mat: MAT.stone, cut: 0, moss: 0, bone: 0, seed: 0 }; }
  set(o) { Object.assign(this.now, o); return this; }
  tri(a, b, c, ca, cb, cc) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    if (this.still && nx * BACK[0] + ny * BACK[1] + nz * BACK[2] < 0.01) return;
    const { color, mat, cut, moss, bone, seed } = this.now;
    for (const [p, k] of [[a, ca], [b, cb], [c, cc]]) {
      this.pos.push(p[0], p[1], p[2]); this.nor.push(nx, ny, nz);
      const q = k && k.color ? k.color : color; this.col.push(q[0], q[1], q[2], 255);
      this.mat.push(mat, cut, k && k.moss !== undefined ? k.moss : moss, seed); this.bon.push(bone);
    }
  }
  quad(a, b, c, d, ka, kb, kc, kd) { this.tri(a, b, c, ka, kb, kc); this.tri(a, c, d, ka, kc, kd); }
  hull(p, faces) { for (const f of faces) for (let i = 2; i < f.length; i++) this.tri(p[f[0]], p[f[i - 1]], p[f[i]]); }
  // A box standing on its base; `top` narrows the upper end, `rough` shifts corners.
  box(w, h, d, o = {}) {
    const go = place(o), t = o.top === undefined ? [1, 1] : Array.isArray(o.top) ? o.top : [o.top, o.top], y0 = o.centre ? -h / 2 : 0, r = o.rough || 0, j = () => (r ? (o.rng.next() - 0.5) * 2 * r : 0);
    const c = (x, y, z) => go([x + j(), y + j() * 0.6, z + j()]), W = w / 2, D = d / 2, u = W * t[0], v = D * t[1], lean = o.lean || [0, 0];
    const p = [c(-W, y0, -D), c(W, y0, -D), c(W, y0, D), c(-W, y0, D), c(-u + lean[0], y0 + h, -v + lean[1]), c(u + lean[0], y0 + h, -v + lean[1]), c(u + lean[0], y0 + h, v + lean[1]), c(-u + lean[0], y0 + h, v + lean[1])];
    this.hull(p, [[3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4], [0, 1, 2, 3]]);
    return this;
  }
  // A drum along y from radius a to radius b.
  drum(a, b, h, n = 8, o = {}) {
    const go = place(o), y0 = o.centre ? -h / 2 : 0, k = o.squash || 1, turn = o.turn || 0;
    const ring = (r, y) => Array.from({ length: n }, (_, i) => { const t = turn + (i / n) * 2 * PI, q = o.wobble ? 1 + (o.rng.next() - 0.5) * o.wobble : 1; return go([sin(t) * r * q, y, cos(t) * r * q * k]); });
    const lo = ring(a, y0), hi = ring(b, y0 + h);
    for (let i = 0; i < n; i++) { const q = (i + 1) % n; this.quad(lo[i], lo[q], hi[q], hi[i]); }
    if (b > 1e-3 && !o.open) for (let i = 2; i < n; i++) this.tri(hi[0], hi[i - 1], hi[i]);
    if (a > 1e-3 && !o.open) for (let i = 2; i < n; i++) this.tri(lo[0], lo[i], lo[i - 1]);
    return this;
  }
  // A lump: an ellipsoid of few faces. `from`/`to` cut it between two heights (-1..1).
  ball(rx, ry, rz, n = 8, m = 5, o = {}) {
    const go = place(o), from = o.from ?? -1, to = o.to ?? 1, rows = [];
    for (let j = 0; j <= m; j++) { const e = Math.asin(from) + ((Math.asin(to) - Math.asin(from)) * j) / m; rows.push(Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * PI; return go([sin(t) * cos(e) * rx, sin(e) * ry, cos(t) * cos(e) * rz]); })); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = (i + 1) % n; this.quad(rows[j][i], rows[j][q], rows[j + 1][q], rows[j + 1][i]); }
    return this;
  }
  // A stick between two points.
  stick(a, b, ra, rb = ra, n = 5) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz), ry = Math.atan2(dx, dz), rx = Math.acos(Math.max(-1, Math.min(1, dy / l)));
    return this.drum(ra, rb, l, n, { at: a, rx, ry });
  }
  get triangles() { return this.pos.length / 9; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(new Uint8Array(this.col.map(Math.round)), 4, true));
    g.setAttribute("aMat", new THREE.Float32BufferAttribute(this.mat, 4));
    g.setAttribute("aBone", new THREE.Float32BufferAttribute(this.bon, 1));
    return g;
  }
}
