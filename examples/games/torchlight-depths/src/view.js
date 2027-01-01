// Draws the game: light, dungeon, actors, particles and the dithered miniature finish.
import * as THREE from 'three';
import { SIZE, WALL, FLOOR } from './level.js';
import { COMBO, HERO, WARDEN, SKELETON, slamPose } from './sim.js';
import { clamp, turn } from './math.js';
import { YAW, PITCH, HIGH, toScreen } from './camera.js';
import * as art from './art.js';
const { Kit } = art,
  mix = (a, b, t) => a + (b - a) * t,
  ease = t => t * t * (3 - 2 * t),
  R = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const WALLS = 340,
  LAMPS = 7;
const dummy = new THREE.Object3D(),
  vec = new THREE.Vector3(),
  v2 = new THREE.Vector3();

const FINISH = `
varying vec2 vUv; uniform sampler2D tex, depthTex; uniform vec2 res, shift; uniform float time, focus, fade, hurt, band; uniform vec3 cold;
float bayer(vec2 p){ vec2 a=mod(p,4.); float m=0.; vec2 b=mod(a,2.); vec2 c=floor(a/2.); float lo=b.x<.5?(b.y<.5?0.:3.):(b.y<.5?2.:1.); float hi=c.x<.5?(c.y<.5?0.:3.):(c.y<.5?2.:1.); return (lo*4.+hi+.5)/16.; }
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 tone(vec3 c){ c*=1.12; return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); }
void main(){
  vec2 uv=vUv+shift; vec2 px=floor(uv*res); vec2 at=(px+.5)/res;
  float away=abs(vUv.y-focus); float d=texture2D(depthTex,at).r; float near=abs(d-.5)*3.2;
  float soft=smoothstep(band,band+.2,away*.82+clamp(near*.18,0.,.1)); vec3 c=texture2D(tex,at).rgb;
  if(soft>.01){ vec3 s=c; float w=1.; for(int i=0;i<12;i++){ float a=float(i)*2.39996, r=sqrt(float(i)+.5)*1.25*soft; vec2 o=vec2(cos(a),sin(a))*r/res; s+=min(texture2D(tex,at+o).rgb,vec3(3.)); w+=1.; } c=s/w; }
  c=tone(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.9); c+=cold*(1.-smoothstep(0.,.3,l))*.035;
  c=pow(c,vec3(1./2.2)); float q=length((vUv-.5)*vec2(1.05,1.)); c*=1.-smoothstep(.42,.86,q)*.52;
  c+=(hash(px+fract(time)*61.)-.5)*.026; float g=smoothstep(.07,.2,dot(c,vec3(.33))); c=mix(c,floor(c*30.+bayer(px))/30.,g);
  c=mix(c,c*vec3(1.25,.55,.5)+vec3(.05,0.,0.),hurt*smoothstep(.2,.75,q)); gl_FragColor=vec4(c*fade,1.);
}`;

export class View {
  constructor(game, holder, options = {}) {
    this.g = game;
    this.options = options;
    this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.info.autoReset = false;
    holder.prepend(this.r.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#05070c');
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 70);
    this.look = new THREE.Vector3();
    this.shake = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.clock = 0;
    this.tilt = 0;
    this.tex = art.textures();
    this.stone = new THREE.MeshLambertMaterial({ map: this.tex.stone, vertexColors: true });
    this.plain = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.sky = new THREE.HemisphereLight('#7f96c4', '#3a4157', 1);
    this.scene.add(this.sky);
    this.moon = new THREE.DirectionalLight('#8fb0e6', 0.22);
    this.moon.position.set(-3, 8, 5);
    this.scene.add(this.moon);
    this.torch = new THREE.PointLight('#ffa04e', 30, 12, 1.5);
    this.torch.castShadow = true;
    this.torch.shadow.mapSize.setScalar(options.low ? 256 : 512);
    this.torch.shadow.camera.near = 0.12;
    this.torch.shadow.camera.far = 14;
    this.torch.shadow.bias = -0.006;
    this.torch.shadow.normalBias = 0.03;
    this.torch.shadow.radius = 2;
    // The hero stands between the torch and the floor: full shadow would read as a hole.
    this.torch.shadow.intensity = 0.62;
    this.scene.add(this.torch);
    this.lamps = Array.from({ length: LAMPS }, () => {
      const l = new THREE.PointLight('#ff9a45', 0, 8, 1.6);
      l.userData = { of: null, k: 0 };
      this.scene.add(l);
      return l;
    });
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.target.depthTexture = new THREE.DepthTexture(4, 4);
    this.post = new THREE.ShaderMaterial({
      uniforms: {
        tex: { value: this.target.texture },
        depthTex: { value: this.target.depthTexture },
        res: { value: new THREE.Vector2() },
        shift: { value: new THREE.Vector2() },
        time: { value: 0 },
        focus: { value: 0.5 },
        fade: { value: 0 },
        hurt: { value: 0 },
        band: { value: 0.3 },
        cold: { value: new THREE.Color('#3d5a92') },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: FINISH,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    this.quad.frustumCulled = false;
    this.final = new THREE.Scene();
    this.final.add(this.quad);
    this.flat = new THREE.Camera();
    this.sparks = new Sparks(this.scene, 1500, true);
    this.smoke = new Sparks(this.scene, 300, false);
    this.bits = new Bits(this.scene, this.plain);
    this.actors = new Map();
    this.loot = new Map();
    this.wounds = 0;
    this.scale = options.low ? 3 : 2;
    this.slow = 0;
    this.coins = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.045, 8).rotateX(Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: '#f2bd4b', emissive: '#6b3f0c' }),
      120,
    );
    this.coins.frustumCulled = false;
    this.coins.castShadow = false;
    this.scene.add(this.coins);
    this.keyGeo = art.keyMesh();
    this.potionGeo = art.potionMesh();
    this.lit = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a2416' });
    this.hero = art.makeHero(this.skin('#ffd0a8', 0.6));
    this.scene.add(this.hero.root, this.hero.cloak);
    this.arc = this.makeArc();
    this.scene.add(this.arc);
    this.ring = this.makeRing();
    this.scene.add(this.ring);
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  // Actors carry a rim light and a white hit flash of their own.
  skin(rim = '#7fa0d8', power = 0.5) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.userData = { flash: { value: 0 }, rim: { value: new THREE.Color(rim) }, power: { value: power } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uFlash: m.userData.flash, uRim: m.userData.rim, uPower: m.userData.power });
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'uniform float uFlash,uPower; uniform vec3 uRim;\nvoid main() {')
        .replace(
          '#include <opaque_fragment>',
          'float edge=pow(1.-clamp(normal.z,0.,1.),2.); outgoingLight+=uRim*edge*uPower*(.35+diffuseColor.rgb); outgoingLight=mix(outgoingLight,vec3(1.15,1.02,.84)*(.18+.95*clamp(normal.z,0.,1.)),uFlash);\n#include <opaque_fragment>',
        );
    };
    m.customProgramCacheKey = () => 'skin';
    return m;
  }
  makeArc() {
    const g = new THREE.BufferGeometry(),
      n = 22,
      p = [],
      u = [],
      ix = [];
    for (let i = 0; i <= n; i++)
      for (let j = 0; j < 2; j++) {
        const a = (i / n) * 2 - 1,
          r = j ? 1 : 0.46;
        p.push(Math.sin(a) * r, 0, Math.cos(a) * r);
        u.push(i / n, j);
      }
    for (let i = 0; i < n; i++) {
      const k = i * 2;
      ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setIndex(ix);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          t: { value: 0 },
          dir: { value: 1 },
          span: { value: 1 },
          col: { value: new THREE.Color('#fff0cf') },
        },
        vertexShader:
          'uniform float span; varying vec2 v; void main(){ v=uv; float r=length(position.xz), a=(uv.x*2.-1.)*span; gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(a)*r,position.y,cos(a)*r,1.); }',
        fragmentShader:
          'varying vec2 v; uniform float t,dir; uniform vec3 col; void main(){ float x=dir>0.?v.x:1.-v.x; float k=smoothstep(t-.75,t,x)*step(x,t); float a=k*pow(v.y,1.6)*(1.-smoothstep(1.,1.6,t)); gl_FragColor=vec4(col*a*1.5,a); }',
      }),
    );
    m.visible = false;
    m.frustumCulled = false;
    return m;
  }
  makeRing() {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: { value: 0 } },
        vertexShader:
          'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader:
          'varying vec3 p; uniform float t; void main(){ float r=length(p); float a=smoothstep(.93,.97,r)*.95+step(r,t)*.34; gl_FragColor=vec4(1.5,.34,.1,a); }',
      }),
    );
    m.visible = false;
    return m;
  }

  resize() {
    const w = innerWidth,
      h = innerHeight;
    this.r.setPixelRatio(1);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
    Object.assign(this.r.domElement.style, { width: w + 'px', height: h + 'px' });
    // About half resolution; the texel never gets so small that the pixel look is lost.
    const s = Math.max(this.scale, (h / 560) * (this.scale / 2)),
      tw = Math.max(64, Math.round(w / s)),
      th = Math.max(64, Math.round(h / s));
    this.target.setSize(tw, th);
    this.post.uniforms.res.value.set(tw, th);
    const asp = w / h;
    this.high = Math.max(HIGH, Math.min(16, 9.2 / asp));
    this.cam.top = this.high / 2;
    this.cam.bottom = -this.high / 2;
    this.cam.right = (this.high * asp) / 2;
    this.cam.left = -this.cam.right;
    this.cam.updateProjectionMatrix();
  }

  // --- the level -------------------------------------------------------
  build() {
    const L = (this.level = this.g.level),
      look = (this.style = art.LOOK[L.theme]);
    if (this.world) {
      this.scene.remove(this.world);
      this.world.traverse(o => {
        if (o.geometry) o.geometry.dispose();
      });
    }
    const W = (this.world = new THREE.Group());
    this.scene.add(W);
    this.sink = [];
    this.flames = [];
    this.chunks = [];
    const deep = Math.max(0.58, 1 - (L.depth - 1) * 0.035);
    this.sky.color.set(look.sky);
    this.sky.groundColor.set(look.ground);
    this.sky.intensity = 0.82 * look.ambient * deep;
    this.fireColor = new THREE.Color(look.fire);
    this.torch.color.set('#ffa04e').lerp(this.fireColor, 0.4);
    this.post.uniforms.cold.value.set(look.sky).multiplyScalar(0.6);
    const chunk = (x, z, r, kit, mat = this.stone, shadow = false) => {
      const m = new THREE.Mesh(kit.build(), mat);
      m.receiveShadow = true;
      m.castShadow = shadow;
      W.add(m);
      this.chunks.push({ x, z, r, m });
      return m;
    };
    const areas = [
      ...L.rooms.map(r => ({ x0: r.x, z0: r.z, x1: r.x + r.w, z1: r.z + r.h, room: r.id })),
      ...L.links.map(l =>
        l.alongX
          ? { x0: l.from, x1: l.to, z0: l.lane, z1: l.lane + 2, room: -1 }
          : { z0: l.from, z1: l.to, x0: l.lane, x1: l.lane + 2, room: -1 },
      ),
    ];
    const h = (x, z, n) => {
        const s = Math.sin(x * 91.7 + z * 47.3 + n * 13.1) * 9341.7;
        return s - Math.floor(s);
      },
      stair = (x, z) => x >= L.stairs.x - 1 && x < L.stairs.x + 1 && z >= L.stairs.z - 1 && z < L.stairs.z + 1;
    for (const a of areas) {
      const k = new Kit(),
        solid = new Kit(),
        cx = (a.x0 + a.x1) / 2,
        cz = (a.z0 + a.z1) / 2,
        rad = Math.hypot(a.x1 - a.x0, a.z1 - a.z0) / 2 + 1;
      for (let z = a.z0; z < a.z1; z++)
        for (let x = a.x0; x < a.x1; x++) {
          if (stair(x, z)) continue;
          k.add('box', x + 0.5, -0.13, z + 0.5, 1, 0.1, 1, '#23262c');
          const wall =
              L.get(x - 1, z) === WALL ||
              L.get(x, z - 1) === WALL ||
              L.get(x + 1, z) === WALL ||
              L.get(x, z + 1) === WALL,
            damp = h(x, z, 1) < (wall ? 0.42 : 0.1) ? 0.5 : 0,
            slab = (px, pz, w, d, n) => {
              const c = new THREE.Color(look.floor).lerp(new THREE.Color(look.moss), damp * h(px, pz, 5)),
                t = 0.74 + h(px, pz, n) * 0.4;
              c.multiplyScalar(t);
              k.add(
                'box',
                px,
                -0.06 + h(px, pz, n + 2) * 0.045,
                pz,
                w - 0.045,
                0.12,
                d - 0.045,
                c,
                (h(px, pz, 6) - 0.5) * 0.03,
                0,
                (h(px, pz, 7) - 0.5) * 0.03,
                { rough: 0.022 },
              );
            },
            s = h(x, z, 3);
          if (s < 0.34) slab(x + 0.5, z + 0.5, 1, 1, 1);
          else if (s < 0.58) {
            slab(x + 0.5, z + 0.27, 1, 0.54, 2);
            slab(x + 0.5, z + 0.77, 1, 0.46, 3);
          } else if (s < 0.8) {
            slab(x + 0.3, z + 0.5, 0.6, 1, 2);
            slab(x + 0.8, z + 0.5, 0.4, 1, 3);
          } else {
            slab(x + 0.28, z + 0.3, 0.56, 0.6, 1);
            slab(x + 0.78, z + 0.3, 0.44, 0.6, 2);
            slab(x + 0.4, z + 0.8, 0.8, 0.4, 3);
            slab(x + 0.9, z + 0.8, 0.2, 0.4, 4);
          }
        }
      for (const p of L.props) {
        if (
          L.roomOf[L.i(Math.floor(p.x), Math.floor(p.z))] !== a.room ||
          p.x < a.x0 ||
          p.x > a.x1 ||
          p.z < a.z0 ||
          p.z > a.z1
        )
          continue;
        if (p.tall) {
          const q = new Kit();
          art.PROPS[p.kind](q, p, look);
          const m = chunk(p.x, p.z, 1, q, this.stone, true);
          this.sink.push({ m, x: p.x, z: p.z, y: 0 });
        } else if (p.kind === 'cobweb') {
          const m = new THREE.Mesh(
            new THREE.PlaneGeometry(0.95, 0.95),
            (this.webMat ||= new THREE.MeshLambertMaterial({
              map: this.tex.web,
              transparent: true,
              side: THREE.DoubleSide,
              depthWrite: false,
            })),
          );
          m.position.set(p.x + p.dx * 0.05, 1.95, p.z + p.dz * 0.05);
          m.rotation.y = p.dx ? Math.PI / 2 : 0;
          W.add(m);
          this.chunks.push({ x: p.x, z: p.z, r: 1, m });
        } else art.PROPS[p.kind](p.soft || p.wall ? k : solid, p, look);
      }
      for (const l of L.lights)
        if (l.room === a.room && a.room >= 0 && l.kind === 'torch') {
          const q = art.sconce(l);
          solid.p.push(...q.p);
          solid.c.push(...q.c);
          solid.u.push(...q.u);
        }
      chunk(cx, cz, rad, k);
      if (solid.p.length) chunk(cx, cz, rad, solid, this.plain, true);
    }
    const steps = new Kit(),
      s = L.stairs;
    for (let n = 0; n < 6; n++)
      steps.add('box', s.x, -0.16 - n * 0.2, s.z + 0.84 - n * 0.33, 1.96, 0.22, 0.36, look.floor, 0, 0, 0, {
        rough: 0.02,
        tone: 0.2,
      });
    for (const q of [-1.1, 1.1]) {
      steps.add('box', s.x + q, 0.2, s.z, 0.24, 0.5, 2.1, look.wall, 0, 0, 0, { rough: 0.04 });
      steps.add('box', s.x + q, 0.55, s.z + 0.95, 0.32, 1.0, 0.32, look.wall, 0, 0, 0, { rough: 0.04 });
    }
    chunk(s.x, s.z, 2, steps, this.stone, true);
    const frames = new Kit();
    for (const d of L.doors) {
      const f = art.doorFrame(d, look);
      frames.p.push(...f.p);
      frames.c.push(...f.c);
      frames.u.push(...f.u);
    }
    const fm = new THREE.Mesh(frames.build(), this.stone);
    fm.castShadow = fm.receiveShadow = true;
    W.add(fm);
    this.doors = L.doors.map(d => {
      const geo = art.doorPanel(d.locked),
        leaves = [-1, 1].map(side => {
          const m = new THREE.Mesh(geo, this.plain);
          m.castShadow = m.receiveShadow = true;
          const p = new THREE.Group();
          p.position.set(d.x + (d.alongX ? 0 : side), 0, d.z + (d.alongX ? side : 0));
          p.add(m);
          m.scale.x = 0.96;
          W.add(p);
          return { p, side };
        });
      return { d, leaves };
    });
    const [lower, lid] = art.chestParts();
    this.chests = L.chests.map(c => {
      const g = new THREE.Group(),
        a = new THREE.Mesh(lower, this.plain),
        b = new THREE.Mesh(lid, this.plain);
      b.position.set(0, 0.4, -0.25);
      a.castShadow = b.castShadow = true;
      g.add(a, b);
      g.position.set(c.x, 0, c.z);
      g.rotation.y = L.get(Math.floor(c.x) - 1, Math.floor(c.z)) === WALL ? Math.PI / 2 : 0;
      W.add(g);
      return { c, b };
    });
    const [plate, points] = art.spikePlate(),
      cut = art.blade();
    this.traps = L.traps.map(t => {
      const g = new THREE.Group();
      g.position.set(t.x, 0, t.z);
      if (t.kind === 'spikes') {
        const a = new THREE.Mesh(plate, this.plain),
          b = new THREE.Mesh(points, this.plain);
        a.receiveShadow = b.castShadow = true;
        g.add(a, b);
        W.add(g);
        return { t, b };
      }
      const b = new THREE.Mesh(cut, this.plain);
      b.castShadow = true;
      g.position.y = 2.9;
      g.rotation.y = t.alongX ? Math.PI / 2 : 0;
      g.add(b);
      W.add(g);
      return { t, b };
    });
    this.pools(L, look, W);
    this.walls(L, look, W);
    for (const l of L.lights) {
      const out = l.kind === 'torch' ? 0.32 : 0;
      this.flames.push({
        ...l,
        x: l.x + (l.dx || 0) * out,
        z: l.z + (l.dz || 0) * out,
        y: l.kind === 'torch' ? 1.68 : l.y,
        seed: R(9),
        acc: R(),
        cold: l.kind === 'moon' || l.kind === 'rune',
      });
    }
    this.flames.push({ kind: 'deep', x: s.x, z: s.z - 0.3, y: -0.2, cold: true, seed: 1, acc: 0 });
    for (const l of this.lamps) {
      l.userData.of = null;
      l.userData.k = 0;
      l.intensity = 0;
    }
    for (const a of this.actors.values()) this.scene.remove(a.root);
    this.actors.clear();
    for (const m of this.loot.values()) this.scene.remove(m);
    this.loot.clear();
    this.bits.clear();
    this.look.set(this.g.hero.x, 0, this.g.hero.z);
    this.hero.fresh = true;
  }
  pools(L, look, W) {
    const p = [],
      ix = [];
    for (const q of L.pools) {
      const b = p.length / 3,
        n = 18;
      p.push(q.x, 0.03, q.z);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832,
          r = q.r * (0.72 + 0.28 * Math.sin(a * 3 + q.seed * 9) * Math.sin(a * 2 + q.seed * 5));
        p.push(q.x + Math.cos(a) * r, 0.03, q.z + Math.sin(a) * r * 0.8);
        ix.push(b, b + 1 + ((i + 1) % n), b + 1 + i);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    this.water ||= (() => {
      const m = new THREE.MeshPhongMaterial({
        shininess: 44,
        specular: '#a89a86',
        emissive: '#0a1420',
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      });
      m.userData.time = { value: 0 };
      m.onBeforeCompile = s => {
        s.uniforms.uTime = m.userData.time;
        s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vW;\nvoid main() {\nvW=position;');
        s.fragmentShader = s.fragmentShader
          .replace('void main() {', 'varying vec3 vW; uniform float uTime;\nvoid main() {')
          .replace(
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\nvec2 w=vW.xz+.35*vec2(sin(vW.z*3.1+uTime*.6),sin(vW.x*2.7-uTime*.5)); float a=cos(dot(w,vec2(5.3,2.1))+uTime*1.1), b=cos(dot(w,vec2(-3.7,6.4))-uTime*.9), d=cos(dot(w,vec2(9.1,-7.3))+uTime*1.6); vec3 ripple=vec3(a*.05-b*.03+d*.03,0.,a*.02+b*.05-d*.025); normal=normalize(normal+(viewMatrix*vec4(ripple,0.)).xyz);',
          )
          .replace(
            '#include <aomap_fragment>',
            '#include <aomap_fragment>\nvec3 glint=reflectedLight.directSpecular; reflectedLight.directSpecular=glint/(1.4+max(glint.r,max(glint.g,glint.b))*4.2);',
          );
      };
      return m;
    })();
    this.water.color.set(look.wet);
    const m = new THREE.Mesh(g, this.water);
    m.receiveShadow = true;
    m.renderOrder = 1;
    W.add(m);
  }
  walls(L, look, W) {
    this.cells = [];
    for (let z = 0; z < SIZE; z++)
      for (let x = 0; x < SIZE; x++)
        if (L.get(x, z) === WALL) {
          const low = L.low(x, z),
            n = Math.abs(Math.sin(x * 12.9 + z * 78.2) * 437.5);
          this.cells.push({
            x: x + 0.5,
            z: z + 0.5,
            low,
            v: Math.floor(n * 7) % 3,
            yaw: Math.floor(n * 13) % 4,
            drop: low ? 1.98 + ((n * 31) % 1) * 0.14 : ((n * 17) % 1) * 0.07,
            sunk: 0,
          });
        }
    this.wallMesh = art.wallBlocks(look).map(g => {
      g.translate(-0.5, 0, -0.5);
      const m = new THREE.InstancedMesh(g, this.stone, WALLS);
      m.frustumCulled = false;
      m.receiveShadow = true;
      W.add(m);
      return m;
    });
    this.wallShade = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.94, 2.5, 0.94).translate(0, 1.25, 0),
      this.hidden,
      WALLS,
    );
    this.wallShade.castShadow = true;
    this.wallShade.frustumCulled = false;
    W.add(this.wallShade);
  }
  // A wall between the camera and the hero goes down into the floor.
  cut(x, z, wide = 0) {
    const h = this.g.hero,
      dx = x - h.x,
      dz = z - h.z,
      along = dx * Math.sin(YAW) + dz * Math.cos(YAW),
      side = Math.abs(dx * Math.cos(YAW) - dz * Math.sin(YAW));
    return along > 0.15 && along < 4.3 + wide && side < 1.5 + wide ? 1 : 0;
  }
  stepWalls(dt) {
    const n = [0, 0, 0];
    let all = 0;
    const h = this.g.hero,
      k = 1 - Math.exp(-dt * 9),
      far = this.high * 1.45;
    for (const c of this.cells) {
      const d = Math.hypot(c.x - h.x, c.z - h.z);
      if (d > far) continue;
      c.sunk += ((c.low ? 0 : this.cut(c.x, c.z)) - c.sunk) * k;
      if (n[c.v] >= WALLS || all >= WALLS) continue;
      dummy.position.set(c.x, -c.drop - c.sunk * 1.95, c.z);
      dummy.rotation.set(0, (c.yaw * Math.PI) / 2, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      this.wallMesh[c.v].setMatrixAt(n[c.v]++, dummy.matrix);
      this.wallShade.setMatrixAt(all++, dummy.matrix);
    }
    this.wallMesh.forEach((m, i) => {
      m.count = n[i];
      m.instanceMatrix.needsUpdate = true;
    });
    this.wallShade.count = all;
    this.wallShade.instanceMatrix.needsUpdate = true;
    for (const s of this.sink) {
      s.y += (this.cut(s.x, s.z, 0.7) * -1.95 - s.y) * k;
      s.m.position.y = s.y;
    }
    for (const c of this.chunks) c.m.visible = Math.hypot(c.x - h.x, c.z - h.z) < far + c.r;
  }

  // --- events: what the rules did, shown and felt ----------------------
  handle(e) {
    const s = this.sparks,
      b = this.bits;
    switch (e.type) {
      case 'level':
        this.build();
        break;
      case 'hit': {
        const pale = e.kind === 'skeleton' || e.kind === 'boss';
        s.burst(e.x, 0.75, e.z, e.heavy ? 22 : 13, {
          c: pale ? [1.6, 1.3, 0.8] : [1.5, 0.9, 0.4],
          v: e.heavy ? 6.5 : 4.5,
          nx: e.nx,
          nz: e.nz,
          life: 0.32,
          size: 0.055,
        });
        s.add(e.x, 0.7, e.z, 0, 0, 0, 0.09, e.heavy ? 0.95 : 0.62, [1.7, 1.45, 1], 0);
        b.burst(e.x, 0.7, e.z, pale ? 4 : 3, pale ? 'bone' : e.kind === 'rat' ? 'fur' : 'goo', e.nx, e.nz);
        this.shake = Math.max(this.shake, e.heavy ? 0.2 : 0.1);
        break;
      }
      case 'block':
        s.burst(e.x, 0.85, e.z, 16, { c: [1.9, 1.5, 0.8], v: 5, life: 0.25, size: 0.045 });
        this.shake = Math.max(this.shake, 0.07);
        break;
      case 'scorch':
        s.burst(e.x, 0.6, e.z, 18, { c: [1.9, 0.8, 0.2], v: 3, life: 0.6, size: 0.07, up: 2 });
        break;
      case 'kill': {
        const t = e.kind === 'rat' ? 'fur' : e.kind.startsWith('slime') ? 'goo' : 'bone';
        b.burst(e.x, 0.6, e.z, e.kind === 'boss' ? 46 : t === 'bone' ? 17 : 12, t, e.nx, e.nz, 1.5);
        b.stain(e.x, e.z, t, e.kind === 'boss' ? 1.1 : e.kind === 'slimelet' ? 0.4 : 0.62);
        for (let n = 0; n < 8; n++)
          this.smoke.add(
            e.x + R(-0.3, 0.3),
            0.4,
            e.z + R(-0.3, 0.3),
            R(-0.6, 0.6),
            R(0.3, 1),
            R(-0.6, 0.6),
            R(0.4, 0.8),
            R(0.25, 0.5),
            [0.2, 0.19, 0.2],
            -0.3,
          );
        this.shake = Math.max(this.shake, e.kind === 'boss' ? 0.55 : 0.16);
        break;
      }
      case 'hurt':
        this.wounds = 1;
        this.shake = Math.max(this.shake, 0.32);
        s.burst(e.x, 0.9, e.z, 14, { c: [1.5, 0.25, 0.12], v: 4, life: 0.4, size: 0.06 });
        break;
      case 'slam':
        this.shake = Math.max(this.shake, e.small ? 0.25 : 0.5);
        for (let n = 0; n < 26; n++) {
          const a = (n / 26) * 6.28;
          this.smoke.add(
            e.x + Math.cos(a) * 0.5,
            0.15,
            e.z + Math.sin(a) * 0.5,
            Math.cos(a) * 3.4,
            R(0.4, 1),
            Math.sin(a) * 3.4,
            0.6,
            0.4,
            [0.25, 0.22, 0.2],
            0,
          );
        }
        b.burst(e.x, 0.2, e.z, 12, 'stone', 0, 0, 1.3);
        break;
      case 'step':
      case 'splat':
        for (let n = 0; n < (e.type === 'splat' ? 5 : 2); n++)
          this.smoke.add(
            e.x + R(-0.15, 0.15),
            0.06,
            e.z + R(-0.15, 0.15),
            R(-0.5, 0.5),
            R(0.2, 0.5),
            R(-0.5, 0.5),
            R(0.3, 0.5),
            R(0.1, 0.18),
            [0.17, 0.17, 0.18],
            0,
          );
        break;
      case 'dodge':
      case 'rise':
        for (let n = 0; n < 10; n++)
          this.smoke.add(
            e.x + R(-0.3, 0.3),
            0.1,
            e.z + R(-0.3, 0.3),
            R(-1, 1),
            R(0.3, 0.9),
            R(-1, 1),
            R(0.35, 0.7),
            R(0.16, 0.34),
            [0.19, 0.18, 0.18],
            0,
          );
        if (e.type === 'rise') b.burst(e.x, 0.1, e.z, 8, 'bone', 0, 0);
        break;
      case 'chest':
        s.burst(e.x, 0.6, e.z, 26, { c: [1.7, 1.2, 0.4], v: 2.4, life: 0.9, size: 0.05, up: 2.4 });
        break;
      case 'pickup':
        s.burst(e.x, 0.5, e.z, e.kind === 'coin' ? 4 : 18, {
          c: e.kind === 'potion' ? [1.5, 0.4, 0.3] : [1.7, 1.2, 0.4],
          v: 1.6,
          life: 0.4,
          size: 0.045,
          up: 1.4,
        });
        break;
      case 'potion':
        s.burst(e.x, 0.8, e.z, 26, { c: [1.5, 0.45, 0.35], v: 1.3, life: 0.9, size: 0.06, up: 1.8 });
        break;
      case 'unlock':
        s.burst(e.x, 0.9, e.z, 34, { c: [1.8, 1.3, 0.5], v: 3, life: 0.8, size: 0.06, up: 1 });
        break;
      case 'upgrade':
        for (let n = 0; n < 60; n++) {
          const a = n * 0.5,
            h = this.g.hero;
          s.add(
            h.x + Math.cos(a) * 0.6,
            n * 0.03,
            h.z + Math.sin(a) * 0.6,
            Math.cos(a + 1.5) * 0.8,
            1.2,
            Math.sin(a + 1.5) * 0.8,
            R(0.6, 1.2),
            0.07,
            n % 3 ? [0.4, 0.9, 1.5] : [1.6, 1.1, 0.5],
            -0.5,
          );
        }
        break;
      case 'notice':
        s.burst(e.x, 1.35, e.z, 4, { c: [1.6, 0.5, 0.2], v: 0.6, life: 0.4, size: 0.06, up: 1.4 });
        break;
    }
  }

  // --- actors ----------------------------------------------------------
  poseHero(dt) {
    const g = this.g,
      h = g.hero,
      m = this.hero,
      t = h.t,
      run = clamp(h.speed / 3.4, 0, 1),
      sw = Math.sin(h.walk) * 0.85 * run,
      c = this.clock;
    m.root.position.set(h.x, 0, h.z);
    m.root.rotation.y = h.dir;
    const B = m.body;
    B.rotation.set(0, 0, 0);
    B.position.set(0, Math.abs(Math.cos(h.walk)) * 0.05 * run + Math.sin(c * 2.2) * 0.008, 0);
    B.scale.setScalar(1);
    m.legL.rotation.set(sw, 0, 0);
    m.legR.rotation.set(-sw, 0, 0);
    m.torso.rotation.set(0.1 * run, -sw * 0.14, 0);
    m.head.rotation.set(-0.02 + 0.05 * run, sw * 0.1, 0);
    let sx = -0.25 - sw * 0.5,
      sy = 0,
      sz = 0.18,
      tx = -1.72 + Math.sin(h.walk * 2) * 0.09 * run + Math.sin(c * 1.9) * 0.03,
      ty = -0.18 + Math.sin(h.walk) * 0.12 * run,
      tz = -0.14;
    if (h.state === 'attack') {
      const a = COMBO[h.combo],
        p = clamp(t / a.from, 0, 1),
        q = ease(clamp((t - a.from) / (a.to - a.from), 0, 1)),
        o = clamp((t - a.to) / (a.time - a.to), 0, 1);
      if (h.combo === 0) {
        sx = -1.45;
        sy = mix(-1.5 * p, 1.35, q);
        sz = 0.2;
        B.rotation.y = mix(-0.5 * p, 0.55, q) * (1 - o * 0.6);
      } else if (h.combo === 1) {
        sx = -1.4;
        sy = mix(1.3, -1.2, q);
        B.rotation.y = mix(0.55 * p, -0.6, q) * (1 - o * 0.6);
        tx = -1.5;
        ty = mix(-1.2 * p, 1.1, q);
      } else {
        sx = mix(-0.5 - 2.4 * p, -0.35, q);
        sy = 0.1;
        B.rotation.x = mix(-0.2 * p, 0.32, q) * (1 - o);
        B.position.y += Math.sin(p * (1 - q) * Math.PI) * 0.12;
      }
      m.legL.rotation.x = 0.5;
      m.legR.rotation.x = -0.42;
    }
    if (h.state === 'roll') {
      const q = clamp(t / HERO.roll, 0, 1);
      B.position.y = 0.32 + Math.sin(q * Math.PI) * 0.12;
      B.rotation.x = q * Math.PI * 2;
      B.position.z = 0;
      m.legL.rotation.x = m.legR.rotation.x = -1.5;
      m.torso.rotation.x = 0.5;
      B.scale.setScalar(0.86);
      tx = -1.1;
      sx = -0.9;
      const a = B.rotation.x;
      B.position.y += 0.35 - 0.35 * Math.cos(a);
      B.position.z = -Math.sin(a) * 0.5;
      B.position.y -= 0.3;
    }
    if (h.state === 'hurt') {
      B.rotation.x = -0.35 * (1 - t / HERO.flinch);
      tx = -1.2;
      sx = -0.9;
    }
    if (h.state === 'drink') {
      m.head.rotation.x = -0.45;
      sx = -2.3;
      sy = -0.5;
    }
    if (g.mode === 'dead') {
      const q = ease(clamp(g.card / 0.8, 0, 1));
      B.rotation.x = -1.45 * q;
      B.position.y = 0.12 * q;
      B.position.z = 0.3 * q;
      tx = mix(tx, -2.6, q);
    }
    if (g.mode === 'stairs') B.position.y -= g.fade * 1.1;
    m.sword.rotation.set(sx, sy, sz);
    m.torch.rotation.set(tx, ty, tz);
    for (const o of [m.legL])
      o.material.userData.flash.value = h.state === 'hurt' && t < 0.1 && (g.mode === 'play' || g.card < 0.12) ? 0.8 : 0;
    m.root.visible = true;
    m.root.updateMatrixWorld(true);
    m.tip.getWorldPosition(vec);
    this.fire = vec.clone();
    const k = h.torch,
      f = 0.9 + 0.1 * Math.sin(c * 11) * Math.sin(c * 7.3) + 0.07 * Math.sin(c * 23) + R(-0.025, 0.025),
      dead = g.mode === 'dead' ? clamp(1.4 - g.card * 0.5, 0.45, 1) : 1;
    this.torch.position.set(
      vec.x + Math.sin(c * 9) * 0.025,
      Math.max(0.9, vec.y + 0.2),
      vec.z + Math.cos(c * 8) * 0.025,
    );
    this.torch.intensity = (27 + k * 6) * f * dead;
    this.torch.distance = 11.5 + k * 1.6;
    this.poseCloak(dt);
    const a = h.state === 'attack' && COMBO[h.combo];
    this.arc.visible = !!a && t > a.from * 0.7;
    if (a) {
      this.arc.position.set(h.x, h.combo === 2 ? 0.7 : 0.86, h.z);
      this.arc.rotation.set(0, h.dir, 0);
      this.arc.scale.setScalar(a.reach + 0.12);
      const u = this.arc.material.uniforms;
      u.t.value = clamp((t - a.from) / (a.to - a.from), 0, 1) + clamp((t - a.to) / 0.14, 0, 0.6);
      u.dir.value = h.combo === 1 ? -1 : 1;
      u.span.value = a.arc;
      u.col.value.set(h.combo === 1 ? '#ffb15c' : '#fff0cf');
    }
  }
  // Cloth chain down the back: it trails, swings on turns and lifts in a roll.
  poseCloak(dt) {
    const m = this.hero,
      P = m.chain,
      O = m.old,
      h = this.g.hero,
      n = P.length,
      seg = 0.145;
    vec.set(0, 0.53, -0.17).applyMatrix4(m.torso.matrixWorld);
    if (m.fresh) {
      P.forEach((p, i) => {
        p.copy(vec);
        p.y -= i * seg;
        O[i].copy(p);
      });
      m.fresh = false;
    }
    const d = Math.min(dt, 0.033);
    P[0].copy(vec);
    const bx = -Math.sin(h.dir),
      bz = -Math.cos(h.dir);
    for (let i = 1; i < n; i++) {
      const p = P[i],
        o = O[i],
        vx = (p.x - o.x) * 0.9,
        vy = (p.y - o.y) * 0.9,
        vz = (p.z - o.z) * 0.9,
        w = Math.sin(this.clock * 3.1 + i * 0.7) * 0.9 + 0.6;
      o.copy(p);
      p.x += vx + bx * w * d * d * 9;
      p.y += vy - 15 * d * d;
      p.z += vz + bz * w * d * d * 9;
    }
    for (let k = 0; k < 4; k++)
      for (let i = 1; i < n; i++) {
        const a = P[i - 1],
          p = P[i];
        v2.subVectors(p, a);
        const l = v2.length() || 0.01;
        p.copy(a).addScaledVector(v2, seg / l);
        const back = (p.x - h.x) * bx + (p.z - h.z) * bz,
          min = 0.17 + i * 0.012;
        if (back < min && h.state !== 'roll') {
          p.x += bx * (min - back);
          p.z += bz * (min - back);
        }
        p.y = Math.max(0.06, p.y);
      }
    const g = m.cloak.geometry,
      A = g.attributes.position,
      rx = Math.cos(h.dir),
      rz = -Math.sin(h.dir);
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 5; c++) {
        const s = (c - 2) / 2,
          w = 0.2 + r * 0.026,
          curl = (1 - s * s) * 0.05 + Math.sin(this.clock * 4 + r * 0.8 + c * 1.4) * 0.012 * r * 0.4,
          p = P[r],
          front = Math.abs(s) * 0.1 * (1 - r / 9);
        A.setXYZ(
          r * 5 + c,
          p.x + rx * s * w + bx * (curl - front),
          p.y + (c % 4 ? 0 : 0.02),
          p.z + rz * s * w + bz * (curl - front),
        );
      }
    A.needsUpdate = true;
    g.computeVertexNormals();
  }
  actor(f) {
    let a = this.actors.get(f.id);
    if (a) return a;
    const mat = this.skin(
      f.type === 'rat' ? '#b0917c' : f.type === 'boss' ? '#d88a5a' : f.type.startsWith('slime') ? '#b4d080' : '#8fb4e8',
      0.62,
    );
    a =
      f.type === 'rat'
        ? art.makeRat(mat)
        : f.type.startsWith('slime')
          ? art.makeSlime(mat)
          : art.makeSkeleton(mat, f.type === 'boss');
    a.mat = mat;
    a.sq = 1;
    if (f.type === 'rat') a.root.scale.setScalar(1.18);
    this.scene.add(a.root);
    this.actors.set(f.id, a);
    return a;
  }
  poseFoe(f, a, dt) {
    a.root.position.set(f.x, f.y, f.z);
    a.root.rotation.y = f.dir;
    a.mat.userData.flash.value = (f.flash > 0.04 ? 1 : f.flash * 8) * (this.calm.matches ? 0.3 : 1);
    const c = this.clock + f.id,
      run = clamp((f.speed || 0) / 2, 0, 1),
      B = a.body;
    if (f.type === 'rat') {
      const s = Math.sin(f.walk) * 0.9 * run;
      a.legs.forEach((l, i) => {
        l.rotation.x = i === 0 || i === 3 ? s : -s;
      });
      B.position.y = Math.abs(Math.sin(f.walk)) * 0.05 * run;
      B.rotation.x = f.state === 'dart' ? -0.18 : 0;
      B.scale.set(1, f.state === 'crouch' ? 0.7 : 1, f.state === 'crouch' ? 0.88 : f.state === 'dart' ? 1.18 : 1);
      a.head.rotation.set(f.state === 'crouch' ? -0.2 : Math.sin(c * 5) * 0.07, Math.sin(c * 1.7) * 0.2 * (1 - run), 0);
      a.tail.forEach((t, i) => {
        t.rotation.y = Math.sin(c * 6 - i * 0.9) * 0.35;
        t.rotation.x = 0.12;
      });
      return;
    }
    if (f.type.startsWith('slime')) {
      const s = f.type === 'slime' ? 0.86 : 0.54;
      let y = 1 + Math.sin(c * 3.4) * 0.04;
      if (f.state === 'hop') y = f.t < 0.1 ? 0.8 : 1.22 - f.t * 0.6;
      else if (f.t < 0.14) y = 0.62;
      else if (f.t > 0.42) y = 0.74;
      a.sq += (y - a.sq) * Math.min(1, dt * 20);
      B.scale.set(s / Math.sqrt(a.sq), s * a.sq * 0.92, s / Math.sqrt(a.sq));
      return;
    }
    const sw = Math.sin(f.walk) * 0.6 * run,
      big = f.type === 'boss';
    a.legL.rotation.x = sw;
    a.legR.rotation.x = -sw;
    B.position.y = Math.abs(Math.cos(f.walk)) * 0.035 * run;
    B.rotation.set(0.08, 0, Math.sin(f.walk) * 0.04 * run);
    a.head.rotation.set(Math.sin(c * 1.3) * 0.06, Math.sin(c * 0.9) * 0.16, Math.sin(c * 2.1) * 0.05);
    let sx = -0.5 + sw * 0.5,
      sy = 0,
      hx = -0.55 - sw * 0.4,
      hy = 0;
    if (f.block > 0) {
      hx = -1.25;
      hy = 0.55;
    }
    const s = f.state,
      t = f.t;
    if (s === 'windup') {
      const q = ease(clamp(t / 0.5, 0, 1));
      sx = mix(-0.5, -2.9, q);
      B.rotation.x = -0.16 * q;
      B.rotation.y = -0.35 * q;
    }
    if (s === 'swing') {
      const q = ease(clamp(t / 0.14, 0, 1));
      sx = mix(-2.9, -0.35, q);
      B.rotation.x = 0.32 * q;
      B.rotation.y = 0.25 * q;
    }
    if (s === 'recover' && !big) {
      sx = -0.35;
      B.rotation.x = 0.3 * (1 - clamp(t / 0.6, 0, 1));
    }
    if (s === 'stagger') {
      B.rotation.x = -0.34 * (1 - t / SKELETON.stagger);
      sx = -1.2;
      hx = -1.2;
    }
    if (s === 'rise') {
      B.position.y = -1.2 * (1 - ease(clamp(t / SKELETON.rise, 0, 1)));
      B.rotation.z = Math.sin(t * 30) * 0.08;
    }
    if (s === 'slam') {
      const p = slamPose(f),
        q = ease(p.lift),
        z = p.fall * p.fall;
      sx = mix(mix(-0.5, -3.1, q), -0.7, z);
      hx = sx;
      B.rotation.x = mix(-0.28 * q, 0.4, z);
    }
    if (s === 'aim') {
      B.rotation.x = 0.32;
      a.legL.rotation.x = Math.sin(t * 18) * 0.5;
    }
    if (s === 'charge') B.rotation.x = 0.48;
    if (s === 'call') {
      sx = hx = -2.9;
      B.rotation.x = -0.2;
    }
    if (s === 'recover' && big) {
      sx = -0.5;
      B.rotation.x = 0.26;
    }
    if (big) {
      B.position.y *= 1.7;
    }
    a.sword.rotation.set(sx, sy, 0);
    a.shield.rotation.set(hx, hy, 0);
    if (s === 'windup' && t > 0.4 && R() < dt * 50) {
      vec.set(0, -0.46, 0.75).applyMatrix4(a.sword.matrixWorld);
      this.sparks.add(vec.x, vec.y, vec.z, 0, 0.3, 0, 0.18, 0.13, [1.9, 1.2, 0.5], 0);
    }
  }
  stepActors(dt) {
    const g = this.g,
      seen = new Set();
    for (const f of g.foes) {
      const a = this.actor(f);
      seen.add(f.id);
      a.root.visible = Math.hypot(f.x - g.hero.x, f.z - g.hero.z) < this.high * 1.3;
      if (a.root.visible) this.poseFoe(f, a, dt);
    }
    for (const [id, a] of this.actors)
      if (!seen.has(id)) {
        this.scene.remove(a.root);
        a.mat.dispose();
        this.actors.delete(id);
      }
    const b = g.boss;
    this.ring.visible = !!b && b.state === 'slam';
    if (this.ring.visible) {
      this.ring.position.set(b.ax, 0.05, b.az);
      this.ring.scale.setScalar(WARDEN.radius);
      this.ring.material.uniforms.t.value = slamPose(b).t;
    }
    let n = 0;
    const live = new Set();
    for (const p of g.drops) {
      if (p.kind === 'coin') {
        if (n < 120) {
          dummy.position.set(p.x, p.y + 0.1 + Math.sin(this.clock * 4 + p.id) * 0.03, p.z);
          dummy.rotation.set(0, this.clock * 5 + p.id, 0);
          dummy.scale.setScalar(1.15);
          dummy.updateMatrix();
          this.coins.setMatrixAt(n++, dummy.matrix);
        }
        continue;
      }
      live.add(p.id);
      let m = this.loot.get(p.id);
      if (!m) {
        m = new THREE.Mesh(p.kind === 'key' ? this.keyGeo : this.potionGeo, this.lit);
        m.castShadow = true;
        m.scale.setScalar(1.35);
        this.scene.add(m);
        this.loot.set(p.id, m);
      }
      m.position.set(p.x, p.y + 0.18 + Math.sin(this.clock * 3) * 0.06, p.z);
      m.rotation.y = this.clock * 2;
      if (R() < dt * 8)
        this.sparks.add(
          p.x + R(-0.2, 0.2),
          0.4,
          p.z + R(-0.2, 0.2),
          0,
          0.6,
          0,
          0.6,
          0.05,
          p.kind === 'key' ? [1.7, 1.2, 0.4] : [1.4, 0.4, 0.3],
          0,
        );
    }
    this.coins.count = n;
    this.coins.instanceMatrix.needsUpdate = true;
    for (const [id, m] of this.loot)
      if (!live.has(id)) {
        this.scene.remove(m);
        this.loot.delete(id);
      }
  }
  stepThings(dt) {
    for (const { d, leaves } of this.doors)
      for (const { p, side } of leaves) {
        const q = ease(d.open) * 1.5;
        p.rotation.y = (d.alongX ? (side < 0 ? -Math.PI / 2 : Math.PI / 2) : side < 0 ? 0 : Math.PI) + side * q * -1;
      }
    for (const { c, b } of this.chests) b.rotation.x = c.open ? -1.9 * ease(clamp(c.t / 0.35, 0, 1)) : 0;
    for (const { t, b } of this.traps)
      if (t.kind === 'spikes') b.position.y = mix(t.warn ? 0.1 + Math.sin(this.clock * 50) * 0.02 : 0, 0.6, t.up);
      else b.rotation.z = (t.alongX ? -1 : 1) * -(t.angle || 0) * 0.68;
  }
  stepFire(dt) {
    const h = this.g.hero,
      s = this.sparks,
      c = this.clock;
    const near = this.flames
      .map(f => ({ f, d: Math.hypot(f.x - h.x, f.z - h.z) - (f.cold ? -1.5 : 0) }))
      .sort((a, b) => a.d - b.d);
    const want = near.slice(0, LAMPS).map(q => q.f),
      free = this.lamps.filter(l => !want.includes(l.userData.of));
    for (const f of want)
      if (!this.lamps.some(l => l.userData.of === f)) {
        const l = free.find(l => l.userData.k < 0.05);
        if (l) {
          free.splice(free.indexOf(l), 1);
          l.userData.of = f;
          l.userData.k = 0;
        }
      }
    for (const l of this.lamps) {
      const u = l.userData,
        f = u.of;
      if (!f) continue;
      u.k = clamp(u.k + (want.includes(f) ? dt * 2.5 : -dt * 4), 0, 1);
      const fl = f.cold
        ? 0.94 + 0.06 * Math.sin(c * 1.7 + f.seed)
        : 0.86 + 0.1 * Math.sin(c * 9 + f.seed * 7) + 0.08 * Math.sin(c * 17.3 + f.seed * 3);
      l.position.set(f.x, f.y + (f.kind === 'brazier' ? 0.45 : f.kind === 'deep' ? 0.5 : 0.1), f.z);
      if (f.dx) l.position.x += 0.14;
      if (f.dz) l.position.z += 0.14;
      l.color.set(
        f.kind === 'moon' ? '#86aef0' : f.kind === 'rune' ? '#58c8ff' : f.kind === 'deep' ? '#4f8fe0' : 0xffffff,
      );
      if (!f.cold) l.color.copy(this.fireColor);
      const base = { torch: 13, brazier: 17, rune: 7, moon: 13, deep: 7 }[f.kind];
      l.intensity = base * fl * u.k;
      l.distance = f.kind === 'moon' ? 9 : f.cold ? 5.5 : 9.5;
    }
    const flame = (x, y, z, k, f) => {
      f.acc += dt * 46;
      while (f.acc > 1) {
        f.acc--;
        s.add(
          x + R(-0.075, 0.075) * k,
          y + R(-0.05, 0.04),
          z + R(-0.075, 0.075) * k,
          R(-0.12, 0.12),
          R(0.75, 1.5) * k,
          R(-0.12, 0.12),
          R(0.22, 0.44),
          R(0.15, 0.27) * k,
          R() < 0.3 ? [1.05, 0.62, 0.2] : [0.85, 0.3, 0.055],
          -0.4,
          true,
        );
      }
      if (R() < dt * 3.2)
        s.add(x, y + 0.15, z, R(-0.4, 0.4), R(0.8, 1.7), R(-0.4, 0.4), R(0.9, 2), 0.04, [1.7, 0.7, 0.2], 0.15);
    };
    if (this.fire) {
      this.tf ||= { acc: 0 };
      flame(this.fire.x, this.fire.y + 0.07, this.fire.z, 0.92 + h.torch * 0.08, this.tf);
    }
    for (const { f, d } of near) {
      if (d > this.high * 1.15) break;
      if (!f.cold) flame(f.x, f.y + (f.kind === 'brazier' ? 0.02 : 0), f.z, f.kind === 'brazier' ? 1.5 : 1, f);
      else if (f.kind === 'rune' && R() < dt * 9) {
        const a = R(6.28);
        s.add(
          f.x + Math.cos(a) * 0.45,
          R(0.3, 1.2),
          f.z + Math.sin(a) * 0.45,
          0,
          R(0.3, 0.7),
          0,
          R(0.8, 1.4),
          0.05,
          [0.35, 0.95, 1.6],
          -0.1,
        );
      } else if (f.kind === 'moon' && R() < dt * 10)
        s.add(
          f.x + R(-1.4, 1.4),
          R(0.2, 2.6),
          f.z + R(-1.4, 1.4),
          R(-0.06, 0.06),
          -0.06,
          R(-0.06, 0.06),
          R(1.5, 3),
          0.028,
          [0.35, 0.48, 0.75],
          0,
        );
    }
    if (this.fire && R() < dt * 16) {
      const a = R(6.28),
        q = R(0.5, 3);
      s.add(
        this.fire.x + Math.cos(a) * q,
        R(0.3, 2),
        this.fire.z + Math.sin(a) * q,
        R(-0.1, 0.1),
        R(-0.03, 0.08),
        R(-0.1, 0.1),
        R(1, 2.4),
        0.026,
        [0.75, 0.5, 0.28],
        0,
      );
    }
    if (this.level.theme === 3 && R() < dt * 14)
      s.add(
        h.x + R(-7, 7),
        R(0.1, 0.6),
        h.z + R(-7, 7),
        R(-0.2, 0.2),
        R(0.5, 1.1),
        R(-0.2, 0.2),
        R(1, 2.4),
        0.04,
        [1.6, 0.55, 0.15],
        0.1,
      );
  }

  frame(dt) {
    const g = this.g;
    this.clock += dt;
    if (!this.level) this.build();
    for (const e of g.events) this.handle(e);
    const still = g.freeze > 0 && g.mode === 'play' ? 0.15 : 1;
    this.poseHero(dt * still);
    this.stepActors(dt * still);
    this.stepThings(dt);
    this.stepWalls(dt);
    this.stepFire(dt);
    this.sparks.step(dt * (still < 1 ? 0.4 : 1));
    this.smoke.step(dt);
    this.bits.step(dt * still, g);
    this.water.userData.time.value = this.clock;
    const h = g.hero,
      room = g.level.rooms[g.level.roomOf[g.level.i(Math.floor(h.x), Math.floor(h.z))]],
      k = 1 - Math.exp(-dt * 5.5),
      pull = room ? 0.24 : 0;
    this.pull = mix(this.pull || 0, pull, 1 - Math.exp(-dt * 2));
    if (room) this.mid = room;
    const tx = mix(h.x, this.mid ? this.mid.cx : h.x, this.pull),
      tz = mix(h.z, this.mid ? this.mid.cz : h.z, this.pull);
    this.look.x += (tx - this.look.x) * k;
    this.look.z += (tz - this.look.z) * k;
    this.shake = Math.max(0, this.shake - dt * (1.1 + this.shake * 3));
    // The camera moves on whole texels and the finish slides the rest, so the pixels do not swim.
    const cp = Math.cos(PITCH),
      sp = Math.sin(PITCH),
      c = this.cam,
      q = this.calm.matches ? 0 : this.shake * this.shake * 1.6,
      ox = this.look.x + R(-q, q),
      oz = this.look.z + R(-q, q),
      texel = this.high / this.post.uniforms.res.value.y,
      [right, flat] = toScreen(ox, oz),
      up = flat + 0.55 * cp,
      sr = Math.round(right / texel) * texel,
      su = Math.round(up / texel) * texel;
    c.position.set(ox + Math.sin(YAW) * cp * 32, 0.55 + sp * 32, oz + Math.cos(YAW) * cp * 32);
    c.rotation.set(0, 0, 0);
    c.lookAt(ox, 0.55, oz);
    c.translateX(sr - right);
    c.translateY(su - up);
    c.updateMatrixWorld();
    this.post.uniforms.shift.value.set((right - sr) / (this.cam.right * 2), (up - su) / this.high);
    vec.set(h.x, 0.7, h.z).project(c);
    this.feet = vec.clone();
    const u = this.post.uniforms;
    u.focus.value = mix(u.focus.value, clamp(vec.y * 0.5 + 0.5, 0.42, 0.58), 0.1);
    u.time.value = this.clock;
    this.wounds = Math.max(0, this.wounds - dt * 2.4);
    u.hurt.value = this.wounds;
    u.fade.value =
      g.mode === 'stairs'
        ? clamp(1 - g.fade / 0.8, 0, 1)
        : g.mode === 'dead'
          ? clamp(1.25 - g.card * 0.22, 0.4, 1)
          : Math.min(1, u.fade.value + dt * 1.6);
    if (g.mode === 'play' && g.time < 0.05) u.fade.value = 0.05;
    this.r.info.reset();
    this.r.setRenderTarget(this.target);
    this.r.render(this.scene, c);
    this.r.setRenderTarget(null);
    this.r.render(this.final, this.flat);
  }
}

// Camera-facing square sparks, flames, dust and smoke in one draw call.
class Sparks {
  constructor(scene, max, glow) {
    this.max = max;
    this.p = [];
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('at', this.at);
    g.setAttribute('col', this.col);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader:
          'attribute vec4 at,col; varying vec4 c; varying vec2 q; void main(){ c=col; q=position.xy*2.; vec4 p=viewMatrix*vec4(at.xyz,1.); p.xy+=position.xy*at.w; gl_Position=projectionMatrix*p; }',
        fragmentShader: glow
          ? 'varying vec4 c; varying vec2 q; void main(){ float d=max(abs(q.x),abs(q.y))*.45+length(q)*.55; if(d>1.)discard; gl_FragColor=vec4(c.rgb*c.a*(1.-d*.6),1.); }'
          : 'varying vec4 c; varying vec2 q; void main(){ float d=length(q); if(d>1.)discard; gl_FragColor=vec4(c.rgb,c.a*(1.-d*.6)*.5); }',
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 5;
    scene.add(m);
  }
  add(x, y, z, vx, vy, vz, life, size, c, g = 0, shrink = false) {
    if (this.p.length >= this.max) return;
    this.p.push({ x, y, z, vx, vy, vz, t: 0, life, size, c, g, shrink });
  }
  burst(x, y, z, n, o) {
    for (let i = 0; i < n; i++) {
      const a = R(6.28),
        v = R(0.3, 1) * o.v,
        k = o.nx !== undefined ? 0.7 : 0;
      this.add(
        x,
        y,
        z,
        Math.cos(a) * v * (1 - k * 0.5) + (o.nx || 0) * v * k,
        R(0.3, 1) * v * 0.6 + (o.up || 0),
        Math.sin(a) * v * (1 - k * 0.5) + (o.nz || 0) * v * k,
        o.life * R(0.5, 1.2),
        o.size * R(0.7, 1.4),
        o.c,
        o.up ? 0.25 : 1,
      );
    }
  }
  step(dt) {
    const A = this.at.array,
      C = this.col.array;
    let n = 0;
    this.p = this.p.filter(p => (p.t += dt) < p.life);
    for (const p of this.p) {
      p.vy -= p.g * 9 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.03 && p.g > 0) {
        p.y = 0.03;
        p.vy *= -0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      const q = 1 - p.t / p.life,
        i = n * 4;
      A[i] = p.x;
      A[i + 1] = p.y;
      A[i + 2] = p.z;
      A[i + 3] = p.size * (p.shrink ? 0.25 + q * 0.85 : 1);
      C[i] = p.c[0];
      C[i + 1] = p.c[1];
      C[i + 2] = p.c[2];
      C[i + 3] = Math.min(1, q * 2);
      n++;
    }
    this.geo.instanceCount = n;
    this.at.needsUpdate = this.col.needsUpdate = true;
  }
}
// Bones, fur and goo that stay on the floor for a while.
class Bits {
  constructor(scene, mat) {
    this.n = 320;
    this.list = [];
    this.m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), this.n);
    this.m.frustumCulled = false;
    this.m.receiveShadow = true;
    this.m.castShadow = true;
    for (let i = 0; i < this.n; i++) this.m.setColorAt(i, new THREE.Color(1, 1, 1));
    scene.add(this.m);
    this.marks = [];
    this.s = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.62, depthWrite: false }),
      90,
    );
    this.s.frustumCulled = false;
    this.s.receiveShadow = true;
    for (let i = 0; i < 90; i++) this.s.setColorAt(i, new THREE.Color(1, 1, 1));
    scene.add(this.s);
  }
  clear() {
    this.list = [];
    this.marks = [];
  }
  burst(x, y, z, n, kind, nx = 0, nz = 0, k = 1) {
    const c = {
      bone: ['#ddd3b8', '#b9ae92'],
      fur: ['#6d5a4e', '#7c2f28'],
      goo: ['#86a860', '#5f7d43'],
      stone: ['#7f828a', '#5c5f67'],
    }[kind];
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.n) this.list.shift();
      const a = R(6.28),
        v = R(0.6, 2.8) * k,
        long = kind === 'bone' && R() < 0.6;
      this.list.push({
        x,
        y,
        z,
        vx: Math.cos(a) * v + nx * 2.2 * k,
        vy: R(1.5, 4.4) * k ** 0.5,
        vz: Math.sin(a) * v + nz * 2.2 * k,
        rx: R(6),
        ry: R(6),
        w: R(-12, 12),
        sx: long ? R(0.18, 0.32) : R(0.06, 0.13),
        sy: long ? 0.05 : R(0.05, 0.1),
        sz: long ? 0.05 : R(0.06, 0.13),
        c: new THREE.Color(c[R() < 0.7 ? 0 : 1]),
        t: 0,
        life: R(16, 26),
      });
    }
  }
  stain(x, z, kind, r) {
    if (this.marks.length >= 88) this.marks.splice(0, 3);
    const c = { bone: '#3a362f', fur: '#4a1a18', goo: '#4f6c36' }[kind];
    for (let i = 0; i < 3; i++)
      this.marks.push({
        x: x + (i ? R(-r, r) * 0.8 : 0),
        z: z + (i ? R(-r, r) * 0.8 : 0),
        r: i ? r * R(0.25, 0.5) : r,
        c: new THREE.Color(c),
        t: 0,
        a: R(6),
      });
  }
  step(dt, g) {
    let n = 0;
    this.list = this.list.filter(b => (b.t += dt) < b.life);
    for (const b of this.list) {
      if (!b.rest) {
        b.vy -= 14 * dt;
        const x = b.x + b.vx * dt,
          z = b.z + b.vz * dt;
        if (g.level.get(Math.floor(x), Math.floor(b.z)) === FLOOR) b.x = x;
        else b.vx *= -0.4;
        if (g.level.get(Math.floor(b.x), Math.floor(z)) === FLOOR) b.z = z;
        else b.vz *= -0.4;
        b.y += b.vy * dt;
        b.rx += b.w * dt;
        if (b.y < 0.05) {
          b.y = 0.05;
          b.vy *= -0.35;
          b.vx *= 0.6;
          b.vz *= 0.6;
          b.w *= 0.5;
          if (Math.abs(b.vy) < 0.5) {
            b.rest = true;
            b.rx = 0;
            b.c.multiplyScalar(0.55);
          }
        }
      }
      const q = Math.min(1, (b.life - b.t) / 2);
      dummy.position.set(b.x, b.y - (1 - q) * 0.1, b.z);
      dummy.rotation.set(b.rx, b.ry, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      this.m.setMatrixAt(n, dummy.matrix);
      this.m.setColorAt(n++, b.c);
    }
    this.m.count = n;
    this.m.instanceMatrix.needsUpdate = true;
    this.m.instanceColor.needsUpdate = true;
    n = 0;
    this.marks = this.marks.filter(m => (m.t += dt) < 30);
    for (const m of this.marks) {
      const k = Math.min(1, m.t * 6) * Math.min(1, (30 - m.t) / 4) * m.r;
      dummy.position.set(m.x, 0.02 + n * 0.0002, m.z);
      dummy.rotation.set(0, m.a, 0);
      dummy.scale.set(k, 1, k * 0.8);
      dummy.updateMatrix();
      this.s.setMatrixAt(n, dummy.matrix);
      this.s.setColorAt(n++, m.c);
    }
    this.s.count = n;
    this.s.instanceMatrix.needsUpdate = true;
    this.s.instanceColor.needsUpdate = true;
  }
}
