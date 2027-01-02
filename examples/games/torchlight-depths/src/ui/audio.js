// Every sound is made here from oscillators and noise. Nothing exists until the
// viewer asks for sound; the game never waits for it.
const VOICES = 5; // at most this many of one sound at a time

export class Sound {
  constructor() { this.context = null; this.played = {}; this.live = {}; this.stepAt = 0; }
  get state() { return { enabled: !!this.context, contextState: this.context ? this.context.state : "none", played: { ...this.played } }; }
  enable() {
    if (this.context) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = (this.context = new C()); c.resume?.();
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -16; this.out.ratio.value = 5; this.main = c.createGain(); this.main.gain.value = 0.55; this.main.connect(this.out); this.out.connect(c.destination);
    // a short stone echo
    const wet = c.createGain(), lag = c.createDelay(0.5), back = c.createGain(), dull = c.createBiquadFilter(); wet.gain.value = 0.22; lag.delayTime.value = 0.11; back.gain.value = 0.42; dull.type = "lowpass"; dull.frequency.value = 1500; this.main.connect(lag); lag.connect(dull); dull.connect(back); back.connect(lag); dull.connect(wet); wet.connect(this.out);
    const n = c.sampleRate * 2, b = (this.hiss = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); let s = 1234567; for (let i = 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; d[i] = s / 2147483648 - 1; }
    this.startDrone(); this.startTorch();
    document.addEventListener("visibilitychange", () => (document.hidden ? c.suspend() : c.resume()));
  }
  count(name) { this.played[name] = (this.played[name] || 0) + 1; }
  env(gain, at, peak, attack, decay) { gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(peak, at + attack); gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); }
  tone(type, from, to, peak, decay, { at = 0, attack = 0.004, cut = 0 } = {}) {
    const c = this.context, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + attack + decay); this.env(g, t, peak, attack, decay); let end = g;
    if (cut) { end = c.createBiquadFilter(); end.type = "lowpass"; end.frequency.value = cut; g.connect(end); } o.connect(g); end.connect(this.main); o.start(t); o.stop(t + attack + decay + 0.05); return o;
  }
  noise(type, from, to, q, peak, decay, { at = 0, attack = 0.003 } = {}) {
    const c = this.context, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + attack + decay); this.env(g, t, peak, attack, decay); s.connect(f); f.connect(g); g.connect(this.main); s.start(t, Math.random() * 1.5); s.stop(t + attack + decay + 0.05); return s;
  }
  play(name, strength = 1) {
    if (!this.context) return;
    this.count(name);
    if ((this.live[name] || 0) >= VOICES) return;
    this.live[name] = (this.live[name] || 0) + 1; const last = VOICE[name](this, strength, 0.94 + Math.random() * 0.12); last.onended = () => this.live[name]--;
  }
  startDrone() {
    const c = this.context, g = c.createGain(), f = c.createBiquadFilter(); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.16, c.currentTime + 4); f.type = "lowpass"; f.frequency.value = 210; f.connect(g); g.connect(this.main);
    for (const [hz, v] of [[41.2, 1], [41.6, 0.8], [61.9, 0.42], [82.1, 0.2]]) { const o = c.createOscillator(), a = c.createGain(); o.type = "sawtooth"; o.frequency.value = hz; a.gain.value = v * 0.5; o.connect(a); a.connect(f); o.start(); }
    const slow = c.createOscillator(), depth = c.createGain(); slow.frequency.value = 0.07; depth.gain.value = 75; slow.connect(depth); depth.connect(f.frequency); slow.start();
    const s = c.createBufferSource(), w = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.hiss; s.loop = true; w.type = "bandpass"; w.frequency.value = 260; w.Q.value = 2.5; a.gain.value = 0.05; s.connect(w); w.connect(a); a.connect(g); s.start(); this.count("drone");
  }
  startTorch() {
    const c = this.context, n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let low = 0;
    for (let i = 0; i < n; i++) { const r = Math.random() * 2 - 1; low += (r - low) * 0.05; d[i] = low * 0.5; }
    for (let k = 0; k < 46; k++) { const at = Math.floor(Math.random() * (n - 900)), v = 0.15 + Math.random() ** 3 * 0.8, l = 60 + Math.random() * 420; for (let i = 0; i < l; i++) d[at + i] += (Math.random() * 2 - 1) * v * (1 - i / l) ** 2; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; f.type = "bandpass"; f.frequency.value = 1100; f.Q.value = 0.35; g.gain.value = 0.17; s.connect(f); f.connect(g); g.connect(this.main); s.start(); this.count("torch");
  }

  // ---- what is heard when ----------------------------------------------------
  follow(e, sim) {
    if (!this.context) return;
    const kind = (id) => sim.monsters.find((m) => m.id === id)?.kind;
    switch (e.type) {
      case "swing": this.play("swing", e.comboStep); break;
      case "dodge": this.play("roll"); break;
      case "hit": this.play("hit", e.kind === "slime" ? 0 : 1); if (e.kind === "rat") this.play("squeal"); break;
      case "blocked": this.play("block"); break;
      case "kill": this.play(e.kind === "slime" ? "splat" : e.kind === "rat" ? "squeal" : "bones", e.kind === "boss" ? 2 : 1); break;
      case "split": this.play("splat"); break;
      case "torch_recoil": if (kind(e.targetId) === "rat") this.play("squeal"); this.play("whoosh"); break;
      case "hero_hurt": this.play("hurt"); if (kind(e.sourceId) === "rat") this.play("squeal"); break;
      case "coin": this.play("coin"); break;
      case "potion_found": case "potion_drunk": this.play("potion"); break;
      case "chest_open": this.play("chest"); break;
      case "door_open": this.play("door"); break;
      case "key_found": this.play("chime"); break;
      case "door_unlocked": this.play("unlock"); break;
      case "upgrade": this.play("upgrade"); break;
      case "stairs": this.play("stairs"); break;
      case "boss_attack": this.play("growl"); break;
      case "boss_strike": this.play("thud"); break;
      case "trap_hit": this.play("trap"); break;
      case "death": this.play("death"); break;
    }
  }
  steps(h) { const n = Math.floor(h.walked / 0.75); if (n !== this.stepAt) { this.stepAt = n; if (h.action === "walk") this.play("footstep", n % 2); } }
}
const VOICE = {
  footstep: (s, k, r) => { s.noise("lowpass", 900 * r, 240, 1, 0.16, 0.07); return s.tone("sine", (k ? 118 : 104) * r, 60, 0.17, 0.06); },
  swing: (s, k, r) => (k === 2 ? s.noise("bandpass", 320 * r, 900, 0.8, 0.34, 0.24, { attack: 0.06 }) : s.noise("bandpass", (k === 3 ? 700 : 1300) * r, k === 3 ? 2600 : 3600, 1.6, 0.26, 0.14, { attack: 0.04 })),
  whoosh: (s, k, r) => s.noise("bandpass", 420 * r, 1300, 0.6, 0.3, 0.3, { attack: 0.05 }),
  roll: (s, k, r) => s.noise("lowpass", 1100 * r, 260, 0.7, 0.24, 0.24, { attack: 0.03 }),
  hit: (s, k, r) => { if (k) { s.tone("square", 2100 * r, 900, 0.07, 0.07); s.noise("highpass", 2600, 3800, 0.8, 0.3, 0.06); } else s.noise("lowpass", 1500, 260, 4, 0.4, 0.13); return s.tone("triangle", 210 * r, 52, 0.55, 0.13); },
  block: (s, k, r) => { for (const [hz, v] of [[1480, 0.13], [2230, 0.1], [3170, 0.07]]) s.tone("square", hz * r, hz * 0.97, v * 0.6, 0.22); return s.noise("highpass", 3000, 2000, 1, 0.26, 0.05); },
  bones: (s, k, r) => { let last; for (let i = 0; i < 7; i++) last = s.tone("triangle", (700 + Math.random() * 1100) * r / k, 300, 0.16, 0.05, { at: i * 0.045 + Math.random() * 0.02 }); s.tone("triangle", 160, 46, 0.5, 0.22); return last; },
  splat: (s, k, r) => { s.noise("lowpass", 2200 * r, 180, 6, 0.4, 0.2); return s.tone("sine", 320 * r, 70, 0.34, 0.16); },
  squeal: (s, k, r) => { const o = s.tone("sawtooth", 1900 * r, 1150, 0.1, 0.17, { cut: 4200 }); s.tone("square", 2850 * r, 1600, 0.035, 0.13, { at: 0.02 }); return o; },
  hurt: (s, k, r) => { s.noise("lowpass", 800, 200, 1, 0.4, 0.1); return s.tone("sawtooth", 230 * r, 105, 0.3, 0.2, { cut: 900 }); },
  coin: (s, k, r) => { s.tone("square", 1480 * r, 1480, 0.055, 0.05); return s.tone("square", 1975 * r, 1975, 0.06, 0.16, { at: 0.05 }); },
  potion: (s) => { let o; for (let i = 0; i < 4; i++) o = s.tone("sine", 320 + i * 110, 480 + i * 120, 0.2, 0.08, { at: i * 0.085 }); return o; },
  chest: (s, k, r) => { s.noise("bandpass", 300, 620, 7, 0.4, 0.36, { attack: 0.1 }); return s.tone("triangle", 120 * r, 70, 0.4, 0.16, { at: 0.32 }); },
  door: (s, k, r) => { s.noise("bandpass", 210 * r, 480, 9, 0.5, 0.42, { attack: 0.14 }); return s.tone("triangle", 90, 48, 0.4, 0.16, { at: 0.38 }); },
  unlock: (s) => { s.tone("square", 900, 700, 0.12, 0.03); s.tone("square", 1250, 800, 0.14, 0.04, { at: 0.13 }); s.noise("highpass", 2400, 1800, 1, 0.3, 0.05, { at: 0.13 }); return s.tone("triangle", 130, 52, 0.55, 0.3, { at: 0.26 }); },
  chime: (s) => { let o; [784, 988, 1319].forEach((hz, i) => { o = s.tone("triangle", hz, hz, 0.19, 0.42, { at: i * 0.1 }); }); return o; },
  upgrade: (s) => { let o; [392, 523, 659, 784, 1047].forEach((hz, i) => { o = s.tone("triangle", hz, hz, 0.19, 0.5, { at: i * 0.08 }); s.tone("sine", hz / 2, hz / 2, 0.12, 0.5, { at: i * 0.08 }); }); return o; },
  stairs: (s) => { let o; for (let i = 0; i < 6; i++) { s.noise("lowpass", 800 - i * 90, 180, 1, 0.3 * (1 - i * 0.12), 0.1, { at: i * 0.2 }); o = s.tone("sine", 112 - i * 9, 46, 0.36 * (1 - i * 0.12), 0.13, { at: i * 0.2 }); } return o; },
  growl: (s, k, r) => { s.noise("bandpass", 190, 110, 3, 0.5, 0.7, { attack: 0.18 }); return s.tone("sawtooth", 74 * r, 44, 0.5, 0.75, { attack: 0.14, cut: 420 }); },
  thud: (s) => { s.noise("lowpass", 900, 70, 1, 0.8, 0.45); return s.tone("sine", 92, 26, 0.95, 0.5); },
  trap: (s, k, r) => { s.noise("highpass", 2200, 4200, 1, 0.3, 0.09); return s.tone("sawtooth", 1300 * r, 500, 0.12, 0.13); },
  death: (s) => { s.tone("sawtooth", 196, 49, 0.34, 1.5, { cut: 700, attack: 0.03 }); return s.tone("triangle", 98, 32, 0.5, 1.9); },
};
