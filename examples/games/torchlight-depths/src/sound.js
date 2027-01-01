// Every sound is synthesised. Nothing plays until the person clicks.
export class Sound {
  constructor() {
    this.on = false;
    this.last = {};
  }
  start() {
    if (this.on) return;
    const A = (this.a = new (window.AudioContext || window.webkitAudioContext)());
    this.on = true;
    this.out = A.createGain();
    this.out.gain.value = 0.55;
    const comp = A.createDynamicsCompressor();
    this.out.connect(comp).connect(A.destination);
    const n = A.createBuffer(1, A.sampleRate * 2, A.sampleRate),
      d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    const delay = A.createDelay();
    delay.delayTime.value = 0.19;
    const back = A.createGain();
    back.gain.value = 0.3;
    const damp = A.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 1300;
    this.room = A.createGain();
    this.room.gain.value = 0.32;
    this.room.connect(delay).connect(damp).connect(back).connect(delay);
    damp.connect(this.out);
    for (const [f, g] of [
      [41.2, 0.1],
      [61.9, 0.055],
      [82.9, 0.028],
    ]) {
      const o = A.createOscillator(),
        v = A.createGain(),
        l = A.createOscillator(),
        lg = A.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      v.gain.value = g;
      l.frequency.value = 0.05 + f / 2000;
      lg.gain.value = g * 0.5;
      l.connect(lg).connect(v.gain);
      o.connect(v).connect(this.out);
      o.start();
      l.start();
    }
    const wind = A.createBufferSource(),
      wf = A.createBiquadFilter(),
      wg = A.createGain();
    wind.buffer = n;
    wind.loop = true;
    wf.type = 'bandpass';
    wf.frequency.value = 260;
    wf.Q.value = 2;
    wg.gain.value = 0.035;
    wind.connect(wf).connect(wg).connect(this.out);
    wind.start();
    this.crackle();
  }
  crackle() {
    if (this.a.state === 'running') {
      this.hiss(0.02 + Math.random() * 0.03, 2400 + Math.random() * 3000, 0.05 + Math.random() * 0.07, 3);
      if (Math.random() < 0.3) this.hiss(0.3, 500, 0.03, 0.7);
    }
    setTimeout(() => this.crackle(), 50 + Math.random() * 170);
  }
  tone(f, to, t, g, type = 'sine', at = 0) {
    const A = this.a,
      o = A.createOscillator(),
      v = A.createGain(),
      s = A.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(f, s);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t);
    v.gain.setValueAtTime(0.0001, s);
    v.gain.exponentialRampToValueAtTime(g, s + 0.006);
    v.gain.exponentialRampToValueAtTime(0.0001, s + t);
    o.connect(v);
    v.connect(this.out);
    v.connect(this.room);
    o.start(s);
    o.stop(s + t + 0.02);
  }
  hiss(t, f, g, q = 1, to = 0, at = 0, type = 'bandpass') {
    const A = this.a,
      b = A.createBufferSource(),
      l = A.createBiquadFilter(),
      v = A.createGain(),
      s = A.currentTime + at;
    b.buffer = this.noise;
    l.type = type;
    l.Q.value = q;
    l.frequency.setValueAtTime(f, s);
    if (to) l.frequency.exponentialRampToValueAtTime(to, s + t);
    v.gain.setValueAtTime(g, s);
    v.gain.exponentialRampToValueAtTime(0.0001, s + t);
    b.connect(l).connect(v);
    v.connect(this.out);
    v.connect(this.room);
    b.start(s, Math.random());
    b.stop(s + t + 0.02);
  }
  play(e, hero) {
    if (!this.on || this.a.state !== 'running') return;
    const now = this.a.currentTime;
    if (now - (this.last[e.type] || 0) < 0.035) return;
    this.last[e.type] = now;
    const r = () => 0.92 + Math.random() * 0.16;
    if (e.x !== undefined && Math.hypot(e.x - hero.x, e.z - hero.z) > 10) return;
    switch (e.type) {
      case 'step':
        this.hiss(0.06, 420 * r(), 0.16, 1.2);
        this.hiss(0.03, 1900 * r(), 0.05, 2);
        break;
      case 'swing':
        this.hiss(0.17, e.n === 2 ? 700 : 1100 * r(), 0.24, 1.6, e.n === 2 ? 2100 : 2800);
        break;
      case 'hit':
        this.tone((e.heavy ? 130 : 190) * r(), 52, 0.16, 0.5, 'triangle');
        this.hiss(0.09, e.kind === 'skeleton' ? 2600 : 900, 0.42, 1.4);
        if (e.kind === 'skeleton') this.tone(900 * r(), 500, 0.05, 0.12, 'square');
        break;
      case 'block':
        this.tone(1850 * r(), 1500, 0.22, 0.15, 'square');
        this.tone(2790, 2500, 0.3, 0.09, 'triangle');
        break;
      case 'scorch':
        this.hiss(0.35, 1400, 0.22, 0.8, 400);
        break;
      case 'kill':
        if (e.kind === 'rat') this.tone(1500 * r(), 500, 0.2, 0.17, 'sawtooth');
        else if (e.kind.startsWith('slime')) {
          this.hiss(0.24, 600, 0.4, 1.4, 160);
          this.tone(240, 60, 0.2, 0.3);
        } else for (let n = 0; n < 5; n++) this.tone(700 * r() - n * 60, 260, 0.07, 0.15, 'triangle', n * 0.045);
        break;
      case 'squeak':
        this.tone(1750 * r(), 2500, 0.09, 0.09, 'sawtooth');
        this.tone(2300, 1500, 0.1, 0.07, 'sawtooth', 0.09);
        break;
      case 'hop':
        this.tone(130 * r(), 290, 0.13, 0.14);
        break;
      case 'splat':
        this.hiss(0.1, 380, 0.18, 1.2, 180);
        break;
      case 'windup':
        this.tone(e.boss ? 70 : 210, e.boss ? 120 : 330, 0.38, 0.13, 'sawtooth');
        break;
      case 'bone':
        this.hiss(0.16, 800, 0.2, 1.2, 2100);
        break;
      case 'roar':
        this.tone(110, 46, 0.75, 0.4, 'sawtooth');
        this.hiss(0.7, 340, 0.3, 0.8, 120);
        break;
      case 'slam':
        this.tone(95, 28, 0.5, 0.7);
        this.hiss(0.35, 260, 0.5, 0.7, 90);
        break;
      case 'hurt':
        this.tone(300, 90, 0.24, 0.36, 'sawtooth');
        this.hiss(0.12, 700, 0.32, 1);
        break;
      case 'dodge':
        this.hiss(0.24, 500, 0.2, 1, 1300);
        break;
      case 'pickup':
        if (e.kind === 'coin') {
          this.tone(1320 * r(), 1320, 0.07, 0.12, 'square');
          this.tone(1980, 1980, 0.16, 0.1, 'square', 0.05);
        } else {
          this.tone(660, 660, 0.1, 0.15, 'triangle');
          this.tone(990, 990, 0.22, 0.15, 'triangle', 0.1);
        }
        break;
      case 'potion':
        for (let n = 0; n < 4; n++) this.tone(320 + n * 110, 500 + n * 130, 0.1, 0.16, 'sine', n * 0.08);
        break;
      case 'chest':
        this.hiss(0.2, 500, 0.24, 3, 900);
        this.tone(190, 110, 0.2, 0.26, 'triangle');
        break;
      case 'door':
        this.hiss(0.5, 260, 0.22, 5, 480);
        this.tone(85, 60, 0.45, 0.2, 'sawtooth');
        break;
      case 'unlock':
        this.tone(520, 520, 0.05, 0.2, 'square');
        this.tone(350, 350, 0.08, 0.22, 'square', 0.12);
        this.tone(120, 60, 0.4, 0.4, 'triangle', 0.22);
        break;
      case 'stairs':
        for (let n = 0; n < 5; n++) {
          this.hiss(0.09, 420 - n * 45, 0.24 - n * 0.03, 1.2, 0, n * 0.16);
        }
        break;
      case 'upgrade':
        [392, 523, 659, 784].forEach((f, n) => this.tone(f, f, 0.4, 0.15, 'triangle', n * 0.09));
        break;
      case 'spikes':
        this.tone(900, 1600, 0.07, 0.08, 'square');
        this.hiss(0.08, 3000, 0.12, 2);
        break;
      case 'rise':
        this.hiss(0.5, 300, 0.22, 1, 800);
        break;
      case 'dead':
        this.tone(220, 48, 1.5, 0.4, 'sawtooth');
        break;
    }
  }
}
