// Draws the game. Reads the simulation, never writes to it.
// Order of a frame: torch shadows, the scene at half size, the closing pass at
// half size, then an exact two-to-one enlargement to the window.
import * as THREE from "three";
import * as GL from "./shaders.js";
import { Framing, RIGHT, UP, BACK } from "./framing.js";
import { RIGS, Pose, HERO_TORCH } from "./rigs.js";
import { buildLevel, fireTable, ANGLES } from "./level.js";
import { Effects } from "./fx.js";
import { leavesOf } from "../core/doors.js";
import { ambientOf, DESCEND_TIME } from "../core/constants.js";
import { Rng } from "../core/rng.js";
const { max, min, sin, hypot, abs, ceil } = Math;
const SLOTS = 128, BONES = 15, SHADOW = 384, MAIN = 0, CASTS = 1, EMBERS = 11;

// Fine, blotchy and cracked noise, one texel to one scene pixel.
function noiseTexture() {
  const n = 256, rng = new Rng(4242), data = new Uint8Array(n * n * 4);
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, () => rng.next()); return (x, y) => { const u = (x / n) * cells, v = (y / n) * cells, i = Math.floor(u), j = Math.floor(v), s = (t) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j), q = (p, r) => g[((p % cells) + cells) % cells + (((r % cells) + cells) % cells) * cells]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; };
  const a = layer(16), b = layer(34), c = layer(70), d = layer(22), e = layer(46), f = layer(90), ridge = layer(18), ridge2 = layer(40);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, line = 1 - min(1, abs(ridge(x, y) * 0.65 + ridge2(x, y) * 0.35 - 0.5) * 26);
    data[i] = rng.next() * 255; data[i + 1] = (a(x, y) * 0.4 + b(x, y) * 0.45 + c(x, y) * 0.15) * 255; data[i + 2] = (d(x, y) * 0.5 + e(x, y) * 0.3 + f(x, y) * 0.2) * 255; data[i + 3] = max(0, line) * (a(y, x) > 0.56 ? 255 : 60);
  }
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

// All figures of one kind in a single draw call.
class Cast {
  constructor(name, count, view, material) {
    const { bones, mesh } = RIGS[name], base = mesh.geometry(), g = (this.geometry = new THREE.InstancedBufferGeometry());
    for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.getAttribute(k));
    this.slot = new THREE.InstancedBufferAttribute(new Float32Array(count), 1); this.state = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); this.cut = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    for (const a of [this.slot, this.state, this.tint, this.cut]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aSlot", this.slot); g.setAttribute("aState", this.state); g.setAttribute("aTint", this.tint); g.setAttribute("aCut", this.cut);
    this.max = count; this.n = 0; this.view = view; this.pose = new Pose(bones); this.move = RIGS[name].pose;
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.shadow = new THREE.Mesh(g, view.castMaterial); this.shadow.frustumCulled = false; this.shadow.layers.set(CASTS);
  }
  begin() { this.n = 0; }
  add(thing, time, { flash = 0, rim = 0, eyes = 0, tint = [1, 1, 1], glow = 0, bearer = 0, cut = 99 } = {}) {
    if (this.n >= this.max || this.view.slots >= SLOTS) return this.pose;
    const i = this.n++, slot = this.view.slots++; this.pose.clear(); this.move(this.pose, thing, time); this.pose.solve();
    this.view.bones.set(this.pose.world, slot * BONES * 12);
    this.slot.array[i] = slot; this.cut.array[i] = cut; this.state.array.set([flash, rim, eyes, bearer], i * 4); this.tint.array.set([...tint, glow], i * 4); return this.pose;
  }
  end() { const on = this.n > 0; this.geometry.instanceCount = this.n; this.mesh.visible = on; this.shadow.visible = on; if (on) this.slot.needsUpdate = this.state.needsUpdate = this.tint.needsUpdate = this.cut.needsUpdate = true; }
}

const flicker = (t, s) => 1 + 0.055 * sin(t * 9.1 + s * 3) + 0.045 * sin(t * 17.3 + s * 7) * sin(t * 3.7 + s) + 0.03 * sin(t * 31 + s * 11);

export class View {
  constructor(canvas) {
    this.framing = new Framing(); this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, depth: false }));
    r.autoClear = false; r.info.autoReset = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setPixelRatio(1);
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 120); this.camera.matrixAutoUpdate = false;
    this.bones = new Float32Array(SLOTS * BONES * 12); this.boneTexture = new THREE.DataTexture(this.bones, BONES * 3, SLOTS, THREE.RGBAFormat, THREE.FloatType);
    this.cut = new Float32Array(256).fill(99); this.cutTexture = new THREE.DataTexture(this.cut, 256, 1, THREE.RedFormat, THREE.FloatType);
    this.shadowMap = new THREE.WebGLCubeRenderTarget(SHADOW, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.shadowCameras = [[1, 0, 0, 0, -1, 0], [-1, 0, 0, 0, -1, 0], null, [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, -1, 0], [0, 0, -1, 0, -1, 0]].map((d) => { if (!d) return null; const c = new THREE.PerspectiveCamera(90, 1, 0.08, 30); c.up.set(d[3], d[4], d[5]); c.userData.to = new THREE.Vector3(d[0], d[1], d[2]); c.layers.set(CASTS); return c; });
    const v3 = () => ({ value: new THREE.Vector3() }), fires = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)) });
    this.shared = { uTorch: v3(), uTorchColor: v3(), uTorchRadius: { value: 6 }, uTorchMap: { value: this.shadowMap.texture }, uFireColor: v3(), uFireMap: { value: null }, uAmbient: v3(), uTime: { value: 0 }, uNoise: { value: noiseTexture() }, uMoss: v3(), uCut: { value: this.cutTexture }, uBones: { value: this.boneTexture }, uDot: { value: 1 }, uFlame: v3(), uFocus: v3() };
    this.near = { uFires: fires(GL.FIGURE_FIRES), uRows: { value: new Array(GL.FIGURE_FIRES).fill(0) }, uRunes: fires(2), uMoons: fires(2) };
    this.castMaterial = new THREE.ShaderMaterial({ vertexShader: GL.shadowVertex(true), fragmentShader: GL.shadowFragment, uniforms: this.shared });
    this.rockMaterial = new THREE.ShaderMaterial({ vertexShader: GL.shadowVertex(false), fragmentShader: GL.shadowFragment, uniforms: this.shared });
    const figure = (vertexShader) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: GL.figureFragment, defines: { FIRES: GL.FIGURE_FIRES }, uniforms: { ...this.shared, ...this.near } });
    const body = figure(GL.figureVertex); this.casts = {};
    for (const [name, count] of Object.entries({ hero: 1, skeleton: 24, rat: 24, slime: 32, boss: 2, chest: 4, door: 12, lockedDoor: 2, spikes: 5, blade: 2, key: 1, hearts: 1, sword: 1, torch: 1 })) {
      const c = (this.casts[name] = new Cast(name, count, this, body)); this.scene.add(c.mesh); if (!["hero", "spikes", "key", "hearts", "sword", "torch"].includes(name)) this.scene.add(c.shadow);
    }
    const through = new THREE.ShaderMaterial({ vertexShader: GL.figureVertex, fragmentShader: GL.throughFragment, defines: body.defines, uniforms: body.uniforms, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.through = new THREE.Mesh(this.casts.hero.geometry, through); this.through.frustumCulled = false; this.through.renderOrder = 1; this.casts.hero.mesh.renderOrder = 2; this.scene.add(this.through);
    this.effects = new Effects(this.shared, figure); this.scene.add(this.effects.group);
    this.makeFlames(); this.makeDust(); this.makeScreen();
    this.level = null; this.before = new Map(); this.levelNumber = -1; this.seenEvents = 0; this.hurtGlow = 0; this.counters = { shadowLights: 1, drawCalls: 0, triangles: 0 };
    this.resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
  }
  makeFlames() {
    const g = (this.flameGeometry = new THREE.InstancedBufferGeometry()), N = 32;
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.flames = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.flames.setUsage(THREE.DynamicDrawUsage); g.setAttribute("iFlame", this.flames); g.setAttribute("iSeed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => (i * 0.618) % 1), 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: GL.flameVertex, fragmentShader: GL.flameFragment, uniforms: this.shared })); m.frustumCulled = false; this.scene.add(m);
    const e = (this.emberGeometry = new THREE.BufferGeometry()), rng = new Rng(9), n = N * EMBERS;
    e.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.embers = new THREE.BufferAttribute(new Float32Array(n * 4), 4); this.embers.setUsage(THREE.DynamicDrawUsage); e.setAttribute("iFlame", this.embers); e.setAttribute("iSeed", new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, () => rng.next()), 3));
    const p = new THREE.Points(e, new THREE.ShaderMaterial({ vertexShader: GL.emberVertex, fragmentShader: GL.dotFragment, uniforms: this.shared })); p.frustumCulled = false; this.scene.add(p);
  }
  makeDust() {
    const g = new THREE.BufferGeometry(), rng = new Rng(5), n = 620; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("iSeed", new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, () => rng.next()), 3));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: GL.dustVertex, fragmentShader: GL.dotFragment, defines: { FIRES: GL.FIGURE_FIRES }, uniforms: { ...this.shared, uFires: this.near.uFires }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); p.frustumCulled = false; p.renderOrder = 9; this.scene.add(p);
  }
  makeScreen() {
    const options = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    this.target = new THREE.WebGLRenderTarget(4, 4, { ...options, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.small = new THREE.WebGLRenderTarget(4, 4, { ...options, depthBuffer: false });
    this.screen = new THREE.Scene(); this.screen.matrixWorldAutoUpdate = false; this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.screen.add(this.quad);
    const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: GL.screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.finish = pass(GL.finishFragment, { tColor: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, uSize: { value: new THREE.Vector2() }, uBand: { value: new THREE.Vector2(0.2, 0.8) }, uTime: this.shared.uTime, uFade: { value: 1 }, uHurt: { value: 0 } });
    this.enlarge = pass(GL.enlargeFragment, { tColor: { value: this.small.texture }, uSize: this.finish.uniforms.uSize, uWindow: { value: new THREE.Vector2() } });
  }
  resize(w, h) {
    this.framing.resize(w, h); const sw = ceil(w / 2), sh = ceil(h / 2); this.sceneWidth = sw; this.sceneHeight = sh;
    this.renderer.setSize(w, h, false); this.target.setSize(sw, sh); this.small.setSize(sw, sh); this.finish.uniforms.uSize.value.set(sw, sh); this.enlarge.uniforms.uWindow.value.set(w, h);
    this.shared.uDot.value = max(1, Math.round(sh / 400));
  }

  // ---- once per simulation step --------------------------------------------
  // Keeps where everyone stood before the last step, to draw in between steps.
  remember(sim) { this.before = new Map(sim.bodies.map((b) => [b.id, [b.x, b.z]])); this.cameBy = [this.framing.x, this.framing.z]; }
  step(sim) {
    if (this.run !== sim.events) { this.run = sim.events; this.seenEvents = 0; }
    for (; this.seenEvents < sim.events.length; this.seenEvents++) {
      const e = sim.events[this.seenEvents];
      (this.waiting ??= []).push([e, sim.total]);
      const s = { hit: 0.0032, kill: 0.0055, blocked: 0.0026, hero_hurt: 0.0062, boss_strike: 0.0075, trap_hit: 0.003 }[e.type]; if (s) this.framing.shake(s);
      if (e.type === "hero_hurt") this.hurtAt = sim.total;
    }
    if (this.waiting && this.waiting.length > 600) this.waiting.splice(0, this.waiting.length - 600);
    this.framing.step(sim);
  }

  // ---- once per drawn frame --------------------------------------------------
  loadLevel(sim) {
    const D = sim.dungeon; this.levelNumber = sim.level; this.effects.clear();
    if (this.level) for (const m of this.level.meshes) { this.scene.remove(m); m.geometry.dispose(); if (m.material !== this.rockMaterial) m.material.dispose(); }
    const built = buildLevel(D, sim.seed), { look } = built, meshes = [], n = 4;
    const add = (mesher, material, layer) => { const m = new THREE.Mesh(mesher.geometry(), material); m.geometry.computeBoundingSphere(); m.layers.set(layer); meshes.push(m); this.scene.add(m); return m; };
    const surface = (flames, accents) => {
      const runes = accents.filter((a) => a.kind === "rune"), moons = accents.filter((a) => a.kind === "moonlight");
      const u = { ...this.shared, uFires: { value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)) }, uRows: { value: Array.from({ length: n }, (_, i) => (flames[i] ? D.flames.indexOf(flames[i]) : 0)) }, uRunes: { value: [0, 1].map((i) => (runes[i] ? new THREE.Vector4(runes[i].x, runes[i].z, 0, 1) : new THREE.Vector4(0, 0, 0, 0))) }, uMoons: { value: [0, 1].map((i) => (moons[i] ? new THREE.Vector4(moons[i].x, moons[i].z, -moons[i].sx, -moons[i].sz) : new THREE.Vector4(0, 0, 0, 0))) } };
      const m = new THREE.ShaderMaterial({ vertexShader: GL.levelVertex, fragmentShader: GL.levelFragment, defines: { FIRES: n }, uniforms: u }); m.userData.flames = flames.slice(0, n); return m;
    };
    for (const { area, mesh, water } of built.areas) {
      const mine = area.role !== undefined ? D.flames.filter((f) => f.roomId === area.id) : D.flames.filter((f) => f.roomId === area.a || f.roomId === area.b).sort((p, q) => hypot(p.x - area.x, p.z - area.z) - hypot(q.x - area.x, q.z - area.z));
      const cold = D.accents.filter((a) => a.roomId === area.id); add(mesh, surface(mine, cold), MAIN);
      if (water) { const m = surface(mine, cold); Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor }); add(water, m, MAIN); }
    }
    add(built.rock, surface([], []), MAIN); add(built.shadow, this.rockMaterial, CASTS);
    this.level = { D, look, meshes, cutOf: built.cutOf }; this.doorsOpen = -1;
    const set = (u, c) => u.value.set(...c); set(this.shared.uMoss, look.moss); set(this.shared.uFlame, look.flame); set(this.shared.uFireColor, look.fire.map((v) => v * 4.7));
    const a = ambientOf(sim.depth); this.shared.uAmbient.value.set(a.r, a.g, a.b);
  }
  tableFires(D) {
    const { data, rows } = fireTable(D); this.shared.uFireMap.value?.dispose();
    const t = new THREE.DataTexture(data, ANGLES, rows, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; this.shared.uFireMap.value = t;
  }

  render(sim, alpha = 1) {
    if (this.levelNumber !== sim.level) this.loadLevel(sim);
    const D = sim.dungeon, t = sim.total, open = D.doors.reduce((n, d) => n + d.open + (d.leaves || []).filter((s) => s.solid).length, 0);
    if (open !== this.doorsOpen) { this.doorsOpen = open; this.tableFires(D); }
    this.effects.fits = (x, z) => sim.space.onFloor(x, z, -0.1) && !sim.space.blocked(x, z, 0.1);
    for (const [e, at] of this.waiting || []) this.effects.react(e, sim, at);
    this.waiting = null;
    this.shared.uTime.value = t;
    for (const [s, line] of this.level.cutOf) this.cut[line] = this.framing.height(s); this.cutTexture.needsUpdate = true;
    this.pose(sim, alpha); this.light(sim, t); this.aim(sim, alpha);
    this.effects.draw(sim, t);
    const r = this.renderer; r.info.reset();
    this.scene.updateMatrixWorld();
    // the torch's shadows; nothing above the flame matters, so the upward face is skipped
    for (let face = 0; face < 6; face++) { const c = this.shadowCameras[face]; if (!c) continue; c.position.copy(this.shared.uTorch.value); c.lookAt(c.position.x + c.userData.to.x, c.position.y + c.userData.to.y, c.position.z + c.userData.to.z); c.updateMatrixWorld(); r.setRenderTarget(this.shadowMap, face); r.setClearColor(0xffffff, 1); r.clear(); r.render(this.scene, c); }
    r.setRenderTarget(this.target); r.setClearColor(0x010204, 1); r.clear(); r.render(this.scene, this.camera);
    const f = this.finish.uniforms, room = sim.room, band = this.framing.band(room); f.uBand.value.set(...band);
    f.uHurt.value = max(0, 0.75 - (t - (this.hurtAt ?? -9)) * 2.2) + (sim.hero.health / sim.hero.maxHealth < 0.34 && sim.phase === "play" ? 0.16 + 0.1 * sin(t * 5) : 0);
    f.uFade.value = sim.phase === "descending" ? max(0, 1 - max(0, sim.phaseT - 0.55) / (DESCEND_TIME - 0.6)) : (sim.cameDown ? min(1, 0.05 + (sim.time - sim.entered) * 2.6) : 1) * (sim.phase === "dead" ? max(0.3, 1 - sim.phaseT * 0.9) : 1);
    this.quad.material = this.finish; r.setRenderTarget(this.small); r.render(this.screen, this.flat);
    this.quad.material = this.enlarge; r.setRenderTarget(null); r.render(this.screen, this.flat);
    this.counters = { shadowLights: 1, drawCalls: r.info.render.calls, triangles: r.info.render.triangles };
  }

  // Bones of everyone on or near the screen.
  pose(sim, alpha) {
    const D = sim.dungeon, t = sim.total, h = sim.hero, casts = this.casts, f = this.framing; this.slots = 0;
    for (const c of Object.values(casts)) c.begin();
    const between = (o) => { const p = alpha < 1 && this.before.get(o.id); if (!p || hypot(o.x - p[0], o.z - p[1]) > 1) return o; const q = Object.create(o); q.x = p[0] + (o.x - p[0]) * alpha; q.z = p[1] + (o.z - p[1]) * alpha; return q; };
    const level = h.swordLevel, hero = casts.hero.add(between(h), t, { flash: h.hurtT < 0.09 ? 0.5 : 0, rim: 0.75, bearer: 1, tint: level > 2 ? [0.62, 0.85, 1.25] : level > 1 ? [1.0, 1.05, 1.15] : [0.62, 0.60, 0.58], glow: level > 1 ? min(0.9, 0.28 * (level - 1)) : 0 });
    this.through.visible = sim.monsters.some((m) => m.kind === "boss" && m.health > 0 && hypot(m.x - h.x, m.z - h.z) < 5);
    this.flameAt = hero.point(HERO_TORCH.bone, 0, HERO_TORCH.y, 0);
    const reach = f.tall * max(1, f.w / f.h) * 0.5 + 3;
    for (const m of sim.monsters) {
      const u = (m.x - f.x) * RIGHT[0] + (m.z - f.z) * RIGHT[2], v = ((m.x - f.x) + (m.z - f.z)) * 0.7071; if (abs(u) > reach || abs(v) > f.tall + 2) continue;
      const wound = m.state === "windup" ? 1 : 0;
      casts[m.kind].add(between(m), t, { flash: m.hurtT < 0.07 ? (m.kind === "boss" ? 0.3 : 1) : 0, rim: 1, eyes: 0.35 + 0.9 * wound });
    }
    for (const c of D.chests) casts.chest.add({ ...c, openedAt: c.openedAt + (sim.total - sim.time) }, t);
    for (const d of D.doors) leavesOf(d, sim.time).forEach((leaf, i) => casts[d.main ? "lockedDoor" : "door"].add(leaf, t, { cut: f.leafHeight(d, i) }));
    for (const s of D.traps) casts[s.kind].add(s, t);
    if (sim.key) casts.key.add(sim.key, t, { rim: 2, glow: 0.5 });
    for (const p of D.shrine) casts[p.upgrade].add({ ...p, boughtAt: p.boughtAt + (sim.total - sim.time) }, t, sim.gold >= p.price ? { eyes: 0.28 } : { eyes: -0.38 });
    for (const c of Object.values(casts)) c.end(); this.boneTexture.needsUpdate = true;
  }

  light(sim, t) {
    const D = sim.dungeon, h = sim.hero, u = this.shared, f = this.framing, [x, y, z] = this.flameAt, low = sim.phase === "dead" ? max(0.25, 1 - sim.phaseT * 0.7) : 1;
    const k = flicker(t, 0) * low, strong = 1 + 0.09 * min(5, h.torchLevel - 1); // the light sits between flame and bearer, so shadows fall where the eye expects them
    u.uTorch.value.set(h.x + (x - h.x) * 0.45, max(h.action === "dodge" ? 0.8 : 0.25, y + 0.12), h.z + (z - h.z) * 0.45); u.uTorchColor.value.set(7.0 * k * strong, 3.7 * k * strong, 1.36 * k * strong); u.uTorchRadius.value = h.torchRadius * (0.985 + 0.015 * flicker(t, 4)); u.uFocus.value.set(f.x, 0, f.z);
    const list = this.flames.array, hot = D.flames.map((q, i) => ({ q, i, x: q.x, y: q.cut ? min(q.y, this.cut[q.cut] + 0.35) : q.y, z: q.z, p: q.power * flicker(t, i * 1.7 + 2) }));
    list.fill(0); let n = 0; const size = 0.62 + 0.05 * sin(t * 13) + 0.05 * min(4, h.torchLevel - 1), lean = h.action === "walk" || h.action === "dodge" ? 0.1 : 0;
    list.set([x - sin(h.facing) * lean, y - 0.06, z - Math.cos(h.facing) * lean, size * low], 0); n = 1;
    for (const o of hot) if (n < 32) { list.set([o.x, o.y - 0.02, o.z, (o.q.kind === "brazier" ? 1.0 : 0.66) * (0.94 + 0.06 * sin(t * 11 + o.i * 5))], n * 4); n++; }
    this.flameGeometry.instanceCount = n; this.flames.needsUpdate = true;
    const em = this.embers.array; for (let i = 0; i < 32; i++) for (let j = 0; j < EMBERS; j++) { const o = (i * EMBERS + j) * 4; em[o] = list[i * 4]; em[o + 1] = list[i * 4 + 1]; em[o + 2] = list[i * 4 + 2]; em[o + 3] = i < n ? 1 : 0; } this.embers.needsUpdate = true;
    for (const m of this.level.meshes) { const mine = m.material.userData.flames; if (mine) mine.forEach((q, i) => { const o = hot[D.flames.indexOf(q)]; m.material.uniforms.uFires.value[i].set(o.x - q.sx * 0.12, max(0.9, o.y + 0.2), o.z - q.sz * 0.12, o.p); }); }
    const closest = [...hot].sort((a, b) => hypot(a.x - f.x, a.z - f.z) - hypot(b.x - f.x, b.z - f.z));
    this.near.uFires.value.forEach((v, i) => { const o = closest[i]; if (o) { v.set(o.x - o.q.sx * 0.12, o.y + 0.2, o.z - o.q.sz * 0.12, o.p); this.near.uRows.value[i] = o.i; } else v.set(0, 0, 0, 0); });
    const cold = (kind) => D.accents.filter((a) => a.kind === kind).sort((a, b) => hypot(a.x - f.x, a.z - f.z) - hypot(b.x - f.x, b.z - f.z));
    const runes = cold("rune"), moons = cold("moonlight"); this.near.uRunes.value.forEach((v, i) => (runes[i] ? v.set(runes[i].x, runes[i].z, 0, 1) : v.set(0, 0, 0, 0))); this.near.uMoons.value.forEach((v, i) => (moons[i] ? v.set(moons[i].x, moons[i].z, -moons[i].sx, -moons[i].sz) : v.set(0, 0, 0, 0)));
  }

  // Places the camera, snapped to whole scene pixels so stone never crawls.
  aim(sim, alpha) {
    const f = this.framing, q = this.cameBy, k = alpha < 1 && q && hypot(f.x - q[0], f.z - q[1]) < 1 ? 1 - alpha : 0, H = f.tall / 2, W = H * (f.w / f.h), c = this.camera, px = f.tall / this.sceneHeight;
    const snap = (v) => Math.round(v / px) * px, P = [f.x + (k ? (q[0] - f.x) * k : 0), 0.8, f.z + (k ? (q[1] - f.z) * k : 0)], dot = (a) => P[0] * a[0] + P[1] * a[1] + P[2] * a[2], r = snap(dot(RIGHT) + f.shakeX), u = snap(dot(UP) + f.shakeY), b = dot(BACK) + 50;
    c.left = -W; c.right = W; c.top = H; c.bottom = -H; c.updateProjectionMatrix();
    const at = [0, 1, 2].map((i) => RIGHT[i] * r + UP[i] * u + BACK[i] * b);
    c.matrix.set(RIGHT[0], UP[0], BACK[0], at[0], RIGHT[1], UP[1], BACK[1], at[1], RIGHT[2], UP[2], BACK[2], at[2], 0, 0, 0, 1); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrix).invert();
  }
}
