// Tiny sound effects made in code (no audio files needed) + camera shake.

export class Sfx {
  constructor() { this.ctx = null; this.on = true; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  _burst(freq, dur, vol, type = 'lowpass') {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.5;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  crash(power) { this._burst(300 + 500 * (1 - power), 0.25 + 0.3 * power, 0.25 + 0.6 * power); }
  woodBreak() { this._burst(1800, 0.18, 0.5, 'bandpass'); setTimeout(() => this._burst(900, 0.2, 0.4, 'bandpass'), 60); }
  glass(power) {   // bright tinkly smash
    if (!this.ctx || !this.on) return;
    this._burst(5200, 0.35, 0.45 * power, 'highpass');
    for (let i = 0; i < 5; i++) setTimeout(() => this._ting(2500 + Math.random() * 3500, 0.12 * power), 30 + i * 45 + Math.random() * 40);
  }
  _ting(freq, vol) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.3);
  }
  fire() { this._burst(600, 0.9, 0.5); setTimeout(() => this._burst(200, 1.2, 0.6), 80); }
  hit(power = 0.6) { this._burst(700, 0.12, 0.5 * power + 0.2); }
  whoosh() { this._burst(2400, 0.12, 0.12, 'bandpass'); }
  bite() { this._burst(1500, 0.08, 0.35, 'bandpass'); }
  hurt() { this._burst(400, 0.15, 0.3); }
  boom(power = 1) {
    if (!this.ctx || !this.on) return;
    this._burst(180, 1.6, 0.9 * power); this._burst(900, 0.5, 0.6 * power);
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.2);
    g.gain.setValueAtTime(0.7 * power, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 1.4);
  }
  splash() { this._burst(1200, 0.6, 0.35, 'highpass'); }
}

export class Shake {
  constructor() { this.amount = 0; this.phase = 0; }
  add(a) { this.amount = Math.min(1, Math.max(this.amount, a)); }
  update(dt) {
    this.phase += dt * 34;
    this.amount = Math.max(0, this.amount * Math.exp(-5.2 * dt) - dt * 0.18);
  }
  offset(out) {
    if (this.amount <= 0.002) { out.set(0, 0, 0); return; }
    const a = this.amount * this.amount * 0.42;
    const p = this.phase;
    out.set(
      (Math.sin(p * 1.13) + 0.5 * Math.cos(p * 2.31)) * a * 0.72,
      (Math.cos(p * 1.47) + 0.4 * Math.sin(p * 2.77)) * a * 0.55,
      Math.sin(p * 0.89) * a * 0.35
    );
  }
}
