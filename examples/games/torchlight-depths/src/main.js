// Puts the parts together: one clock, one game, one picture.
import { DT, HERO, MONSTERS, ambientOf } from "./core/constants.js";
import { Sim } from "./core/sim.js";
import { Pilot } from "./core/pilot.js";
import { Control } from "./core/control.js";
import { View } from "./view/view.js";
import { ELEVATION } from "./view/framing.js";
import { Hud } from "./ui/hud.js";
import { Sound } from "./ui/audio.js";
import { connectDevices } from "./ui/devices.js";

const LONGEST_FRAME = 0.25;
const asked = new URLSearchParams(location.search).get("seed"), seed = /^\d{1,9}$/.test(asked || "") ? Number(asked) : crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
const sim = new Sim(); sim.restart({ seed });
const pilot = new Pilot(sim), control = new Control(sim, pilot), view = new View(document.getElementById("game")), hud = new Hud(), sound = new Sound();
const hint = document.getElementById("sound-hint"), pollGamepad = connectDevices(control, hint);
hint.addEventListener("click", () => { sound.enable(); hint.hidden = true; });

let heard = { log: sim.events, n: 0 };
function step() {
  view.remember(sim); pilot.watch(); sim.step(control.next()); pilot.watch(); view.step(sim);
  if (heard.log !== sim.events) heard = { log: sim.events, n: 0 };
  for (; heard.n < sim.events.length; heard.n++) { hud.follow(sim.events[heard.n]); sound.follow(sim.events[heard.n], sim); }
  sound.steps(sim.hero);
}
function draw(alpha) { view.render(sim, alpha); hud.update(sim); }
function advance(seconds) { pollGamepad(); for (let n = Math.round(seconds / DT); n > 0; n--) step(); draw(1); }

// ---- the wall clock ---------------------------------------------------------
let paused = false, last = null, owed = 0, stale = false;
function frame(now) {
  requestAnimationFrame(frame); hud.tick(now);
  if (paused) { last = null; if (stale) { stale = false; draw(1); } return; }
  const gap = last === null ? 0 : (now - last) / 1000; last = now;
  // A frame that took too long is dropped, with whatever was still owed, not caught up with.
  if (gap > LONGEST_FRAME) owed = LONGEST_FRAME * 0.8; else owed += Math.max(0, gap);
  pollGamepad();
  while (owed >= DT) { step(); owed -= DT; }
  draw(owed / DT); stale = false;
}
addEventListener("resize", () => { view.resize(innerWidth, innerHeight); stale = true; if (paused) draw(1); });
view.resize(innerWidth, innerHeight); view.step(sim); draw(1); requestAnimationFrame(frame);

// ---- window.__game: what tests may see and do ---------------------------------
const need = (args, ...names) => { for (const n of names) if (!Number.isFinite(args[n])) throw new Error(`${n} must be a number, got ${args[n]}`); };
function freeFloor(x, z, r, what) {
  if (!sim.space.onFloor(x, z)) throw new Error(`${what}: ${x}, ${z} is not on the floor`);
  if (sim.space.blocked(x, z, r - 0.02)) throw new Error(`${what}: ${x}, ${z} is inside a solid`);
}
const plain = (o, ...keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
function state() {
  const h = sim.hero, f = view.framing, g = pilot.goal;
  return {
    seed: sim.seed, time: sim.time, mode: control.mode, phase: sim.phase,
    hero: { ...plain(h, "x", "y", "z", "facing", "health", "maxHealth", "potions", "hasKey", "action"), comboStep: h.action === "attack" ? h.stroke : 0, ...plain(h, "swordLevel", "torchLevel", "torchRadius", "radius") },
    depth: sim.depth, theme: sim.theme, gold: sim.gold, slain: sim.slain, roomId: sim.room.id,
    ai: { goal: g ? plain(g, "kind", "targetId", "x", "z") : { kind: "none", targetId: null, x: h.x, z: h.z }, lastProgressAt: pilot.lastProgressAt, watchdogCount: pilot.watchdogCount },
    monsters: sim.monsters.map((m) => { const p = f.project(m.x, m.y + 0.5, m.z); return { ...plain(m, "id", "kind", "size", "x", "z", "facing", "radius", "health", "maxHealth", "noticed", "blocking", "recoiling", "action"), onScreen: p.x >= 0 && p.y >= 0 && p.x <= f.w && p.y <= f.h, occluded: f.occluded(f.figureOf(m)) }; }),
    view: { heroBox: f.heroBox(h), roomBox: f.roomBox(sim.room), heroOccluded: f.occluded(f.figureOf(h)), elevationDeg: (ELEVATION * 180) / Math.PI, yawDeg: 45, fovDeg: 0, sceneWidth: view.sceneWidth, sceneHeight: view.sceneHeight, ...view.counters },
    audio: sound.state,
  };
}
const ACTS = {
  pause: ({ on = true }) => { paused = !!on; owed = 0; },
  step: ({ seconds }) => { need({ seconds }, "seconds"); if (seconds < 0 || seconds > 600) throw new Error(`seconds must be 0 to 600, got ${seconds}`); advance(seconds); return state(); },
  input: ({ x = 0, z = 0, attack = false, dodge = false }) => { need({ x, z }, "x", "z"); control.feed("script", { x, z, attack: !!attack, dodge: !!dodge }, !!(attack || dodge)); },
  map: () => {
    const D = sim.dungeon;
    return {
      rooms: D.rooms.map((r) => plain(r, "id", "role", "x", "z", "w", "d")), corridors: D.corridors.map((c) => plain(c, "id", "x", "z", "w", "d")),
      solids: D.solids.map((s) => plain(s, "id", "kind", "shape", "x", "z", ...(s.shape === "box" ? ["w", "d"] : ["r"]), "solid")),
      flames: D.flames.map((f) => plain(f, "id", "x", "y", "z", "roomId", "lit")), accents: D.accents.map((f) => plain(f, "id", "kind", "x", "z", "roomId")), props: D.props.map((p) => plain(p, "kind", "x", "z", "roomId")),
      traps: D.traps.map((t) => plain(t, "id", "kind", "x", "z", "r", "active")), doors: D.doors.map((d) => plain(d, "id", "x", "z", "locked", "open")), chests: D.chests.map((c) => plain(c, "id", "x", "z", "open")),
      key: sim.key ? plain(sim.key, "x", "z") : null, shrine: D.shrine.map((p) => plain(p, "upgrade", "x", "z", "price")), stairs: plain(D.stairs, "x", "z"), ambient: ambientOf(sim.depth),
    };
  },
  project: ({ x, y = 0, z }) => { need({ x, y, z }, "x", "y", "z"); return view.framing.project(x, y, z); },
  events: ({ since = 0 }) => [...sim.past, ...sim.events].filter((e) => e.t >= since).map((e) => ({ ...e })),
  inputs: () => sim.inputs.map((i) => ({ ...i })),
  replay: ({ seed, inputs }) => {
    need({ seed }, "seed"); sim.restart({ seed }); control.reset("player"); pilot.watch();
    for (const i of inputs) { view.remember(sim); sim.step(i); pilot.watch(); view.step(sim); }
    draw(1); return state();
  },
  restart: ({ seed = sim.seed, depth = 1, empty = false }) => { need({ seed, depth }, "seed", "depth"); if (depth < 1) throw new Error(`depth must be at least 1, got ${depth}`); sim.restart({ seed, depth: Math.floor(depth), empty: !!empty }); control.reset(); pilot.reset(); view.step(sim); hud.update(sim); },
  place: ({ x, z, facing }) => {
    need({ x, z }, "x", "z"); freeFloor(x, z, HERO.radius, "place");
    const h = sim.hero, p = sim.space.freeSpot(x, z, h.radius, sim.monsters, 1.5) || { x, z }; h.x = p.x; h.z = p.z; h.vx = h.vz = h.kx = h.kz = 0; if (Number.isFinite(facing)) h.facing = facing; sim.heroFieldAt = -9;
    sim.room = sim.dungeon.rooms.find((r) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2) || sim.room; sim.seen.add(sim.room.id); view.framing.snap(sim);
  },
  spawn: ({ kind, size, x, z, facing = 0 }) => {
    if (!MONSTERS[kind]) throw new Error(`unknown monster kind ${kind}`); need({ x, z }, "x", "z"); freeFloor(x, z, 0.05, "spawn");
    const m = sim.addMonster({ kind, size: size ?? (kind === "slime" ? 2 : 1), x, z, facing }); if (!m) throw new Error(`no free floor for a ${kind} near ${x}, ${z}`); return m.id;
  },
  set: ({ health, gold, potions, hasKey }) => { const h = sim.hero; if (health !== undefined) h.health = Math.max(0.5, Math.min(h.maxHealth, health)); if (gold !== undefined) sim.gold = gold; if (potions !== undefined) h.potions = potions; if (hasKey !== undefined) h.hasKey = !!hasKey; },
  setGoal: ({ kind, x, z }) => { need({ x, z }, "x", "z"); pilot.setGoal({ kind, x, z }); },
};
window.__game = { state, act(name, args = {}) { if (!Object.hasOwn(ACTS, name)) throw new Error(`unknown helper "${name}"; known: ${Object.keys(ACTS).join(", ")}`); return ACTS[name](args || {}); } };
