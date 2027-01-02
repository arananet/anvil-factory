// Turns one dungeon into geometry: a detailed mesh per area for the eye, plain
// shapes for the torch's shadows, and a table of distances for the fires' shadows.
import { Rng, hash } from "../core/rng.js";
import { Mesher, MAT, hex, shade, blend, place } from "./mesh.js";
import { LOOKS } from "./themes.js";
const { sin, cos, max, min, abs, hypot, PI, atan2 } = Math;
const IRON = hex(0x4b4a4e), BONE = hex(0xcfc3a4), WOOD = hex(0x7a5836), DARKWOOD = hex(0x4c3623);
export const ANGLES = 512;

export function buildLevel(D, seed) {
  const look = LOOKS[D.theme], rng = new Rng(hash(seed, D.depth, "look")), areas = [...D.rooms, ...D.corridors];
  // Every solid that can be cut down gets a line in the table of heights.
  const cutOf = new Map(); let lines = 1;
  for (const s of D.solids) if (s.top > 0.7 && !s.hidden && s.kind !== "bars" && s.kind !== "post") cutOf.set(s, lines++);
  const meshers = new Map(areas.map((a) => [a.id, new Mesher({ still: true })])), shadow = new Mesher();
  const B = { D, look, rng, cutOf, water: new Map(), of: (s) => meshers.get(s.area) || meshers.get(areas[0].id) };
  ground(B, meshers, areas);
  for (const s of D.solids) { (SOLIDS[s.kind] || (() => {}))(B, B.of(s).set({ cut: cutOf.get(s) || 0, moss: look.damp * 0.5, seed: 0 }), s); caster(shadow, s); }
  for (const p of D.props) (PROPS[p.kind] || (() => {}))(B, meshers.get(p.roomId).set({ cut: wallBehind(B, p), moss: 0, seed: 0 }), p);
  for (const f of D.flames) sconce(B, meshers.get(f.roomId), f);
  for (const a of D.accents) accent(B, meshers.get(a.roomId), a);
  for (const g of D.decor) gate(B, meshers.get(D.rooms.find((r) => abs(r.x - g.x) < r.w / 2 && abs(r.z - g.z) < r.d / 2).id), g);
  for (const p of D.shrine) pedestal(B, meshers.get(D.rooms.find((r) => r.role === "stairs").id), p);
  for (const t of D.traps) if (t.kind === "blade") gallows(B, meshers.get(D.rooms.find((r) => abs(r.x - t.x) < r.w / 2 && abs(r.z - t.z) < r.d / 2).id), t);
  return { look, cutOf, areas: areas.map((a) => ({ area: a, mesh: meshers.get(a.id), water: B.water.get(a.id) })), shadow, rock: rock(B, areas) };
}

// ---- ground ---------------------------------------------------------------
const carve = (list, h) => list.flatMap((r) => {
  const [a, b, c, d] = [max(r[0], h[0]), max(r[1], h[1]), min(r[2], h[2]), min(r[3], h[3])];
  if (a >= c || b >= d) return [r];
  return [[r[0], r[1], a, r[3]], [c, r[1], r[2], r[3]], [a, r[1], c, b], [a, d, c, r[3]]].filter((q) => q[2] - q[0] > 0.05 && q[3] - q[1] > 0.05);
});
function ground(B, meshers, areas) {
  const { D, look, rng } = B, pit = D.pit && [D.pit.x - D.pit.w / 2, D.pit.z - D.pit.d / 2, D.pit.x + D.pit.w / 2, D.pit.z + D.pit.d / 2];
  const mosses = D.props.filter((p) => p.kind === "moss");
  for (const a of areas) {
    const M = meshers.get(a.id), x0 = a.x - a.w / 2, x1 = a.x + a.w / 2, z0 = a.z - a.d / 2, z1 = a.z + a.d / 2, room = a.role !== undefined;
    const near = mosses.filter((m) => abs(m.x - a.x) < a.w / 2 + 2 && abs(m.z - a.z) < a.d / 2 + 2);
    const grown = (x, z) => look.damp + near.reduce((s, m) => s + 0.75 * max(0, 1 - hypot(m.x - x, m.z - z) / (m.size * 1.5)), 0);
    const edge = (x, z) => room ? min(x - x0, x1 - x, z - z0, z1 - z) : a.alongX ? min(z - z0, z1 - z) : min(x - x0, x1 - x);
    let sheets = [[x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1]], holes = D.traps.filter((t) => t.kind === "spikes" && abs(t.x - a.x) < a.w / 2 && abs(t.z - a.z) < a.d / 2).map((t) => [t.x - 0.85, t.z - 0.85, t.x + 0.85, t.z + 0.85]);
    if (pit && D.pit.roomId === a.id) holes.push(pit);
    for (const h of holes) sheets = carve(sheets, h);
    M.set({ color: look.grout, mat: MAT.floor, cut: 0, moss: 0.3, seed: 0.1 });
    for (const [ax, az, bx, bz] of sheets) M.quad([ax, -0.05, bz], [bx, -0.05, bz], [bx, -0.05, az], [ax, -0.05, az]);
    // Flagstones in running courses, each its own size, tone and tilt.
    const across = rng.chance(0.5);
    for (let v = across ? x0 : z0; v < (across ? x1 : z1) - 0.05;) {
      const end = across ? x1 : z1, deep = end - v < 1.5 ? end - v : rng.range(0.85, 1.2);
      const from = across ? z0 : x0, to = across ? z1 : x1;
      for (let u = from - rng.range(0, 0.5); u < to - 0.05;) {
        const long = rng.range(0.9, 1.75), p = max(u, from), q = to - (u + long) < 0.4 ? to : min(u + long, to); u = q === to ? to + 1 : u + long;
        let tiles = [across ? [v, p, v + deep, q] : [p, v, q, v + deep]];
        for (const h of holes) tiles = carve(tiles, h);
        for (const t of tiles) flag(M, t);
      }
      v += deep;
    }
    function flag(M, [ax, az, bx, bz]) {
      const gap = 0.022, bev = 0.045, y = rng.range(-0.012, 0.012), k = rng.range(0.8, 1.12), hue = rng.range(-1, 1);
      const c = shade(blend(look.floor, hue > 0 ? [150, 120, 95] : [110, 120, 128], abs(hue) * 0.16), k);
      M.set({ color: c, mat: MAT.floor, seed: rng.next() });
      const P = (x, z, yy) => [x, yy, z], K = (x, z, s = 1) => ({ color: shade(c, s * (0.62 + 0.38 * min(1, edge(x, z) / 0.55))), moss: grown(x, z) + 0.22 * max(0, 1 - edge(x, z) / 0.8) });
      const X0 = ax + gap, X1 = bx - gap, Z0 = az + gap, Z1 = bz - gap, tl = rng.range(-0.01, 0.01), tr = rng.range(-0.01, 0.01), mx = (X0 + X1) / 2, mz = (Z0 + Z1) / 2;
      const a1 = P(X0 + bev, Z0 + bev, y + tl), b1 = P(X1 - bev, Z0 + bev, y + tr), c1 = P(X1 - bev, Z1 - bev, y - tl), d1 = P(X0 + bev, Z1 - bev, y - tr), e1 = P(mx, mz, y);
      const ka = K(X0, Z0), kb = K(X1, Z0), kc = K(X1, Z1), kd = K(X0, Z1), ke = K(mx, mz);
      M.tri(e1, b1, a1, ke, kb, ka); M.tri(e1, c1, b1, ke, kc, kb); M.tri(e1, d1, c1, ke, kd, kc); M.tri(e1, a1, d1, ke, ka, kd);
      const lo = -0.05, lip = { color: shade(c, 0.8), moss: 0.5 };
      M.quad(P(X1, Z0, lo), P(X1 - bev, Z0 + bev, y), P(X1 - bev, Z1 - bev, y), P(X1, Z1, lo), lip, lip, lip, lip); M.quad(P(X1, Z1, lo), P(X1 - bev, Z1 - bev, y), P(X0 + bev, Z1 - bev, y), P(X0, Z1, lo), lip, lip, lip, lip);
      M.quad(P(X0, Z1, lo), d1, a1, P(X0, Z0, lo), lip, lip, lip, lip); M.quad(P(X0, Z0, lo), a1, b1, P(X1, Z0, lo), lip, lip, lip, lip);
    }
  }
  if (pit) stairwell(B, meshers.get(D.pit.roomId), D.pit);
}

function stairwell({ look, rng }, M, p) {
  const along = p.sx ? "x" : "z", L = p.sx ? p.w : p.d, W = p.sx ? p.d : p.w, n = 8, step = L / n, way = p.sx || p.sz;
  const at = (t, side) => (along === "x" ? [p.x + way * (t - L / 2), p.z + side] : [p.x + side, p.z + way * (t - L / 2)]);
  for (let i = 0; i < n; i++) {
    const [x, z] = at((i + 0.5) * step, 0), top = -0.17 * (i + 1) + 0.05, k = 1 - i * 0.085;
    M.set({ color: shade(look.stone, k * rng.range(0.9, 1.1)), mat: MAT.stone, cut: 0, moss: look.damp, seed: rng.next() });
    M.box(along === "x" ? step - 0.02 : W, 0.17, along === "x" ? W : step - 0.02, { at: [x, top - 0.17, z], rough: 0.012, rng });
  }
  // The far walls of the well and the dark arch the steps run into.
  M.set({ color: shade(look.stone, 0.55), moss: 0.5 });
  const [bx, bz] = at(L - 0.03, 0), [sx, sz] = at(L / 2, 0);
  if (along === "x") M.box(L, 1.6, 0.1, { at: [sx, -1.62, p.z - W / 2 - 0.04] }); else M.box(0.1, 1.6, L, { at: [p.x - W / 2 - 0.04, -1.62, sz] });
  M.set({ color: [10, 11, 16], mat: MAT.plain }); M.box(along === "x" ? 0.08 : W - 0.1, 2.9, along === "x" ? W - 0.1 : 0.08, { at: [bx, -1.5, bz] });
  M.set({ color: shade(look.stone, 1.05), mat: MAT.stone, moss: look.damp });
  for (const s of [-1, 1]) { const [x, z] = at(L - 0.06, s * (W / 2 + 0.05)); for (let y = 0; y < 1.5; y += 0.38) M.set({ color: shade(look.stone, rng.range(0.9, 1.2)), seed: rng.next() }).box(0.34, 0.36, 0.34, { at: [x, y, z], rough: 0.02, rng }); }
  for (let i = -3; i <= 3; i++) { const a = (i / 3.5) * 1.45, [x, z] = at(L - 0.06, sin(a) * (W / 2 + 0.02)); M.set({ color: shade(look.stone, i ? rng.range(0.9, 1.15) : 1.3), seed: rng.next() }).box(along === "x" ? 0.34 : 0.4, 0.34, along === "x" ? 0.4 : 0.34, { at: [x, 1.42 + cos(a) * 0.5, z], rough: 0.03, rng }); }
}

// Dark living rock beyond the walls, so the rooms sit in something.
function rock({ rng }, areas) {
  const M = new Mesher({ still: true }), x0 = min(...areas.map((a) => a.x - a.w / 2)) - 16, x1 = max(...areas.map((a) => a.x + a.w / 2)) + 16, z0 = min(...areas.map((a) => a.z - a.d / 2)) - 16, z1 = max(...areas.map((a) => a.z + a.d / 2)) + 16;
  const c = 1.35, nx = Math.ceil((x1 - x0) / c), nz = Math.ceil((z1 - z0) / c);
  const inside = (x, z) => areas.some((a) => abs(x - a.x) < a.w / 2 + 0.75 && abs(z - a.z) < a.d / 2 + 0.75);
  const P = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: nz + 1 }, (_, j) => { const x = x0 + i * c, z = z0 + j * c, q = inside(x, z); return [x + (q ? 0 : rng.range(-0.5, 0.5)), q ? -0.6 : rng.range(-0.75, 0.28), z + (q ? 0 : rng.range(-0.5, 0.5))]; }));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (inside(x0 + (i + 0.5) * c, z0 + (j + 0.5) * c)) continue;
    const k = rng.range(0.7, 1.15);
    M.set({ color: shade([42, 44, 50], k), mat: MAT.stone, seed: rng.next(), moss: 0 });
    M.quad(P[i][j + 1], P[i + 1][j + 1], P[i + 1][j], P[i][j]);
  }
  return M;
}

// ---- solids ---------------------------------------------------------------
function course(B, M, { x, z, w, d, top }) {
  // A wall of single blocks in running courses; only the faces toward the camera exist.
  const { rng, look } = B, alongX = w > d, run = alongX ? w : d, thick = alongX ? d : w, low = top < 1;
  M.set({ color: shade(look.grout, 1.0), mat: MAT.stone, moss: 0.2, seed: 0.3 });
  M.box(w - 0.1, top - 0.05, d - 0.1, { at: [x, -0.05, z] }); // shorter than the blocks, or it would be all one sees of the wall's end
  const rows = low ? 1 : Math.round(top / 0.5), h = top / rows;
  for (let r = 0; r < rows; r++) {
    let t = -run / 2;
    for (let first = true; t < run / 2 - 0.02; first = false) {
      let l = rng.range(0.6, 1.25) * (first && r % 2 ? 0.55 : 1);
      if (run / 2 - (t + l) < 0.38) l = run / 2 - t;
      const mid = t + l / 2, out = rng.range(-0.035, 0.05), bx = alongX ? x + mid : x + out, bz = alongX ? z + out : z + mid, hue = rng.range(-1, 1), last = r === rows - 1;
      const chip = last && rng.chance(0.12) ? rng.range(0.1, 0.22) : 0, soot = B.D.flames.reduce((s, f) => (f.sx || f.sz) && hypot(f.x - bx, f.z - bz) < 0.95 && r * h > 1.7 ? 0.55 : s, 1);
      const c = shade(blend(look.stone, hue > 0 ? [140, 112, 90] : [104, 116, 128], abs(hue) * 0.2), rng.range(0.78, 1.14) * (0.72 + 0.28 * min(1, (r + 0.6) / 2)) * soot);
      M.set({ color: c, moss: look.damp * (r === 0 ? 1.6 : 0.8) + (rng.chance(0.15) ? 0.25 : 0), seed: rng.next() });
      const W = alongX ? l - 0.035 : thick, Q = alongX ? thick : l - 0.035, H = h - 0.03 - chip, b = 0.05;
      // body, then a worn upper edge that catches the light
      M.box(W, H - b, Q, { at: [bx, r * h, bz], rough: 0.016, rng });
      M.set({ color: shade(c, 1.16) }); M.box(W, b, Q, { at: [bx, r * h + H - b, bz], top: [(W - 2 * b) / W, (Q - 2 * b) / Q] });
      t += l;
    }
  }
}
const SOLIDS = {
  wall(B, M, s) { course(B, M, s); },
  pillar(B, M, s) {
    const { rng, look } = B, c = (k) => shade(look.stone, k * rng.range(0.92, 1.08));
    M.set({ color: c(0.95), mat: MAT.stone }).box(s.r * 2.1, 0.26, s.r * 2.1, { at: [s.x, 0, s.z], rough: 0.02, rng });
    M.set({ color: c(1.1) }).drum(s.r * 1.02, s.r * 0.86, 0.16, 10, { at: [s.x, 0.26, s.z] });
    let y = 0.42; const drums = 4, h = (s.top - 0.42 - 0.5) / drums;
    for (let i = 0; i < drums; i++) { M.set({ color: c(rng.range(0.85, 1.1)), seed: rng.next() }).drum(s.r * 0.8, s.r * 0.77, h - 0.03, 10, { at: [s.x + rng.range(-0.015, 0.015), y, s.z], turn: rng.next(), wobble: 0.05, rng }); y += h; }
    M.set({ color: c(1.1) }).drum(s.r * 0.78, s.r * 1.06, 0.22, 10, { at: [s.x, y, s.z] }); M.set({ color: c(1) }).box(s.r * 2.15, 0.26, s.r * 2.15, { at: [s.x, y + 0.22, s.z], rough: 0.02, rng });
  },
  barrel(B, M, s) {
    const { rng } = B, r = s.r, at = [s.x, 0, s.z], c = shade(WOOD, rng.range(0.85, 1.2)), turn = s.rot;
    const band = (y, a, b) => M.set({ color: IRON, mat: MAT.metal }).drum(a + 0.015, b + 0.015, 0.07, 10, { at: [s.x, y, s.z], turn });
    M.set({ color: c, mat: MAT.wood, seed: rng.next() }).drum(r * 0.82, r, 0.45, 10, { at, turn }).drum(r, r * 0.84, 0.45, 10, { at: [s.x, 0.45, s.z], turn });
    band(0.12, r * 0.87, r * 0.9); band(0.74, r * 0.92, r * 0.88);
    M.set({ color: shade(c, 0.5), mat: MAT.wood }).drum(r * 0.7, r * 0.7, 0.02, 10, { at: [s.x, 0.9, s.z], turn });
  },
  crate(B, M, s) {
    const { rng } = B, one = (x, y, z, k, ry) => {
      const c = shade(WOOD, rng.range(0.85, 1.25)), e = 0.09;
      M.set({ color: shade(c, 0.72), mat: MAT.wood, seed: rng.next() }).box(k - 0.05, k - 0.02, k - 0.05, { at: [x, y, z], ry });
      M.set({ color: shade(c, 1.15) });
      for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const q = place({ at: [x, y, z], ry })([u * (k / 2 - e / 2), 0, v * (k / 2 - e / 2)]); M.box(e, k, e, { at: q, ry }); }
      for (const yy of [0, k - e]) for (const [u, v, a, b] of [[0, 1, k, e], [1, 0, e, k], [0, -1, k, e], [-1, 0, e, k]]) { const q = place({ at: [x, y + yy, z], ry })([u * (k / 2 - e / 2), 0, v * (k / 2 - e / 2)]); M.box(a, e, b, { at: q, ry }); }
      const q = place({ at: [x, y, z], ry })([0, k / 2, k / 2 - 0.02]); M.box(e, k * 1.15, 0.03, { at: q, ry, rz: 0.78, centre: true });
    };
    one(s.x, 0, s.z, 0.8, 0); if (s.top > 1) one(s.x + 0.04, 0.8, s.z - 0.03, 0.6, 0.3);
  },
  rubble(B, M, s) {
    const { rng, look } = B;
    for (let i = 0; i < 13; i++) { const a = rng.range(0, 6.28), d = rng.range(0, s.r + 0.12), k = rng.range(0.14, 0.36) * (1.25 - d); M.set({ color: shade(look.stone, rng.range(0.65, 1.1)), mat: MAT.stone, seed: rng.next() }).box(k * 1.3, k, k, { at: [s.x + cos(a) * d, max(0, 0.34 - d * 0.7) * rng.next(), s.z + sin(a) * d], ry: a, rx: rng.range(-0.5, 0.5), rough: k * 0.16, rng }); }
  },
  coffin(B, M, s) {
    const { rng, look } = B, c = shade(look.stone, 0.95);
    M.set({ color: c, mat: MAT.stone, seed: rng.next() }).box(s.w - 0.1, 0.55, s.d - 0.1, { at: [s.x, 0, s.z], rough: 0.01, rng }); M.set({ color: shade(c, 0.75) }).box(s.w, 0.1, s.d, { at: [s.x, 0, s.z] });
    M.set({ color: shade(c, 1.16), seed: rng.next() }).box(s.w, 0.14, s.d, { at: [s.x + 0.03, 0.56, s.z - 0.03], top: 0.9, ry: 0.05 });
    const long = s.w > s.d; M.set({ color: shade(c, 0.8) }).box(long ? s.w * 0.6 : 0.1, 0.03, long ? 0.1 : s.d * 0.6, { at: [s.x, 0.7, s.z] }).box(long ? 0.1 : s.w * 0.5, 0.03, long ? s.d * 0.5 : 0.1, { at: [s.x, 0.7, s.z] });
  },
  brazier(B, M, s) {
    const at = (y) => [s.x, y, s.z];
    M.set({ color: IRON, mat: MAT.metal, cut: 0 });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * PI + 0.5; M.stick([s.x + sin(a) * 0.34, 0, s.z + cos(a) * 0.34], [s.x + sin(a) * 0.1, 0.62, s.z + cos(a) * 0.1], 0.035); }
    M.drum(0.16, 0.36, 0.26, 9, { at: at(0.6) }).drum(0.39, 0.39, 0.06, 9, { at: at(0.84) });
    M.set({ color: [255, 120, 30], mat: MAT.glow }).drum(0.33, 0.24, 0.06, 7, { at: at(0.89) }); M.set({ color: [60, 34, 24], mat: MAT.plain }); for (let i = 0; i < 5; i++) M.box(0.14, 0.1, 0.12, { at: [s.x + sin(i * 1.3) * 0.2, 0.9, s.z + cos(i * 1.3) * 0.2], ry: i });
  },
  bars(B, M, s) {
    const long = s.w > s.d, run = long ? s.w : s.d, n = max(2, Math.round(run / 0.3));
    M.set({ color: shade(IRON, 1.25), mat: MAT.metal, cut: 0 });
    for (let i = 0; i <= n; i++) { const t = -run / 2 + (i / n) * run; M.drum(0.034, 0.034, 2.3, 5, { at: [s.x + (long ? t : 0), 0, s.z + (long ? 0 : t)] }); }
    for (const y of [0.35, 1.25, 2.2]) M.box(long ? run : 0.07, 0.07, long ? 0.07 : run, { at: [s.x, y, s.z] });
  },
  post(B, M, s) { M.set({ color: DARKWOOD, mat: MAT.wood, cut: 0, seed: 0.4 }).box(0.2, 2.8, 0.2, { at: [s.x, 0, s.z] }).box(0.36, 0.16, 0.36, { at: [s.x, 0, s.z] }); },
  stairs(B, M, s) { if (!s.hidden) course(B, M, s); },
};

// ---- props ----------------------------------------------------------------
function wallBehind({ D, cutOf }, p) {
  if (!p.y) return 0;
  const inX = p.x - (p.sx !== undefined ? -p.sx : -p.u) * 0.3, inZ = p.z - (p.sz !== undefined ? -p.sz : -p.v) * 0.3;
  const s = D.solids.find((q) => q.kind === "wall" && q.top > 1 && abs(q.x - inX) <= q.w / 2 + 0.02 && abs(q.z - inZ) <= q.d / 2 + 0.02) || D.solids.find((q) => q.kind === "wall" && q.top > 1 && abs(q.x - p.x) <= q.w / 2 + 0.5 && abs(q.z - p.z) <= q.d / 2 + 0.5);
  return cutOf.get(s) || 0;
}
export function bonePile(M, rng, n, r) {
  for (let i = 0; i < n; i++) { const a = rng.range(0, 6.28), d = rng.range(0, r), t = rng.range(0, 3.14), l = rng.range(0.1, 0.2), x = cos(a) * d, z = sin(a) * d, y = rng.range(0.03, 0.08); M.set({ color: shade(BONE, rng.range(0.7, 1)) }); const p = [x - cos(t) * l, y, z - sin(t) * l], q = [x + cos(t) * l, y + 0.02, z + sin(t) * l]; M.stick(p, q, 0.026, 0.026, 4).ball(0.045, 0.045, 0.045, 5, 2, { at: p }).ball(0.045, 0.045, 0.045, 5, 2, { at: q }); }
}
export function skull(M, at, ry, k = 1) {
  const go = place({ at, ry });
  M.set({ color: BONE }).ball(0.12 * k, 0.12 * k, 0.14 * k, 7, 4, { at: go([0, 0.13 * k, 0]), ry }).box(0.13 * k, 0.08 * k, 0.1 * k, { at: go([0, 0.0, 0.08 * k]), ry });
  M.set({ color: [24, 20, 18] }); for (const s of [-1, 1]) M.box(0.06 * k, 0.06 * k, 0.05 * k, { at: go([s * 0.052 * k, 0.1 * k, 0.12 * k]), ry });
}
const PROPS = {
  puddle(B, M, p) {
    const rng = new Rng(p.seed), n = 18, area = [...B.D.rooms, ...B.D.corridors].find((a) => a.id === p.roomId), W = B.water.get(p.roomId) || new Mesher({ still: true }), pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI, r = p.size * (0.72 + 0.28 * rng.next()); return [p.x + cos(a) * r, 0.021, p.z - sin(a) * r * 0.8]; });
    // For water, `moss` is the depth of the film; `seed` and `bone` are where the rear walls stand that it mirrors.
    B.water.set(p.roomId, W); W.set({ color: B.look.stone, mat: MAT.water, seed: area.x - area.w / 2, bone: area.z - area.d / 2 }); for (let i = 0; i < n; i++) W.tri([p.x, 0.021, p.z], pts[i], pts[(i + 1) % n], { moss: 1 }, { moss: 0 }, { moss: 0 });
  },
  crack(B, M, p) {
    const rng = new Rng(p.seed); let a = p.rot, x = p.x, z = p.z; M.set({ color: [20, 18, 18], mat: MAT.plain });
    const arm = (x, z, a, w, n) => { for (let i = 0; i < n; i++) { const l = 0.17 * p.size, nx = x + cos(a) * l, nz = z + sin(a) * l, px = -sin(a) * w, pz = cos(a) * w, k = (n - i - 1) / n; M.quad([x + px, 0.019, z + pz], [nx + px * k, 0.019, nz + pz * k], [nx - px * k, 0.019, nz - pz * k], [x - px, 0.019, z - pz]); if (n > 3 && rng.chance(0.4)) arm(nx, nz, a + rng.pick([-0.9, 0.9]), w * 0.6, 2); x = nx; z = nz; w *= 0.86; a += rng.range(-0.6, 0.6); } };
    arm(x, z, a, 0.03, 6); arm(x, z, a + PI + rng.range(-0.4, 0.4), 0.03, 5);
  },
  bones(B, M, p) { const rng = new Rng(p.seed), T = new Mesher({ still: true }); T.now = { ...M.now, mat: MAT.plain }; bonePile(T, rng, 6, 0.3); if (rng.chance(0.6)) skull(T, [0.12, 0, 0.1], p.rot); moved(M, T, p); },
  rubble() {},
  banner(B, M, p) {
    const { look } = B, w = 0.72, h = 1.45, top = p.y + 0.35, out = 0.1, n = 4;
    const P = (u, v) => { const off = out + 0.05 * sin(u * 5 + v * 3); return [p.x - p.sx * off + (p.sz ? u * w : 0), top - v * h, p.z - p.sz * off + (p.sx ? -u * w : 0)]; };
    M.set({ color: DARKWOOD, mat: MAT.wood }).stick(P(-0.62, -0.02), P(0.62, -0.02), 0.035, 0.035, 5);
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      const u0 = -0.5 + i / n, u1 = u0 + 1 / n, torn = (u) => (j === 3 ? 1 - 0.16 * abs(sin(u * 9 + p.seed)) : (j + 1) / 4), e = i === 0 || i === n - 1;
      M.set({ color: e ? look.trim : shade(look.cloth, 1 - j * 0.07), mat: MAT.plain }); M.quad(P(u0, torn(u0)), P(u1, torn(u1)), P(u1, j / 4), P(u0, j / 4));
    }
    M.set({ color: look.trim }); const c = P(0, 0.42), q = 0.15, sx = p.sz ? 1 : 0, sz = p.sx ? -1 : 0, f = [-p.sx * 0.08, -p.sz * 0.08];
    M.quad([c[0] + f[0], c[1] - q * 1.5, c[2] + f[1]], [c[0] + sx * q + f[0], c[1], c[2] + sz * q + f[1]], [c[0] + f[0], c[1] + q * 1.3, c[2] + f[1]], [c[0] - sx * q + f[0], c[1], c[2] - sz * q + f[1]]);
  },
  cobweb(B, M, p) {
    M.set({ color: [150, 152, 158], mat: MAT.plain }); const ax = -p.u, az = -p.v, s = 1.05, c = [p.x + ax * 0.08, 2.55, p.z + az * 0.08];
    const arms = [[ax, 0, 0], [0, 0, az], [ax * 0.72, -0.1, az * 0.72], [ax * 0.5, -0.75, 0], [0, -0.75, az * 0.5], [0, -1, 0]], order = [5, 3, 0, 2, 1, 4, 5];
    const at = (i, t) => [c[0] + arms[i][0] * s * t, c[1] + arms[i][1] * s * t, c[2] + arms[i][2] * s * t], line = (a, b) => M.stick(a, b, 0.011, 0.011, 3);
    arms.forEach((_, i) => line(c, at(i, 1)));
    for (const t of [0.35, 0.62, 0.9]) for (let i = 1; i < order.length; i++) line(at(order[i - 1], t), at(order[i], t));
  },
};
function moved(M, T, p) { const go = place({ at: [p.x, 0, p.z], ry: p.rot }); for (let i = 0; i < T.pos.length; i += 9) { M.set({ color: T.col.slice((i / 9) * 12, (i / 9) * 12 + 3), mat: MAT.plain, cut: 0, moss: 0 }); const q = [0, 3, 6].map((k) => go(T.pos.slice(i + k, i + k + 3))); M.tri(...q); } }

function sconce(B, M, f) {
  if (f.kind !== "torch") return;
  const x = f.x + f.sx * 0.12, z = f.z + f.sz * 0.12, cut = wallBehind(B, { ...f, y: 1 });
  M.set({ color: shade(IRON, 0.9), mat: MAT.metal, cut, moss: 0 }).box(f.sx ? 0.08 : 0.2, 0.34, f.sx ? 0.2 : 0.08, { at: [f.x + f.sx * 0.27, 1.55, f.z + f.sz * 0.27] });
  M.stick([f.x + f.sx * 0.25, 1.6, f.z + f.sz * 0.25], [x - f.sx * 0.06, 1.74, z - f.sz * 0.06], 0.03);
  M.set({ color: DARKWOOD, mat: MAT.wood }).stick([x + f.sx * 0.06, 1.5, z + f.sz * 0.06], [f.x, 1.98, f.z], 0.045, 0.06, 6); M.set({ color: [70, 50, 34], mat: MAT.plain }).drum(0.08, 0.1, 0.16, 7, { at: [f.x, 1.92, f.z] });
  f.cut = cut;
}
function accent(B, M, a) {
  if (a.kind === "moonlight") {
    // The window the light comes from, high in the back wall.
    const room = B.D.rooms.find((r) => r.id === a.roomId), x = a.sx ? room.x + a.sx * (room.w / 2 - 0.05) : a.x, z = a.sz ? room.z + a.sz * (room.d / 2 - 0.05) : a.z, cut = wallBehind(B, { x, z, sx: a.sx, sz: a.sz, y: 2 }), wide = (w, t) => (a.sx ? [t, w] : [w, t]);
    const box = (w, h, t, y, u = 0) => { const [bw, bd] = wide(w, t); M.box(bw, h, bd, { at: [x + (a.sx ? 0 : u), y, z + (a.sx ? u : 0)] }); };
    M.set({ color: B.look.stone, mat: MAT.stone, cut, moss: 0 }); box(1.5, 1.05, 0.2, 1.72);
    M.set({ color: [92, 128, 190], mat: MAT.glow }); box(1.2, 0.8, 0.26, 1.84);
    M.set({ color: [18, 20, 26], mat: MAT.plain }); for (const u of [-0.4, 0, 0.4]) box(0.07, 0.8, 0.34, 1.84, u); box(1.2, 0.07, 0.34, 2.2);
    return;
  }
  M.set({ color: [70, 150, 255], mat: MAT.glow, cut: 0, seed: 0.3 });
  const ring = (r, w, n = 28, from = 0, to = 1) => { for (let i = Math.round(from * n); i < to * n; i++) { const p = (i / n) * 2 * PI, q = ((i + 1) / n) * 2 * PI, P = (t, k) => [a.x + cos(t) * k, 0.03, a.z + sin(t) * k]; M.quad(P(p, r), P(q, r), P(q, r + w), P(p, r + w)); M.quad(P(p, r + w), P(q, r + w), P(q, r), P(p, r)); } };
  ring(0.92, 0.07); ring(0.6, 0.045);
  for (let i = 0; i < 3; i++) { const p = (i / 3) * 2 * PI + 0.4, q = p + (2 * PI) / 3; M.box(0.045, 0.02, hypot(cos(p) - cos(q), sin(p) - sin(q)) * 0.6, { at: [a.x + (cos(p) + cos(q)) * 0.3, 0.015, a.z + (sin(p) + sin(q)) * 0.3], ry: atan2(cos(q) - cos(p), sin(q) - sin(p)) }); }
  for (let i = 0; i < 9; i++) { const t = (i / 9) * 2 * PI; M.box(0.05, 0.02, 0.15, { at: [a.x + cos(t) * 0.78, 0.015, a.z + sin(t) * 0.78], ry: -t + (i % 2 ? 0.8 : 1.57) }); }
  M.drum(0.13, 0.13, 0.02, 6, { at: [a.x, 0.012, a.z] });
}
function gate(B, M, g) { M.set({ color: shade(IRON, 1.25), mat: MAT.metal, cut: 0 }); const out = g.v < 0 ? 1 : -1; for (let i = 0; i <= 4; i++) M.drum(0.03, 0.03, 2, 5, { at: [g.x + 0.05 + i * 0.02, 0.05, g.z + out * (0.1 + i * 0.27)] }); for (const y of [0.3, 1.9]) M.stick([g.x + 0.05, y, g.z], [g.x + 0.14, y, g.z + out * 1.2], 0.035); }
function pedestal(B, M, p) {
  const c = shade(blend(B.look.stone, [120, 130, 150], 0.3), 1.05);
  M.set({ color: shade(c, 0.9), mat: MAT.stone, cut: 0, moss: 0.05, seed: 0.5 }).drum(0.72, 0.68, 0.05, 12, { at: [p.x, 0, p.z] }); M.set({ color: c }).drum(0.55, 0.52, 0.035, 12, { at: [p.x, 0.05, p.z] });
}
function gallows(B, M, t) {
  const a = [t.x - t.dx * 2.1, 2.7, t.z - t.dz * 2.1], b = [t.x + t.dx * 2.1, 2.7, t.z + t.dz * 2.1];
  M.set({ color: DARKWOOD, mat: MAT.wood, cut: 0, moss: 0 }).box(t.dx ? 4.5 : 0.2, 0.2, t.dz ? 4.5 : 0.2, { at: [t.x, 2.68, t.z] });
  for (const [p, s] of [[a, 1], [b, -1]]) M.stick([p[0], 2.1, p[2]], [p[0] + t.dx * s * 0.55, 2.7, p[2] + t.dz * s * 0.55], 0.06, 0.06, 4);
  // old stains show where it swings
  M.set({ color: [58, 26, 20], mat: MAT.plain }); for (let i = -4; i <= 4; i++) M.box(t.dx ? 0.24 : 0.1, 0.004, t.dz ? 0.24 : 0.1, { at: [t.x + t.dx * i * 0.3, 0.016, t.z + t.dz * i * 0.3 + 0.02 * (i % 2)], ry: i });
}

// ---- shadows --------------------------------------------------------------
// Plain, slightly smaller shapes, so nothing shades itself.
function caster(M, s) {
  const q = 0.09; M.set({ color: [0, 0, 0], mat: 0, cut: 0, moss: 0, bone: 0 });
  if (s.hidden || s.kind === "door" || s.kind === "chest") return;
  if (s.kind === "wall") M.box(s.w > s.d ? s.w : 0.3, 3.4, s.w > s.d ? 0.3 : s.d, { at: [s.x, -0.2, s.z] });
  else if (s.kind === "bars") { const long = s.w > s.d, run = long ? s.w : s.d, n = max(2, Math.round(run / 0.3)); for (let i = 0; i <= n; i++) { const t = -run / 2 + (i / n) * run; M.box(0.06, 2.3, 0.06, { at: [s.x + (long ? t : 0), 0, s.z + (long ? 0 : t)] }); } M.box(long ? run : 0.06, 0.06, long ? 0.06 : run, { at: [s.x, 1.25, s.z] }); }
  else if (s.kind === "post") M.box(0.16, 2.8, 0.16, { at: [s.x, 0, s.z] });
  else if (s.kind === "brazier") { M.drum(0.12, 0.33, 0.24, 8, { at: [s.x, 0.6, s.z] }); for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * PI + 0.5; M.stick([s.x + sin(a) * 0.34, 0, s.z + cos(a) * 0.34], [s.x + sin(a) * 0.1, 0.62, s.z + cos(a) * 0.1], 0.03, 0.03, 4); } }
  else if (s.shape === "circle") M.drum(s.r * (s.kind === "pillar" ? 0.8 : 0.88), s.r * (s.kind === "rubble" ? 0.4 : 0.78), (s.top > 2 ? s.top : s.top * 0.9), 10, { at: [s.x, -0.05, s.z] });
  else M.box(s.w - q, s.top - 0.06, s.d - q, { at: [s.x, -0.05, s.z] });
}
// For each fire, how far its light travels in every direction along the floor.
export function fireTable(D) {
  const n = D.flames.length, out = new Float32Array(ANGLES * max(1, n));
  D.flames.forEach((f, row) => {
    const near = D.solids.filter((s) => s.solid && !s.hidden && s.h > 1.3 && abs(s.x - f.x) < (s.w || 1) / 2 + 6 && abs(s.z - f.z) < (s.d || 1) / 2 + 6);
    for (let i = 0; i < ANGLES; i++) {
      const a = ((i + 0.5) / ANGLES - 0.5) * 2 * PI, ux = cos(a), uz = sin(a); let d = 9;
      for (const s of near) d = min(d, s.shape === "circle" ? hitRound(f, ux, uz, s, s.r * 0.78) : hitBox(f, ux, uz, s, 0.28));
      out[row * ANGLES + i] = d;
    }
  });
  return { data: out, rows: max(1, n) };
}
// Walls count from a little inside their face: a light that skims along one must
// not flicker in and out of its rough blocks. Their ends stay closed.
function hitBox(f, ux, uz, s, deep) {
  deep = min(deep, min(s.w, s.d) * 0.3); // a door leaf is thinner than that
  const p = s.w > s.d ? 0 : deep, q = s.w > s.d ? deep : 0, ax = (s.x - s.w / 2 + p - f.x) / (ux || 1e-9), bx = (s.x + s.w / 2 - p - f.x) / (ux || 1e-9), az = (s.z - s.d / 2 + q - f.z) / (uz || 1e-9), bz = (s.z + s.d / 2 - q - f.z) / (uz || 1e-9);
  const near = max(min(ax, bx), min(az, bz)), far = min(max(ax, bx), max(az, bz));
  return far >= near && far > 0 ? max(0, near) : 9;
}
function hitRound(f, ux, uz, s, r) { const ox = s.x - f.x, oz = s.z - f.z, k = ox * ux + oz * uz, e = r * r - (ox * ox + oz * oz - k * k); return k > 0 && e > 0 ? k - Math.sqrt(e) : 9; }
