// Procedural party soundtrack + comic SFX (Web Audio, no files).
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const BPM = 124;
const STEP = 60 / BPM / 4;
// C - G - Am - F
const PROG = [
  { root: 48, tones: [0, 4, 7] },
  { root: 43, tones: [0, 4, 7] },
  { root: 45, tones: [0, 3, 7] },
  { root: 41, tones: [0, 4, 7] },
];
// lead motif per bar: [step, semitone above C5, len16]
const LEAD = [
  [[0, 7, 2], [3, 9, 1], [4, 7, 2], [6, 4, 2], [10, 7, 2], [12, 12, 4]],
  [[0, 11, 2], [3, 9, 1], [4, 7, 2], [6, 2, 2], [10, 7, 2], [12, 11, 4]],
  [[0, 9, 2], [3, 12, 1], [4, 9, 2], [6, 4, 2], [10, 9, 2], [12, 16, 4]],
  [[0, 14, 2], [2, 12, 2], [4, 9, 2], [8, 5, 2], [10, 7, 2], [12, 9, 2], [14, 12, 2]],
];

export class PartyAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.playing = false;
    this.intensity = 0;
    this.next = 0;
    this.step = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 10;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      this.master.connect(comp);
      comp.connect(ctx.destination);
      this.music = ctx.createGain();
      this.music.gain.value = 0.55;
      this.music.connect(this.master);
      this.sfx = ctx.createGain();
      this.sfx.gain.value = 0.95;
      this.sfx.connect(this.master);
      const len = Math.floor(ctx.sampleRate * 1.8);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      }
      this.verb = ctx.createConvolver();
      this.verb.buffer = ir;
      this.verbIn = ctx.createGain();
      this.verbIn.gain.value = 0.28;
      this.verbIn.connect(this.verb);
      this.verb.connect(this.master);
      const nl = Math.floor(ctx.sampleRate * 1.5);
      this.noise = ctx.createBuffer(1, nl, ctx.sampleRate);
      const nd = this.noise.getChannelData(0);
      for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    return this.muted;
  }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  startMusic() {
    this.ensure();
    this.playing = true;
    this.intensity = 0;
    this.step = 0;
    this.next = this.ctx.currentTime + 0.05;
  }
  stopMusic() { this.playing = false; }

  tick() {
    if (!this.playing || !this.ctx) return;
    while (this.next < this.ctx.currentTime + 0.18) {
      this._step(this.step, this.next);
      this.step++;
      this.next += STEP;
    }
  }

  // ---------------------------------------------------------------- helpers ---
  _osc(type, f, t, dur, peak, dest, a = 0.004, rel = 0.06, detune = 0) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0.0001, t + Math.max(a, dur), rel);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + rel * 7 + 0.05);
    return { o, g };
  }
  _noise(t, dur, peak, type, freq, q, dest, rel = 0.04) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.setTargetAtTime(0.0001, t + dur, rel);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random());
    s.stop(t + dur + rel * 7 + 0.05);
    return { s, f, g };
  }
  _lp(freq, q = 0.8, dest = this.music) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q;
    f.connect(dest);
    return f;
  }

  _step(step, t) {
    const s16 = step % 16;
    const bar = Math.floor(step / 16);
    const ch = PROG[bar % 4];
    const M = this.music;
    const hot = this.intensity;
    const intro = bar < 1;
    // kick
    if (s16 % 4 === 0) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(intro ? 0.35 : 0.55, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(M);
      o.start(t); o.stop(t + 0.25);
    }
    // clap
    if (!intro && (s16 === 4 || s16 === 12)) {
      for (let k = 0; k < 3; k++) this._noise(t + k * 0.008, 0.01, 0.15, 'bandpass', 1600, 1.1, M, 0.03);
      this._noise(t + 0.025, 0.05, 0.08, 'bandpass', 1400, 1, this.verbIn, 0.06);
    }
    // hats
    if (s16 % 4 === 2) this._noise(t, 0.03, 0.07, 'highpass', 7500, 0.8, M, 0.02);
    if (hot > 0 && s16 % 2 === 1) this._noise(t, 0.015, 0.04, 'highpass', 9000, 0.8, M, 0.015);
    // offbeat house bass
    if (s16 % 4 === 2 || (s16 === 0 && !intro) || s16 === 7) {
      const lp = this._lp(520 + hot * 400, 5);
      this._osc('sawtooth', mtof(ch.root - 12), t, STEP * 1.3, 0.16, lp, 0.004, 0.04);
      this._osc('sine', mtof(ch.root - 12), t, STEP * 1.3, 0.12, M, 0.004, 0.04);
    }
    // chord plucks
    if ([0, 3, 6, 10, 13].includes(s16)) {
      const lp = this._lp(2200, 1);
      lp.connect(this.verbIn);
      for (const tn of ch.tones) {
        this._osc('sawtooth', mtof(ch.root + 12 + tn), t, 0.07, 0.022, lp, 0.003, 0.06, -6);
        this._osc('square', mtof(ch.root + 12 + tn), t, 0.07, 0.014, lp, 0.003, 0.06, 6);
      }
    }
    // lead
    if (bar >= 2) {
      for (const [st, semi, len] of LEAD[bar % 4]) {
        if (st === s16) {
          const lp = this._lp(3200, 1.2);
          lp.connect(this.verbIn);
          const f = mtof(72 + semi);
          this._osc('square', f, t, STEP * len * 0.9, 0.035, lp, 0.006, 0.06);
          this._osc('triangle', f * 2, t, STEP * len * 0.9, 0.025, lp, 0.006, 0.06);
        }
      }
    }
    // final-10s riser & snare roll
    if (hot > 0) {
      if (s16 % 2 === 0) this._noise(t, 0.04, 0.05 + (s16 / 16) * 0.06, 'bandpass', 2200, 0.8, M, 0.03);
      if (s16 === 0) {
        const n = this._noise(t, STEP * 15, 0.06, 'bandpass', 600, 2, M, 0.05);
        n.f.frequency.setValueAtTime(500, t);
        n.f.frequency.exponentialRampToValueAtTime(5000, t + STEP * 15);
      }
    }
  }

  // ---------------------------------------------------------------- SFX ------
  _now() { return this.ctx ? this.ctx.currentTime + 0.003 : 0; }

  dash(mega = false) {
    if (!this.ctx) return;
    const t = this._now();
    const n = this._noise(t, 0.2, 0.18, 'bandpass', 600, 2.5, this.sfx, 0.05);
    n.f.frequency.setValueAtTime(500, t);
    n.f.frequency.exponentialRampToValueAtTime(3800, t + 0.18);
    this._osc('triangle', 520, t, 0.08, 0.05, this.sfx, 0.003, 0.04);
    if (mega) {
      this._noise(t, 0.05, 0.35, 'highpass', 1200, 0.7, this.sfx, 0.05);
      [0, 4, 7, 12].forEach((s, i) => this._osc('square', mtof(76 + s), t + i * 0.04, 0.06, 0.05, this.verbIn, 0.003, 0.05));
    }
  }

  bonk(power = 1) {
    if (!this.ctx) return;
    const t = this._now();
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(380, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    o.frequency.exponentialRampToValueAtTime(260 + power * 60, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.35 * Math.min(1.3, power), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(this.sfx);
    o.start(t); o.stop(t + 0.32);
    this._noise(t, 0.02, 0.2 * power, 'lowpass', 1500, 0.7, this.sfx, 0.03);
  }

  bump() {
    if (!this.ctx) return;
    const t = this._now();
    this._osc('sine', 220, t, 0.05, 0.12, this.sfx, 0.003, 0.04);
  }

  crack() {
    if (!this.ctx) return;
    const t = this._now();
    for (let k = 0; k < 4; k++) this._noise(t + k * 0.035 + Math.random() * 0.02, 0.012, 0.14, 'highpass', 2500 + Math.random() * 2500, 1, this.sfx, 0.015);
    this._osc('triangle', 180, t, 0.05, 0.05, this.sfx, 0.002, 0.04);
  }

  sink() {
    if (!this.ctx) return;
    const t = this._now();
    const n = this._noise(t, 0.5, 0.09, 'lowpass', 500, 1, this.sfx, 0.2);
    n.f.frequency.setValueAtTime(600, t);
    n.f.frequency.exponentialRampToValueAtTime(140, t + 0.6);
  }

  splash(big = false) {
    if (!this.ctx) return;
    const t = this._now();
    const n = this._noise(t, 0.45, big ? 0.4 : 0.28, 'lowpass', 2500, 0.8, this.sfx, 0.18);
    n.f.frequency.setValueAtTime(3000, t);
    n.f.frequency.exponentialRampToValueAtTime(260, t + 0.5);
    for (let k = 0; k < 6; k++) {
      const tt = t + 0.12 + Math.random() * 0.5;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f0 = 400 + Math.random() * 500;
      o.frequency.setValueAtTime(f0, tt);
      o.frequency.exponentialRampToValueAtTime(f0 * 2.2, tt + 0.06);
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.linearRampToValueAtTime(0.05, tt + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08);
      o.connect(g); g.connect(this.sfx);
      o.start(tt); o.stop(tt + 0.1);
    }
  }

  pickup() {
    if (!this.ctx) return;
    const t = this._now();
    [72, 76, 79, 84, 88].forEach((n, i) => this._osc('triangle', mtof(n), t + i * 0.045, 0.1, 0.09, this.verbIn, 0.003, 0.07));
    [72, 76, 79, 84, 88].forEach((n, i) => this._osc('square', mtof(n), t + i * 0.045, 0.06, 0.03, this.sfx, 0.003, 0.05));
  }

  beep(high = false) {
    if (!this.ctx) return;
    const t = this._now();
    this._osc('square', high ? 1320 : 880, t, high ? 0.4 : 0.09, 0.07, this.sfx, 0.003, 0.06);
    this._osc('sine', high ? 660 : 440, t, high ? 0.4 : 0.09, 0.08, this.sfx, 0.003, 0.06);
  }

  go() {
    if (!this.ctx) return;
    const t = this._now();
    [60, 64, 67, 72].forEach((n) => this._osc('sawtooth', mtof(n + 12), t, 0.35, 0.05, this._lp(3000, 1, this.sfx), 0.01, 0.12));
  }

  cheer() {
    if (!this.ctx) return;
    const t = this._now();
    const c = this._noise(t, 1.3, 0.08, 'bandpass', 1300, 0.8, this.sfx, 0.5);
    const lfo = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    lfo.frequency.value = 9;
    lg.gain.value = 0.03;
    lfo.connect(lg); lg.connect(c.g.gain);
    lfo.start(t); lfo.stop(t + 2.2);
  }

  boom(delay = 0, amt = 1) {
    if (!this.ctx) return;
    const t = this._now() + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.35);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32 * amt, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); g.connect(this.sfx);
    o.start(t); o.stop(t + 0.55);
    this._noise(t, 0.08, 0.1 * amt, 'lowpass', 900, 0.7, this.sfx, 0.08);
    for (let k = 0; k < 7; k++) this._noise(t + 0.25 + Math.random() * 0.7, 0.006, 0.04 * amt * Math.random(), 'highpass', 3500 + Math.random() * 3000, 1, this.sfx, 0.01);
  }

  fanfare() {
    if (!this.ctx) return;
    const t = this._now();
    const notes = [[0, 60], [0.12, 64], [0.24, 67], [0.36, 72], [0.6, 76], [0.6, 79], [0.6, 84]];
    for (const [d, n] of notes) {
      const lp = this._lp(3500, 1, this.sfx);
      lp.connect(this.verbIn);
      for (const dt of [-8, 8]) this._osc('sawtooth', mtof(n), t + d, d >= 0.6 ? 1.4 : 0.14, 0.045, lp, 0.01, d >= 0.6 ? 0.4 : 0.06, dt);
    }
    this.cheer();
  }

  sadTrombone() {
    if (!this.ctx) return;
    const t = this._now();
    [[0, 55], [0.32, 54], [0.64, 53], [0.96, 52]].forEach(([d, n], i) => {
      const lp = this._lp(1200, 2, this.sfx);
      const { o } = this._osc('sawtooth', mtof(n), t + d, i === 3 ? 0.8 : 0.26, 0.08, lp, 0.02, 0.1);
      if (i === 3) {
        const lfo = this.ctx.createOscillator();
        const lg = this.ctx.createGain();
        lfo.frequency.value = 6; lg.gain.value = 18;
        lfo.connect(lg); lg.connect(o.detune);
        lfo.start(t + d); lfo.stop(t + d + 1.2);
      }
    });
  }
}
