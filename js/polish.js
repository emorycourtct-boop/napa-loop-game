// Polish pass (Dec 22, 2026): shared mobile-feel helpers for Levels 1, 2 and 3.
// Loaded by boot.js before the level module. Nothing here changes story, dialogue or gameplay rules.
import * as THREE from 'three';

// ---------- 1. consistent tone mapping on every renderer ----------
// Neutral tone mapping keeps the artists' colours and only rolls off the brightest spots (crisp, not washed out or muddy).
try {
  const proto = THREE.WebGLRenderer.prototype;
  const render = proto.render;
  proto.render = function (scene, camera) {
    if (!this.__polished) { this.__polished = true; this.toneMapping = THREE.NeutralToneMapping; this.toneMappingExposure = 1.0; }
    return render.call(this, scene, camera);
  };
} catch (_) {}

// ---------- 2. voice ducking: background music / ambience dips smoothly while a voice line plays ----------
const DUCK = 0.35;          // background level while a voice plays
const voices = new Set();   // <audio> voice elements currently playing
let csVoices = 0;           // cutscene voice sources (Web Audio) currently playing
const media = new Set();    // <audio> elements seen
const bgGains = new Set();  // Web Audio gain params that feed looping music / ambience
let duckLevel = 1, lastT = performance.now();
const isVoiceUrl = (u) => /audio\/voice\//.test(String(u || ''));
const isBgUrl = (u) => /audio\/(music|sfx)\//.test(String(u || ''));
const voiceBufs = new WeakSet();

// <audio>: remember each element's own volume and scale background ones by the duck level
try {
  const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
  const applyMedia = (a) => {
    if (a.__baseVol == null) a.__baseVol = desc.get.call(a);
    try { desc.set.call(a, Math.max(0, Math.min(1, a.__baseVol * (a.__bg ? duckLevel : 1)))); } catch (_) {}
  };
  Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
    configurable: true, enumerable: desc.enumerable,
    get() { return this.__baseVol != null ? this.__baseVol : desc.get.call(this); },
    set(v) { this.__baseVol = +v; applyMedia(this); },
  });
  const tag = (a) => {
    const u = a.currentSrc || a.src || a.getAttribute('src') || '';
    if (isVoiceUrl(u)) { a.__voice = true; a.__bg = false; }
    else if (isBgUrl(u)) { a.__bg = true; a.__voice = false; }
  };
  const onPlay = (e) => { const a = e.target; if (!(a instanceof HTMLMediaElement)) return; media.add(a); tag(a); if (a.__voice && !a.paused) voices.add(a); applyMedia(a); };
  const onStop = (e) => { if (e.target instanceof HTMLMediaElement) voices.delete(e.target); };
  // <audio> elements are usually never attached to the page, so their events don't reach document: hook play()/pause() directly
  try {
    const mp = HTMLMediaElement.prototype;
    const oPlay = mp.play;
    mp.play = function (...a) { try { onPlay({ target: this }); } catch (_) {} const r = oPlay.apply(this, a); if (r && r.then) r.then(() => { try { onPlay({ target: this }); } catch (_) {} }, () => { voices.delete(this); }); return r; };
    const oPause = mp.pause;
    mp.pause = function (...a) { voices.delete(this); return oPause.apply(this, a); };
  } catch (_) {}
  document.addEventListener('play', onPlay, true);
  document.addEventListener('playing', onPlay, true);
  for (const ev of ['pause', 'ended', 'emptied', 'abort']) document.addEventListener(ev, onStop, true);
  window.__duckMedia = { media, applyMedia };
} catch (_) {}

// Web Audio: looping music / ambience reaches the speakers through a GainNode connected to the destination.
// Remember each gain's own value and scale background ones by the duck level. Voice buffers are tagged via their fetch URL.
try {
  const up = new WeakMap();
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    try {
      if (dest instanceof AudioNode) { let l = up.get(dest); if (!l) up.set(dest, (l = [])); if (!l.includes(this)) l.push(this); }
      if (dest instanceof AudioDestinationNode && this instanceof GainNode) this.__toDest = true;
    } catch (_) {}
    return origConnect.call(this, dest, ...rest);
  };
  const feedsLoop = (node, depth) => {
    if (!node || depth > 6) return false;
    if (node instanceof AudioBufferSourceNode) return !!node.loop;
    for (const i of up.get(node) || []) if (feedsLoop(i, depth + 1)) return true;
    return false;
  };
  const gp = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
  const applyGain = (p) => { try { gp.set.call(p, p.__base * (p.__bg ? duckLevel : 1)); } catch (_) {} };
  Object.defineProperty(AudioParam.prototype, 'value', {
    configurable: true, enumerable: gp.enumerable,
    get() { return this.__base != null ? this.__base : gp.get.call(this); },
    set(v) {
      const owner = this.__gainOwner;
      if (owner && owner.gain === this) {
        if (!this.__bg && owner.__toDest && feedsLoop(owner, 0)) { this.__bg = true; bgGains.add(this); }
        this.__base = +v; applyGain(this); return;
      }
      gp.set.call(this, v);
    },
  });
  const origCreateGain = BaseAudioContext.prototype.createGain;
  BaseAudioContext.prototype.createGain = function () { const g = origCreateGain.call(this); try { g.gain.__gainOwner = g; } catch (_) {} return g; };

  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const p = origFetch.call(this, input, init);
    if (!isVoiceUrl(url)) return p;
    return p.then((res) => {
      try { const ab = res.arrayBuffer.bind(res); res.arrayBuffer = () => ab().then((b) => { try { b.__voice = true; } catch (_) {} return b; }); } catch (_) {}
      return res;
    });
  };
  const origDecode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (buf, ok, fail) {
    const voice = !!(buf && buf.__voice);
    const mark = (b) => { try { if (b && voice) voiceBufs.add(b); } catch (_) {} return b; };
    const r = origDecode.call(this, buf, ok ? (b) => ok(mark(b)) : ok, fail);
    return r && r.then ? r.then(mark) : r;
  };
  const origStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    try {
      if (this.buffer && voiceBufs.has(this.buffer) && !this.loop) {
        csVoices++;
        let done = false;
        const end = () => { if (!done) { done = true; csVoices = Math.max(0, csVoices - 1); } };
        this.addEventListener('ended', end);
        const off = args.length > 1 && args[1] ? +args[1] : 0;
        setTimeout(end, Math.max(0.2, this.buffer.duration - off) * 1000 + 150);
      }
    } catch (_) {}
    return origStart.apply(this, args);
  };
} catch (_) {}

function voiceActive() {
  for (const a of voices) if (a.paused || a.ended) voices.delete(a);
  return voices.size > 0 || csVoices > 0;
}
function tickDuck() {
  const now = performance.now(); const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  const target = voiceActive() ? DUCK : 1;
  if (Math.abs(target - duckLevel) > 0.001) {
    const rate = target < duckLevel ? 9 : 2.2;   // dip quickly, come back gently
    const next = duckLevel + (target - duckLevel) * (1 - Math.exp(-rate * dt));
    duckLevel = Math.abs(target - next) < 0.01 ? target : next;
    if (window.__duckMedia) for (const a of media) if (a.__bg) window.__duckMedia.applyMedia(a);
    for (const p of bgGains) { try { p.value = p.__base; } catch (_) {} }
  }
  window.__duck = { level: +duckLevel.toFixed(3), voices: voices.size, csVoices, bgGains: bgGains.size, bgMedia: [...media].filter((a) => a.__bg).length };
  requestAnimationFrame(tickDuck);
}
requestAnimationFrame(tickDuck);

// ---------- 3. short fade to black when entering / leaving an interior (covers the camera cut) ----------
let fadeEl = null;
function fadePulse() {
  if (document.body.classList.contains('cutscene')) return;
  if (!fadeEl) {
    fadeEl = document.createElement('div'); fadeEl.id = 'polishFade';
    fadeEl.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:40;transition:opacity .22s ease';
    document.body.appendChild(fadeEl);
  }
  fadeEl.style.transition = 'opacity .14s ease'; fadeEl.style.opacity = '0.92';
  clearTimeout(fadeEl.__t);
  fadeEl.__t = setTimeout(() => { fadeEl.style.transition = 'opacity .45s ease'; fadeEl.style.opacity = '0'; }, 160);
}
function watchInteriorSwitches() {
  let prev = null;
  setInterval(() => {
    const g = window.__game;
    let s = null;
    try { if (g && typeof g.back === 'function' && g.back() && g.back().sceneState) s = g.back().sceneState(); } catch (_) {}
    if (s == null) { const b = document.body.classList; s = (b.contains('interior') ? 'in' : 'out') + (b.contains('cavern') ? 'c' : ''); }
    if (prev !== null && s !== prev && !document.body.classList.contains('cutscene')) fadePulse();
    prev = s;
  }, 90);
}
watchInteriorSwitches();

// ---------- 4. player hit flash: red edge flash whenever Shelly loses health ----------
function watchHealth() {
  const fill = document.getElementById('pHealthFill'); const flash = document.getElementById('hurtFlash');
  if (!fill || !flash) return;
  let last = parseFloat(fill.style.width); if (isNaN(last)) last = 100;
  new MutationObserver(() => {
    const w = parseFloat(fill.style.width);
    if (!isNaN(w) && w < last - 0.01 && !document.body.classList.contains('cutscene')) {
      flash.classList.add('on'); clearTimeout(flash.__t); flash.__t = setTimeout(() => flash.classList.remove('on'), 150);
    }
    if (!isNaN(w)) last = w;
  }).observe(fill, { attributes: true, attributeFilter: ['style'] });
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', watchHealth); else watchHealth();
