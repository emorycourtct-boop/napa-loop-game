// Cutscene player for the game (reads data/cutscenes/<id>.json, format gta-cutscene/1, see cutscenes/FORMAT.md).
// Built from the Cutscene Director's preview renderer (cutscenes/_preview-tool/player.js), made for phones:
// - a scene's models load only when it is about to play (or is preloaded just before), and are freed after it
// - the picture is a pure function of the cutscene time (seek), so SKIP just jumps to the end state
// - SKIP button, subtitles, letterbox bars, credits, fades; the game's HUD and controls are hidden while it plays
// - voices play through Web Audio (unlocked by the first tap), from the same audio/voice/... paths as the game
//
// Level 1: installCutscenes(game, hooks) sets game.cutscenePlayer (level1.js calls it at each trigger).
// Anywhere (Level 2): playCutscene('level2_moose_intro', onDone[, opts]) -> Promise<result>; see the bottom of this file.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { gltfLoader, keepLod0 } from './gltf.js';

const JSON_DIR = 'data/cutscenes/';
export const CUTSCENE_IDS = ['level1_opening', 'level1_egg_roll', 'level1_christine_defeat', 'level2_moose_intro', 'level2_four_hands_sunset', 'level2_four_hands_out_of_breath', 'level2_sunrise', 'level2_bus_crash', 'level2_post_elmo', 'level2_elmo_beef_transform', 'level2_taj_stairs_chase', 'level2_four_hands_chase_caught', 'level2_paul_reveal', 'level2_paul_reveal_missing', 'level2_paul_reveal_tail', 'level2_chase_beat_1', 'level2_chase_beat_2', 'level2_chase_beat_3', 'level2_chase_beat_4', 'level2_george_nose_back', 'level2_meanwhile_bills_loft', 'final_level_ending'];
// The json files name models by their web path (web/models/...). Remaps for files the game ships under another name:
// the Level 2 south woods ship as models/l2/woods_south.glb (0.66 MB slim copy of uncle_four_hands_woods_south_web.glb, same frame).
const REMAP = { 'models/l2/uncle_four_hands_woods_south_web.glb': 'models/l2/woods_south.glb' };

const EASE = {
  linear: (x) => x,
  easeInOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  easeInOutQuad: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
  easeOutCubic: (x) => 1 - Math.pow(1 - x, 3),
  easeInCubic: (x) => x * x * x,
  easeOutQuad: (x) => 1 - (1 - x) * (1 - x),
  easeInQuad: (x) => x * x,
};
const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
function rng(seed) { let s = seed >>> 0; return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const webPath = (p) => { if (!p) return p; const q = p.replace(/^web\//, ''); return REMAP[q] || q; };
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0), _X = new THREE.Vector3(1, 0, 0);

// sample keys [{t, <prop>, ease}] at time t (ease shapes the segment that starts at that key)
function sampleKeys(keys, t, prop, interp) {
  if (!keys || !keys.length) return null;
  const list = keys.every((k) => k[prop] !== undefined) ? keys : keys.filter((k) => k[prop] !== undefined);
  if (!list.length) return null;
  if (t <= list[0].t) return list[0][prop];
  const last = list[list.length - 1];
  if (t >= last.t) return last[prop];
  let i = 0; while (i < list.length - 2 && t >= list[i + 1].t) i++;
  const a = list[i], b = list[i + 1];
  const k = (EASE[a.ease || 'linear'] || EASE.linear)((t - a.t) / (b.t - a.t));
  const va = a[prop], vb = b[prop];
  if (typeof va === 'number') return lerp(va, vb, k);
  if (prop === 'quat') { _q1.fromArray(va); _q2.fromArray(vb); _q1.slerp(_q2, k); return _q1.toArray(); }
  if (interp === 'catmull' && va.length === 3) {
    const p0 = list[Math.max(0, i - 1)][prop], p3 = list[Math.min(list.length - 1, i + 2)][prop];
    const t2 = k * k, t3 = t2 * k;
    const f = (a0, a1, a2, a3) => 0.5 * ((2 * a1) + (-a0 + a2) * k + (2 * a0 - 5 * a1 + 4 * a2 - a3) * t2 + (-a0 + 3 * a1 - 3 * a2 + a3) * t3);
    return [0, 1, 2].map((j) => f(p0[j], va[j], vb[j], p3[j]));
  }
  return va.map((v, j) => lerp(v, vb[j], k));
}
const inRanges = (ranges, t) => !ranges || ranges.some(([a, b]) => t >= a && t < b);

// ---------------------------------------------------------------- overlay (letterbox, subtitles, credits, skip)
const CSS = [
  '#csRoot { position: fixed; inset: 0; z-index: 70; pointer-events: none; display: none; font-family: Arial, Helvetica, sans-serif; --bar: 9.2vh; }',
  '#csRoot.on { display: block; }',
  '#csRoot .csBar { position: absolute; left: 0; right: 0; height: var(--bar); background: #000; }',
  '#csTop { top: 0; } #csBot { bottom: 0; }',
  '#csSub { position: absolute; left: max(5%, 14px, env(safe-area-inset-left)); right: max(5%, 14px, env(safe-area-inset-right)); overflow-wrap: anywhere; word-break: normal; box-sizing: border-box; bottom: calc(var(--bar) + 12px); text-align: center; color: #fff; font-size: clamp(15px, 4.3vmin, 26px); font-weight: 700; line-height: 1.25; text-shadow: -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 3px 6px #000; display: none; }',
  '#csSub small { display: block; font-size: 0.6em; color: #ffd27a; letter-spacing: 2px; margin-bottom: 2px; }',
  '#csTitle { position: absolute; left: 4%; right: 4%; top: 36%; overflow-wrap: break-word; text-align: center; color: #ffe9c9; font-size: clamp(26px, 9vmin, 58px); letter-spacing: 6px; font-weight: 900; text-shadow: 0 3px 14px #000; opacity: 0; }',
  '#csCredits { position: absolute; inset: 0; }',
  '#csCredits .cc { position: absolute; color: #f4efe6; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-weight: 300; text-shadow: 0 2px 6px rgba(0,0,0,.75), 0 0 2px rgba(0,0,0,.6); line-height: 1.25; overflow-wrap: break-word; white-space: normal; }',
  '#csFade { position: absolute; inset: 0; background: #000; opacity: 0; }',
  '#csFlash { position: absolute; inset: 0; background: #fff; opacity: 0; }',
  '#csSkip { position: absolute; right: max(10px, env(safe-area-inset-right)); top: max(8px, env(safe-area-inset-top)); pointer-events: auto; font: 800 14px Arial, sans-serif; letter-spacing: 1px; color: #fff; background: rgba(0,0,0,.55); border: 1.5px solid rgba(255,255,255,.75); border-radius: 18px; padding: 7px 16px; display: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }',
  '#csSkip.show { display: block; }',
  '#csLoad { position: absolute; left: 0; right: 0; top: 48%; text-align: center; color: #bbb; font-size: 14px; letter-spacing: 2px; display: none; }',
  '#csTap { position: absolute; inset: 0; background: #000; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 14px; color: #fff; pointer-events: auto; touch-action: manipulation; }',
  '#csTap.show { display: flex; }',
  '#csTap b { font-size: clamp(20px, 6vmin, 34px); letter-spacing: 4px; padding: 14px 28px; border: 2px solid #fff; border-radius: 40px; }',
  '#csTap small { color: #aaa; font-size: 13px; letter-spacing: 1px; }',
  // controls + HUD hidden while a cutscene plays (everything on the page except the 3D canvas and this overlay)
  'body.cs-playing > *:not(#game):not(#csRoot), body.cs-hold > *:not(#game):not(#csRoot):not(#levelEnd) { visibility: hidden !important; }',
].join('\n');
let ui = null;
function overlay() {
  if (ui) return ui;
  if (!document.getElementById('csCss')) { const st = document.createElement('style'); st.id = 'csCss'; st.textContent = CSS; document.head.appendChild(st); }
  const root = document.createElement('div'); root.id = 'csRoot';
  root.innerHTML = '<div id="csCredits"></div><div id="csTitle"></div><div id="csSub"></div><div class="csBar" id="csTop"></div><div class="csBar" id="csBot"></div>'
    + '<div id="csFlash"></div><div id="csFade"></div><div id="csLoad">LOADING...</div><button id="csSkip" type="button">SKIP &#9656;</button>'
    + '<div id="csTap"><b>TAP TO START</b><small>Sound on for the full experience</small></div>';
  document.body.appendChild(root);
  const $ = (id) => root.querySelector('#' + id);
  ui = { root, sub: $('csSub'), title: $('csTitle'), credits: $('csCredits'), fade: $('csFade'), flash: $('csFlash'), skip: $('csSkip'), load: $('csLoad'), tap: $('csTap'), top: $('csTop'), bot: $('csBot'), lastSub: '', lastCred: '' };
  return ui;
}

// ---------------------------------------------------------------- audio (voices) through Web Audio
let actx = null;
function audioCtx() {
  if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { try { actx = new AC(); } catch (e) { actx = null; } } }
  return actx;
}
const unlock = () => { const c = audioCtx(); if (c && c.state !== 'running') c.resume().catch(() => {}); };
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { passive: true, capture: true });
const bufCache = new Map();
function loadVoice(path) {
  if (!bufCache.has(path)) {
    bufCache.set(path, fetch(path).then((r) => { if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw new Error('missing'); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => { const c = audioCtx(); if (!c) return rej(new Error('no audio')); c.decodeAudioData(ab, res, rej); }))
      .catch(() => null));
  }
  return bufCache.get(path);
}

// ---------------------------------------------------------------- loading / caching models (per cutscene, freed after)
const jsonCache = new Map();
const loadJson = (id) => { if (!jsonCache.has(id)) jsonCache.set(id, fetch(JSON_DIR + id + '.json').then((r) => { if (!r.ok) throw new Error('no cutscene ' + id); return r.json(); })); return jsonCache.get(id); };
const glbCache = new Map();   // path -> Promise<gltf>
let loader = null;
function loadGlb(path) {
  if (!loader) loader = gltfLoader();
  if (!glbCache.has(path)) { const p = loader.loadAsync(path); glbCache.set(path, p); p.catch(() => glbCache.delete(path)); }
  return glbCache.get(path);
}
// Level 2 slim (Dec 16): a perf .glb with asset.extras.meshDonor has no mesh of its own. Clone the donor's skinned meshes
// (shelly_web.glb / four_hands_web.glb, same skeleton and inverse bind matrices) and bind them to the perf skeleton's bones by name.
async function attachDonorMesh(m, donorPath, parentName, run) {
  const d = await loadGlb(webPath(donorPath)); if (run && run.gltfs) run.gltfs.add(d);
  const host = (parentName && m.getObjectByName(parentName)) || m;
  d.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const bones = o.skeleton.bones.map((b) => m.getObjectByName(b.name));
    if (bones.some((b) => !b)) { console.warn('donor mesh: missing bone in', donorPath); return; }
    const c = o.clone(); c.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses), o.bindMatrix);
    host.add(c);
  });
}
function disposeTree(root) {
  const mats = new Set(), geos = new Set();
  root.traverse((o) => { if (o.geometry) geos.add(o.geometry); if (o.material) for (const m of [].concat(o.material)) mats.add(m); if (o.skeleton && o.skeleton.boneTexture) o.skeleton.boneTexture.dispose(); });
  for (const g of geos) g.dispose();
  for (const m of mats) { for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap']) if (m[k]) m[k].dispose(); m.dispose(); }
}
// model files a cutscene needs (adapters may drop the ones the game already has on screen)
function modelPaths(cs, skip = new Set()) {
  const out = new Set();
  for (const a of cs.actors || []) {
    if (skip.has(a.id)) continue;
    if (a.model && a.model.path) out.add(webPath(a.model.web ? 'web/' + a.model.web : a.model.path));
    for (const s of a.animationSources || []) out.add(webPath(s.path));
  }
  for (const s of cs.sets || []) if (s.world && !s.world.gameLoaded && s.world.model && !previewOnlyWorld(s.world)) out.add(webPath(s.world.model));
  return [...out];
}
// a world model that only the preview tool draws (the game already has its own terrain): gameLoaded true, a retired l2p2 tile, or a file marked missing
function previewOnlyWorld(w) { return !w || w.gameLoaded === true || w.exists === false || /\/l2p2\/tile_\d+_\d+/.test(w.model || ''); }
const loadSound = loadVoice;
function musicEntries(cs) { return (cs.audio || []).filter((a) => ((a.kind === 'music' && a.owner === 'cutscene') || (a.kind === 'sfx' && a.exists === true)) && a.file && a.exists !== false && (a.kind === 'sfx' || a.volumeKeys || a.hardStop || a.loopMethod || a.stopAt != null)); }   // Dec 20: existing sfx (Paul reveal ATV pull-in, fire crackle) play from start to end
function voicePaths(cs) { return (cs.dialogue || []).filter((d) => d.voice && d.voice.exists && d.voice.path).map((d) => d.voice.path); }

const smokeLive = [];
const keptMusic = [];   // music with continueAfterEnd, still looping after its cutscene ended   // smoke kept running after a cutscene ended (bus crash engine smoke)
const cheapCache = new WeakMap();
function cheapMaterial(old) {
  if (old && /tinfoil/i.test(old.name || '')) return old;   // Dec 20: keep the metal foil shader so George's tinfoil hat reflects the environment (silver, not black)
  if (!old || !old.isMeshStandardMaterial) return old;
  if (cheapCache.has(old)) return cheapCache.get(old);
  const m = new THREE.MeshLambertMaterial({ map: old.map || null, color: old.color ? old.color.clone() : 0xffffff, emissive: old.emissive ? old.emissive.clone() : 0x000000, emissiveMap: old.emissiveMap || null,
    transparent: old.transparent, opacity: old.opacity, alphaTest: old.alphaTest || 0, side: old.side, depthWrite: old.depthWrite });
  m.name = old.name; cheapCache.set(old, m); return m;
}

// ---------------------------------------------------------------- sprites for the small effects
function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ================================================================ the player
// env = { scene, camera, renderer } of the running game.
// the blended look of environment.keys at time t: { skyGradient: [[h, Color]], fog, hemi, sun{color, glow, intensity, position}, fill, rim, sunDisc }
export function envLookAt(env, t) {
  const K = env.keys && env.keys.length ? env.keys : [{ t: 0 }];
  let i = 0; while (i < K.length - 2 && t >= K[i + 1].t) i++;
  let A = K[i], B = K[Math.min(i + 1, K.length - 1)];
  let u = B.t > A.t ? Math.min(1, Math.max(0, (t - A.t) / (B.t - A.t))) : 0;
  if (t <= K[0].t) u = 0;
  if (t >= K[K.length - 1].t) { A = B = K[K.length - 1]; u = 0; }
  u = (EASE[A.ease || 'linear'] || EASE.linear)(u);
  const col = (x, y) => new THREE.Color(x).lerp(new THREE.Color(y), u), num = (x, y) => lerp(x ?? 0, y ?? 0, u);
  const out = {};
  const ga = A.skyGradient || env.skyGradient, gb = B.skyGradient || env.skyGradient;
  if (ga && gb) out.skyGradient = ga.map((s, j) => { const sb = gb[Math.min(j, gb.length - 1)]; return [lerp(s[0], sb[0], u), col(s[1], sb[1])]; });
  if (env.fog || A.fog) { const fa = Object.assign({}, env.fog, A.fog), fb = Object.assign({}, env.fog, B.fog); out.fog = { color: col(fa.color, fb.color), near: num(fa.near, fb.near), far: num(fa.far, fb.far) }; }
  if (env.hemi || A.hemi) { const ha = Object.assign({}, env.hemi, A.hemi), hb = Object.assign({}, env.hemi, B.hemi); out.hemi = { sky: col(ha.sky, hb.sky), ground: col(ha.ground, hb.ground), intensity: num(ha.intensity, hb.intensity) }; }
  for (const k of ['sun', 'fill', 'rim']) {
    if (!env[k] && !A[k]) continue;
    const la = Object.assign({}, env[k], A[k]), lb = Object.assign({}, env[k], B[k]);
    out[k] = { color: col(la.color, lb.color), glow: col(la.glow || la.color, lb.glow || lb.color), intensity: num(la.intensity, lb.intensity), position: la.position.map((v, j) => lerp(v, lb.position[j], u)) };
  }
  const da = A.sunDisc || env.sunDisc || {}, db = B.sunDisc || env.sunDisc || {};
  out.sunDisc = { intensity: num(da.intensity || 0, db.intensity || 0), sharpness: num(da.sharpness || 6000, db.sharpness || 6000) };
  return out;
}

class Run {
  constructor(env, cs, adapter) {
    this.env = env; this.cs = cs; this.ad = adapter || {};
    this.root = new THREE.Group(); this.root.name = 'cutscene_' + cs.id;
    this.cam = new THREE.PerspectiveCamera(50, env.camera.aspect || 1, 0.1, 900);
    this.actors = new Map(); this.gltfs = new Set(); this.sets = new Map(); this.fx = [];
    this.lights = []; this.voices = []; this.started = new Set(); this.curSet = undefined; this.t = 0;
    this.persist = new Set();
  }
  setFor(id) { return this.sets.get(id || '_') || this.sets.get('_'); }

  async build() {
    const cs = this.cs, ad = this.ad, scene = this.env.scene;
    scene.add(this.root);
    // sets: each has its own anchor group (anchor space -> world), world root, environment
    const setDefs = cs.sets && cs.sets.length ? cs.sets : [{ id: '_', world: cs.world, anchor: cs.anchor, environment: cs.environment }];
    for (const sd of setDefs) {
      const anchor = new THREE.Group(); anchor.name = 'anchor_' + sd.id; this.root.add(anchor);
      const pose = (ad.anchor && ad.anchor(sd, this)) || { x: 0, y: 0, z: 0, yaw: 0 };
      anchor.position.set(pose.x || 0, pose.y || 0, pose.z || 0); anchor.rotation.set(0, pose.yaw || 0, 0); anchor.updateMatrixWorld(true);
      let world = ad.world ? ad.world(sd, this) : null;
      let ownWorld = null;
      if (!world && sd.world && sd.world.model && sd.world.gameLoaded === false && !previewOnlyWorld(sd.world)) {
        const g = await loadGlb(webPath(sd.world.model)); this.gltfs.add(g);
        ownWorld = keepLod0(g.scene);
        const hide = (sd.world.hideNodes || []).concat(['collision']);
        ownWorld.traverse((o) => { if (hide.some((n) => o.name === n || (n === 'collision' && /collision/i.test(o.name)))) o.visible = false; if (o.isMesh) { o.castShadow = o.receiveShadow = false; } });
        const wr = new THREE.Group(); wr.add(ownWorld);
        const wp = (ad.worldPlace && ad.worldPlace(sd, this)) || { x: 0, y: 0, z: 0, yaw: 0 };
        wr.position.set(wp.x || 0, wp.y || 0, wp.z || 0); wr.rotation.y = wp.yaw || 0; this.root.add(wr);
        world = ownWorld; ownWorld = wr;
      }
      this.sets.set(sd.id, { def: sd, anchor, world, ownWorld, env: sd.environment || cs.environment, wasVisible: world ? world.visible : true });
    }
    for (const a of cs.actors || []) await this.makeActor(a);
    this.buildBusFx();
    // lights[]: spotlights that follow a prop (flashlight_spot rides the flashlight beam and lights Four Hands' face)
    this.spots = [];
    for (const L of cs.lights || []) {
      const sp = new THREE.SpotLight(new THREE.Color(L.color || '#fff4dc'), 0, L.distance || 30, (L.angleDeg ?? 14) * Math.PI / 180, L.penumbra ?? 0.5, L.decay ?? 1);
      sp.name = 'cs_light_' + L.id; this.root.add(sp); this.root.add(sp.target); this.spots.push({ L, sp });
    }
    this.buildFx();
    // voices
    this.voiceBufs = new Map();
    await Promise.all((cs.dialogue || []).map(async (d, i) => { if (d.voice && d.voice.exists && d.voice.path) this.voiceBufs.set(i, await loadVoice(d.voice.path)); }));
    if (this.music && this.music.length) await this.loadMusic();
  }

  async makeActor(a) {
    const set = this.setFor(a.set);
    const holder = new THREE.Group(); holder.name = 'actor_' + a.id;
    const body = new THREE.Group(); holder.add(body);
    const rec = { def: a, holder, body, set, wheels: [], mixer: null, clips: {}, actions: new Set(), hideNodes: [], gltf: null };
    const bind = this.ad.bindActor && this.ad.bindActor(a, this);
    if (bind) { Object.assign(rec, bind); this.actors.set(a.id, rec); return; }
    if (a.type === 'pallet' && a.gamePallet) { rec.skip = true; this.actors.set(a.id, rec); return; }
    const path = webPath(a.model.web ? 'web/' + a.model.web : a.model.path);
    const g = await loadGlb(path); this.gltfs.add(g); rec.gltf = g;
    let m;
    if (a.type === 'character') {
      m = SkeletonUtils.clone(g.scene);
      const ex = g.asset && g.asset.extras;   // slim perf files carry only skeleton + animation; the mesh comes from the game's own model
      if (ex && ex.meshDonor) await attachDonorMesh(m, ex.meshDonor, ex.meshDonorParent, this);
      m.traverse((o) => { if (o.isMesh) { if (/icosphere/i.test(o.name)) o.visible = false; o.frustumCulled = false; o.material = Array.isArray(o.material) ? o.material.map(cheapMaterial) : cheapMaterial(o.material); } });
      rec.mixer = new THREE.AnimationMixer(m);
      for (const clip of g.animations) rec.clips[clip.name] = clip;
      for (const s of a.animationSources || []) { const lib = await loadGlb(webPath(s.path)); this.gltfs.add(lib); for (const clip of lib.animations) rec.clips[clip.name] = clip; }
    } else if (a.model.nodes) {
      // only some nodes of the model, each with its node transform reset (e.g. the scuba mask out of Shelly's scuba model)
      m = new THREE.Group();
      for (const n of a.model.nodes) { const src = g.scene.getObjectByName(n); if (!src) continue; const c = src.clone(true); c.position.set(0, 0, 0); c.quaternion.identity(); c.traverse((o) => { if (o.isMesh) o.material = cheapMaterial(o.material); }); m.add(c); }
    } else {
      m = g.scene.clone(true); keepLod0(m);
      m.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(cheapMaterial) : cheapMaterial(o.material); });
      if (a.clips || (g.animations.length && a.animation)) { rec.mixer = new THREE.AnimationMixer(m); for (const clip of g.animations) rec.clips[clip.name] = clip; }
    }
    if (a.unlit) {
      // glow props (flashlight beam): unlit, additive, no depth write, both sides, drawn last, no fog; vertex colours fade it along its length
      const u = a.unlit;
      m.traverse((o) => { if (o.isMesh) { const hasVC = !!o.geometry.getAttribute('color'); o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(u.color || '#ffffff'), vertexColors: hasVC, transparent: true, opacity: u.opacity ?? 1, blending: u.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: u.fog ?? false }); o.renderOrder = 3; o.frustumCulled = false; } });
    }
    // bus crash: lodFilter hides LOD1/LOD2 and collider nodes of a building used as a prop (keepLod0 only removes *_LOD1 names, not *_LOD1_*)
    if (a.lodFilter) m.traverse((o) => { if (/_LOD[1-9]$/.test(o.name) || /_LOD[1-9]_/.test(o.name) || /_col$|collision/i.test(o.name)) o.visible = false; });
    if (a.type === 'car' && a.wheelNodePattern) {
      const wheelRe = new RegExp(a.wheelNodePattern);
      m.traverse((o) => { if (o.name && wheelRe.test(o.name) && !/_LOD[1-9]$/.test(o.name)) rec.wheels.push({ node: o, base: o.quaternion.clone(), r: a.wheelRadius || 0.36 }); });
    }
    if (a.scale && a.type !== 'character') m.scale.setScalar(a.scale);
    if (a.type === 'character') { m.rotation.y = a.modelYaw || 0; m.scale.setScalar(a.scale || 1); }
    if (a.forwardYaw) m.rotation.y = a.forwardYaw;
    for (const h of a.hideNodes || []) {
      if (typeof h === 'string') {   // bus crash: regex strings hide every matching node for the whole scene (nodeStates may show it again later)
        let re = null; try { re = new RegExp(h); } catch (e) { console.warn('cutscene hideNodes regex', h); }
        if (re) m.traverse((o) => { if (o !== m && re.test(o.name)) rec.hideNodes.push({ node: o, from: -1e9, to: 1e9, base: true }); });
        continue;
      }
      const node = m.getObjectByName(h.node); if (node) rec.hideNodes.push({ node, from: h.from ?? -1e9, to: h.to ?? 1e9 });
    }
    body.add(m); rec.model = m;
    // a vehicle prop with a seatNode (bus crash: the bus's seat_driver) remembers that seat's position in its own holder space, for riders that name it as parent
    if (a.seatNode && a.type === 'car') {
      const seat = m.getObjectByName(a.seatNode);
      if (seat) { m.updateMatrixWorld(true); holder.updateMatrixWorld(true); rec.seatLocal = holder.worldToLocal(seat.getWorldPosition(new THREE.Vector3())); }
      else if (a.seatLocalFallback) rec.seatLocal = new THREE.Vector3().fromArray(a.seatLocalFallback);
    }
    if (a.parent) {
      const p = this.actors.get(a.parent);
      if (p && p.gameCar) { p.seatBody.add(m); m.position.copy(p.seatLocal).add(_v1.fromArray(a.seatOffset || [0, 0, 0])); rec.inCar = p; }
      else if (p && p.seatLocal && p.body) {   // rider of a cutscene vehicle: sits in the vehicle's body so it follows every move and tilt of the vehicle
        p.body.add(m); m.position.copy(p.seatLocal).add(_v1.fromArray(a.seatOffset || [0, 0, 0])); m.rotation.y = a.modelYaw || 0; rec.inCar = p;
      }
    }
    set.anchor.add(holder);
    this.actors.set(a.id, rec);
  }

  buildFx() {
    const cs = this.cs;
    for (const e of cs.events || []) {
      const set = this.setFor(e.set);
      if (e.type === 'bubbles' || e.type === 'suction') {
        const mat = new THREE.SpriteMaterial({ map: glowTexture(e.type === 'suction' ? 'rgba(235,245,240,0.95)' : 'rgba(240,255,255,0.95)', 'rgba(200,240,255,0)'), transparent: true, depthWrite: false });
        const sprites = []; for (let i = 0; i < (e.count || 20); i++) { const s = new THREE.Sprite(mat); s.visible = false; set.anchor.add(s); sprites.push(s); }
        this.fx.push({ e, set, sprites, mat });
      } else if (e.type === 'portal_flare' || e.type === 'glow') {
        const mat = new THREE.SpriteMaterial({ map: glowTexture(e.inner, e.outer), color: new THREE.Color(e.color || '#ffffff'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const s = new THREE.Sprite(mat); s.visible = false; s.position.fromArray(e.at); s.scale.set(e.size * (e.aspect || 1), e.size, 1); set.anchor.add(s);
        const light = new THREE.PointLight(new THREE.Color(e.color || '#ffffff'), 0, e.distance || 10, 1.5); light.position.fromArray(e.lightAt || e.at); set.anchor.add(light);
        this.fx.push({ e, set, sprite: s, light, mat });
      }
    }
  }

  // ---- environment (lights, fog, sky) for the current set; the game's own lights are dimmed to 0 while it plays
  saveGameLook() {
    const scene = this.env.scene;
    this.saved = { fog: scene.fog, bg: scene.background, lights: [] };
    for (const o of scene.children) if (o.isLight) { this.saved.lights.push([o, o.intensity]); o.intensity = 0; }
  }
  restoreGameLook() {
    const s = this.saved; if (!s) return;
    const scene = this.env.scene; scene.fog = s.fog; scene.background = s.bg;
    for (const [o, i] of s.lights) o.intensity = i;
    this.saved = null;
  }
  applyEnv(env) {
    for (const l of this.lights) { l.parent && l.parent.remove(l); if (l.dispose) l.dispose(); }
    this.lights = [];
    if (this.sky) { this.root.remove(this.sky); this.sky.geometry.dispose(); this.sky.material.dispose(); this.sky = null; }
    if (!env) return;
    const scene = this.env.scene, anchor = this.setFor(this.curSet).anchor;
    const add = (l) => { anchor.add(l); this.lights.push(l); if (l.target) { anchor.add(l.target); this.lights.push(l.target); } return l; };
    this.envL = {}; this.envBase = env; this.envKeys = null;
    if (env.hemi) this.envL.hemi = add(new THREE.HemisphereLight(new THREE.Color(env.hemi.sky), new THREE.Color(env.hemi.ground), env.hemi.intensity));
    for (const k of ['sun', 'fill', 'rim']) if (env[k]) { const d = new THREE.DirectionalLight(new THREE.Color(env[k].color), env[k].intensity); d.position.fromArray(env[k].position); this.envL[k] = add(d); }
    for (const p of env.pointLights || []) { const l = new THREE.PointLight(new THREE.Color(p.color), p.intensity, p.distance || 0, p.decay ?? 1.2); l.position.fromArray(p.position); add(l); }
    if (env.interior) { scene.fog = null; scene.background = new THREE.Color(env.background || '#d9d6cf'); return; }
    if (env.fog) { scene.fog = new THREE.Fog(new THREE.Color(env.fog.color), env.fog.near, env.fog.far); scene.background = new THREE.Color(env.fog.color); }
    if (env.skyGradient) {
      const stops = env.skyGradient.map(([h, c]) => [h, new THREE.Color(c)]);
      const v3 = (c) => 'vec3(' + c.r.toFixed(3) + ',' + c.g.toFixed(3) + ',' + c.b.toFixed(3) + ')';
      const body = stops.map(([h, c], i) => 'col = mix(col, ' + v3(c) + ', smoothstep(' + (i ? stops[i - 1][0] : h - 0.001).toFixed(3) + ', ' + h.toFixed(3) + ', h));').join('\n');
      const sun = env.sun ? new THREE.Vector3().fromArray(env.sun.position).normalize() : new THREE.Vector3(0, 1, 0);
      const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
        uniforms: { uSun: { value: sun }, uSunColor: { value: new THREE.Color(env.sun ? (env.sun.glow || env.sun.color) : '#000000') } },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec3 vDir; uniform vec3 uSun; uniform vec3 uSunColor; void main(){ float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0); vec3 col = ' + v3(stops[0][1]) + ';\n' + body + '\n float s = max(dot(normalize(vDir), uSun), 0.0); col += uSunColor * (pow(s, 24.0) * 0.55 + pow(s, 400.0) * 1.4); gl_FragColor = vec4(col, 1.0); }' });
      if (env.keys && env.keys.length) this.buildEnvKeys(env, mat);
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), mat); this.sky.renderOrder = -10; this.sky.frustumCulled = false;
      // the sky dome turns with the anchor group so the sun direction stays in anchor space
      this.root.add(this.sky); this.sky.rotation.y = anchor.rotation.y;
      scene.background = null;
    }
  }

  // environment.keys (FORMAT.md, sunrise): time-of-day keyframes blended each frame; same as _preview-tool/player.js buildEnvKeys/applyEnvAt
  buildEnvKeys(env, mat) {
    const n = env.skyGradient.length;
    for (const k of env.keys) if (k.skyGradient && k.skyGradient.length !== n) throw new Error('environment.keys: every skyGradient needs ' + n + ' stops');
    const u = mat.uniforms;
    u.uH = { value: Array.from({ length: 8 }, (_, i) => env.skyGradient[Math.min(i, n - 1)][0]) };
    u.uC = { value: Array.from({ length: 8 }, () => new THREE.Color()) };
    u.uN = { value: n }; u.uDisc = { value: 0 }; u.uDiscPow = { value: 6000 };
    mat.fragmentShader = 'varying vec3 vDir; uniform vec3 uSun; uniform vec3 uSunColor; uniform float uH[8]; uniform vec3 uC[8]; uniform int uN; uniform float uDisc; uniform float uDiscPow; void main(){ float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0); vec3 col = uC[0];\n for (int i = 1; i < 8; i++) { if (i >= uN) break; col = mix(col, uC[i], smoothstep(uH[i - 1], uH[i], h)); }\n float s = max(dot(normalize(vDir), uSun), 0.0); col += uSunColor * (pow(s, 24.0) * 0.55 + pow(s, 400.0) * 1.4); col += uSunColor * uDisc * smoothstep(1.0 - 1.0 / uDiscPow, 1.0 - 0.5 / uDiscPow, s); gl_FragColor = vec4(col, 1.0); }';
    mat.needsUpdate = true;
    this.envKeys = env.keys;
  }
  applyEnvAt(t) {
    const K = this.envKeys; if (!K || !this.sky) return;
    const lk = envLookAt(this.envBase, t);
    const uu = this.sky.material.uniforms, scene = this.env.scene;
    uu.uDisc.value = lk.sunDisc.intensity || 0; uu.uDiscPow.value = lk.sunDisc.sharpness || 6000;
    for (let j = 0; j < 8; j++) { const g = lk.skyGradient[Math.min(j, lk.skyGradient.length - 1)]; uu.uH.value[j] = g[0]; uu.uC.value[j].copy(g[1]); }
    if (scene.fog && lk.fog) { scene.fog.color.copy(lk.fog.color); scene.fog.near = lk.fog.near; scene.fog.far = lk.fog.far; }
    const L = this.envL;
    if (L.hemi && lk.hemi) { L.hemi.color.copy(lk.hemi.sky); L.hemi.groundColor.copy(lk.hemi.ground); L.hemi.intensity = lk.hemi.intensity; }
    for (const k of ['sun', 'fill', 'rim']) { const l = L[k], v = lk[k]; if (!l || !v) continue; l.color.copy(v.color); l.intensity = v.intensity; l.position.fromArray(v.position);
      if (k === 'sun') { uu.uSun.value.fromArray(v.position).normalize(); uu.uSunColor.value.copy(v.glow); } }
  }

  poseAt(rec, t) {
    const keys = rec.def.track && rec.def.track.keys;
    return { pos: sampleKeys(keys, t, 'pos') || [0, 0, 0], yaw: sampleKeys(keys, t, 'yaw') ?? 0, rot: sampleKeys(keys, t, 'rot') || [0, 0, 0], quat: sampleKeys(keys, t, 'quat'), scale: sampleKeys(keys, t, 'scale') };
  }
  clipTime(e, t, clip) {
    let ct;
    if (e.timeKeys && e.timeKeys.length) {
      const k = e.timeKeys; let i = 0;
      if (t <= k[0][0]) ct = k[0][1];
      else { while (i < k.length - 2 && t >= k[i + 1][0]) i++; const a = k[i], b = k[i + 1] || k[i]; const slope = b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 1; ct = a[1] + (t - a[0]) * slope; }
    } else ct = (t - e.t) * (e.speed || 1) + (e.offset || 0);
    const d = clip.duration || 1;
    if (e.loop) ct = ((ct % d) + d) % d; else ct = Math.max(0, Math.min(d - 1e-4, ct));
    return ct;
  }
  animate(rec, t) {
    const list = rec.def.animation || [];
    let ci = 0; for (let i = 0; i < list.length; i++) if (t >= list[i].t) ci = i;
    const cur = list[ci]; const use = new Map();
    if (cur) {
      const prev = ci > 0 ? list[ci - 1] : null, bl = cur.blend || 0;
      const k = prev && bl > 0 ? clamp01((t - cur.t) / bl) : 1;
      const addE = (e, w) => { const clip = rec.clips[e.clip]; if (!clip || w <= 0) return; const a = rec.mixer.clipAction(clip); use.set(a, [this.clipTime(e, t, clip), w]); rec.actions.add(a); };
      addE(cur, k); if (k < 1) addE(prev, 1 - k);
    }
    for (const a of rec.actions) if (!use.has(a) && (a.isRunning() || a.isScheduled())) a.stop();
    for (const [a, [tt, w]] of use) { if (!a.isScheduled()) a.play(); a.paused = false; a.time = tt; a.setEffectiveWeight(w); }
    rec.mixer.update(0);
  }

  seek(t) {
    const cs = this.cs; this.t = t;
    const shot = cs.shots.find((s) => t >= s.start && t < s.start + s.duration) || cs.shots[cs.shots.length - 1];
    const setId = shot.set || '_';
    if (setId !== this.curSet) {
      this.curSet = setId;
      for (const [id, s] of this.sets) {
        const on = id === setId || this.sets.size === 1;
        s.anchor.visible = on;
        if (s.ownWorld) s.ownWorld.visible = on;
        else if (s.world && this.sets.size > 1) s.world.visible = on ? true : false;
      }
      this.applyEnv(this.setFor(setId).env);
    }
    this.applyEnvAt(t);
    const set = this.setFor(setId);
    // world nodes: hidden nodes, material overrides, yaw keys (worldNodes) and the per-set visibility/spin lists
    if (set.world) {
      for (const n of (set.def.world && set.def.world.hideNodes) || []) { const o = set.world.getObjectByName(n); if (o) { if (!this.restoreNodes) this.restoreNodes = []; if (o.visible) this.restoreNodes.push(o); o.visible = false; } }
      for (const w of set.def.worldNodeVisibility || []) { const o = set.world.getObjectByName(w.node); if (o) o.visible = t >= (w.from ?? -1e9) && t < (w.to ?? 1e9); }
      for (const w of set.def.worldNodeSpin || []) { const o = set.world.getObjectByName(w.node); if (o && t >= w.from) { if (o.userData.csSpin0 === undefined) o.userData.csSpin0 = o.rotation.y; o.rotation.y = o.userData.csSpin0 + (t - w.from) * w.radPerSec; } }
      for (const w of cs.worldNodes || []) {
        const node = set.world.getObjectByName(w.node); if (!node) continue;
        if (w.material && !node.userData.csMat) {
          node.userData.csMat = true; const mo = w.material;
          node.traverse((o) => { if (!o.isMesh) return; const m = o.material.clone(); m.transparent = true; if (mo.opacity != null) m.opacity = mo.opacity; if (mo.color) m.color = new THREE.Color(mo.color); if (mo.dropMap) m.map = null; m.depthWrite = false; m.side = THREE.DoubleSide; o.material = m; o.renderOrder = 2; });
        }
        if (w.visible === false) node.visible = false;
        if (!w.keys) continue;
        if (!node.userData.csBaseQ) node.userData.csBaseQ = node.quaternion.clone();
        node.quaternion.copy(node.userData.csBaseQ).multiply(_q1.setFromAxisAngle(_Y, sampleKeys(w.keys, t, 'yaw') || 0));
      }
    }
    // actors
    for (const [id, rec] of this.actors) {
      if (rec.skip) continue;
      const def = rec.def;
      const inSet = !cs.sets || !cs.sets.length || (def.set || '_') === setId;
      const vis = inSet && (!shot.show || shot.show.includes(id)) && inRanges(def.visible, t);
      const p = this.poseAt(rec, t);
      if (rec.gameCar) { rec.drive(p, t); continue; }
      rec.holder.visible = vis;
      if (!rec.inCar) {
        rec.holder.position.fromArray(p.pos);
        if (p.quat) rec.holder.quaternion.fromArray(p.quat); else rec.holder.rotation.set(0, p.yaw, 0);
        rec.body.rotation.set(p.rot[0], 0, p.rot[2]);
        if (p.scale != null) rec.holder.scale.setScalar(p.scale / (def.scale || 1));
      } else rec.model.visible = vis && rec.inCar.visible !== false;
      for (const h of rec.hideNodes) if (h.base) h.node.visible = false;
      for (const h of rec.hideNodes) if (!h.base) h.node.visible = !(t >= h.from && t < h.to);
      if (rec.wheels.length && !rec.inCar) {   // wheel spin from the distance driven since the first key
        const k0 = def.track && def.track.keys && def.track.keys[0]; const p0 = k0 && k0.pos ? k0.pos : p.pos;
        const ang = Math.hypot(p.pos[0] - p0[0], p.pos[2] - p0[2]) / (rec.wheels[0].r || 0.36) * (rec.wheelSign || 1);
        for (const w of rec.wheels) w.node.quaternion.copy(_q1.setFromAxisAngle(_X, ang)).multiply(w.base);
      }
      // per-frame terrain re-grounding from the game (bus crash: the bus Y on the compressed tile_1_1 terrain during its approach)
      if (this.ad.groundCarY && def.type === 'car' && !rec.inCar) {
        const anchor = rec.set.anchor; anchor.updateMatrixWorld(true);
        const wp = anchor.localToWorld(_v3.copy(rec.holder.position));
        let gy = null; try { gy = this.ad.groundCarY(id, wp.x, wp.z, t, wp.y); } catch (e) { gy = null; }
        let tilt = null; if (gy && typeof gy === 'object') { tilt = gy; gy = gy.y; }   // may also return { y, pitch, roll } (ground slope, added to the authored tilt)
        if (gy != null && isFinite(gy)) { wp.y = gy; anchor.worldToLocal(wp); rec.holder.position.y = wp.y; }
        if (tilt) { if (isFinite(tilt.pitch)) rec.body.rotation.x = p.rot[0] + tilt.pitch; if (isFinite(tilt.roll)) rec.body.rotation.z = p.rot[2] + tilt.roll; }
      }
      // per-frame ground for characters (bus crash shot 6: Elmo's feet on the ground the game draws, not the cutscene's older ground)
      if (this.ad.groundCharY && def.type === 'character' && !rec.inCar) {
        const anchor = rec.set.anchor; anchor.updateMatrixWorld(true);
        const wp = anchor.localToWorld(_v3.copy(rec.holder.position));
        let gy = null; try { gy = this.ad.groundCharY(id, wp.x, wp.z, t, wp.y); } catch (e) { gy = null; }
        if (gy != null && isFinite(gy)) { wp.y = gy; anchor.worldToLocal(wp); rec.holder.position.y = wp.y; }
      }
      if (rec.mixer && def.animation && vis) this.animate(rec, t);
    }
    // props held in a hand
    for (const [, rec] of this.actors) {
      const at = rec.def.attach; if (!at || rec.skip) continue;
      const host = this.actors.get(at.actor); if (!host || !host.model) continue;
      if (!rec.bone) host.model.traverse((o) => { if (!rec.bone && (at.node ? o.name === at.node : o.isBone && o.name === at.bone)) rec.bone = o; });
      const bone = rec.bone; if (!bone) continue;
      const anchor = rec.set.anchor;
      host.holder.updateMatrixWorld(true);
      const wp = bone.localToWorld(_v1.fromArray(at.offset || [0, 0, 0]));
      anchor.worldToLocal(wp); rec.holder.position.copy(wp);
      bone.getWorldQuaternion(_q2); anchor.getWorldQuaternion(_q1).invert(); rec.holder.quaternion.copy(_q1.multiply(_q2));
      if (at.rot) rec.holder.rotateX(at.rot[0]).rotateY(at.rot[1]).rotateZ(at.rot[2]);
      if (at.gripNode && rec.model) {
        const grip = rec.gripObj || (rec.gripObj = rec.model.getObjectByName(at.gripNode));
        if (grip) { anchor.updateMatrixWorld(true); const gw = anchor.worldToLocal(grip.getWorldPosition(_v1)); rec.holder.position.sub(gw.sub(rec.holder.position)); }
      }
      let on = (at.visibleFrom ?? -1e9) <= t && t < (at.visibleTo ?? 1e9);
      if (at.visibleWindows) on = on && at.visibleWindows.some(([a0, a1]) => a0 <= t && t < a1);   // flashlight clicks
      rec.holder.visible = rec.holder.visible && host.holder.visible && on;
    }
    this.seekNodeStates(t);
    this.root.updateMatrixWorld(true);
    this.seekBusFx(t);
    // spotlights following a prop: position on the prop, aimed down its local -Z, faded in/out per window
    for (const { L, sp } of this.spots || []) {
      let k = 0;
      for (const w of L.windows || [{ from: 0, to: 1e9 }]) {
        const fi = w.fadeIn ?? L.fade ?? 0.2, fo = w.fadeOut ?? L.fade ?? 0.2;
        if (t >= w.from - fi && t <= w.to + fo) { const a = fi > 0 ? Math.min(1, (t - (w.from - fi)) / fi) : 1, b = fo > 0 ? Math.min(1, ((w.to + fo) - t) / fo) : 1; k = Math.max(k, Math.max(0, Math.min(a, b))); }
      }
      const src = this.actors.get(L.follow);
      sp.intensity = (L.intensity ?? 20) * k * (src && src.holder.visible === false && L.followVisibility ? 0 : 1);
      if (src) {
        const o = src.holder.getWorldPosition(_v1), dir = _v2.set(0, 0, -1).applyQuaternion(src.holder.getWorldQuaternion(_q1));
        this.root.worldToLocal(o); sp.position.copy(o);
        const tw = src.holder.getWorldPosition(new THREE.Vector3()).add(dir.multiplyScalar(10)); this.root.worldToLocal(tw); sp.target.position.copy(tw);
        sp.updateMatrixWorld(true); sp.target.updateMatrixWorld(true);
      }
    }
    // camera
    let cam = shot.camera, lt = t - shot.start;
    for (const c of shot.cuts || []) if (lt >= c.t) { cam = c.camera; lt = t - shot.start - c.t; }
    const pos = _v1.fromArray(sampleKeys(cam.keys, lt, 'pos', cam.interp)), tgt = _v2.fromArray(sampleKeys(cam.keys, lt, 'target', cam.interp));
    const fov = sampleKeys(cam.keys, lt, 'fov') || 50;
    const space = cam.space || 'anchor';
    if (space === 'car' || space === 'car_yaw') {
      const rec = this.actors.get(cam.follow || 'tesla');
      const m = new THREE.Matrix4();
      if (space === 'car') m.copy(rec.bodyMatrix());
      else { const pp = this.poseAt(rec, t); m.compose(new THREE.Vector3().fromArray(pp.pos), new THREE.Quaternion().setFromAxisAngle(_Y, pp.yaw), new THREE.Vector3(1, 1, 1)).premultiply(rec.set.anchor.matrixWorld); }
      pos.applyMatrix4(m); tgt.applyMatrix4(m);
    } else {
      // cam.followActor (bus crash close-up): the keys were framed on the vehicle's authored pose; carry them to where the game really puts it (ground height, slope tilt)
      const fr = cam.followActor && this.actors.get(cam.followActor);
      if (fr && fr.holder && !fr.inCar) {
        const fp = this.poseAt(fr, t); fr.holder.updateMatrixWorld(true);
        const authored = new THREE.Matrix4().compose(_v3.fromArray(fp.pos), fp.quat ? _q1.fromArray(fp.quat) : _q1.setFromAxisAngle(_Y, fp.yaw), new THREE.Vector3(1, 1, 1))
          .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(fp.rot[0], 0, fp.rot[2])));
        const actual = new THREE.Matrix4().copy(set.anchor.matrixWorld).invert().multiply(fr.body.matrixWorld);
        const carry = actual.multiply(authored.invert());
        pos.applyMatrix4(carry); tgt.applyMatrix4(carry);
      }
      pos.applyMatrix4(set.anchor.matrixWorld); tgt.applyMatrix4(set.anchor.matrixWorld);
    }
    const hh = cam.handheld || 0;
    if (hh) { pos.x += Math.sin(t * 2.3) * hh; pos.y += Math.sin(t * 3.1 + 1) * hh * 0.7; tgt.x += Math.sin(t * 1.7 + 2) * hh * 2; tgt.y += Math.sin(t * 2.1) * hh; }
    for (const e of cs.events || []) {
      if (e.type !== 'shake' || (e.set && e.set !== setId)) continue;
      const a = t - e.t; if (a < 0 || a > e.duration) continue;
      const k = e.amplitude * (1 - a / e.duration) ** 2, n = (f) => Math.sin(a * f) * Math.cos(a * f * 0.7 + 1);
      pos.x += n(61) * k; pos.y += n(47) * k; tgt.y += n(53) * k * 0.6; tgt.x += n(39) * k * 0.6;
    }
    // optional ground floor from the game (Level 2 terrain): never put the camera under the ground the game actually draws
    if (this.ad.cameraFloor) { const gy = this.ad.cameraFloor(pos.x, pos.z); if (gy != null && isFinite(gy) && pos.y < gy + 0.45) pos.y = gy + 0.45; }
    this.cam.position.copy(pos); this.cam.lookAt(tgt);
    // portrait phones: the shots are framed for a wide screen, so widen the view until it covers about a 3:4 frame's width
    let vf = fov; const asp = this.cam.aspect || 1;
    if (asp < 0.75) vf = Math.min(84, 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * 0.75 / asp)));
    if (Math.abs(this.cam.fov - vf) > 1e-3) { this.cam.fov = vf; this.cam.updateProjectionMatrix(); }
    if (this.sky) this.sky.position.copy(pos);
    this.seekFx(t, setId);
    return shot;
  }

  // ---- bus crash (FORMAT.md "Bus crash features"): nodeStates, smoke, glows, music ----
  buildBusFx() {
    const cs = this.cs;
    this.nodeStates = (cs.nodeStates || []).map((n) => ({ n, nodes: null }));
    this.smoke = []; this.glows = [];
    if ((cs.smoke || []).length) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 3, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      this.smokeTex = new THREE.CanvasTexture(c);
      for (const S of cs.smoke) {
        const set = this.setFor(S.set), life = S.life || 2.5, N = Math.max(1, Math.ceil((S.rate || 6) * life));
        const sprites = Array.from({ length: N }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: new THREE.Color(S.color || '#bdbab4'), transparent: true, depthWrite: false })); sp.visible = false; sp.frustumCulled = false; set.anchor.add(sp); return sp; });
        this.smoke.push({ S, set, sprites, N, life, node: null });
      }
    }
    if ((cs.glows || []).length) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 1, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      this.glowTex = new THREE.CanvasTexture(c);
      for (const G of cs.glows) {
        const h = this.actors.get(G.actor); const set = h ? h.set : this.setFor('_');
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color(G.color || '#fff6dc'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: G.opacity ?? 0.9 }));
        sp.visible = false; sp.frustumCulled = false; set.anchor.add(sp); this.glows.push({ G, set, sp, node: null });
      }
    }
    // music the cutscene owns and shapes itself (volumeKeys / loopMethod / hardStop / stopAt). Level 1's intro music has none of these: the game plays it.
    this.music = musicEntries(cs).map((A) => ({ A, buf: null, srcs: [], gains: [], master: null, started: false, dead: false }));
  }
  async loadMusic() {
    await Promise.all((this.music || []).map(async (m) => { m.buf = await loadSound(m.A.file); if (!m.buf && m.A.fallback) m.buf = await loadSound(m.A.fallback); }));
  }

  // nodeStates[]: damage swaps (visible windows), hinge turns (axis + angle keys), debris fly-out. Same maths as _preview-tool/player.js.
  seekNodeStates(t) {
    for (const st of this.nodeStates || []) {
      const n = st.n, rec = this.actors.get(n.actor); if (!rec || !rec.model) continue;
      if (!st.nodes) {
        st.nodes = [];
        if (n.node) { const o = rec.model.getObjectByName(n.node); if (o) st.nodes.push(o); }
        else if (n.nodePattern) { const re = new RegExp(n.nodePattern); rec.model.traverse((o) => { if (o !== rec.model && re.test(o.name) && !(o.parent && re.test(o.parent.name))) st.nodes.push(o); }); }
        st.nodes.sort((a, b) => (a.name < b.name ? -1 : 1));
      }
      rec.holder.updateMatrixWorld(true);
      st.nodes.forEach((node, i) => {
        if (!node.userData.csRestP) { node.userData.csRestP = node.position.clone(); node.userData.csRestQ = node.quaternion.clone(); }
        if (n.visible) node.visible = n.visible.some(([a0, a1]) => a0 <= t && t < a1);
        if (n.keys) { const ang = sampleKeys(n.keys, t, 'angle') || 0; node.quaternion.copy(node.userData.csRestQ).multiply(_q1.setFromAxisAngle(_v3.fromArray(n.axis || [0, 1, 0]).normalize(), ang)); }
        if (n.fly) {
          const F = n.fly, R = rng((F.seed || 11) + i * 7919); const t0 = F.t + i * (F.stagger || 0); const u = Math.min(1, Math.max(0, (t - t0) / (F.duration || 0.6)));
          node.visible = node.visible && t >= t0;
          // F.from is in anchor space; go through world space so a moved/turned anchor (compressed layout) still works
          const from = rec.set.anchor.localToWorld(_v3.fromArray(F.from)); node.parent.worldToLocal(from); const j = F.jitter ?? 0.4;
          from.add(new THREE.Vector3((R() - 0.5) * j, (R() - 0.2) * j, (R() - 0.5) * j));
          const k = EASE.easeOutCubic(u); const rest = node.userData.csRestP;
          node.position.copy(from).lerp(rest, k); node.position.y += (F.arc ?? 0.8) * 4 * u * (1 - u);
          const sp = (F.spin ?? 6) * (1 - k); node.quaternion.copy(node.userData.csRestQ).multiply(_q1.setFromEuler(new THREE.Euler((R() - 0.5) * sp, (R() - 0.5) * sp, (R() - 0.5) * sp)));
        }
      });
    }
  }

  // where a smoke source is, in its anchor space (fixed point, or a node of an actor / the actor itself)
  smokeBase(f, out) {
    const S = f.S;
    if (S.attach) {
      const h = this.actors.get(S.attach.actor);
      if (h && h.model) {
        h.holder.updateMatrixWorld(true);
        if (!f.node) f.node = (S.attach.node && h.model.getObjectByName(S.attach.node)) || h.holder;
        f.node.localToWorld(out.fromArray(S.attach.offset || [0, 0, 0])); f.set.anchor.worldToLocal(out);
        return out;
      }
    }
    return out.fromArray(S.at || [0, 0, 0]);
  }
  // one puff k of a smoke source at time t (t may run past the cutscene end for smoke kept alive afterwards)
  puffAt(f, k, t, sp, base, anchorShift) {
    const S = f.S, life = f.life, N = f.N;
    sp.visible = false;
    const rel = t - S.from - k * life / N; if (rel < 0) return;
    const cyc = Math.floor(rel / life), age = rel - cyc * life, birth = t - age; if (birth > (S.to ?? 1e9)) return;
    const R = rng((S.seed || 5) + k * 131 + cyc * 977); const a = age / life; const sprd = S.spread ?? 0.6; const dr = S.drift || [0.3, 0];
    sp.position.set(base.x + (R() - 0.5) * sprd + dr[0] * age, base.y + (S.rise ?? 0.8) * age, base.z + (R() - 0.5) * sprd + dr[1] * age);
    if (anchorShift) sp.position.add(anchorShift);
    const sz = S.size || [0.6, 2.2]; sp.scale.setScalar(sz[0] + (sz[1] - sz[0]) * a);
    sp.material.opacity = (S.opacity ?? 0.35) * Math.min(1, a * 5) * (1 - a); sp.visible = sp.material.opacity > 0.003;
  }
  seekBusFx(t) {
    const base = new THREE.Vector3();
    for (const f of this.smoke || []) { this.smokeBase(f, base); f.sprites.forEach((sp, k) => this.puffAt(f, k, t, sp, base, null)); }
    for (const g of this.glows || []) {
      const G = g.G, h = this.actors.get(G.actor); g.sp.visible = false; if (!h || !h.model || !h.holder.visible) continue;
      if (t < (G.from ?? -1e9) || t >= (G.to ?? 1e9)) continue;
      h.holder.updateMatrixWorld(true);
      if (!g.node) g.node = (G.node && h.model.getObjectByName(G.node)) || h.holder;
      const w = g.node.localToWorld(_v3.fromArray(G.offset || [0, 0, 0])); g.set.anchor.worldToLocal(w);
      g.sp.position.copy(w); g.sp.scale.setScalar(G.size || 0.6); g.sp.visible = true;
    }
  }

  // music volume at time t from volumeKeys (smoothstep between keys when volumeCurve says so), fades and ducks
  musicVolume(A, t) {
    let v = A.volume ?? 1;
    const K = A.volumeKeys;
    if (K && K.length) {
      if (t <= K[0].t) v = K[0].volume;
      else if (t >= K[K.length - 1].t) v = K[K.length - 1].volume;
      else {
        let i = 0; while (i < K.length - 2 && t >= K[i + 1].t) i++;
        const a = K[i], b = K[i + 1]; let u = (t - a.t) / (b.t - a.t);
        const smooth = /smoothstep/i.test(A.volumeCurve || '') || b.ease === 'smooth' || a.ease === 'smooth';
        u = smooth ? u * u * (3 - 2 * u) : (EASE[a.ease || 'linear'] || EASE.linear)(u);
        v = lerp(a.volume, b.volume, u);
      }
    }
    const st = A.start || 0;
    if (A.fadeIn > 0 && t < st + A.fadeIn) v *= clamp01((t - st) / A.fadeIn);
    const stop = A.stopAt ?? A.end;
    if (!A.hardStop && A.fadeOut > 0 && stop != null && t > stop - A.fadeOut) v *= clamp01((stop - t) / A.fadeOut);
    for (const d of A.duck || []) {
      const at = d.attack || 0, rl = d.release || 0, ss = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
      let g = 1;
      if (t >= d.from - at && t < d.from) g = lerp(1, d.gain, at > 0 ? ss((t - (d.from - at)) / at) : 1);
      else if (t >= d.from && t < d.to) g = d.gain;
      else if (t >= d.to && t < d.to + rl) g = lerp(d.gain, 1, rl > 0 ? ss((t - d.to) / rl) : 1);
      v *= g;
    }
    return v;
  }
  musicAt(t) {
    const c = audioCtx(); if (!c || this.muted || c.state !== 'running') return;
    for (const m of this.music || []) {
      const A = m.A, st = A.start || 0, stop = A.stopAt ?? A.end ?? 1e9;
      if (m.dead || !m.buf) continue;
      if (t >= stop) { this.stopMusic(m); m.dead = true; m.lastVol = 0; continue; }   // hard stop: cut dead, no fade
      if (t < st) continue;
      const lm = A.loopMethod && A.loopMethod.type === 'phrase_crossfade' ? A.loopMethod : null;
      if (!m.started) {
        m.started = true;
        m.master = c.createGain(); m.master.connect(c.destination);
        const mk = (startAt, offset, loop) => {
          const src = c.createBufferSource(); src.buffer = m.buf; src.loop = !!loop;
          const g = c.createGain(); g.gain.value = 1; src.connect(g); g.connect(m.master);
          const off = t - startAt;   // late start (e.g. after un-freezing): join the clip where it would be
          if (off > 0.02) src.start(0, loop ? off % m.buf.duration : Math.min(off + (offset || 0), Math.max(0, m.buf.duration - 0.01)));
          else src.start(c.currentTime + Math.max(0, startAt - t), offset || 0);
          m.srcs.push(src); m.gains.push(g); return g;
        };
        mk(st, A.offset || 0, !!A.loop && !lm);
        if (lm) { const sc = lm.secondCopy || {}; mk(sc.start ?? (st + (lm.phrasePeriod || 0)), sc.offset || 0, false); }
      }
      const v = this.musicVolume(A, t); m.lastVol = v;
      m.master.gain.value = v;
      if (lm && m.gains.length > 1) {
        const cf = lm.crossfade || {}, f0 = cf.from ?? 1e9, f1 = cf.to ?? f0, u = f1 > f0 ? clamp01((t - f0) / (f1 - f0)) : (t >= f0 ? 1 : 0);
        m.gains[0].gain.value = Math.cos(u * Math.PI / 2); m.gains[1].gain.value = Math.sin(u * Math.PI / 2);   // equal power
        m.xfade = +u.toFixed(3);
      }
    }
  }
  stopMusic(m) { for (const s of m.srcs) { try { s.stop(); } catch (e) {} } m.srcs = []; if (m.master) { try { m.master.disconnect(); } catch (e) {} m.master = null; } }
  // continueAfterEnd (beef transform: "The Wheels on the Bus" keeps looping into phase 2): the end / skip leaves that music playing
  stopAllMusic() {
    for (const m of this.music || []) {
      if (m.A.continueAfterEnd) {
        if (!m.started && !m.dead && m.buf) { const was = this.skipping; this.skipping = false; this.muted = false; try { this.musicAt(this.cs.duration - 0.001); } catch (e) {} this.skipping = was; }
        if (m.started && !m.dead) { if (!keptMusic.includes(m)) keptMusic.push(m); if (m.master) { m.master.gain.value = this.musicVolume(m.A, this.cs.duration); m.lastVol = m.master.gain.value; } continue; }   // end-of-scene volume, even when skipped mid-duck
      }
      this.stopMusic(m); m.dead = true;
    }
  }

  // smoke that is still going at the end (engine_smoke, to = 1e9): keep it alive in the game scene after the cutscene is freed.
  // an attached source stays on its node: the actor's model is kept and, with opts.adopt, handed to the game (result.adopted)
  keepSmokeAlive(opts) {
    const D = this.cs.duration, keep = (this.smoke || []).filter((f) => (f.S.to ?? 1e9) > D && (f.S.keepAfterEnd !== false));
    if (!keep.length || opts.keepSmoke === false) return null;
    const scene = this.env.scene, group = new THREE.Group(); group.name = 'cutscene_smoke_' + this.cs.id; scene.add(group);
    const live = { group, items: [], models: [], t0: performance.now(), D, stopped: false };
    for (const f of keep) {
      f.set.anchor.updateMatrixWorld(true);
      const anchorInv = f.set.anchor.matrixWorld.clone();
      const sprites = f.sprites.map((sp) => { const c = sp.clone(); c.material = sp.material.clone(); group.add(c); return c; });
      const item = { f: { S: f.S, N: f.N, life: f.life }, sprites, anchorInv, follow: null };
      if (f.S.attach) {
        const h = this.actors.get(f.S.attach.actor);
        if (h && h.model && !h.inCar && this.adopted && this.adopted.has(h.def.id)) {   // only while the game keeps that model
          if (!live.models.includes(h)) live.models.push(h);
          // node transform relative to the actor holder, so the game can move the actor later and the smoke follows
          h.holder.updateMatrixWorld(true); const nd = f.node || h.holder;
          const rel = h.holder.matrixWorld.clone().invert().multiply(nd.matrixWorld);
          item.follow = { holder: h.holder, rel, offset: new THREE.Vector3().fromArray(f.S.attach.offset || [0, 0, 0]), anchorInv: f.set.anchor.matrixWorld.clone().invert() };
        }
      }
      item.base = this.smokeBase(f, new THREE.Vector3()).clone();
      live.items.push(item);
    }
    this.persistSmoke = live;
    smokeLive.push(live);
    const upd = () => {
      if (live.stopped) return;
      const t = D + (performance.now() - live.t0) / 1000;
      for (const it of live.items) {
        const base = it.base.clone();
        if (it.follow) {   // source in anchor space = anchor^-1 * holderWorld * rel * offset
          it.follow.holder.updateMatrixWorld(true);
          base.copy(it.follow.offset).applyMatrix4(it.follow.rel).applyMatrix4(it.follow.holder.matrixWorld).applyMatrix4(it.follow.anchorInv);
        }
        // sprites live in world space: anchor-space position -> world
        it.sprites.forEach((sp, k) => { this.puffAt(it.f, k, t, sp, base, null); if (sp.visible) sp.position.applyMatrix4(it.anchorInv); });
      }
    };
    live.obj = new THREE.Object3D(); live.obj.onBeforeRender = upd; live.obj.frustumCulled = false; group.add(live.obj);
    upd();
    return live;
  }

  seekFx(t, setId) {
    for (const f of this.fx) {
      const e = f.e, on = !e.set || e.set === setId;
      if (e.type === 'bubbles' || e.type === 'suction') {
        const R = rng(e.seed || 5), n = f.sprites.length, life = e.life || 1.5, from = e.from ?? e.t, to = e.to ?? 1e9;
        let head = null;
        if (e.type === 'bubbles' && e.followActor) {
          const host = this.actors.get(e.followActor);
          if (host && host.model) { if (!f.bone) host.model.traverse((o) => { if (!f.bone && o.isBone && o.name === (e.followBone || 'head')) f.bone = o; }); if (f.bone) head = f.set.anchor.worldToLocal(f.bone.getWorldPosition(new THREE.Vector3())); }
          if (host && !host.holder.visible) head = null;
        }
        f.sprites.forEach((s, i) => {
          const r1 = R(), r2 = R(), r3 = R();
          s.visible = false; if (!on || t < from) return;
          const ph = (i / n) * life, cyc = Math.floor((t - from - ph) / life), born = from + ph + cyc * life, age = t - born;
          if (cyc < 0 || born > to + (e.tail || 0) * 0 || age < 0) return;
          const k = age / life;
          if (e.type === 'bubbles') {
            if (!head) return;
            s.position.set(head.x + (r1 - 0.5) * 0.25 + Math.sin(age * 6 + i) * 0.04, head.y + 0.15 + age * (e.rise || 1) * 1.6, head.z + (r2 - 0.5) * 0.25);
            s.scale.setScalar((e.size || 0.06) * (0.6 + r3 * 0.8) * (1 + k * 0.6)); s.material.opacity = 0.85 * (1 - k);
          } else {
            const at = e.at, ang = r1 * Math.PI * 2 + k * 5, rad = (e.radius || 2) * (1 - k) * (0.4 + r2 * 0.6), y = (e.height || 0.8) * (1 - k) * r3;
            s.position.set(at[0] + Math.cos(ang) * rad, at[1] + y, at[2] + Math.sin(ang) * rad);
            s.scale.setScalar((e.size || 0.08) * (0.6 + r3)); s.material.opacity = 0.8 * Math.min(1, k * 4) * (1 - k * k);
          }
          s.visible = true;
        });
      } else if (f.sprite) {
        let a = 0;
        if (on && t >= e.t) {
          a = clamp01((t - e.t) / (e.fadeIn || 0.3));
          if (e.end != null) a *= clamp01((e.end - t) / 0.4);
          if (e.dim && t > e.dim.t) { const k = clamp01((t - e.dim.t) / (e.dim.over || 0.5)); a *= lerp(1, e.dim.factor, k * k * (3 - 2 * k)); }
          if (e.type === 'portal_flare' && t - e.t < 0.6) a *= 1 + 0.6 * Math.sin(clamp01((t - e.t) / 0.6) * Math.PI);
        }
        f.sprite.visible = a > 0.001; f.mat.opacity = Math.min(1, (e.opacity || 0.6) * a);
        f.light.intensity = (e.intensity || 3) * a; f.light.visible = a > 0.001;
      }
    }
  }

  // overlay state at time t (subtitle, title, credits, fade, flash)
  overlayAt(t) {
    const cs = this.cs, o = { sub: null, title: null, credits: [], fade: 0, flash: 0 };
    if (cs.subtitles && cs.subtitles.enabled !== false) for (const d of cs.dialogue || []) { const s = d.subtitle || {}; if (t >= d.t + (s.showFrom || 0) && t < d.t + (s.showTo ?? d.duration)) o.sub = { speaker: d.speaker, text: s.text || '' }; }
    for (const e of cs.events || []) {
      if (e.type === 'title') { const a = t - e.t; if (a >= 0 && a <= e.fadeIn + e.hold + e.fadeOut) o.title = { text: e.text, above: !!e.aboveFade, color: (e.aboveFade && e.style && e.style.color) || '', alpha: a < e.fadeIn ? a / e.fadeIn : a < e.fadeIn + e.hold ? 1 : 1 - (a - e.fadeIn - e.hold) / e.fadeOut }; }
      if (e.type === 'flash') { const a = t - e.t; if (a >= 0) { const at = e.attack || 0.3, h = e.hold || 0, r = e.release || 0.5; o.flash = a < at ? a / at : a < at + h ? 1 : Math.max(0, 1 - (a - at - h) / r); } }
    }
    if (cs.credits && cs.credits.cards && !this.creditsCleared) for (const c of cs.credits.cards) {
      const a = t - c.t, fi = c.fadeIn ?? 0.3, fo = c.fadeOut ?? 0.3, d = c.duration; if (a < 0 || a > d) continue;
      o.credits.push({ c, alpha: a < fi ? a / fi : a > d - fo ? Math.max(0, (d - a) / fo) : 1, layout: Object.assign({}, (cs.credits.layouts || {})[c.layout] || {}, c.layoutOverride || {}) });
    }
    const fades = (cs.events || []).filter((q) => q.type === 'fade').sort((a, b) => a.t - b.t);
    if (fades.length) { o.fade = t < fades[0].t ? fades[0].from : fades[0].from; for (const f of fades) if (t >= f.t) o.fade = lerp(f.from, f.to, Math.min(1, (t - f.t) / (f.duration || 0.001))); }
    return o;
  }
  drawOverlay(o) {
    const U = overlay();
    const subKey = o.sub ? o.sub.speaker + '|' + o.sub.text : '';
    if (subKey !== U.lastSub) {
      U.lastSub = subKey; U.sub.style.display = o.sub ? 'block' : 'none';
      if (o.sub) { U.sub.textContent = ''; U.sub.style.fontSize = ''; U.sub.style.maxWidth = ''; if (this.cs.subtitles.showSpeakerName !== false) { const sm = document.createElement('small'); sm.textContent = o.sub.speaker; U.sub.appendChild(sm); } U.sub.appendChild(document.createTextNode(o.sub.text)); this.fitCreditWidth(U.sub, window.innerWidth); U.subFitW = window.innerWidth; }
    } else if (o.sub && U.subFitW !== window.innerWidth) { U.sub.style.fontSize = ''; U.sub.style.maxWidth = ''; this.fitCreditWidth(U.sub, window.innerWidth); U.subFitW = window.innerWidth; }
    U.title.style.opacity = o.title ? o.title.alpha : 0; U.title.style.zIndex = o.title && o.title.above ? '5' : ''; U.title.style.color = o.title && o.title.color ? o.title.color : ''; /* GGC-74: aboveFade titles draw over the black fade layer */ if (o.title && (U.title.textContent !== o.title.text || U.titleFitW !== window.innerWidth)) { U.title.textContent = o.title.text; U.title.style.fontSize = ''; U.titleFitW = window.innerWidth; if (o.title.text) this.fitCreditWidth(U.title, window.innerWidth); }
    if (!this.skipping) U.fade.style.opacity = o.fade;
    U.flash.style.opacity = o.flash;
    // credits: px values are for an 854x480 frame; positions follow the screen height, sizes are capped so text fits a portrait phone
    const W = window.innerWidth, H = window.innerHeight, bar = this.cs.letterbox === false ? 0 : H * 0.092;
    const kPos = H / 480, kFont = Math.min(H / 480, W / 560);
    const key = o.credits.map((c) => c.c.n + ':' + c.alpha.toFixed(2)).join(',') + '|' + W + 'x' + H;
    if (key !== U.lastCred) {
      U.lastCred = key; const box = U.credits; box.textContent = '';
      for (const { c, alpha, layout: L } of o.credits) {
        const d = document.createElement('div'); d.className = 'cc'; d.style.opacity = alpha;
        d.style.fontSize = ((L.sizePx || 32) * kFont) + 'px';
        if (L.letterSpacingPx != null) d.style.letterSpacing = (L.letterSpacingPx * kFont) + 'px';
        const top = bar + ((L.topPx ?? 118) - 44) * Math.min(kPos, kFont * 1.6);
        if (L.anchor === 'upper_left') { const left = (L.leftPx ?? 36) * kFont; d.style.left = left + 'px'; d.style.top = top + 'px'; d.style.textAlign = 'left'; d.style.maxWidth = (W - left - 90) + 'px'; }
        else { d.style.left = '4%'; d.style.right = '4%'; d.style.top = top + 'px'; d.style.textAlign = 'center'; }
        if (c.lines) for (const ln of c.lines) { const row = document.createElement('div'); for (const r of ln) { const sp = document.createElement('span'); sp.textContent = r.text; if (r.big) { sp.style.fontSize = ((L.bigSizePx || L.sizePx || 32) * kFont) + 'px'; sp.style.letterSpacing = (2 * kFont) + 'px'; } row.appendChild(sp); } d.appendChild(row); }
        else d.textContent = c.text;
        box.appendChild(d);
        this.fitCreditWidth(d, W);
      }
    }
  }

  // keep a credit card inside the screen with a margin: wrap first (done by max-width), then shrink the font if a line is still too wide
  fitCreditWidth(d, W) {
    const m = Math.max(12, Math.round(W * 0.04));
    const left = d.getBoundingClientRect().left;
    const avail = W - m - Math.max(left, m);
    if (avail <= 20) return;
    d.style.maxWidth = Math.min(parseFloat(d.style.maxWidth) || avail, avail) + 'px';
    const widest = () => { const rg = document.createRange(); let w = 0; for (const n of d.childNodes) { rg.selectNodeContents(n); for (const r of rg.getClientRects()) w = Math.max(w, r.width); } return d.childNodes.length ? w : d.getBoundingClientRect().width; };
    for (let i = 0; i < 10; i++) {
      const w = widest(); if (w <= avail + 0.5) break;
      const f = Math.max(0.5, avail / w) * 0.98;
      d.style.fontSize = (parseFloat(getComputedStyle(d).fontSize) * f) + 'px';
      for (const sp of d.querySelectorAll('span')) if (sp.style.fontSize) sp.style.fontSize = (parseFloat(sp.style.fontSize) * f) + 'px';
      if (d.style.letterSpacing) d.style.letterSpacing = (parseFloat(d.style.letterSpacing) * f) + 'px';
    }
  }

  // ---- voices (and optional sound cues with real files) at time t
  audioAt(t) {
    const c = audioCtx(); if (!c || this.muted) return;
    if (c.state === 'suspended') { try { c.resume().catch(() => {}); } catch (e) {} }
    if (c.state !== 'running') return;
    const list = this.cs.dialogue || [];
    for (let idx = 0; idx < list.length; idx++) {
      const d = list[idx];
      if (this.started.has(idx)) continue;
      const buf = this.voiceBufs && this.voiceBufs.get(idx);
      if (!buf || t < d.t) continue;
      this.started.add(idx);
      const off = t - d.t; if (off > buf.duration - 0.05) continue;
      const src = c.createBufferSource(); src.buffer = buf; const g = c.createGain(); g.gain.value = 1; src.connect(g); g.connect(c.destination);
      src.start(0, off > 0.08 ? off : 0); this.voices.push(src);
      src.onended = () => { const i = this.voices.indexOf(src); if (i >= 0) this.voices.splice(i, 1); };
    }
  }
  stopAudio() { for (const s of this.voices) { try { s.stop(); } catch (e) {} } this.voices = []; this.stopAllMusic(); this.muted = true; }

  dispose() {
    const adopted = this.adopted || new Map();
    for (const [aid, rec] of this.actors) {
      if (rec.gameCar) { if (rec.unbind) rec.unbind(); continue; }
      if (rec.mixer) { rec.mixer.stopAllAction(); rec.mixer.uncacheRoot(rec.model); }
      if (this.persist.has(rec.def.id) || adopted.has(aid)) continue;
      if (rec.model && rec.model.parent && rec.inCar) rec.model.parent.remove(rec.model);
      if (rec.model && !(this.keepGltfs && this.keepGltfs.has(rec.gltf))) disposeTree(rec.model);
    }
    for (const [, s] of this.sets) if (s.world && !s.ownWorld) s.world.visible = s.wasVisible;
    for (const f of this.fx) { if (f.mat) { if (f.mat.map) f.mat.map.dispose(); f.mat.dispose(); } }
    // bus crash smoke / glows: free their materials (the smoke texture stays if smoke is kept alive)
    for (const f of this.smoke || []) for (const sp of f.sprites) sp.material.dispose();
    for (const g of this.glows || []) g.sp.material.dispose();
    if (this.glowTex) this.glowTex.dispose();
    if (this.smokeTex && !this.persistSmoke) this.smokeTex.dispose();
    this.applyEnv(null);
    for (const o of this.restoreNodes || []) o.visible = true;
    this.root.parent && this.root.parent.remove(this.root);
    const keptGltfs = new Set([...(this.keepGltfs || [])]); for (const [, rec] of adopted) if (rec.gltf) keptGltfs.add(rec.gltf);
    for (const g of this.gltfs) if (!keptGltfs.has(g)) disposeTree(g.scene);
    for (const [p, pr] of [...glbCache]) pr.then((g) => { if (this.gltfs.has(g) && !keptGltfs.has(g)) glbCache.delete(p); }).catch(() => {});
    if (this.persistSmoke) this.persistSmoke.tex = this.smokeTex;
  }
}

// ================================================================ playing one cutscene
let current = null;
export function cutscenePlaying() { return !!current; }

// opts: { env: {scene, camera, renderer}, adapter, onEnd(result) }
async function play(id, opts) {
  if (current) throw new Error('a cutscene is already playing');
  const U = overlay();
  const env = opts.env, cs = await loadJson(id), ad = opts.adapter || {};
  const run = new Run(env, cs, ad); current = run; run.muted = !!opts.muted;
  document.body.classList.add('cs-playing'); { const _gs = document.getElementById('subtitle'); if (_gs) _gs.classList.remove('show'); }
  U.root.classList.add('on'); U.top.style.display = U.bot.style.display = cs.letterbox === false ? 'none' : 'block';
  U.fade.style.transition = 'none'; U.fade.style.opacity = '1'; U.skip.classList.remove('show'); U.lastSub = U.lastCred = '#'; U.credits.textContent = ''; U.sub.style.display = 'none'; U.flash.style.opacity = 0;
  const loadT = setTimeout(() => { U.load.style.display = 'block'; }, 400);
  // render hook: while the cutscene runs, the game's render call draws the cutscene camera, posed for the current time
  const renderer = env.renderer, origRender = renderer.render;
  let hidden = [];
  const tick = () => {
    if (!run.playing) return;
    const now = performance.now();
    let t = Math.min(cs.duration, (now - run.t0) / 1000);
    if (run.frozen != null) { t = run.frozen; run.t0 = now - t * 1000; }   // test helper: hold one frame
    if (run.skipping) t = run.t;
    if (run.cam.aspect !== env.camera.aspect) { run.cam.aspect = env.camera.aspect; run.cam.updateProjectionMatrix(); }
    run.seek(t); run.drawOverlay(run.overlayAt(t)); run.audioAt(t); if (!run.skipping) run.musicAt(t);
    if (ad.tick) ad.tick(t, run);
    if (t >= cs.duration && !run.finishing) finish(false);
  };
  renderer.render = function (s, c) {
    if (run.playing || run.holding) {
      if (run.playing) tick();
      hidden = (ad.hideWhilePlaying ? ad.hideWhilePlaying(run) : []).filter((o) => o && o.visible); for (const o of hidden) o.visible = false;
      try { return origRender.call(this, s, run.cam); } finally { for (const o of hidden) o.visible = true; }
    }
    return origRender.call(this, s, c);
  };
  let resolveDone; const done = new Promise((r) => { resolveDone = r; });
  async function finish(skipped) {
    if (run.finishing) return; run.finishing = true;
    run.stopAudio();
    U.skip.classList.remove('show');
    if (skipped) { run.creditsCleared = true; U.credits.textContent = ''; U.lastCred = '#'; U.sub.style.display = 'none'; U.title.style.opacity = 0; }
    run.playing = false;
    // the end state: everything at its last pose (front door open, Gavin gone, ...)
    run.seek(cs.duration);
    const result = { id, skipped, onEnd: cs.onEnd || {} };
    if (result.onEnd.timeOfDay && cs.environment) result.endLook = envLookAt(cs.environment, cs.duration);   // keep the last key's lighting (sunrise: morning)
    if (result.onEnd.flashlight) result.flashlight = result.onEnd.flashlight;
    if (cs.skipBehavior) result.skipBehavior = cs.skipBehavior;
    if (result.onEnd.action) result.action = result.onEnd.action;
    // jump_to_end_state (bus crash): a skip lands on the same end state as a normal end (seek above), reported here
    result.endState = !!skipped && !!cs.skipBehavior && cs.skipBehavior.action === 'jump_to_end_state';
    // opts.adopt: [actor ids] whose models stay in the game scene after the cutscene (bus crash: the crashed bus, cabin, shed)
    // onEnd.props[] with persistAfterEnd: true (post-Elmo: Remington Steele left standing in front of Elmo) stay too, without the game listing them
    const persistProps = ((cs.onEnd && cs.onEnd.props) || []).filter((q) => q && q.persistAfterEnd && q.actor).map((q) => q.actor);
    const adoptIds = [...new Set([...(run.ad.adopt || []), ...persistProps])].filter((aid) => { const r = run.actors.get(aid); return r && r.model && r.holder && !r.gameCar; });
    if (adoptIds.length) {
      run.adopted = new Map(); result.adopted = {};
      run.root.updateMatrixWorld(true);
      for (const aid of adoptIds) {
        const rec = run.actors.get(aid); run.adopted.set(aid, rec);
        rec.holder.updateMatrixWorld(true);
        const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), ws = new THREE.Vector3();
        rec.holder.matrixWorld.decompose(wp, wq, ws);
        run.env.scene.attach(rec.holder);
        if (persistProps.includes(aid)) rec.holder.visible = true;   // an attached prop is left exactly where the end state put it
        result.adopted[aid] = { object: rec.holder, model: rec.model, persisted: persistProps.includes(aid), x: wp.x, y: wp.y, z: wp.z, yaw: new THREE.Euler().setFromQuaternion(wq, 'YXZ').y, pitch: rec.body.rotation.x, roll: rec.body.rotation.z };
      }
    }
    if ((cs.smoke || []).length) run.keepSmokeAlive(run.ad.opts || {});
    try { if (ad.end) await ad.end(run, result); } catch (e) { console.error('cutscene end failed', id, e); }
    if (!run.holding) { renderer.render = origRender; run.restoreGameLook(); run.dispose(); }
    current = null;
    document.body.classList.remove('cs-playing'); { const _gs = document.getElementById('subtitle'); if (_gs) _gs.classList.remove('show'); }
    if (run.holding) document.body.classList.add('cs-hold');
    U.sub.style.display = 'none'; U.title.style.opacity = 0; U.flash.style.opacity = 0; U.credits.textContent = ''; U.lastSub = U.lastCred = '#';
    // come back from black (the end fade or the skip fade) over the new game state
    if (opts.holdBlack) { U.fade.style.transition = 'none'; U.fade.style.opacity = '1'; }
    else if (parseFloat(U.fade.style.opacity) > 0.01) { U.fade.style.transition = 'opacity .45s'; requestAnimationFrame(() => { U.fade.style.opacity = '0'; }); setTimeout(() => { if (!current) U.root.classList.remove('on'); U.fade.style.transition = 'none'; }, 520); }
    else U.root.classList.remove('on');
    resolveDone(result);
  }
  run.finish = finish;
  try {
    await run.build();
    if (ad.beforeStart) await ad.beforeStart(run);
  } catch (e) {
    clearTimeout(loadT); U.load.style.display = 'none';
    console.error('cutscene failed to load', id, e);
    renderer.render = origRender; try { run.dispose(); } catch (_) {}
    current = null; document.body.classList.remove('cs-playing'); U.root.classList.remove('on');
    throw e;
  }
  clearTimeout(loadT); U.load.style.display = 'none';
  run.saveGameLook();
  if (ad.begin) ad.begin(run);
  const startAt = ad.opts && ad.opts.startAt > 0 ? ad.opts.startAt : 0;
  run.seek(startAt);
  run.playing = true; run.t0 = performance.now() - startAt * 1000;   // opts.startAt: begin part-way in (Paul reveal return-with-tokens)
  if (cs.skippable !== false && (!cs.skip || cs.skip.allowed !== false)) {
    const show = () => { if (run.playing && !run.finishing) U.skip.classList.add('show'); };
    setTimeout(show, (cs.skip && cs.skip.showAfterMs) || 0);
    U.skip.onclick = U.skip.onpointerdown = U.skip.ontouchstart = (ev) => { ev.preventDefault(); ev.stopPropagation(); skipNow(); };
  }
  function skipNow() {
    if (!run.playing || run.finishing || run.skipping) return;
    run.skipping = true; run.stopAudio(); U.skip.classList.remove('show');
    if (cs.credits && cs.credits.clearOnSkip !== false) { run.creditsCleared = true; U.credits.textContent = ''; U.lastCred = '#'; }
    const ms = (cs.skip && cs.skip.fadeMs) || 150;
    U.fade.style.transition = 'opacity ' + ms + 'ms linear'; U.fade.style.opacity = '1';
    setTimeout(() => { U.fade.style.transition = 'none'; finish(true); }, ms + 20);
  }
  run.skipNow = skipNow;
  return done;
}

// ================================================================ Level 1 adapters
// hooks come from level1.js / partb.js (see installCutscenes call there)
function level1Adapter(id, game, ctx) {
  const THREE_ = THREE, hooks = game.csHooks || {};
  if (id === 'level1_opening') {
    const car = game.car;
    return {
      bindActor(a, run) {
        if (a.id !== 'tesla') return null;
        // the cutscene drives the game's own Tesla (no second copy in memory)
        const seat = car.group.getObjectByName(a.seatNode || 'seat_driver');
        car.group.updateMatrixWorld(true);
        const seatLocal = seat ? car.body.worldToLocal(seat.getWorldPosition(new THREE_.Vector3())) : new THREE_.Vector3().fromArray(a.seatLocalFallback || [0.37, 0.53, -0.07]);
        const k0 = run.poseAt({ def: a }, 0); let r = 0.36; if (a.wheelRadius) r = a.wheelRadius;
        return {
          gameCar: true, holder: car.group, seatBody: car.body, seatLocal, set: run.setFor('_'),
          drive(p) {
            car.x = p.pos[0]; car.z = p.pos[2]; car.yaw = p.yaw; car.pitch = p.rot[0]; car.roll = p.rot[2];
            car.vx = car.vz = 0; car.wheelSpin = Math.hypot(p.pos[0] - k0.pos[0], p.pos[2] - k0.pos[2]) / r; car.steer = 0;
            car._axes(); car.syncMesh(); car.group.updateMatrixWorld(true);
          },
          bodyMatrix() { car.group.updateMatrixWorld(true); return car.body.matrixWorld; },
        };
      },
      beforeStart: () => waitForTap(),
      begin() { if (game.introMusicStart) game.introMusicStart(); },   // the cutscene owns the music start (no restart if it already plays)
      end(run, res) {
        const oe = res.onEnd || {}, c = oe.car || {};
        const fp = c.finalPoseWorld || null;
        // remove Shelly from the driver seat (the game shows no driver while driving)
        const sh = run.actors.get('shelly'); if (sh && sh.model && sh.model.parent) sh.model.parent.remove(sh.model);
        game.handoffs.handoff_to_driving_gameplay(oe, { ...(ctx || {}), finalPose: fp, fromCutscene: id, skipped: res.skipped });
      },
    };
  }
  if (id === 'level1_egg_roll') {
    const IO = hooks.interiorOffset;
    return {
      anchor: () => ({ x: IO.x, y: IO.y, z: IO.z, yaw: 0 }),
      world: () => hooks.interiorRoot,
      begin() { if (hooks.eggRollBegin) hooks.eggRollBegin(); },
      hideWhilePlaying: () => [game.hero && game.hero.group],
      end(run, res) {
        // kept after the scene: the backyard pool and the small nook door frame (the door glass / hidden slab / open front door stay as the scene left them)
        for (const pid of ['backyard_pool', 'nook_door_frame']) {
          const rec = run.actors.get(pid); if (!rec) continue;
          run.persist.add(pid); run.keepGltfs = run.keepGltfs || new Set(); if (rec.gltf) run.keepGltfs.add(rec.gltf);
          rec.holder.visible = true; hooks.interiorGroup.add(rec.holder);   // anchor == interior frame, so local coords carry over
        }
        const p = (res.onEnd && res.onEnd.player) || {};
        hooks.eggRollEnd({ x: (p.pos || [3.3, 0, -10.95])[0], z: (p.pos || [3.3, 0, -10.95])[2], yaw: p.yaw ?? 3.63, objective: res.onEnd.objective });
      },
    };
  }
  if (id === 'level1_christine_defeat') {
    return {
      anchor(sd) {
        if (sd.id === 'pool') { const o = (sd.anchor && sd.anchor.gameOffset) || [0, -150, 0]; return { x: o[0], y: o[1], z: o[2], yaw: 0 }; }
        // woods: the portal tree's player_spawn in the south woods (current model: tree base y -3.35); the woods model sits at the world origin
        return { x: 12.893, y: -3.274, z: 132.512, yaw: (sd.anchor && sd.anchor.pose && sd.anchor.pose.yaw) ?? -2.925 };
      },
      world(sd) { return sd.id === 'pool' ? hooks.cavernRoot : null; },
      worldPlace: () => ({ x: 0, y: 0, z: 0, yaw: 0 }),
      begin() { if (hooks.christineBegin) hooks.christineBegin(); },
      hideWhilePlaying: () => [game.hero && game.hero.group],
      end(run, res) {
        // Level 1 ends here: the last woods frame stays on screen under the LEVEL 1 COMPLETE card
        run.holding = true;
        if (hooks.christineEnd) hooks.christineEnd(res);
      },
    };
  }
  return null;
}

// "Tap to start" before the opening, so phones allow the music and voices (skipped if the player already touched the page)
function waitForTap() {
  if (window.__firstGesture) return Promise.resolve();
  const U = overlay();
  return new Promise((res) => {
    U.tap.classList.add('show');
    const go = (ev) => { if (ev) ev.preventDefault(); U.tap.classList.remove('show'); U.tap.removeEventListener('click', go); U.tap.removeEventListener('touchend', go); window.__firstGesture = true; unlock(); res(); };
    U.tap.addEventListener('click', go); U.tap.addEventListener('touchend', go);
  });
}

// Level 1: called once from level1.js after Part B is installed.
export function installCutscenes(game) {
  const ids = ['level1_opening', 'level1_egg_roll', 'level1_christine_defeat'];
  const params = new URLSearchParams(location.search);
  const player = async (id, ctx) => {
    const ad = level1Adapter(id, game, ctx);
    if (!ad) return false;
    try { await play(id, { env: { scene: game.scene, camera: game.camera, renderer: game.renderer }, adapter: ad, muted: !!(game.sfx && game.sfx.on === false) }); }
    catch (e) { console.warn('cutscene could not play', id, e); return false; }
    return true;
  };
  // which triggers this player takes (the pallet hit keeps the game's own version for now; debug ?stage= jumps skip the opening)
  player.has = (id) => ids.includes(id) && !(id === 'level1_opening' && (params.get('stage') || params.get('nocs') === '1'));
  game.cutscenePlayer = player;
  game.preloadCutscene = preloadCutscene;
  game.playCutscene = (id, onDone) => playCutscene(id, onDone);
  game.skipCutscene = () => { if (current && current.skipNow) current.skipNow(); };
  game.cutsceneState = () => current ? { id: current.cs.id, t: +current.t.toFixed(2), playing: !!current.playing } : null;
  window.__cutscene = { play: playCutscene, skip: game.skipCutscene, state: game.cutsceneState, preload: preloadCutscene, freeze: freezeCutscene };
}

// State of the playing cutscene (null when none) and a skip call, for games without installCutscenes (Level 2) and for tests.
export function cutsceneState() {
  if (!current) return null;
  const r = current, sky = r.sky && r.sky.material.uniforms;
  return { id: r.cs.id, t: +r.t.toFixed(2), playing: !!r.playing, spots: (r.spots || []).map(({ L, sp }) => ({ id: L.id, intensity: +sp.intensity.toFixed(2) })),
    props: [...r.actors].filter(([, a]) => a.def.type === 'prop').map(([id, a]) => ({ id, visible: !!a.holder.visible })), sunDisc: sky && sky.uDisc ? +sky.uDisc.value.toFixed(2) : null,
    actors: [...r.actors].map(([id, a]) => ({ id, vis: !!a.holder.visible, p: a.holder.position.toArray().map((v) => +v.toFixed(2)), yaw: +a.holder.rotation.y.toFixed(3), rot: [+a.body.rotation.x.toFixed(3), +a.body.rotation.z.toFixed(3)] })),
    nodeStates: (r.nodeStates || []).map((st) => ({ node: st.n.node || st.n.nodePattern, n: st.nodes ? st.nodes.length : 0, vis: st.nodes ? st.nodes.filter((o) => o.visible).length : 0 })),
    smokePuffs: (r.smoke || []).map((f) => f.S.id + ':' + f.sprites.filter((s) => s.visible).length), glows: (r.glows || []).filter((g) => g.sp.visible).map((g) => g.G.id),
    music: (r.music || []).map((m) => ({ vol: m.lastVol != null ? +m.lastVol.toFixed(3) : null, playing: m.srcs.length, dead: m.dead, xfade: m.xfade ?? null, loaded: !!m.buf })) };
}
// smoke kept running after a cutscene (bus crash engine smoke): list it / stop it (frees it)
export function cutsceneSmoke() { return smokeLive.filter((l) => !l.stopped).map((l) => ({ visiblePuffs: l.items.reduce((n, it) => n + it.sprites.filter((s) => s.visible).length, 0) })); }
export function cutsceneMusicKept() { return keptMusic.filter((m) => !m.dead).map((m) => ({ id: m.A.id, playing: m.srcs.length, vol: m.master ? +m.master.gain.value.toFixed(3) : null, loop: m.srcs.some((x) => x.loop) })); }
export function stopCutsceneMusicKept() { for (const m of keptMusic) { for (const s of m.srcs) { try { s.stop(); } catch (e) {} } m.srcs = []; if (m.master) { try { m.master.disconnect(); } catch (e) {} m.master = null; } m.dead = true; } keptMusic.length = 0; }
export function stopCutsceneSmoke() {
  for (const l of smokeLive) {
    if (l.stopped) continue; l.stopped = true;
    for (const it of l.items) for (const sp of it.sprites) sp.material.dispose();
    if (l.tex) l.tex.dispose();
    l.group.parent && l.group.parent.remove(l.group);
  }
  smokeLive.length = 0;
}
export function skipCutscene() { if (current && current.skipNow) current.skipNow(); }

// Test helper: hold the playing cutscene on time t (null = carry on from there).
export function freezeCutscene(t) { if (current) current.frozen = t == null ? null : Math.max(0, Math.min(current.cs.duration - 1e-3, t)); return !!current; }

// Fetch a cutscene's json, models and voices ahead of time (still freed after it plays).
export async function preloadCutscene(id) {
  try {
    const cs = await loadJson(id);
    const skip = new Set((cs.actors || []).filter((a) => a.gamePallet || (id === 'level1_opening' && a.id === 'tesla')).map((a) => a.id));
    await Promise.all([...modelPaths(cs, skip).map((p) => loadGlb(p).catch(() => null)), ...voicePaths(cs).map(loadVoice)]);
    return true;
  } catch (e) { return false; }
}

// ================================================================ generic call (Level 2 moose intro and later scenes)
// playCutscene(id, onDone?, opts?) -> Promise<result>
//   result = { id, skipped, onEnd, player: {x, y, z, yaw}, enemies: [{actor, x, y, z, yaw}] } (world coordinates)
//   Level 2: playCutscene('level2_moose_intro', (r) => { ...place Shelly + the moose from r.player / r.enemies[0], start the fight... })
//   opts: { scene, camera, renderer } (default: window.__game's), anchor {x, y, z, yaw} (default: the south woods placement W.woods),
//         hide: [Object3D] kept invisible while it plays (default: Level 2's hero.group and moose.group)
//         groundAt(x, z): the game's ground height, keeps the camera above the terrain; chain: false = don't play an after_cutscene scene
//   anchor may also be { pos: [x, y, z], yaw } (bus crash compressed layout: { pos: [170.261, -64.30, 2434.809], yaw: 0.4543 })
//   opts.groundCarY(carId, worldX, worldZ, t, authoredWorldY) -> world Y for that car's origin this frame, or null to keep the authored Y
//   opts.groundCharY(actorId, worldX, worldZ, t, authoredWorldY) -> the same for a character actor's feet
//   opts.adopt: [actor ids] kept in the game scene after the end; result.adopted[id] = { object, model, x, y, z, yaw, pitch, roll }
//   opts.keepSmoke: false = don't keep end-of-scene smoke running (default: smoke with to > duration keeps running; stopCutsceneSmoke())
//   result also has: action (onEnd.action), bus (onEnd.bus in world coords, with rot), skipBehavior, endState (true when skipped with jump_to_end_state)
export async function playCutscene(id, onDone, opts = {}) {
  const g = window.__game || {};
  if (id.startsWith('level1_') && g.cutscenePlayer && g.level === 'level-1') {
    const ok = await g.cutscenePlayer(id, opts.ctx || {}); const r = { id, played: ok }; if (onDone) onDone(r); return r;
  }
  const env = { scene: opts.scene || g.scene, camera: opts.camera || g.camera, renderer: opts.renderer || g.renderer };
  if (!env.scene || !env.renderer || !env.camera) throw new Error('playCutscene: no scene/camera/renderer');
  let anchor = opts.anchor;
  if (anchor && Array.isArray(anchor.pos)) anchor = { x: anchor.pos[0], y: anchor.pos[1], z: anchor.pos[2], yaw: anchor.yaw || 0 };   // { pos: [x, y, z], yaw }
  if (!anchor && g.W && g.W.woods) anchor = { x: g.W.woods.position[0], y: g.W.woods.position[1], z: g.W.woods.position[2], yaw: g.W.woods.rotY || 0 };
  anchor = anchor || { x: 0, y: 0, z: 0, yaw: 0 };
  const hide = opts.hide || [g.hero && g.hero.group, g.moose && g.moose.group, g.fourHands && g.fourHands.group];
  const toWorld = (p, yaw) => { const c = Math.cos(anchor.yaw), s = Math.sin(anchor.yaw); return { x: anchor.x + c * p[0] + s * p[2], y: anchor.y + p[1], z: anchor.z - s * p[0] + c * p[2], yaw: (yaw || 0) + anchor.yaw }; };
  // trigger.type "after_cutscene": a scene that plays straight after this one ends or is skipped (sunrise after the chase end)
  const nextId = opts.chain === false ? null : await findAfterCutscene(id);
  if (nextId) preloadCutscene(nextId);
  const res = await play(id, { env, holdBlack: !!nextId, adapter: { world: opts.world ? () => opts.world : undefined, anchor: () => anchor, hideWhilePlaying: () => hide, cameraFloor: opts.groundAt || null, groundCarY: typeof opts.groundCarY === 'function' ? opts.groundCarY : null, groundCharY: typeof opts.groundCharY === 'function' ? opts.groundCharY : null, adopt: opts.adopt || null, opts, end() {} } });
  const oe = res.onEnd || {};
  if (oe.player && oe.player.pos) res.player = toWorld(oe.player.pos, oe.player.yaw);
  if (oe.bus && oe.bus.pos) res.bus = { actor: oe.bus.actor, rot: oe.bus.rot || [0, 0, 0], model: oe.bus.model, ...toWorld(oe.bus.pos, oe.bus.yaw) };
  res.anchor = anchor;
  res.enemies = (oe.enemies || []).map((e) => ({ actor: e.actor, ...toWorld(e.pos, e.yaw) }));
  res.npcs = (oe.npcs || []).filter((n) => n.pos).map((n) => ({ actor: n.actor, pose: n.pose, ...toWorld(n.pos, n.yaw) }));
  if (nextId) res.next = nextId;
  if (onDone) { try { onDone(res); } catch (e) { console.error(e); } }
  if (!nextId) return res;
  try { return await playCutscene(nextId, onDone, opts); }
  catch (e) { const U = overlay(); U.fade.style.opacity = '0'; U.root.classList.remove('on'); throw e; }
}
async function findAfterCutscene(id) {
  const lv = id.split('_')[0] + '_';
  for (const cid of CUTSCENE_IDS) {
    if (cid === id || !cid.startsWith(lv)) continue;
    try { const c = await loadJson(cid); if (c.trigger && c.trigger.type === 'after_cutscene' && c.trigger.after === id) return cid; } catch (e) { /* not there */ }
  }
  return null;
}
