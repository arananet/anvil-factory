// Decides whose input reaches the hero. Keyboard, gamepad and window.__game all
// arrive here as the same raw state; the pilot fills in when nobody plays.
import { DT, MODE } from "./constants.js";
const none = () => ({ x: 0, z: 0, attack: false, dodge: false });

export class Control {
  constructor(sim, pilot) { this.sim = sim; this.pilot = pilot; this.sources = new Map(); this.reset(); }
  reset(mode = "attract") {
    this.mode = mode; this.idle = 0; this.tapped = { attack: false, dodge: false }; this.hold = 0; this.replaying = false; this.run = this.sim.seed;
    this.sources.delete("script"); const raw = this.raw(); this.mute = { attack: raw.attack, dodge: raw.dodge };
  }
  // A device reports its whole state. `fresh` marks something newly pressed.
  feed(name, state, fresh = false) {
    this.sources.set(name, state);
    const first = this.touch();
    if (fresh && !first) for (const k of ["attack", "dodge"]) if (state[k] && !this.mute[k]) this.tapped[k] = true;
  }
  release(name) { this.sources.delete(name); }
  // Any key, click or touch. During the demo it hands the hero over, and does nothing else.
  touch() {
    this.idle = 0;
    if (this.mode === "player") return false;
    this.setMode("player"); const raw = this.raw();
    this.mute = { attack: raw.attack, dodge: raw.dodge }; this.tapped = { attack: false, dodge: false }; this.hold = raw.x || raw.z ? MODE.hold : 0;
    return true;
  }
  setMode(mode) { this.mode = mode; this.sim.log("mode", { mode }); if (mode === "attract") this.pilot.reset(); }
  raw() {
    const r = none();
    for (const s of this.sources.values()) { r.x += s.x; r.z += s.z; r.attack ||= s.attack; r.dodge ||= s.dodge; }
    const l = Math.hypot(r.x, r.z); if (l > 1) { r.x /= l; r.z /= l; }
    return r;
  }
  next() {
    const { sim } = this, raw = this.raw(), held = raw.x || raw.z || raw.attack || raw.dodge;
    if (this.run !== sim.seed) { this.run = sim.seed; this.tapped = { attack: false, dodge: false }; this.mute = { attack: raw.attack, dodge: raw.dodge }; }
    if (this.mode === "attract") return this.pilot.think();
    this.idle = held ? 0 : this.idle + DT;
    if (this.idle >= MODE.handBack) { this.setMode("attract"); return this.pilot.think(); }
    for (const k of ["attack", "dodge"]) if (!raw[k]) this.mute[k] = false;
    if (sim.phase !== "play") { this.tapped = { attack: false, dodge: false }; this.mute = { attack: raw.attack, dodge: raw.dodge }; return none(); }
    if (this.hold > 0) { if (!raw.x && !raw.z) this.hold = 0; else { this.hold -= DT; raw.x = raw.z = 0; } }
    for (const k of ["attack", "dodge"]) { raw[k] = (raw[k] && !this.mute[k]) || this.tapped[k]; this.tapped[k] = false; }
    return raw;
  }
}
