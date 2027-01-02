// Short-lived things: sparks, chips, remains on the floor, sweeping arcs and
// marks. They follow the event log and never change the game. Their randomness
// is their own, so looks can change without changing a run.
import * as THREE from "three";
import { Rng } from "../core/rng.js";
import { STROKES, BOSS_ATTACKS } from "../core/constants.js";
import { Mesher, MAT, hex } from "./mesh.js";
import { skull } from "./level.js";
import * as GL from "./shaders.js";
const { sin, cos, max, min, PI, sqrt } = Math;
const SPARKS = 900, REMAINS = 420, BONE = hex(0xd2c6a6);

function shapes() {
  const make = (draw) => { const M = new Mesher(); M.set({ mat: MAT.plain, moss: 1, color: [255, 255, 255] }); draw(M); return M; };
  return {
    bone: make((M) => M.stick([-0.17, 0.04, 0], [0.17, 0.04, 0], 0.03, 0.03, 4).ball(0.055, 0.05, 0.055, 5, 2, { at: [-0.17, 0.04, 0] }).ball(0.055, 0.05, 0.055, 5, 2, { at: [0.17, 0.04, 0] })),
    ribs: make((M) => { M.box(0.3, 0.035, 0.05, { at: [0, 0.02, 0] }); for (let i = -2; i <= 2; i++) M.stick([i * 0.07, 0.03, 0], [i * 0.08, 0.05, 0.16], 0.016, 0.01, 3).stick([i * 0.07, 0.03, 0], [i * 0.08, 0.05, -0.16], 0.016, 0.01, 3); }),
    skull: make((M) => { skull(M, [0, -0.02, 0], 0, 1.05); M.mat = M.mat.map((v, i) => (i % 4 === 2 ? 0 : v)); }),
    goo: make((M) => M.ball(0.3, 0.05, 0.26, 9, 2, { from: 0 }).ball(0.1, 0.06, 0.1, 6, 2, { at: [0.3, 0, 0.14], from: 0 }).ball(0.07, 0.05, 0.07, 6, 2, { at: [-0.3, 0, 0.1], from: 0 })),
    plate: make((M) => M.box(0.34, 0.05, 0.26, { top: 0.8 }).box(0.1, 0.09, 0.1, { at: [0.05, 0.03, 0] })),
    coin: make((M) => { M.set({ mat: MAT.metal }).drum(0.1, 0.1, 0.035, 8, { rx: PI / 2, centre: true }); }),
    flask: make((M) => { M.set({ mat: MAT.glow, moss: 0, color: [200, 40, 46] }).ball(0.13, 0.13, 0.13, 8, 4, { at: [0, 0.14, 0] }); M.set({ mat: MAT.plain, color: [190, 200, 205] }).drum(0.05, 0.045, 0.14, 6, { at: [0, 0.24, 0] }); M.set({ color: [120, 82, 50] }).drum(0.05, 0.05, 0.06, 6, { at: [0, 0.37, 0] }); }),
  };
}

// Instanced loose pieces, one draw call per shape.
class Pieces {
  constructor(mesh, count, material) {
    const g = (this.geometry = new THREE.InstancedBufferGeometry()), base = mesh.geometry();
    for (const k of ["position", "normal", "aColor", "aMat"]) g.setAttribute(k, base.getAttribute(k));
    this.max = count; this.n = 0; this.attr = {};
    for (const k of ["iA", "iB", "iC", "iTint"]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.attr[k] = a; }
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; g.instanceCount = 0;
  }
  put(i, x, y, z, yaw, tip, k, [r, g, b], flat = 1) {
    const cy = cos(yaw), sy = sin(yaw), cx = cos(tip), sx = sin(tip), { iA, iB, iC, iTint } = this.attr;
    iA.setXYZW(i, cy * k, sy * sx * k * flat, sy * cx * k, x); iB.setXYZW(i, 0, cx * k * flat, -sx * k, y); iC.setXYZW(i, -sy * k, cy * sx * k * flat, cy * cx * k, z); iTint.setXYZW(i, r, g, b, 0);
  }
  done(n) { this.geometry.instanceCount = n; this.mesh.visible = n > 0; for (const a of Object.values(this.attr)) a.needsUpdate = true; }
}

export class Effects {
  constructor(shared, figureMaterial) {
    this.rng = new Rng(77); this.group = new THREE.Group(); this.shared = shared;
    const material = figureMaterial(GL.pieceVertex); this.piece = {};
    for (const [name, mesh] of Object.entries(shapes())) { const p = new Pieces(mesh, name === "coin" ? 160 : name === "flask" ? 24 : REMAINS, material); this.piece[name] = p; this.group.add(p.mesh); }
    const g = (this.sparkGeometry = new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    for (const k of ["iBorn", "iSpeed", "iColor"]) { const a = new THREE.BufferAttribute(new Float32Array(SPARKS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); if (k === "iBorn") a.array.fill(-999); g.setAttribute(k, a); }
    const sparks = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: GL.sparkVertex, fragmentShader: GL.dotFragment, uniforms: { uTime: shared.uTime, uDot: shared.uDot } })); sparks.frustumCulled = false; this.group.add(sparks);
    this.spark = 0;
    const strip = new THREE.BufferGeometry(), uv = [], index = [], n = 28;
    for (let i = 0; i <= n; i++) for (const v of [0, 0.35, 0.7, 1]) uv.push(i / n, v);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j; index.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
    strip.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); strip.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((uv.length / 2) * 3), 3)); strip.setIndex(index);
    this.arcs = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(strip, new THREE.ShaderMaterial({ vertexShader: GL.arcVertex, fragmentShader: GL.arcFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uArc: { value: new THREE.Vector4() }, uShape: { value: new THREE.Vector4() }, uColor: { value: new THREE.Color() }, uLook: { value: new THREE.Vector3() } } }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 5; this.group.add(m); return m;
    });
    this.clear();
  }
  clear() { this.remains = []; this.slashes = []; this.sparkGeometry.getAttribute("iBorn").array.fill(-999); this.sparkGeometry.getAttribute("iBorn").needsUpdate = true; }

  burst(now, x, y, z, n, color, { speed = 3, up = 2.5, life = 0.5, gravity = 11, dx = 0, dz = 0 } = {}) {
    const g = this.sparkGeometry, [born, sp, col] = ["iBorn", "iSpeed", "iColor"].map((k) => g.getAttribute(k)), r = this.rng;
    for (let i = 0; i < n; i++) {
      const a = r.range(0, 2 * PI), v = speed * r.range(0.3, 1), q = this.spark; this.spark = (this.spark + 1) % SPARKS; const k = r.range(0.7, 1.15);
      born.setXYZW(q, x + cos(a) * 0.08, y + r.range(-0.12, 0.12), z + sin(a) * 0.08, now); sp.setXYZW(q, cos(a) * v + dx * speed, up * r.range(0.3, 1.2), sin(a) * v + dz * speed, life * r.range(0.6, 1.3)); col.setXYZW(q, color[0] * k, color[1] * k, color[2] * k, gravity);
    }
    for (const a of [born, sp, col]) a.needsUpdate = true;
  }
  // A piece flies from a kill, lands and stays.
  toss(now, kind, x, z, tint, { dx = 0, dz = 0, size = 1, speed = 2.4, flat = 1, y = 0.7 } = {}) {
    const r = this.rng, a = r.range(0, 2 * PI), v = speed * r.range(0.25, 1), vy = r.range(1.5, 4), g = 12, land = (vy + sqrt(vy * vy + 2 * g * y)) / g;
    let fx = (cos(a) * v + dx * speed * 0.5) * land * 0.8, fz = (sin(a) * v + dz * speed * 0.5) * land * 0.8;
    for (let i = 0; i < 4 && this.fits && !this.fits(x + fx, z + fz); i++) { fx *= 0.5; fz *= 0.5; }
    this.remains.push({ kind, at: now, x, y, z, fx, fz, vy, land, spin: r.range(-9, 9), yaw: a, tint, size: size * r.range(0.85, 1.15), flat });
    if (this.remains.length > REMAINS) this.remains.shift();
  }

  // One event of the log. `now` is the running clock of the picture.
  react(e, sim, now) {
    const at = (id) => (id === "hero" ? sim.hero : sim.monsters.find((m) => m.id === id));
    switch (e.type) {
      case "swing": this.slashes.push({ kind: "swing", stroke: e.comboStep, at: now, level: sim.hero.swordLevel }); break;
      case "hit":
        if (e.kind === "slime") this.burst(now, e.x, 0.5, e.z, 14, [0.35, 0.75, 0.2], { dx: e.dx * 0.5, dz: e.dz * 0.5 }); else if (e.kind === "rat") this.burst(now, e.x, 0.4, e.z, 12, [0.6, 0.08, 0.05], { dx: e.dx * 0.6, dz: e.dz * 0.6 }); else this.burst(now, e.x, 1, e.z, 13, [0.95, 0.88, 0.68], { dx: e.dx * 0.6, dz: e.dz * 0.6, life: 0.7 });
        this.burst(now, e.x - e.dx * 0.25, e.kind === "rat" ? 0.4 : 0.95, e.z - e.dz * 0.25, 9, [2, 1.5, 0.7], { speed: 5, up: 1.6, life: 0.2, gravity: 2 }); break;
      case "blocked": this.burst(now, (e.x + sim.hero.x) / 2, 1.05, (e.z + sim.hero.z) / 2, 20, [2, 1.6, 0.8], { speed: 5.5, up: 2.4, life: 0.32 }); break;
      case "hero_hurt": this.burst(now, e.x, 1.1, e.z, 14, [0.8, 0.06, 0.04], { speed: 2.6 }); break;
      case "torch_recoil": { const m = at(e.targetId); if (m) this.burst(now, m.x, 0.6, m.z, 12, [1.8, 0.8, 0.2], { speed: 2, up: 3, life: 0.6, gravity: 2 }); break; }
      case "split": this.burst(now, e.x, 0.4, e.z, 18, [0.35, 0.75, 0.2], { speed: 3.2 }); this.toss(now, "goo", e.x, e.z, [0.12, 0.24, 0.08], { size: 0.5 + e.size * 0.2, speed: 0.4 }); break;
      case "kill": this.fall(e, now); break;
      case "chest_open": this.burst(now, e.x, 0.6, e.z, 24, [2, 1.4, 0.45], { speed: 1.8, up: 4.4, life: 0.8, gravity: 7 }); break;
      case "coin": this.burst(now, sim.hero.x, 1, sim.hero.z, 3, [1.8, 1.3, 0.4], { speed: 1.2, up: 1.6, life: 0.25, gravity: 3 }); break;
      case "potion_drunk": this.burst(now, e.x, 0.9, e.z, 26, [1.3, 0.25, 0.28], { speed: 1, up: 2.6, life: 0.8, gravity: -0.5 }); break;
      case "upgrade": this.burst(now, e.x, 0.5, e.z, 44, e.upgrade === "hearts" ? [1.6, 0.3, 0.3] : e.upgrade === "sword" ? [0.7, 1, 1.7] : [2, 1.1, 0.3], { speed: 1.7, up: 4, life: 1, gravity: 1.5 }); this.slashes.push({ kind: "ring", at: now, x: e.x, z: e.z, r: 1.5, time: 0.45, color: [0.7, 0.8, 1.1] }); break;
      case "key_found": this.burst(now, e.x, 0.9, e.z, 26, [2, 1.5, 0.5], { speed: 1.8, up: 3.4, life: 0.8, gravity: 4 }); break;
      case "door_unlocked": case "door_open": this.burst(now, e.x, 1.1, e.z, e.type === "door_open" ? 8 : 26, [0.5, 0.42, 0.34], { speed: 1.6, up: 1.5, life: 0.6, gravity: 5 }); break;
      case "rise": this.burst(now, e.x, 0.1, e.z, 26, [0.34, 0.3, 0.26], { speed: 1.8, up: 3.2, life: 0.8 }); break;
      case "trap_hit": this.burst(now, e.x, 0.6, e.z, 12, [0.8, 0.1, 0.06], { speed: 2.4 }); break;
      case "boss_attack": this.slashes.push({ kind: "mark", attack: e.attack, id: e.sourceId, at: now, time: e.windup }); break;
      case "boss_strike": if (e.attack !== "cleave") { this.burst(now, e.x, 0.1, e.z, 46, [0.5, 0.42, 0.34], { speed: 5.5, up: 3.4, life: 0.8 }); this.slashes.push({ kind: "ring", at: now, x: e.x, z: e.z, r: e.attack === "quake" ? BOSS_ATTACKS.quake.radius : 1.8, time: 0.3, color: [1.2, 0.6, 0.25] }); } else this.slashes.push({ kind: "cleave", id: e.sourceId, at: now }); break;
    }
  }
  fall(e, now) {
    const o = { dx: e.dx, dz: e.dz }, r = this.rng, B = BONE.map((v) => (v / 255) ** 2.2 * 0.9);
    if (e.kind === "skeleton" || e.kind === "boss") { const k = e.kind === "boss" ? 1.9 : 1; for (let i = 0; i < 9 * k; i++) this.toss(now, "bone", e.x, e.z, B, { size: k * 1.15, speed: i < 5 ? 1.3 : 2.2 }); this.toss(now, "goo", e.x, e.z, B.map((v) => v * 0.42), { size: 1.25 * k, speed: 0.1 }); this.toss(now, "ribs", e.x, e.z, B, { ...o, size: k, speed: 0.9 }); this.toss(now, "skull", e.x, e.z, [1, 1, 1], { ...o, size: k, speed: 1.6 }); if (k > 1) for (let i = 0; i < 7; i++) this.toss(now, "plate", e.x, e.z, [0.1, 0.1, 0.12], { ...o, size: 1.6 }); this.burst(now, e.x, 0.9, e.z, 26 * k, [0.95, 0.88, 0.68], { speed: 3.6, life: 0.8, ...o }); }
    else if (e.kind === "rat") { this.toss(now, "goo", e.x, e.z, [0.16, 0.022, 0.016], { size: 0.95, speed: 0.3 }); for (let i = 0; i < 4; i++) this.toss(now, "bone", e.x, e.z, i ? B : [0.14, 0.1, 0.07], { ...o, size: 0.62 }); this.burst(now, e.x, 0.4, e.z, 22, [0.6, 0.08, 0.05], { speed: 2.8 }); }
    else { for (let i = 0; i < 3; i++) this.toss(now, "goo", e.x, e.z, [0.11, 0.23, 0.075], { ...o, size: 0.55 + 0.2 * e.size * r.next(), speed: i ? 1.8 : 0.2 }); this.toss(now, "bone", e.x, e.z, B, { ...o, size: 0.7 }); this.burst(now, e.x, 0.35, e.z, 26, [0.35, 0.78, 0.2], { speed: 3.2 }); }
  }

  draw(sim, now) {
    const count = {}, put = (kind, ...a) => { const p = this.piece[kind], i = count[kind] || 0; if (i < p.max) { p.put(i, ...a); count[kind] = i + 1; } };
    for (const r of this.remains) {
      const t = min(now - r.at, r.land), k = t / r.land, y = max(0.012, r.y + r.vy * t - 6 * t * t), down = k >= 1;
      const grow = r.kind === "goo" ? min(1, 0.3 + (now - r.at) * 2.2) : 1;
      put(r.kind, r.x + r.fx * k, down ? 0.012 : y, r.z + r.fz * k, r.yaw + r.spin * t, down ? 0 : r.spin * (r.land - t), r.size * grow, r.tint, r.flat);
    }
    for (const c of sim.coins) if (c.kind === "coin") { const rest = c.y < 0.09 && !c.pulled; put("coin", c.x, c.y + 0.03, c.z, c.t * (rest ? 0 : 9) + c.id, rest ? PI / 2 : 0, 1.15, [1.0, 0.62, 0.16]); } else put("flask", c.x, c.y + sin(now * 3) * 0.03, c.z, now, 0, 1.15, [1, 1, 1]);
    for (const [kind, p] of Object.entries(this.piece)) if (p.was || count[kind]) { p.done(count[kind] || 0); p.was = count[kind]; }
    this.drawArcs(sim, now);
  }
  drawArcs(sim, now) {
    const h = sim.hero; let n = 0;
    const arc = (x, y, z, facing, a0, a1, r0, r1, color, sweep, fade, floor = 0) => { const m = this.arcs[n++]; if (!m) return; const u = m.material.uniforms; m.visible = true; u.uArc.value.set(x, y, z, facing); u.uShape.value.set(a0, a1, r0, r1); u.uColor.value.setRGB(...color); u.uLook.value.set(sweep, fade, floor); };
    this.slashes = this.slashes.filter((s) => {
      const t = now - s.at;
      if (s.kind === "swing") {
        const S = STROKES[s.stroke - 1], k = min(1.25, max(0, (t - S.land * 0.35) / 0.1)), fade = 1 - max(0, (t - S.land - 0.05) / 0.16); if (fade <= 0) return false;
        const torch = s.stroke === 2, c = torch ? [2.6, 0.95, 0.2] : s.level > 2 ? [1.3, 2.0, 3.2] : s.level > 1 ? [2.0, 2.4, 3.0] : [2.6, 2.5, 2.2], wide = S.arc + 0.1, way = s.stroke === 1 ? -1 : 1;
        if (k > 0) arc(h.x, s.stroke === 3 ? 0.75 : 0.95, h.z, h.facing, wide * way, -wide * way, torch ? 0.7 : 0.85, S.reach + 0.2, c, k, 0.95 * fade); return true;
      }
      if (s.kind === "ring") { const k = t / s.time; if (k >= 1) return false; arc(s.x, 0.06, s.z, 0, 0, 2 * PI, s.r * k * 0.8, s.r * (0.15 + 0.85 * k), s.color, 2, 0.5 * (1 - k)); return true; }
      const m = sim.monsters.find((q) => q.id === s.id); if (!m) return false;
      if (s.kind === "cleave") { if (t > 0.3) return false; arc(m.x, 1.05, m.z, m.facing, 1.35, -1.35, 0.9, 2.9, [1.5, 0.8, 0.35], min(1.3, t / 0.09), 0.8 * (1 - t / 0.3)); return true; }
      if (t > s.time || m.state !== "windup") return false;
      const k = t / s.time, glow = 0.24 + 0.36 * k, c = [1.1, 0.26, 0.08];
      if (s.attack === "cleave") arc(m.x, 0.045, m.z, m.facing, -BOSS_ATTACKS.cleave.arc, BOSS_ATTACKS.cleave.arc, 0.5, BOSS_ATTACKS.cleave.reach + 0.85, c, k, glow, 1);
      else if (s.attack === "quake") arc(m.x, 0.045, m.z, 0, 0, 2 * PI, 0.3, BOSS_ATTACKS.quake.radius, c, k, glow, 1);
      else arc(m.x, 0.045, m.z, m.facing, -0.13, 0.13, 0.7, 7.6, c, k, glow, 1);
      return true;
    });
    // Skeletons and rats: a short pale arc as the blow falls.
    for (const m of sim.monsters) if (m.kind === "skeleton" && m.state === "strike" && m.t < 0.16) arc(m.x, 0.95, m.z, m.facing, 0.9, -0.9, 0.5, 1.75, [1.0, 0.5, 0.35], m.t / 0.07, 0.6 * (1 - m.t / 0.16));
    for (; n < this.arcs.length; n++) this.arcs[n].visible = false;
  }
}
