// Torchlight Depths: measurements on real rendered frames (half-size scene,
// 1280x720 unless stated, overlays masked). What a number cannot judge
// (S18, S20 stone, S25, S35 kind by kind) is left to the reviewers of E1-E2.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { open, close, shot, colours, luma, mean, median, quantile } = require("./helpers/game.cjs");
after(close);
const T = { timeout: 200000 };
let page;
const ready = async () => (page ??= await open({ pixels: true }));
const run = async (fn, arg) => (await ready()).evaluate(fn, arg);
const lumas = (list) => list.map(luma);
const warmth = (list) => median(list.map(([r, , b]) => r - b));

// Floor points on screen, tagged with their distance to the hero and to fire.
const floor = () => run(() => {
  const t = window.__t, s = t.st(), map = t.act("map"), h = s.hero, out = [], box = s.view.heroBox;
  for (const a of [...map.rooms, ...map.corridors]) for (let x = a.x - a.w / 2 + 0.3; x < a.x + a.w / 2; x += 0.4) for (let z = a.z - a.d / 2 + 0.3; z < a.z + a.d / 2; z += 0.4) {
    if (!t.clear(x, z, 0.15, map, 0) || map.props.some((p) => Math.hypot(p.x - x, p.z - z) < 0.5)) continue;
    const p = t.act("project", { x, y: h.y, z });
    if (p.x < 4 || p.y < 4 || p.x > innerWidth - 4 || p.y > innerHeight - 4) continue;
    if (p.x > box.left - 6 && p.x < box.left + box.width + 6 && p.y > box.top - 6 && p.y < box.top + box.height + 6) continue;
    out.push({ x, z, sx: p.x, sy: p.y, hero: Math.hypot(x - h.x, z - h.z), fire: Math.min(...map.flames.map((f) => Math.hypot(x - f.x, z - f.z))), cold: Math.min(...map.accents.map((f) => Math.hypot(x - f.x, z - f.z))) });
  }
  return { points: out, reach: h.torchRadius, flames: map.flames.map((f) => ({ ...f, ...(({ x, y }) => ({ sx: x, sy: y }))(t.act("project", f)) })) };
});
// Stands the hero where the most floor is far from every fire.
const standBack = (depth, seed = 1) => run(([d, n]) => {
  const t = window.__t; t.calibrate(); t.fresh({ seed: n, depth: d, empty: true, player: true });
  const map = t.act("map"), reach = t.st().hero.torchRadius, dark = [];
  for (const a of [...map.rooms, ...map.corridors]) for (let x = a.x - a.w / 2 + 0.5; x < a.x + a.w / 2; x += 1) for (let z = a.z - a.d / 2 + 0.5; z < a.z + a.d / 2; z += 1)
    if (t.clear(x, z, 0.15, map, 0) && map.flames.every((f) => Math.hypot(f.x - x, f.z - z) >= 5)) dark.push({ x, z });
  let best = null;
  for (const r of map.rooms) for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const p = t.nearClear(r.x + u * (r.w / 2 - 1.5), r.z + v * (r.d / 2 - 1.5), map); if (!p) continue;
    const n = dark.filter((q) => { const g = Math.hypot(q.x - p.x, q.z - p.z); return g >= reach + 2 && g < 13; }).length;
    if (!best || n > best.n) best = { ...p, n };
  }
  t.act("place", { x: best.x, z: best.z, facing: 0 }); t.stand(1.5);
}, [depth, seed]);

test("S9 eight depths are dark, readable and contrasty", T, async (t) => {
  const report = [], bad = [];
  for (let depth = 1; depth <= 8; depth++) {
    await run((d) => { const k = window.__t; k.fresh({ seed: 1, depth: d, player: true }); const m = k.act("map"), r = m.rooms.find((q) => q.role === "normal"); k.placeNear(r.x, r.z, m); k.act("set", { health: 99 }); k.stand(0.5); }, depth);
    const image = await shot(await ready()), all = [];
    for (let y = 0; y < image.h; y += 4) for (let x = 0; x < image.w; x += 4) all.push(luma(image.at(x, y)));
    const near = colours(image, (await floor()).points.filter((p) => p.hero <= 2));
    await standBack(depth);
    const back = await shot(await ready()), view = await floor();
    const far = colours(back, view.points.filter((p) => p.hero >= view.reach + 2 && p.fire >= 5 && p.cold >= 2));
    const r = { depth, mean: mean(all), near: median(lumas(near)), nearWarm: warmth(near), far: far.length >= 10 ? median(lumas(far)) : NaN, farWarm: far.length ? warmth(far) : NaN, spread: quantile(all, 0.95) - quantile(all, 0.05), samples: far.length };
    report.push(Object.entries(r).map(([k, v]) => `${k} ${Math.round(v)}`).join(" "));
    if (!(r.mean >= 20 && r.mean <= 90 && r.near >= 45 && r.nearWarm > 0 && r.far >= 8 && r.far <= 40 && r.farWarm <= 0 && r.spread >= 90)) bad.push(report.at(-1));
  }
  t.diagnostic(report.join("; "));
  assert.deepEqual(bad, []);
});

test("S10 a pillar's shadow stays opposite the torch, and a skeleton casts one", T, async () => {
  const setups = await run(() => {
    const t = window.__t, out = []; t.calibrate();
    for (let depth = 1; depth <= 4; depth++) {
      t.fresh({ seed: 1, depth, empty: true, player: true }); const map = t.act("map"), cam = t.toCamera();
      for (const s of map.solids.filter((o) => /pillar|column/i.test(o.kind))) {
        const r = s.shape === "circle" ? s.r : Math.max(s.w, s.d) / 2;
        for (let k = 0; k < 8; k++) {
          const ok = [0, 1, 2].every((j) => { const a = ((k + j) * Math.PI) / 4, u = { x: s.x + 2 * Math.cos(a), z: s.z + 2 * Math.sin(a) }, v = { x: s.x - (r + 0.8) * Math.cos(a), z: s.z - (r + 0.8) * Math.sin(a) };
            // A spot right behind the pillar as the camera sees it shows the pillar, not the floor.
            if (Math.cos(a) * cam.x + Math.sin(a) * cam.z > 0.9) return false;
            return t.onFloor(u, map) && t.clear(u.x, u.z, 0.45, map) && t.onFloor(v, map) && t.clear(v.x, v.z, 0.2, map); });
          if (ok) { out.push({ depth, x: s.x, z: s.z, r, k }); break; }
        }
      }
    }
    return out.slice(0, 3);
  });
  assert.ok(setups.length, "no pillar of depths 1-4 can be walked round for a quarter circle");
  const darkness = [];
  for (const q of setups) {
    await run((d) => { window.__t.fresh({ seed: 1, depth: d, empty: true, player: true }); }, q.depth);
    const ratios = [];
    for (let j = 0; j < 3; j++) {
      const a = ((q.k + j) * Math.PI) / 4;
      const pts = await run(([p, angle]) => {
        const t = window.__t, map = t.act("map"), h = { x: p.x + 2 * Math.cos(angle), z: p.z + 2 * Math.sin(angle) };
        t.act("place", { ...h, facing: t.facing(-Math.cos(angle), -Math.sin(angle)) }); t.stand(0.6);
        const d = 2 + p.r + 0.8, spot = (turn) => { const b = angle + Math.PI + turn, c = { x: h.x + d * Math.cos(b), z: h.z + d * Math.sin(b) };
          return [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]].map(([u, v]) => ({ x: c.x + u, z: c.z + v })).filter((e) => t.onFloor(e, map) && t.clear(e.x, e.z, 0.05, map, 0)).map((e) => { const s = t.act("project", { ...e, y: t.st().hero.y }); return { sx: s.x, sy: s.y }; }); };
        return { shade: spot(0), lit: [...spot(0.6), ...spot(-0.6)] };
      }, [q, a]);
      const image = await shot(await ready());
      ratios.push(pts.lit.length ? mean(lumas(colours(image, pts.shade))) / mean(lumas(colours(image, pts.lit))) : 1);
    }
    darkness.push(ratios);
  }
  assert.ok(darkness.some((r) => r.every((k) => k < 0.85)), `shade against lit floor at the same distance, per pillar: ${JSON.stringify(darkness)}`);

  const spots = await run(() => { const t = window.__t, a = t.duel({ radius: 3 }); t.stand(0.5);
    return [0, 0.15, -0.15].flatMap((v) => [2.3, 2.5, 2.7].map((u) => { const s = t.act("project", { x: a.x + u, y: t.st().hero.y, z: a.z + v }); return { sx: s.x, sy: s.y }; })); });
  const open0 = mean(lumas(colours(await shot(await ready()), spots)));
  await run(() => { const t = window.__t, h = t.st().hero; t.spawn("skeleton", h.x + 1.5, h.z); t.frame(); });
  const shaded = mean(lumas(colours(await shot(await ready()), spots)));
  assert.ok(shaded < open0 * 0.85, `floor behind the skeleton: luma ${open0.toFixed(0)}, then ${shaded.toFixed(0)}`);
});

// One strip of floor just past a solid, seen by the torch through the solid and
// then from a free spot at the same distance. Point by point the ratio of the
// two drops where a shadow lies, whatever the flagstones look like.
// Behind a crate that is one dark patch. Behind bars it is narrow stripes, so
// there each point is held against the 0.3 m of floor to either side of it.
const stripes = (r) => 1 - median(r.map((v, i) => v / mean(r.slice(Math.max(0, i - 6), i + 7))).sort((a, b) => a - b).slice(0, Math.ceil(r.length / 4)));
for (const [name, kind, shaded] of [["a crate", /^crate/i, (all) => all.filter((r) => median(r) < 0.45).length * 2 >= all.length], ["a set of cell bars", /bars/i, (all) => all.some((r) => stripes(r) > 0.28)]])
  test(`S10 ${name} casts a shadow away from the torch`, T, async (t) => {
    const setups = await run(([source, flags]) => {
      const t = window.__t, like = new RegExp(source, flags), out = []; t.calibrate();
      for (let n = 0; n < 20 && out.length < 4; n++) {
        const seed = 1 + Math.floor(n / 4), depth = 1 + (n % 4); t.fresh({ seed, depth, empty: true, player: true }); const map = t.act("map"), r0 = t.st().hero.radius + 0.05, cam = t.toCamera();
        for (const s of map.solids.filter((o) => like.test(o.kind))) {
          const w = s.shape === "circle" ? 2 * s.r : s.w, d = s.shape === "circle" ? 2 * s.r : s.d, thin = Math.min(w, d) < 0.4;
          if (thin && Math.max(w, d) < 1.2) continue;
          const angles = thin ? (w < d ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2]) : [...Array(16).keys()].map((i) => (i * Math.PI) / 8);
          for (const a of angles) {
            const u = [Math.cos(a), Math.sin(a)]; if (u[0] * cam.x + u[1] * cam.z < (thin ? 0.3 : -0.2)) continue; // else the solid itself stands before the strip
            const past = (thin ? 0 : Math.max(w, d) / 2) + 0.4, half = thin ? Math.max(w, d) / 2 - 0.2 : 0.15;
            const at = (f, side = 0) => ({ x: s.x + u[0] * f - u[1] * side, z: s.z + u[1] * f + u[0] * side });
            const torch = at(thin ? -2 : -1.7), c = at(past), strip = [];
            const seen = (p) => t.onFloor(p, map) && [0, 0.4, 0.8].every((k) => t.clear(p.x + cam.x * k, p.z + cam.z * k, 0.03, map, 0)); // no wall stump before it either
            for (let i = -half; i <= half + 1e-9; i += 0.05) {
              // Behind bars each point is a short line along the light, so moss and cracks average out.
              const b = at(0, i), l = Math.hypot(b.x - torch.x, b.z - torch.z), line = (thin ? [0.5, 0.57, 0.64, 0.71, 0.78, 0.85] : [past]).map((f) => (thin ? { x: b.x + ((b.x - torch.x) / l) * f, z: b.z + ((b.z - torch.z) / l) * f } : at(f, i)));
              if (line.every(seen)) strip.push(...line);
            }
            const ok = (p) => t.onFloor(p, map) && t.clear(p.x, p.z, r0, map);
            const free = [0.5, 0.75, 1, 1.3, 1.6, -0.5, -0.75, -1, -1.3, -1.6, 0].map((k) => ({ x: c.x + (2 + past) * Math.cos(a + k), z: c.z + (2 + past) * Math.sin(a + k) })).find((p) => ok(p) && ((p.x - c.x) * cam.x + (p.z - c.z) * cam.z < 0 || Math.abs((p.x - c.x) * cam.z - (p.z - c.z) * cam.x) > 0.7) && [c, strip[0], strip[strip.length - 1]].every((q) => q && t.sees(p, q, map)));
            const only = map.solids.filter((o) => o !== s && o.solid); // nothing else shades the strip, wherever in his reach the torch is
            if (strip.length < (thin ? 60 : 6) || !ok(torch) || !free || ![[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([i, j]) => strip.every((p) => t.sees({ x: torch.x + i, z: torch.z + j }, p, { solids: only })))) continue;
            out.push({ seed, depth, torch, free, strip, each: thin ? 6 : 1 }); if (!thin) break;
          }
          if (out.length >= 4) break;
        }
      }
      return out;
    }, [kind.source, kind.flags]);
    assert.ok(setups.length, `no free floor behind ${name} on depths 1-4`);
    const found = [];
    for (const q of setups) {
      await run(([n, d]) => { window.__t.fresh({ seed: n, depth: d, empty: true, player: true }); }, [q.seed, q.depth]);
      const seen = [];
      for (const hero of [q.torch, q.free]) {
        const pts = await run(([h, strip]) => { const t = window.__t; t.act("place", { ...h, facing: t.facing(strip[0].x - h.x, strip[0].z - h.z) }); t.stand(0.6); return strip.map((p) => { const s = t.act("project", { ...p, y: t.st().hero.y }); return { sx: s.x, sy: s.y }; }); }, [hero, q.strip]);
        seen.push(lumas(colours(await shot(await ready()), pts)));
      }
      assert.equal(seen[0].length, seen[1].length, "the strip is on screen from both spots");
      const lines = seen.map((l) => Array.from({ length: l.length / q.each }, (_, i) => mean(l.slice(i * q.each, (i + 1) * q.each))));
      found.push(lines[0].map((v, i) => v / Math.max(1, lines[1][i])));
    }
    const show = found.map((r) => [0.1, 0.5, 0.9].map((k) => +quantile(r, k).toFixed(2)).concat(`stripes ${stripes(r).toFixed(2)}`));
    t.diagnostic(`light behind ${name} against the same floor lit freely (10 %, 50 %, 90 % of points): ${JSON.stringify(show)}`);
    assert.ok(shaded(found), `no shadow behind ${name}: ${JSON.stringify(show)}`);
  });

test("S11 the torch flickers by 2-20 %", T, async () => {
  await run(() => { const t = window.__t; t.duel(); t.stand(1); });
  const points = (await floor()).points.filter((p) => p.hero <= 2), seen = [];
  for (let i = 0; i < 15; i++) { await run(() => { window.__t.idle(); window.__t.step(0.2); }); seen.push(mean(lumas(colours(await shot(await ready()), points)))); }
  const swing = (Math.max(...seen) - Math.min(...seen)) / mean(seen);
  assert.ok(swing >= 0.02 && swing <= 0.2, `luma varies by ${(swing * 100).toFixed(1)} %`);
});

test("S12 every flame on screen throws a warm pool, in all four themes", T, async () => {
  const dull = []; let flames = 0;
  for (let depth = 1; depth <= 4; depth++) {
    await standBack(depth);
    const image = await shot(await ready()), view = await floor(), dark = view.points.filter((p) => p.hero >= view.reach && p.fire >= 5 && p.cold >= 2);
    const base = colours(image, dark); assert.ok(base.length >= 5, `depth ${depth}: no floor 5 m from every flame in view`);
    for (const f of view.flames) {
      const pool = colours(image, view.points.filter((p) => Math.hypot(p.x - f.x, p.z - f.z) <= 1));
      if (pool.length < 3) continue;
      flames++;
      if (!(median(lumas(pool)) > median(lumas(base)) * 1.1 && warmth(pool) > warmth(base))) dull.push(`depth ${depth} ${f.id}: luma ${median(lumas(pool)).toFixed(0)} against ${median(lumas(base)).toFixed(0)}`);
    }
  }
  assert.ok(flames >= 4, `${flames} flames had floor in view`); assert.deepEqual(dull, []);
});

test("S13 rune and moonlight are blue at their centre", T, async () => {
  const warm = [];
  for (let depth = 1; depth <= 4; depth++) {
    const count = await run((d) => { window.__t.fresh({ seed: 1, depth: d, empty: true, player: true }); return window.__t.act("map").accents.length; }, depth);
    for (let i = 0; i < count; i++) {
      const at = await run((n) => {
        const t = window.__t, map = t.act("map"), a = map.accents[n]; let best = null;
        for (let k = 0; k < 16; k++) for (const d of [5, 6, 7]) { const p = { x: a.x + d * Math.cos(k * 0.3927), z: a.z + d * Math.sin(k * 0.3927) }; if (t.onFloor(p, map) && t.clear(p.x, p.z, 0.45, map)) best = { ...p, d }; }
        if (!best) best = t.nearClear(a.x + 2, a.z, map, 3);
        t.act("place", { x: best.x, z: best.z, facing: 0 }); t.stand(1.2); const s = t.act("project", { x: a.x, y: t.st().hero.y, z: a.z });
        return { kind: a.kind, sx: s.x, sy: s.y };
      }, i);
      const patch = colours(await shot(await ready()), [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].map(([u, v]) => ({ sx: at.sx + u, sy: at.sy + v })));
      if (!patch.length || !(warmth(patch) < 0)) warm.push(`depth ${depth} ${at.kind}: red minus blue ${patch.length ? warmth(patch).toFixed(0) : "off screen"}`);
    }
  }
  assert.deepEqual(warm, []);
});

test("S14 embers rise above a flame", T, async () => {
  const at = await run(() => {
    const t = window.__t; t.fresh({ seed: 1, empty: true, player: true }); const map = t.act("map");
    for (const f of map.flames) { const room = map.rooms.find((r) => r.id === f.roomId), d = Math.hypot(room.x - f.x, room.z - f.z) || 1, p = t.nearClear(f.x + ((room.x - f.x) / d) * 3, f.z + ((room.z - f.z) / d) * 3, map, 2);
      if (!p) continue; t.act("place", { ...p, facing: 0 }); t.stand(1); const a = t.act("project", { x: f.x, y: f.y + 0.35, z: f.z }), b = t.act("project", { x: f.x, y: f.y + 1.8, z: f.z });
      if (b.y > 10 && a.x > 60 && a.x < innerWidth - 60) return { x: a.x, low: a.y, high: b.y }; }
    return null;
  });
  assert.ok(at, "no flame with free air above it in view");
  const W = 40, x0 = Math.round(at.x / 2) - W / 2, y0 = Math.round(at.high / 2), H = Math.round((at.low - at.high) / 2), frames = [];
  for (let i = 0; i < 24; i++) {
    await run(() => { const t = window.__t; t.idle(); for (let k = 0; k < 4; k++) t.frame(); });
    const image = await shot(await ready()); frames.push(Array.from({ length: W * H }, (_, k) => { const [r, , b] = image.at((x0 + (k % W)) * 2, (y0 + Math.floor(k / W)) * 2); return r + Math.max(0, r - b); }));
  }
  // Sparks are what is brighter than the usual picture at that place.
  const usual = frames[0].map((_, k) => median(frames.map((f) => f[k]))), sparks = frames.map((f) => f.map((v, k) => (v - usual[k] > 40 ? v - usual[k] : 0)));
  assert.ok(sparks.filter((f) => f.some(Boolean)).length >= 12, "moving sparks are visible above the flame in most frames");
  const score = (up) => { let sum = 0; for (let i = 1; i < sparks.length; i++) for (let y = Math.max(0, -up); y < H - Math.max(0, up); y++) for (let x = 2; x < W - 2; x++) { const v = sparks[i][y * W + x]; if (v) sum += Math.min(v, Math.max(...[-2, -1, 0, 1, 2].map((d) => sparks[i - 1][(y + up) * W + x + d]))); } return sum; };
  const rise = [1, 2, 3, 4, 5].map(score), fall = [-1, -2, -3, -4, -5].map(score);
  assert.ok(Math.max(...rise) > Math.max(...fall), `match when shifted up ${rise.map(Math.round)}, down ${fall.map(Math.round)}`);
});

test("S15 the scene has half the resolution, enlarged in uniform 2x2 blocks", T, async () => {
  const p = await ready(); await run(() => { window.__t.fresh({ seed: 1 }); window.__t.step(2); });
  const size = () => run(() => { const v = window.__t.step(0).view; return [v.sceneWidth, v.sceneHeight]; });
  assert.deepEqual(await size(), [640, 360]);
  const image = await shot(p); let uneven = 0;
  for (let y = 0; y < 720; y += 2) for (let x = 0; x < 1280; x += 2) { const a = image.at(x, y).join(); if (image.at(x + 1, y).join() !== a || image.at(x, y + 1).join() !== a || image.at(x + 1, y + 1).join() !== a) uneven++; }
  assert.equal(uneven, 0, `${uneven} of 230400 blocks are not uniform`);
  await p.setViewportSize({ width: 391, height: 845 }); await p.waitForTimeout(500);
  const odd = await size(); await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(500);
  assert.deepEqual(odd, [196, 423]);
});

// Scene pixels of a frame, one per 2x2 block.
const scene = (image) => ({ w: image.w >> 1, h: image.h >> 1, at: (x, y) => image.at(x * 2, y * 2) });
test("S16 smooth lit stone shows fine dither, not a screen door, and keeps its hue", T, async () => {
  await run(() => { const t = window.__t; t.duel({ radius: 3 }); t.stand(1); });
  const s = scene(await shot(await ready())), tiles = [];
  for (let y = 80; y < 272; y += 8) for (let x = 120; x < 520; x += 8) {
    const px = []; let step = 0;
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { const c = s.at(x + u, y + v); px.push(c); for (const d of [u < 7 && s.at(x + u + 1, y + v), v < 7 && s.at(x + u, y + v + 1)]) if (d) step = Math.max(step, ...c.map((k, i) => Math.abs(k - d[i]))); }
    const light = mean(lumas(px)); if (light >= 50 && light <= 180) tiles.push({ step, kinds: new Set(px.map(String)).size, hue: mean(px.map((c) => c[0] - c[2])) });
  }
  assert.ok(tiles.length >= 50, `${tiles.length} lit 8x8 tiles near the hero`);
  tiles.sort((a, b) => a.step - b.step);
  const smooth = tiles.slice(0, Math.ceil(tiles.length * 0.05)); // tiles without a stone edge
  assert.ok(smooth.every((k) => k.step <= 16), `steps in the smoothest tiles: ${smooth.map((k) => k.step)}`);
  assert.ok(smooth.some((k) => k.kinds > 1), "the surfaces are not flat fills"); assert.ok(mean(smooth.map((k) => k.hue)) > 0, "firelit stone stays warm");
});

test("S17 the central 60 % is sharp, only the top and bottom edges soften", T, async () => {
  const bands = { middle: [0.4, 0.6], upper: [0.22, 0.38], lower: [0.62, 0.78], top: [0, 0.05], bottom: [0.95, 1] }, near = {}, wide = {};
  for (const k of Object.keys(bands)) { near[k] = []; wide[k] = []; }
  for (const depth of [1, 2, 3, 4]) for (const n of [0, 1, 2]) {
    await run(([d, i]) => { const t = window.__t; t.fresh({ seed: 1, depth: d, empty: true, player: true }); const m = t.act("map"), r = m.rooms[i]; t.placeNear(r.x, r.z, m); t.stand(1); }, [depth, n]);
    const s = scene(await shot(await ready()));
    for (const [k, [a, b]] of Object.entries(bands)) for (let y = Math.floor(a * s.h); y < Math.floor(b * s.h); y++) for (let x = 0; x < s.w - 4; x += 2) { const v = luma(s.at(x, y)); near[k].push(Math.abs(v - luma(s.at(x + 1, y)))); wide[k].push(Math.abs(v - luma(s.at(x + 4, y)))); }
  }
  // Share of an edge that happens within one scene pixel; blur spreads it out.
  const crisp = Object.fromEntries(Object.keys(bands).map((k) => [k, quantile(near[k], 0.99) / quantile(wide[k], 0.99)])), text = JSON.stringify(crisp);
  for (const k of ["upper", "lower"]) assert.ok(crisp[k] > crisp.middle * 0.85, `${k} band is soft: ${text}`);
  for (const k of ["top", "bottom"]) assert.ok(crisp[k] < crisp.middle * 0.85, `${k} edge is not softened: ${text}`);
});

test("S17 the sharp band widens to the whole floor of the hero's room", T, async () => {
  // Rooms whose floor is nearest to 70 % of the height, with the hero at the centre.
  const rooms = await run(() => {
    const t = window.__t, out = [];
    for (let seed = 1; seed <= 3; seed++) for (let depth = 1; depth <= 4; depth++) {
      t.fresh({ seed, depth, empty: true, player: true }); const map = t.act("map");
      for (const r of map.rooms) { t.placeNear(r.x, r.z, map); t.stand(1); const b = t.st().view.roomBox; out.push({ seed, depth, id: r.id, top: b.top / innerHeight, bottom: (b.top + b.height) / innerHeight, share: b.height / innerHeight }); }
    }
    return out.sort((a, b) => Math.abs(a.share - 0.7) - Math.abs(b.share - 0.7)).slice(0, 8);
  });
  assert.ok(Math.abs(rooms[0].share - 0.7) <= 0.07, `no room near 70 % of the height; nearest ${rooms[0].share.toFixed(2)}`);
  const middle = { near: [], wide: [] }, rim = { near: [], wide: [] }; let strips = 0;
  for (const q of rooms) {
    await run((r) => { const t = window.__t; t.fresh({ seed: r.seed, depth: r.depth, empty: true, player: true }); const m = t.act("map"), c = m.rooms.find((k) => k.id === r.id); t.placeNear(c.x, c.z, m); t.stand(1); }, q);
    const s = scene(await shot(await ready()));
    const add = (into, a, b) => { for (let y = Math.ceil(a * s.h); y < Math.floor(b * s.h); y++) for (let x = 0; x < s.w - 4; x += 2) { const v = luma(s.at(x, y)); into.near.push(Math.abs(v - luma(s.at(x + 1, y)))); into.wide.push(Math.abs(v - luma(s.at(x + 4, y)))); } };
    add(middle, 0.4, 0.6);
    // Rows of room floor outside the central 60 %, up to the central 80 % (R15).
    for (const [a, b] of [[Math.max(0.1, q.top), 0.2], [0.8, Math.min(0.9, q.bottom)]]) if (b - a >= 0.02) { add(rim, a, b); strips++; }
  }
  assert.ok(strips >= 2, `${strips} strips of room floor lie outside the central 60 %`);
  const crisp = (b) => quantile(b.near, 0.99) / quantile(b.wide, 0.99);
  assert.ok(crisp(rim) > crisp(middle) * 0.85, `room edge sharpness ${crisp(rim).toFixed(2)}, middle ${crisp(middle).toFixed(2)}`);
});

test("S18 no haze lifts the blacks and no glow washes out the frame", T, async () => {
  for (let depth = 1; depth <= 4; depth++) {
    await run((d) => { window.__t.fresh({ seed: 2, depth: d }); window.__t.step(4); }, depth);
    const image = await shot(await ready()), all = [];
    for (let y = 0; y < image.h; y += 4) for (let x = 0; x < image.w; x += 4) all.push(luma(image.at(x, y)));
    // R8 puts unlit floor at 40 or less, so the darkest tenth of a clear frame is below it.
    assert.ok(quantile(all, 0.1) <= 40, `depth ${depth}: the darkest tenth has luma ${quantile(all, 0.1).toFixed(0)}`);
    assert.ok(all.filter((v) => v > 200).length / all.length < 0.05, `depth ${depth}: glare covers more than 5 % of the frame`);
  }
});

test("S20 a puddle's warm reflection follows the torch", T, async () => {
  const puddle = await run(() => {
    const t = window.__t; t.calibrate();
    for (const depth of [2, 1, 3, 4]) { t.fresh({ seed: 1, depth, empty: true, player: true }); const map = t.act("map");
      for (const p of map.props.filter((k) => /puddle/i.test(k.kind))) { const c = t.toCamera(), sides = [1, -1].map((k) => ({ x: p.x - k * c.z * 2, z: p.z + k * c.x * 2 })); if (sides.every((q) => t.onFloor(q, map) && t.clear(q.x, q.z, 0.45, map))) return { x: p.x, z: p.z, sides, dir: { x: -c.z, z: c.x } }; } }
    return null;
  });
  assert.ok(puddle, "no puddle with room on both sides at depths 1-4");
  const centre = [];
  for (const side of puddle.sides) {
    const grid = await run(([p, q]) => { const t = window.__t; t.act("place", { ...q, facing: t.facing(p.x - q.x, p.z - q.z) }); t.stand(1); const out = [];
      for (let u = -0.6; u <= 0.6; u += 0.1) for (let v = -0.6; v <= 0.6; v += 0.1) { const s = t.act("project", { x: p.x + u, y: t.st().hero.y, z: p.z + v }); out.push({ sx: s.x, sy: s.y, along: u * p.dir.x + v * p.dir.z }); } return out; }, [puddle, side]);
    const c = colours(await shot(await ready()), grid), warm = c.map(([r, , b]) => Math.max(0, r - b)), top = quantile(warm, 0.8);
    const bright = grid.filter((_, i) => warm[i] >= top && warm[i] > 0); assert.ok(bright.length, "the puddle reflects nothing warm"); centre.push(mean(bright.map((g) => g.along)));
  }
  assert.ok(centre[0] - centre[1] > 0.1, `the reflection sits at ${centre.map((c) => c.toFixed(2))} m for a torch on either side`);
});

test("S25 the walking hero changes pose and the torch sways", T, async () => {
  const crops = [];
  await run(() => { const t = window.__t; t.duel({ radius: 3 }); });
  for (let i = 0; i < 4; i++) {
    const box = await run(() => { const t = window.__t, a = t.toCamera(); t.steer(-a.z, a.x); t.step(0.1); return t.st().view.heroBox; });
    const image = await shot(await ready()), px = [];
    for (let v = 0; v < 20; v++) for (let u = 0; u < 12; u++) px.push(luma(image.at(box.left + ((u + 0.5) / 12) * box.width, box.top + ((v + 0.5) / 20) * box.height)));
    crops.push(px);
  }
  for (let i = 1; i < 4; i++) { const change = mean(crops[i].map((v, k) => Math.abs(v - crops[i - 1][k]))); assert.ok(change > 3, `walk phase ${i + 1} looks like the one before (mean change ${change.toFixed(1)})`); }
});

test("S26 each of the three strokes draws an arc", T, async () => {
  const spread = [];
  for (const swings of [1, 2, 3]) {
    const ring = () => run(() => { const t = window.__t, h = t.st().hero, out = []; for (let a = -60; a <= 60; a += 6) for (const d of [0.9, 1.1, 1.3]) for (const y of [0.7, 1, 1.3]) { const p = t.act("project", { x: h.x + d * Math.cos((a * Math.PI) / 180), y: h.y + y, z: h.z + d * Math.sin((a * Math.PI) / 180) }); out.push({ sx: p.x, sy: p.y }); } return out; });
    await run((n) => { const t = window.__t; t.duel({ radius: 3 }); t.stand(0.5); for (let i = 1; i < n; i++) { t.tap("attack", 2); t.step(0.3 - 2 * t.DT); } }, swings);
    const points = await ring(), before = lumas(colours(await shot(await ready()), points)); let most = 0;
    await run(() => window.__t.act("input", { x: 0, z: 0, attack: true, dodge: false }));
    for (let i = 0; i < 8; i++) { await run((k) => { const t = window.__t; t.frame(); t.frame(); if (k === 0) t.idle(); }, i); const now = lumas(colours(await shot(await ready()), points)); most = Math.max(most, now.filter((v, k) => v - before[k] > 25).length / now.length); }
    spread.push(most);
  }
  assert.ok(spread.every((s) => s >= 0.1), `brightened share of the arc in front, per stroke: ${spread.map((s) => s.toFixed(2))}`);
});

test("S29 a struck monster flashes white", T, async () => {
  const white = async () => { const box = await run(() => { const t = window.__t, m = t.st().monsters[0], y = t.st().hero.y, a = t.act("project", { x: m.x, y: y + 1.7, z: m.z }), b = t.act("project", { x: m.x, y: y + 0.1, z: m.z }); return { x: a.x, top: a.y, bottom: b.y }; });
    const image = await shot(await ready()); let n = 0, all = 0; for (let y = box.top; y < box.bottom; y += 2) for (let x = box.x - 14; x < box.x + 14; x += 2) { const c = image.at(x, y); all++; if (luma(c) > 190 && Math.max(...c) - Math.min(...c) < 60) n++; } return n / all; };
  await run(() => { const t = window.__t, a = t.duel(); t.spawn("skeleton", a.x + 1.2, a.z, 1); t.frame(); });
  const before = await white();
  const hit = await run(() => { const t = window.__t, from = t.st().time; t.act("input", { x: 0, z: 0, attack: true, dodge: false }); for (let i = 0; i < 40; i++) { if (i === 2) t.idle(); t.frame(); if (t.events(from).some((e) => e.type === "hit")) return true; } return false; });
  assert.ok(hit, "the stroke hits"); const after = await white();
  assert.ok(after > before + 0.1, `white share of the monster: ${before.toFixed(2)}, then ${after.toFixed(2)}`);
});

test("S30 remains still lie on the floor 20 s after a kill", T, async () => {
  const at = await run(() => { const t = window.__t, a = t.duel({ radius: 3 }); t.stand(1); return a; });
  const patch = (c) => run(([p]) => { const t = window.__t, out = []; for (let u = -0.7; u <= 0.7; u += 0.1) for (let v = -0.7; v <= 0.7; v += 0.1) { const s = t.act("project", { x: p.x + u, y: t.st().hero.y, z: p.z + v }); out.push({ sx: s.x, sy: s.y }); } return out; }, [c]);
  const grab = async (c) => lumas(colours(await shot(await ready()), await patch(c)));
  const site = { x: at.x + 1.6, z: at.z }, other = { x: at.x - 1.6, z: at.z }, before = [await grab(site), await grab(other)];
  const dead = await run((a) => { const t = window.__t; t.slay(t.spawn("skeleton", a.x + 1.6, a.z)); t.stand(2); const k = t.events().find((e) => e.type === "kill"); return { found: !!k, x: k.x, z: k.z }; }, at);
  assert.ok(dead.found);
  await run((a) => { const t = window.__t; t.stand(18); t.act("place", { x: a.x, z: a.z, facing: t.facing(1, 0) }); t.stand(1); }, at);
  const after = [await grab(site), await grab(other)];
  // Relief of the patch against its own brightness, so flicker cancels out.
  const change = [0, 1].map((i) => { const p = before[i], q = after[i], k = mean(q) / mean(p); return quantile(q.map((v, j) => Math.abs(v - p[j] * k)), 0.9); });
  assert.ok(change[0] > change[1] * 1.5 && change[0] > 6, `change at the kill ${change[0].toFixed(1)}, on untouched floor ${change[1].toFixed(1)}`);
});

test("S35 each monster shows bright eyes and a rim on unlit floor", T, async () => {
  const faint = [];
  for (const kind of ["skeleton", "rat", "slime", "boss"]) {
    await standBack(1, 2);
    const spot = await run((k) => {
      const t = window.__t, map = t.act("map"), h = t.st().hero; let best = null;
      for (const a of [...map.rooms, ...map.corridors]) for (let x = a.x - a.w / 2 + 1; x < a.x + a.w / 2 - 0.5; x += 0.5) for (let z = a.z - a.d / 2 + 1; z < a.z + a.d / 2 - 0.5; z += 0.5) {
        const gap = Math.hypot(x - h.x, z - h.z), p = t.act("project", { x, y: h.y, z });
        if (gap < h.torchRadius + 1 || p.x < 80 || p.x > innerWidth - 80 || p.y < 140 || p.y > innerHeight - 80 || !t.clear(x, z, 0.9, map)) continue;
        const fire = Math.min(...map.flames.map((f) => Math.hypot(f.x - x, f.z - z))); if (!best || fire > best.fire) best = { x, z, fire };
      }
      if (!best) return null;
      const c = t.toCamera(), y = h.y; t.probe = best; t.probeKind = k; t.probeFacing = t.facing(c.x, c.z);
      const top = t.act("project", { ...best, y: y + 1.6 }), low = t.act("project", { ...best, y }); return { x: low.x, top: top.y, bottom: low.y + 8 };
    }, kind);
    assert.ok(spot, "no unlit floor in view");
    const read = async () => { const image = await shot(await ready()), out = []; for (let y = spot.top; y < spot.bottom; y += 2) for (let x = spot.x - 30; x < spot.x + 30; x += 2) out.push(luma(image.at(x, y))); return out; };
    const bare = await read();
    await run(() => { const t = window.__t; t.act("spawn", { kind: t.probeKind, x: t.probe.x, z: t.probe.z, facing: t.probeFacing }); t.frame(); });
    const with_ = await read(), gain = with_.map((v, i) => v - bare[i]);
    const eyes = gain.filter((g) => g > 40).length, rim = gain.filter((g) => g > 8).length;
    if (eyes < 2 || rim < 12) faint.push(`${kind}: ${eyes} eye pixels, ${rim} rim pixels`);
  }
  assert.deepEqual(faint, []);
});

test("S58 two purchases of each upgrade show: more hearts, another blade, a wider pool", T, async () => {
  // A spot without fire within 6 m, and floor in its sight at 0.9 x the new radius.
  const site = await run(() => {
    const t = window.__t; t.calibrate(); t.fresh({ seed: 1, empty: true, player: true });
    const old = t.st().hero; for (const u of ["hearts", "sword", "torch"]) t.buy(u, 2);
    const now = t.st().hero, r = now.torchRadius * 0.9;
    for (let n = 0; n < 24; n++) {
      const seed = 1 + (n >> 2), depth = 1 + (n % 4); t.fresh({ seed, depth, empty: true, player: true });
      const map = t.act("map"), spots = [];
      for (const a of [...map.rooms, ...map.corridors]) for (let x = a.x - a.w / 2 + 0.5; x < a.x + a.w / 2; x += 0.5) for (let z = a.z - a.d / 2 + 0.5; z < a.z + a.d / 2; z += 0.5) {
        if (!t.clear(x, z, 0.5, map) || map.flames.some((f) => Math.hypot(f.x - x, f.z - z) < 6)) continue;
        const ring = []; for (let k = 0; k < 48; k++) { const p = { x: x + r * Math.cos((k * Math.PI) / 24), z: z + r * Math.sin((k * Math.PI) / 24) }; if (t.onFloor(p, map) && t.clear(p.x, p.z, 0.15, map, 0) && t.sees({ x, z }, p, map)) ring.push(p); }
        spots.push({ x, z, ring });
      }
      const best = spots.sort((a, b) => b.ring.length - a.ring.length)[0];
      if (best && best.ring.length >= 4) return { seed, depth, ...best, old, now };
    }
    return null;
  });
  assert.ok(site, "seeds 1-6, depths 1-4 have no spot without fire within 6 m");
  assert.equal(site.now.maxHealth, site.old.maxHealth + 2); assert.ok(site.now.swordLevel > site.old.swordLevel && site.now.torchRadius > site.old.torchRadius);

  // Medians over several frames cancel flicker and breathing.
  const look = async (upgrades) => {
    const view = await run(([s, ups]) => {
      const t = window.__t; t.fresh({ seed: s.seed, depth: s.depth, empty: true, player: true }); for (const u of ups) t.buy(u, 2);
      t.act("place", { x: s.x, z: s.z, facing: t.facing(1, 0) }); t.stand(1.5); const y = t.st().hero.y;
      return { box: t.st().view.heroBox, hearts: document.querySelector("#hud-hearts").getAttribute("aria-label"), ring: s.ring.map((p) => { const q = t.act("project", { ...p, y }); return { sx: q.x, sy: q.y }; }) };
    }, [site, upgrades]);
    const b = view.box, cells = [], frames = [], rings = [];
    for (let y = b.top - b.height * 0.2; y < b.top + b.height * 1.1; y += 2) for (let x = b.left - b.width * 0.5; x < b.left + b.width * 1.5; x += 2) cells.push([x, y]);
    for (let i = 0; i < 10; i++) { await run(() => { window.__t.idle(); window.__t.step(0.15); }); const image = await shot(await ready()); frames.push(cells.map(([x, y]) => luma(image.at(x, y)))); rings.push(...lumas(colours(image, view.ring))); }
    const still = (list) => cells.map((_, k) => median(list.map((f) => f[k])));
    return { hero: still(frames), halves: [still(frames.filter((_, i) => i % 2)), still(frames.filter((_, i) => !(i % 2)))], ring: median(rings), hearts: view.hearts };
  };
  const plain = await look([]), sword = await look(["sword"]), all = await look(["hearts", "sword", "torch"]);
  const most = (label) => Number(label.match(/\d+(?:\.\d+)?/g)[1]);
  assert.equal(most(all.hearts), most(plain.hearts) + 2, `hearts label: "${plain.hearts}", then "${all.hearts}"`);
  const differ = (p, q) => { const k = mean(q) / mean(p); return q.filter((v, i) => Math.abs(v - p[i] * k) > 20).length; };
  const noise = Math.max(differ(...plain.halves), differ(...sword.halves)), blade = differ(plain.hero, sword.hero);
  assert.ok(blade >= noise + 8, `the better sword changes ${blade} scene pixels of the hero, standing still changes ${noise}`);
  assert.ok(all.ring > plain.ring * 1.1, `floor at 0.9 x the new radius: luma ${plain.ring.toFixed(1)}, then ${all.ring.toFixed(1)}`);
});

test("S37 a pedestal the hero can afford is lit, otherwise dark", T, async () => {
  const glow = [];
  for (const gold of [0, 99999]) {
    const points = await run((g) => { const t = window.__t; t.fresh({ seed: 1, empty: true, player: true }); const map = t.act("map"), c = map.shrine[1], r = map.rooms.find((q) => q.role === "stairs"), d = Math.hypot(r.x - c.x, r.z - c.z) || 1;
      t.placeNear(c.x + ((r.x - c.x) / d) * 3, c.z + ((r.z - c.z) / d) * 3, map); t.act("set", { gold: g }); t.stand(1);
      return map.shrine.map((p) => [0, 0.3, 0.6, 0.9].flatMap((y) => [-6, 0, 6].map((u) => { const s = t.act("project", { x: p.x, y: t.st().hero.y + y, z: p.z }); return { sx: s.x + u, sy: s.y }; }))); }, gold);
    const image = await shot(await ready()); glow.push(points.map((p) => mean(lumas(colours(image, p)))));
  }
  glow[0].forEach((dark, i) => assert.ok(glow[1][i] > dark * 1.15, `pedestal ${i}: luma ${dark.toFixed(0)} without gold, ${glow[1][i].toFixed(0)} with`));
});
