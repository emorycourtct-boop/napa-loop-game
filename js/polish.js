// Polish pass (Dec 22–26, 2026): shared mobile-feel helpers, IBL RoomEnvironment, ACESFilmic tone mapping & hitstop for Levels 1, 2 and 3.
// Loaded by boot.js before the level module. Nothing here changes story, dialogue or gameplay rules.
import * as THREE from 'three';

// ---------- 1. ACESFilmic tone mapping + procedural RoomEnvironment IBL (zero network downloads) ----------
const LEVEL_LOOK = {
  level1:  { exposure: 1.08, envExt: 0.62, envInt: 0.24, sky: 0xffd2a8, ground: 0x5c5142, key: [5.5, 4.2, 2.8], fill: [1.3, 1.8, 2.4] },
  sandbox: { exposure: 1.08, envExt: 0.62, envInt: 0.24, sky: 0xffd2a8, ground: 0x5c5142, key: [5.5, 4.2, 2.8], fill: [1.3, 1.8, 2.4] },
  level2:  { exposure: 1.04, envExt: 0.56, envInt: 0.22, sky: 0xbfd0e4, ground: 0x3b4439, key: [4.2, 3.6, 3.0], fill: [1.5, 1.9, 2.6] },
  level3:  { exposure: 1.06, envExt: 0.52, envInt: 0.32, sky: 0xfff0dc, ground: 0x7c6a54, key: [4.6, 4.0, 3.2], fill: [2.2, 2.0, 1.8] },
};

function buildRoomEnvironment(renderer, look) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = new THREE.Scene();

  // Soft studio box matching Three.js RoomEnvironment philosophy, tinted to the level's mood
  const boxGeo = new THREE.BoxGeometry(20, 12, 20);
  const boxMat = new THREE.MeshBasicMaterial({ color: look.ground, side: THREE.BackSide });
  env.add(new THREE.Mesh(boxGeo, boxMat));

  // Ceiling sky bounce panel
  const ceilGeo = new THREE.PlaneGeometry(18, 18);
  const ceilMat = new THREE.MeshBasicMaterial({ color: look.sky, side: THREE.DoubleSide });
  const ceil = new THREE.Mesh(ceilGeo, ceilMat);
  ceil.position.set(0, 5.8, 0); ceil.rotation.x = Math.PI / 2;
  env.add(ceil);

  // Warm key light panel (creates crisp specular reflections on Tesla paint, glass, chrome, tinfoil)
  const keyGeo = new THREE.PlaneGeometry(6.5, 4.2);
  const keyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...look.key), side: THREE.DoubleSide });
  const keyP = new THREE.Mesh(keyGeo, keyMat);
  keyP.position.set(-6.5, 3.6, -7.2); keyP.lookAt(0, 0, 0);
  env.add(keyP);

  // Cool sky fill panel opposite key
  const fillGeo = new THREE.PlaneGeometry(7.5, 4.5);
  const fillMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...look.fill), side: THREE.DoubleSide });
  const fillP = new THREE.Mesh(fillGeo, fillMat);
  fillP.position.set(7.2, 2.6, 6.2); fillP.lookAt(0, 0, 0);
  env.add(fillP);

  // Side rim strip for silhouette separation on characters & cars
  const rimGeo = new THREE.PlaneGeometry(5.5, 2.4);
  const rimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.key[0] * 0.65, look.key[1] * 0.65, look.key[2] * 0.72), side: THREE.DoubleSide });
  const rimP = new THREE.Mesh(rimGeo, rimMat);
  rimP.position.set(0, 2.4, 8.8); rimP.lookAt(0, 0, 0);
  env.add(rimP);

  const rt = pmrem.fromScene(env, 0.04);
  pmrem.dispose();
  boxGeo.dispose(); boxMat.dispose();
  ceilGeo.dispose(); ceilMat.dispose();
  keyGeo.dispose(); keyMat.dispose();
  fillGeo.dispose(); fillMat.dispose();
  rimGeo.dispose(); rimMat.dispose();
  return rt;
}

function isInteriorOrDark() {
  const b = document.body.classList;
  if (b.contains('interior') || b.contains('cavern')) return true;
  try {
    const g = window.__game;
    if (g && typeof g.back === 'function' && g.back()) {
      if (typeof g.back().inScene === 'function' && g.back().inScene()) return true;
    }
  } catch (_) {}
  return false;
}

export function applyRendererPolish(renderer, scene, modeOverride) {
  if (!renderer || !scene) return;
  const mode = modeOverride || document.body.dataset.mode || 'level1';
  const look = LEVEL_LOOK[mode] || LEVEL_LOOK.level1;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;
  renderer.__look = look;
  if (!renderer.__envRT) {
    try { renderer.__envRT = buildRoomEnvironment(renderer, look); } catch (e) { console.warn('IBL init skipped', e); }
  }
  if (renderer.__envRT) {
    scene.environment = renderer.__envRT.texture;
    scene.environmentIntensity = isInteriorOrDark() ? look.envInt : look.envExt;
    scene.__iblBound = true;
  }
  if (!renderer.__renderWrapped) {
    renderer.__renderWrapped = true;
    const origRender = renderer.render.bind(renderer);
    renderer.render = function (sc, cam) {
      if (sc && sc.__iblBound && this.__look) {
        const want = isInteriorOrDark() ? this.__look.envInt : this.__look.envExt;
        if (Math.abs((sc.environmentIntensity ?? want) - want) > 0.01) sc.environmentIntensity = want;
      }
      return origRender(sc, cam);
    };
  }
}
window.__applyRendererPolish = applyRendererPolish;

// ---------- 1b. Global brief Hitstop (~40–55 ms freeze on heavy melee / crash) ----------
let _hsRemain = 0;
let _hsCooldown = 0;
export function triggerHitstop(sec = 0.048) {
  if (document.body.classList.contains('cutscene')) return;
  const now = performance.now() / 1000;
  if (now < _hsCooldown) return;
  _hsRemain = Math.max(_hsRemain, Math.min(0.058, Math.max(0.02, sec)));
  _hsCooldown = now + 0.22;
}
export function consumeHitstop(dt) {
  if (_hsRemain <= 0) return false;
  if (document.body.classList.contains('cutscene')) { _hsRemain = 0; return false; }
  _hsRemain = Math.max(0, _hsRemain - Math.min(0.05, dt));
  return _hsRemain > 0;
}
window.__hitstop = { trigger: triggerHitstop, consume: consumeHitstop };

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