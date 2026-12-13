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
  splash() { this._burst(1200, 0.6, 0.35, 'highpass'); }
}

export class Shake {
  constructor() { this.amount = 0; }
  add(a) { this.amount = Math.min(1, Math.max(this.amount, a)); }
  update(dt) { this.amount = Math.max(0, this.amount - dt * 2.2); }
  offset(out) { const a = this.amount * this.amount * 0.7; out.set((Math.random() - .5) * a, (Math.random() - .5) * a, (Math.random() - .5) * a); }
}
