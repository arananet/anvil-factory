// Plays the demo without a browser and prints what happened, for tuning.
// node scripts/soak.mjs [seeds] [minutes] [first seed]
import { Sim } from "../src/core/sim.js";
import { Pilot } from "../src/core/pilot.js";
import { DT } from "../src/core/constants.js";
const [seeds = 5, minutes = 5, first = 1] = process.argv.slice(2).map(Number);
const WANT = ["hit", "kill", "hero_hurt", "dodge", "torch_recoil", "chest_open", "coin", "potion_drunk", "key_found", "door_unlocked", "upgrade", "descend"];
const quiet = process.argv[5] === "quiet", all = { floors: [], firsts: [], deaths: 0, stall: 0 }, t0 = Date.now();
for (let seed = first; seed < first + seeds; seed++) {
  const sim = new Sim(); sim.restart({ seed }); const pilot = new Pilot(sim);
  let deepest = 0, runs = [], entered = 0, depth = 1, run = seed, fight = 0, play = 0, alone = 0, longest = 0, stall = 0, dogs = 0, showcase = null, killers = {};
  for (let i = 0; i < minutes * 3600; i++) {
    pilot.watch(); sim.step(pilot.think()); pilot.watch();
    if (sim.seed !== run) { runs.push(depth); run = sim.seed; depth = 1; entered = 0; const d = sim.past.filter((e) => e.type === "death")[0]; const by = d.sourceId[0] + ""; killers[by] = (killers[by] || 0) + 1; all.deaths++; }
    if (sim.depth !== depth) { all.floors.push({ depth, s: sim.time - entered }); entered = sim.time; depth = sim.depth; }
    if (!showcase && sim.time >= 70 && run === seed) { const seen = new Set(sim.events.filter((e) => e.t <= 70).map((e) => e.type)); showcase = WANT.filter((w) => !seen.has(w)); }
    deepest = Math.max(deepest, sim.depth);
    if (sim.phase === "play") {
      const h = sim.hero, on = sim.monsters.filter((m) => { const u = (m.x - h.x - m.z + h.z) * 0.707, v = (m.x - h.x + m.z - h.z) * 0.707; return Math.abs(u) < 12 && Math.abs(v) < 12; });
      play++; if (on.some((m) => m.noticed)) fight++; alone = on.length ? 0 : alone + 1; longest = Math.max(longest, alone);
      stall = Math.max(stall, sim.time - pilot.lastProgressAt);
    }
  }
  dogs = pilot.watchdogCount; all.stall = Math.max(all.stall, stall); all.firsts.push(runs[0] || depth);
  if (showcase === null || showcase.length) all.miss = (all.miss || "") + ` ${seed}[${showcase ? showcase : "died"}]`;
  if ((100 * fight) / play < 60) all.low = (all.low || "") + ` ${seed}:${((100 * fight) / play).toFixed(0)}`;
  if (!quiet) console.log(`seed ${seed}: first run depth ${runs[0] || `${depth}+`}, runs ${runs.join(",")}; missing by 70 s: ${showcase ? showcase.join(",") || "none" : "died"}; fight ${((100 * fight) / play).toFixed(0)} %, alone ${(longest * DT).toFixed(1)} s, stall ${stall.toFixed(1)}, dogs ${dogs}, killers ${JSON.stringify(killers)}`);
}
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], late = all.floors.filter((f) => f.depth > 1).map((f) => f.s);
console.log(`depth 1 median ${med(all.floors.filter((f) => f.depth === 1).map((f) => f.s))?.toFixed(0)} s; later median ${med(late)?.toFixed(0)} s, max ${Math.max(...late).toFixed(0)}; first runs ${all.firsts}; ${((Date.now() - t0) / 1000).toFixed(1)} s of work, ${((Date.now() - t0) / seeds / minutes / 3600).toFixed(3)} ms per step`);
console.log(`showcase misses:${all.miss || " none"}; fight under 60 %:${all.low || " none"}; deaths ${all.deaths}; stall ${all.stall.toFixed(1)}`);
