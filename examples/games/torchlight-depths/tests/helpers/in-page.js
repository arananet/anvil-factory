// Runs inside the page, before the product. Test-side code only: it reads the
// public contract (window.__game) and never reaches into the product.
(() => {
  const T = (window.__t = {});
  const DT = 1 / 60;
  const act = (name, args) => window.__game.act(name, args);
  const st = () => window.__game.state();
  const len = Math.hypot;
  T.act = act; T.st = st; T.DT = DT;
  T.step = (s) => act("step", { seconds: s });
  T.frame = () => act("step", { seconds: DT });
  T.idle = () => act("input", { x: 0, z: 0, attack: false, dodge: false });

  // A fresh, paused run. `player` takes the controls with a neutral input.
  T.fresh = ({ seed = 1, depth = 1, empty = false, player = false } = {}) => {
    act("pause", { on: true });
    act("restart", { seed, depth, empty });
    if (player) { T.idle(); T.step(0.1); } // neutral long enough for R44 to release the first input
    return st();
  };
  // Events of the current run only (the log also holds the previous run).
  T.events = (since = 0) => {
    const all = act("events", { since: 0 });
    let start = 0;
    all.forEach((e, i) => { if (e.type === "run_start") start = i; });
    return all.slice(start).filter((e) => e.t >= since);
  };
  // Plays on in attract mode and returns all events with a clock that runs on
  // across deaths, which the log itself (this run and the last) cannot give.
  T.record = (seconds) => {
    const out = []; let prev = st();
    for (let i = 0; i < seconds * 2; i++) {
      const s = T.step(0.5), log = T.events(s.seed === prev.seed ? prev.time + 1e-9 : 0);
      out.push(...log.map((e) => ({ clock: i / 2, ...e }))); prev = s;
    }
    return out;
  };
  // Steps with neutral player input, renewed so the AI never takes over.
  T.stand = (s, each) => {
    if (!each) { // nobody watches the single steps, so draw once per second
      for (let left = Math.round(s / DT); left > 0; left -= 60) { T.idle(); T.step(Math.min(left, 60) * DT); }
      return st();
    }
    for (let t = 0; t < s - 1e-9; t += DT) {
      if (Math.round(t / DT) % 60 === 0) T.idle();
      const now = T.frame();
      if (each && each(now) === true) return now;
    }
    return st();
  };

  // ---- geometry -----------------------------------------------------------
  T.depthInto = (x, z, r, s) => {
    if (s.shape === "circle") return r + s.r - len(x - s.x, z - s.z);
    const dx = Math.abs(x - s.x) - s.w / 2, dz = Math.abs(z - s.z) - s.d / 2;
    if (dx > 0 || dz > 0) return r - len(Math.max(dx, 0), Math.max(dz, 0));
    return r - Math.max(dx, dz);
  };
  T.clear = (x, z, r, map, margin = 0.02) =>
    !map.solids.some((s) => s.solid && T.depthInto(x, z, r + margin, s) > 0);
  T.inRect = (p, q, grow = 0) =>
    Math.abs(p.x - q.x) <= q.w / 2 + grow && Math.abs(p.z - q.z) <= q.d / 2 + grow;
  T.onFloor = (p, map) => map.rooms.some((r) => T.inRect(p, r)) || map.corridors.some((c) => T.inRect(p, c));
  // Deepest overlap of any body with an active solid or another living body.
  T.overlap = (s, map) => {
    const bodies = [{ id: "hero", ...s.hero }, ...s.monsters.filter((m) => m.health > 0)];
    let solid = { by: -1 }, body = { by: -1 };
    bodies.forEach((b, i) => {
      for (const o of map.solids) {
        if (!o.solid) continue;
        const by = T.depthInto(b.x, b.z, b.radius, o);
        if (by > solid.by) solid = { by, who: b.kind || b.id, what: o.kind, t: s.time };
      }
      for (let j = i + 1; j < bodies.length; j++) {
        const c = bodies[j], by = b.radius + c.radius - len(b.x - c.x, b.z - c.z);
        if (by > body.by) body = { by, who: b.kind || b.id, what: c.kind, t: s.time };
      }
    });
    return { solid, body };
  };

  // Nearest clear floor to a wanted point, on a growing ring.
  T.nearClear = (x, z, map = act("map"), limit = 4, r = st().hero.radius) => {
    for (let d = 0; d <= limit; d += 0.25)
      for (let a = 0; a < (d ? 16 : 1); a++) {
        const p = { x: x + d * Math.cos((a * Math.PI) / 8), z: z + d * Math.sin((a * Math.PI) / 8) };
        if (T.onFloor(p, map) && T.clear(p.x, p.z, r, map)) return p;
      }
    return null;
  };
  T.placeNear = (x, z, map) => {
    const p = T.nearClear(x, z, map);
    if (!p) throw new Error(`test setup: no free floor near ${x}, ${z}`);
    act("place", { x: p.x, z: p.z, facing: st().hero.facing });
    return p;
  };
  // A spot with open floor for `radius` around it, in a room.
  T.arena = (radius = 2.5, map = act("map")) => {
    let best = null;
    for (const room of map.rooms)
      for (let x = room.x - room.w / 2 + radius; x <= room.x + room.w / 2 - radius; x += 0.5)
        for (let z = room.z - room.d / 2 + radius; z <= room.z + room.d / 2 - radius; z += 0.5) {
          let gap = 9;
          for (const s of map.solids) if (s.solid) gap = Math.min(gap, -T.depthInto(x, z, 0, s));
          for (const q of [...map.shrine, ...map.traps, ...map.chests, map.stairs, map.key])
            if (q) gap = Math.min(gap, len(x - q.x, z - q.z) - 1);
          if (!best || gap > best.gap) best = { x, z, gap };
        }
    if (!best || best.gap < radius * 0.7) throw new Error(`test setup: no open floor of radius ${radius}`);
    return best;
  };

  // ---- directions ---------------------------------------------------------
  // Which world directions the screen axes of the input map to, and walking speed.
  let cal = null;
  T.calibrate = () => {
    if (cal) return cal;
    T.fresh({ seed: 1, empty: true, player: true });
    const a = T.arena(3);
    const probe = (x, z) => {
      act("place", { x: a.x, z: a.z, facing: 0 });
      T.idle(); T.step(0.2);
      const from = st().hero;
      act("input", { x, z, attack: false, dodge: false });
      T.step(0.4);
      const to = st().hero, d = len(to.x - from.x, to.z - from.z);
      if (d < 0.3) throw new Error(`input ${x},${z} held for 0.4 s moved the hero only ${d.toFixed(2)} m`);
      return { x: (to.x - from.x) / d, z: (to.z - from.z) / d, speed: d / 0.4 };
    };
    const u = probe(1, 0), v = probe(0, 1);
    T.idle();
    cal = { u, v, speed: u.speed };
    return cal;
  };
  // calibrate() restarts the run, so a test calls it (or duel) first.
  const known = () => { if (!cal) throw new Error("test setup: call T.calibrate() first"); return cal; };
  T.facing = (dx, dz) => Math.atan2(dx, dz); // the contract: 0 looks along +z and grows toward +x
  // Player input that walks in a world direction.
  T.steer = (dx, dz, more = {}) => {
    const { u, v } = known(), d = len(dx, dz) || 1, det = u.x * v.z - v.x * u.z;
    const x = ((dx / d) * v.z - v.x * (dz / d)) / det, z = (u.x * (dz / d) - (dx / d) * u.z) / det;
    act("input", { x, z, attack: false, dodge: false, ...more });
  };
  // Unit floor direction that runs down the screen, toward the camera.
  T.toCamera = () => {
    const h = st().hero, o = act("project", { x: h.x, y: 0, z: h.z });
    const gx = act("project", { x: h.x + 1, y: 0, z: h.z }).y - o.y;
    const gz = act("project", { x: h.x, y: 0, z: h.z + 1 }).y - o.y, d = len(gx, gz);
    return { x: gx / d, z: gz / d };
  };

  // ---- fighting -----------------------------------------------------------
  // Opens an empty run with the hero on open floor, facing world +x.
  T.duel = ({ seed = 1, depth = 1, radius = 2.5 } = {}) => {
    T.calibrate();
    T.fresh({ seed, depth, empty: true, player: true });
    const a = T.arena(radius);
    act("place", { x: a.x, z: a.z, facing: T.facing(1, 0) });
    T.idle(); T.frame();
    return a;
  };
  T.spawn = (kind, x, z, towards = -1, size) =>
    act("spawn", { kind, x, z, facing: T.facing(towards, 0), ...(size === undefined ? {} : { size }) });
  T.monster = (id) => st().monsters.find((m) => m.id === id);
  T.tap = (what, hold = 2) => {
    act("input", { x: 0, z: 0, attack: what === "attack", dodge: what === "dodge" });
    for (let i = 0; i < hold; i++) T.frame();
    T.idle();
  };
  // Player attacks until a kill of `id` is logged.
  T.slay = (id, limit = 15) => {
    const from = st().time;
    for (let i = 0; i * 0.3 < limit; i++) {
      const s = st(), m = s.monsters.find((k) => k.id === id);
      if (!m || m.health <= 0) break;
      act("set", { health: s.hero.maxHealth });
      const dx = m.x - s.hero.x, dz = m.z - s.hero.z, gap = len(dx, dz) - m.radius - s.hero.radius;
      T.steer(dx, dz); T.step(gap > 0.5 ? 0.2 : 0.05);
      T.tap("attack"); T.step(0.25);
    }
    const kill = T.events(from).find((e) => e.type === "kill" && e.targetId === id);
    if (!kill) throw new Error(`the hero could not kill ${id} in ${limit} s`);
    return kill;
  };

  // Player attacks until one more hit on `id` is logged.
  T.strike = (id, limit = 12) => {
    const from = st().time;
    for (let t = 0; t < limit; t += 0.3) {
      const s = st(), m = s.monsters.find((k) => k.id === id);
      if (!m || m.health <= 0) return false;
      act("set", { health: s.hero.maxHealth });
      const dx = m.x - s.hero.x, dz = m.z - s.hero.z, gap = len(dx, dz) - m.radius - s.hero.radius;
      T.steer(dx, dz); T.step(gap > 0.5 ? 0.2 : 0.05); T.tap("attack");
      for (let i = 0; i < 15; i++) { T.frame(); if (T.events(from).some((e) => e.type === "hit" && e.targetId === id)) return true; }
    }
    throw new Error(`the hero could not hit ${id} in ${limit} s`);
  };
  // Buys by walking onto the pedestal, `times` times, in an empty player run.
  T.buy = (upgrade, times = 1) => {
    known();
    const map = act("map"), p = map.shrine.find((s) => s.upgrade === upgrade), room = map.rooms.find((r) => r.role === "stairs");
    const d = len(room.x - p.x, room.z - p.z) || 1;
    for (let n = 0; n < times; n++) {
      T.placeNear(p.x + ((room.x - p.x) / d) * 2, p.z + ((room.z - p.z) / d) * 2, map); T.idle(); T.step(0.2);
      act("set", { gold: 99999 });
      for (let i = 0; i < 15 && st().gold === 99999; i++) { const h = st().hero; T.steer(p.x - h.x, p.z - h.z); T.step(0.1); }
      if (st().gold === 99999) throw new Error(`the ${upgrade} pedestal sold nothing for 99999 gold`);
    }
    T.idle();
  };
  // No solid between two floor points.
  T.sees = (a, b, map) => {
    const n = Math.ceil(len(b.x - a.x, b.z - a.z) / 0.1);
    for (let i = 1; i < n; i++) if (!T.clear(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, 0.02, map, 0)) return false;
    return true;
  };

  // ---- reachability (S19) -------------------------------------------------
  T.reach = (map, from, r, throughLocked) => {
    const cell = 0.25, areas = [...map.rooms, ...map.corridors];
    const x0 = Math.min(...areas.map((a) => a.x - a.w / 2)) - 1, z0 = Math.min(...areas.map((a) => a.z - a.d / 2)) - 1;
    const nx = Math.ceil((Math.max(...areas.map((a) => a.x + a.w / 2)) + 1 - x0) / cell) + 1;
    const nz = Math.ceil((Math.max(...areas.map((a) => a.z + a.d / 2)) + 1 - z0) / cell) + 1;
    const open = new Uint8Array(nx * nz);
    const paint = (cx, cz, hw, hd, test, value) => {
      for (let i = Math.max(0, Math.floor((cx - hw - x0) / cell)); i <= Math.min(nx - 1, Math.ceil((cx + hw - x0) / cell)); i++)
        for (let j = Math.max(0, Math.floor((cz - hd - z0) / cell)); j <= Math.min(nz - 1, Math.ceil((cz + hd - z0) / cell)); j++)
          if (test(x0 + i * cell, z0 + j * cell)) open[i * nz + j] = value;
    };
    for (const a of areas) paint(a.x, a.z, a.w / 2 + 0.6, a.d / 2 + 0.6, () => true, 1);
    for (const s of map.solids) {
      if (!s.solid) continue;
      const door = /door/i.test(s.kind) && map.doors.find((d) => len(d.x - s.x, d.z - s.z) < 1);
      if (door && (!door.locked || throughLocked)) continue;
      const hw = (s.shape === "circle" ? s.r : s.w / 2) + r, hd = (s.shape === "circle" ? s.r : s.d / 2) + r;
      paint(s.x, s.z, hw, hd, (x, z) => T.depthInto(x, z, r * 0.95, s) > 0, 0);
    }
    const seen = new Uint8Array(nx * nz), queue = [];
    const push = (i, j) => {
      const k = i * nz + j;
      if (i >= 0 && j >= 0 && i < nx && j < nz && open[k] && !seen[k]) { seen[k] = 1; queue.push(k); }
    };
    push(Math.round((from.x - x0) / cell), Math.round((from.z - z0) / cell));
    while (queue.length) {
      const k = queue.pop(), i = Math.floor(k / nz), j = k % nz;
      push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1);
    }
    return (p, within = 1.3) => {
      let hit = false;
      const n = Math.ceil(within / cell), ci = Math.round((p.x - x0) / cell), cj = Math.round((p.z - z0) / cell);
      for (let i = ci - n; i <= ci + n && !hit; i++)
        for (let j = cj - n; j <= cj + n && !hit; j++)
          hit = i >= 0 && j >= 0 && i < nx && j < nz && !!seen[i * nz + j] && len(i - ci, j - cj) * cell <= within;
      return hit;
    };
  };

  // ---- one long attract run, checked at every simulation step -------------
  T.soak = ({ seed, seconds }) => {
    T.fresh({ seed });
    const vh = innerHeight, out = {
      seed, solid: { by: -1 }, body: { by: -1 }, camera: { el: [99, -99], yaw: [999, -999], fov: 0 }, pan: { by: 0 },
      step: { by: 0 }, stall: 0, longest: 0, flips: 0, pingpong: null, play: 0, engaged: 0, alone: 0, modes: [], occluded: 0, kills: 0, miscount: null,
    };
    let map = act("map"), prev = st(), mapAge = 0, quietUntil = 0.5, seenEvents = 0, alone = 0;
    let heading = null, turns = [], goals = [], anchor = { x: prev.hero.x, z: prev.hero.z, t: 0 };
    const shaky = /^(hit|blocked|kill|hero_hurt|trap_hit|boss_attack|descend|run_start)$/;
    const useful = /^(hit|chest_open|coin|potion_found|potion_drunk|key_found|door_unlocked|upgrade|descend|room_enter|run_start)$/;
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      const s = T.frame(), jump = s.depth !== prev.depth || s.seed !== prev.seed || s.time < prev.time;
      const log = T.events(s.time - 0.05);
      const fresh = log.filter((e) => e.t > prev.time || jump);
      if (fresh.some((e) => shaky.test(e.type)) || jump) quietUntil = s.time + 0.35;
      if (!out.modes.includes(s.mode)) out.modes.push(s.mode);
      if (s.seed !== prev.seed || s.time < prev.time) out.kills = 0;
      out.kills += fresh.filter((e) => e.type === "kill").length;
      if (s.slain !== out.kills) out.miscount ??= { t: s.time, slain: s.slain, kills: out.kills };
      if (jump || ++mapAge > 30) { map = act("map"); mapAge = 0; }
      if (s.phase === "play") {
        let o = T.overlap(s, map);
        if (o.solid.by > 0.05) { map = act("map"); mapAge = 0; o = T.overlap(s, map); } // a door may just have opened
        if (o.solid.by > out.solid.by) out.solid = o.solid;
        if (o.body.by > out.body.by) out.body = o.body;
        const v = s.view;
        out.camera.el = [Math.min(out.camera.el[0], v.elevationDeg), Math.max(out.camera.el[1], v.elevationDeg)];
        const yaw = (((v.yawDeg % 90) + 90) % 90);
        out.camera.yaw = [Math.min(out.camera.yaw[0], yaw), Math.max(out.camera.yaw[1], yaw)];
        out.camera.fov = Math.max(out.camera.fov, v.fovDeg);
        if (v.heroOccluded) out.occluded += DT;
        const at = act("project", { x: s.hero.x, y: s.hero.y + 0.9, z: s.hero.z });
        if (!jump && prev.at && s.time > quietUntil) {
          const by = len(at.x - prev.at.x, at.y - prev.at.y) / vh;
          if (by > out.pan.by) out.pan = { by, t: s.time };
        }
        s.at = at;
        const moved = len(s.hero.x - prev.hero.x, s.hero.z - prev.hero.z);
        if (!jump && moved > out.step.by) out.step = { by: moved, t: s.time, action: s.hero.action };
        // progress, as the game reports it and as seen from outside
        out.stall = Math.max(out.stall, s.time - s.ai.lastProgressAt);
        if (jump || fresh.some((e) => useful.test(e.type)) || len(s.hero.x - anchor.x, s.hero.z - anchor.z) >= 0.5)
          anchor = { x: s.hero.x, z: s.hero.z, t: s.time };
        out.longest = Math.max(out.longest, s.time - anchor.t);
        const alive = s.monsters.filter((m) => m.health > 0 && m.onScreen), fight = alive.some((m) => m.noticed);
        out.play += DT; if (fight) out.engaged += DT;
        alone = alive.length || jump ? 0 : alone + DT; out.alone = Math.max(out.alone, alone);
        // heading reversals outside fights
        if (fight || jump) { heading = null; turns = []; }
        else if (moved > 0.01) {
          const h = Math.atan2(s.hero.z - prev.hero.z, s.hero.x - prev.hero.x);
          const d = heading === null ? 0 : Math.abs(Math.atan2(Math.sin(h - heading), Math.cos(h - heading)));
          if (d > (150 * Math.PI) / 180) turns.push(s.time);
          if (heading === null || d > 0.3) heading = h;
          turns = turns.filter((t) => t > s.time - 2); out.flips = Math.max(out.flips, turns.length);
        }
        const g = s.ai.goal && `${s.ai.goal.kind}:${s.ai.goal.targetId}`;
        if (!goals.length || goals[goals.length - 1].g !== g) goals.push({ g, t: s.time });
        const [a, b, c, d] = goals.slice(-4);
        if (d && a.g === c.g && b.g === d.g && d.t - a.t <= 6 && s.ai.lastProgressAt < a.t && d.t >= a.t) out.pingpong = [a, b, c, d];
        if (jump) goals = [];
      } else { s.at = null; alone = 0; anchor = { x: s.hero.x, z: s.hero.z, t: s.time }; quietUntil = s.time + 0.5; goals = []; }
      prev = s;
    }
    out.end = { depth: prev.depth, slain: prev.slain, gold: prev.gold, seed: prev.seed };
    return out;
  };
})();
