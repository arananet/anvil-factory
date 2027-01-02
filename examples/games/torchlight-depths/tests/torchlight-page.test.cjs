// Torchlight Depths: loading, window, input hand-over, HUD, text and sound.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const G = require("./helpers/game.cjs");
const { open, DESKTOP, PHONE } = G;
after(G.close);
const T = { timeout: 120000 };
const SOUNDS = ["footstep", "torch", "swing", "hit", "squeal", "coin", "unlock", "stairs", "drone"];
const state = (page) => page.evaluate(() => window.__game.state());
const step = (page, s) => page.evaluate((n) => window.__t.step(n), s);

test("S1 opened from file:// without a network, the game runs and requests nothing else", T, async () => {
  const page = await open({ paused: false, context: { offline: true } });
  await page.waitForTimeout(5000);
  assert.ok((await state(page)).time > 0);
  assert.equal(page.requests.length, 1, `requests: ${page.requests.join(", ")}`);
});

test("S2 a fresh page plays itself for 10 s without an error", T, async () => {
  const page = await open({ paused: false, pixels: true });
  let walked = 0, last = (await state(page)).hero;
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(500);
    const s = await state(page);
    assert.equal(s.mode, "attract"); assert.equal(s.phase, "play");
    walked += Math.hypot(s.hero.x - last.x, s.hero.z - last.z); last = s.hero;
  }
  assert.ok(walked >= 2, `the hero walked ${walked.toFixed(2)} m`);
  assert.deepEqual(page.problems, []);
});

test("S3 the canvas follows the window without scrolling or distortion", T, async () => {
  const page = await open({ paused: false });
  for (const [size, low] of [[PHONE, 0.07], [{ width: 1920, height: 1080 }, 0.08]]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(500);
    const got = await page.evaluate(() => {
      const b = document.querySelector("#game").getBoundingClientRect(), d = document.scrollingElement, v = window.__game.state().view;
      return { box: [b.left, b.top, b.width, b.height], over: [d.scrollWidth - innerWidth, d.scrollHeight - innerHeight], hero: v.heroBox.height / innerHeight };
    });
    assert.deepEqual(got.box, [0, 0, size.width, size.height]);
    assert.ok(got.over.every((n) => n <= 0), `the document scrolls by ${got.over}`);
    assert.ok(got.hero >= low && got.hero <= 0.12, `hero height is ${(got.hero * 100).toFixed(1)} % at ${size.width}x${size.height}`);
  }
});

test("S5 a 10 s freeze is dropped, not simulated", T, async () => {
  const page = await open({ paused: false });
  await page.waitForTimeout(1000);
  const r = await page.evaluate(() => new Promise((done) => {
    const before = window.__game.state().time, t0 = performance.now();
    while (performance.now() - t0 < 10000);
    const end = performance.now();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const s = window.__game.state();
      done({ gained: s.time - before, since: (performance.now() - end) / 1000, solid: window.__t.overlap(s, window.__game.act("map")).solid });
    }));
  }));
  assert.ok(r.gained > 0, "the game did not resume");
  assert.ok(r.gained <= 0.25 + r.since + 0.02, `game time jumped ${r.gained.toFixed(2)} s`);
  assert.ok(r.solid.by <= 0.05, `${r.solid.who} is inside ${r.solid.what}`);
});

// Presses real keys while stepping the paused clock, so timing is exact.
async function calm(page, seconds = 1.5) {
  await page.evaluate((s) => { window.__t.fresh({ seed: 1, empty: true }); window.__t.step(s); }, seconds);
}
const DIRECTIONS = { KeyD: [1, 0], ArrowRight: [1, 0], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1] };
const centre = (page) => page.evaluate(() => {
  const t = window.__t; t.fresh({ seed: 1, empty: true, player: true });
  const a = t.arena(2.5); t.act("place", { x: a.x, z: a.z, facing: 0 }); t.step(0.3);
});
const travel = (page, seconds) => page.evaluate((s) => {
  const t = window.__t, a = t.st().hero; t.step(s); const b = t.st().hero;
  const p = t.act("project", { x: a.x, y: 0, z: a.z }), q = t.act("project", { x: b.x, y: 0, z: b.z });
  return { dx: q.x - p.x, dy: q.y - p.y, turn: Math.abs(Math.atan2(Math.sin(b.facing - t.facing(b.x - a.x, b.z - a.z)), Math.cos(b.facing - t.facing(b.x - a.x, b.z - a.z)))), metres: Math.hypot(b.x - a.x, b.z - a.z) };
}, seconds);
function along(got, [x, y], what) {
  const main = x ? got.dx * x : got.dy * y, side = Math.abs(x ? got.dy : got.dx);
  assert.ok(got.metres > 0.4, `${what} moved the hero ${got.metres.toFixed(2)} m in 0.4 s`);
  assert.ok(main > 0 && side < main * 0.3, `${what} moved the hero ${got.dx.toFixed(0)},${got.dy.toFixed(0)} px on screen`);
  assert.ok(got.turn < 0.3, `${what}: facing is ${got.turn.toFixed(2)} rad off the walking direction (0 looks along +z, growing toward +x)`);
}

test("S47 WASD and arrows move on screen, Space attacks, Shift dodges, the page never scrolls", T, async () => {
  const page = await open();
  for (const [key, want] of Object.entries(DIRECTIONS)) {
    await centre(page);
    await page.keyboard.down(key);
    const got = await travel(page, 0.4);
    await page.keyboard.up(key);
    along(got, want, key);
  }
  for (const [key, action] of [["Space", "attack"], ["ShiftLeft", "dodge"]]) {
    await centre(page);
    await page.keyboard.down(key);
    const seen = await page.evaluate(() => { const t = window.__t, a = []; for (let i = 0; i < 6; i++) a.push(t.frame().hero.action); return a; });
    await page.keyboard.up(key);
    assert.ok(seen.includes(action), `${key} gave ${seen}`);
  }
  const prevented = await page.evaluate(() => ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].filter((code) =>
    document.body.dispatchEvent(new KeyboardEvent("keydown", { code, key: code === "Space" ? " " : code, bubbles: true, cancelable: true }))));
  assert.deepEqual(prevented, [], "keys that still scroll the page");
});

test("S47 a gamepad moves, attacks and dodges", T, async () => {
  const page = await open({ init: () => {
    const button = () => ({ pressed: false, touched: false, value: 0 });
    window.__pad = { id: "test", index: 0, connected: true, mapping: "standard", timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, button) };
    navigator.getGamepads = () => [window.__pad, null, null, null];
  } });
  const pad = (axes, pressed) => page.evaluate(([a, b]) => {
    window.__pad.axes = [...a, 0, 0]; window.__pad.timestamp++;
    window.__pad.buttons.forEach((k, i) => { k.pressed = k.touched = i === b; k.value = i === b ? 1 : 0; });
  }, [axes, pressed]);
  for (const axes of [[1, 0], [0, -1]]) {
    await centre(page); await pad(axes);
    along(await travel(page, 0.4), axes, `stick ${axes}`);
    await pad([0, 0]);
  }
  for (const [index, action] of [[0, "attack"], [1, "dodge"]]) {
    await centre(page); await pad([0, 0], index);
    const seen = await page.evaluate(() => { const t = window.__t, a = []; for (let i = 0; i < 6; i++) a.push(t.frame().hero.action); return a; });
    await pad([0, 0]);
    assert.ok(seen.includes(action), `button ${index} gave ${seen}`);
  }
});

test("S48 the first key, click or touch only takes over; the run is kept", T, async () => {
  const page = await open({ context: { hasTouch: true } });
  const inputs = {
    Space: async () => { await page.keyboard.down("Space"); await step(page, 0.05); await page.keyboard.up("Space"); },
    ShiftLeft: async () => { await page.keyboard.down("ShiftLeft"); await step(page, 0.05); await page.keyboard.up("ShiftLeft"); },
    click: () => page.mouse.click(640, 500), touch: () => page.touchscreen.tap(640, 500),
    "W for 100 ms": async () => { await page.keyboard.down("KeyW"); await step(page, 0.1); await page.keyboard.up("KeyW"); },
  };
  for (const [name, press] of Object.entries(inputs)) {
    await calm(page);
    const before = await state(page);
    assert.equal(before.mode, "attract", `${name}: the run starts in attract mode`);
    await press();
    const taken = await step(page, 0.1);
    const later = await step(page, 0.5);
    assert.equal(taken.mode, "player", `${name} takes over`);
    for (const key of ["depth", "gold", "slain", "seed"]) assert.equal(later[key], before[key], `${name} keeps ${key}`);
    assert.ok(Math.hypot(taken.hero.x - before.hero.x, taken.hero.z - before.hero.z) <= 0.5, `${name} moved the hero beyond a stop`);
    assert.ok(Math.hypot(later.hero.x - taken.hero.x, later.hero.z - taken.hero.z) <= 0.1, `${name} keeps the hero moving`);
    const acted = await page.evaluate((t) => window.__t.events(t).filter((e) => /^(swing|dodge)$/.test(e.type)).length, before.time);
    assert.equal(acted, 0, `${name} caused an action`);
  }
});

test("S48 after the take-over Space swings, and W held for 500 ms moves", T, async () => {
  const page = await open();
  await calm(page);
  await page.keyboard.down("Space"); await step(page, 0.5);
  assert.equal(await page.evaluate(() => window.__t.events(1.5).filter((e) => e.type === "swing").length), 0, "the first press stays swallowed while held");
  await page.keyboard.up("Space"); await step(page, 0.05);
  await page.keyboard.down("Space"); await step(page, 0.1); await page.keyboard.up("Space");
  assert.equal(await page.evaluate(() => window.__t.events(1.5).filter((e) => e.type === "swing").length), 1);
  await page.evaluate(() => { const t = window.__t; t.fresh({ seed: 1, empty: true }); const a = t.arena(2.5); t.act("place", { x: a.x, z: a.z, facing: 0 }); });
  const before = await state(page);
  await page.keyboard.down("KeyW"); const s = await step(page, 0.5); await page.keyboard.up("KeyW");
  assert.equal(s.mode, "player");
  assert.ok(Math.hypot(s.hero.x - before.hero.x, s.hero.z - before.hero.z) > 0.5, "W held for 500 ms moves the hero");
});

test("S49 a first-time viewer walks into a wall, fights, lets go and gets the demo back", T, async () => {
  const page = await open();
  await page.evaluate(() => { window.__t.calibrate(); window.__t.fresh({ seed: 1 }); window.__t.step(1); });
  await page.keyboard.down("KeyD");
  const blocked = await page.evaluate(() => {
    const t = window.__t; let worst = -1, still = 0;
    for (let i = 0; i < 480; i++) { // D held for 8 s always meets something solid
      const a = t.st(), b = t.act("step", { seconds: t.DT });
      if (i % 30 === 0) t.act("set", { health: b.hero.maxHealth });
      worst = Math.max(worst, t.overlap(b, t.act("map")).solid.by);
      if (Math.hypot(b.hero.x - a.hero.x, b.hero.z - a.hero.z) < 0.01) still++;
    }
    return { worst, still, mode: t.st().mode };
  });
  assert.equal(blocked.mode, "player", "a held key never hands back");
  assert.ok(blocked.worst <= 0.05 && blocked.still > 10, `held into a wall: overlap ${blocked.worst.toFixed(3)}, ${blocked.still} still frames`);
  await page.keyboard.up("KeyD");
  await page.keyboard.down("KeyA"); const away = await travel(page, 0.5); await page.keyboard.up("KeyA");
  assert.ok(away.metres > 0.3, "the hero turns away from the wall");
  await page.evaluate(() => {
    const t = window.__t, h = t.st().hero, map = t.act("map");
    const at = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: h.x + 1.3 * Math.cos(k * 0.785), z: h.z + 1.3 * Math.sin(k * 0.785) }))
      .find((p) => t.onFloor(p, map) && t.clear(p.x, p.z, 0.5, map));
    t.slay(t.act("spawn", { kind: "skeleton", x: at.x, z: at.z, facing: 0 }));
  });
  await page.keyboard.down("KeyA"); await step(page, 0.1); await page.keyboard.up("KeyA");
  const left = await step(page, 4.9);
  assert.equal(left.mode, "player", "still the viewer's hero after 4.9 s");
  const back = await page.evaluate(() => {
    const t = window.__t; let jump = 0, a = t.st();
    for (let i = 0; i < 18; i++) { const b = t.frame(); jump = Math.max(jump, Math.hypot(b.hero.x - a.hero.x, b.hero.z - a.hero.z)); a = b; }
    const mode = a.mode, from = a.time;
    t.step(6);
    return { jump, mode, from, progress: t.st().ai.lastProgressAt, run: t.st().seed === a.seed };
  });
  assert.equal(back.mode, "attract");
  assert.ok(back.jump < 0.35, `the hero jumped ${back.jump.toFixed(2)} m at the hand-back`);
  assert.ok(back.run && back.progress > back.from, "the AI makes progress within 6 s");
});

test("S49 a key held for 10 s never hands back", T, async () => {
  const page = await open();
  await calm(page);
  await page.keyboard.down("KeyD");
  assert.equal((await step(page, 10)).mode, "player");
  await page.keyboard.up("KeyD");
});

test("S49 mouse movement alone is no input; clicks and touches are", T, async () => {
  const page = await open({ context: { hasTouch: true } });
  const wander = async (seconds) => { for (let t = 0; t < seconds - 1e-9; t += 0.4) { await page.mouse.move(300 + 200 * (t % 2), 300 + 90 * t); await step(page, 0.4); } return state(page); };
  await calm(page);
  assert.equal((await wander(2)).mode, "attract", "moving the mouse takes over");
  for (const press of [() => page.mouse.click(640, 500), () => page.touchscreen.tap(640, 500)]) {
    await calm(page);
    await press(); await step(page, 4); await press();
    assert.equal((await step(page, 4)).mode, "player", "a second press restarts the 5 s");
    assert.equal((await wander(1.6)).mode, "attract", "moving the mouse keeps the controls");
  }
});

const digits = (text) => (text.match(/\d+/g) || []).map(Number);
const hud = (page) => page.evaluate(() => {
  const text = (id) => document.querySelector(id).innerText;
  const hearts = document.querySelector("#hud-hearts"), s = window.__game.state();
  return { gold: text("#hud-gold"), depth: text("#hud-depth"), slain: text("#hud-slain"), hearts: hearts.getAttribute("aria-label") || "",
    want: { gold: s.gold, depth: s.depth, slain: s.slain, health: s.hero.health, maxHealth: s.hero.maxHealth } };
});
function agrees(h, when) {
  for (const k of ["gold", "depth", "slain"]) assert.ok(digits(h[k]).includes(h.want[k]), `${when}: HUD ${k} reads "${h[k]}", state says ${h.want[k]}`);
  const shown = (h.hearts.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  assert.deepEqual(shown, [h.want.health, h.want.maxHealth], `${when}: #hud-hearts aria-label reads "${h.hearts}"`);
}

test("S50 death in player mode shows the card, ignores keys and starts a fresh run", T, async () => {
  const page = await open();
  const start = await page.evaluate(() => { window.__t.calibrate(); return window.__t.fresh({ seed: 1, depth: 2, player: true }); });
  const death = await page.evaluate(() => {
    const t = window.__t, a = t.arena(2); t.act("place", { x: a.x, z: a.z, facing: 0 });
    t.act("set", { health: 1, potions: 0 }); t.act("spawn", { kind: "skeleton", x: a.x + 1.2, z: a.z, facing: 0 });
    const s = t.stand(15, (n) => n.phase === "dead");
    return { ...s, log: t.events().filter((e) => e.type === "death").length };
  });
  assert.equal(death.phase, "dead"); assert.equal(death.log, 1);
  await step(page, 0.1);
  const card = page.locator("#death-card");
  assert.ok(await card.isVisible(), "#death-card is visible");
  const shown = digits(await card.innerText());
  assert.ok(shown.includes(death.depth) && shown.includes(death.slain), `card shows ${shown}, run reached depth ${death.depth} with ${death.slain} slain`);
  let waited = 0.1, now = death;
  while (waited < 6 && now.seed === death.seed) {
    await page.keyboard.press("Space"); await page.keyboard.press("ShiftLeft");
    now = await step(page, 0.1); waited += 0.1;
  }
  assert.ok(Math.abs(waited - 4) <= 0.25, `the card stood for ${waited.toFixed(1)} s`);
  assert.equal(await card.isVisible(), false);
  assert.notEqual(now.seed, start.seed);
  assert.deepEqual([now.depth, now.slain, now.phase, now.hero.health], [1, 0, "play", now.hero.maxHealth]);
  assert.equal(await page.evaluate(() => window.__t.events().filter((e) => /^(swing|dodge)$/.test(e.type)).length), 0, "keys during the card do nothing");
  assert.equal((await step(page, 5.2)).mode, "attract");
});

test("S51 the HUD matches the state after a kill, a coin, a hurt and a descent", T, async () => {
  const page = await open();
  agrees(await hud(page), "start");
  const goldBefore = await page.evaluate(() => {
    const t = window.__t, a = t.duel(); const id = t.spawn("skeleton", a.x + 1.3, a.z); const gold = t.st().gold;
    t.slay(id); t.step(2.5); return gold;
  });
  const fought = await hud(page);
  assert.ok(fought.want.slain === 1 && fought.want.gold > goldBefore, "the kill and its coins count");
  agrees(fought, "kill and coin");
  await page.evaluate(() => {
    const t = window.__t, a = t.duel(); t.spawn("skeleton", a.x + 1.3, a.z);
    t.stand(10, (s) => s.hero.health < s.hero.maxHealth);
  });
  const hurt = await hud(page);
  assert.ok(hurt.want.health < hurt.want.maxHealth); agrees(hurt, "hurt");
  await page.evaluate(() => {
    const t = window.__t; t.fresh({ seed: 1, empty: true });
    for (let i = 0; i < 240 && t.st().depth === 1; i++) t.step(0.5);
    t.step(2);
  });
  const down = await hud(page);
  assert.equal(down.want.depth, 2, "the hero descends within 120 s in an empty depth"); agrees(down, "descent");
});

for (const [name, viewport] of [["desktop", DESKTOP], ["phone", PHONE]])
  test(`S51 the HUD is legible and unclipped with extreme values on ${name}`, T, async () => {
    const page = await open({ viewport, pixels: true });
    await page.evaluate(() => {
      const t = window.__t; t.calibrate(); t.fresh({ seed: 1, depth: 99, empty: true, player: true });
      for (let i = 0; i < 20 && t.st().hero.maxHealth < 12; i++) {
        t.buy("hearts");
      }
      t.act("set", { gold: 99999 }); t.idle(); t.step(0.2);
      const walk = document.createTreeWalker(document.querySelector("#hud-slain"), NodeFilter.SHOW_TEXT); // no helper sets slain
      while (walk.nextNode()) walk.currentNode.data = walk.currentNode.data.replace(/\d+/, "9999");
    });
    const got = await page.evaluate(() => {
      const faces = [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, ""));
      return { max: window.__t.st().hero.maxHealth, parts: ["#hud-hearts", "#hud-gold", "#hud-depth", "#hud-slain"].map((id) => {
        const e = document.querySelector(id), b = e.getBoundingClientRect(), c = getComputedStyle(e);
        return { id, text: e.innerText, size: parseFloat(c.fontSize), font: c.fontFamily.split(",")[0].replace(/["']/g, "").trim(), faces, color: c.color,
          box: [b.left, b.top, b.right, b.bottom], clipped: e.scrollWidth > Math.ceil(b.width) + 1 || e.scrollHeight > Math.ceil(b.height) + 1 };
      }) };
    });
    assert.ok(got.max >= 12, `repeated purchases reached ${got.max} hearts`);
    for (const p of got.parts) {
      const [l, t, r, b] = p.box;
      assert.ok(r > l && l >= 0 && t >= 0 && r <= viewport.width && b <= viewport.height && !p.clipped, `${p.id} leaves the screen or is clipped: ${p.box}`);
      if (p.id === "#hud-hearts") continue;
      assert.ok(p.size >= 16, `${p.id} is ${p.size} px`);
      assert.ok(p.faces.includes(p.font), `${p.id} uses ${p.font}, embedded fonts are ${p.faces}`);
    }
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const [a, b] = [got.parts[i].box, got.parts[j].box];
      assert.ok(a[2] <= b[0] + 1 || b[2] <= a[0] + 1 || a[3] <= b[1] + 1 || b[3] <= a[1] + 1, `${got.parts[i].id} overlaps ${got.parts[j].id}`);
    }
    // Contrast against what really lies behind the glyphs.
    await page.addStyleTag({ content: "#hud *,#hud{color:transparent!important;text-shadow:none!important}" });
    const back = G.decode(await page.screenshot());
    const linear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const light = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    for (const p of got.parts.slice(1)) {
      const behind = [];
      for (let x = p.box[0] + 1; x < p.box[2] - 1; x += 2) for (let y = p.box[1] + 1; y < p.box[3] - 1; y += 2) behind.push(light(back.at(x, y)));
      const own = light(p.color.match(/[\d.]+/g).slice(0, 3).map(Number)), rear = G.quantile(behind, 0.9);
      const ratio = (Math.max(own, rear) + 0.05) / (Math.min(own, rear) + 0.05);
      assert.ok(ratio >= 4.5, `${p.id} contrast is ${ratio.toFixed(1)}:1`);
    }
  });

test("S51 the event line shows for 2-4 s on key_found and door_unlocked", T, async () => {
  const page = await open();
  const got = await page.evaluate(() => {
    const t = window.__t, out = {}; t.fresh({ seed: 1, empty: true });
    const line = document.querySelector("#event-line");
    const visible = () => line.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && line.innerText.trim() !== "";
    let current = null, before = visible();
    for (let i = 0; i < 1200; i++) {
      const s = t.step(0.1);
      for (const e of t.events(s.time - 0.1001)) if (e.type === "key_found" || e.type === "door_unlocked") { current = e.type; out[current] = { shown: 0, text: line.innerText }; }
      if (current && visible()) out[current].shown += 0.1;
      if (out.door_unlocked && !visible()) break;
    }
    return { before, out };
  });
  assert.equal(got.before, false, "the line is empty before any event");
  assert.ok(got.out.key_found && got.out.door_unlocked, `seen: ${Object.keys(got.out)}`);
  // The unlock line may replace the key line early, so only the last one has a lower bound.
  assert.ok(got.out.key_found.text && got.out.key_found.shown <= 4.1, JSON.stringify(got.out));
  assert.ok(got.out.door_unlocked.shown >= 1.9 && got.out.door_unlocked.shown <= 4.1, JSON.stringify(got.out));
});

test("S52 the title is gone after 2.5 s, clears the hero and never returns", T, async () => {
  const page = await open({ paused: false, init: () => {
    const log = (window.__title = []);
    const look = () => {
      const e = document.querySelector("#title");
      if (e && window.__game?.state) {
        const b = e.getBoundingClientRect(), on = e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && b.height > 0;
        log.push({ at: performance.now(), on, bottom: b.bottom / innerHeight, box: [b.left, b.top, b.right, b.bottom], hero: window.__game.state().view.heroBox });
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  } });
  await page.waitForTimeout(4000);
  const log = await page.evaluate(() => window.__title), on = log.filter((f) => f.on);
  assert.ok(on.length, "the title is shown at page load");
  const slack = Math.max(...log.slice(1).map((f, i) => f.at - log[i].at)); // one slow frame of this machine
  assert.ok(on.at(-1).at - on[0].at <= 2500 + slack, `the title stood for ${Math.round(on.at(-1).at - on[0].at)} ms`);
  assert.equal(log.at(-1).on, false);
  for (const f of on) {
    assert.ok(f.bottom <= 0.301, `the title reaches ${(f.bottom * 100).toFixed(0)} % of the height`);
    const h = f.hero, [l, t, r, b] = f.box;
    assert.ok(r <= h.left || l >= h.left + h.width || b <= h.top || t >= h.top + h.height, "the title crosses the hero");
  }
  for (const depth of [2, 1]) {
    await page.evaluate((d) => { window.__t.fresh({ seed: 3, depth: d }); window.__t.step(0.5); }, depth);
    assert.equal(await page.locator("#title").isVisible(), false, "the title returned on a fresh run");
  }
});

test("S53 no text exists outside the five named elements, in the page or the scene", T, async () => {
  const page = await open({ init: () => {
    window.__drawn = [];
    for (const name of ["fillText", "strokeText"]) {
      const real = CanvasRenderingContext2D.prototype[name];
      CanvasRenderingContext2D.prototype[name] = function (text, ...rest) { window.__drawn.push({ text: String(text), canvas: this.canvas }); return real.call(this, text, ...rest); };
    }
  } });
  const got = await page.evaluate((ids) => {
    const t = window.__t, stray = new Set(); t.fresh({ seed: 1 });
    const allowed = (n) => n.closest?.(ids.join(","));
    for (let i = 0; i < 180; i++) {
      t.step(1);
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const n = walk.currentNode, e = n.parentElement;
        if (n.data.trim() && !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName) && !allowed(e) && e.checkVisibility()) stray.add(n.data.trim());
      }
    }
    const log = t.act("events", { since: 0 }).map((e) => e.type);
    return { stray: [...stray], drawn: window.__drawn.filter((d) => !allowed(d.canvas)).map((d) => d.text), descended: log.includes("descend") || t.st().depth > 1, died: log.includes("death") };
  }, G.TEXTS);
  assert.deepEqual(got.stray, []); assert.deepEqual(got.drawn, [], "text drawn into a texture");
  assert.ok(got.descended, "the 3 min cover the shrine room and a descent");
});

const countAudio = () => {
  window.__contexts = 0;
  for (const name of ["AudioContext", "webkitAudioContext"]) {
    const Real = window[name];
    if (Real) window[name] = class extends Real { constructor(...a) { super(...a); window.__contexts++; } };
  }
};

test("S54 sound waits for the hint, and the hint only enables sound", T, async () => {
  for (const viewport of [DESKTOP, PHONE]) {
    const page = await open({ paused: false, viewport, init: countAudio });
    await page.waitForTimeout(1500);
    const quiet = await page.evaluate(() => ({ n: window.__contexts, a: window.__game.state().audio, t: window.__game.state().time }));
    assert.equal(quiet.n, 0, "an audio context exists before the click");
    assert.equal(quiet.a.enabled, false); assert.ok(quiet.t > 0);
    const hint = page.locator("#sound-hint"), box = await hint.boundingBox();
    assert.match(await hint.innerText(), /^\s*click for sound\s*$/i);
    assert.ok(box.width >= 44 && box.height >= 44, `the hint is ${box.width}x${box.height}`);
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height);
    for (const id of ["#hud-hearts", "#hud-gold", "#hud-depth", "#hud-slain"]) {
      const b = await page.locator(id).boundingBox();
      assert.ok(b.x >= box.x + box.width || b.x + b.width <= box.x || b.y >= box.y + box.height || b.y + b.height <= box.y, `the hint covers ${id}`);
    }
    await hint.click();
    await page.waitForFunction(() => window.__game.state().audio.contextState === "running", null, { timeout: 5000 });
    const s = await state(page);
    assert.equal(s.audio.enabled, true); assert.equal(s.mode, "attract", "the hint does not take over the hero");
    assert.equal(await hint.isVisible(), false); assert.deepEqual(page.problems, []);
  }
});

test("S55 every named sound plays during the first minute", T, async () => {
  const page = await open({ init: countAudio });
  await page.locator("#sound-hint").click();
  await page.waitForFunction(() => window.__game.state().audio.contextState === "running", null, { timeout: 5000 });
  const played = await page.evaluate(() => {
    const t = window.__t; t.fresh({ seed: 1 });
    const first = { ...t.st().audio.played };
    for (let i = 0; i < 75; i++) t.step(1);
    return { first, now: t.st().audio.played };
  });
  for (const name of SOUNDS) assert.ok(played.now[name] >= 1, `${name} was played ${played.now[name]} times`);
  assert.ok(played.now.footstep > (played.first.footstep || 0), "footsteps follow the walk");
});

test("S55 a hit sound plays in every step that logs a hit", T, async () => {
  const page = await open();
  await page.locator("#sound-hint").click();
  await page.waitForFunction(() => window.__game.state().audio.contextState === "running", null, { timeout: 5000 });
  const got = await page.evaluate(() => {
    const t = window.__t, silent = []; let hits = 0, s = t.fresh({ seed: 1 }); // the 70 s of S38
    for (let i = 0; i < 70 * 60; i++) {
      const before = s; s = t.frame();
      if (!t.events(s.time - 0.05).some((e) => e.type === "hit" && e.t > before.time)) continue;
      hits++; if (!((s.audio.played.hit || 0) > (before.audio.played.hit || 0))) silent.push(s.time);
    }
    return { hits, silent };
  });
  assert.ok(got.hits >= 10, `only ${got.hits} steps with a hit in 70 s`);
  assert.deepEqual(got.silent, [], "times of hits without a sound");
});

const like = (value, shape, at = "state") => {
  if (Array.isArray(shape)) return assert.ok(shape.includes(value), `${at} is ${JSON.stringify(value)}, expected one of ${shape}`);
  if (typeof shape === "string") return assert.equal(typeof value, shape, `${at} is ${JSON.stringify(value)}`);
  for (const k of Object.keys(shape)) { assert.ok(value && k in value, `${at}.${k} is missing`); like(value[k], shape[k], `${at}.${k}`); }
};
const n = "number", b = "boolean", s = "string", box = { left: n, top: n, width: n, height: n };
test("S57 state() carries the whole contract, and an unknown helper is refused by name", T, async () => {
  const page = await open();
  const got = await page.evaluate(() => {
    window.__t.fresh({ seed: 5 });
    const live = window.__game.state(), refuse = (name, args) => { try { window.__game.act(name, args); return "no error"; } catch (e) { return e instanceof Error ? e.message : "not an Error"; } };
    const wall = window.__game.act("map").solids.find((o) => o.solid);
    return { live, text: JSON.stringify(live), nope: refuse("nope"), inWall: refuse("place", { x: wall.x, z: wall.z, facing: 0 }) };
  });
  assert.deepEqual(JSON.parse(got.text), got.live);
  like(got.live, {
    seed: n, time: n, mode: ["attract", "player"], phase: ["play", "descending", "dead"],
    hero: { x: n, y: n, z: n, facing: n, health: n, maxHealth: n, potions: n, hasKey: b, action: ["idle", "walk", "attack", "dodge", "flinch", "dead"],
      comboStep: n, swordLevel: n, torchLevel: n, torchRadius: n, radius: n },
    depth: n, theme: ["halls", "flooded", "crypt", "forge"], gold: n, slain: n,
    ai: { goal: { kind: s, x: n, z: n }, lastProgressAt: n, watchdogCount: n },
    view: { heroBox: box, roomBox: box, heroOccluded: b, elevationDeg: n, yawDeg: n, fovDeg: n, sceneWidth: n, sceneHeight: n, shadowLights: n, drawCalls: n, triangles: n },
    audio: { enabled: b, played: {} },
  });
  assert.ok("roomId" in got.live && "targetId" in got.live.ai.goal && "contextState" in got.live.audio);
  assert.equal(got.live.seed, 5); assert.ok(got.live.monsters.length > 0);
  for (const m of got.live.monsters) like(m, { kind: ["skeleton", "rat", "slime", "boss"], size: n, x: n, z: n, facing: n, radius: n, health: n, maxHealth: n, noticed: b, blocking: b, recoiling: b, onScreen: b, occluded: b,
    action: ["idle", "move", "windup", "strike", "block", "recoil", "flinch"] }, `monster ${m.id}`);
  assert.match(got.nope, /nope/); assert.notEqual(got.inWall, "no error", "placing the hero inside a wall is refused");
});
