// Everything is modelled in code: blocks, props, the hero and the monsters.
import * as THREE from 'three';
const C = new THREE.Color(),
  M4 = new THREE.Matrix4(),
  E3 = new THREE.Euler(),
  Q = new THREE.Quaternion(),
  V = new THREE.Vector3(),
  S = new THREE.Vector3();
const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const BASE = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.IcosahedronGeometry(0.5, 1),
  lump: new THREE.IcosahedronGeometry(0.5, 0),
  tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  drum: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: new THREE.ConeGeometry(0.5, 1, 7),
  taper: new THREE.CylinderGeometry(0.32, 0.5, 1, 6),
  ring: new THREE.TorusGeometry(0.5, 0.07, 5, 14),
  dome: new THREE.SphereGeometry(0.5, 12, 7, 0, 6.2832, 0, 1.5708),
};
for (const k in BASE) BASE[k] = BASE[k].index ? BASE[k].toNonIndexed() : BASE[k];

// Collects simple solids into one flat-shaded, vertex-coloured mesh.
export class Kit {
  constructor() {
    this.p = [];
    this.c = [];
    this.u = [];
    this.uo = 0;
  }
  add(shape, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0, o = {}) {
    const g = BASE[shape].attributes.position;
    M4.compose(V.set(x, y, z), Q.setFromEuler(E3.set(rx, ry, rz)), S.set(sx, sy, sz));
    if (o.parent) M4.premultiply(o.parent);
    C.set(color);
    const wob = o.rough || 0,
      tone = o.tone || 0,
      t = 1 + (hash(x, y * 3, z) - 0.5) * tone,
      off = o.uv ?? hash(x + 3, y, z) * 9;
    for (let i = 0; i < g.count; i++) {
      V.fromBufferAttribute(g, i);
      if (o.pinch && V.y > 0) {
        V.x *= o.pinch;
        V.z *= o.pinch;
      }
      V.applyMatrix4(M4);
      if (wob) {
        const a = Math.round(V.x * 50),
          b = Math.round(V.y * 50),
          c = Math.round(V.z * 50);
        V.x += (hash(a, b, c) - 0.5) * wob;
        V.y += (hash(b, c, a) - 0.5) * wob;
        V.z += (hash(c, a, b) - 0.5) * wob;
      }
      this.p.push(V.x, V.y, V.z);
      const s = o.shade ? o.shade(V) : 1;
      this.c.push(C.r * t * s, C.g * t * s, C.b * t * s);
      this.u.push(off);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(),
      n = this.p.length / 3,
      uv = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    const N = g.attributes.normal.array;
    for (let i = 0; i < n; i++) {
      const a = Math.abs(N[i * 3]),
        b = Math.abs(N[i * 3 + 1]),
        c = Math.abs(N[i * 3 + 2]),
        x = this.p[i * 3],
        y = this.p[i * 3 + 1],
        z = this.p[i * 3 + 2],
        o = this.u[i];
      uv[i * 2] = (a > b && a > c ? z : x) * 0.8 + o;
      uv[i * 2 + 1] = (b >= a && b >= c ? z : y) * 0.8 + o * 0.37;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.p = this.c = this.u = null;
    return g;
  }
}

function canvas(n, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  draw(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  return t;
}
export function textures() {
  const stone = canvas(128, (c, n) => {
    const d = c.createImageData(n, n);
    const noise = (x, y, f) => {
      const a = Math.floor(x * f),
        b = Math.floor(y * f),
        u = x * f - a,
        v = y * f - b,
        w = (i, j) => hash(((i % f) + f) % f, ((j % f) + f) % f, f),
        s = t => t * t * (3 - 2 * t);
      return (
        (w(a, b) * (1 - s(u)) + w(a + 1, b) * s(u)) * (1 - s(v)) +
        (w(a, b + 1) * (1 - s(u)) + w(a + 1, b + 1) * s(u)) * s(v)
      );
    };
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n,
          v = y / n,
          a = noise(u, v, 5) * 0.45 + noise(u, v, 14) * 0.33 + noise(u, v, 40) * 0.3,
          k = 150 + a * 95 - (hash(x, y, 2) > 0.965 ? 60 : 0),
          i = (y * n + x) * 4;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = k;
        d.data[i + 3] = 255;
      }
    c.putImageData(d, 0, 0);
    c.lineWidth = 1;
    for (let k = 0; k < 9; k++) {
      let x = hash(k, 1, 7) * n,
        y = hash(k, 2, 7) * n,
        a = hash(k, 3, 7) * 6.28;
      c.strokeStyle = k % 3 ? 'rgba(20,20,26,.55)' : 'rgba(255,255,255,.25)';
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 8; j++) {
        a += (hash(k, j, 9) - 0.5) * 1.5;
        x += Math.cos(a) * 5;
        y += Math.sin(a) * 5;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  const web = canvas(64, (c, n) => {
    c.strokeStyle = 'rgba(205,215,225,.75)';
    c.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      const a = ((k / 5) * Math.PI) / 2;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * n, Math.sin(a) * n);
      c.stroke();
    }
    for (let r = 12; r < n; r += 11) {
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = ((k / 5) * Math.PI) / 2,
          q = r * (k % 2 ? 0.9 : 1);
        c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      c.stroke();
    }
  });
  return { stone, web };
}

export const LOOK = [
  {
    floor: '#8d929c',
    wall: '#8b8d97',
    moss: '#5d6c48',
    cloth: '#7a2b26',
    fire: '#ff9a45',
    sky: '#7f96c4',
    ground: '#3a4157',
    ambient: 1.0,
    wet: '#1b2732',
  },
  {
    floor: '#70858c',
    wall: '#73858c',
    moss: '#48694f',
    cloth: '#2f5560',
    fire: '#ffa552',
    sky: '#6f9fc0',
    ground: '#27414d',
    ambient: 0.9,
    wet: '#16303a',
  },
  {
    floor: '#a09a90',
    wall: '#918b86',
    moss: '#6c6b55',
    cloth: '#4c3458',
    fire: '#ffb066',
    sky: '#8a8fc4',
    ground: '#35324c',
    ambient: 0.8,
    wet: '#241d27',
  },
  {
    floor: '#7f7d80',
    wall: '#7a767a',
    moss: '#5b4a42',
    cloth: '#7d4a2c',
    fire: '#ff9440',
    sky: '#7a83a8',
    ground: '#40282a',
    ambient: 0.74,
    wet: '#2b1713',
  },
];

export function wallBlocks(look) {
  return [0, 1, 2].map(v => {
    const k = new Kit();
    k.add('box', 0.5, 1.2, 0.5, 0.9, 2.4, 0.9, '#2b2d34');
    for (let c = 0; c < 5; c++)
      for (let b = 0; b < 2; b++) {
        const a = (c + v) % 2,
          y = c * 0.5 + 0.25,
          q = (b + 0.5) * 0.5;
        const o = { rough: 0.055, tone: 0.42, uv: hash(c, b, v) * 7 };
        k.add('box', a ? q : 0.5, y, a ? 0.5 : q, a ? 0.475 : 0.985, 0.47, a ? 0.985 : 0.475, look.wall, 0, 0, 0, o);
      }
    return k.build();
  });
}
const wood = '#8b7558',
  dark = '#50443a',
  iron = '#5f646e',
  bone = '#d8cfb4';
export const PROPS = {
  crate(k, p) {
    const s = 0.68 + p.seed * 0.14,
      P = at(p);
    k.add('box', 0, s / 2, 0, s, s, s, wood, 0, 0, 0, { parent: P, tone: 0.2, rough: 0.02 });
    for (const y of [0.06, s - 0.06])
      for (const a of [-1, 1]) {
        k.add('box', 0, y, (a * s) / 2, s + 0.06, 0.1, 0.06, dark, 0, 0, 0, { parent: P });
        k.add('box', (a * s) / 2, y, 0, 0.06, 0.1, s + 0.06, dark, 0, 0, 0, { parent: P });
      }
    k.add('box', 0, s / 2, s / 2 + 0.01, 0.09, s * 1.15, 0.05, dark, 0, 0, 0.7, { parent: P });
    k.add('box', s / 2 + 0.01, s / 2, 0, 0.05, s * 1.15, 0.09, dark, 0.7, 0, 0, { parent: P });
    if (p.seed > 0.6)
      k.add('box', 0.04, s + 0.2, 0.03, 0.42, 0.4, 0.42, '#7c684e', 0, 0.5, 0, { parent: P, tone: 0.3, rough: 0.02 });
  },
  barrel(k, p) {
    const P = at(p);
    k.add('drum', 0, 0.22, 0, 0.6, 0.44, 0.6, wood, 0, 0, 0, { parent: P, pinch: 1.16, tone: 0.2 });
    k.add('drum', 0, 0.62, 0, 0.7, 0.4, 0.7, '#7f6a50', 0, 0, 0, { parent: P, pinch: 0.86 });
    for (const y of [0.14, 0.44, 0.74])
      k.add('drum', 0, y, 0, y === 0.44 ? 0.74 : 0.68, 0.07, y === 0.44 ? 0.74 : 0.68, iron, 0, 0, 0, { parent: P });
    k.add('drum', 0, 0.83, 0, 0.5, 0.03, 0.5, dark, 0, 0, 0, { parent: P });
  },
  pillar(k, p, look) {
    k.add('box', p.x, 0.14, p.z, 0.98, 0.28, 0.98, look.wall, 0, 0, 0, { rough: 0.05, tone: 0.2 });
    for (let n = 0; n < 4; n++)
      k.add('tube', p.x, 0.5 + n * 0.48, p.z, 0.68, 0.46, 0.68, look.wall, 0, n * 0.4, 0, { rough: 0.05, tone: 0.35 });
    k.add('box', p.x, 2.34, p.z, 0.92, 0.26, 0.92, look.wall, 0, 0, 0, { rough: 0.05, tone: 0.2 });
  },
  rubble(k, p, look) {
    for (let n = 0; n < 9; n++) {
      const a = hash(p.x, n, p.z) * 6.28,
        d = hash(n, p.z, p.x) * 0.42,
        s = 0.14 + hash(n, 4, p.x) * 0.3;
      k.add('lump', p.x + Math.cos(a) * d, s * 0.32, p.z + Math.sin(a) * d, s * 1.3, s, s, look.wall, a, a * 2, 0, {
        tone: 0.4,
        rough: 0.04,
      });
    }
  },
  pebbles(k, p, look) {
    for (let n = 0; n < 5; n++) {
      const a = n * 2.4 + p.seed * 6,
        s = 0.05 + hash(n, p.x, 1) * 0.09;
      k.add('lump', p.x + Math.cos(a) * 0.25, s * 0.4, p.z + Math.sin(a) * 0.25, s, s, s, look.floor, a, a, 0, {
        tone: 0.4,
      });
    }
  },
  bones(k, p) {
    for (let n = 0; n < (p.soft ? 3 : 8); n++) {
      const a = n * 1.9 + p.seed * 6,
        d = 0.1 + 0.28 * hash(n, p.x, p.z);
      k.add(
        'box',
        p.x + Math.cos(a) * d,
        0.04 + (p.soft ? 0 : n * 0.02),
        p.z + Math.sin(a) * d,
        0.3,
        0.05,
        0.05,
        bone,
        0,
        a * 2,
        0,
        { tone: 0.25 },
      );
    }
    if (p.seed > 0.5 || !p.soft) skull(k, p.x, 0.1, p.z, 0.19, p.rot);
  },
  skulls(k, p) {
    for (let n = 0; n < 9; n++) {
      const r = n < 5 ? 0.24 : n < 8 ? 0.14 : 0,
        a = n * 1.256 + (n < 5 ? 0 : 0.6);
      skull(k, p.x + Math.cos(a) * r, 0.12 + (n < 5 ? 0 : n < 8 ? 0.19 : 0.36), p.z + Math.sin(a) * r, 0.23, a);
    }
  },
  sarcophagus(k, p, look) {
    k.add('box', p.x, 0.24, p.z, 0.86, 0.48, 0.92, look.wall, 0, 0, 0, { rough: 0.03, tone: 0.2 });
    k.add('box', p.x, 0.54, p.z, 0.96, 0.14, 0.99, look.floor, 0, p.seed * 0.24 - 0.1, 0, { rough: 0.03 });
    k.add('box', p.x, 0.64, p.z, 0.2, 0.09, 0.62, look.wall, 0, p.seed * 0.24 - 0.1, 0);
    k.add('box', p.x, 0.64, p.z - 0.1, 0.5, 0.09, 0.16, look.wall, 0, p.seed * 0.24 - 0.1, 0);
  },
  anvil(k, p) {
    k.add('drum', p.x, 0.2, p.z, 0.62, 0.4, 0.62, dark, 0, 0, 0, { tone: 0.2 });
    const P = at(p);
    k.add('box', 0, 0.46, 0, 0.26, 0.16, 0.22, iron, 0, 0, 0, { parent: P });
    k.add('box', 0, 0.62, 0, 0.62, 0.18, 0.28, iron, 0, 0, 0, { parent: P });
    k.add('cone', 0.42, 0.63, 0, 0.2, 0.3, 0.2, iron, 0, 0, -1.57, { parent: P });
    k.add('box', -0.1, 0.76, 0.05, 0.1, 0.09, 0.42, '#8b8f97', 0, 0.5, 0, { parent: P });
  },
  coal(k, p) {
    for (let n = 0; n < 12; n++) {
      const a = n * 2.4,
        d = 0.4 * Math.sqrt(n / 12);
      k.add(
        'lump',
        p.x + Math.cos(a) * d,
        0.2 - d * 0.3,
        p.z + Math.sin(a) * d,
        0.26,
        0.24,
        0.26,
        n % 4 ? '#2e2c30' : '#7c3216',
        a,
        a,
        0,
        { tone: 0.4 },
      );
    }
  },
  brazier(k, p) {
    for (let n = 0; n < 3; n++) {
      const a = n * 2.094 + 0.4;
      k.add(
        'box',
        p.x + Math.cos(a) * 0.2,
        0.36,
        p.z + Math.sin(a) * 0.2,
        0.07,
        0.78,
        0.07,
        iron,
        Math.sin(a) * -0.3,
        0,
        Math.cos(a) * 0.3,
      );
    }
    k.add('drum', p.x, 0.78, p.z, 0.5, 0.24, 0.5, iron, 0, 0, 0, { pinch: 1.4 });
    k.add('drum', p.x, 0.9, p.z, 0.56, 0.05, 0.56, '#e8792a', 0, 0, 0, {});
    for (let n = 0; n < 6; n++)
      k.add(
        'lump',
        p.x + Math.cos(n) * 0.16,
        0.93,
        p.z + Math.sin(n) * 0.16,
        0.15,
        0.12,
        0.15,
        n % 2 ? '#ffae4a' : '#3b2a25',
        n,
        n,
        0,
      );
  },
  bars(k, p) {
    for (let n = 0; n < 5; n++)
      k.add('tube', p.x - 0.4 + n * 0.2, 0.95, p.z, 0.065, 1.9, 0.065, iron, 0, 0, 0, { tone: 0.2 });
    for (const y of [0.3, 1.1, 1.82]) k.add('box', p.x, y, p.z, 1, 0.07, 0.1, iron, 0, 0, 0);
  },
  shrine(k, p, look) {
    k.add('box', p.x, 0.12, p.z, 0.98, 0.24, 0.98, look.floor, 0, 0, 0, { rough: 0.03 });
    k.add('box', p.x, 0.5, p.z, 0.56, 0.6, 0.56, look.wall, 0, 0, 0, { rough: 0.03 });
    k.add('box', p.x, 0.84, p.z, 0.8, 0.12, 0.8, look.floor, 0, 0, 0, { rough: 0.03 });
    k.add('taper', p.x, 1.28, p.z, 0.34, 0.78, 0.34, '#6f7c92', 0, 0.5, 0, { rough: 0.03 });
    k.add('box', p.x, 1.3, p.z, 0.16, 0.34, 0.4, '#9fdcff', 0, 0.6, 0);
  },
  banner(k, p, look) {
    const P = at({ x: p.x + p.dx * 0.02, z: p.z + p.dz * 0.02, rot: p.dx ? Math.PI / 2 : 0 });
    k.add('box', 0, 2.12, 0.05, 0.74, 0.06, 0.06, dark, 0, 0, 0, { parent: P });
    for (let n = 0; n < 5; n++)
      k.add('box', 0, 1.96 - n * 0.24, 0.05 + Math.sin(n) * 0.012, 0.6, 0.245, 0.025, look.cloth, 0, 0, 0, {
        parent: P,
        tone: 0.25,
      });
    k.add('box', 0, 1.62, 0.08, 0.22, 0.22, 0.02, '#b08d4a', 0, 0, 0.785, { parent: P });
    for (const a of [-0.2, 0, 0.2])
      k.add('box', a, 0.84 - (a ? 0 : 0.06), 0.05, 0.18, 0.2, 0.025, look.cloth, 0, 0, 0.1 * Math.sign(a), {
        parent: P,
      });
  },
  chain(k, p) {
    for (let n = 0; n < 9; n++)
      k.add(
        'ring',
        p.x + p.dx * 0.08,
        2.2 - n * 0.15,
        p.z + p.dz * 0.08,
        0.13,
        0.18,
        0.2,
        iron,
        0,
        n % 2 ? 1.57 : 0,
        0,
      );
  },
};
function at(p) {
  return new THREE.Matrix4().makeRotationY(p.rot || 0).setPosition(p.x, 0, p.z);
}
function skull(k, x, y, z, s, a) {
  const P = at({ x, z, rot: a });
  k.add('ball', 0, y, 0, s, s * 0.95, s * 1.1, bone, 0, 0, 0, { parent: P });
  k.add('box', 0, y - s * 0.42, s * 0.25, s * 0.55, s * 0.35, s * 0.5, bone, 0, 0, 0, { parent: P });
  for (const e of [-1, 1])
    k.add('box', e * s * 0.22, y, s * 0.48, s * 0.24, s * 0.26, s * 0.14, '#17130f', 0, 0, 0, { parent: P });
}
export function sconce(l) {
  const k = new Kit(),
    P = at({ x: l.x, z: l.z, rot: Math.atan2(l.dx, l.dz) });
  k.add('box', 0, 1.18, 0.05, 0.2, 0.3, 0.1, iron, 0, 0, 0, { parent: P });
  k.add('box', 0, 1.24, 0.17, 0.08, 0.07, 0.24, iron, 0, 0, 0, { parent: P });
  k.add('tube', 0, 1.33, 0.26, 0.1, 0.46, 0.1, wood, 0.22, 0, 0, { parent: P });
  k.add('drum', 0, 1.53, 0.31, 0.17, 0.12, 0.17, iron, 0.22, 0, 0, { parent: P });
  k.add('ball', 0, 1.6, 0.32, 0.13, 0.1, 0.13, '#ffb45c', 0, 0, 0, { parent: P });
  return k;
}
export function chestParts() {
  const a = new Kit(),
    b = new Kit();
  a.add('box', 0, 0.2, 0, 0.74, 0.4, 0.5, wood, 0, 0, 0, { tone: 0.2 });
  for (const x of [-0.33, 0, 0.33]) a.add('box', x, 0.2, 0, 0.08, 0.42, 0.54, '#9a7a3c');
  a.add('box', 0, 0.385, 0, 0.62, 0.05, 0.38, '#1a120c');
  b.add('tube', 0, 0.02, 0.25, 0.5, 0.74, 0.5, wood, 0, 0, 1.5708, { tone: 0.15 });
  for (const x of [-0.33, 0, 0.33]) b.add('tube', x, 0.02, 0.25, 0.55, 0.08, 0.55, '#9a7a3c', 0, 0, 1.5708);
  b.add('box', 0, 0.0, 0.53, 0.14, 0.16, 0.06, '#d9b45a');
  return [a.build(), b.build()];
}
export function doorPanel(locked) {
  const k = new Kit(),
    w = locked ? '#5e5146' : wood;
  for (let n = 0; n < 4; n++)
    k.add('box', 0.125 + n * 0.245, 0.92, 0, 0.235, 1.84, 0.12, w, 0, 0, 0, { tone: 0.4, rough: 0.015 });
  for (const y of [0.35, 1.45]) k.add('box', 0.5, y, 0, 0.98, 0.12, 0.17, iron);
  k.add('ring', 0.82, 0.9, 0.09, 0.18, 0.18, 0.2, '#b8975a');
  k.add('ring', 0.82, 0.9, -0.09, 0.18, 0.18, 0.2, '#b8975a');
  if (locked) {
    k.add('box', 0.9, 0.92, 0, 0.26, 0.34, 0.24, '#c79a3e');
    k.add('box', 0.9, 0.9, 0, 0.07, 0.14, 0.27, '#1c140c');
  }
  return k.build();
}
export function doorFrame(d, look) {
  const k = new Kit();
  for (const s of [-1.06, 1.06])
    k.add('box', d.x + (d.alongX ? 0 : s), 1.05, d.z + (d.alongX ? s : 0), 0.34, 2.1, 0.34, look.wall, 0, 0, 0, {
      rough: 0.04,
      tone: 0.2,
    });
  return k;
}
export function spikePlate() {
  const a = new Kit(),
    b = new Kit();
  a.add('box', 0, 0.012, 0, 0.94, 0.05, 0.94, '#4c5059', 0, 0, 0, { tone: 0.1 });
  for (let x = 0; x < 3; x++)
    for (let z = 0; z < 3; z++) {
      a.add('drum', (x - 1) * 0.28, 0.035, (z - 1) * 0.28, 0.15, 0.03, 0.15, '#121318');
      b.add('cone', (x - 1) * 0.28, -0.3, (z - 1) * 0.28, 0.12, 0.62, 0.12, '#b9c0ca');
    }
  return [a.build(), b.build()];
}
export function blade() {
  const k = new Kit();
  k.add('box', 0, -1.3, 0, 0.07, 2.0, 0.07, iron);
  k.add('drum', 0, -2.35, 0, 0.84, 0.05, 0.84, '#aab2bd', 1.5708, 0, 0, {});
  k.add('drum', 0, -2.35, 0, 0.3, 0.1, 0.3, iron, 1.5708, 0, 0);
  return k.build();
}
export function keyMesh() {
  const k = new Kit();
  k.add('ring', 0, 0.22, 0, 0.26, 0.26, 0.5, '#f0c35a');
  k.add('box', 0, 0, 0, 0.06, 0.34, 0.06, '#f0c35a');
  k.add('box', 0.07, -0.12, 0, 0.12, 0.06, 0.06, '#f0c35a');
  k.add('box', 0.06, -0.02, 0, 0.1, 0.05, 0.06, '#f0c35a');
  return k.build();
}
export function potionMesh() {
  const k = new Kit();
  k.add('ball', 0, 0.14, 0, 0.27, 0.26, 0.27, '#c8403a');
  k.add('tube', 0, 0.3, 0, 0.1, 0.14, 0.1, '#d8e2e6');
  k.add('tube', 0, 0.39, 0, 0.12, 0.07, 0.12, '#7b5a38');
  return k.build();
}

// --- living things: groups of limbs that the animator turns ---------------
// Each kind is modelled once; every later monster shares its geometry.
const shapes = new Map();
let maker = '',
  part = 0;
const kind = name => {
  maker = name;
  part = 0;
};
const limb = (draw, mat, x = 0, y = 0, z = 0) => {
  const id = maker + part++;
  if (!shapes.has(id)) {
    const k = new Kit();
    draw(k);
    shapes.set(id, k.build());
  }
  const m = new THREE.Mesh(shapes.get(id), mat);
  m.castShadow = true;
  m.position.set(x, y, z);
  return m;
};
const glow = (color, size, ...at) => {
  const g = new THREE.Group(),
    m = new THREE.MeshBasicMaterial({ color });
  for (const [x, y, z] of at) {
    const e = new THREE.Mesh(BASE.box, m);
    e.scale.setScalar(size);
    e.position.set(x, y, z);
    g.add(e);
  }
  return g;
};
export function makeHero(mat) {
  kind('hero');
  const root = new THREE.Group(),
    body = new THREE.Group(),
    steel = '#a3acb8',
    mail = '#6d7683',
    leather = '#6d4a30',
    red = '#8e3a2c';
  root.add(body);
  const leg = x =>
      limb(
        k => {
          k.add('box', 0, -0.16, 0, 0.15, 0.34, 0.17, '#4f4438');
          k.add('box', 0, -0.38, 0.015, 0.16, 0.2, 0.19, leather);
          k.add('box', 0, -0.48, 0.05, 0.17, 0.09, 0.28, '#3b2a1e');
          k.add('box', 0, -0.27, 0.08, 0.14, 0.12, 0.05, steel);
        },
        mat,
        x,
        0.53,
        0,
      ),
    legL = leg(-0.11),
    legR = leg(0.11);
  const torso = limb(
    k => {
      k.add('box', 0, 0.07, 0, 0.36, 0.16, 0.25, leather);
      k.add('taper', 0, 0.3, 0, 0.5, 0.42, 0.34, mail, Math.PI, 0.52, 0);
      k.add('box', 0, 0.33, 0.1, 0.32, 0.3, 0.16, steel, -0.08);
      k.add('box', 0, 0.33, 0.19, 0.04, 0.28, 0.03, '#d5dce4');
      k.add('box', 0, 0.08, 0.13, 0.1, 0.09, 0.04, '#d9b45a');
      k.add('box', 0, -0.06, 0.11, 0.28, 0.2, 0.05, red);
      k.add('box', 0, -0.06, -0.11, 0.3, 0.2, 0.05, red);
      for (const s of [-1, 1]) {
        k.add('ball', s * 0.25, 0.49, 0, 0.24, 0.2, 0.28, steel);
        k.add('box', s * 0.27, 0.41, 0, 0.17, 0.05, 0.25, '#767f8c');
      }
      k.add('drum', 0, 0.56, -0.01, 0.4, 0.1, 0.34, red);
    },
    mat,
    0,
    0.53,
    0,
  );
  const head = limb(
    k => {
      k.add('ball', 0, 0.15, -0.02, 0.37, 0.4, 0.4, red);
      k.add('cone', 0, 0.29, -0.12, 0.27, 0.3, 0.27, red, -0.9);
      k.add('box', 0, 0.12, 0.13, 0.22, 0.23, 0.12, '#2a1712');
      k.add('box', 0, 0.1, 0.155, 0.16, 0.17, 0.1, '#e0ab82');
      k.add('box', 0, 0.04, 0.2, 0.14, 0.07, 0.05, '#6a4028');
      k.add('box', -0.04, 0.13, 0.21, 0.03, 0.035, 0.02, '#1b1210');
      k.add('box', 0.04, 0.13, 0.21, 0.03, 0.035, 0.02, '#1b1210');
    },
    mat,
    0,
    1.1,
    0,
  );
  const arm = (x, draw) =>
    limb(
      k => {
        k.add('box', 0, -0.13, 0, 0.13, 0.28, 0.14, mail);
        k.add('box', 0, -0.33, 0.0, 0.12, 0.2, 0.13, leather);
        k.add('box', 0, -0.32, 0.05, 0.13, 0.14, 0.06, steel);
        k.add('box', 0, -0.46, 0.01, 0.12, 0.1, 0.12, '#4a3222');
        draw(k);
      },
      mat,
      x,
      0.99,
      0,
    );
  const torch = arm(-0.27, k => {
    k.add('tube', 0, -0.46, 0.16, 0.07, 0.62, 0.07, '#8b7558', 1.25);
    k.add('drum', 0, -0.38, 0.44, 0.13, 0.14, 0.13, '#4d4038', 1.25);
  });
  const tip = new THREE.Object3D();
  tip.position.set(0, -0.34, 0.54);
  torch.add(tip);
  const sword = arm(0.27, k => {
    k.add('box', 0, -0.46, 0.08, 0.06, 0.06, 0.2, '#4a2f20', 0, 0, 0);
    k.add('box', 0, -0.46, 0.19, 0.26, 0.06, 0.05, '#d9b45a');
    k.add('box', 0, -0.46, 0.58, 0.085, 0.03, 0.74, '#dfe6ee');
    k.add('box', 0, -0.46, 0.58, 0.03, 0.045, 0.7, '#9aa5b3');
    k.add('cone', 0, -0.46, 1.0, 0.085, 0.14, 0.03, '#dfe6ee', 1.5708);
    k.add('ball', 0, -0.46, -0.03, 0.08, 0.08, 0.08, '#d9b45a');
  });
  body.add(legL, legR, torso, head, torch, sword);
  torch.castShadow = false;
  const g = new THREE.PlaneGeometry(1, 1, 4, 7);
  const cloak = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#8a3326', side: THREE.DoubleSide }));
  cloak.castShadow = true;
  cloak.frustumCulled = false;
  return {
    root,
    body,
    legL,
    legR,
    torso,
    head,
    torch,
    sword,
    tip,
    cloak,
    chain: Array.from({ length: 8 }, () => new THREE.Vector3()),
    old: Array.from({ length: 8 }, () => new THREE.Vector3()),
  };
}
export function makeSkeleton(mat, boss) {
  kind(boss ? 'boss' : 'skeleton');
  const root = new THREE.Group(),
    body = new THREE.Group(),
    b = boss ? '#c9bda0' : '#ddd5bd',
    rust = '#8d7768';
  root.add(body);
  const leg = x =>
      limb(
        k => {
          k.add('box', 0, -0.13, 0, 0.075, 0.26, 0.075, b);
          k.add('box', 0, -0.27, 0.01, 0.1, 0.08, 0.1, b);
          k.add('box', 0, -0.39, 0, 0.065, 0.22, 0.065, b);
          k.add('box', 0, -0.5, 0.05, 0.1, 0.06, 0.22, b);
        },
        mat,
        x,
        0.53,
        0,
      ),
    legL = leg(-0.1),
    legR = leg(0.1);
  const torso = limb(
    k => {
      k.add('box', 0, 0.03, 0, 0.27, 0.12, 0.15, b);
      k.add('box', 0, 0.2, -0.03, 0.07, 0.34, 0.07, b);
      for (let n = 0; n < 4; n++) {
        k.add('box', 0, 0.2 + n * 0.08, 0.03, 0.3 - n * 0.012 + (n === 2 ? 0.03 : 0), 0.038, 0.2, b);
      }
      k.add('box', 0, 0.3, 0.14, 0.05, 0.26, 0.03, b);
      k.add('box', 0, 0.5, -0.01, 0.42, 0.06, 0.09, b);
      if (boss) {
        for (const s of [-1, 1]) {
          k.add('ball', s * 0.28, 0.5, 0, 0.28, 0.22, 0.3, '#5d6270');
          k.add('cone', s * 0.34, 0.63, 0, 0.08, 0.2, 0.08, '#8d94a2', 0, 0, -s * 0.5);
        }
        k.add('box', 0, 0.32, 0.1, 0.34, 0.3, 0.14, '#4f5562');
        k.add('box', 0, -0.08, 0.09, 0.3, 0.24, 0.04, '#4a2f4c');
      } else {
        k.add('box', 0, -0.06, 0.06, 0.22, 0.16, 0.04, '#54493f');
      }
    },
    mat,
    0,
    0.53,
    0,
  );
  const head = limb(
    k => {
      k.add('ball', 0, 0.15, 0, 0.29, 0.28, 0.32, b);
      k.add('box', 0, 0.02, 0.07, 0.17, 0.09, 0.17, b);
      for (const e of [-1, 1]) k.add('box', e * 0.065, 0.14, 0.135, 0.08, 0.08, 0.06, '#14100e');
      k.add('box', 0, 0.07, 0.15, 0.035, 0.05, 0.03, '#14100e');
      if (boss) {
        k.add('drum', 0, 0.25, 0, 0.36, 0.13, 0.36, '#5d6270');
        for (const e of [-1, 1]) {
          k.add('cone', e * 0.24, 0.36, 0, 0.11, 0.34, 0.11, '#d9cba6', 0, 0, -e * 0.8);
        }
      }
    },
    mat,
    0,
    1.06,
    0,
  );
  const eyes = glow(boss ? '#ff7a3c' : '#9be4ff', boss ? 0.055 : 0.05, [-0.065, 0.14, 0.17], [0.065, 0.14, 0.17]);
  head.add(eyes);
  const arm = (x, draw) =>
    limb(
      k => {
        k.add('box', 0, -0.13, 0, 0.06, 0.26, 0.06, b);
        k.add('box', 0, -0.34, 0, 0.055, 0.2, 0.055, b);
        k.add('box', 0, -0.46, 0, 0.08, 0.08, 0.08, b);
        draw(k);
      },
      mat,
      x,
      1.0,
      0,
    );
  const sword = arm(
    0.25,
    boss
      ? k => {
          k.add('tube', 0, -0.46, 0.36, 0.07, 1.0, 0.07, '#6b4a33', 1.5708);
          k.add('box', 0, -0.46, 0.86, 0.34, 0.34, 0.46, '#6a707d', 0, 0, 0, { rough: 0.03 });
          k.add('box', 0, -0.46, 0.86, 0.38, 0.1, 0.5, '#3e434d');
        }
      : k => {
          k.add('box', 0, -0.46, 0.14, 0.22, 0.05, 0.05, rust);
          k.add('box', 0, -0.46, 0.47, 0.08, 0.03, 0.64, '#a79b92', 0, 0, 0, { rough: 0.02 });
        },
  );
  const shield = arm(
    -0.25,
    boss
      ? () => {}
      : k => {
          k.add('drum', -0.03, -0.36, 0.12, 0.54, 0.06, 0.54, '#7a5638', 1.5708, 0, 0, { tone: 0.2 });
          k.add('drum', -0.03, -0.36, 0.15, 0.17, 0.07, 0.17, iron, 1.5708);
          k.add('ring', -0.03, -0.36, 0.14, 0.54, 0.54, 0.6, iron);
        },
  );
  body.add(legL, legR, torso, head, sword, shield);
  if (boss) body.scale.setScalar(1.75);
  return { root, body, legL, legR, torso, head, sword, shield, eyes };
}
export function makeRat(mat) {
  kind('rat');
  const root = new THREE.Group(),
    body = new THREE.Group(),
    fur = '#7a675a';
  root.add(body);
  const torso = limb(
    k => {
      k.add('ball', 0, 0, -0.12, 0.36, 0.34, 0.5, fur, 0, 0, 0, { tone: 0.15 });
      k.add('ball', 0, -0.01, 0.12, 0.29, 0.28, 0.36, '#84705f');
      k.add('box', 0, 0.15, -0.1, 0.06, 0.05, 0.4, '#54453b');
    },
    mat,
    0,
    0.24,
    0,
  );
  const head = limb(
    k => {
      k.add('ball', 0, 0, 0.06, 0.22, 0.2, 0.26, '#8b7767');
      k.add('cone', 0, -0.02, 0.22, 0.15, 0.2, 0.13, '#8b7767', 1.5708);
      k.add('ball', 0, -0.01, 0.32, 0.05, 0.05, 0.05, '#d08a86');
      for (const e of [-1, 1]) {
        k.add('drum', e * 0.09, 0.1, 0, 0.12, 0.03, 0.12, '#b88379', 1.2, 0, e * 0.3);
      }
      k.add('box', 0, -0.07, 0.26, 0.04, 0.05, 0.02, '#eee4cc');
    },
    mat,
    0,
    0.26,
    0.26,
  );
  head.add(glow('#ff5a3a', 0.042, [-0.07, 0.035, 0.15], [0.07, 0.035, 0.15]));
  const legs = [
    [-0.12, 0.14],
    [0.12, 0.14],
    [-0.13, -0.24],
    [0.13, -0.24],
  ].map(([x, z]) =>
    limb(
      k => {
        k.add('box', 0, -0.07, 0, 0.06, 0.16, 0.07, '#63534a');
        k.add('box', 0, -0.14, 0.03, 0.07, 0.035, 0.11, '#c08f86');
      },
      mat,
      x,
      0.16,
      z,
    ),
  );
  const tail = [0, 1, 2].map(n =>
    limb(
      k => k.add('box', 0, 0, -0.11, 0.05 - n * 0.012, 0.05 - n * 0.012, 0.24, '#b88379'),
      mat,
      0,
      0,
      n ? -0.22 : -0.36,
    ),
  );
  tail[0].position.y = 0.24;
  tail[0].add(tail[1]);
  tail[1].add(tail[2]);
  body.add(torso, head, tail[0], ...legs);
  return { root, body, torso, head, legs, tail };
}
export function makeSlime(mat) {
  kind('slime');
  const root = new THREE.Group(),
    body = new THREE.Group();
  root.add(body);
  const skin = limb(k => {
    k.add('dome', 0, 0, 0, 1, 1.15, 1, '#86a860', 0, 0, 0, { shade: v => 0.62 + v.y * 0.8 });
    k.add('lump', 0.12, 0.28, -0.05, 0.26, 0.22, 0.26, '#58703f');
    for (let n = 0; n < 7; n++)
      k.add('ball', Math.cos(n * 0.9) * 0.44, 0.05, Math.sin(n * 0.9) * 0.44, 0.24, 0.13, 0.24, '#6f9150');
    k.add('ball', -0.16, 0.44, 0.16, 0.12, 0.09, 0.12, '#cfe0a8');
  }, mat);
  const eyes = glow('#f2ff9a', 0.1, [-0.17, 0.34, 0.4], [0.17, 0.34, 0.4]);
  body.add(skin, eyes);
  return { root, body, skin, eyes };
}
