// The few words and signs over the scene. They repeat the state, nothing more.
import { LINE_TIME } from "../core/constants.js";
const HEART = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];

export class Hud {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.hearts = $("hud-hearts"); this.canvas = this.hearts.querySelector("canvas"); this.gold = $("hud-gold").querySelector("b"); this.depth = $("hud-depth"); this.slain = $("hud-slain").querySelector("b");
    this.line = $("event-line"); this.card = $("death-card"); this.cardText = this.card.querySelectorAll("p"); this.bar = $("boss-bar"); this.fill = this.bar.firstElementChild; this.title = $("title");
    this.shown = {}; this.lineUntil = -1; this.titleAt = null;
  }
  put(key, value, write) { if (this.shown[key] !== value) { this.shown[key] = value; write(value); } }
  follow(e) {
    if (e.type === "key_found") this.say("Key found", e.t); else if (e.type === "door_unlocked") this.say("Door unlocked", e.t);
    if (e.type === "run_start" || e.type === "death") this.lineUntil = -1;
  }
  say(text, t) { this.text = text; this.lineUntil = t + LINE_TIME; }
  update(sim) {
    const h = sim.hero;
    this.put("hearts", `${h.health} of ${h.maxHealth} hearts`, (v) => { this.hearts.setAttribute("aria-label", v); this.drawHearts(h.health, h.maxHealth); });
    this.put("gold", String(sim.gold), (v) => (this.gold.textContent = v)); this.put("depth", `Depth ${sim.depth}`, (v) => (this.depth.textContent = v)); this.put("slain", String(sim.slain), (v) => (this.slain.textContent = v));
    const speak = sim.time < this.lineUntil && sim.phase !== "dead" ? this.text : "";
    this.put("line", speak, (v) => { this.line.textContent = v; this.line.hidden = !v; });
    this.put("card", sim.phase === "dead" ? `${sim.seed}:${sim.depth}:${sim.slain}` : "", (v) => { this.card.hidden = !v; if (v) { this.cardText[0].textContent = `Depth ${sim.depth}`; this.cardText[1].textContent = `${sim.slain} ${sim.slain === 1 ? "monster" : "monsters"} slain`; } });
    const boss = sim.phase === "play" && sim.monsters.find((m) => m.kind === "boss" && m.noticed && m.health > 0);
    this.put("boss", boss ? `${boss.health}/${boss.maxHealth}` : "", (v) => { this.bar.hidden = !v; if (!v) return; this.bar.setAttribute("aria-valuemax", boss.maxHealth); this.bar.setAttribute("aria-valuenow", boss.health); this.fill.style.width = `${(100 * boss.health) / boss.maxHealth}%`; });
  }
  // The title stands for a moment at page load, by the wall clock, and is never shown again.
  tick(now) { if (this.title.hidden) return; this.titleAt ??= now; if (now - this.titleAt > 1750) this.title.classList.add("gone"); if (now - this.titleAt > 2250) this.title.hidden = true; }
  drawHearts(health, most) {
    const per = most > 10 ? 10 : Math.max(most, 1), rows = Math.ceil(most / per), c = this.canvas, g = c.getContext("2d"); c.width = per * 9 - 1; c.height = rows * 8; this.hearts.parentElement.classList.toggle("tall", rows > 1); c.style.setProperty("--w", c.width); c.style.setProperty("--h", c.height);
    for (let i = 0; i < most; i++) {
      const x0 = (i % per) * 9, y0 = Math.floor(i / per) * 8, full = health - i;
      for (const [o, colour] of [[1, "#120a0c"], [0, null]]) HEART.forEach((row, y) => [...row].forEach((bit, x) => {
        if (bit !== "1") return;
        g.fillStyle = colour || (full >= 1 || (full >= 0.5 && x < 4) ? (y < 2 && x < 3 && x > 0 && y + x < 3 ? "#ff9c86" : y > 3 ? "#a81f26" : "#dc3a34") : "#3b2a30");
        g.fillRect(x0 + x + o, y0 + y + o, 1, 1);
      }));
    }
  }
}
