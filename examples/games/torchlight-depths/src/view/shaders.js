// All GLSL. One light model for everything: the hero's torch with real shadows,
// the fires of the room with shadows from a table of distances, cold accents
// and a faint blue ambient. Then flames, sparks, dust and the closing pass.
export const FIGURE_FIRES = 8;
const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
`;
const LIGHT = /* glsl */ `
uniform vec3 uTorch; uniform vec3 uTorchColor; uniform float uTorchRadius; uniform samplerCube uTorchMap;
uniform vec4 uFires[FIRES]; uniform float uRows[FIRES]; uniform vec3 uFireColor; uniform sampler2D uFireMap;
uniform vec4 uRunes[2]; uniform vec4 uMoons[2]; uniform vec3 uAmbient; uniform float uTime;
float reachOf(float d, float r) { float k = clamp(1.0 - pow(d / r, 3.0), 0.0, 1.0); return k * k / (1.0 + 0.16 * d * d); }
// The torch keeps its strength farther out, so a better one is seen to reach farther.
float torchReach(float d, float r) { float k = clamp(1.0 - pow(d / r, 6.0), 0.0, 1.0); return pow(k, 1.25) / (1.0 + 0.11 * d * d); }
float torchShade(vec3 v, float d, float bias) {
  vec3 dir = v / d, t = normalize(abs(dir.y) > 0.8 ? cross(dir, vec3(1.0, 0.0, 0.0)) : cross(dir, vec3(0.0, 1.0, 0.0))), b = cross(dir, t);
  float s = 0.0, w = 0.0055, ref = (d - bias) / 30.0;
  s += step(ref, texture(uTorchMap, dir + t * w).r); s += step(ref, texture(uTorchMap, dir - t * w).r);
  s += step(ref, texture(uTorchMap, dir + b * w).r); s += step(ref, texture(uTorchMap, dir - b * w).r);
  return s * 0.25;
}
float fireShade(vec3 v, float row, float d, float bias) {
  float a = atan(v.z, v.x) * 0.15915494 + 0.5, x = a * 512.0;
  float s = texelFetch(uFireMap, ivec2(int(x) & 511, int(row)), 0).r + texelFetch(uFireMap, ivec2((int(x) + 1) & 511, int(row)), 0).r;
  return smoothstep(-0.16, 0.06, s * 0.5 - length(v.xz) + bias);
}
vec3 warm(vec3 p, vec3 n, float bias) {
  vec3 sum = vec3(0.0), v = p - uTorch; float d = length(v);
  if (d < uTorchRadius) {
    float f = dot(n, -v / d) * 0.85 + 0.15;
    if (f > 0.0) sum += uTorchColor * f * torchReach(d, uTorchRadius) * torchShade(v, d, bias);
  }
  for (int i = 0; i < FIRES; i++) {
    if (uFires[i].w <= 0.0) continue;
    v = p - uFires[i].xyz; d = length(v);
    if (d > 5.0) continue;
    float f = dot(n, -v / d) * 0.8 + 0.2;
    if (f > 0.0) sum += uFireColor * uFires[i].w * f * reachOf(d, 5.0) * fireShade(v, uRows[i], d, bias);
  }
  return sum;
}
vec3 cold(vec3 p, vec3 n) {
  vec3 sum = uAmbient * (0.62 + 0.38 * n.y + 0.22 * (n.x - n.z) * (1.0 - abs(n.y)));
  for (int i = 0; i < 2; i++) {
    if (uRunes[i].w > 0.0) {
      vec3 v = p - vec3(uRunes[i].x, 0.5, uRunes[i].y); float d = length(v);
      if (d < 2.9) sum += vec3(0.07, 0.27, 0.78) * uRunes[i].w * (0.45 + 0.55 * max(0.0, dot(n, -v / d))) * pow(1.0 - d / 2.9, 1.5) * 1.9;
    }
    if (uMoons[i].z != 0.0 || uMoons[i].w != 0.0) {
      // A slanting shaft through a grate: the bars lie as shadows in the patch.
      vec2 dir = uMoons[i].zw, q = p.xz - uMoons[i].xy; float along = dot(q, dir) - p.y * 0.9, side = dot(q, vec2(-dir.y, dir.x));
      float in_ = smoothstep(1.0, 0.86, abs(along)) * smoothstep(0.78, 0.66, abs(side));
      float bars = smoothstep(0.05, 0.1, abs(fract(side / 0.46 + 0.5) - 0.5) ) * smoothstep(0.05, 0.1, abs(along));
      sum += vec3(0.20, 0.34, 0.62) * in_ * bars * (0.55 + 0.45 * n.y) + vec3(0.02, 0.04, 0.09) * smoothstep(3.0, 0.5, length(q)) * step(p.y, 2.4);
    }
  }
  return sum;
}
`;
const SURFACE = /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uMoss;
vec4 grit(vec3 p, vec3 n, float seed) {
  vec3 a = abs(n); vec2 uv = a.y > 0.6 ? p.xz : a.x > a.z ? p.zy : p.xy;
  return texture(uNoise, uv * 0.094 + seed * 0.37);
}
`;

// ---- stone, wood and water of the dungeon ---------------------------------
export const levelVertex = COMMON + /* glsl */ `
attribute vec4 aColor; attribute vec4 aMat; attribute float aBone; uniform sampler2D uCut;
varying float vAside; varying float vCap; varying vec3 vPos; varying vec3 vNormal; varying vec3 vColor; varying vec4 vMat;
void main() {
  vec3 p = position;
  // Everything above the cut lands on one plane: the lighter a stone, the higher it lies there, so that none flicker through others.
  float cut = texelFetch(uCut, ivec2(int(aMat.y + 0.5), 0), 0).r - 0.04 * (1.0 - dot(aColor.rgb, vec3(0.333)));
  vCap = step(cut, p.y); p.y = min(p.y, cut);
  vPos = p; vNormal = normal; vColor = aColor.rgb; vMat = aMat; vAside = aBone;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
export const levelFragment = COMMON + /* glsl */ `
varying float vAside; varying float vCap;
varying vec3 vPos; varying vec3 vNormal; varying vec3 vColor; varying vec4 vMat;
uniform float uDusk;
` + LIGHT + SURFACE + /* glsl */ `
// The ray that leaves the water on its way from the eye, bent by ripples.
vec3 bounce(vec3 p) {
  vec2 rip = vec2(sin(p.x * 9.0 + uTime * 1.3 + sin(p.z * 5.0)), cos(p.z * 8.0 - uTime * 1.1 + p.x * 4.0)) * 0.035;
  return normalize(vec3(-0.5792 + rip.x, 0.5736, -0.5792 + rip.y));
}
// What that ray meets: the rear walls, which stand on x = walls.x and z = walls.y, in their own light.
vec3 behind(vec3 p, vec3 r, vec2 walls, vec3 stone) {
  vec2 way = (p.xz - walls) / max(vec2(0.05), -r.xz); float t = min(way.x, way.y); vec3 hit = p + r * t;
  hit.y *= 0.75; // squat, so that a pool in the middle of the room still finds a wall and not the dark above it
  float course = smoothstep(0.02, 0.07, abs(fract(hit.y / 0.44) - 0.5)) * 0.35 + 0.65;
  vec3 n = way.x < way.y ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
  return stone * (warm(hit + n * 0.08, n, 0.3) + cold(hit, n)) * course * smoothstep(3.25, 2.95, hit.y);
}
vec3 mirror(vec3 p, vec3 r, vec3 light, vec3 color, float size) {
  // Where the ray passes nearest to a flame.
  vec3 v = light - p;
  float k = max(0.0, dot(v, r)); vec3 off = v - r * k;
  float side = off.x * 0.7071 - off.z * 0.7071, up = length(off - vec3(0.7071, 0.0, -0.7071) * side), near = length(v.xz);
  // The flame stands on its head in the water: a column that leads from the light to the eye, whole near the
  // flame's own image and broken by ripples into level bars away from it, with a soft sheen around it. A flame off to the side
  // still tips the ripples on its own side with fire.
  float across = (p.x - p.z) * 0.7071, along = (p.x + p.z) * 0.7071;
  float wave = sin(along * 19.0 + 0.7 * sin(across * 2.3 + uTime * 0.5) - uTime * 1.7), slow = sin(along * 7.0 + uTime * 0.8);
  float broad = 0.10 + 0.13 * smoothstep(-0.3, 1.0, wave) + 0.05 * slow, wide = (side + 0.05 * slow) / broad;
  float glint = smoothstep(0.55, 0.67, texture(uNoise, vec2(across * 0.09 + uTime * 0.004, along * 0.34 - uTime * 0.012)).b + 0.05 * wave); // short uneven dashes, lying level
  float column = exp(-wide * wide) * exp(-up * up * 0.5) * mix(0.35, 1.0, smoothstep(-0.5, 0.5, wave + 1.2 * exp(-up * up * 3.0)));
  return color * (0.5 * column / size + 0.05 * exp(-side * side * 1.6 - up * up * 0.25) + (0.16 + glint) * min(0.27, 6.5 * exp(-2.5 * abs(side))) * exp(-up * up * 0.1) + 0.010 * exp(-near * near * 0.16));
}
void main() {
  vec3 n = normalize(vNormal), base = pow(vColor, vec3(2.2)); float kind = vMat.x;
  if (kind > 3.5 && kind < 4.5) { gl_FragColor = vec4(base * (2.2 + 0.25 * sin(uTime * 2.1 + vMat.w * 9.0)), 1.0); return; }
  vec4 g = grit(vPos, n, vMat.w);
  float cap = step(0.99, vCap) * step(0.7, n.y); // the face of a cut lies inside the solid's own shadow, which would leave it a black hole
  vec3 hot = warm(vPos + n * 0.03, n, 0.1 + 1.3 * cap), dim = cold(vPos, n), c;
  if (kind > 2.5 && kind < 3.5) {
    // A film over the flagstones: thin at the rim, where the wet stone shows through.
    float deep = smoothstep(0.05, 0.2, vMat.z + (g.g - 0.5) * 0.2); vec3 r = bounce(vPos), mirrored = behind(vPos, r, vec2(vMat.w, vAside), base); // the brightest walls are held back, or a pool in the dark looks like sand
    float lip = smoothstep(0.03, 0.07, vMat.z) * (1.0 - smoothstep(0.07, 0.12, vMat.z)); // the raised edge of the water catches the light
    // Deep water stays cold and dark under any fire, which is what sets it apart from a stain on warm stone.
    float ripple = 0.5 + 0.5 * sin((vPos.x + vPos.z) * 9.0 + 1.1 * sin((vPos.x - vPos.z) * 1.9 + uTime * 0.4) + uTime * 0.9);
    float shine = dot(mirrored, vec3(0.3, 0.55, 0.15));
    c = vec3(0.004, 0.019, 0.029) * min(hot, vec3(1.6)).g + dim * vec3(0.05, 0.08, 0.10) + mix(vec3(shine), mirrored, 0.3) * vec3(0.45, 0.9, 1.15) * (0.035 + 0.06 * smoothstep(0.3, 1.0, ripple)) / (1.0 + 0.8 * shine) + mirror(vPos, r, uTorch, uTorchColor * 0.65, 1.0) * step(length(vPos - uTorch), uTorchRadius + 1.0);
    for (int i = 0; i < FIRES; i++) if (uFires[i].w > 0.0 && distance(vPos.xz, uFires[i].xz) < 5.0) c += mirror(vPos, r, uFires[i].xyz, uFireColor * 0.3 * uFires[i].w, 1.0) * fireShade(vPos - uFires[i].xyz, uRows[i], 0.0, 0.2);
    gl_FragColor = vec4(c * deep + base * (hot * 0.3 + dim * 0.6) * lip, mix(1.0, 0.04, deep)); return; // alpha: how much of the floor still shows
  }
  float stone = kind < 0.5 || kind > 5.5 ? 1.0 : 0.0;
  base *= mix(0.98, 1.02, g.r) * mix(1.0, mix(0.76, 1.16, g.g), stone) * (1.0 - 0.34 * stone * step(0.86, g.a) * step(0.6, vMat.w));
  if (kind > 0.5 && kind < 1.5) base *= 0.82 + 0.3 * texture(uNoise, vec2(vPos.y * 0.5 + vPos.x * 0.06, (vPos.x + vPos.z) * 0.02 + vMat.w)).g;
  float moss = smoothstep(0.02, 0.1, vMat.z - g.b * 0.9 - 0.06) * stone;
  base = mix(base, uMoss * (0.55 + 0.8 * g.r), moss);
  c = base * (hot * (1.0 - 0.38 * cap) + dim);
  if (kind > 4.5 && kind < 5.5) { vec3 v = uTorch - vPos; float d = length(v); c += uTorchColor * 0.10 * pow(max(0.0, dot(n, normalize(v / d + vec3(0.5792, 0.5736, 0.5792)))), 14.0) * reachOf(d, uTorchRadius); }
  gl_FragColor = vec4(c, 1.0);
}`;

// ---- everything that moves: rigid bones read from a table -------------------
const BONES = /* glsl */ `
uniform sampler2D uBones; attribute float aBone; attribute float aSlot; attribute vec4 aState; attribute vec4 aTint;
mat4 boneAt() {
  ivec2 at = ivec2(int(aBone + 0.5) * 3, int(aSlot + 0.5));
  vec4 a = texelFetch(uBones, at, 0), b = texelFetch(uBones, at + ivec2(1, 0), 0), c = texelFetch(uBones, at + ivec2(2, 0), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}`;
export const figureVertex = COMMON + BONES + /* glsl */ `
attribute vec4 aColor; attribute vec4 aMat; attribute float aCut;
varying vec3 vPos; varying vec3 vLocal; varying vec3 vNormal; varying vec3 vColor; varying vec4 vMat; varying vec4 vState; varying vec4 vTint;
void main() {
  mat4 m = boneAt(); vec4 p = m * vec4(position, 1.0);
  // Cut down like a wall, and like a wall it goes on casting its whole shadow.
  // Iron ends just under the wood, so the cut edge shows the grain of the planks.
  p.y = min(p.y, aCut - (aMat.x > 1.5 ? 0.015 : 0.0));
  vPos = p.xyz; vLocal = position; vNormal = mat3(m) * normal; vColor = aColor.rgb; vMat = aMat; vState = aState; vTint = aTint;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
export const figureFragment = COMMON + /* glsl */ `
varying vec3 vPos; varying vec3 vLocal; varying vec3 vNormal; varying vec3 vColor; varying vec4 vMat; varying vec4 vState; varying vec4 vTint;
` + LIGHT + SURFACE + /* glsl */ `
void main() {
  vec3 n = normalize(vNormal), base = pow(vColor, vec3(2.2)); float kind = vMat.x;
  base = mix(base, base * vTint.rgb, vMat.z); // parts marked with a tint take the instance colour
  if (kind > 3.5 && kind < 4.5) { gl_FragColor = vec4(mix(base * (1.0 + vState.z * 2.4), vec3(1.5), vState.x), 1.0); return; }
  vec4 g = grit(vLocal * 1.7, vec3(0.0, 0.0, 1.0), vMat.w);
  base *= 0.9 + 0.2 * g.g;
  vec3 c = base * (warm(vPos + n * 0.04, n, 0.5) * (1.12 - 0.62 * vState.w) + cold(vPos, n) * 1.25);
  if (kind > 4.5) { vec3 v = uTorch - vPos; float d = length(v); c += uTorchColor * 0.16 * pow(max(0.0, dot(n, normalize(v / d + vec3(0.5792, 0.5736, 0.5792)))), 10.0) * reachOf(d, uTorchRadius) * (1.0 - 0.6 * vState.w); }
  float rim = pow(1.0 - max(0.0, dot(n, vec3(0.5792, 0.5736, 0.5792))), 2.5);
  c += rim * vState.y * vec3(0.10, 0.15, 0.25) + vState.y * base * vec3(0.045, 0.06, 0.09);
  c += vTint.w * vMat.z * base * 1.6;
  gl_FragColor = vec4(mix(c, vec3(1.35, 1.32, 1.25), vState.x), 1.0);
}`;
// The hero where something big stands in front of him: his own colours, half
// shining through, with a warm outline. Drawn before he is, so only there.
export const throughFragment = figureFragment.replace(/\}$/, `  gl_FragColor = vec4((c + vec3(0.9, 0.42, 0.14) * smoothstep(0.15, 0.6, rim)) * 0.7, 0.7);
}`);
// Distance from the torch, for its shadows.
export const shadowVertex = (bones) => COMMON + (bones ? BONES : "") + /* glsl */ `
varying vec3 vPos;
void main() { vec4 p = ${bones ? "boneAt() * " : ""}vec4(position, 1.0); vPos = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
export const shadowFragment = COMMON + /* glsl */ `
varying vec3 vPos; uniform vec3 uTorch;
void main() { gl_FragColor = vec4(distance(vPos, uTorch) / 30.0, 0.0, 0.0, 1.0); }`;

// ---- small loose pieces: bones, goo, coins ----------------------------------
export const pieceVertex = COMMON + /* glsl */ `
attribute vec4 aColor; attribute vec4 aMat; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iTint;
varying vec3 vPos; varying vec3 vLocal; varying vec3 vNormal; varying vec3 vColor; varying vec4 vMat; varying vec4 vState; varying vec4 vTint;
void main() {
  vec4 q = vec4(position, 1.0); vec3 p = vec3(dot(iA, q), dot(iB, q), dot(iC, q));
  vPos = p; vLocal = position; vNormal = vec3(dot(iA.xyz, normal), dot(iB.xyz, normal), dot(iC.xyz, normal)); vColor = aColor.rgb; vMat = aMat; vState = vec4(0.0, 0.35, 0.0, 0.0); vTint = iTint;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

// ---- flames: a standing card with a burning shape, in few flat tones ---------
export const flameVertex = COMMON + /* glsl */ `
attribute vec4 iFlame; attribute float iSeed; varying vec2 vUv; varying float vSeed;
void main() {
  vUv = uv; vSeed = iSeed; vec3 right = vec3(0.7071, 0.0, -0.7071);
  vec3 p = iFlame.xyz + right * (position.x * iFlame.w * 0.62) + vec3(0.0, 1.0, 0.0) * (position.y * iFlame.w * 1.25) + vec3(0.5792, 0.5736, 0.5792) * 0.25;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
export const flameFragment = COMMON + /* glsl */ `
uniform sampler2D uNoise; uniform float uTime; uniform vec3 uFlame; varying vec2 vUv; varying float vSeed;
void main() {
  float y = vUv.y, t = uTime * 1.35 + vSeed * 7.0;
  float lick = texture(uNoise, vec2(vUv.x * 0.045 + vSeed, y * 0.05 - t * 0.075)).g - 0.5, sway = sin(t * 5.0 + y * 4.0) * 0.07 * y;
  float x = abs(vUv.x - 0.5 + sway + lick * 0.34 * y) * 2.0;
  float body = (1.0 - y) * (0.35 + 1.9 * min(y + 0.12, 0.42)) * 1.15, k = body - x + lick * 0.35 * y;
  if (k < 0.0 || y > 0.99) discard;
  vec3 c = k > 0.46 ? vec3(1.5, 1.22, 0.62) : k > 0.2 ? uFlame * 1.25 : uFlame * vec3(0.72, 0.42, 0.3);
  gl_FragColor = vec4(c, 1.0);
}`;

// ---- points: embers, dust, sparks. Their whole path is a function of time. ---
export const emberVertex = COMMON + /* glsl */ `
attribute vec4 iFlame; attribute vec3 iSeed; uniform float uTime; uniform float uDot; varying vec3 vC;
void main() {
  float life = 1.5 + iSeed.x * 1.5, k = fract(uTime / life + iSeed.y), h = k * (1.1 + 1.5 * iSeed.z), a = iSeed.y * 40.0;
  vec3 p = iFlame.xyz + vec3(sin(a + k * 5.0) * (0.08 + 0.28 * k), 0.15 + h, cos(a * 1.7 + k * 4.0) * (0.08 + 0.28 * k));
  vC = mix(vec3(1.5, 0.85, 0.25), vec3(0.85, 0.16, 0.02), k) * iFlame.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = uDot * (iSeed.x > 0.72 && k < 0.5 ? 2.0 : 1.0); if (k > 0.9 || iFlame.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // a size of zero still draws a dot
}`;
export const dotFragment = COMMON + `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }`;
export const dustVertex = COMMON + /* glsl */ `
attribute vec3 iSeed; uniform float uTime; uniform float uDot; uniform vec3 uFocus; uniform vec3 uTorch; uniform vec3 uTorchColor; uniform float uTorchRadius; uniform vec4 uFires[FIRES]; uniform vec3 uFireColor; varying vec3 vC;
void main() {
  vec3 box = vec3(18.0, 2.6, 18.0), p = vec3(iSeed.x * 18.0 + sin(uTime * 0.21 + iSeed.y * 30.0) * 0.5, iSeed.y * 2.6 + sin(uTime * 0.3 + iSeed.z * 20.0) * 0.2, iSeed.z * 18.0 + uTime * 0.07);
  p.xz = uFocus.xz + mod(p.xz - uFocus.xz, 18.0) - 9.0; p.y = mod(p.y, 2.6) + 0.1;
  float d = distance(p, uTorch); vec3 l = uTorchColor * 0.8 * max(0.0, 1.0 - d / (uTorchRadius * 0.62));
  for (int i = 0; i < FIRES; i++) if (uFires[i].w > 0.0) l += uFireColor * max(0.0, 1.0 - distance(p, uFires[i].xyz) / 2.3);
  vC = l * 0.075 * (0.5 + 0.5 * sin(uTime * 0.9 + iSeed.x * 50.0)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = uDot; if (dot(vC, vec3(1.0)) < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const sparkVertex = COMMON + /* glsl */ `
attribute vec4 iBorn; attribute vec4 iSpeed; attribute vec4 iColor; uniform float uTime; uniform float uDot; varying vec3 vC;
void main() {
  float age = uTime - iBorn.w, life = iSpeed.w, g = iColor.w;
  vec3 v = iSpeed.xyz; float land = (v.y + sqrt(max(0.0, v.y * v.y + 2.0 * g * max(0.0, iBorn.y - 0.04)))) / max(0.01, g), t = min(age, g > 0.0 ? land : 99.0);
  vec3 p = iBorn.xyz + v * t * (1.0 - 0.25 * min(1.0, t)); p.y = iBorn.y + v.y * t - 0.5 * g * t * t;
  vC = iColor.rgb * (1.0 - 0.6 * clamp(age / life, 0.0, 1.0)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = uDot * (age < life * 0.55 ? 2.0 : 1.0); if (age < 0.0 || age > life) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

// ---- arcs of blades and marks on the floor -----------------------------------
export const arcVertex = COMMON + /* glsl */ `
uniform vec4 uArc; uniform vec4 uShape; varying vec2 vUv;
void main() {
  vUv = uv; float a = uArc.w + mix(uShape.x, uShape.y, uv.x), r = mix(uShape.z, uShape.w, uv.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(uArc.xyz + vec3(sin(a) * r, 0.0, cos(a) * r), 1.0);
}`;
export const arcFragment = COMMON + /* glsl */ `
uniform vec3 uColor; uniform vec3 uLook; varying vec2 vUv; // look: how far it has swept, how faded, 0 blade or 1 floor mark
void main() {
  float k;
  if (uLook.z > 0.5) { float edge = max(step(0.93, vUv.y), max(step(vUv.x, 0.02), step(0.98, vUv.x))); k = (edge * 0.9 + 0.22 + 0.5 * step(vUv.y, uLook.x) * step(uLook.x - 0.1, vUv.y)) * uLook.y; }
  else { float head = uLook.x, tail = head - vUv.x; if (tail < 0.0) discard; float edge = step(0.86, vUv.y) + step(tail, 0.07) * step(0.3, vUv.y); k = min(1.0, pow(max(0.0, 1.0 - tail * 1.1), 1.3) * (0.06 + 0.7 * pow(vUv.y, 1.5) + 0.5 * edge)) * uLook.y; }
  if (k <= 0.02) discard;
  gl_FragColor = vec4(uColor * k, k);
}`;

// ---- the closing pass: lens, grade, vignette, grain, dither --------------------
export const screenVertex = COMMON + `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const finishFragment = COMMON + /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uSize; uniform vec2 uBand; uniform float uTime; uniform float uFade; uniform float uHurt; varying vec2 vUv;
const vec2 DISC[12] = vec2[12](vec2(-0.33, -0.41), vec2(-0.84, -0.07), vec2(-0.70, 0.46), vec2(-0.20, 0.62), vec2(0.96, -0.19), vec2(0.47, -0.48), vec2(0.52, 0.77), vec2(0.19, -0.89), vec2(-0.32, -0.93), vec2(0.79, 0.19), vec2(0.34, 0.27), vec2(-0.24, 0.12));
float bayer(ivec2 p) { int x = p.x & 7, y = p.y & 7, v = 0, q = x ^ y; for (int i = 0; i < 3; i++) { v = v * 4 + ((((q >> i) & 1) << 1) | ((y >> i) & 1)); } return (float(v) + 0.5) / 64.0; }
float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); float y = 1.0 - gl_FragCoord.y / uSize.y;
  vec3 c = texelFetch(tColor, at, 0).rgb;
  float out_ = max(uBand.x - y, y - uBand.y), blur = smoothstep(0.0, 0.085, out_) * 4.2;
  if (blur > 0.4) {
    float own = texelFetch(tDepth, at, 0).r, sum = 1.0;
    for (int i = 0; i < 12; i++) {
      ivec2 q = clamp(at + ivec2(round(DISC[i] * blur)), ivec2(0), ivec2(uSize) - 1);
      float yq = 1.0 - (float(q.y) + 0.5) / uSize.y, sharp = max(uBand.x - yq, yq - uBand.y), w = smoothstep(-0.01, 0.03, sharp); // sharp things do not spill
      w *= 1.0 - smoothstep(0.012, 0.03, own - texelFetch(tDepth, q, 0).r); // nor do nearer ones
      c += min(texture2D(tColor, (vec2(q) + 1.0) / uSize).rgb, vec3(1.6)) * w; sum += w; // each tap averages four pixels, or sparks would show as dots
    }
    c /= sum;
  }
  c = 1.0 - exp(-c * 1.55);
  c = pow(c, vec3(1.0 / 2.2));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.94) + vec3(-0.004, 0.0, 0.010) * (1.0 - l);
  vec2 v = (vUv - 0.5) * 2.0; c *= 1.0 - 0.15 * smoothstep(0.5, 2.0, dot(v, v)) - 0.12 * smoothstep(1.1, 2.0, dot(v, v));
  c = mix(c, vec3(0.30, 0.02, 0.02), 0.55 * uHurt * smoothstep(1.0, 2.0, dot(v, v)));
  c += (noise(gl_FragCoord.xy + fract(uTime * 7.13) * 91.0) - 0.5) * (3.0 / 255.0);
  c *= uFade;
  c = floor(c * 48.0 + bayer(at)) / 48.0;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
// Enlarges the scene to the window, one scene pixel to exactly two by two.
export const enlargeFragment = COMMON + /* glsl */ `
uniform sampler2D tColor; uniform vec2 uSize; uniform vec2 uWindow; varying vec2 vUv;
void main() { vec2 p = vec2(gl_FragCoord.x, uWindow.y - gl_FragCoord.y); gl_FragColor = vec4(texelFetch(tColor, ivec2(int(p.x) / 2, int(uSize.y) - 1 - int(p.y) / 2), 0).rgb, 1.0); }`;
