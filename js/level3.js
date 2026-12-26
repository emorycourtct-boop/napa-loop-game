// Final Level (index.html?level=3): Mission 4 "It's My Day" at Shelly's new Larino Loop house, then the End Credits.
// Stage 1: opening exchange with Gavin on the couch. Stage 2: tour both floors + the lanai and place the 5 Maine tokens (0/5).
// Stage 3: talk to Gavin -> ending (the Cutscene Director's final_level_ending file if it has landed, else the in-engine version) -> credits.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { gltfLoader } from './gltf.js';
import { Input } from './input.js';
import { Character } from './character.js';
import { Sfx } from './fx.js';
import { enhanceWorldMaterials, attachContactShadow } from './pbr.js';
import { applyRendererPolish } from './polish.js';
import { LINES, makeIdleChatter } from './lines.js';
import { Walk } from './l3walk.js';
import { playCredits } from './l3credits.js';
import { playCutscene } from './cutscene.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const M = 'models/l3/';
const L3 = { ...CONFIG, CHARACTER_MODEL: 'models/l1/shelly_web.glb', CHARACTER_HEIGHT: 1.815, CHARACTER_FORWARD_YAW: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const style = document.createElement('style');
style.textContent = [
  'body.level3 #hint, body.level3 #titleCard, body.level3 #objBtn, body.level3 #objPanel, body.level3 #btnPick, body.level3 #btnAttack, body.level3 #divePad, body.level3 #air, body.level3 #gearIcon, body.level3 #weaponName, body.level3 #armorPips, body.level3 #btnReset, body.level3 #minimap, body.level3 #health, body.level3 #speed, body.level3 #phealth, body.level3 .modeLinks { display: none !important; }',
  'body.level3 #objective { display: block; max-width: 56vw; top: calc(max(10px, env(safe-area-inset-top)) + 58px); }',
  'body.level3 #subtitle { bottom: auto; top: calc(max(8px, env(safe-area-inset-top)) + 150px); max-width: 84vw; pointer-events: none; }',
  'body.level3.foot #btnSprint { display: block; }',
  'body.level3.foot #btnAction.show { display: block; }',
  '#tapStart { display: none; margin: 16px auto 0; font: inherit; font-weight: 900; font-size: 20px; padding: 12px 26px; border-radius: 14px; border: 0; background: #f0a014; color: #111; }',
  '#tapStart.show { display: inline-block; }',
  '#l3Tokens { position: fixed; top: calc(max(10px, env(safe-area-inset-top)) + 6px); left: 50%; transform: translateX(-50%); z-index: 4; padding: 6px 14px; border-radius: 14px; background: rgba(0,0,0,.55); border: 2px solid rgba(255,211,106,.8); font-weight: 900; letter-spacing: 1px; font-size: 15px; white-space: nowrap; display: none; pointer-events: none; }',
  '#l3Tokens.on { display: block; }',
  '#l3Tokens b { color: #ffd36a; font-size: 18px; }',
  '#l3Arrow { position: fixed; top: calc(max(10px, env(safe-area-inset-top)) + 50px); left: 50%; width: 46px; height: 46px; margin-left: -23px; z-index: 4; display: none; pointer-events: none; text-align: center; }',
  '#l3Arrow.on { display: block; }',
  '#l3Arrow i { display: block; width: 0; height: 0; margin: 0 auto; border-left: 14px solid transparent; border-right: 14px solid transparent; border-bottom: 30px solid #ffd36a; filter: drop-shadow(0 2px 3px #000); }',
  '#l3Arrow span { position: absolute; left: 0; right: 0; bottom: -17px; font-size: 12px; font-weight: 800; text-shadow: 0 1px 3px #000; }',
  '#l3Fade { position: fixed; inset: 0; background: #000; opacity: 0; transition: opacity .45s; z-index: 30; pointer-events: none; }',
  '#l3Fade.on { opacity: 1; }',
  'body.level3.cine #btnAction, body.level3.cine #joyZone, body.level3.cine #l3Arrow, body.level3.cine #btnSprint, body.level3.cine #l3Tokens, body.level3.cine #objective { visibility: hidden; }',
].join('\n');
document.head.appendChild(style);

const TOKENS = [
  { id: 'vhs', name: "CHUCK'S VHS", short: 'VHS TAPE', file: 'chuck_vhs_tumbledown_web.glb', scale: 0.95, off: [0, 0, 0], yaw: -Math.PI / 2, pos: [-0.005, 0.7, -19.45], from: [-0.7, 0.05, -19.45], placed: 'CHUCK\'S "TUMBLEDOWN" VHS PLACED', where: 'the TV armoire' },
  { id: 'pad', name: "MARY'S ORDER PAD", short: 'ORDER PAD', file: 'mary_order_pad_web.glb', scale: 1.0, off: [-0.014, 0, -0.012], yaw: 0, pos: [3.3, 0.97, -22.86], from: [3.3, 0.05, -21.9], placed: "MARY'S ORDER PAD PLACED", where: 'the kitchen counter' },
  { id: 'nozzle', name: "JIM'S BRASS NOZZLE", short: 'HOSE NOZZLE', file: 'coiled_hose_token_web.glb', scale: 0.4, off: [0, 0.0122, 0], yaw: 0.6, pos: [-1.55, 0.51, -28.0], from: [-1.55, 0.03, -27.0], placed: "JIM'S BRASS NOZZLE PLACED", where: 'the lanai, between the chairs' },
  { id: 'bonbon', name: "MORT'S BON BON", short: 'BON BON', file: 'mort_bon_bon_web.glb', scale: 2.25, off: [0, 0, 0], yaw: 0, pos: [-3.45, 4.2, -14.3], from: [-2.9, 3.3, -14.3], placed: "MORT'S BON BON PLACED", where: 'the master bath vanity upstairs' },
  { id: 'dauber', name: "DOM'S BINGO DAUBER", short: 'BINGO DAUBER', file: 'dom_bingo_dauber_web.glb', scale: 1.0, off: [0, 0, 0], yaw: 0, pos: [-3.49, 3.9, -25.9], from: [-2.8, 3.3, -25.95], placed: "DOM'S BINGO DAUBER PLACED", where: 'the upstairs bedroom nightstand' },
];
// [model, x, z, yaw, scale]: front yard (z -10..0), both side yards (windows), and out back past the screened lanai (z < -31)
const DRESS = [
  ['palmT', -5.2, -4.5, 0.4, 1], ['palmT', 8.6, -5.5, 2.2, 1.05], ['palmC', 10.5, -12.5, 0.8, 1], ['palmC', -5.6, -9.5, 3.9, 1],
  ['palmT', 8.2, -19.5, 1.3, 1], ['palmT', -5.4, -18.5, 3.0, 0.95], ['palmC', 8.5, -25.5, 2.0, 0.9], ['palmT', -5.6, -24.2, 5.1, 1],
  ['palmT', 6.8, -35.5, 0.7, 1.1], ['palmT', -5.4, -34.5, 4.1, 1], ['palmC', 1.2, -38.5, 2.6, 1], ['palmC', 8.6, -31.5, 1.5, 0.9],
  ['shrubG', -4.3, -10.0, 0, 1], ['shrubG', -0.9, -9.9, 1.1, 0.85], ['shrubG', 5.3, -10.0, 2.0, 1], ['shrubG', 6.9, -10.2, 0.4, 0.9], ['shrubG', -4.2, -17.0, 0.7, 0.9], ['shrubG', 5.4, -18.5, 2.5, 0.9],
  ['mailG', -2.4, -1.4, 0, 1],
];
const STAIR_BOTTOM = [-1.36, -12.9], STAIR_TOP = [-1.36, -16.6];
const SPAWN = { x: -0.95, y: 0.05, z: -19.95, yaw: -0.8707 };
const GAVIN = { x: -2.6, y: 0.05, z: -18.56, yaw: Math.PI };
const WALKOUT = [[-2.6, -18.56], [-2.6, -19.45], [-2.5, -20.35], [-1.55, -20.25], [-1.4, -17.75], [-2.4, -16.6], [-2.4, -13.2], [-2.4, -12.5], [-2.4, -11.2], [-2.4, -9.5]];
const DESTINY = { start: [2.8, -20.6], yaw: -1.7578, path: [[0.4, -20.75], [-0.4, -21.3], [-0.9, -21.3]], endYaw: -0.037 };

async function main() {
  document.body.classList.add('level3', 'foot');
  const setLoad = (f, t) => { $('barFill').style.width = Math.round(f * 100) + '%'; if (t) $('loadText').textContent = t; };
  $('loadTitle').textContent = 'Level 3: It\'s My Day';
  setLoad(0.02, 'Opening the new house');
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.MAX_PIXEL_RATIO));
  const SKY = 0xf2e4ce;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 42, 180);
  applyRendererPolish(renderer, scene, 'level3');
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8f8576, 1.9));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.5); sun.position.set(-30, 60, 10); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  const resize = () => { renderer.setSize(window.innerWidth, window.innerHeight, false); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); };
  window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200)); resize();

  const input = new Input();
  const sfx = new Sfx();
  input.onFirstInput = () => sfx.unlock();
  let toastTimer = 0;
  const toast = (text, ms = 2200) => { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms); };
  const setObjective = (t) => { const o = $('objective'); o.textContent = t; o.classList.toggle('show', !!t); };

  // ---------- load everything ----------
  const fade = document.createElement('div'); fade.id = 'l3Fade'; document.body.appendChild(fade);
  const tk = document.createElement('div'); tk.id = 'l3Tokens'; document.body.appendChild(tk);
  const ar = document.createElement('div'); ar.id = 'l3Arrow'; ar.innerHTML = '<i></i><span></span>'; document.body.appendChild(ar);
  const hooks = await fetch('data/l3/hooks.json').then((r) => r.json());
  const [walkMeta, walkBuf, anchors] = await Promise.all([
    fetch('data/l3/l3_walk.json').then((r) => r.json()),
    fetch('data/l3/l3_walk.bin').then((r) => r.arrayBuffer()),
    fetch('data/l3/final_level_anchors.json').then((r) => r.json()),
  ]);
  const walk = new Walk(walkMeta, walkBuf);
  // spots and stand points come straight from the Forge's anchors file (real geometry, no hide workarounds)
  TOKENS.forEach((t, i) => { const a = anchors.maine_tokens[i]; if (a) { t.pos = a.position; t.from = a.interact_from; } });
  { const dk = anchors.destiny_kitchen_walkout; DESTINY.start = [dk.start.position[0], dk.start.position[2]]; DESTINY.yaw = dk.start.yaw_rad; DESTINY.path = dk.waypoints.map((w) => [w[0], w[2]]).concat([[dk.stop.position[0], dk.stop.position[2]]]); DESTINY.endYaw = dk.stop.yaw_rad;
    const ex = anchors.gavin_couch_sit.stand_up_exit.waypoints.map((w) => [w[0], w[2]]); WALKOUT.length = 0; WALKOUT.push([GAVIN.x, GAVIN.z], ...ex, [-2.4, -11.2], [-2.4, -9.5]); }
  const manifest = new Set(await fetch('audio/voice/manifest.json').then((r) => r.json()));
  setLoad(0.08, 'Moving the furniture');
  const loader = gltfLoader();
  const glb = (name) => loader.loadAsync(name.includes('/') ? name : M + name);
  let loaded = 0; const total = 14;
  const track = (p, what) => p.then((v) => { loaded++; setLoad(0.08 + 0.8 * loaded / total, what); return v; });
  const hero = new Character(L3);
  const optional = hooks.optional || {};
  const [interior, exterior, gavinG, destinyG, phoneG, markerG, grillG, chairG, ...tokG] = await Promise.all([
    track(glb('larino_interior_web.glb'), 'Furnishing the living room'),
    track(glb('larino_exterior_web.glb'), 'Landscaping'),
    track(glb('gavin_web.glb'), 'Waking Gavin up'),
    track(glb('destiny_web.glb'), 'Getting Chastity dressed'),
    track(glb('models/l1/gavin_phone_web.glb'), 'Charging his phone'),
    track(glb('token_spot_marker_web.glb'), 'Marking the spots'),
    track(glb('lanai_grill_web.glb'), 'Lighting the grill'),
    track(glb('adirondack_chair_web.glb'), 'Setting out the chairs'),
    ...TOKENS.map((t) => track(glb(t.file), 'Unpacking the tokens')),
  ]);
  const [palmT, palmC, shrubG, mailG] = await Promise.all(['fl_palm_tall_web.glb', 'fl_palm_cluster_web.glb', 'fl_manicured_shrub_web.glb', 'fl_mailbox_web.glb'].map((n) => glb(n)));
  await track(hero.load(), 'Shelly arrives');

  enhanceWorldMaterials(interior.scene, { forceKind: 'wood' });
  enhanceWorldMaterials(exterior.scene, { defaultGround: 'grass' });
  scene.add(exterior.scene, interior.scene);
  attachContactShadow(hero.group, 0.46, 0.46, 0.025, 0.42);
  hero.group.traverse((o) => { o.frustumCulled = false; });
  scene.add(hero.group);

  // ---------- Florida exterior dress: palms around the lanai, side windows and front yard, shrubs, mailbox ----------
  const dressSrc = { palmT, palmC, shrubG, mailG };
  for (const d of DRESS) { const o = dressSrc[d[0]].scene.clone(true); o.position.set(d[1], 0, d[2]); o.rotation.y = d[3] || 0; o.scale.setScalar(d[4] || 1); scene.add(o); }

  // ---------- lanai: two Adirondack chairs, the side table and the grill ----------
  const lanai = anchors.lanai_layout;
  for (const c of lanai.chairs) { const ch = chairG.scene.clone(true); ch.position.set(...c.position); ch.rotation.y = c.yaw_rad; scene.add(ch); }
  const grillRoot = grillG.scene.clone(true);
  const table = grillRoot.getObjectByName('patio_side_table');
  if (table) { table.parent.remove(table); table.position.set(lanai.side_table.position[0], lanai.side_table.position[1], lanai.side_table.position[2]); table.rotation.set(0, 0, 0); scene.add(table); }
  const gp = lanai.grill.suggested_position; grillRoot.position.set(gp[0] + 0.39, gp[1], gp[2]); grillRoot.rotation.y = 0; scene.add(grillRoot);

  // ---------- Gavin (sits on the couch with his phone) and Destiny (waits in the kitchen) ----------
  const makeActor = (g, x, z, yaw) => {
    const root = new THREE.Group(); root.add(g.scene); root.position.set(x, 0.05, z); root.rotation.y = yaw; g.scene.traverse((o) => { o.frustumCulled = false; });
    const mixer = new THREE.AnimationMixer(g.scene); const clips = {}; for (const c of g.animations) clips[c.name] = mixer.clipAction(c);
    scene.add(root); return { root, mixer, clips, cur: null, x, z, yaw, y: 0.05, path: null };
  };
  const play = (a, name, fade = 0.25) => { const n = a.clips[name]; if (!n || a.cur === n) return; n.reset().fadeIn(fade).play(); if (a.cur) a.cur.fadeOut(fade); a.cur = n; };
  const gavin = makeActor(gavinG, GAVIN.x, GAVIN.z, GAVIN.yaw); attachContactShadow(gavin.root, 0.48, 0.48, 0.025, 0.36); play(gavin, 'sit_couch', 0);
  const phone = phoneG.scene; phone.traverse((o) => { o.frustumCulled = false; }); gavin.root.add(phone);
  const destiny = makeActor(destinyG, DESTINY.start[0], DESTINY.start[1], DESTINY.yaw); attachContactShadow(destiny.root, 0.45, 0.45, 0.025, 0.38); play(destiny, 'idle', 0); destiny.root.visible = false;
  gavin.mixer.update(0.01); destiny.mixer.update(0.01);

  // ---------- token markers (glowing ring + a gold light beam) ----------
  const markers = [];
  const beamGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.1, 10, 1, true);
  TOKENS.forEach((t, i) => {
    const g = new THREE.Group(); const m = markerG.scene.clone(true); g.add(m);
    const halo = m.getObjectByName('shimmer_halo');
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.y = 0.55; g.add(beam);
    g.position.set(t.pos[0], t.pos[1] + 0.005, t.pos[2]); scene.add(g); markers.push({ g, m, beam, t, halo });
    t.index = i; t.done = false; t.model = tokG[i].scene.clone(true); t.model.visible = false; scene.add(t.model);
    t.model.scale.setScalar(t.scale); t.model.rotation.y = t.yaw;
    t.model.position.set(t.pos[0] + t.off[0], t.pos[1] + t.off[1], t.pos[2] + t.off[2]);
    t.model.traverse((o) => { if (o.name === 'pickup_glow' || o.name === 'token_pickup') o.visible = false; });
  });

  // ---------- camera blockers (walls, floors, ceilings) so the camera never ends up inside a wall ----------
  const blockers = ['int_static_walls', 'int_static_floors', 'int_static_ceilings'].map((n) => interior.scene.getObjectByName(n)).filter(Boolean);
  const cineBlockers = ['int_static_walls', 'int_static_floors', 'int_static_ceilings'].map((n) => interior.scene.getObjectByName(n)).filter(Boolean);
  const ray = new THREE.Raycaster();
  const UP = new THREE.Vector3(0, 1, 0);
  const doorPivot = exterior.scene.getObjectByName('front_door_20552_pivot');
  // the ending cutscene hides these five while it plays (the game shows them the rest of the time)
  const cutsceneHide = ['int_kitchen_coffee_maker', 'int_kitchen_toaster', 'int_living_sofa_throw', 'int_living_sofa_pillow_04', 'int_living_sofa_pillow_05'].map((n) => interior.scene.getObjectByName(n)).filter(Boolean);
  // The master bedroom door is part of the house model (closed pose = rest pose). The game keeps it swung open so the walk grid matches what you see;
  // the ending cutscene (v2, bedroom) animates this same node, so it is put back to the closed pose right before the cutscene starts.
  const masterDoor = interior.scene.getObjectByName('int_master_door_pivot');
  if (masterDoor) masterDoor.rotation.y = -1.72;

  // ---------- state ----------
  const P = { x: SPAWN.x, y: SPAWN.y, z: SPAWN.z, gy: SPAWN.y };
  let visY = SPAWN.y;
  hero.x = P.x; hero.z = P.z; hero.yaw = SPAWN.yaw;
  let camYaw = SPAWN.yaw, camPitch = 0.22, camDist = 2.6;
  let stage = 'loading';   // loading | intro | tokens | finale | credits
  let locked = true, started = false, cine = null, forced = null, finaleKind = '', creditsRef = null;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const sprint = { on: false };
  const sb = $('btnSprint'); if (sb) { const on = (v) => { sprint.on = v; sb.classList.toggle('on', v); }; sb.addEventListener('pointerdown', (e) => { e.preventDefault(); on(true); }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) sb.addEventListener(ev, () => on(false)); }
  const placedCount = () => TOKENS.filter((t) => t.done).length;
  const log = [];


  // ---------- Final Level background music (Lenny's final_level_bgm.mp3) ----------
  // Quiet bed under the whole Final Level: no loop, ends when the track ends or the moment the End Credits start (whichever is first).
  // preload 'none' + created only when the level starts, so it never adds to the page's first load. Locked off for good once the credits begin.
  const BGM_VOL = 0.19, BGM_DUCK = 0.10;
  const bgm = { el: null, wanted: false, locked: false, ended: false, armed: false, ducked: false, volTimer: 0 };
  const bgmGesture = () => { if (bgm.wanted && !bgm.locked && !bgm.ended) bgmPlay(); };
  const BGM_EVS = ['pointerdown', 'touchstart', 'touchend', 'keydown'];
  function bgmArm() { if (bgm.armed) return; bgm.armed = true; for (const ev of BGM_EVS) window.addEventListener(ev, bgmGesture, { passive: true, capture: true }); }
  function bgmDisarm() { if (!bgm.armed) return; bgm.armed = false; for (const ev of BGM_EVS) window.removeEventListener(ev, bgmGesture, { capture: true }); }
  function bgmSpeaking() {
    if (voiceAudio && !voiceAudio.paused && !voiceAudio.ended) return true;
    const cs = $('csSub'); if (cs && cs.textContent.trim() && cs.offsetParent !== null && getComputedStyle(cs).visibility !== 'hidden' && +getComputedStyle(cs).opacity > 0.05) return true;
    return false;
  }
  function bgmTargetVol() { return bgmSpeaking() ? BGM_DUCK : BGM_VOL; }
  function bgmTickVol() {   // gentle glide between full bed volume and the ducked level while someone is talking
    const a = bgm.el; if (!a) return; const t = bgmTargetVol();
    if (Math.abs(a.volume - t) < 0.006) { a.volume = t; return; }
    a.volume = Math.max(0, Math.min(1, a.volume + (t > a.volume ? 0.012 : -0.018)));
  }
  function bgmPlay() {
    if (!bgm.wanted || bgm.locked || bgm.ended || stage === 'credits' || !sfx.on) return;
    const a = bgm.el; if (!a) return;
    a.muted = false;
    let pr; try { pr = a.play(); } catch (e) { pr = null; }
    if (pr && pr.then) pr.then(() => { bgmDisarm(); }).catch(() => { if (bgm.wanted && !bgm.locked && !bgm.ended && stage !== 'credits') bgmArm(); });   // autoplay blocked: start on the next tap
  }
  function bgmStart() {
    if (bgm.locked || bgm.ended || stage === 'credits') return;
    if (!bgm.el) {
      const a = new Audio(); a.preload = 'none'; a.loop = false; a.src = 'audio/music/final_level_bgm.mp3'; a.volume = BGM_VOL;
      a.addEventListener('ended', () => { bgm.ended = true; bgmDisarm(); });
      bgm.el = a; bgm.volTimer = setInterval(bgmTickVol, 50);
    }
    bgm.wanted = true;
    bgmPlay();
  }
  function bgmSetMuted(m) {
    if (bgm.locked || !bgm.el) return;
    if (m) { try { bgm.el.muted = true; bgm.el.pause(); } catch (e) {} bgmDisarm(); }
    else if (!bgm.ended && stage !== 'credits') { bgm.el.muted = false; bgmPlay(); }
  }
  function bgmStop(lock) {   // pause + rewind + drop the retry listeners; lock = never start again (credits / exit)
    if (lock) bgm.locked = true;
    bgm.wanted = false; bgmDisarm();
    clearInterval(bgm.volTimer); bgm.volTimer = 0;
    if (bgm.el) { try { bgm.el.pause(); bgm.el.currentTime = 0; } catch (e) {} }
  }
  const bgmVis = () => { if (document.hidden) { if (bgm.el && !bgm.el.paused) bgm.el.pause(); } else if (bgm.wanted && !bgm.locked) bgmPlay(); };
  document.addEventListener('visibilitychange', bgmVis);
  addEventListener('pagehide', () => bgmStop(true));

  // ---------- words ----------
  let voiceAudio = null;
  const idleChatter = makeIdleChatter((k) => speak(k));
  async function speak(key) {
    const L = LINES[key]; if (!L) return;
    const el = $('subtitle'); el.innerHTML = '<b>' + L.speaker + ':</b> ' + L.text; el.dataset.key = key; el.classList.add('show'); log.push(key);
    const words = L.text.split(' ').length; const textMs = Math.max(1800, words * 380 + 600);
    let audioMs = 0;
    if (sfx.on && L.file && manifest.has(L.file)) {
      await new Promise((resolve) => {
        const a = new Audio(L.file); voiceAudio = a; let finished = false;
        const done = () => { if (!finished) { finished = true; resolve(); } };
        a.addEventListener('ended', done); a.addEventListener('error', done);
        a.play().then(() => { audioMs = 1; setTimeout(done, 25000); }).catch(() => { setTimeout(done, textMs); });
      });
    } else await sleep(textMs);
    await sleep(350);
    if (el.dataset.key === key) el.classList.remove('show');
  }

  // ---------- Walking Shelly around ----------
  function moveHero(dt, mv) {
    const run = sprint.on;
    let want = 0, dx = 0, dz = 0;
    if (mv.len > 0.08) {
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
      dx = fx * mv.y + rx * mv.x; dz = fz * mv.y + rz * mv.x; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      want = (run ? 4.4 : 2.5) * Math.max(0.45, Math.min(1, mv.len / 0.7));
      const ty = Math.atan2(dx, dz); let d = ty - hero.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); hero.yaw += d * Math.min(1, 12 * dt);
    }
    hero.speed += (want - hero.speed) * Math.min(1, 10 * dt);
    const dist = hero.speed * dt;
    if (dist > 1e-5 && want > 0) {
      const steps = Math.max(1, Math.ceil(dist / 0.05)), sx = dx * dist / steps, sz = dz * dist / steps;
      for (let i = 0; i < steps; i++) { if (walk.move(P, sx, sz)) P.y = P.gy; else break; }
    }
    hero.x = P.x; hero.z = P.z;
    visY += (P.y - visY) * Math.min(1, 16 * dt);
  }
  function animateHero(dt) {
    hero.t += dt; hero.phase += hero.speed * 2.7 * dt; hero.amount += (Math.min(1, hero.speed / 2.5) - hero.amount) * Math.min(1, 10 * dt);
    hero.sync(); hero.group.position.y = visY;
  }
  function placeHero(x, y, z, yaw) { P.x = x; P.y = y; P.z = z; P.gy = y; visY = y; hero.x = x; hero.z = z; hero.yaw = yaw; hero.speed = 0; hero.amount = 0; }

  // ---------- NPC walking ----------
  function walkActor(a, pts, speed, clip = 'walk', yawEnd = null) {
    return new Promise((resolve) => { play(a, clip); a.path = { pts: pts.map((p) => [p[0], p[1]]), i: 0, speed, resolve, yawEnd }; });
  }
  function updateActor(a, dt) {
    a.mixer.update(dt);
    if (!a.path) return;
    const p = a.path, t = p.pts[p.i]; const dx = t[0] - a.root.position.x, dz = t[1] - a.root.position.z, d = Math.hypot(dx, dz);
    const stepD = p.speed * dt;
    if (d <= stepD) { a.root.position.x = t[0]; a.root.position.z = t[1]; p.i++; if (p.i >= p.pts.length) { const r = p.resolve; const ye = p.yawEnd; a.path = null; if (ye !== null) a.root.rotation.y = ye; r(); } }
    else { a.root.position.x += dx / d * stepD; a.root.position.z += dz / d * stepD; const ty = Math.atan2(dx, dz); let dy = ty - a.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.root.rotation.y += dy * Math.min(1, 9 * dt); }
  }
  const turnTo = (obj, x, z) => { obj.yaw = Math.atan2(x - obj.x, z - obj.z); };

  // ---------- actions near things ----------
  const heroNear = (x, y, z, r) => Math.hypot(P.x - x, P.z - z) < r && Math.abs(P.y - y) < 1.7;
  function currentAction() {
    if (locked || stage === 'loading' || stage === 'credits') return null;
    if (stage === 'tokens') {
      for (const t of TOKENS) if (!t.done && heroNear(t.pos[0], t.pos[1] - 0.9, t.pos[2], 1.5)) return { label: 'PLACE ' + t.short, run: () => placeToken(t) };
    }
    if (stage === 'finale' && heroNear(GAVIN.x, GAVIN.y, GAVIN.z, 2.4)) return { label: 'TALK TO GAVIN', run: () => startFinale() };
    return null;
  }
  function doAction() { const a = currentAction(); if (a) a.run(); }
  input.onAction = doAction;
  $('btnAction').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.unlock(); doAction(); });

  const pops = [];
  function placeToken(t) {
    if (t.done) return; t.done = true; t.model.visible = true; const s = t.scale; t.model.scale.setScalar(0.01);
    pops.push({ t, age: 0, s });
    const mk = markers[t.index]; mk.fade = 0;
    sfx.unlock(); if (sfx.ctx) { sfx._ting(1100, 0.35); setTimeout(() => sfx._ting(1650, 0.3), 120); }
    updateTokenHud(); toast(t.placed, 2400);
    const n = placedCount();
    if (n === TOKENS.length) { stage = 'finale'; setObjective('All 5 tokens are placed. Go talk to Gavin on the couch.'); toast('ALL 5 TOKENS PLACED!', 3000); }
    else setObjective(nextObjectiveText());
  }
  function nextTarget() {
    if (stage === 'finale') return { x: GAVIN.x, z: GAVIN.z, y: 0.05, label: 'GAVIN' };
    let best = null, bd = 1e9;
    for (const t of TOKENS) { if (t.done) continue; const d = Math.hypot(t.from[0] - P.x, t.from[2] - P.z) + Math.abs(t.from[1] - P.y) * 4; if (d < bd) { bd = d; best = t; } }
    if (!best) return null;
    const upTarget = best.from[1] > 2, upNow = P.y > 2.2;
    if (upTarget && !upNow) { const nearTop = false; return { x: STAIR_BOTTOM[0], z: STAIR_BOTTOM[1], y: 0, label: 'STAIRS', token: best }; }
    return { x: best.from[0], z: best.from[2], y: best.from[1], label: best.short, token: best };
  }
  function nextObjectiveText() {
    const t = nextTarget(); const left = TOKENS.length - placedCount(); if (!t || !t.token) return '';
    return 'Place the ' + (t.token.id === 'vhs' ? 'VHS tape' : t.token.short.toLowerCase()) + ' at ' + t.token.where + ' (' + left + ' to go)';
  }
  function updateTokenHud() { $('l3Tokens').innerHTML = 'MAINE TOKENS <b>' + placedCount() + '/' + TOKENS.length + '</b>'; }

  // ---------- Stage 1: opening exchange ----------
  async function runIntro() {
    stage = 'intro'; locked = true; setObjective('');
    setCine(WIDE.pos, WIDE.look); camPos.copy(cine.pos); camLook.copy(cine.look); cine.snap = true;
    await sleep(900);
    await speak('gavin_end_01'); await sleep(200);
    await speak('shelly_end_01'); await sleep(200);
    await speak('gavin_end_02'); await sleep(250);
    cine = null; document.body.classList.remove('cine'); camera.userData.d = camDist;
    stage = 'tokens'; locked = false;
    $('l3Tokens').classList.add('on'); updateTokenHud();
    toast('PLACE SHELLY\'S 5 MAINE TOKENS', 3000);
    setObjective(nextObjectiveText());
  }

  // ---------- Stage 3: the ending ----------
  async function fadeTo(on) { fade.classList.toggle('on', on); await sleep(520); }
  function setCine(pos, look, fov = 58) { cine = { pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...look), fov, follow: null }; document.body.classList.add('cine'); }
  const WIDE = { pos: [0.6, 1.7, -22.0], look: [-2.4, 1.0, -18.7] };
  async function startFinale() {
    if (locked) return; locked = true; stage = 'ending'; input.clearDriving(); setObjective('');
    await fadeTo(true);
    placeHero(SPAWN.x, SPAWN.y, SPAWN.z, SPAWN.yaw); camYaw = SPAWN.yaw;
    if (hooks.finalLevelEnding) { await playEndingCutscene(); }
    else await inEngineEnding();
    await endGame();
  }
  async function playEndingCutscene() {
    finaleKind = 'cutscene';
    // the cutscene brings its own Shelly, Gavin, Destiny and hinged front door; the game's copies are hidden while it plays
    const hide = [hero.group, gavin.root, destiny.root, doorPivot, ...cutsceneHide].filter(Boolean);
    if (masterDoor) masterDoor.rotation.set(0, 0, 0);   // closed: the cutscene's door keys start from this pose
    fade.classList.remove('on');
    await new Promise((resolve) => {
      const done = () => { fade.style.transition = 'none'; fade.classList.add('on'); void fade.offsetWidth; fade.style.transition = ''; resolve(); };   // black behind the credits so the house never flashes
      playCutscene('final_level_ending', done, { anchor: { x: 0, y: 0, z: 0, yaw: 0 }, hide, world: interior.scene, scene, camera, renderer, chain: false })
        .catch((err) => { console.warn('ending cutscene failed', err); done(); });
    });
  }
  async function inEngineEnding() {
    finaleKind = 'in-engine';
    setCine(WIDE.pos, WIDE.look); camPos.copy(cine.pos); camLook.copy(cine.look); cine.snap = true;
    await sleep(250); fade.classList.remove('on'); await sleep(450);
    // Gavin looks up from the phone and sees the new house
    phone.visible = false;
    await speak('gavin_end_03');
    // Destiny walks out of the kitchen
    destiny.root.visible = true; destiny.root.position.set(DESTINY.start[0], 0.05, DESTINY.start[1]); destiny.root.rotation.y = DESTINY.yaw;
    const dwalk = walkActor(destiny, DESTINY.path, 1.35, 'walk', DESTINY.endYaw).then(() => play(destiny, 'idle'));
    await sleep(900); turnTo(hero, destiny.root.position.x, destiny.root.position.z);
    await dwalk; turnTo(hero, destiny.root.position.x, destiny.root.position.z);
    await sleep(250);
    await speak('shelly_end_destiny_fine'); await sleep(150);
    await speak('destiny_end_01'); await sleep(150);
    await speak('destiny_end_02'); await sleep(150);
    await speak('shelly_end_02'); await sleep(350);
    // Gavin gets up and walks out the front door
    play(gavin, 'walk', 0.35); phone.visible = false;
    const dp = (doorPivot ? 1 : 0);
    const walkP = walkActor(gavin, WALKOUT.slice(1), 1.7, 'walk');
    cine.follow = gavin.root;
    const openDoor = (async () => { while (gavin.path && gavin.path.i < 6) await sleep(100); await tweenDoor(-1.7, 0.6); })();
    await walkP; gavin.root.visible = false; gavin.path = null;
    setCine([-2.4, 1.7, -15.3], [-2.4, 1.2, -12.1]); cine.follow = null;
    await sleep(400);
    await speak('shelly_cp_close_door');
    await tweenDoor(0, 0.5); if (sfx.ctx) sfx.crash(0.5);
    await sleep(900);
    await fadeTo(true);
  }
  function tweenDoor(to, secs) {
    return new Promise((resolve) => {
      if (!doorPivot) return resolve();
      const from = doorPivot.rotation.y; const t0 = performance.now();
      const step = () => { const k = Math.min(1, (performance.now() - t0) / (secs * 1000)); doorPivot.rotation.y = from + (to - from) * k * k * (3 - 2 * k); if (k < 1) requestAnimationFrame(step); else resolve(); };
      step();
    });
  }
  async function endGame() {
    stage = 'credits'; bgmStop(true); document.body.classList.remove('cine'); cine = null; setObjective('');   // Final Level music stops (and is locked off) before the credits music is created
    for (const id of ['l3Tokens', 'l3Arrow']) $(id).classList.remove('on');
    $('subtitle').classList.remove('show');
    const sp = Number(params.get('creditsSpeed')) || 1;
    // End Credits music (Lenny's track): loaded only now, never with the page. Voice and effect audio are stopped first.
    if (voiceAudio) { try { voiceAudio.pause(); } catch (e) {} voiceAudio = null; }
    if (sfx.ctx && sfx.ctx.suspend) sfx.ctx.suspend().catch(() => {});
    creditsRef = playCredits({ musicUrl: 'audio/music/end_credits.mp3', muted: !sfx.on, speed: sp, onMuteToggle: (m) => setSound(!m) });
    await sleep(1300); fade.classList.remove('on');
  }

  // sound button (top right): one switch for voices, effects and the credits music
  function setSound(on) { sfx.on = !!on; const b = $('btnSound'); if (b) b.innerHTML = sfx.on ? '&#128266;' : '&#128263;'; if (!sfx.on && voiceAudio) { try { voiceAudio.pause(); } catch (e) {} } if (creditsRef) creditsRef.setMuted(!sfx.on); bgmSetMuted(!sfx.on); }
  { const b = $('btnSound'); if (b) b.addEventListener('click', () => { setSound(!sfx.on); if (sfx.on) sfx.unlock(); }); }

  // ---------- frame loop ----------
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), dirv = new THREE.Vector3();
  // the camera stops short of walls, furniture, floors and ceilings (walls + furniture come from the baked walk grid, which is cheap on phones)
  const gridBlocked = (x, y, z) => { const k = walk.idx(x, z); if (k < 0) return false; const bin = Math.floor(y / walkMeta.bin); return bin >= 0 && bin < 32 && ((walk.wall[k] >>> bin) & 1) === 1; };
  const sidev = new THREE.Vector3(), fromOff = new THREE.Vector3();
  function pullIn(from, to, useGrid = true, list = blockers) {
    dirv.subVectors(to, from); const len = dirv.length(); if (len < 1e-4) return len; dirv.divideScalar(len);
    let d = len;
    // Center + left/right near-plane shoulder rays so the camera never clips into a wall or corner
    sidev.set(-dirv.z, 0, dirv.x);
    const sl = sidev.length(); if (sl > 1e-4) sidev.divideScalar(sl);
    for (const off of [0, -0.18, 0.18]) {
      fromOff.copy(from).addScaledVector(sidev, off);
      ray.set(fromOff, dirv); ray.far = d + 0.35;
      const hits = ray.intersectObjects(list, true);   // blockers are Groups of wall/floor/ceiling meshes: test the children
      if (hits.length) d = Math.min(d, Math.max(0.35, hits[0].distance - 0.3));
    }
    if (useGrid) for (let s = 0.35; s < d; s += 0.06) if (gridBlocked(from.x + dirv.x * s, from.y + dirv.y * s, from.z + dirv.z * s)) { d = Math.max(0.3, s - 0.25); break; }
    return d;
  }
  let last = 0, hudT = 0;
  const actionEl = $('btnAction'), arrow = $('l3Arrow');
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; if (dt <= 0) return;
    if (started) {
      const look = input.takeLook(); if (!cine) camYaw -= look * 0.0065;
      let mv = { x: 0, y: 0, len: 0 };
      if (!locked && stage !== 'credits') mv = forced || input.move;
      moveHero(dt, mv);
      animateHero(dt);
      idleChatter.step(dt, {
        active: started && !locked && !cine && stage === 'tour',
        x: P.x, z: P.z, moving: mv.len > 0.08,
        busy: $('subtitle').classList.contains('show') || !!(voiceAudio && !voiceAudio.paused && !voiceAudio.ended),
      });
      updateActor(gavin, dt); updateActor(destiny, dt);
      // token markers
      const tt = now / 1000;
      for (const mk of markers) {
        if (mk.fade !== undefined) { mk.fade += dt * 2.5; const k = Math.max(0, 1 - mk.fade); mk.g.scale.setScalar(1 + mk.fade * 0.8); mk.beam.material.opacity = 0.28 * k; if (k <= 0) { mk.g.visible = false; } }
        if (mk.halo) { mk.halo.rotation.y = tt * 2.2; mk.halo.scale.setScalar(1.15 + 0.2 * Math.sin(tt * 3.4 + mk.t.index)); }
        mk.m.rotation.y = tt * 0.5; mk.g.position.y = mk.t.pos[1] + 0.005 + (mk.fade === undefined ? Math.sin(tt * 3 + mk.t.index) * 0.012 : 0);
        mk.beam.material.opacity = mk.fade === undefined ? 0.2 + 0.1 * Math.sin(tt * 3 + mk.t.index) : mk.beam.material.opacity;
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i]; p.age += dt; const k = Math.min(1, p.age / 0.45);
        const s = k < 1 ? p.s * (1 + 0.45 * Math.sin(k * Math.PI)) * k : p.s; p.t.model.scale.setScalar(Math.max(0.01, s));
        if (k >= 1) { p.t.model.scale.setScalar(p.s); pops.splice(i, 1); }
      }
      // camera
      if (game.debugCam) { camera.position.set(...game.debugCam.pos); camera.lookAt(...game.debugCam.look); if (game.debugCam.fov) { camera.fov = game.debugCam.fov; camera.updateProjectionMatrix(); } }
      else if (cine) {
        if (cine.follow) { const g = cine.follow.position; cine.pos.set(g.x + 1.1, 1.75, g.z - 3.1); cine.look.set(g.x, 1.15, g.z); }
        tmp.copy(cine.look);
        const s = cine.snap ? 1 : Math.min(1, 4 * dt); cine.snap = false;
        camPos.lerp(cine.pos, s); camLook.lerp(tmp, s);
        tmp2.copy(camPos); const dd = pullIn(camLook, tmp2, false, cineBlockers); dirv.subVectors(tmp2, camLook).normalize(); tmp2.copy(camLook).addScaledVector(dirv, Math.min(dd, camLook.distanceTo(camPos)));
        camera.position.copy(tmp2); camera.lookAt(camLook); if (Math.abs(camera.fov - cine.fov) > 0.1) { camera.fov = cine.fov; camera.updateProjectionMatrix(); }
      } else if (stage !== 'credits') {
        const tx = P.x, ty = visY + 1.42, tz = P.z;
        const fx = Math.sin(camYaw), fz = Math.cos(camYaw), cp = Math.cos(camPitch), sp = Math.sin(camPitch);
        tmp.set(tx, ty, tz); tmp2.set(tx - fx * camDist * cp, ty + camDist * sp, tz - fz * camDist * cp);
        const dd = pullIn(tmp, tmp2, false); const full = tmp.distanceTo(tmp2); let want = Math.min(dd, full);
        dirv.subVectors(tmp2, tmp).normalize();
        // Upstairs bedroom (and other tight wall corners): if the wall straight behind Shelly would squash the camera
        // to ~0.35 m, swing the camera around Shelly to the nearest angle that still has a readable distance and no wall clip.
        if (want < 1.5) {
          const base = dirv.clone();
          for (const deg of [20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 120, -120, 140, -140, 160, -160, 180]) {
            const a = deg * Math.PI / 180;
            const cand = base.clone().applyAxisAngle(UP, a);
            tmp2.copy(tmp).addScaledVector(cand, full);
            const cd = Math.min(pullIn(tmp, tmp2, false), full);
            if (cd >= 1.6) { dirv.copy(cand); want = cd; break; }
          }
        }
        const cur = camera.userData.d === undefined ? want : camera.userData.d; const nd = want < cur ? want : cur + (want - cur) * Math.min(1, 3 * dt); camera.userData.d = nd;
        camera.position.copy(tmp).addScaledVector(dirv, nd); camera.lookAt(tx, ty - 0.05, tz); hero.group.visible = nd > 0.9;
        const wantFov = (sprint.on && mv.len > 0.2) ? 65.5 : 62;
        if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov += (wantFov - camera.fov) * (1 - Math.exp(-4.5 * dt)); camera.updateProjectionMatrix(); }
      }
      // HUD
      hudT += dt;
      if (hudT > 0.1) {
        hudT = 0; const a = currentAction();
        actionEl.classList.toggle('show', !!a); if (a && actionEl.textContent !== a.label) actionEl.textContent = a.label;
        const tg = (!locked && !cine && (stage === 'tokens' || stage === 'finale')) ? nextTarget() : null;
        if (tg && !a) {
          const ang = Math.atan2(tg.x - P.x, tg.z - P.z) - camYaw; const dist = Math.hypot(tg.x - P.x, tg.z - P.z);
          arrow.classList.add('on');
          arrow.firstElementChild.style.transform = 'rotate(' + Math.round((-ang * 180 / Math.PI)) + 'deg)';
          arrow.lastElementChild.textContent = tg.label + ' ' + dist.toFixed(0) + 'm';
        } else arrow.classList.remove('on');
      }
    }
    if (stage !== 'credits') renderer.render(scene, camera);   // the credits cover the whole screen: skip the 3D draw so the reel keeps exact time on phones
  }

  // ---------- test hook ----------
  const game = {
    level: 'level-3', scene, camera, renderer, hero, THREE,
    idleChatter: () => idleChatter.state(),
    state: () => ({ stage, locked, started, tokens: placedCount(), done: TOKENS.map((t) => t.done), pos: [+P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2)], yaw: +hero.yaw.toFixed(2), camYaw: +camYaw.toFixed(2), action: (currentAction() || {}).label || null, subtitle: $('subtitle').dataset.key || '', lines: log.slice(), finale: finaleKind, objective: $('objective').textContent, arrow: arrow.classList.contains('on') ? arrow.lastElementChild.textContent : null, door: doorPivot ? +doorPivot.rotation.y.toFixed(2) : null, gavin: [+gavin.root.position.x.toFixed(2), +gavin.root.position.z.toFixed(2), gavin.root.visible], destiny: [+destiny.root.position.x.toFixed(2), +destiny.root.position.z.toFixed(2), destiny.root.visible], credits: creditsRef ? creditsRef.state() : null, bgm: bgm.el ? { src: bgm.el.src.split('/').slice(-2).join('/'), paused: bgm.el.paused, currentTime: +bgm.el.currentTime.toFixed(2), loop: bgm.el.loop, muted: bgm.el.muted, volume: +bgm.el.volume.toFixed(3), ended: bgm.el.ended, locked: bgm.locked, pendingGesture: bgm.armed, preload: bgm.el.preload } : { created: false, locked: bgm.locked } }),
    force(x, y, run = false) { forced = (x === null || x === undefined) ? null : { x, y, len: Math.min(1, Math.hypot(x, y)) }; sprint.on = !!run; },
    debugCam: null,
    setCamYaw(y) { camYaw = y; }, teleport(x, y, z, yaw = hero.yaw) { placeHero(x, y, z, yaw); },
    action: doAction, place: (i) => placeToken(TOKENS[i]), skipCredits: () => creditsRef && creditsRef.skip(), creditsSeek: (t) => creditsRef && creditsRef.seek(t), creditsLog: () => (creditsRef ? creditsRef.cueLog : []),
    walk, anchors, tokens: TOKENS, startFinale, hooks,
  };
  window.__game = game;

  // ---------- go ----------
  async function startGame() {
    if (started) return; started = true; sfx.unlock();
    $('loading').classList.add('done'); setTimeout(() => { $('loading').style.display = 'none'; }, 700);
    camYaw = SPAWN.yaw; hero.yaw = SPAWN.yaw; camera.userData.d = camDist;
    const st = params.get('stage');
    if (params.get('credits') === '1') { stage = 'credits'; await endGame(); return; }
    bgmStart();   // inside the PLAY tap, so phones allow it; otherwise it starts on the next touch
    if (st === 'tokens') { stage = 'tokens'; locked = false; $('l3Tokens').classList.add('on'); updateTokenHud(); setObjective(nextObjectiveText()); return; }
    if (st === 'finale') { for (const t of TOKENS) { t.done = true; t.model.visible = true; const mk = markers[t.index]; mk.g.visible = false; mk.fade = 9; } stage = 'finale'; locked = false; $('l3Tokens').classList.add('on'); updateTokenHud(); setObjective('All 5 tokens are placed. Go talk to Gavin on the couch.'); return; }
    runIntro();
  }
  setLoad(1, 'Ready');
  stage = 'ready';
  const tap = document.createElement('button'); tap.id = 'tapStart'; tap.textContent = 'PLAY';
  $('loading').querySelector('.box').appendChild(tap);
  if (params.get('autostart') === '1') startGame();
  else { tap.classList.add('show'); tap.addEventListener('click', startGame); tap.addEventListener('touchend', (e) => { e.preventDefault(); startGame(); }); }
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
}

main().catch((e) => { console.error(e); const el = $('loadError'); if (el) el.textContent = 'Level 3 failed to load: ' + (e && e.message ? e.message : e); });
