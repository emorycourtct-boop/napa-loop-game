// Level 2 start: the woods south of Four Hands' cabin, West Side Rd and its five houses.
// Open with index.html?level=2 (Level 1's ending loads it by itself).
// World frame (from the Forge): meters, +X east, -Z north, origin at 939 West Side Rd. The ground is hilly, so
// everything here sits on a height lookup (groundAt) built from the terrain tiles and the woods ground.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { gltfLoader, keepLod0 } from './gltf.js';
import { Input, NO_INPUT } from './input.js';
import { Car } from './car.js';
import { CarDamage } from './damage.js';
import { Explosions } from './vehicles.js';
import { Character, resolveCircle } from './character.js';
import { Particles, Debris, setDebrisGround } from './effects.js';
import { Sfx, Shake } from './fx.js';
import { chaosTune } from './replay.js';
import { enhanceWorldMaterials, attachContactShadow } from './pbr.js';
import { PooledVFX, attachHeadlights, setTelegraph } from './vfx.js';
import { triggerHitstop, consumeHitstop, applyRendererPolish } from './polish.js';
import { makeSay, makeIdleChatter } from './lines.js';
import { wastedLineShow, wastedLineHide, deathVoice } from './death.js';
import { createMary } from './mary.js';
import { createJim } from './jim.js';
import { createChuck } from './chuck.js';
import { createMort } from './mort.js';
import { createDom } from './dom.js';
import { createBackHalf } from './l2back.js';
import { createChaseGame } from './l2chase.js';
import { LINES } from './lines.js';
import { makeBox, circleVsObb } from './collision.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { playCutscene, cutscenePlaying, cutsceneState, skipCutscene, freezeCutscene, stopCutsceneSmoke, cutsceneSmoke, cutsceneMusicKept, stopCutsceneMusicKept } from './cutscene.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const BASE = 'models/l2/';
const L2 = {
  ...CONFIG,
  CAR: { ...CONFIG.CAR, maxSpeed: 24 },
  CHARACTER_MODEL: 'models/l1/shelly_web.glb',   // Shelly in his Costco work clothes (missions.md: all of Level 2)
  CHARACTER_HEIGHT: 1.815,
  CHARACTER_FORWARD_YAW: 0,
};
const LOAD_R = 430, UNLOAD_R = 700;   // terrain tiles: load within this distance (m) of the player, unload past that
const TREE_R = 125, TREE_CAP = 900;   // trees drawn around the player
const FOUR_HANDS_MODEL = 'models/four_hands_web.glb';

const style = document.createElement('style');
style.textContent = [
  'body.level2 #hint, body.level2 #titleCard, body.level2 #objBtn, body.level2 #objPanel, body.level2 #btnPick, body.level2 #btnAttack, body.level2 #divePad, body.level2 #air, body.level2 #gearIcon, body.level2 #weaponName, body.level2 #armorPips, body.level2 #btnReset, body.level2 .modeLinks { display: none !important; }',
  'body.level2.foot #phealth { display: flex; }',
  'body.level2 #objective { display: block; max-width: 52vw; }',
  'body.level2 #subtitle { bottom: auto; top: calc(max(8px, env(safe-area-inset-top)) + 250px); max-width: 80vw; pointer-events: none; }',   // keep subtitles off the OPEN / SPRINT buttons
  'body.level2.foot #btnSprint { display: block; }',   // SPRINT hold button, 2x speed like Level 1
  'body.level2.foot #health, body.level2.foot #speed { display: none; }',
  'body.level2 #minimap { position: fixed; display: block; right: max(10px, env(safe-area-inset-right)); top: calc(max(10px, env(safe-area-inset-top)) + 52px); left: auto; width: 128px; height: 128px; border-radius: 50%; border: 3px solid rgba(255,255,255,.75); background: rgba(20,30,24,.55); z-index: 4; }',
  'body.level2.car #btnAction { top: calc(max(10px, env(safe-area-inset-top)) + 192px) !important; }',
  '#btnFire { display: none; }',
  'body.level2.car.turret #btnFire { display: block; pointer-events: auto; touch-action: none; position: fixed; right: max(18px, env(safe-area-inset-right)); bottom: calc(max(18px, env(safe-area-inset-bottom)) + 150px); width: 96px; height: 96px; border-radius: 50%; background: rgba(220,40,40,.7); border: 3px solid rgba(255,255,255,.85); color: #fff; font-weight: 900; font-size: 20px; z-index: 6; }',
  'body.level2.car.turret #btnFire.down { background: rgba(255,120,40,.9); }',
  '#tapStart { display: none; margin: 16px auto 0; font: inherit; font-weight: 900; font-size: 20px; padding: 12px 26px; border-radius: 14px; border: 0; background: #f0a014; color: #111; }',
  '#tapStart.show { display: inline-block; }',
].join('\n');
document.head.appendChild(style);

// ---------- ground height ----------
const tileGrid = new Map();   // "cx,cz" -> tile info (+ .h heightfield once fetched)
let woodsH = null;
let lastGround = 0;
// small local heightfields drawn on top of the terrain (the Taj Ma"Paul" front ground mound): { x, z, c, s, y0, pad }
const groundPads = [];
function padHeight(x, z, h) {
  for (const G of groundPads) {
    const dx = x - G.x, dz = z - G.z, lx = G.c * dx - G.s * dz, lz = G.s * dx + G.c * dz, p = G.pad;
    const fx = (lx - p.x0) / p.step, fz = (lz - p.z0) / p.step;
    if (fx < 0 || fz < 0 || fx > p.nx - 1 || fz > p.nz - 1) continue;
    const i = Math.floor(fx), j = Math.floor(fz), i1 = Math.min(i + 1, p.nx - 1), j1 = Math.min(j + 1, p.nz - 1), d = p.h;
    const a = d[j * p.nx + i], b = d[j * p.nx + i1], c = d[j1 * p.nx + i], e = d[j1 * p.nx + i1];
    if (a === -32768 || b === -32768 || c === -32768 || e === -32768) continue;
    const u = fx - i, v = fz - j, y = G.y0 + ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v) / 100;
    if (y > h) h = y;
  }
  return h;
}
function sample(g, x, z) {
  const fx = (x - g.x0) / g.step, fz = (z - g.z0) / g.step;
  if (fx < 0 || fz < 0 || fx > g.nx - 1 || fz > g.nz - 1) return null;
  const i = Math.floor(fx), j = Math.floor(fz), i1 = Math.min(i + 1, g.nx - 1), j1 = Math.min(j + 1, g.nz - 1);
  const d = g.d, a = d[j * g.nx + i], b = d[j * g.nx + i1], c = d[j1 * g.nx + i], e = d[j1 * g.nx + i1];
  if (a === -32768 || b === -32768 || c === -32768 || e === -32768) return null;
  const u = fx - i, v = fz - j;
  return ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v) / 100;
}
function groundAt(x, z) {
  if (woodsH) { const h = sample(woodsH, x, z); if (h !== null) return (lastGround = h); }
  const t = tileGrid.get(Math.floor(x / 400) + ',' + Math.floor(z / 400));
  if (t && t.h) { const h = sample(t.h, x, z); if (h !== null) return (lastGround = groundPads.length ? padHeight(x, z, h) : h); }
  return lastGround;
}

function pointInPolys(polys, x, z) {
  for (const P of polys) {
    let inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const xi = P[i][0], zi = P[i][1], xj = P[j][0], zj = P[j][1];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

// Many copies of one mesh -> one InstancedMesh (fewer draw calls on phones)
function instancify(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
    const k = o.geometry.uuid + '|' + [].concat(o.material).map((m) => m.uuid).join(',');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(o);
  });
  const m = new THREE.Matrix4();
  for (const list of groups.values()) {
    if (list.length < 3) continue;
    const im = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
    list.forEach((o, i) => { m.multiplyMatrices(inv, o.matrixWorld); im.setMatrixAt(i, m); o.parent.remove(o); });
    im.computeBoundingSphere(); im.computeBoundingBox();
    root.add(im);
  }
  return root;
}
function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }
  });
}

async function main() {
  document.body.classList.add('level2');
  document.title = 'Level 2';
  $('loadTitle').textContent = 'Level 2';
  const setLoad = (p, text) => { $('barFill').style.width = Math.round(p * 100) + '%'; if (text) $('loadText').textContent = text; };
  setLoad(0.02, 'Loading Maine');

  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.MAX_PIXEL_RATIO));
  const SKY = 0xb0bccb;   // Maine pine-mist dusk (IBL RoomEnvironment provided by polish.js)
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 38, 250);
  applyRendererPolish(renderer, scene, 'level2');
  scene.add(new THREE.HemisphereLight(0xdfe4ee, 0x4a4a3a, 1.6));
  const sun = new THREE.DirectionalLight(0xffd2a8, 1.6); sun.position.set(-60, 80, 40); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 700);
  function resize() { renderer.setSize(window.innerWidth, window.innerHeight, false); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  const input = new Input();
  const sfx = new Sfx(), shake = new Shake();
  input.onFirstInput = () => sfx.unlock();
  const say = makeSay($('subtitle'), sfx);
  const idleChatter = makeIdleChatter((k) => say(k));
  let toastTimer = 0;
  const toast = (text, ms = 1300) => { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms); };
  const particles = new Particles(scene), debris = new Debris(scene), vfx = new PooledVFX(scene, 160);
  const explosions = new Explosions(scene, particles, debris);
  setDebrisGround(groundAt);
  const loader = gltfLoader();

  // ---------- world data ----------
  const W = await (await fetch(BASE + 'world.json')).json();
  let bMinX = 1e9, bMaxX = -1e9, bMinZ = 1e9, bMaxZ = -1e9;
  for (const t of W.tiles) {
    tileGrid.set(Math.round(t.x0 / 400) + ',' + Math.round(t.z0 / 400), t);
    bMinX = Math.min(bMinX, t.x0); bMaxX = Math.max(bMaxX, t.x0 + t.size); bMinZ = Math.min(bMinZ, t.z0); bMaxZ = Math.max(bMaxZ, t.z0 + t.size);
  }
  const world = {
    boxes: W.boxes.map((b) => Object.assign(makeBox(b.x, b.z, b.hx, b.hz, b.yaw, b.kind), { house: b.house })),
    circles: [], cars: [],
    bounds: { minX: bMinX + 2, maxX: bMaxX - 2, minZ: bMinZ + 2, maxZ: bMaxZ - 2 },
    waterAt: () => null,
  };
  const fetchI16 = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); }).then((b) => new Int16Array(b));
  // all heightfields (small) up front, so cars and people anywhere stand on the ground
  await Promise.all([
    ...W.tiles.map((t) => fetchI16(BASE + 'tiles/' + t.name + '.h16').then((d) => { t.h = { x0: t.x0, z0: t.z0, step: t.step, nx: t.n, nz: t.n, d }; })),
    fetchI16(BASE + W.woods.h).then((d) => { woodsH = { x0: W.woods.x0, z0: W.woods.z0, step: W.woods.step, nx: W.woods.nx, nz: W.woods.nz, d }; }),
  ]);
  setLoad(0.15, 'Loading the woods');

  const place = (obj, p, rotY) => { obj.position.set(p[0], p[1], p[2]); obj.rotation.y = rotY || 0; return obj; };
  const spawn = W.woods.spawn;
  const SPAWN_YAW = Math.atan2(-0.724, -0.69);

  // ---------- hero, Four Hands, woods, cabin ----------
  const hero = new Character(L2);
  const FH_CHAIR = [345.12, 2880.5];   // middle of the two Adirondack chairs (shed/fire pit model, world xz)
  let fhG_anims = [];
  const fourHands = { x: 0, z: 0, yaw: 0, hitT: 9, r: 0.45, group: null, mixer: null };
  const trees = { types: ['spruce', 'fir', 'maple', 'birch'], parts: [], meshes: [], lastX: 1e9, lastZ: 1e9, dirty: true };
  let loaded = 0; const total = 9;
  const tick = (what) => { loaded++; setLoad(0.15 + 0.8 * loaded / total, what); };
  let mooseGltf = null;
  const [woodsG, cabinG, shedG, scubaG, fhG] = await Promise.all([
    loader.loadAsync(BASE + W.woods.file).then((g) => (tick('Loading the woods'), g)),
    loader.loadAsync(BASE + W.cabin.file).then((g) => (tick('Loading the cabin'), g)),
    loader.loadAsync(BASE + W.cabin.shed).then((g) => (tick('Loading the cabin'), g)),
    loader.loadAsync(BASE + W.scuba.file).then((g) => (tick(), g)),
    loader.loadAsync(FOUR_HANDS_MODEL).then((g) => (tick('Loading Four Hands'), g)),
    hero.load().then(() => tick('Loading Shelly')),
    ...trees.types.map((t) => loader.loadAsync(BASE + 'tree_' + t + '.glb').then((g) => {
      g.scene.updateMatrixWorld(true);
      const parts = [];
      g.scene.traverse((o) => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, m: o.matrixWorld.clone() }); });
      trees.parts[trees.types.indexOf(t)] = parts;
      tick('Loading trees');
    })),
  ]);
  const woods = place(instancify(keepLod0(woodsG.scene)), W.woods.position, W.woods.rotY);
  woods.traverse((o) => { if (/collision/i.test(o.name)) o.visible = false; });
  scene.add(woods);
  const camRay = new THREE.Raycaster(), _ro = new THREE.Vector3(), _rd = new THREE.Vector3();
  const camBlockers = [woods, cabinG.scene, shedG.scene];
  let cabinBox = null;
  const CABIN_ROT = W.cabin.rotY + Math.PI;   // Lenny, Dec 16: the cabin was facing the wrong way, turn it 180 degrees
  scene.add(place(cabinG.scene, W.cabin.position, CABIN_ROT));
  scene.add(place(shedG.scene, W.cabin.position, W.cabin.rotY));
  // Lenny, Dec 16 phone test: the shed sat behind the chairs, on Shelly's left. Move it to his right as he walks up to the cabin,
  // closer to the road (the road passes about 9 m east of it), with its doors facing the trail. Fire pit and chairs stay put.
  const SHED_SPOT = { x: 382.3, z: 2881.0, faceX: 377.5, faceZ: 2887.5 };
  let shedBox = null;
  {
    let shed = null; shedG.scene.traverse((o) => { if (!shed && /^shed\.?0*01$/.test(o.name)) shed = o; });
    if (shed) {
      const holder = new THREE.Group(); scene.add(holder);
      shed.removeFromParent(); holder.add(shed); shed.position.set(0, 0, 0); shed.rotation.set(0, 0, 0); shed.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(shed), ctr = bb.getCenter(new THREE.Vector3()), hx = (bb.max.x - bb.min.x) / 2, hz = (bb.max.z - bb.min.z) / 2;
      const yaw = Math.atan2(-(SHED_SPOT.faceX - SHED_SPOT.x), -(SHED_SPOT.faceZ - SHED_SPOT.z));   // doors are on the shed's local -Z side
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      let gy = Infinity;   // sit on the lowest corner so no corner floats; the rest tucks in a few cm
      for (const ax of [-hx, hx]) for (const az of [-hz, hz]) gy = Math.min(gy, groundAt(SHED_SPOT.x + c * (ax + ctr.x) + sn * (az + ctr.z), SHED_SPOT.z - sn * (ax + ctr.x) + c * (az + ctr.z)));
      holder.position.set(SHED_SPOT.x, gy - bb.min.y - 0.03, SHED_SPOT.z); holder.rotation.y = yaw;
      camBlockers.push(holder);
      shedBox = makeBox(SHED_SPOT.x + c * ctr.x + sn * ctr.z, SHED_SPOT.z - sn * ctr.x + c * ctr.z, hx, hz, yaw, 'shed'); world.boxes.push(shedBox);
    } else console.warn('shed node not found');
  }
  { // cabin walls stop people and cars (box from the cabin model's footprint)
    const c = Math.cos(CABIN_ROT), s = Math.sin(CABIN_ROT), lx = -0.1, lz = -0.5;
    cabinBox = makeBox(W.cabin.position[0] + c * lx + s * lz, W.cabin.position[2] - s * lx + c * lz, 5.0, 2.9, CABIN_ROT, 'house'); world.boxes.push(cabinBox);
  }
  const scubaPile = place(scubaG.scene, W.scuba.position, W.scuba.rotY);
  scubaPile.visible = false; scene.add(scubaPile);
  attachContactShadow(hero.group, 0.48, 0.48, 0.03, 0.42);
  scene.add(hero.group);

  // ---------- dishwasher moose (missions.md Mission 2 step 2), at the Forge moose_spawn in the moose glade ----------
  const moose = { x: 0, z: 0, yaw: 0, r: 0.9, group: null, mixer: null, hitT: 9 };
  try {
    const mg = await loader.loadAsync(BASE + 'dishwasher_moose.glb');
    moose.group = mg.scene;
    const MS = (W.moose && W.moose.spawn) || [411.83, -94.22, 2933.77];
    moose.x = MS[0]; moose.z = MS[2];
    moose.yaw = Math.atan2(spawn[0] - moose.x, spawn[2] - moose.z);   // faces Shelly coming down the trail from the portal tree
    scene.add(moose.group);
    moose.mixer = new THREE.AnimationMixer(mg.scene); moose.clips = mg.animations;
    const idle = mg.animations.find((a) => /^idle$/i.test(a.name)) || mg.animations[0];
    if (idle) moose.mixer.clipAction(idle).play();
    world.circles.push(moose);
  } catch (e) { console.warn('moose failed', e); }

  // Four Hands: idling near the spawn, facing Shelly
  {
    const g = fhG.scene;
    const box = new THREE.Box3().setFromObject(g), h = box.max.y - box.min.y;
    if (h < 1.4 || h > 2.4) g.scale.setScalar(1.85 / Math.max(0.01, h));
    const holder = new THREE.Group(); holder.add(g); scene.add(holder);
    attachContactShadow(holder, 0.50, 0.50, 0.03, 0.42);
    fourHands.group = holder;
    // Lenny, Dec 16: Four Hands waits by the Adirondack chairs at his cabin (west side, by the fire pit), not at the portal tree.
    // His model has no chair-sit pose (clips: idle, walk, run, sit_in_car), so he stands idle beside the chairs, facing the fire pit (west).
    fourHands.x = FH_CHAIR[0] + 1.1; fourHands.z = FH_CHAIR[1] - 1.0;
    fourHands.yaw = -Math.PI / 2;
    fourHands.mixer = new THREE.AnimationMixer(g);
    const idle = fhG.animations.find((a) => /idle/i.test(a.name)) || fhG.animations[0];
    if (idle) fourHands.mixer.clipAction(idle).play();
    fhG_anims = fhG.animations;
    world.circles.push(fourHands);
  }

  // ---------- woods enemies: two high Mainers on the trail between the moose glade and the cabin (Lenny, Dec 16 phone test) ----------
  // Forge 2's high_mainer_a / high_mainer_c (lod1 _web copies: meshopt + WebP). They wake up once the moose is beaten, swing at Shelly
  // when he comes close, take 3 punches, and wander back to their spot if he runs past (no softlock; the rails and the sunset trigger stay as they are).
  const ENEMY_DEFS = [
    { id: 'mainer_a', file: 'high_mainer_a_lod1_web.glb', home: [409.9, 2925.4] },   // on the trail, about 20 m past the moose glade
    { id: 'mainer_c', file: 'high_mainer_c_lod1_web.glb', home: [397.9, 2911.4] },   // on the trail, about 25 m before the sunset trigger
  ];
  const ENEMY = { hp: 100, punch: 34, dmg: 6, sight: 10, leash: 14, walk: 1.6, run: 3.4, reach: 1.45, hitR: 1.9, cool: 1.7 };
  const enemies = [];
  let enemyEngaged = null;
  function enemyPlay(e, name, fade = 0.2) {
    if (e.cur === name || !e.acts[name]) return;
    const a = e.acts[name];
    if (e.cur && e.acts[e.cur]) e.acts[e.cur].fadeOut(fade);
    a.reset().fadeIn(fade).play(); e.cur = name;
  }
  for (const d of ENEMY_DEFS) {
    const e = { ...d, x: d.home[0], z: d.home[1], yaw: 0, r: 0.4, hp: ENEMY.hp, state: 'idle', t: 0, cool: 0, hitDone: false, hurtT: 9, deadT: 0, group: null, mixer: null, acts: {}, cur: null, bar: null };
    e.yaw = Math.atan2(417.3 - e.x, 2939.6 - e.z);   // facing back down the trail, toward the moose glade
    enemies.push(e);
    loader.loadAsync(BASE + d.file).then((g) => {
      const holder = new THREE.Group(); holder.add(g.scene); scene.add(holder);
      g.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      e.mixer = new THREE.AnimationMixer(g.scene);
      for (const c of g.animations) e.acts[c.name] = e.mixer.clipAction(c);
      if (e.acts.attack_swing) { e.acts.attack_swing.setLoop(THREE.LoopOnce); e.acts.attack_swing.clampWhenFinished = true; }
      enemyPlay(e, 'idle', 0);
      e.group = holder;
      e.group.position.set(e.x, groundAt(e.x, e.z), e.z); e.group.rotation.y = e.yaw;
      world.circles.push(e);
      roadEnemyDonorReady(ENEMY_DEFS.indexOf(d), g);
    }).catch((err) => console.warn('woods enemy failed', d.id, err));
  }

  // ---------- Dec 20 (Lenny): 7 road enemies spaced along the Level 2 road, after the chase / sunrise ----------
  // Clones of the two woods high Mainers (SkeletonUtils), so no new files and no extra download. Hidden until the sunrise
  // (story.sunriseDone); they stand on the road shoulders, wake up when Shelly comes within 11 m, and never stray more than
  // 10 m from their spot, so they cannot follow him into a house mini-game or cutscene spot (all of those are >= 29 m away).
  const ROAD_ENEMY_HOMES = [   // [x, z, donor index, road metre, shoulder offset]
    [370.74, 2835.18, 0],   // road 115 m, west shoulder (46 m from Four Hands' cabin)
    [334.10, 2787.06, 1],   // road 175 m, east shoulder
    [324.60, 2747.31, 0],   // road 215 m, west shoulder
    [294.69, 2700.36, 1],   // road 270 m, east shoulder (between Mary and Dom)
    [265.75, 2611.57, 0],   // road 363 m, west shoulder (between Dom and Chuck / Mort)
    [223.49, 2535.11, 1],   // road 450 m, east shoulder (between Jim and the Taj)
    [203.99, 2467.32, 0],   // road 520 m, west shoulder (between the Taj and Bill's)
  ];
  const ROAD_ENEMY = { sight: 11, leash: 10 };
  const roadEnemies = [];
  const roadDonors = [null, null];
  let roadShown = false;
  for (let i = 0; i < ROAD_ENEMY_HOMES.length; i++) {
    const [x, z, di] = ROAD_ENEMY_HOMES[i];
    const e = { id: 'road_' + (i + 1), road: true, donor: di, file: ENEMY_DEFS[di].file, home: [x, z], x, z, yaw: 0, r: 0.4, hp: ENEMY.hp, state: 'idle', t: 0, cool: 0, hitDone: false, hurtT: 9, deadT: 0, group: null, mixer: null, acts: {}, cur: null, bar: null };
    roadEnemies.push(e); enemies.push(e);
  }
  function roadEnemyShown() { return !!story.sunriseDone; }
  function buildRoadEnemy(e, g) {
    if (e.group) return;
    const model = SkeletonUtils.clone(g.scene);
    model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const holder = new THREE.Group(); holder.add(model); holder.visible = roadEnemyShown(); scene.add(holder);
    e.mixer = new THREE.AnimationMixer(model);
    for (const c of g.animations) e.acts[c.name] = e.mixer.clipAction(c);
    if (e.acts.attack_swing) { e.acts.attack_swing.setLoop(THREE.LoopOnce); e.acts.attack_swing.clampWhenFinished = true; }
    enemyPlay(e, 'idle', 0);
    e.group = holder;
    e.group.position.set(e.x, groundAt(e.x, e.z), e.z); e.group.rotation.y = e.yaw;
  }
  function roadEnemyDonorReady(di, g) {
    roadDonors[di] = g;
    for (const e of roadEnemies) if (e.donor === di) buildRoadEnemy(e, g);
  }
  function syncRoadEnemies() {   // show them once the sun is up
    const on = roadEnemyShown();
    if (on === roadShown) return;
    roadShown = on;
    for (const e of roadEnemies) if (e.group) e.group.visible = on;
    trees.dirty = true;   // rebuild the collision circles so the road enemies become solid (or stop being solid)
  }
  function roadBusy() {   // cutscenes, mini-games, interiors, driving: road enemies hold still
    if (cutscenePlaying() || interiorOn || mode !== 'foot') return true;
    try { return !!((back && back.locked()) || mary.locked() || jim.locked() || chuck.locked() || mort.locked() || dom.locked()); } catch (err) { return false; }
  }
  function enemyBar(e) {
    if (!e.bar) { e.bar = document.createElement('div'); e.bar.className = 'enemyHp'; e.bar.innerHTML = '<div></div>'; document.body.appendChild(e.bar); }
    return e.bar;
  }
  function hitEnemy(e, ux, uz) {
    e.hp = Math.max(0, e.hp - ENEMY.punch / chaosTune().hp); e.hurtT = 0;
    sfx.hit(0.7); particles.dust(e.x, groundAt(e.x, e.z) + 1.1, e.z, 4); vfx.hitBurst(e.x, groundAt(e.x, e.z) + 1.15, e.z, e.hp <= 0); shake.add(e.hp <= 0 ? 0.24 : 0.14); triggerHitstop(e.hp <= 0 ? 0.05 : 0.038);
    e.x += ux * 0.45; e.z += uz * 0.45;
    if (e.hp <= 0) {
      e.state = 'dead'; e.deadT = 0; enemyPlay(e, 'idle', 0.15);
      world.circles = world.circles.filter((c) => c !== e);
      dropBodyPart(e);
    } else if (e.state === 'swing') { e.state = 'chase'; e.cool = 0.7; }   // a punch interrupts his swing
  }
  const _eh = new THREE.Vector3();
  function stepEnemies(dt) {
    const woodsActive = story.stage === 'toCabin' && mode === 'foot' && !hero.dead && deadT < 0;
    syncRoadEnemies();
    const roadOn = roadEnemyShown();
    const roadActive = roadOn && !hero.dead && deadT < 0 && !roadBusy();
    let best = 1e9; enemyEngaged = null;
    for (const e of enemies) {
      if (!e.group) continue;
      if (e.road && !roadOn) { if (e.bar) e.bar.style.display = 'none'; continue; }   // not before the sunrise
      const active = e.road ? roadActive : woodsActive;
      const SIGHT = e.road ? ROAD_ENEMY.sight : ENEMY.sight, LEASH = e.road ? ROAD_ENEMY.leash : ENEMY.leash;
      e.mixer.update(dt); e.hurtT += dt; e.cool -= dt;
      const dx = hero.x - e.x, dz = hero.z - e.z, d = Math.hypot(dx, dz);
      const gy = groundAt(e.x, e.z);
      if (e.state === 'dead') {
        e.deadT += dt; const k = Math.min(1, e.deadT / 0.6), kk = k * k;
        if (e.deadT > 0.4 && e.mixer.timeScale) e.mixer.timeScale = 0;   // freeze the pose once he's down
        e.group.position.set(e.x, gy + 0.12 * kk, e.z);
        e.group.rotation.set(-Math.PI / 2 * kk, e.yaw, 0, 'YXZ');      // falls flat on his back
        if (e.bar) e.bar.style.display = 'none';
        continue;
      }
      const hx = e.home[0] - e.x, hz = e.home[1] - e.z, homeD = Math.hypot(hx, hz);
      const face = (tx, tz, rate) => { const want = Math.atan2(tx, tz); let a = want - e.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); e.yaw += a * Math.min(1, rate * dt); };
      const moveDir = (ux, uz, sp) => { e.x += ux * sp * dt; e.z += uz * sp * dt; };
      if (e.state === 'idle') {
        enemyPlay(e, 'idle');
        if (active && d < SIGHT) e.state = 'chase';
        else if (homeD > 0.6) e.state = 'home';
        else if (d < 25) face(dx, dz, 2);
      } else if (e.state === 'home') {
        if (active && d < SIGHT * 0.7 && homeD < LEASH * 0.5) e.state = 'chase';
        else if (homeD < 0.4) e.state = 'idle';
        else { enemyPlay(e, 'walk'); face(hx, hz, 5); moveDir(hx / homeD, hz / homeD, ENEMY.walk); }
      } else if (e.state === 'chase') {
        if (!active || d > SIGHT + 6 || homeD > LEASH) e.state = 'home';   // he wanders off when Shelly gets away
        else if (d < ENEMY.reach && e.cool <= 0) { e.state = 'swing'; e.t = 0; e.hitDone = false; enemyPlay(e, 'attack_swing', 0.1); e.acts.attack_swing && e.acts.attack_swing.reset().play(); }
        else if (d > ENEMY.reach * 0.85) { const sp = (d > 4 ? ENEMY.run : ENEMY.walk) * chaosTune().speed; enemyPlay(e, d > 4 ? 'run' : 'walk'); face(dx, dz, 7); moveDir(dx / d, dz / d, Math.min(sp, (d - ENEMY.reach * 0.8) / dt)); }
        else { enemyPlay(e, 'idle'); face(dx, dz, 7); }
      } else if (e.state === 'swing') {
        e.t += dt; face(dx, dz, 3);
        setTelegraph(e.group, !e.hitDone && e.t < 0.55, Math.sin(Math.min(1, e.t / 0.55) * Math.PI));
        if (!e.hitDone && e.t > 0.55) {
          e.hitDone = true; setTelegraph(e.group, false);
          const facing = (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / (d || 1);
          if (active && d < ENEMY.hitR && facing > 0.3) { hero.hurt(ENEMY.dmg * chaosTune().dmg, e.x, e.z, 4); sfx.hurt(); shake.add(0.25); if (hero.health <= 0) killHero(); }
          else sfx.whoosh();
        }
        if (e.t > 1.15) { e.state = 'chase'; e.cool = ENEMY.cool * chaosTune().cd; setTelegraph(e.group, false); enemyPlay(e, 'idle', 0.15); }
      } else if (e.group.userData.__teleOn) { setTelegraph(e.group, false); }
      const lean = e.hurtT < 0.35 ? Math.sin(e.hurtT / 0.35 * Math.PI) * 0.35 : 0;   // stagger back when punched
      e.group.position.set(e.x, groundAt(e.x, e.z), e.z);
      e.group.rotation.set(-lean, e.yaw, 0, 'YXZ');
      // health bar over his head (shows once he's fighting or hurt)
      const show = (e.state === 'chase' || e.state === 'swing' || e.hp < ENEMY.hp) && d < 18 && (e.road ? roadOn : story.stage === 'toCabin');
      const bar = enemyBar(e);
      if (show) {
        _eh.set(e.x, gy + 2.15, e.z).project(camera);
        if (_eh.z < 1) { bar.style.display = 'block'; bar.style.left = ((_eh.x + 1) / 2 * innerWidth) + 'px'; bar.style.top = ((1 - _eh.y) / 2 * innerHeight) + 'px'; bar.firstChild.style.width = e.hp + '%'; bar.classList.toggle('hurt', e.hurtT < 0.25); }
        else bar.style.display = 'none';
      } else bar.style.display = 'none';
      if (active && (e.state === 'chase' || e.state === 'swing') && d < 9 && d < best) { best = d; enemyEngaged = e; }
    }
    const fight = story.fightOn || !!enemyEngaged || (boss.active && !boss.asleep && boss.state !== 'intro');   // Elmo fight: ATTACK + DODGE showing
    if (document.body.classList.contains('fight') !== fight) document.body.classList.toggle('fight', fight);
  }
  function resetEnemies() { for (const e of enemies) if (e.state !== 'dead') { e.x = e.home[0]; e.z = e.home[1]; e.state = 'idle'; e.hp = ENEMY.hp; } }

  // ---------- trees around the player (one InstancedMesh per tree part) ----------
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
  for (let t = 0; t < trees.types.length; t++) {
    trees.meshes[t] = trees.parts[t].map((pt) => { const im = new THREE.InstancedMesh(pt.geo, pt.mat, TREE_CAP); im.count = 0; im.frustumCulled = false; scene.add(im); return im; });
  }
  const woodsOutline = W.woods.outline;
  const woodsBox = (() => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const P of woodsOutline) for (const [x, z] of P) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return { a, b, c, d }; })();
  const inWoods = (x, z) => x > woodsBox.a && x < woodsBox.b && z > woodsBox.c && z < woodsBox.d && pointInPolys(woodsOutline, x, z);
  const treeCircles = [];
  // yards: no trees inside or right around the houses, the Taj Ma"Paul" and Bill's cabin
  const CLEAR = (W.boxes || []).map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.hx, b.hz) + (/^bill_/.test(b.house) ? 18 : /^taj_/.test(b.house) ? 16 : 3.5) }));
  // the school bus lane to Bill's cabin (layout bill_cabin.bus_path, world x/z): no trees where the bus drives in the crash cutscene
  const BUS_LANE = [[116.12, 2379.85], [125.06, 2390.11], [132.33, 2399.01], [133.28, 2412.98], [140.2, 2421.11], [142.19, 2423.37]];
  // clear walkable forest trail connecting Bill's cabin and Taj Ma"Paul" (Shelly can take this trail or the road)
  const BILL_TAJ_TRAIL = [[135, 2425], [141, 2446], [148, 2468], [154, 2490], [161, 2512]];
  const segD2 = (x, z, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz))); const dx = x - a[0] - u * vx, dz = z - a[1] - u * vz; return dx * dx + dz * dz; };
  const inBusLane = (x, z) => x > 100 && x < 160 && z > 2365 && z < 2440 && BUS_LANE.some((p, i) => i > 0 && segD2(x, z, BUS_LANE[i - 1], p) < 5.5 * 5.5);
  const inBillTajTrail = (x, z) => x > 120 && x < 178 && z > 2415 && z < 2526 && BILL_TAJ_TRAIL.some((p, i) => i > 0 && segD2(x, z, BILL_TAJ_TRAIL[i - 1], p) < 6.5 * 6.5);
  CLEAR.push({ x: 49.64, z: 2418.04, r: 10.5 });   // Hermit Camp v3: clear procedural trees around the camp
  CLEAR.push({ x: 161.6, z: 2512.8, r: 17.5 });    // Taj Ma"Paul" front yard & George's guard/boss-fight spot: keep camera clear of pine branches
  CLEAR.push({ x: 130.82, z: 2415.12, r: 18.0 });  // Bill's cabin yard: extra breathing room for the camera
  const inClearing = (x, z) => inBusLane(x, z) || inBillTajTrail(x, z) || CLEAR.some((c) => (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < c.r * c.r);
  // subtle dirt trail ribbon on the terrain between Bill's cabin and Taj Ma"Paul"
  {
    const pts = [];
    for (let i = 0; i < BILL_TAJ_TRAIL.length - 1; i++) {
      const a = BILL_TAJ_TRAIL[i], b = BILL_TAJ_TRAIL[i + 1], steps = 10;
      for (let s = 0; s < steps; s++) { const u = s / steps; pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
    }
    pts.push(BILL_TAJ_TRAIL[BILL_TAJ_TRAIL.length - 1]);
    const pos = [], idx = [], hw = 1.9;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const lx = p[0] + nx * hw, lz = p[1] + nz * hw, rx = p[0] - nx * hw, rz = p[1] - nz * hw;
      pos.push(lx, groundAt(lx, lz) + 0.08, lz, rx, groundAt(rx, rz) + 0.08, rz);
      if (i > 0) { const v = i * 2; idx.push(v - 2, v - 1, v, v - 1, v + 1, v); }
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setIndex(idx); tg.computeVertexNormals();
    const tm = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ color: 0x7c6346, polygonOffset: true, polygonOffsetFactor: -1 }));
    tm.receiveShadow = true; scene.add(tm);
  }
  function rebuildTrees(px, pz) {
    const near = [];
    for (const t of W.tiles) {
      if (!t.treeData) continue;
      if (px < t.x0 - TREE_R || px > t.x0 + t.size + TREE_R || pz < t.z0 - TREE_R || pz > t.z0 + t.size + TREE_R) continue;
      const d = t.treeData;
      for (let i = 0; i < d.length; i += 5) {
        const dx = d[i + 1] - px, dz = d[i + 2] - pz, dd = dx * dx + dz * dz;
        if (dd < TREE_R * TREE_R) near.push([dd, i, d]);
      }
    }
    near.sort((a, b) => a[0] - b[0]);
    const counts = [0, 0, 0, 0];
    treeCircles.length = 0;
    for (const [dd, i, d] of near) {
      const ti = d[i] | 0, x = d[i + 1], z = d[i + 2];
      if (counts[ti] >= TREE_CAP || inWoods(x, z) || inClearing(x, z)) continue;
      const th = (((Math.round(x * 7) * 73856093) ^ (Math.round(z * 7) * 19349663)) >>> 0) % 100;
      if (x > 30 && x < 230 && z > 2380 && z < 2560 && th < 38) continue;   // spread pine trees out around Bill's, hermit camp & Taj
      const s = d[i + 4];
      _p.set(x, groundAt(x, z) - 0.1, z); _q.setFromAxisAngle(_Y, d[i + 3]); _s.setScalar(s);
      const base = new THREE.Matrix4().compose(_p, _q, _s);
      trees.parts[ti].forEach((pt, k) => trees.meshes[ti][k].setMatrixAt(counts[ti], _m.multiplyMatrices(base, pt.m)));
      counts[ti]++;
      if (dd < 50 * 50) treeCircles.push({ x, z, r: 0.3 * s + 0.1 });
    }
    for (let t = 0; t < 4; t++) for (const im of trees.meshes[t]) { im.count = counts[t]; im.instanceMatrix.needsUpdate = true; }
    world.circles = [...(story.sunriseDone ? [] : [fourHands]), ...(moose.group && !mooseState.dead ? [moose] : []), ...(alicia.group && !story.sunriseDone ? [alicia] : []), ...enemies.filter((e) => e.group && e.state !== 'dead' && (!e.road || roadEnemyShown())), ...(boss.active ? [boss] : []), ...treeCircles];
    trees.lastX = px; trees.lastZ = pz; trees.dirty = false;
  }

  // ---------- terrain tiles (streamed) ----------
  const tileState = new Map();   // name -> 'loading' | group
  let tileBytes = 0;
  function rectDist(t, x, z) { const dx = Math.max(t.x0 - x, 0, x - (t.x0 + t.size)), dz = Math.max(t.z0 - z, 0, z - (t.z0 + t.size)); return Math.hypot(dx, dz); }
  function streamTiles(x, z, waitAll) {
    const jobs = [];
    for (const t of W.tiles) {
      const d = rectDist(t, x, z), st = tileState.get(t.name);
      if (d < LOAD_R && !st) {
        tileState.set(t.name, 'loading');
        jobs.push(Promise.all([
          loader.loadAsync(BASE + 'tiles/' + t.name + '.glb'),
          fetch(BASE + 'tiles/' + t.name + '.trees').then((r) => r.arrayBuffer()),
        ]).then(([g, tb]) => {
          if (tileState.get(t.name) !== 'loading') { disposeTree(g.scene); return; }
          keepLod0(g.scene); enhanceWorldMaterials(g.scene, { defaultGround: 'forest' }); scene.add(g.scene); tileState.set(t.name, g.scene);
          t.treeData = new Float32Array(tb); trees.dirty = true;
        }).catch((e) => { console.warn('tile failed', t.name, e); tileState.delete(t.name); }));
      } else if (d > UNLOAD_R && st) {
        if (st !== 'loading') { scene.remove(st); disposeTree(st); }
        tileState.delete(t.name); t.treeData = null; trees.dirty = true;
      }
    }
    return waitAll ? Promise.all(jobs) : null;
  }

  // ---------- houses (loaded when near) ----------
  // Dec 16 compressed layout (Forge 3): the 5 houses, the Taj Ma"Paul", Bill's cabin + shed and the house cars are all Part 2.
  // They only stream in once the chase has ended (story.part2), within PART2_R of Shelly, so Part 1 never downloads them.
  const PART2_R = 260;
  const LANDMARKS = W.landmarks || [];
  for (const h of [...W.houses, ...LANDMARKS]) h.state = null;
  for (const L of LANDMARKS) if (L.pad) groundPads.push({ x: L.position[0], z: L.position[2], c: Math.cos(L.rotY), s: Math.sin(L.rotY), y0: L.position[1], pad: L.pad });
  for (const H of W.houses) if (H.pad) groundPads.push({ x: H.position[0], z: H.position[2], c: Math.cos(H.rotY), s: Math.sin(H.rotY), y0: H.position[1], pad: H.pad });   // porch decks (Mary's takeout window)
  // Bill's cabin + shed use the same files as the bus crash cutscene (downloaded once); show their intact state
  const LANDMARK_HIDE = { bill_cabin: /_smashed$|_broken$|_knocked$|^bill_cabin_debris_\d+$|^bill_cabin_LOD1_door_section$/, bill_shed: /^shed_broken$/ };
  function streamHouses(x, z) {
    if (!story.part2) return;
    for (const h of [...W.houses, ...LANDMARKS]) {
      if (h.state || Math.hypot(h.position[0] - x, h.position[2] - z) > PART2_R) continue;
      h.state = 'loading';
      loader.loadAsync(BASE + h.file).then((g) => {
        const re = LANDMARK_HIDE[h.id]; if (re) g.scene.traverse((o) => { if (re.test(o.name)) o.visible = false; });
        scene.add(place(keepLod0(g.scene), h.position, h.rotY)); camBlockers.push(g.scene); h.obj = g.scene; h.state = 'ready';
        if (story.busCrashStarted && /^bill_/.test(h.id)) g.scene.visible = false;   // the cutscene's own (damaged) cabin + shed replace them
      }).catch((e) => { console.warn('house failed', h.id, e); h.state = null; });
    }
  }

  // ---------- Hermit Camp v3 (Alicia's glamping camp, west in the woods) ----------
  // placement.json: model origin = anchor [49.64, -66.38, 2418.04] (tent centre, y=0 = anchor height), rotY 1.2216.
  // fire_light empty (local 4.0, 1.465, 6.0) = world [56.646, -64.915, 2416.334]: warm flickering campfire light, only on when near.
  const HERMIT = { anchor: [49.64, -66.38, 2418.04], rotY: 1.2216, state: null, obj: null, spots: null };
  function hermitSpots() {
    if (HERMIT.spots) return HERMIT.spots;
    const localToWorld = (lx, ly, lz) => {
      const c = Math.cos(HERMIT.rotY), s = Math.sin(HERMIT.rotY);
      return [HERMIT.anchor[0] + lx * c + lz * s, HERMIT.anchor[1] + ly, HERMIT.anchor[2] - lx * s + lz * c];
    };
    if (HERMIT.obj) {
      HERMIT.obj.updateMatrixWorld(true);
      const getW = (name, fb) => { const o = HERMIT.obj.getObjectByName(name); if (o) { const v = o.getWorldPosition(new THREE.Vector3()); return [v.x, v.y, v.z]; } return localToWorld(...fb); };
      HERMIT.spots = { alicia: getW('alicia_spot', [1.75, 0.34, 4.45]), talk: getW('alicia_talk_spot', [0.7, -0.07, 5.5]), cam: getW('cutscene_camera_hint', [-1.2, 0.38, 7.4]) };
      return HERMIT.spots;
    }
    return { alicia: localToWorld(1.75, 0.34, 4.45), talk: localToWorld(0.7, -0.07, 5.5), cam: localToWorld(-1.2, 0.38, 7.4) };
  }
  const hermitFire = new THREE.PointLight(0xff8a30, 0, 14, 1.6); hermitFire.position.set(56.646, -64.915, 2416.334); scene.add(hermitFire);
  let hermitT = 0;
  function streamHermit(x, z) {
    const d = Math.hypot(HERMIT.anchor[0] - x, HERMIT.anchor[2] - z);
    if (!HERMIT.state && d < 140) {
      HERMIT.state = 'loading';
      loader.loadAsync(BASE + 'hermit_camp_web.glb').then((g) => {
        keepLod0(g.scene); g.scene.traverse((o) => { if (/collision/i.test(o.name)) o.visible = false; });
        scene.add(place(g.scene, HERMIT.anchor, HERMIT.rotY)); camBlockers.push(g.scene); HERMIT.obj = g.scene; HERMIT.state = 'ready';
      }).catch((e) => { console.warn('hermit camp failed', e); HERMIT.state = null; });
    }
    hermitFire.visible = HERMIT.state === 'ready' && d < 60;
  }
  function stepHermit(dt) {
    if (!hermitFire.visible) return;
    hermitT += dt;
    hermitFire.intensity = 22 + 5 * Math.sin(hermitT * 11.3) + 3 * Math.sin(hermitT * 27.1 + 1.7) + 2 * Math.sin(hermitT * 43.7);
  }

  // ---------- mailboxes (break when hit) ----------
  const mailboxes = [];
  {
    const postGeo = new THREE.BoxGeometry(0.1, 1.1, 0.1); postGeo.translate(0, 0.55, 0);
    const boxGeo = new THREE.BoxGeometry(0.28, 0.26, 0.5); boxGeo.translate(0, 1.2, 0);
    const wood = new THREE.MeshLambertMaterial({ color: 0x6b4f33 }), metal = new THREE.MeshLambertMaterial({ color: 0x3a3f46 });
    for (const mb of W.mailboxes) {
      const g = new THREE.Group(); g.add(new THREE.Mesh(postGeo, wood)); g.add(new THREE.Mesh(boxGeo, metal));
      g.position.set(mb.x, groundAt(mb.x, mb.z), mb.z); g.rotation.y = mb.yaw; scene.add(g);
      mailboxes.push({ x: mb.x, z: mb.z, g, alive: true, house: mb.house });
    }
  }
  function smashMailbox(mb, fromX, fromZ, power = 5) {
    if (!mb.alive) return;
    mb.alive = false; mb.g.visible = false;
    const y = groundAt(mb.x, mb.z), dx = mb.x - fromX, dz = mb.z - fromZ, l = Math.hypot(dx, dz) || 1;
    const cols = [new THREE.Color(0x6b4f33), new THREE.Color(0x3a3f46)];
    for (let i = 0; i < 9; i++) debris.chunks.spawn(mb.x, y + 0.5 + Math.random() * 0.7, mb.z, dx / l * power * (0.5 + Math.random()) + (Math.random() - .5) * 2, 2 + Math.random() * 3, dz / l * power * (0.5 + Math.random()) + (Math.random() - .5) * 2, 0.08 + Math.random() * 0.14, cols[i % 2]);
    particles.dust(mb.x, y + 0.6, mb.z, 6); vfx.woodBurst(mb.x, y + 0.6, mb.z, 10); triggerHitstop(0.038);
    sfx.crash(0.3);
  }

  // ---------- vehicles: one at each house + Dom's tow truck ----------
  const vehicles = W.cars.map((c) => {
    const car = new Car(L2);
    car.hx = c.dims[0] / 2; car.hz = c.dims[1] / 2; car.r = Math.hypot(car.hx, car.hz);
    // nose toward the road instead (the Forge placement says "nose toward the house"); Dom's tow truck already faces the road
    const faceRoad = c.id !== 'dom_tow_truck';
    c.gameRotY = faceRoad ? c.rotY + Math.PI : c.rotY;
    car.place(c.position[0], c.position[2], c.gameRotY);
    car.groundY = c.position[1];
    return { id: c.id, data: c, car, damage: null, state: null, stolen: false, exploded: false, burnT: 0, turret: c.turret ? {} : null, gPitch: 0, gRoll: 0 };
  });
  const _X = new THREE.Vector3(1, 0, 0), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
  function streamCars(x, z) {
    if (!story.part2) return;
    for (const v of vehicles) {
      if (v.state || Math.hypot(v.car.x - x, v.car.z - z) > PART2_R) continue;
      v.state = 'loading';
      loader.loadAsync(BASE + v.data.file).then((g) => {
        const model = keepLod0(g.scene);
        const group = new THREE.Group(), body = new THREE.Group();
        group.add(body); body.add(model);
        const wheels = [];
        model.traverse((o) => {
          const m = /^wheel_([FR])([LR])$/.exec(o.name);
          if (!m) return;
          const spin = o.children[0] || o;
          wheels.push({ pivot: o, mesh: spin, front: m[1] === 'F', glb: true, baseP: o.quaternion.clone(), baseM: spin.quaternion.clone(), same: spin === o });
        });
        v.car.group = group; v.car.body = body; v.car.wheels = wheels;
        if (v.turret) {
          v.turret.yaw = model.getObjectByName('turret_yaw');
          v.turret.pitch = model.getObjectByName('turret_pitch');
          v.turret.muzzle = model.getObjectByName('turret_muzzle');
          v.turret.yawA = 0; v.turret.pitchA = -0.05; v.turret.cool = 0; v.turret.manualT = 0; v.turret.manualYaw = 0; v.turret.shots = 0;
        }
        attachContactShadow(group, (v.car.hx || 1.0) * 1.22, (v.car.hz || 2.2) * 1.18, 0.04, 0.46);
        attachHeadlights(group, v.car.hx || 0.95, v.car.hz || 2.15, 0.68);
        scene.add(group);
        v.damage = new CarDamage(v.car, particles);
        v.damage.attach(body);
        v.car.onCrash = (impact, hit, other, local) => {
          sfx.crash(Math.min(1, impact / 15));
          if (v === cur || impact > 6) { shake.add(Math.min(0.8, impact / 20)); vfx.sparkBurst(v.car.x + local.x, (v.car.groundY || 0) + 0.65, v.car.z + local.z, 10); if (v === cur && impact > 7) triggerHitstop(0.045); }
          v.damage.hit(new THREE.Vector3(local.x, 0.75, local.z), new THREE.Vector3(local.nx, 0, local.nz), impact, (impact - 2.5) * CONFIG.CAR_DAMAGE_PER_HIT);
          const o = other && other.ax !== undefined ? vehicles.find((w) => w.car === other) : null;
          if (o && o.damage) o.damage.hit(new THREE.Vector3(0, 0.75, 0), new THREE.Vector3(-hit.nx * other.ax - hit.nz * other.az, 0, -hit.nx * other.bx - hit.nz * other.bz), impact, (impact - 2.5) * CONFIG.CAR_DAMAGE_PER_HIT * 0.8);
        };
        v.state = 'ready';
        world.cars = vehicles.filter((w) => w.state === 'ready' && !w.gone).map((w) => w.car);
        syncCar(v);
      }).catch((e) => { console.warn('car failed', v.id, e); v.state = null; });
    }
  }
  function syncCar(v) {
    const c = v.car;
    c.syncMesh();
    // stand on the hill: height from the ground under the wheels, tilt from front/back and left/right
    const fx = c.bx * c.hz * 0.8, fz = c.bz * c.hz * 0.8, lx = c.ax * c.hx * 0.9, lz = c.az * c.hx * 0.9;
    const hF = groundAt(c.x + fx, c.z + fz), hB = groundAt(c.x - fx, c.z - fz), hL = groundAt(c.x + lx, c.z + lz), hR = groundAt(c.x - lx, c.z - lz);
    c.groundY = (hF + hB + hL + hR) / 4;
    const tp = -Math.atan2(hF - hB, 1.6 * c.hz), tr = Math.atan2(hL - hR, 1.8 * c.hx);
    v.gPitch += (tp - v.gPitch) * 0.35; v.gRoll += (tr - v.gRoll) * 0.35;
    if (!c.group) return;
    c.group.position.y = c.groundY;
    c.body.rotation.x += v.gPitch; c.body.rotation.z += v.gRoll;
  }

  // ---------- turret shots ----------
  const shots = [];
  {
    const geo = new THREE.SphereGeometry(0.16, 8, 6), mat = new THREE.MeshBasicMaterial({ color: 0xffd060 });
    for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m); shots.push({ m, live: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, from: null }); }
  }
  const _wp = new THREE.Vector3(), _wd = new THREE.Vector3();
  function fireTurret(v) {
    const T = v.turret; if (!T || !T.muzzle) return false;
    T.muzzle.updateWorldMatrix(true, false);
    T.muzzle.getWorldPosition(_wp); T.muzzle.getWorldDirection(_wd);
    const s = shots.find((k) => !k.live) || shots[0];
    s.live = true; s.t = 0; s.from = v; s.x = _wp.x; s.y = _wp.y; s.z = _wp.z;
    const sp = 95; s.vx = _wd.x * sp + v.car.vx; s.vy = _wd.y * sp; s.vz = _wd.z * sp + v.car.vz;
    s.m.position.copy(_wp); s.m.visible = true;
    for (let i = 0; i < 6; i++) particles.fire.emit(_wp.x, _wp.y, _wp.z, _wd.x * 8 + (Math.random() - .5) * 2, _wd.y * 8 + Math.random(), _wd.z * 8 + (Math.random() - .5) * 2, 0.18, 1, 0.8, 0.3, 1);
    sfx.hit(1); shake.add(0.25); T.shots++;
    return true;
  }
  function impact(x, y, z, big) {
    for (let i = 0; i < (big ? 14 : 6); i++) particles.fire.emit(x, y, z, (Math.random() - .5) * 5, Math.random() * 4, (Math.random() - .5) * 5, 0.3, 1, 0.6, 0.2, 1);
    particles.dust(x, y, z, big ? 6 : 3);
  }
  const hits = { cars: 0, mailboxes: 0, fourHands: 0, ground: 0, houses: 0 };
  function stepShots(dt) {
    for (const s of shots) {
      if (!s.live) continue;
      const n = 4, h = dt / n;
      for (let k = 0; k < n && s.live; k++) {
        s.vy -= 2 * h;
        s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; s.t += h;
        const g = groundAt(s.x, s.z);
        let hit = false;
        for (const v of vehicles) {
          if (v === s.from || v.state !== 'ready' || v.gone) continue;
          const c = v.car;
          if (Math.abs(s.x - c.x) > c.r + 1 || Math.abs(s.z - c.z) > c.r + 1) continue;
          if (s.y > c.groundY + 2.6 || !circleVsObb(s.x, s.z, 0.25, c)) continue;
          const dx = s.x - c.x, dz = s.z - c.z, sl = Math.hypot(s.vx, s.vz) || 1, fx = s.vx / sl, fz = s.vz / sl;
          v.damage.hit(new THREE.Vector3(dx * c.ax + dz * c.az, 0.8, dx * c.bx + dz * c.bz), new THREE.Vector3(fx * c.ax + fz * c.az, 0, fx * c.bx + fz * c.bz), 10, 26);
          c.vx += fx * 2.5; c.vz += fz * 2.5; c.spin += (Math.random() - .5) * 0.8;
          v.hitByShelly = true; hits.cars++; hit = true; impact(s.x, s.y, s.z, true); sfx.crash(0.6); break;
        }
        if (!hit) for (const mb of mailboxes) {
          if (!mb.alive || Math.abs(s.x - mb.x) > 0.8 || Math.abs(s.z - mb.z) > 0.8 || s.y > groundAt(mb.x, mb.z) + 1.6) continue;
          smashMailbox(mb, s.x - s.vx * 0.05, s.z - s.vz * 0.05, 7); hits.mailboxes++; hit = true; break;
        }
        if (!hit && Math.hypot(s.x - fourHands.x, s.z - fourHands.z) < 0.6 && s.y < groundAt(fourHands.x, fourHands.z) + 2) {
          fourHands.hitT = 0; fourHands.hitDir = Math.atan2(s.vx, s.vz); sfx.hurt(); hits.fourHands++; hit = true; impact(s.x, s.y, s.z, false);
        }
        if (!hit) for (const b of world.boxes) { if (Math.abs(s.x - b.x) > b.r + 1 || Math.abs(s.z - b.z) > b.r + 1) continue; if (s.y < groundAt(b.x, b.z) + 7 && circleVsObb(s.x, s.z, 0.2, b)) { hits.houses++; hit = true; impact(s.x, s.y, s.z, true); break; } }
        if (!hit && s.y < g) { hits.ground++; hit = true; impact(s.x, g + 0.1, s.z, false); }
        if (hit || s.t > 1.4) { s.live = false; s.m.visible = false; }
      }
      if (s.live) s.m.position.set(s.x, s.y, s.z);
    }
  }
  function aimTurret(v, dt, look) {
    const T = v.turret; if (!T || !T.yaw) return;
    const c = v.car;
    if (look) { T.manualYaw = (T.manualT > 0 ? T.manualYaw : T.yawA) - look * 0.008; T.manualT = 2.5; }
    T.manualT -= dt;
    let wantYaw = 0, wantPitch = -0.05, best = 75, target = null;
    if (T.manualT > 0) wantYaw = T.manualYaw;
    else {
      const cands = [];
      for (const o of vehicles) if (o !== v && o.state === 'ready' && !o.gone && !o.exploded) cands.push({ x: o.car.x, z: o.car.z, y: o.car.groundY + 0.9 });
      for (const mb of mailboxes) if (mb.alive) cands.push({ x: mb.x, z: mb.z, y: groundAt(mb.x, mb.z) + 1.1 });
      cands.push({ x: fourHands.x, z: fourHands.z, y: groundAt(fourHands.x, fourHands.z) + 1.2 });
      for (const t of cands) {
        const dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz);
        if (d > best || d < 2) continue;
        const lx = dx * c.ax + dz * c.az, lz = dx * c.bx + dz * c.bz, a = Math.atan2(lx, lz);
        best = d; target = t; wantYaw = a;
        const muzzleY = c.groundY + 2.6;
        wantPitch = -Math.atan2(t.y - muzzleY, d) - v.gPitch * Math.cos(a);
      }
    }
    T.target = target;
    let dy = wantYaw - T.yawA; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    T.yawA += Math.max(-3.2 * dt, Math.min(3.2 * dt, dy));
    T.pitchA += Math.max(-2 * dt, Math.min(2 * dt, THREE.MathUtils.clamp(wantPitch, -0.6, 0.25) - T.pitchA));
    T.yaw.rotation.y = T.yawA; T.pitch.rotation.x = T.pitchA;
  }

  // ---------- explosions ----------
  function explode(v) {
    v.exploded = true; v.damage.exploded = true; v.damage.burnOut();
    const x = v.car.x, z = v.car.z, y = v.car.groundY, R = CONFIG.BLAST_RADIUS, R2 = R * 1.6;
    explosions.boom(x, z, y);
    const pd = Math.hypot(camera.position.x - x, camera.position.z - z);
    if (pd < 60) { shake.add(Math.max(0.3, 1 - pd / 60)); sfx.boom(Math.max(0.3, 1 - pd / 80)); }
    v.car.vx *= 0.2; v.car.vz *= 0.2;
    if (cur === v) { exitCar(); killHero(); }
    else if (!cur && !hero.swimming) { const d = Math.hypot(hero.x - x, hero.z - z); if (d < R) killHero(); else if (d < R2) hero.hurt(40, x, z, 10); }
    for (const o of vehicles) {
      if (o === v || o.exploded || o.state !== 'ready') continue;
      const d = Math.hypot(o.car.x - x, o.car.z - z);
      if (d < R2) { const dx = (o.car.x - x) / (d || 1), dz = (o.car.z - z) / (d || 1); o.car.vx += dx * 6; o.car.vz += dz * 6; o.damage.hit(new THREE.Vector3(0, 0.8, 0), new THREE.Vector3(-dx * o.car.ax - dz * o.car.az, 0, -dx * o.car.bx - dz * o.car.bz), 12, 60 * (1 - d / R2)); }
    }
    for (const mb of mailboxes) if (mb.alive && Math.hypot(mb.x - x, mb.z - z) < R2) smashMailbox(mb, x, z, 9);
    if (Math.hypot(fourHands.x - x, fourHands.z - z) < R2) fourHands.hitT = 0;
  }

  // ---------- on foot / in a car ----------
  let cur = null, mode = 'foot', camYaw = SPAWN_YAW, deadT = -1, started = false;
  function setMode(m) {
    mode = m; input.mode = m;
    document.body.classList.toggle('foot', m === 'foot'); document.body.classList.toggle('car', m === 'car');
    document.body.classList.toggle('turret', m === 'car' && !!(cur && cur.turret));
    hero.group.visible = m === 'foot';
    input.clearDriving();
  }
  function spotIsFree(x, z) {
    for (const b of world.boxes) if (circleVsObb(x, z, 0.4, b)) return false;
    for (const c of world.cars) if (circleVsObb(x, z, 0.4, c)) return false;
    return true;
  }
  function exitCar() {
    if (!cur) return;
    const car = cur.car; car._axes();
    const cands = [[car.hx + 0.7, 0.4], [-(car.hx + 0.7), 0.4], [0, -(car.hz + 0.9)], [0, car.hz + 0.9]];
    let px = car.x + car.ax * cands[0][0] + car.bx * cands[0][1], pz = car.z + car.az * cands[0][0] + car.bz * cands[0][1];
    for (const [lx, lz] of cands) { const x = car.x + car.ax * lx + car.bx * lz, z = car.z + car.az * lx + car.bz * lz; if (spotIsFree(x, z)) { px = x; pz = z; break; } }
    hero.place(px, pz, car.yaw); heroToGround();
    cur = null; setMode('foot'); camYaw = car.yaw;
  }
  const nearestCar = () => {
    let best = null, bd = CONFIG.ENTER_CAR_DISTANCE + 1.2;
    for (const v of vehicles) { if (v.state !== 'ready' || v.exploded || v.gone) continue; const d = Math.hypot(hero.x - v.car.x, hero.z - v.car.z) - v.car.hx * 0.5; if (d < bd) { bd = d; best = v; } }
    return best;
  };
  function enterCar(v) {
    cur = v; setMode('car'); camYaw = v.car.yaw;
    hero.place(v.car.x, v.car.z, v.car.yaw);
    if (!v.stolen) { v.stolen = true; toast('CAR STOLEN!'); }
  }
  function action() {
    if (deadT >= 0 || !started) return;
    if (cur) exitCar();
    else if (boss.active && bossAction()) { /* ice cream / basement key */ }
    else if (mary.action()) { /* Mary: retry / take her order pad */ }
    else if (jim.action()) { /* Jim: axe / chop / logs / dig */ }
    else if (dom.action()) { /* Dom: take hook / hook van */ }
    else if (chuck.action()) { /* Chuck: retry */ }
    else if (mort.action()) { /* Mort: retry */ }
    else if (l2SalvageAction()) { /* body part */ }
    else if (back && back.action()) { /* Level 2 back half */ }
    else if (cabinDoorNear && !interiorOn) enterCabin();   // Dec 19: doors open only with the button
    else if (interiorOn && nearSpot) { if (!nearSpot.opened) openSpot(nearSpot); }
    else if (!hero.swimming) { const v = nearestCar(); if (v) enterCar(v); }
  }
  input.onAction = action;
  $('btnAction').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.unlock(); action(); });
  { const sb = $('btnSprint'); if (sb) { const on = (v) => { hero.sprinting = v; sb.classList.toggle('on', v); };
    sb.addEventListener('pointerdown', (e) => { e.preventDefault(); try { sb.setPointerCapture(e.pointerId); } catch (_) {} on(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) sb.addEventListener(ev, () => on(false));
    window.addEventListener('keydown', (e) => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') on(true); });
    window.addEventListener('keyup', (e) => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') on(false); }); } }
  $('btnSound').addEventListener('click', () => { sfx.on = !sfx.on; $('btnSound').innerHTML = sfx.on ? '&#128266;' : '&#128263;'; });
  $('btnFull').addEventListener('click', () => { const d = document.documentElement; (d.requestFullscreen || d.webkitRequestFullscreen || (() => {})).call(d); });

  // Inside the cabin the ground is the cabin floor (interior model y 0.95), not the terrain under it (which dips about 0.3 m below
  // the floor there, so Shelly used to sink through it).
  const INTERIOR_FLOOR_Y = 0.95;
  let back = null; let ghChase = null, moveYawChase = null, chaseCaughtCutsceneId = 'level2_four_hands_chase_caught';   // missed drop: the catch scene, then reset
  function heroToGround() { hero.groundY = (interiorOn && interior) ? interior.position.y + INTERIOR_FLOOR_Y : groundAt(hero.x, hero.z); hero.group.position.y += hero.groundY;
    { const bf = back && back.floorY(); if (bf != null) { hero.groundY = bf; hero.group.position.y = bf; return; } }
    // after the Taj stairs chase Shelly stands on the Taj main floor (interior_entry, 2.4 m up), not the terrain under the house
    if (tajChase.done && tajChase.floorLock !== false && tajChase.floorY != null && Math.hypot(hero.x - tajChase.floorAt.x, hero.z - tajChase.floorAt.z) < 9) { hero.groundY = tajChase.floorY; hero.group.position.y = tajChase.floorY; }
  }
  function killHero() { if (deadT >= 0) return; hero.health = 0; hero.dead = true; deadT = 0; $('wasted').classList.add('show'); wastedLineShow(); }   // Wasted: random Frank/Christine line, subtitle + voice
  function respawn() {
    deadT = -1; hero.dead = false; hero.health = 100; $('wasted').classList.remove('show'); wastedLineHide();
    if (boss.active && bossRespawn()) return;   // lost to Elmo: retry the fight from its checkpoint
    if (back && back.georgeRespawn && back.georgeRespawn()) { resetEnemies(); return; }   // lost to George: retry at the Taj door
    if (back && back.restoreTajCheckpoint && /^taj_/.test(story.checkpoint || '')&& (back.inScene() || story.tajChaseDone)) { back.restoreTajCheckpoint(); resetEnemies(); return; }   // died inside the Taj after the stairs chase: back to the Taj interior checkpoint
    hero.place(spawn[0], spawn[2], SPAWN_YAW); heroToGround(); camYaw = SPAWN_YAW;
    resetEnemies();
  }

  // ---------- minimap ----------
  const mm = $('minimap'), mctx = mm.getContext('2d');
  function drawMinimap() {
    const hideMap = !!(back && back.inScene());
    mm.style.display = hideMap ? 'none' : '';
    if (hideMap) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(mm.clientWidth * dpr) || 1, h = Math.round(mm.clientHeight * dpr) || 1;
    if (mm.width !== w || mm.height !== h) { mm.width = w; mm.height = h; }
    const k = (w / 2) / 95;   // 95 m from the middle to the edge
    const px = cur ? cur.car.x : hero.x, pz = cur ? cur.car.z : hero.z;
    const cs = Math.cos(camYaw), sn = Math.sin(camYaw);
    const P = (x, z) => { const dx = x - px, dz = z - pz; return [w / 2 + (-dx * cs + dz * sn) * k, h / 2 - (dx * sn + dz * cs) * k]; };
    const g = mctx;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    g.save(); g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(38,58,40,0.9)'; g.fillRect(0, 0, w, h);
    // woods
    g.fillStyle = 'rgba(20,40,24,0.9)';
    for (const poly of woodsOutline) { g.beginPath(); poly.forEach(([x, z], i) => { const [a, b] = P(x, z); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.fill(); }
    // road
    g.strokeStyle = '#c9c2b0'; g.lineWidth = Math.max(2, 7 * k); g.lineJoin = 'round';
    g.beginPath(); W.road.forEach(([x, z], i) => { const [a, b] = P(x, z); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.stroke();
    // houses and sheds
    for (const b of world.boxes) {
      if (Math.abs(b.x - px) > 220 || Math.abs(b.z - pz) > 220) continue;
      g.fillStyle = b.kind === 'house' ? '#d9a35e' : '#9c8a6a';
      g.beginPath();
      [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([sx, sz], i) => { const [a, c] = P(b.x + b.ax * b.hx * sx + b.bx * b.hz * sz, b.z + b.az * b.hx * sx + b.bz * b.hz * sz); if (i) g.lineTo(a, c); else g.moveTo(a, c); });
      g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1; g.stroke();
    }
    // cars
    for (const v of vehicles) {
      if (v === cur || v.gone) continue;
      const [a, b] = P(v.car.x, v.car.z);
      g.fillStyle = v.exploded ? '#333' : v.turret ? '#ff5a3c' : '#5fb4ff';
      g.beginPath(); g.arc(a, b, 3.2 * dpr, 0, Math.PI * 2); g.fill();
    }
    if (moose.group) { const [a, b] = P(moose.x, moose.z); g.fillStyle = '#c98cff'; g.beginPath(); g.arc(a, b, 3.2 * dpr, 0, Math.PI * 2); g.fill(); }
    for (const e of enemies) if (e.group && e.state !== 'dead' && (!e.road || roadEnemyShown())) { const [a, b] = P(e.x, e.z); g.fillStyle = '#ff4a3a'; g.beginPath(); g.arc(a, b, 2.8 * dpr, 0, Math.PI * 2); g.fill(); }
    if (story.missingTokensMarked || story.objectiveId === 'find_missing_tokens') {
      const toks = story.tokens || {};
      for (const th of TOKEN_HOUSES) {
        if (toks[th.key]) continue;
        const [a, b] = P(th.x, th.z);
        if (Math.hypot(a - w / 2, b - h / 2) < w / 2 - 10 * dpr) {
          g.strokeStyle = '#ffae00'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(a, b, 8.5 * dpr, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#ffd84d'; g.strokeStyle = '#5a3d00'; g.lineWidth = 1.4 * dpr; g.beginPath(); g.arc(a, b, 4.5 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
          g.font = 'bold ' + Math.round(6.5 * dpr) + 'px sans-serif'; g.textAlign = 'center'; g.lineWidth = 2 * dpr; g.strokeStyle = '#000'; g.fillStyle = '#ffe57a';
          g.strokeText(th.name, a, b + 14 * dpr); g.fillText(th.name, a, b + 14 * dpr);
        }
      }
    }
    { const T = part2Target(); if (T) {   // quest waypoint: bold magenta ring when on the map, rim chevron when off it
      let [a, b] = P(T.x, T.z); const r0 = w / 2 - 10 * dpr, dd = Math.hypot(a - w / 2, b - h / 2), pulse = 1 + 0.18 * Math.sin(performance.now() / 220);
      if (dd > r0) {
        const ang = Math.atan2(b - h / 2, a - w / 2); a = w / 2 + Math.cos(ang) * r0; b = h / 2 + Math.sin(ang) * r0;
        g.save(); g.translate(a, b); g.rotate(ang);
        g.fillStyle = '#ff2fd6'; g.strokeStyle = '#fff'; g.lineWidth = 1.6 * dpr; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(8 * dpr, 0); g.lineTo(-5 * dpr, -8 * dpr); g.lineTo(-1 * dpr, 0); g.lineTo(-5 * dpr, 8 * dpr); g.closePath(); g.fill(); g.stroke(); g.restore();
      } else {
        g.strokeStyle = '#ff2fd6'; g.lineWidth = 2.5 * dpr; g.beginPath(); g.arc(a, b, 11 * dpr * pulse, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#ffd23c'; g.strokeStyle = '#5a3d00'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.arc(a, b, 5 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
      } } }
    if (story.georgeMet) {   // Alicia's hermit hut: little cabin icon with a cyan ring, once George has pointed the way
      const [a, b] = P(HERMIT.anchor[0], HERMIT.anchor[2]);
      if (Math.hypot(a - w / 2, b - h / 2) < w / 2 - 12 * dpr) {
        g.strokeStyle = '#38f0ff'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(a, b, 10 * dpr, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#7a4a22'; g.strokeStyle = '#fff'; g.lineWidth = 1.2 * dpr; g.lineJoin = 'round';
        g.beginPath(); g.rect(a - 4.5 * dpr, b - 1 * dpr, 9 * dpr, 6 * dpr); g.fill(); g.stroke();
        g.fillStyle = '#d83a2a'; g.beginPath(); g.moveTo(a - 6.5 * dpr, b - 1 * dpr); g.lineTo(a, b - 7 * dpr); g.lineTo(a + 6.5 * dpr, b - 1 * dpr); g.closePath(); g.fill(); g.stroke();
        g.font = 'bold ' + Math.round(7 * dpr) + 'px sans-serif'; g.textAlign = 'center'; g.lineWidth = 2 * dpr; g.strokeStyle = '#000'; g.fillStyle = '#fff';
        g.strokeText('ALICIA', a, b + 15 * dpr); g.fillText('ALICIA', a, b + 15 * dpr);
      }
    }
    { const [a, b] = P(fourHands.x, fourHands.z); g.fillStyle = '#ffe14d'; g.beginPath(); g.arc(a, b, 3 * dpr, 0, Math.PI * 2); g.fill(); }
    g.restore();
    // player arrow (points where Shelly / the car faces)
    const yaw = cur ? cur.car.yaw : hero.yaw, rel = yaw - camYaw;
    g.save(); g.translate(w / 2, h / 2); g.rotate(-rel);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = dpr;
    g.beginPath(); g.moveTo(0, -7 * dpr); g.lineTo(5 * dpr, 6 * dpr); g.lineTo(0, 3 * dpr); g.lineTo(-5 * dpr, 6 * dpr); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }


  // ---------- temporary rails (Dec 16): from the tree exit, keep Shelly on the south trail past the moose clearing to Four Hands' cabin ----------
  // The end point is RAILS.end: move it later to where the chase ends.
  const RAILS = {
    path: [[446.82, 2982.41], [444.36, 2979.24], [442.98, 2975.34], [441.13, 2971.76], [438.08, 2969], [435.23, 2966.1], [433.8, 2962.24], [432.05, 2958.59], [429.27, 2955.64], [426.79, 2952.49], [425.4, 2948.6], [423.5, 2945.05], [420.5, 2942.25], [417.21, 2939.66], [414.07, 2936.96], [411.61, 2933.8], [410.37, 2929.8], [409.02, 2925.87], [407.72, 2921.92], [405.5, 2918.59], [402.28, 2915.94], [399.09, 2913.28], [395.77, 2910.71], [393.62, 2907.33], [391.88, 2903.68], [390.25, 2899.94], [387.2, 2897.18], [384.29, 2894.33], [381.53, 2891.37], [379.34, 2888.02], [376.19, 2885.33], [371.62, 2883.61], [367.65, 2881.48]],
    halfWidth: 5.0,
    soft: 1.2,
    glade: { x: 417.33, z: 2939.58, r: 11 },
    end: { x: 362, z: 2880.5, r: 9 },   // TEMPORARY end: Four Hands' cabin. Free roam starts within r metres. Move this when the chase is built.
  };
  RAILS.path.push([RAILS.end.x, RAILS.end.z]);
  RAILS.mode = 'south';
  // chase route: cabin -> chairs side -> north trail (Forge north woods trail middle) -> on past its open north end
  const NORTH = [[349.25, 2874.69], [346.73, 2871.56], [344.07, 2868.54], [340.96, 2865.82], [337.29, 2863.48], [333.86, 2860.98], [331.84, 2857.51], [331.01, 2853.23], [331.46, 2848.08], [331.41, 2843.27], [330.92, 2838.76], [330.8, 2833.99], [330.11, 2829.62], [329.24, 2825.37], [327.48, 2821.73], [324.27, 2819.08], [319.51, 2817.48], [312.81, 2817.22], [303.52, 2818.73], [297.83, 2817.78], [291.32, 2817.38], [290.15, 2813.34], [287.31, 2810.44], [282.12, 2809.14], [277.04, 2807.77], [273.28, 2805.5]];
  RAILS.chasePath = [[360.7, 2876.6], [356.0, 2875.6], ...NORTH];   // starts just outside the cabin door (north side), not inside the cabin
  {
    const a = NORTH[NORTH.length - 2], b = NORTH[NORTH.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    for (let k = 1; k <= 8; k++) RAILS.chasePath.push([b[0] + (b[0] - a[0]) / l * 15 * k, b[1] + (b[1] - a[1]) / l * 15 * k]);
  }
  let railsOn = true;
  const OBJ_M2 = "Break into Uncle Four Hands' tiny cabin and steal his tactical flashlight, so you can keep going through the dark woods to Uncle Paul's house, the Taj Ma\"Paul\".";   // story/missions.md, Mission 2 "Goal"
  function setObjective(text) { const el = $('objective'); if (!el) return; el.textContent = text || ''; el.classList.toggle('show', !!text); }
  function nearestOnPath(x, z) {
    let best = { d: Infinity };
    const P = RAILS.mode === 'chase' ? RAILS.chasePath : RAILS.path;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t));
      const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { d, px, pz, i, t, tx: dx / Math.sqrt(l2), tz: dz / Math.sqrt(l2) };
    }
    return best;
  }
  function railsOutside(x, z) {
    const n = nearestOnPath(x, z);
    let out = n.d - RAILS.halfWidth, nx = n.d > 1e-4 ? (n.px - x) / n.d : 0, nz = n.d > 1e-4 ? (n.pz - z) / n.d : 0;
    const gd = Math.hypot(x - RAILS.glade.x, z - RAILS.glade.z), gout = gd - RAILS.glade.r;
    if (gout < out) { out = gout; nx = gd > 1e-4 ? (RAILS.glade.x - x) / gd : 0; nz = gd > 1e-4 ? (RAILS.glade.z - z) / gd : 0; }
    return { out, nx, nz, n };
  }
  function applyRails(dt) {
    if (!railsOn || mode !== 'foot' || interiorOn) return;   // no rail pushing while Shelly searches inside the cabin
    if (back && back.inScene()) return;   // nor inside Bill's cabin / basement or the Taj interior
    const E = RAILS.end;
    // rails stay on until the chase ends (story.stage === 'free'); reaching the cabin no longer releases them
    if (RAILS.mode !== 'chase' && story.stage === 'moose' && !story.fightOn) { /* */ }
    // while the moose is alive, don't let Shelly past the clearing toward the cabin
    if (story.stage === 'moose') {
      const P = RAILS.path, prog = (x, z) => { const n = nearestOnPath(x, z); return n.i + n.t; };
      const lim = prog(RAILS.glade.x, RAILS.glade.z) + 2.2;   // a little past the middle of the clearing
      const hp = prog(hero.x, hero.z);
      if (hp > lim) {
        const k = Math.floor(lim), t = lim - k, a = P[k], b = P[Math.min(k + 1, P.length - 1)];
        hero.x = a[0] + (b[0] - a[0]) * t; hero.z = a[1] + (b[1] - a[1]) * t;
      }
    }
    // around the cabin (after the moose, before the chase) Shelly can walk the yard: door on the north side, the chairs, the fire pit
    if (RAILS.mode !== 'chase' && story.stage !== 'moose') {
      const dc = Math.hypot(hero.x - W.cabin.position[0], hero.z - W.cabin.position[2]);
      if (Math.hypot(hero.x - RAILS.end.x, hero.z - RAILS.end.z) < 26) {
        const R = 21;
        if (dc > R) { hero.x = W.cabin.position[0] + (hero.x - W.cabin.position[0]) / dc * R; hero.z = W.cabin.position[2] + (hero.z - W.cabin.position[2]) / dc * R; }
        return;
      }
    }
    const o = railsOutside(hero.x, hero.z);
    if (o.out > 0) {
      const push = Math.min(o.out, RAILS.soft) / RAILS.soft * 2.5 + Math.max(0, o.out - RAILS.soft) * 6;
      const step = Math.min(o.out, push * dt);
      hero.x += o.nx * step; hero.z += o.nz * step;
      if (o.out - step > RAILS.soft + 0.8) { const extra = o.out - step - RAILS.soft - 0.8; hero.x += o.nx * extra; hero.z += o.nz * extra; }
    }
  }
  const arrow = new THREE.Group();
  {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd23c });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.7), mat); shaft.position.z = -0.1;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 4), mat); head.rotation.x = Math.PI / 2; head.rotation.y = Math.PI / 4; head.position.z = 0.55;
    arrow.add(shaft, head); arrow.scale.setScalar(0.8); for (const m of [shaft, head]) m.material = new THREE.MeshBasicMaterial({ color: 0xffd23c, depthTest: false }); arrow.traverse((o) => { o.renderOrder = 20; }); arrow.visible = false; scene.add(arrow);
  }
  let arrowBob = 0;
  const hudArrow = document.createElement('div'); hudArrow.id = 'l2Arrow';
  hudArrow.innerHTML = '<svg viewBox="0 0 60 70" width="46" height="54"><path d="M30 3 L56 36 L41 36 L41 66 L19 66 L19 36 L4 36 Z" fill="#ffd23c" stroke="#5a3d00" stroke-width="4" stroke-linejoin="round"/></svg>';
  hudArrow.style.cssText = 'position:fixed; left:50%; top:27%; display:none; pointer-events:none; z-index:4; filter:drop-shadow(0 2px 3px rgba(0,0,0,.6));';
  document.body.appendChild(hudArrow);
  function updateArrow(dt) {
    if (started && !railsOn) {   // on foot AND while driving
      const T = part2Target(), ox = cur ? cur.car.x : hero.x, oz = cur ? cur.car.z : hero.z;
      if (T && !cutscenePlaying() && !hero.dead) { hudArrow.style.display = 'block'; const rel = Math.atan2(T.x - ox, T.z - oz) - camYaw; hudArrow.style.transform = 'translate(-50%,-50%) rotate(' + (-rel) + 'rad)'; }
      else hudArrow.style.display = 'none';
      arrow.visible = false; return;
    }
    if (!railsOn || !started) { arrow.visible = false; hudArrow.style.display = 'none'; return; }
    const n = nearestOnPath(hero.x, hero.z), P = RAILS.mode === 'chase' ? RAILS.chasePath : RAILS.path;
    // just ahead of Shelly (about 4.5 m), so it stays on screen on a tall phone
    let left = Math.min(4.5, Math.max(2.5, (RAILS.mode === 'chase' ? 99 : Math.hypot(RAILS.end.x - hero.x, RAILS.end.z - hero.z)) - 1.5)), i = n.i, cx = n.px, cz = n.pz, tx = n.tx, tz = n.tz;
    while (i < P.length - 1 && left > 0) {
      const seg = Math.hypot(P[i + 1][0] - cx, P[i + 1][1] - cz);
      const ux = (P[i + 1][0] - cx) / (seg || 1), uz = (P[i + 1][1] - cz) / (seg || 1);
      if (seg > 1e-3) { tx = ux; tz = uz; }
      if (seg >= left) { cx += ux * left; cz += uz * left; left = 0; }
      else { left -= seg; cx = P[i + 1][0]; cz = P[i + 1][1]; i++; }
    }
    arrowBob += dt * 3;
    arrow.position.set(hero.x + (cx - hero.x) * 0.25, (hero.groundY || 0) + 2.45 + Math.sin(arrowBob) * 0.12, hero.z + (cz - hero.z) * 0.45);
    arrow.rotation.set(0, Math.atan2(tx, tz), 0);
    arrow.visible = false;   // 3D arrow kept hidden: on a tall phone it slid under the minimap
    hudArrow.style.display = 'block';
    let rel = Math.atan2(tx, tz) - camYaw;   // 0 = straight ahead, away from the camera
    hudArrow.style.transform = 'translate(-50%,-50%) rotate(' + (-rel) + 'rad)';
  }


  // ================= Mission 2 story (Dec 16, approved by Lenny: "Yes, build them") =================
  // Order from story/missions.md: moose fight -> sunset scene (fade stand-in) -> peptides talk -> flashlight -> chase north -> free roam.
  const story = { stage: 'moose', mooseHP: 100, fightOn: false, said: {}, t: 0, talkStep: -1, talkT: 0, argueT: 0, argueI: 0,
    hasLight: false, chaseDist: 0, chaseLineT: 0, chaseLineI: 0, caught: 0, sunsetDone: false, fadeT: -1 };
  const CHASE_END_M = 150;   // Dec 16 (Lenny, via the Game Director): 150 m = about 12.5 s of sprint, under the 15 s cap (was 200 m)
  const CABIN_DOOR = (() => { const c = Math.cos(CABIN_ROT), s = Math.sin(CABIN_ROT), lx = -1.3, lz = -2.6; return [W.cabin.position[0] + c * lx + s * lz, W.cabin.position[2] - s * lx + c * lz]; })();
  const CABIN_IN = (() => { const c = Math.cos(CABIN_ROT), s = Math.sin(CABIN_ROT), lx = -1.3, lz = -1.2; return [W.cabin.position[0] + c * lx + s * lz, W.cabin.position[2] - s * lx + c * lz]; })();

  // north woods (chase route), same placement as the south woods
  let northG = null;
  loader.loadAsync(BASE + 'woods_north.glb').then((g) => { northG = instancify(keepLod0(g.scene)); place(northG, W.woods.position, W.woods.rotY); scene.add(northG); camBlockers.push(northG); }).catch((e) => console.warn('north woods failed', e));

  // Alicia, standing by Four Hands and the chairs
  const alicia = { x: FH_CHAIR[0] - 1.3, z: FH_CHAIR[1] + 1.5, yaw: Math.PI / 2, r: 0.4, group: null, mixer: null };
  loader.loadAsync(BASE + 'alicia.glb').then((g) => {
    const box = new THREE.Box3().setFromObject(g.scene), h = box.max.y - box.min.y;
    if (h < 1.2 || h > 2.2) g.scene.scale.setScalar(1.56 / Math.max(0.01, h));
    alicia.group = new THREE.Group(); alicia.group.add(g.scene); scene.add(alicia.group);
    alicia.mixer = new THREE.AnimationMixer(g.scene);
    const idle = g.animations.find((a) => /idle/i.test(a.name)); if (idle) alicia.mixer.clipAction(idle).play();
    world.circles.push(alicia);
  }).catch((e) => console.warn('alicia failed', e));

  // cabin interior + flashlight in the nightstand drawer spot
  let interior = null, flashProp = null, interiorOn = false;
  const flashHolder = new THREE.Group();
  loader.loadAsync(BASE + 'uncle_four_hands_cabin_interior_web.glb').then((g) => {
    interior = keepLod0(g.scene); place(interior, W.cabin.position, CABIN_ROT); interior.visible = false; scene.add(interior); camBlockers.push(interior);
    const fl = interior.getObjectByName('tactical_flashlight_in_drawer');
    if (fl) { flashProp = fl; fl.visible = false; }   // no longer the real flashlight (missions.md step 5: the real one is under the pillows)
    for (const nm of ['interior_collision', 'interior_ceiling']) { const o = interior.getObjectByName(nm); if (o) o.visible = false; }
    // Patch bottom-left floor/foundation edge gap when south/west walls fade out
    const fhSkirt = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.35, 3.85), new THREE.MeshStandardMaterial({ color: 0x3b2818, roughness: 0.92 }));
    fhSkirt.name = 'fh_floor_skirt'; fhSkirt.position.set(0.05, INTERIOR_FLOOR_Y - 0.19, -0.05); interior.add(fhSkirt);
    setupSpots();
    loadCabinProps();
  }).catch((e) => console.warn('interior failed', e));
  // held flashlight + its light cone
  const heldLight = new THREE.SpotLight(0xfff1c8, 0, 48, 0.42, 0.45, 1.1);
  const heldTarget = new THREE.Object3D(); scene.add(heldLight, heldTarget); heldLight.target = heldTarget;
  let heldModel = null;
  loader.loadAsync(BASE + 'tactical_flashlight.glb').then((g) => { heldModel = g.scene; heldModel.visible = false; hero.look.armR.add(heldModel); heldModel.position.set(0, -0.55, 0.05); heldModel.rotation.set(Math.PI / 2, 0, 0); heldModel.scale.setScalar(1.3); }).catch(() => {});

  // ---------- UI: fade, title card, moose health, attack button ----------
  const fadeEl = document.createElement('div'); fadeEl.id = 'l2Fade';
  fadeEl.innerHTML = '<div class="card"></div>';
  document.body.appendChild(fadeEl);
  const mooseBar = document.createElement('div'); mooseBar.id = 'mooseBar'; mooseBar.innerHTML = '<div></div>'; document.body.appendChild(mooseBar);
  const st2 = document.createElement('style');
  st2.textContent = [
    '#l2Fade { position: fixed; inset: 0; z-index: 50; background: #000; opacity: 0; pointer-events: none; transition: opacity .8s; display: flex; align-items: center; justify-content: center; }',
    '#l2Fade .card { color: #fff; font-weight: 800; font-size: 19px; text-align: center; padding: 0 28px; line-height: 1.35; opacity: 0; transition: opacity .6s; }',
    '#l2Fade.card .card { opacity: 1; }',
    '#mooseBar { position: fixed; left: 50%; transform: translateX(-50%); top: calc(max(10px, env(safe-area-inset-top)) + 8px); width: 150px; height: 10px; border-radius: 6px; background: rgba(0,0,0,.5); border: 2px solid rgba(255,255,255,.7); display: none; z-index: 5; }',
    '#mooseBar.show { display: block; }',
    '#mooseBar div { height: 100%; width: 100%; background: #d8402f; border-radius: 4px; }',
    'body.level2.foot.fight #btnAttack { display: block !important; }',
  'body.level2.foot.backfight #btnAttack { display: block !important; }',
    '.enemyHp { position: fixed; width: 56px; height: 7px; margin-left: -28px; margin-top: -4px; border-radius: 4px; background: rgba(0,0,0,.55); border: 1.5px solid rgba(255,255,255,.8); display: none; z-index: 4; pointer-events: none; }',
    '.enemyHp div { height: 100%; width: 100%; background: #e0412e; border-radius: 3px; }',
    '.enemyHp.hurt div { background: #fff; }',
    'body.level2.foot.fight #btnAction { display: none !important; }',
  ].join('\n');
  document.head.appendChild(st2);

  // ---------- moose clips ----------
  const mooseAct = {};
  if (moose.mixer) {
    moose.group.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    // reload clips from the mixer root
  }
  let mooseCur = null;
  function moosePlay(name, once = false, fade = 0.15) {
    if (!moose.mixer || mooseCur === name) return;
    if (!mooseAct[name]) {
      const clip = moose.clips && moose.clips.find((a) => a.name === name);
      if (!clip) return;
      mooseAct[name] = moose.mixer.clipAction(clip);
    }
    const a = mooseAct[name];
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once;
    if (mooseCur && mooseAct[mooseCur]) a.crossFadeFrom(mooseAct[mooseCur], fade, false);
    a.play(); mooseCur = name;
  }
  const mooseState = { mode: 'idle', t: 0, cool: 1.5, hitDone: false, vx: 0, vz: 0, home: [moose.x, moose.z], hurtT: 9, dead: false };

  function sayOnce(key) { if (story.said[key]) return 0; story.said[key] = true; return say(key); }

  // Shelly punches: reuse the swing animation; a hit lands in front of him
  let attackWas = false, punchCool = 0;
  let attackLatch = false; $('btnAttack').addEventListener('pointerdown', () => { attackLatch = true; });   // a quick tap still counts
  // ---------- Dec 19: body-part salvage on Level 2 enemies (story: anything killed that is not a boss drops a body part) ----------
  // The high Mainers are regular enemies: each drops an arm. Bosses (the moose fight, Elmo) never drop parts.
  const parts = []; let heldPart = null;
  function dropBodyPart(e) {
    if (e.dropped) return; e.dropped = true;
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9a27f, roughness: 0.8 }), sleeve = new THREE.MeshStandardMaterial({ color: 0x8a2e2a, roughness: 0.9 });
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.42, 3, 8), sleeve); arm.rotation.z = Math.PI / 2; g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), skin); hand.position.x = 0.3; g.add(hand);
    g.position.set(e.x + 0.6, groundAt(e.x + 0.6, e.z) + 0.1, e.z + 0.3); g.rotation.y = Math.random() * 3;
    scene.add(g); parts.push({ g, x: g.position.x, z: g.position.z, taken: false });
  }
  function nearPart() { if (heldPart || mode !== 'foot' || (back && back.holdsLeg())) return null; let best = null, bd = 2.0; for (const p of parts) { if (p.taken) continue; const d = Math.hypot(hero.x - p.x, hero.z - p.z); if (d < bd) { bd = d; best = p; } } return best; }
  function l2SalvageLabel() { return nearPart() ? 'TAKE ARM' : ''; }
  function l2SalvageAction() {
    const p = nearPart(); if (!p) return false;
    p.taken = true; heldPart = { g: p.g, uses: 2, breakT: 0 };   // GGC-70: the arm breaks after 2 attacks
    const handR = hero.group.getObjectByName('hand_r');
    if (handR) { handR.add(p.g); p.g.position.set(0, 0.05, 0.05); p.g.rotation.set(Math.PI / 2, 0, 0); p.g.scale.setScalar(1 / Math.max(0.001, handR.getWorldScale(new THREE.Vector3()).x)); }
    else { hero.group.add(p.g); p.g.position.set(0.35, 1.0, 0.3); }
    say('shelly_cp_backpack'); toast('ARM COLLECTED!  ATTACK swings it (breaks after 2 hits)', 2200);
    return true;
  }
  function swingPart() {   // returns true if the part was used (so the plain punch is skipped)
    if (!heldPart) return false;
    let hitAny = false;
    const targets = enemies.filter((e) => e.group && e.state !== 'dead' && (!e.road || roadEnemyShown())).map((e) => ({ e, x: e.x, z: e.z }));
    for (const t of targets) {
      const dx = t.x - hero.x, dz = t.z - hero.z, d = Math.hypot(dx, dz);
      const facing = (dx * Math.sin(hero.yaw) + dz * Math.cos(hero.yaw)) / (d || 1);
      if (d < 2.8 && facing > 0.1) { hitEnemy(t.e, dx / (d || 1), dz / (d || 1)); hitAny = true; }
    }
    if (heldPart.breakT > 0 || heldPart.uses <= 0) return true;   // already on its last swing
    heldPart.uses--;   // GGC-70: every attack (hit or miss) costs one use; the 2nd attack breaks it
    if (!hitAny) say('shelly_cp_smell_this');
    if (hitAny) sfx.hit(0.8);
    if (heldPart.uses <= 0) heldPart.breakT = 0.32;   // breaks right after the 2nd swing finishes
    return true;
  }
  function breakPart() {   // remove the arm from Shelly's hand and go back to fists
    if (!heldPart) return;
    heldPart.g.removeFromParent(); heldPart.g.visible = false; heldPart = null;
    toast('THE ARM BROKE', 1400); sfx.crash(0.4);
  }
  function stepPart(dt) { if (heldPart && heldPart.breakT > 0) { heldPart.breakT -= dt; if (heldPart.breakT <= 0) breakPart(); } }
  // cars hitting enemies: heavy damage
  function carHitsEnemies(v) {
    const c = v.car; if (Math.abs(c.speed) < 3) return;
    for (const e of enemies) {
      if (!e.group || e.state === 'dead' || (e.road && !roadEnemyShown()) || (e.carHitT && simT - e.carHitT < 0.8)) continue;
      const dx = e.x - c.x, dz = e.z - c.z;
      const lx = dx * c.ax + dz * c.az, lz = dx * c.bx + dz * c.bz;
      if (Math.abs(lx) < c.hx + 0.5 && Math.abs(lz) < c.hz + 0.5) {
        e.carHitT = simT;
        const d = Math.hypot(dx, dz) || 1;
        hitEnemy(e, dx / d, dz / d);
        if (e.state !== 'dead') hitEnemy(e, dx / d, dz / d);
        if (e.state !== 'dead' && Math.abs(c.speed) > 7) hitEnemy(e, dx / d, dz / d);   // fast hit: killed
        e.x += dx / d * 1.2; e.z += dz / d * 1.2; sfx.crash(0.5);
      }
    }
  }
  function heroPunch() {
    if (punchCool > 0 || hero.dead) return;
    if (back && (back.holdsLeg() || back.inDogFight())) { if (!hero.attack()) return; punchCool = 0.45; sfx.whoosh(); if (back.holdsLeg()) back.swingLeg(); else back.punchDogs(); if (back.inDogFight() && !back.holdsLeg()) { } return; }
    if (heldPart && !(boss.active && boss.held)) { if (!hero.attack()) return; punchCool = 0.45; sfx.whoosh(); swingPart(); return; }
    if (boss.active && boss.held) { punchCool = 0.45; throwIceCream(); return; }   // holding ice cream: ATTACK throws it
    if (!hero.attack()) return;
    punchCool = 0.45;
    sfx.whoosh();
    if (boss.active && !boss.asleep) bossPunched(boss.x - hero.x, boss.z - hero.z, Math.hypot(boss.x - hero.x, boss.z - hero.z));
    if (story.fightOn && !mooseState.dead) {
      const dx = moose.x - hero.x, dz = moose.z - hero.z, d = Math.hypot(dx, dz);
      const facing = (dx * Math.sin(hero.yaw) + dz * Math.cos(hero.yaw)) / (d || 1);
      if (d < 2.6 && facing > 0.2) {
        story.mooseHP = Math.max(0, story.mooseHP - 12.5);
        mooseState.hurtT = 0; sfx.hit(0.8); particles.dust(moose.x, groundAt(moose.x, moose.z) + 1.0, moose.z, 4);
        moose.x += dx / (d || 1) * 0.35; moose.z += dz / (d || 1) * 0.35;
        if (story.mooseHP <= 0) mooseDie(); else moosePlay('hit_react', true);
      }
    }
    for (const e of enemies) {
      if (!e.group || e.state === 'dead' || (e.road && !roadEnemyShown())) continue;
      const dx = e.x - hero.x, dz = e.z - hero.z, d = Math.hypot(dx, dz);
      const facing = (dx * Math.sin(hero.yaw) + dz * Math.cos(hero.yaw)) / (d || 1);
      if (d < 2.2 && facing > 0.2) { hitEnemy(e, dx / (d || 1), dz / (d || 1)); break; }
    }
  }
  function mooseDie() {
    mooseState.dead = true; mooseState.mode = 'dead'; moosePlay('death', true, 0.1);
    say('moose_m3_drunk_already');
    story.fightOn = false; story.stage = 'toCabin';
    mooseBar.classList.remove('show'); document.body.classList.remove('fight');
    world.circles = world.circles.filter((c) => c !== moose);
  }

  function stepMoose(dt) {
    if (!moose.group) return;
    const S = mooseState;
    S.hurtT += dt; punchCool -= dt;
    const dx = hero.x - moose.x, dz = hero.z - moose.z, d = Math.hypot(dx, dz);
    if (S.dead) return;
    if (story.stage !== 'moose') return;
    // moose intro: the real cutscene (js/cutscene.js). It plays moose_m3_intro and shelly_cp_threaten itself.
    if (!story.fightOn && story.introSeq) { moosePlay('idle'); if (d < 25) moose.yaw = Math.atan2(dx, dz); return; }
    if (!story.fightOn && d < 13 && mode === 'foot' && introStage >= 2) {
      story.introSeq = { step: 0 };
      const startFight = () => { story.introSeq = null; story.fightOn = true; mooseBar.classList.add('show'); document.body.classList.add('fight'); say('moose_m3_fill_me'); S.cool = 1.2; };
      playCutscene('level2_moose_intro', (r) => {
        story.introResult = { skipped: !!(r && r.skipped), player: r && r.player, moose: r && r.enemies && r.enemies[0] };
        if (r && r.player) { hero.place(r.player.x, r.player.z, r.player.yaw); heroToGround(); camYaw = r.player.yaw; camInit = false; }
        if (r && r.enemies && r.enemies[0]) { const e = r.enemies[0]; moose.x = e.x; moose.z = e.z; moose.yaw = e.yaw; }
        if (hero.group) hero.group.visible = mode === 'foot';
        if (moose.group) moose.group.visible = true;
        startFight();
      }).catch((e) => { console.warn('moose intro cutscene failed', e); startFight(); });
      return;
    }
    if (!story.fightOn) { moosePlay('idle'); if (d < 25) moose.yaw = Math.atan2(dx, dz); return; }
    // face Shelly unless charging
    const turnTo = (x, z, rate) => { const want = Math.atan2(x - moose.x, z - moose.z); let dd = want - moose.yaw; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); moose.yaw += dd * Math.min(1, rate * dt); };
    S.t += dt;
    if (S.mode === 'idle') {
      moosePlay('idle'); turnTo(hero.x, hero.z, 4); S.cool -= dt;
      if (S.cool <= 0 && d < 16) {
        S.mode = 'charge'; S.t = 0; S.hitDone = false; S.cx = dx / (d || 1); S.cz = dz / (d || 1);
        moosePlay('charge');
        if (!story.said.timefill && story.mooseHP <= 50) sayOnce('moose_m3_time_to_fill');
      }
    } else if (S.mode === 'charge') {
      turnTo(moose.x + S.cx, moose.z + S.cz, 3);
      const sp = 8.5;
      moose.x += S.cx * sp * dt; moose.z += S.cz * sp * dt;
      const dd = Math.hypot(hero.x - moose.x, hero.z - moose.z);
      if (!S.hitDone && dd < 1.6 && mode === 'foot') {
        S.hitDone = true;
        if (!hero.swimming) { hero.hurt(8, moose.x, moose.z, 6); sfx.hurt(); shake.add(0.4); if (hero.health <= 0) killHero(); }
      }
      // keep the moose in its clearing
      const gx = moose.x - RAILS.glade.x, gz = moose.z - RAILS.glade.z, gd = Math.hypot(gx, gz);
      if (S.t > 1.6 || (gd > RAILS.glade.r - 1 && !S.hitDone && S.t > 0.4) || gd > RAILS.glade.r + 1) { S.mode = 'recover'; S.t = 0; }
    } else if (S.mode === 'recover') {
      moosePlay('idle'); turnTo(hero.x, hero.z, 3);
      if (S.t > 1.1) { S.mode = 'idle'; S.cool = 1.0 + Math.random() * 0.8; }
    }
    // don't overlap Shelly
    const ddx = moose.x - hero.x, ddz = moose.z - hero.z, dl = Math.hypot(ddx, ddz);
    if (dl < 1.2 && dl > 1e-3) { moose.x = hero.x + ddx / dl * 1.2; moose.z = hero.z + ddz / dl * 1.2; }
  }

  // ---------- sunset: the real Four Hands sunset cutscene (level2_four_hands_sunset), replaces the fade + title card stand-in ----------
  // Trigger reach_cabin_treeline: 5 m circle at world (378.5, 2896.5). Plays once, skippable, subtitles on.
  const SUNSET_TRIGGER = { x: 378.5, z: 2896.5, r: 5, reach: 6.5 };   // 5 m circle; the rails path passes 5.3-5.7 m from its centre, so reaching it counts within 6.5 m
  const SUNSET_END = { x: 375.1, z: 2892.6 };                 // Shelly at the tree line, facing Four Hands and Alicia
  const FH_SEAT = { x: 345.04, z: 2881.055, yaw: -1.5708 };   // seated in the Adirondack chair, facing west
  const ALICIA_SPOT = { x: 342.9, z: 2882.2, yaw: 2.06 };
  const OBJ_WALK_UP = 'Walk up to Four Hands and Alicia';
  let fhStand = null, fhSit = null, fhSitMixer = null, fhFlash = null;
  async function seatFourHands() {
    // seated pose = the last frame of the cutscene's own Four Hands performance; flashlight in his left hand (same grip as the cutscene)
    try {
      if (!fhSit) {
        const g = await loader.loadAsync(BASE + 'four_hands_sunset_perf.glb');
        fhSit = g.scene;
        const clip = g.animations.find((c) => c.name === 'perf') || g.animations[0];
        if (clip) { fhSitMixer = new THREE.AnimationMixer(fhSit); fhSitMixer.clipAction(clip).play(); fhSitMixer.setTime(Math.max(0, clip.duration - 1e-3)); }
        fhSit.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
        const fl = (await loader.loadAsync(BASE + 'tactical_flashlight_web.glb')).scene;
        keepLod0(fl);
        let bone = null; fhSit.traverse((o) => { if (!bone && o.isBone && o.name === 'hand_l') bone = o; });
        if (bone) {
          fhFlash = new THREE.Group(); bone.add(fhFlash);
          fhFlash.position.set(0.0081, 0.1068, 0.0154);
          fhFlash.rotateX(2.6253).rotateY(0.8114).rotateZ(1.9373);
          fhFlash.add(fl);
        }
      }
      if (fhSit && fourHands.group && fhSit.parent !== fourHands.group) {
        if (!fhStand) fhStand = fourHands.group.children[0];
        if (fhStand) fhStand.visible = false;
        fourHands.group.add(fhSit);
      }
      fourHands.seated = true;
    } catch (e) { console.warn('seated Four Hands failed', e); }
  }
  function standFourHands() {   // chase: back to the standing/running model
    if (!fourHands.seated) return;
    fourHands.seated = false;
    if (fhSit && fhSit.parent) fhSit.parent.remove(fhSit);
    if (fhStand) fhStand.visible = true;
  }
  function startSunset() {
    if (story.sunsetStarted) return;
    story.sunsetStarted = true;
    story.stage = 'sunset';
    const hide = [hero.group, moose.group, fourHands.group, alicia.group, ...enemies.filter((e) => e.state !== 'dead').map((e) => e.group)].filter(Boolean);
    const finish = (r) => {
      story.sunsetResult = { skipped: !!(r && r.skipped) };
      const yaw = Math.atan2(FH_SEAT.x - SUNSET_END.x, FH_SEAT.z - SUNSET_END.z);
      hero.place(SUNSET_END.x, SUNSET_END.z, yaw); heroToGround(); camYaw = yaw; camInit = false;
      fourHands.x = FH_SEAT.x; fourHands.z = FH_SEAT.z; fourHands.yaw = FH_SEAT.yaw;
      alicia.x = ALICIA_SPOT.x; alicia.z = ALICIA_SPOT.z; alicia.yaw = ALICIA_SPOT.yaw;
      seatFourHands();
      setDusk(1);   // Level 2 stays at sunset after the scene
      if (hero.group) hero.group.visible = mode === 'foot';
      story.sunsetDone = true; story.stage = 'talk'; story.talkReadyAt = simT + 0.3;
      setObjective(OBJ_WALK_UP);
    };
    // the cutscene's positions are world coordinates, so no woods anchor offset
    playCutscene('level2_four_hands_sunset', finish, { anchor: { x: 0, y: 0, z: 0, yaw: 0 }, hide }).catch((e) => { console.warn('sunset cutscene failed', e); finish(null); });
  }

  const hemiL = scene.children.find((o) => o.isHemisphereLight), sunL = scene.children.find((o) => o.isDirectionalLight);
  function setDusk(k) {   // 0 = late afternoon, 1 = sunset, 2 = dark
    const sky = new THREE.Color(k < 1 ? 0xb7b9c4 : 0xb7b9c4).lerp(new THREE.Color(0xd98a5a), Math.min(1, k)).lerp(new THREE.Color(0x070a14), Math.max(0, k - 1));
    scene.background.copy(sky); scene.fog.color.copy(sky);
    if (hemiL) hemiL.intensity = 1.6 - 0.45 * Math.min(1, k) - 1.0 * Math.max(0, k - 1);
    if (sunL) { sunL.intensity = 1.6 - 0.3 * Math.min(1, k) - 1.2 * Math.max(0, k - 1); sunL.color.setHex(k < 1 ? 0xffd2a8 : 0xff9a5a); }
    scene.fog.near = k >= 2 ? 6 : 45; scene.fog.far = k >= 2 ? 40 : 300;
  }

  // ---------- talk (peptides fight), argument loop ----------
  const TALK = ['shelly_m3_peptides', 'alicia_m3_thank_you', 'fourhands_m3_peptides_explained', 'alicia_m3_loses_it', 'fourhands_m3_dont_do_that'];
  const ARGUE = ['fourhands_m3_argue_01', 'alicia_m3_argue_01', 'fourhands_m3_argue_02', 'alicia_m3_argue_02', 'fourhands_m3_argue_03', 'alicia_m3_argue_03'];
  function stepTalk(dt) {
    if (story.stage === 'talk' && simT > (story.talkReadyAt || 0) && mode === 'foot') {
      const d = Math.min(Math.hypot(hero.x - fourHands.x, hero.z - fourHands.z), Math.hypot(hero.x - alicia.x, hero.z - alicia.z));
      if (d < 6 && back && !back.topicDone()) return;   // Dec 19: the topic picker starts the peptides talk
      if (d < 6) {
        story.stage = 'talking'; story.talkStep = 0;
        const dur = say(TALK[0]);
        story.talkWait = sfx.on ? 0.45 : dur + 0.45;
        if (railsOn) setObjective(OBJ_M2);
      }
    } else if (story.stage === 'talking') {
      if (say.playing()) { story.talkWait = Math.max(story.talkWait || 0, 0.45); }
      else {
        story.talkWait = (story.talkWait || 0) - dt;
        if (story.talkWait <= 0) {
          story.talkStep++;
          if (story.talkStep < TALK.length) {
            const dur = say(TALK[story.talkStep]);
            story.talkWait = sfx.on ? 0.45 : dur + 0.45;
          } else { story.stage = 'arguing'; story.argueT = 0.6; story.argueI = 0; }
        }
      }
    }
    if (story.stage === 'arguing' && !interiorOn) {   // outside chatter pauses while Shelly searches the cabin
      if (say.playing()) { story.argueT = Math.max(story.argueT, 0.45); }
      else {
        story.argueT -= dt;
        if (story.argueT <= 0) {
          const dur = say(ARGUE[story.argueI % ARGUE.length]);
          story.argueI++;
          story.argueT = sfx.on ? 0.45 : dur + 0.45;
        }
      }
    }
  }


  // ---------- cabin search: 5 spots (story/missions.md Mission 2 step 5, Lenny Dec 16) ----------
  // Easy to change: edit this list. kind: 'door' swings on its hinge, 'drawer' slides to its _open empty, 'pillow' lifts.
  // node names are from the interior model; 'front_door' means the cabin's own front door (there is no closet in the model).
  const CABIN_SPOTS = [
    { id: 'closet',    kind: 'door',   node: 'front_door',          label: 'Six identical tactical vests on hangers, nothing else.' },
    { id: 'kitchen',   kind: 'drawer', node: 'drawer_kitchen_01',   label: 'A can of baked beans and a framed "masters degree" printed on regular printer paper.' },
    { id: 'bathroom',  kind: 'door',   node: 'door_bathroom',       swing: -Math.PI / 2, label: 'One scented candle and one rose on the sink.' },
    { id: 'nightstand',kind: 'drawer', node: 'drawer_nightstand_01', label: 'A backup flashlight. Shelly clicks it; dead batteries.' },
    { id: 'pillows',   kind: 'pillow', node: null, local: [3.95, -0.45], label: 'The tactical flashlight.', flashlight: true },
  ];
  const BEDROOM_LINE = 'shelly_m3_cabin_smell';   // plays once, first time Shelly walks into the bedroom
  const BEDROOM_ZONE = { x0: 2.2, x1: 4.4, z0: -1.7, z1: 0.56 };   // interior_bedroom footprint, local cabin coords
  const spots = [];
  let nearSpot = null, bedroomSaid = false;
  const pillows = [];   // fallback blocks only
  let pillowLift = null;
  const PILLOW_Y = 0.95 + 0.56;   // mattress top under the pillows
  function toLocal(x, z) { const c = Math.cos(CABIN_ROT), sn = Math.sin(CABIN_ROT), dx = x - W.cabin.position[0], dz = z - W.cabin.position[2]; return [c * dx - sn * dz, sn * dx + c * dz]; }
  function fromLocal(lx, lz) { const c = Math.cos(CABIN_ROT), sn = Math.sin(CABIN_ROT); return [W.cabin.position[0] + c * lx + sn * lz, W.cabin.position[2] - sn * lx + c * lz]; }
  function note(text) { const el = $('subtitle'); el.textContent = text; el.dataset.key = 'note'; el.classList.add('show'); clearTimeout(note.t); note.t = setTimeout(() => el.classList.remove('show'), 4500); }
  function hingeFor(door, hinge) {
    if (!hinge) {   // front door: no hinge empty, put one on the door's left edge
      hinge = new THREE.Group();
      const box = new THREE.Box3().setFromObject(door);
      const inv = new THREE.Matrix4().copy(door.parent.matrixWorld).invert();
      const edge = new THREE.Vector3(box.min.x, box.min.y, (box.min.z + box.max.z) / 2).applyMatrix4(inv);
      hinge.position.copy(edge); door.parent.add(hinge);
    }
    hinge.attach(door);
    return hinge;
  }
  function setupSpots() {
    interior.updateMatrixWorld(true);
    for (const S of CABIN_SPOTS) {
      const sp = { ...S, open: 0, opened: false };
      if (S.node === 'front_door') {
        sp.obj = cabinG.scene.getObjectByName('cabin_door_LOD0');
        if (sp.obj) { interior.attach(sp.obj); sp.hinge = hingeFor(sp.obj, null); sp.swing = Math.PI / 2; }
      } else if (S.node) {
        sp.obj = interior.getObjectByName(S.node);
        if (sp.obj && S.kind === 'door') { sp.hinge = hingeFor(sp.obj, interior.getObjectByName(S.node + '_hinge')); sp.swing = S.swing || Math.PI / 2; sp.baseRot = sp.hinge.rotation.y; }
        if (sp.obj && S.kind === 'drawer') { sp.closed = sp.obj.position.clone(); const o = interior.getObjectByName(S.node + '_open'); sp.openPos = o ? o.position.clone() : sp.closed.clone().add(new THREE.Vector3(0, 0, -0.35)); }
      }
      if (S.kind === 'pillow') {
        pillowLift = new THREE.Group(); pillowLift.position.set(S.local[0], PILLOW_Y, S.local[1]); interior.add(pillowLift);
      }
      if (S.local) sp.local = S.local;
      else if (sp.obj) { const v = new THREE.Vector3(); interior.updateMatrixWorld(true); sp.obj.getWorldPosition(v); const l = interior.worldToLocal(v.clone()); sp.local = [l.x, l.z]; }
      else sp.local = [0, 0];
      if (S.node === 'front_door') sp.local = [-1.3, -1.2];
      if (S.node === 'door_bathroom') sp.local = [2.55, 0.1];
      if (S.node === 'door_bedroom') sp.local = [1.6, -1.3];
      if (S.kind === 'drawer' && sp.obj) { if (S.node === 'drawer_nightstand_01') sp.local = [sp.local[0] - 0.9, sp.local[1]]; else sp.local = [sp.local[0], sp.local[1] - 0.9]; }
      spots.push(sp);
    }
  }
  // GGC-70 (Lenny's phone playtest): the pillows used to hand over the flashlight only in the 'arguing' stage. Shelly can walk in as soon
  // as the sunset scene ends ('talk') or while the peptides talk is running ('talking'); then the pillows opened, said "The tactical
  // flashlight." and gave nothing, and since the spot stays open it could never be taken again, so the chase never started.
  const flashlightTakeable = () => !story.hasLight && (story.stage === 'talk' || story.stage === 'talking' || story.stage === 'arguing');
  function openSpot(sp) {
    sp.opened = true;
    note(sp.label);
    if (sp.flashlight && flashlightTakeable()) takeFlashlight();
    sfx.ting ? sfx.ting(700, 0.2) : sfx.hit(0.2);
  }
  function stepSpots(dt) {
    nearSpot = null;
    if (!interiorOn || !interior) return;
    let bd = 1.5;
    for (const sp of spots) {
      if (sp.open < 1 && sp.opened) sp.open = Math.min(1, sp.open + dt * 2.2);
      const k = sp.open * sp.open * (3 - 2 * sp.open);
      if (sp.kind === 'door' && sp.hinge) sp.hinge.rotation.y = (sp.baseRot || 0) + sp.swing * k;
      if (sp.kind === 'drawer' && sp.obj) sp.obj.position.lerpVectors(sp.closed, sp.openPos, k);
      if (sp.kind === 'pillow') {
        if (pillowLift) { pillowLift.rotation.x = -1.0 * k; pillowLift.position.y = PILLOW_Y + 0.12 * k; }
        for (const m of pillows) { m.rotation.z = -0.9 * k; m.position.y = 0.95 + 0.62 + 0.18 * k; }
      }
      if (sp.reveal) for (const m of sp.reveal) m.visible = !!sp.opened;
      if (sp.flashlight && sp.opened && flashlightTakeable()) takeFlashlight();   // safety net: an opened pillow spot always hands over the light
      const [wx, wz] = fromLocal(sp.local[0], sp.local[1]);
      const d = Math.hypot(hero.x - wx, hero.z - wz);
      if (d < 1.5 && !sp.opened && d < bd) { bd = d; nearSpot = sp; }   // nearest spot that is still closed
    }
    const [lx, lz] = toLocal(hero.x, hero.z);
    if (!bedroomSaid && lx > BEDROOM_ZONE.x0 && lx < BEDROOM_ZONE.x1 && lz > BEDROOM_ZONE.z0 && lz < BEDROOM_ZONE.z1) { bedroomSaid = true; say(BEDROOM_LINE); }
  }

  // ---------- cabin search props (Forge 2, copied into models/l2/) ----------
  async function loadCabinProps() {
    const get = async (n, ext = '_web.glb') => { try { return (await loader.loadAsync(BASE + n + ext)).scene; } catch (e) { console.warn('prop missing', n); return null; } };
    const spot = (id) => spots.find((s) => s.id === id);
    const put = (obj, parent, x, y, z, ry = 0) => { if (!obj) return null; obj.position.set(x, y, z); obj.rotation.y = ry; parent.add(obj); return obj; };
    const [vest, beans, frame, candle, rose, backup, real, pillowM] = await Promise.all(['tactical_vest_hanger', 'baked_beans_can', 'master_degree_frame', 'scented_candle', 'single_rose', 'backup_flashlight', 'tactical_flashlight', 'cabin_pillow'].map((n) => get(n, n === 'tactical_flashlight' ? '.glb' : '_web.glb')));
    if (pillowLift) {
      if (pillowM) { pillowM.rotation.y = Math.PI / 2; pillowLift.add(pillowM); }
      else { const mat = new THREE.MeshLambertMaterial({ color: 0xf2f2ee }); for (const dz of [-0.28, 0.28]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.5), mat); m.position.set(0, 0.06, dz); pillowLift.add(m); pillows.push(m); } }
    }
    interior.updateMatrixWorld(true);
    // 1. front closet = the front door: six vests on hangers in a row just inside the door, shown once it opens
    const cl = spot('closet');
    if (cl && vest) {
      cl.reveal = [];
      for (let i = 0; i < 6; i++) {
        const v = i ? vest.clone(true) : vest;
        v.scale.setScalar(0.8);
        put(v, interior, -3.86, 2.45, -1.45 + i * 0.27, Math.PI / 2);   // hung in a row on the west wall beside the front door
        v.visible = false; cl.reveal.push(v);
      }
    }
    // 2. kitchen drawer: beans can + framed degree, ride with the drawer
    const ki = spot('kitchen');
    if (ki && ki.obj) {
      ki.obj.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(ki.obj.matrixWorld).invert();
      const at = (o, x, y, z, ry) => { if (!o) return; const p = interior.localToWorld(new THREE.Vector3(x, y, z)).applyMatrix4(inv); put(o, ki.obj, p.x, p.y, p.z, ry); };
      at(beans, -1.55, 1.66, 1.33);
      at(frame, -1.36, 1.66, 1.36, Math.PI);
    }
    // 3. bathroom: candle + rose on the sink (top of the vanity), shown once the door opens
    const ba = spot('bathroom');
    if (ba) { ba.reveal = []; for (const [o, x] of [[candle, 2.33], [rose, 2.57]]) { if (!o) continue; put(o, interior, x, 1.69, 1.45); o.visible = false; ba.reveal.push(o); } }
    // 4. nightstand drawer: backup flashlight, rides with the drawer
    const ns = spot('nightstand');
    if (ns && ns.obj && backup) {
      ns.obj.updateMatrixWorld(true);
      const p = interior.localToWorld(new THREE.Vector3(4.14, 1.33, -1.2)).applyMatrix4(new THREE.Matrix4().copy(ns.obj.matrixWorld).invert());
      put(backup, ns.obj, p.x, p.y, p.z, Math.PI / 2);
    }
    // 5. under the pillows: THE tactical flashlight, shown when the pillows lift
    const pi = spot('pillows');
    if (pi && real) { const g = new THREE.Group(); real.rotation.set(Math.PI / 2, 0, 0.6); g.add(real); put(g, interior, 3.95, 0.95 + 0.6, -0.45); g.visible = false; pi.reveal = [g]; }
  }

  // ---------- cabin interior + flashlight ----------
  function setInterior(on) {
    if (interiorOn === on || !interior) return;
    interiorOn = on; interior.visible = on;
    cabinG.scene.visible = !on;
    if (cabinBox) { if (on) world.boxes = world.boxes.filter((b) => b !== cabinBox); else if (!world.boxes.includes(cabinBox)) world.boxes.push(cabinBox); }
  }
  let cabinDoorNear = false;
  const cabinCanEnter = () => story.stage !== 'moose' && story.stage !== 'toCabin' && story.stage !== 'sunset' && !story.hasLight;
  function enterCabin() { setInterior(true); if (interiorOn) { hero.x = CABIN_IN[0]; hero.z = CABIN_IN[1]; cabinDoorNear = false; } }
  // Dec 20: while Shelly is inside, the walls on the overhead camera's side (south wall + west wall) fade so the room is fully visible
  let cabinWallMats = null, cabinWallK = 0;
  const _cwv = new THREE.Vector3(), _cwn = new THREE.Vector3();
  function prepCabinWalls() {
    if (cabinWallMats || !interior) return;
    cabinWallMats = [];
    const cc = Math.cos(CABIN_ROT), cs = Math.sin(CABIN_ROT);
    const toL = (v) => { const dx = v.x - W.cabin.position[0], dz = v.z - W.cabin.position[2]; return [cc * dx - cs * dz, cs * dx + cc * dz]; };
    interior.updateMatrixWorld(true);
    interior.traverse((o) => {
      if (!o.isMesh || !o.geometry || /ceiling|collision|fh_floor_skirt/i.test(o.name) || /^door_|^drawer_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, nrm = g.attributes.normal, idx = g.index;
      if (!pos || !nrm) return;
      const triCount = (idx ? idx.count : pos.count) / 3;
      const wall = [], rest = [];
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (let t = 0; t < triCount; t++) {
        const ids = [0, 1, 2].map((k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k));
        a.fromBufferAttribute(pos, ids[0]).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, ids[1]).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(pos, ids[2]).applyMatrix4(o.matrixWorld);
        _cwv.copy(a).add(b).add(c).multiplyScalar(1 / 3);
        const [lx, lz] = toL(_cwv);
        const wy = _cwv.y - interior.position.y;
        // GGC-70: a tall wall quad is two big triangles whose centres can sit under 1 m; fade by "is it a wall face" so no opaque half-wall is left in front of the closer camera
        _cwn.subVectors(b, a).cross(c.clone().sub(a)).normalize();
        const wallFace = Math.abs(_cwn.y) < 0.6;
        const south = lz < -1.55 && (wy > 1.0 || wallFace), west = lx < -3.8 && (wy > 1.0 || wallFace);
        (south || west ? wall : rest).push(...ids);
      }
      if (!wall.length) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const fadeMats = mats.map((m) => { const f = m.clone(); f.transparent = true; f.depthWrite = true; f.side = THREE.DoubleSide; return f; });
      o.userData.cwOrig = o.material; o.userData.cwFade = mats.concat(fadeMats);   // group 0 = rest (original), group 1 = camera-side walls (faded)
      const all = rest.concat(wall);
      g.setIndex(all); g.clearGroups(); g.addGroup(0, rest.length, 0); g.addGroup(rest.length, wall.length, 1);
      cabinWallMats.push({ o, fadeMats, base: mats.map((m) => m.opacity) });
    });
  }
  function stepCabinWalls(dt) {
    if (!interior) return;
    if (interiorOn) prepCabinWalls();
    if (!cabinWallMats) return;
    cabinWallK += ((interiorOn ? 1 : 0) - cabinWallK) * (1 - Math.exp(-6 * dt));
    for (const w of cabinWallMats) {
      const on = cabinWallK > 0.01;
      const want = on ? w.o.userData.cwFade : w.o.userData.cwOrig;
      if (w.o.material !== want) w.o.material = want;
      if (on) for (const m of w.fadeMats) { m.opacity = 1 - 0.82 * cabinWallK; m.depthWrite = cabinWallK < 0.5; }
    }
  }
  function stepCabin(dt) {
    if (!interior) return;
    stepCabinWalls(dt);
    const din = Math.hypot(hero.x - CABIN_IN[0], hero.z - CABIN_IN[1]);
    const ddoor = Math.hypot(hero.x - CABIN_DOOR[0], hero.z - CABIN_DOOR[1]);
    cabinDoorNear = !interiorOn && ddoor < 2.6 && cabinCanEnter() && mode === 'foot';   // Dec 19: no auto-enter; press OPEN DOOR
    if (!interiorOn && interior && cabinBox && !world.boxes.includes(cabinBox)) world.boxes.push(cabinBox);
    if (interiorOn && din > 2.2) {
      const cc = Math.cos(CABIN_ROT), cs = Math.sin(CABIN_ROT), hlz = cs * (hero.x - W.cabin.position[0]) + cc * (hero.z - W.cabin.position[2]);
      if (hlz < -1.95 && Math.hypot(hero.x - CABIN_DOOR[0], hero.z - CABIN_DOOR[1]) < 2.2) { setInterior(false); hero.x = CABIN_DOOR[0]; hero.z = CABIN_DOOR[1] - 1.2; }
      else {
        const c = Math.cos(CABIN_ROT), sn = Math.sin(CABIN_ROT), dx = hero.x - W.cabin.position[0], dz = hero.z - W.cabin.position[2];
        let lx = c * dx - sn * dz, lz = sn * dx + c * dz;
        lx = Math.max(-4.3, Math.min(4.1, lx)); lz = Math.max(-2.6, Math.min(1.6, lz));
        hero.x = W.cabin.position[0] + c * lx + sn * lz; hero.z = W.cabin.position[2] - sn * lx + c * lz;
      }
    }
    if (flashProp) flashProp.visible = false;
    stepSpots(dt);
    // GGC-70: never stall in the cabin with the light in hand: after a few seconds Four Hands bursts in and Shelly is pushed out the door
    if (story.stage === 'hasLight' && interiorOn && !cutscenePlaying()) {
      story.lightInT = (story.lightInT || 0) + dt;
      if (story.lightInT > 3.5 && !story.lightWarned) { story.lightWarned = true; note('FOUR HANDS IS COMING!  RUN OUT THE DOOR!'); }
      if (story.lightInT > 8) { setInterior(false); hero.x = CABIN_DOOR[0]; hero.z = CABIN_DOOR[1] - 1.2; heroToGround(); }
    }
  }
  function takeFlashlight() {
    story.hasLight = true; if (flashProp) flashProp.visible = false;
    if (heldModel) heldModel.visible = true;
    story.stage = 'hasLight'; story.lightInT = 0;   // the talk / argument loops stop with the stage change
    setObjective('Get out of the cabin! Four Hands is coming');
    sfx.ting ? sfx.ting(900, 0.3) : sfx.hit(0.3);
  }

  // ---------- chase ----------
  const chase = { active: false, ended: false, lastX: 0, lastZ: 0 };
  const FH_RUN = 5.3;
  let fhRun = null, fhIdle = null;
  function startChase() {
    chase.active = true; story.stage = 'chase'; setObjective(OBJ_TAJ);
    standFourHands();
    chase.lastX = hero.x; chase.lastZ = hero.z; chase.walked = 0;
    story.chaseLineT = 0.2; story.chaseLineI = 0; story.shitBagSaid = false;
    setDusk(2);
    railsOn = true; RAILS.mode = 'chase';
    if (fourHands.mixer && !fhRun) {
      const rc = fhG_anims.find((a) => /^run$/i.test(a.name)); if (rc) fhRun = fourHands.mixer.clipAction(rc);
      const ic = fhG_anims.find((a) => /idle/i.test(a.name)); if (ic) fhIdle = fourHands.mixer.clipAction(ic);
    }
    if (fhRun) { fhRun.reset().play(); if (fhIdle) fhIdle.crossFadeTo(fhRun, 0.2, false); }
    chase.startX = hero.x; chase.startZ = hero.z; chase.startYaw = hero.yaw;
    if (ghChase) ghChase.start();
  }
  const CHASE_LINES = ['fourhands_m4_chase_01', 'fourhands_m4_chase_02', 'fourhands_m4_chase_03', 'fourhands_m4_chase_04', 'fourhands_m4_chase_05'];
  function stepChase(dt) {
    if (story.stage === 'hasLight' && !interiorOn && mode === 'foot') startChase();
    if (!chase.active) return;
    if (ghChase && (ghChase.caught() || ghChase.inCutaway())) { ghChase.step(dt); return; }
    story.chaseLineT -= dt; if (ghChase && ghChase.linesBusy()) story.chaseLineT = Math.max(story.chaseLineT, 3);   // let the drop lines finish first
    if (story.chaseLineT <= 0) {
      let line = CHASE_LINES[story.chaseLineI % CHASE_LINES.length]; story.chaseLineI++;
      if (line === 'fourhands_m4_chase_03') {   // Dec 20: "shit bag" only once per chase run
        if (story.shitBagSaid) { line = CHASE_LINES[story.chaseLineI % CHASE_LINES.length]; story.chaseLineI++; }
        else story.shitBagSaid = true;
      }
      say(line); story.chaseLineT = 6.5; story.lastChaseLine = line;
    }
    // progress: distance Shelly has covered since the chase began
    // progress = furthest point reached along the chase route (north), so dying and restarting at the tree doesn't count
    if (!hero.dead && deadT < 0) { const n = nearestOnPath(hero.x, hero.z); let prog = 0; const P = RAILS.chasePath;
      for (let i = 0; i < n.i; i++) prog += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      prog += n.t * Math.hypot(P[n.i + 1][0] - P[n.i][0], P[n.i + 1][1] - P[n.i][1]);
      chase.walked = Math.max(chase.walked, prog); }
    // Four Hands runs after Shelly
    const dx = hero.x - fourHands.x, dz = hero.z - fourHands.z, d = Math.hypot(dx, dz);
    if (d > 1.3) {
      const sp = Math.min(FH_RUN, d / dt * 0.5 + 2.0) * (d > 14 ? 1.25 : 1);   // catches up when far behind
      fourHands.x += dx / d * sp * dt; fourHands.z += dz / d * sp * dt;
      fourHands.yaw = Math.atan2(dx, dz);
    } else if (mode === 'foot' && !hero.swimming && story.caught <= 0 && !ghChase) {
      story.caught = 2.5; hero.hurt(6, fourHands.x, fourHands.z, 7); sfx.hurt(); if (hero.health <= 0) killHero();
    }
    story.caught -= dt;
    // chase end: the out-of-breath cutscene at the 200 m point (radius 4 around Four Hands' stop point), replaces the old plain endChase()
    if (ghChase) ghChase.step(dt);
    if (ghChase && (ghChase.blocksEnd() || ghChase.caught())) return;   // Guitar Hero chase: ends only after drop 4
    if (chase.walked >= CHASE_END_M || Math.hypot(hero.x - CHASE_END_ZONE.x, hero.z - CHASE_END_ZONE.z) < CHASE_END_ZONE.r) startChaseEnd();
  }

  // ---------- chase end (level2_four_hands_out_of_breath, 11.4 s) -> sunrise (level2_sunrise, 10 s, plays after it via its after_cutscene trigger) ----------
  // The two scenes were authored in world coordinates at the old 200 m point (216.52, 2771.23). With the chase at 150 m they play
  // 50 m earlier on the same straight stretch of RAILS.chasePath: a pure shift (no turn), CS_SHIFT, applied through the cutscene
  // anchor and to the hand-off spots below. The terrain there matches the old spot to within 0.15 m under the actors.
  const CS_AUTHORED = { x: 216.52, z: 2771.23 };
  const CS_SHIFT = (() => {
    const P = RAILS.chasePath; let acc = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      if (acc + l >= CHASE_END_M) { const t = (CHASE_END_M - acc) / l, x = P[i][0] + t * (P[i + 1][0] - P[i][0]), z = P[i][1] + t * (P[i + 1][1] - P[i][1]);
        return { x: x - CS_AUTHORED.x, z: z - CS_AUTHORED.z, y: groundAt(x, z) - groundAt(CS_AUTHORED.x, CS_AUTHORED.z) }; }
      acc += l;
    }
    return { x: 0, y: 0, z: 0 };
  })();
  const shiftCS = (o) => ({ ...o, x: o.x + CS_SHIFT.x, z: o.z + CS_SHIFT.z });
  const CHASE_END_ZONE = shiftCS({ x: 216.52, z: 2771.23, r: 4 });
  const CHASE_END_SHELLY = shiftCS({ x: 202.23, z: 2762.60, yaw: 4.1692 });
  const SUNRISE_SHELLY = shiftCS({ x: 197.95, z: 2760.02, yaw: -2.114 });
  const FH_WINDED = shiftCS({ x: 216.52, z: 2771.23, yaw: -2.114 });
  const OBJ_TAJ = 'Head through the dark woods to Uncle Paul\'s house, the Taj Ma"Paul"';
  const OBJ_BILL_KEY = "Check Bill's cabin for a spare key";
  // morning = the sunrise cutscene's last environment key (used if the scene could not give it)
  const MORNING = { sky: 0xf6dcc8, fog: 0xe2d6c8, hemiSky: 0xffe2c0, hemiGround: 0x7a6448, hemiI: 2.1, sunColor: 0xffc27a, sunI: 3.3, sunPos: [-80, 30, 45] };
  function setMorning(look) {   // morning light for the rest of Level 2 (onEnd.timeOfDay: morning, keepForRestOfLevel)
    const g = look && look.skyGradient ? look.skyGradient.reduce((b, s) => (Math.abs(s[0] - 0.5) < Math.abs(b[0] - 0.5) ? s : b)) : null;
    const sky = g ? g[1] : new THREE.Color(MORNING.sky);
    scene.background.copy(sky);
    scene.fog.color.copy(look && look.fog ? look.fog.color : new THREE.Color(MORNING.fog));
    scene.fog.near = 60; scene.fog.far = 300;   // the game's own draw distance (tiles stream within 300 m)
    if (hemiL) { hemiL.color.copy(look && look.hemi ? look.hemi.sky : new THREE.Color(MORNING.hemiSky)); hemiL.groundColor.copy(look && look.hemi ? look.hemi.ground : new THREE.Color(MORNING.hemiGround)); hemiL.intensity = look && look.hemi ? look.hemi.intensity : MORNING.hemiI; }
    if (sunL) { sunL.color.copy(look && look.sun ? look.sun.color : new THREE.Color(MORNING.sunColor)); sunL.intensity = look && look.sun ? look.sun.intensity : MORNING.sunI; sunL.position.fromArray(look && look.sun ? look.sun.position : MORNING.sunPos); }
    story.timeOfDay = 'morning';
  }
  function applyChaseEnd() {
    if (story.chaseEndDone) return;
    story.chaseEndDone = true;
    if (say.stop) say.stop();
    hero.place(CHASE_END_SHELLY.x, CHASE_END_SHELLY.z, CHASE_END_SHELLY.yaw); heroToGround(); camYaw = CHASE_END_SHELLY.yaw; camInit = false;
    fourHands.x = FH_WINDED.x; fourHands.z = FH_WINDED.z; fourHands.yaw = FH_WINDED.yaw; fourHands.tired = true;   // left behind, bent over and winded
    if (fhRun) fhRun.stop(); if (fhIdle) fhIdle.reset().play();
    story.mission2Complete = true; story.mission = 3; story.objectiveId = 'go_to_taj_ma_paul';
    story.stage = 'free'; setObjective(OBJ_TAJ);   // woods stay dark (setDusk(2) from the chase)
  }
  function applySunrise(r) {
    if (story.sunriseDone) return;
    story.sunriseDone = true;
    if (say.stop) say.stop();
    hero.place(SUNRISE_SHELLY.x, SUNRISE_SHELLY.z, SUNRISE_SHELLY.yaw); heroToGround(); camYaw = SUNRISE_SHELLY.yaw; camInit = false;
    setMorning(r && r.endLook);
    // Sunrise v4 (Dec 19): Shelly throws the flashlight away at the end (onEnd.flashlight held:false, thrown:true), also when skipped
    story.hasLight = false; story.lightOn = false; if (heldModel) heldModel.visible = false;
    story.objectiveId = 'go_to_taj_ma_paul'; story.stage = 'free'; setObjective(OBJ_TAJ);
    document.body.classList.remove('ghchase');
  }
  function startChaseEnd() {
    if (story.chaseEndStarted) return;
    story.chaseEndStarted = true;
    if (say.stop) say.stop();
    chase.active = false; chase.ended = true; story.stage = 'chaseEnd';
    document.body.classList.add('ghchase');   // Dec 20: controls stay hidden through out-of-breath + sunrise; normal control only after the sun comes up
    story.part2 = true; streamHouses(hero.x, hero.z); streamCars(hero.x, hero.z);   // Part 2 houses/cars load while the two scenes play
    railsOn = false; setObjective(''); arrow.visible = false; hudArrow.style.display = 'none';
    const hide = [hero.group, fourHands.group, moose.group, alicia.group, ...enemies.filter((e) => e.state !== 'dead').map((e) => e.group)].filter(Boolean);
    const onScene = (r) => { if (r && r.id === 'level2_four_hands_out_of_breath') applyChaseEnd(r); else if (r && r.id === 'level2_sunrise') applySunrise(r); };
    // world-coordinate scenes (no woods anchor); the sunrise is chained by playCutscene (trigger after_cutscene), also after a skip
    playCutscene('level2_four_hands_out_of_breath', onScene, { anchor: { x: CS_SHIFT.x, y: CS_SHIFT.y, z: CS_SHIFT.z, yaw: 0 }, hide, groundAt })
      .catch((e) => { console.warn('chase end / sunrise cutscene failed', e); applyChaseEnd(null); applySunrise(null); });
  }
  function endChase() { startChaseEnd(); }   // old name kept for anything that still calls it

  const TAJ = LANDMARKS.find((l) => l.id === 'taj_ma_paul'), BILL = LANDMARKS.find((l) => l.id === 'bill_cabin');
  const TAJ_DOOR = TAJ && TAJ.marks.front_door_interact ? { x: TAJ.marks.front_door_interact[0], z: TAJ.marks.front_door_interact[1] } : null;
  const TAJ_STAIRS = TAJ && TAJ.marks.chase_end_stairs_bottom ? { x: TAJ.marks.chase_end_stairs_bottom[0], z: TAJ.marks.chase_end_stairs_bottom[1] } : TAJ_DOOR;   // bottom of the north front stairs
  const BILL_DOOR = BILL && BILL.marks.shelly_door_approach_spot ? { x: BILL.marks.shelly_door_approach_spot[0], z: BILL.marks.shelly_door_approach_spot[1] } : null;
  const TOKEN_HOUSES = [
    { key: 'mary', id: 'h1_955_west_side_rd', name: 'MARY' },
    { key: 'dom', id: 'h4_1090_west_side_rd', name: 'DOM' },
    { key: 'chuck', id: 'h3_cape_herbert_ln', name: 'CHUCK' },
    { key: 'mort', id: 'h2_west_side_rd_west', name: 'MORT' },
    { key: 'jim', id: 'h5_1179_west_side_rd', name: 'JIM' },
  ].map((t) => { const h = W.houses.find((x) => x.id === t.id); return h ? { ...t, x: h.position[0], z: h.position[2] } : null; }).filter(Boolean);
  function part2Target() {   // where the compass arrow and the map marker point
    if (back && back.inScene && back.inScene()) return null;
    if (story.missingTokensMarked || story.objectiveId === 'find_missing_tokens') {
      const toks = story.tokens || {};
      const rem = TOKEN_HOUSES.filter((h) => !toks[h.key]);
      if (rem.length > 0) {
        const ox = cur ? cur.car.x : hero.x, oz = cur ? cur.car.z : hero.z;
        let best = rem[0], bd = Infinity;
        for (const h of rem) { const d = Math.hypot(h.x - ox, h.z - oz); if (d < bd) { bd = d; best = h; } }
        return { x: best.x, z: best.z, label: 'token:' + best.key, name: best.name };
      }
      if (TAJ_DOOR || TAJ_STAIRS) return { ...(TAJ_DOOR || TAJ_STAIRS), label: 'taj' };
    }
    if (story.stage === 'free' && story.sunriseDone && TAJ_STAIRS) return { ...TAJ_STAIRS, label: 'taj' };
    if (story.stage === 'toBill' && BILL_DOOR) return { ...BILL_DOOR, label: 'bill' };
    if (boss.active && boss.phase === 2 && !boss.asleep && !boss.held && boss.fridge && boss.state === 'fight') return { x: boss.fridge.x, z: boss.fridge.z, label: 'bill' };
    if (boss.asleep && !boss.keyTaken) return { x: boss.x, z: boss.z, label: 'bill' };
    if (story.georgeMet && !story.hasPeptides && !story.georgeBossDone) { const a = HERMIT.anchor; return { x: a[0], z: a[2], label: 'hermit' }; }   // Alicia's hut, on foot or driving
    return (back && back.target && back.target()) || null;   // GGC-81: Paul's key -> George at the Taj door -> the hermit -> back to George
  }
  function stepPart2(dt) {
    if (hero.dead) return;
    // step 7: the Taj Ma"Paul" door is locked
    if (story.stage === 'free' && story.sunriseDone && TAJ_STAIRS && Math.min(Math.hypot(hero.x - TAJ_STAIRS.x, hero.z - TAJ_STAIRS.z), TAJ_DOOR ? Math.hypot(hero.x - TAJ_DOOR.x, hero.z - TAJ_DOOR.z) : 1e9) < 4.5) {   // Dec 19: the stairs bottom and the door are ~3.5 m apart, so cover both
      story.stage = 'toBill'; story.objectiveId = 'bills_spare_key';
      // Dec 20: "It's locked!" first, then "I'll have to try Bill's shit hole..."
      const lockedDur = say('shelly_m4_its_locked'); sfx.crash(0.08);   // rattles the handle
      setTimeout(() => say('shelly_m4_locked_door'), Math.max(1.6, lockedDur) * 1000);   // "It's locked!" recording is 0.99 s
      setObjective(OBJ_BILL_KEY);   // Bill's marker appears on the map too
    }
    // step 9-10: Bill is not home -> the school bus crash (level2_bus_crash), once
    if (story.stage === 'toBill' && BILL_DOOR && Math.hypot(hero.x - BILL_DOOR.x, hero.z - BILL_DOOR.z) < 3.0) {
      story.stage = 'atBill'; story.objectiveId = 'bill_cabin_reached';
      startBusCrash();
    }
  }

  // ---------- step 10: level2_bus_crash (Elmo's school bus hits Bill's cabin) ----------
  const BUS_ANCHOR = { pos: [170.261, -64.30, 2434.809], yaw: 0.4543 };
  const BUS_AXLE = 3.3, BUS_TRACK = 1.0;              // school_bus_web.glb: wheels at local z +-3.3, x +-1.0, origin at the wheel bottoms
  const BUS_END_YAW = 0.2515 + BUS_ANCHOR.yaw;        // onEnd.bus yaw in the world
  const busPrev = { x: null, z: null, yaw: -0.05 + BUS_ANCHOR.yaw };
  // the authored bus Y follows the old flat layout (up to 6 m under the drawn tile_1_2 slope at its start): seat it on the drawn ground instead,
  // with pitch/roll from the ground under its 4 wheels (added to the authored crash tilt)
  function busGroundY(carId, x, z, t) {
    if (carId !== 'bus') return null;
    if (busPrev.x != null) {
      const dx = x - busPrev.x, dz = z - busPrev.z, d2 = dx * dx + dz * dz;
      if (d2 > 9) busPrev.yaw = BUS_END_YAW;            // a jump (skip to the end state)
      else if (d2 > 0.0004) busPrev.yaw = Math.atan2(dx, dz);
    }
    busPrev.x = x; busPrev.z = z;
    const fx = Math.sin(busPrev.yaw), fz = Math.cos(busPrev.yaw), rx = Math.cos(busPrev.yaw), rz = -Math.sin(busPrev.yaw);
    const gF = groundAt(x + fx * BUS_AXLE, z + fz * BUS_AXLE), gR = groundAt(x - fx * BUS_AXLE, z - fz * BUS_AXLE);
    const gL = groundAt(x + rx * BUS_TRACK, z + rz * BUS_TRACK), gRt = groundAt(x - rx * BUS_TRACK, z - rz * BUS_TRACK);
    const y = Math.max((gF + gR) / 2, groundAt(x, z) - 0.05);
    return { y, pitch: Math.atan2(gR - gF, 2 * BUS_AXLE), roll: Math.atan2(gL - gRt, 2 * BUS_TRACK) };
  }
  const bus = { started: false, result: null, elmo: null, elmoMixer: null, boxes: [] };
  function billObjs() { return LANDMARKS.filter((l) => /^bill_/.test(l.id) && l.obj).map((l) => l.obj); }
  function startBusCrash() {
    if (story.busCrashStarted) return;
    story.busCrashStarted = true; story.stage = 'busCrash'; setObjective('');
    stopCutsceneSmoke();
    busPrev.x = null; busPrev.yaw = -0.05 + BUS_ANCHOR.yaw;
    const hide = [hero.group, ...billObjs()];
    playCutscene('level2_bus_crash', onBusCrashEnd, { anchor: BUS_ANCHOR, hide, groundAt, groundCarY: busGroundY, groundCharY: busCharY, adopt: ['bus', 'cabin', 'cabin_interior', 'shed', 'elmo'] })
      .catch((e) => { console.warn('bus crash cutscene failed', e); onBusCrashEnd(null); });
  }
  function onBusCrashEnd(r) {
    if (story.busCrashDone) return;
    story.busCrashDone = true; bus.result = r;
    for (const o of billObjs()) o.visible = false;    // the adopted damaged cabin, interior and broken shed stay instead
    // collisions: the shed and the front steps are gone, the crashed bus is in the way
    world.boxes = world.boxes.filter((b) => !(b.house === 'bill_shed' || (b.house === 'bill_cabin' && b.hx < 1)));
    const B = r && (r.bus || (r.adopted && r.adopted.bus));
    if (B) { const bb = makeBox(B.x + Math.sin(B.yaw) * -0.3, B.z + Math.cos(B.yaw) * -0.3, 1.6, 5.45, B.yaw, 'house'); bb.house = 'bus'; world.boxes.push(bb); bus.boxes.push(bb); }
    // Elmo: standing at the rear exit, facing Shelly (the boss fight starts from here, next build)
    const n = r && r.npcs && r.npcs[0];
    const ad = r && r.adopted && r.adopted.elmo;
    if (ad && n) {
      ad.object.position.set(n.x, groundAt(n.x, n.z), n.z);
      ad.object.rotation.set(0, n.yaw, 0); ad.object.quaternion.setFromEuler(ad.object.rotation);
      bus.elmo = { object: ad.object, x: n.x, z: n.z, yaw: n.yaw };
      loader.loadAsync(BASE + 'elmo_bus_crash_perf.glb').then((g) => {   // hold his last frame (the cutscene let go of his animation)
        const clip = g.animations.find((a) => a.name === 'perf') || g.animations[0]; if (!clip || !ad.model) return;
        bus.elmoMixer = new THREE.AnimationMixer(ad.model); const act = bus.elmoMixer.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
        bus.elmoMixer.setTime(clip.duration);
      }).catch((e) => console.warn('elmo pose', e));
    }
    // Shelly: at r.player, facing Elmo
    if (r && r.player) {
      const yaw = n ? Math.atan2(n.x - r.player.x, n.z - r.player.z) : r.player.yaw;
      hero.place(r.player.x, r.player.z, yaw); heroToGround(); camYaw = yaw; camInit = false;
    }
    story.stage = 'elmoFight'; story.objectiveId = 'elmo_boss_fight';
    startElmoFight();   // the boss fight starts right away (full play and skip)
  }


  // ---------- Elmo boss fight at Bill's (story/missions.md Mission 3 steps 11-13 + "Gameplay pieces: Boss fight") ----------
  // Phase 1: human Elmo throws Maker's Mark bottles (red ring = where it lands), Shelly punches him. At 1/3 health: short transform
  // (elmo_m4_beef_transform, shelly_m4_beef_reaction) into the ground beef man, checkpoint. Phase 2: same bottles plus slow, telegraphed
  // swings; punches only stagger him; the finisher is ice cream from Bill's freezer (open cabin), thrown at him. He eats it, turns back
  // into normal Elmo, falls face first and sleeps; the music cuts the moment he hits the ground. Then Shelly takes the basement key.
  const ELMO = { beefAt: 100 / 3, punch: 7, punch2: 3, floor2: 8, walk1: 1.0, walk2: 0.85, keep: 4.5, throw1: 2.5, throw2: 3.3, wind: 0.8, fly: 1.0,
    bottleR: 1.25, bottleDmg: 27, swingWind: 1.0, swingR: 2.1, swingDmg: 12, leash: 12, grabR: 3.0, keyR: 2.4 };   // Dec 20: bottle damage 3x (was 9)
  const boss = { active: false, phase: 1, hp: 100, state: 'off', t: 0, x: 0, z: 0, yaw: 0, r: 0.45, home: null, start: null, startYaw: 0,
    human: null, humanModel: null, humanMixer: null, meat: null, meatMixer: null, clips: null, acts: new Map(), cur: null,
    cool: 2, hurtT: 9, throws: 0, checkpoint: 1, music: null, bottles: [], ice: null, held: null, heldMesh: null, grabs: 0, fridge: null,
    tauntT: 0, invuln: 0, dodgeCool: 0, introI: 0, introT: 0, introDur: 0, ring: null, target: null, asleep: false, keyTaken: false,
    canGrab: false, canTakeKey: false, line: 0, lineT: 0 };
  const bossBar = document.createElement('div'); bossBar.id = 'bossBar'; bossBar.innerHTML = '<span>ELMO</span><div><i></i></div>'; document.body.appendChild(bossBar);
  const dodgeBtn = document.createElement('button'); dodgeBtn.id = 'btnDodge'; dodgeBtn.textContent = 'DODGE';
  { const fp = $('footPad'), at = $('btnAttack'); if (fp && at && at.parentNode === fp) fp.insertBefore(dodgeBtn, at); else document.body.appendChild(dodgeBtn); }
  dodgeBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); bossDodge(); });
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyQ') bossDodge(); });
  { const st = document.createElement('style'); st.textContent = [
    '#bossBar { position: fixed; left: 50%; transform: translateX(-50%); top: calc(max(10px, env(safe-area-inset-top)) + 6px); width: 172px; display: none; z-index: 5; text-align: center; pointer-events: none; }',
    '#bossBar.show { display: block; }',
    '#bossBar span { display: block; font: 900 12px Arial, sans-serif; letter-spacing: 2px; color: #fff; text-shadow: 0 1px 3px #000; margin-bottom: 2px; }',
    '#bossBar div { height: 11px; border-radius: 6px; background: rgba(0,0,0,.55); border: 2px solid rgba(255,255,255,.8); overflow: hidden; position: relative; }',
    '#bossBar i { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; background: #d8402f; }',
    '#bossBar div::after { content: ""; position: absolute; left: 33.3%; top: 0; bottom: 0; width: 2px; background: rgba(255,255,255,.7); }',
    '#bossBar.beef i { background: #c0566a; }',
    '#bossBar.hurt i { background: #fff; }',
    '#btnDodge { display: none; width: 21vmin; height: 21vmin; max-width: 110px; max-height: 110px; min-width: 72px; min-height: 72px; border-radius: 50%; background: rgba(40,120,220,.6); border: 3px solid rgba(255,255,255,.75); color: #fff; font-weight: 900; font-size: 15px; margin-bottom: 4px; touch-action: none; }',
    '#btnDodge:active { background: rgba(80,160,255,.85); transform: scale(.94); }',
    'body.level2.foot.fight.elmo #btnDodge, body.level2.foot.george #btnDodge { display: block; }',
    'body.level2.foot.fight.elmo #btnSprint, body.level2.foot.george #btnSprint { display: none; }',
    'body.level2.foot.fight #btnAction.show.bossAct { display: block !important; }',
  ].join('\n'); document.head.appendChild(st); }

  // bus crash shot 6: Elmo's authored feet are on the cutscene's ground (anchor-local y 0.98 once he's out of the 1.895 doorway);
  // lift him onto the ground the game draws as he steps down, so his shins don't sink into the dirt
  const ELMO_CS_DOOR = 1.895, ELMO_CS_FLOOR = 0.98;
  function busCharY(id, x, z, t, wy) {
    if (id !== 'elmo') return null;
    const ly = wy - BUS_ANCHOR.pos[1];
    const k = Math.max(0, Math.min(1, (ELMO_CS_DOOR - ly) / (ELMO_CS_DOOR - ELMO_CS_FLOOR)));
    if (k <= 0) return null;
    return wy + (groundAt(x, z) - (BUS_ANCHOR.pos[1] + ELMO_CS_FLOOR)) * k;
  }

  const bottleGeo = new THREE.CylinderGeometry(0.05, 0.055, 0.17, 8), neckGeo = new THREE.CylinderGeometry(0.018, 0.03, 0.09, 6);
  const bottleMat = new THREE.MeshStandardMaterial({ color: 0x8a4a12, roughness: 0.25, metalness: 0.1 }), waxMat = new THREE.MeshStandardMaterial({ color: 0xb3121b, roughness: 0.6 });
  const ringGeo = new THREE.RingGeometry(0.75, 1.0, 28); ringGeo.rotateX(-Math.PI / 2);
  const iceGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.14, 10), iceMat = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.7 }), lidMat = new THREE.MeshStandardMaterial({ color: 0x5a3218, roughness: 0.6 });
  function makeBottle() { const g = new THREE.Group(); const b = new THREE.Mesh(bottleGeo, bottleMat), n = new THREE.Mesh(neckGeo, waxMat); n.position.y = 0.13; g.add(b, n); scene.add(g); return g; }
  function makeRing(color, r = 1) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false })); m.scale.setScalar(r); m.renderOrder = 3; scene.add(m); return m; }
  function makeTub() { const g = new THREE.Group(); const b = new THREE.Mesh(iceGeo, iceMat), l = new THREE.Mesh(iceGeo, lidMat); l.scale.set(1.05, 0.15, 1.05); l.position.y = 0.075; g.add(b, l); return g; }
  function dropMesh(m) { if (!m) return; scene.remove(m); if (m.material && m.material.dispose && m.isMesh && m.geometry === ringGeo) m.material.dispose(); }

  function bossModel() { return boss.phase === 2 && boss.meat ? boss.meat : boss.human; }
  function bossPlay(name, once = false, speed = 1, fade = 0.15) {
    if (!boss.clips) return;
    const phase = boss.phase === 2 && boss.meat ? 2 : 1, mixer = phase === 2 ? boss.meatMixer : boss.humanMixer;
    if (!mixer) return;
    const key = phase + name;
    if (boss.cur === key && !once) return;
    let a = boss.acts.get(key);
    if (!a) { const clip = boss.clips.find((c) => c.name === name); if (!clip) return; a = mixer.clipAction(clip); boss.acts.set(key, a); }
    a.reset(); a.timeScale = speed; a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once;
    const prev = boss.cur && boss.acts.get(boss.cur);
    a.play(); if (prev && prev !== a) a.crossFadeFrom(prev, fade, false);
    boss.cur = key;
  }
  function bossShow() {   // which Elmo is visible: the human one, or the ground beef man
    const beef = boss.phase === 2 && !!boss.meat;
    if (boss.human) boss.human.visible = !beef;
    if (boss.meat) boss.meat.visible = beef;
    bossBar.classList.toggle('beef', boss.phase === 2);
    boss.cur = null;
  }
  function loadMeat() {   // lazy: only when the fight starts (keeps the phone download down)
    if (boss.meatP) return boss.meatP;
    boss.meatP = loader.loadAsync(BASE + 'elmo_meat_web.glb').then((g) => {
      g.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
      boss.meat = new THREE.Group(); boss.meat.add(g.scene); boss.meat.visible = false; scene.add(boss.meat);
      boss.meatMixer = new THREE.AnimationMixer(g.scene);
      boss.clips = g.animations;   // same 53-bone rig as bus-driver Elmo: idle / walk / run / attack_swing drive both bodies
      if (boss.humanModel) {
        if (bus.elmoMixer) { bus.elmoMixer.stopAllAction(); bus.elmoMixer = null; }
        boss.humanMixer = new THREE.AnimationMixer(boss.humanModel);
      }
      bossShow();
    }).catch((e) => { console.warn('elmo_meat failed', e); });
    return boss.meatP;
  }
  function fridgeInfo() {
    const ci = bus.result && bus.result.adopted && bus.result.adopted.cabin_interior;
    const m = ci && ci.model; if (!m) return null;
    m.updateMatrixWorld(true);
    const spot = m.getObjectByName('ice_cream_spot') || m.getObjectByName('ice_cream_01') || m.getObjectByName('fridge');
    if (!spot) return null;
    const p = spot.getWorldPosition(new THREE.Vector3());
    return { x: p.x, y: p.y, z: p.z, tubs: ['ice_cream_01', 'ice_cream_02'].map((n) => m.getObjectByName(n)).filter(Boolean), hinge: m.getObjectByName('freezer_door_hinge'), opened: false };
  }
  function startElmoFight() {
    if (boss.active) return;
    boss.active = true; boss.phase = 1; boss.hp = 100; boss.checkpoint = 1;
    const e = bus.elmo;
    boss.human = e ? e.object : null;
    boss.humanModel = bus.result && bus.result.adopted && bus.result.adopted.elmo ? bus.result.adopted.elmo.model : null;
    boss.x = e ? e.x : hero.x; boss.z = e ? e.z : hero.z + 6; boss.yaw = e ? e.yaw : 0;
    boss.home = { x: boss.x, z: boss.z, yaw: boss.yaw };
    boss.start = { x: hero.x, z: hero.z }; boss.startYaw = hero.yaw;
    boss.fridge = fridgeInfo();
    world.circles.push(boss);
    loadMeat();
    // "The Wheels on the Bus" loops for the whole fight (missions.md), from here until Elmo hits the ground
    try { boss.music = new Audio('audio/music/wheels_on_the_bus.mp3'); boss.music.loop = true; boss.music.volume = 0.4; boss.music.muted = !sfx.on; boss.music.play().catch(() => {}); } catch (_) { boss.music = null; }
    boss.state = 'intro'; boss.introI = 0; boss.introT = 0; boss.introDur = 0.6;
    document.body.classList.add('elmo');
    setObjective('');
  }
  const ELMO_INTRO = ['shelly_m4_elmo_license', 'elmo_m4_license', 'shelly_cp_threaten'];
  function bossObjective() {
    if (boss.asleep) setObjective(boss.keyTaken ? OBJ_HATCH : OBJ_KEY);
    else if (boss.phase === 2) setObjective(boss.held ? OBJ_THROW : OBJ_ICE);
    else setObjective(OBJ_ELMO);
  }
  const OBJ_ELMO = 'Beat Elmo', OBJ_ICE = "Get ice cream from Bill's freezer", OBJ_THROW = 'Throw the ice cream at Elmo',
    OBJ_KEY = "Take Bill's basement key off Elmo", OBJ_HATCH = "Open the floor hatch by Bill's front door";
  function beginFight() {
    boss.state = 'fight'; boss.cool = 1.6;
    bossBar.classList.add('show'); document.body.classList.add('fight');
    story.objectiveId = 'elmo_boss_fight'; bossObjective();
  }
  function clearBossFx() {
    for (const b of boss.bottles) { dropMesh(b.mesh); dropMesh(b.ring); }
    boss.bottles.length = 0;
    if (boss.ring) { dropMesh(boss.ring); boss.ring = null; }
    if (boss.ice) { dropMesh(boss.ice.mesh); boss.ice = null; }
  }
  function bossHurtHero(dmg, fx, fz, push) {
    if (hero.dead || boss.invuln > 0 || deadT >= 0) return false;
    hero.hurt(dmg * chaosTune().dmg, fx, fz, push); sfx.hurt(); shake.add(0.3);
    if (hero.health <= 0) killHero();
    return true;
  }
  function bossDodge() {
    if (back && back.inDogFight && back.inDogFight()) { if (back.georgeDodge) back.georgeDodge(input.move); return; }
    if (!boss.active || boss.asleep || hero.dead || mode !== 'foot' || boss.dodgeCool > 0) return;
    const mv = input.move || { x: 0, y: 0, len: 0 };
    let dx, dz;
    if (mv.len > 0.15) { const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw); dx = fx * mv.y + rx * mv.x; dz = fz * mv.y + rz * mv.x; }
    else { const ax = hero.x - boss.x, az = hero.z - boss.z; dx = -az; dz = ax; }   // no stick: side-step around Elmo
    const l = Math.hypot(dx, dz) || 1;
    hero.kx += dx / l * 11; hero.kz += dz / l * 11;
    boss.invuln = 0.5; boss.dodgeCool = 0.75; sfx.whoosh();
  }
  function bossPunched(dx, dz, d) {   // called from heroPunch
    if (!boss.active || boss.asleep || !(boss.state === 'fight' || boss.state === 'throw' || boss.state === 'swing')) return false;
    const facing = (dx * Math.sin(hero.yaw) + dz * Math.cos(hero.yaw)) / (d || 1);
    if (d > 2.5 || facing < 0.2) return false;
    boss.hurtT = 0; sfx.hit(0.8);
    const gy = groundAt(boss.x, boss.z);
    if (boss.phase === 2) { particles.bloodBurst(boss.x, gy + 1.2, boss.z, 6); boss.hp = Math.max(ELMO.floor2, boss.hp - ELMO.punch2 / chaosTune().hp); }
    else { particles.dust(boss.x, gy + 1.0, boss.z, 4); boss.hp = Math.max(0, boss.hp - ELMO.punch / chaosTune().hp); }
    boss.x += dx / (d || 1) * 0.35; boss.z += dz / (d || 1) * 0.35;
    if (boss.state === 'throw' && boss.t < ELMO.wind) { boss.state = 'fight'; boss.cool = 0.9; if (boss.ring) { dropMesh(boss.ring); boss.ring = null; } }   // a punch spoils the throw
    if (boss.phase === 1 && boss.hp <= ELMO.beefAt) { boss.hp = ELMO.beefAt; startTransform(); }
    bossBar.classList.add('hurt'); setTimeout(() => bossBar.classList.remove('hurt'), 120);
    return true;
  }
  function startTransform() {   // elmo_one_third_hp: level2_elmo_beef_transform (once), then phase 2
    if (beef.started) return;
    clearBossFx(); boss.state = 'transform'; boss.t = 0; boss.line = 0; boss.invuln = 99;
    startBeefTransform();
  }
  // ---------- Elmo at 1/3 health: level2_elmo_beef_transform ----------
  // Human Elmo turns into the ground beef man ("Elmo feel... eighty percent lean."). "The Wheels on the Bus" loops quietly under it
  // and keeps looping into phase 2. Skip = same end state. Afterwards phase-2 Elmo stands at the transform spot, checkpoint saved,
  // morning kept, and Shelly says "...Twenty percent of that is fat, Mo Mo." in gameplay.
  const beef = { started: false, done: false, result: null, hidden: [] };
  function startBeefTransform() {
    beef.started = true;
    story.stage = 'elmoTransform';
    stopCutsceneSmoke();
    const ad = bus.result && bus.result.adopted;
    const hide = [hero.group, ...billObjs()];
    if (ad) for (const k of ['cabin', 'cabin_interior', 'shed', 'bus']) if (ad[k] && ad[k].object) hide.push(ad[k].object);
    if (boss.human) hide.push(boss.human);
    if (boss.meat && !hide.includes(boss.meat)) hide.push(boss.meat);
    beef.hidden = hide.map((o) => [o, o.visible]);
    if (boss.human) boss.human.visible = false;
    if (boss.meat) boss.meat.visible = false;
    if (boss.music) boss.music.pause();   // the cutscene plays its own quiet loop of the same song and keeps it going afterwards
    busPrev.x = null;
    playCutscene('level2_elmo_beef_transform', onBeefEnd, { anchor: { x: 0, y: 0, z: 0, yaw: 0 }, hide, groundAt, groundCarY: busGroundY })
      .catch((e) => { console.warn('beef transform cutscene failed', e); onBeefEnd(null); });
  }
  function onBeefEnd(r) {
    if (beef.done) return; beef.done = true; beef.result = r;
    for (const [o, v] of beef.hidden) o.visible = v;
    setMorning(r && r.endLook);
    const bp = (r && r.onEnd && r.onEnd.bossPhase) || {};
    const pos = bp.pos || [140.9, -62.902, 2417.5];
    boss.phase = 2; boss.x = pos[0]; boss.z = pos[2]; boss.yaw = bp.yaw ?? Math.PI;
    boss.home = { x: boss.x, z: boss.z, yaw: boss.yaw };
    boss.hp = ELMO.beefAt; boss.checkpoint = 2; story.elmoCheckpoint = 2;
    const place = () => {
      bossShow();
      for (const o of [boss.human, boss.meat]) if (o) { o.position.set(boss.x, groundAt(boss.x, boss.z), boss.z); o.rotation.set(0, boss.yaw, 0); }
      if (boss.meat) bossPlay('idle');
    };
    place();
    if (!boss.meat && boss.meatP) boss.meatP.then(place);
    // music: keep the cutscene's loop if it survived; otherwise resume the fight's own loop quietly
    const kept = cutsceneMusicKept().some((m) => m.playing > 0);
    if (boss.music) { if (kept) boss.music.pause(); else { boss.music.volume = 0.22; boss.music.play().catch(() => {}); } }
    boss.invuln = 0; boss.state = 'fight'; boss.cool = 2.0; bossObjective();
    story.stage = 'elmoFight';
    say('shelly_m4_beef_reaction');
  }
  function throwIceCream() {
    if (!boss.held) return;
    hero.attack(); sfx.whoosh(); say('shelly_cp_smell_this');
    const gy = hero.groundY || groundAt(hero.x, hero.z);
    let tx = hero.x + Math.sin(hero.yaw) * 12, tz = hero.z + Math.cos(hero.yaw) * 12;
    const d = Math.hypot(boss.x - hero.x, boss.z - hero.z);
    if (d < 18) { tx = boss.x; tz = boss.z; hero.yaw = Math.atan2(boss.x - hero.x, boss.z - hero.z); }   // phone-friendly: it homes in on Elmo
    const mesh = boss.heldMesh; boss.heldMesh = null; boss.held = null;
    if (mesh) { hero.group.remove(mesh); scene.add(mesh); }
    const sx = hero.x + Math.sin(hero.yaw) * 0.5, sz = hero.z + Math.cos(hero.yaw) * 0.5;
    const dist = Math.hypot(tx - sx, tz - sz), T = Math.max(0.35, dist / 14);
    boss.ice = { mesh: mesh || makeTub(), sx, sz, sy: gy + 1.45, tx, tz, ty: groundAt(tx, tz) + 1.2, T, t: 0, hitsElmo: d < 18 };
    if (!mesh) scene.add(boss.ice.mesh);
    bossObjective();
  }
  function bossAction() {   // the ACTION button during / after the fight
    if (boss.canGrab) {
      const f = boss.fridge;
      if (f && f.hinge && !f.opened) { f.opened = true; f.hinge.rotation.y -= 1.5; }
      const tub = f && f.tubs[boss.grabs]; if (tub) tub.visible = false;
      boss.grabs++;
      boss.held = true; boss.heldMesh = makeTub(); boss.heldMesh.position.set(0.28, 1.0, 0.3); hero.group.add(boss.heldMesh);
      sfx.bite(); bossObjective(); return true;
    }
    if (boss.canTakeKey) {   // the post-Elmo scene takes the key itself
      boss.keyTaken = true; boss.canTakeKey = false;
      const d = say('elmo_m4_asleep'); setTimeout(() => say('shelly_m4_take_key'), (d + 0.2) * 1000);
      story.hasBasementKey = true; story.stage = 'basementKey'; story.objectiveId = 'bill_basement_hatch';
      bossObjective(); return true;
    }
    return false;
  }
  function bossRespawn() {   // Shelly lost: back to the fight start, from the checkpoint (the transform), no bus crash replay
    if (!boss.active || boss.asleep) return false;
    clearBossFx();
    if (boss.heldMesh) { hero.group.remove(boss.heldMesh); boss.heldMesh = null; } boss.held = null;
    boss.phase = boss.checkpoint; boss.hp = boss.phase === 2 ? ELMO.beefAt : 100;
    boss.x = boss.home.x; boss.z = boss.home.z; boss.yaw = boss.home.yaw; boss.hurtT = 9; boss.invuln = 1.5;
    bossShow();
    hero.place(boss.start.x, boss.start.z, Math.atan2(boss.x - boss.start.x, boss.z - boss.start.z)); heroToGround(); camYaw = hero.yaw; camInit = false;
    boss.state = 'fight'; boss.cool = 2.5; bossObjective();
    return true;
  }
  function stepBottles(dt) {
    for (let i = boss.bottles.length - 1; i >= 0; i--) {
      const b = boss.bottles[i]; b.t += dt;
      const k = Math.min(1, b.t / b.T);
      const x = b.sx + (b.tx - b.sx) * k, z = b.sz + (b.tz - b.sz) * k;
      const y = b.sy + (b.ty - b.sy) * k + Math.sin(k * Math.PI) * 2.2;
      b.mesh.position.set(x, y, z); b.mesh.rotation.x += dt * 12;
      if (b.ring) b.ring.material.opacity = 0.45 + 0.4 * Math.abs(Math.sin(b.t * 10));
      if (k >= 1) {
        sfx.glass(0.5); particles.dust(b.tx, b.ty + 0.1, b.tz, 7);
        const hit = Math.hypot(hero.x - b.tx, hero.z - b.tz) < ELMO.bottleR && bossHurtHero(ELMO.bottleDmg, b.tx, b.tz, 3);
        if (!hit && boss.state !== 'transform' && simT > boss.tauntT && Math.random() < 0.35) { boss.tauntT = simT + 7; say('elmo_m4_taunt_05'); }
        dropMesh(b.mesh); dropMesh(b.ring); boss.bottles.splice(i, 1);
      }
    }
  }
  function stepIce(dt) {
    const c = boss.ice; if (!c) return;
    c.t += dt; const k = Math.min(1, c.t / c.T);
    if (c.hitsElmo) { c.tx = boss.x; c.tz = boss.z; c.ty = groundAt(boss.x, boss.z) + 1.2; }
    c.mesh.position.set(c.sx + (c.tx - c.sx) * k, c.sy + (c.ty - c.sy) * k + Math.sin(k * Math.PI) * 0.9, c.sz + (c.tz - c.sz) * k);
    c.mesh.rotation.z += dt * 9;
    if (k < 1) return;
    if (c.hitsElmo && boss.phase === 2 && boss.state !== 'eating') {   // ice cream is his only weakness
      clearBossFx(); boss.state = 'eating'; boss.t = 0; boss.invuln = 99;
      c.mesh.rotation.set(0, 0, 0); boss.eatMesh = c.mesh; boss.ice = null;
      boss.lineT = say('elmo_m4_ice_cream'); bossPlay('idle');
      return;
    }
    particles.dust(c.tx, groundAt(c.tx, c.tz) + 0.1, c.tz, 6); sfx.hit(0.4);
    dropMesh(c.mesh); boss.ice = null; bossObjective();
  }
  function stepElmo(dt) {
    if (!boss.active) return;
    boss.invuln -= dt; boss.dodgeCool -= dt; boss.hurtT += dt;
    if (boss.music) boss.music.muted = !sfx.on;
    if (boss.humanMixer && boss.human && boss.human.visible) boss.humanMixer.update(dt);
    if (boss.meatMixer && boss.meat && boss.meat.visible) boss.meatMixer.update(dt);
    stepBottles(dt); stepIce(dt);
    const dx = hero.x - boss.x, dz = hero.z - boss.z, d = Math.hypot(dx, dz);
    const turnTo = (rate) => { let dd = Math.atan2(dx, dz) - boss.yaw; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); boss.yaw += dd * Math.min(1, rate * dt); };
    boss.canGrab = false; boss.canTakeKey = false;
    if (boss.state === 'intro') {
      turnTo(3); bossPlay('idle');
      boss.introT += dt;
      if (boss.introT > boss.introDur) {
        if (boss.introI < ELMO_INTRO.length) { boss.introDur = say(ELMO_INTRO[boss.introI++]) + 0.25; boss.introT = 0; }
        else beginFight();
      }
    } else if (boss.state === 'fight') {
      turnTo(3); boss.cool -= dt;
      const sp = boss.phase === 2 ? ELMO.walk2 : ELMO.walk1, want = boss.phase === 2 ? 1.6 : ELMO.keep;
      let moving = false;
      if (!hero.dead && d > want) { const cs = sp * chaosTune().speed; boss.x += dx / d * cs * dt; boss.z += dz / d * cs * dt; moving = true; }
      bossPlay(moving ? 'walk' : 'idle', false, moving ? 0.8 : 1);
      if (boss.cool <= 0 && !hero.dead && deadT < 0 && d < 20) {
        boss.t = 0;
        if (boss.phase === 2 && d < ELMO.swingR + 0.5) { boss.state = 'swing'; boss.ring = makeRing(0xff3020, 1.25); bossPlay('attack_swing', true, 0.85, 0.1); }
        else {
          boss.state = 'throw'; boss.ring = makeRing(0xff3020, ELMO.bottleR); bossPlay('attack_swing', true, 1.6, 0.1);
          boss.throws++;
          if (boss.throws % 3 === 1 && simT > boss.tauntT) { boss.tauntT = simT + 6; say('elmo_m4_taunt_0' + (1 + ((boss.throws / 3) | 0) % 4)); }
        }
      }
      // ice cream (phase 2): stand at the hole in the cabin wall, in front of the freezer
      if (boss.phase === 2 && !boss.held && !boss.ice && boss.fridge && Math.hypot(hero.x - boss.fridge.x, hero.z - boss.fridge.z) < ELMO.grabR) boss.canGrab = true;
    } else if (boss.state === 'throw') {
      boss.t += dt; turnTo(4);
      if (boss.ring) { const tx = hero.x, tz = hero.z; boss.target = { x: tx, z: tz }; boss.ring.position.set(tx, groundAt(tx, tz) + 0.06, tz); boss.ring.material.opacity = 0.35 + 0.3 * Math.sin(boss.t * 14); }
      if (boss.t >= ELMO.wind && boss.ring) {   // let go: the landing spot is fixed now, so stepping out of the ring dodges it
        const T = boss.target, gy = groundAt(boss.x, boss.z);
        boss.bottles.push({ mesh: makeBottle(), ring: boss.ring, sx: boss.x + Math.sin(boss.yaw) * 0.4, sz: boss.z + Math.cos(boss.yaw) * 0.4, sy: gy + 1.9, tx: T.x, tz: T.z, ty: groundAt(T.x, T.z) + 0.05, T: ELMO.fly, t: 0 });
        boss.ring = null; sfx.whoosh();
      }
      if (boss.t >= ELMO.wind + 0.4) { boss.state = 'fight'; boss.cool = (boss.phase === 2 ? ELMO.throw2 : ELMO.throw1) * chaosTune().cd; }
    } else if (boss.state === 'swing') {
      boss.t += dt;
      const bObj = boss.phase === 2 ? boss.meat : boss.human;
      setTelegraph(bObj, !!boss.ring && boss.t < ELMO.swingWind, Math.sin(Math.min(1, boss.t / Math.max(0.1, ELMO.swingWind)) * Math.PI));
      if (boss.t < ELMO.swingWind * 0.7) turnTo(2);   // he commits to the swing before it lands
      const fx = Math.sin(boss.yaw), fz = Math.cos(boss.yaw);
      if (boss.ring) { boss.ring.position.set(boss.x + fx * 1.2, groundAt(boss.x + fx * 1.2, boss.z + fz * 1.2) + 0.06, boss.z + fz * 1.2); boss.ring.material.opacity = 0.35 + 0.35 * Math.min(1, boss.t / ELMO.swingWind); }
      if (boss.t >= ELMO.swingWind && boss.ring) {
        setTelegraph(bObj, false);
        dropMesh(boss.ring); boss.ring = null; shake.add(0.25); sfx.hit(0.5);
        const facing = (dx * fx + dz * fz) / (d || 1);
        if (d < ELMO.swingR && facing > 0.2) bossHurtHero(ELMO.swingDmg, boss.x, boss.z, 5);
      }
      if (boss.t >= ELMO.swingWind + 0.7) { setTelegraph(bObj, false); boss.state = 'fight'; boss.cool = 2.2 * chaosTune().cd; }
    } else if (boss.state === 'transform') {
      // Wait for level2_elmo_beef_transform cutscene's onBeefEnd() to advance to phase 2 and speak shelly_m4_beef_reaction once.
      boss.t += dt; turnTo(2);
    } else if (boss.state === 'eating') {
      boss.t += dt; turnTo(1);
      if (boss.eatMesh) { const fx = Math.sin(boss.yaw), fz = Math.cos(boss.yaw); boss.eatMesh.position.set(boss.x + fx * 0.35, groundAt(boss.x, boss.z) + 1.35, boss.z + fz * 0.35); }
      if (boss.t > Math.max(2.2, boss.lineT)) {   // he passes out: back to normal Elmo, face first
        dropMesh(boss.eatMesh); boss.eatMesh = null;
        boss.phase = 1; bossShow();
        bossPlay('idle'); boss.state = 'falling'; boss.t = 0;
      }
    } else if (boss.state === 'falling') {
      boss.t += dt;
      const k = Math.min(1, boss.t / 0.7);
      if (boss.human) boss.human.rotation.set(k * k * 1.45, boss.yaw, 0, 'YXZ');
      if (k >= 1) {   // he hits the ground: the music cuts (silence + snoring)
        boss.state = 'asleep'; boss.asleep = true; shake.add(0.35); const sayLen = say('elmo_m4_passes_out');   // face first + snoring (recording) particles.dust(boss.x + Math.sin(boss.yaw), groundAt(boss.x, boss.z) + 0.2, boss.z + Math.cos(boss.yaw), 8);
        if (boss.music) { boss.music.pause(); boss.music.currentTime = 0; }
        stopCutsceneMusicKept();   // the beef transform's continued loop ends when Elmo hits the ground
        if (boss.humanMixer) boss.humanMixer.stopAllAction();
        bossBar.classList.remove('show'); document.body.classList.remove('fight', 'elmo');
        story.elmoDefeated = true; story.stage = 'elmoAsleep';
        postElmo.wait = Math.max(1.6, sayLen) + 0.4;   // elmo_passed_out: the post-Elmo scene (Remington Steele) follows the snore
      }
    } else if (boss.state === 'asleep' && !boss.keyTaken && mode === 'foot' && d < ELMO.keyR) boss.canTakeKey = true;
    // keep him in the yard by the bus, out of the boxes, on the ground
    if (!boss.asleep && boss.state !== 'falling') {
      const hx = boss.x - boss.home.x, hz = boss.z - boss.home.z, hd = Math.hypot(hx, hz);
      if (hd > ELMO.leash) { boss.x = boss.home.x + hx / hd * ELMO.leash; boss.z = boss.home.z + hz / hd * ELMO.leash; }
      resolveCircle(boss, { boxes: world.boxes, circles: [], bounds: world.bounds }, null);
      const md = Math.hypot(boss.x - hero.x, boss.z - hero.z);
      if (md < 0.9 && md > 1e-3) { boss.x = hero.x + (boss.x - hero.x) / md * 0.9; boss.z = hero.z + (boss.z - hero.z) / md * 0.9; }
    }
    const m = bossModel(), gy = groundAt(boss.x, boss.z);
    const lean = boss.hurtT < 0.3 ? Math.sin(boss.hurtT / 0.3 * Math.PI) * -0.3 : 0;
    for (const o of [boss.human, boss.meat]) if (o) { o.position.set(boss.x, gy, boss.z); if (!boss.asleep && boss.state !== 'falling') o.rotation.set(lean, boss.yaw, 0, 'YXZ'); }
    if (boss.bar !== boss.hp) { boss.bar = boss.hp; bossBar.querySelector('i').style.width = boss.hp.toFixed(1) + '%'; }
    void m;
  }

  // ---------- road house 1: Mary Ellis, "Order Up" (js/mary.js) ----------
  const tokenHud = document.getElementById('tokens') || Object.assign(document.createElement('div'), { id: 'tokens' });
  if (!tokenHud.parentNode) document.body.appendChild(tokenHud);
  story.tokens = story.tokens || {};
  const mary = createMary({
    scene, loader, BASE, hero, say, sfx, shake,
    house: W.houses.find((h) => h.id === 'h1_955_west_side_rd'),
    mode: () => mode,
    allowed: () => !!story.part2,                                       // road houses: north of the chase end, any time after it
    busy: () => cutscenePlaying() || deadT >= 0 || !!cur || (boss.active && !boss.asleep),
    setCamYaw: (y) => { camYaw = y; },
    onToken(id) {                                                       // the counter appears only after the first token
      story.tokens[id] = true; const n = Object.keys(story.tokens).length;
      tokenHud.textContent = 'TOKENS ' + n + '/5'; tokenHud.classList.add('show');
      if (story.missingTokensMarked) setObjective(n >= 5 ? 'Return to Uncle Paul inside the Taj Ma"Paul"' : 'Find all 5 tokens (' + n + '/5) from the houses on the road');
    },
  });

  // ---------- road house 5: Jim, "Bonfire" (js/jim.js) ----------
  const jim = createJim({
    scene, loader, BASE, hero, say, sfx, shake, groundAt,
    house: W.houses.find((h) => h.id === 'h5_1179_west_side_rd'),
    toast: (t, ms) => toast(t, ms), fourHands: W.cabin.position,
    onHouseBurned() { world.boxes = world.boxes.filter((b) => !(b.house === 'h5_1179_west_side_rd' && b.kind === 'house')); },   // Dec 19: the burned house no longer blocks the ashes / dig spot
    mode: () => mode,
    allowed: () => !!story.part2,
    busy: () => cutscenePlaying() || deadT >= 0 || !!cur || (boss.active && !boss.asleep),
    onToken(id) { story.tokens[id] = true; const n = Object.keys(story.tokens).length; tokenHud.textContent = 'TOKENS ' + n + '/5'; tokenHud.classList.add('show'); if (story.missingTokensMarked) setObjective(n >= 5 ? 'Return to Uncle Paul inside the Taj Ma"Paul"' : 'Find all 5 tokens (' + n + '/5) from the houses on the road'); },
  });

  const roadToken = (id) => { story.tokens[id] = true; const n = Object.keys(story.tokens).length; tokenHud.textContent = 'TOKENS ' + n + '/5'; tokenHud.classList.add('show'); if (story.missingTokensMarked) setObjective(n >= 5 ? 'Return to Uncle Paul inside the Taj Ma"Paul"' : 'Find all 5 tokens (' + n + '/5) from the houses on the road'); };
  // ---------- road house 3: Chuck, "Shopping List" (js/chuck.js) ----------
  const chuck = createChuck({
    scene, loader, BASE, hero, say, sfx, shake, groundAt, camera, canvas,
    house: W.houses.find((h) => h.id === 'h3_cape_herbert_ln'),
    mode: () => mode, allowed: () => !!story.part2,
    busy: () => cutscenePlaying() || deadT >= 0 || !!cur || (boss.active && !boss.asleep),
    setCamYaw: (y) => { camYaw = y; }, onToken: roadToken,
  });
  // ---------- road house 2: Dom, "Stuck Flat Lander" (js/dom.js) ----------
  const dom = createDom({
    scene, loader, BASE, hero, say, sfx, shake, groundAt, camera,
    house: W.houses.find((h) => h.id === 'h4_1090_west_side_rd'),
    vehicles: () => vehicles,
    mode: () => mode, allowed: () => !!story.part2,
    busy: () => cutscenePlaying() || deadT >= 0 || !!cur || (boss.active && !boss.asleep),
    setCamYaw: (y) => { camYaw = y; }, onToken: roadToken,
  });
  // ---------- road house 4: Mort, "Don't Shake It" (js/mort.js) ----------
  const mort = createMort({
    scene, loader, BASE, hero, say, sfx, shake, groundAt,
    house: W.houses.find((h) => h.id === 'h2_west_side_rd_west'),
    mode: () => mode, allowed: () => !!story.part2,
    busy: () => cutscenePlaying() || deadT >= 0 || !!cur || (boss.active && !boss.asleep),
    inInterior: () => !!(back && back.inScene()),
    setCamYaw: (y) => { camYaw = y; }, onToken: roadToken,
  });

  // ---------- George boss fight ends (george_dogs_defeated): level2_taj_stairs_chase ----------
  // Shelly sprints up the Taj Ma"Paul" front stairs, unlocks the door with Paul's key, slips inside and slams it in George's face.
  // George yells "Hold my beer-", tumbles down the stairs, and his shotgun blasts his nose off. Then Shelly is inside at
  // interior_entry, the checkpoint is saved, morning stays, and no-nose George waits outside at george_npc_spot as a friendly NPC.
  // The George fight is not in the game yet: call window.__game.georgeDogsDefeated() (or cs.georgeDogsDefeated()) when it ends.
  const tajChase = { started: false, done: false, result: null, hidden: [], george: null };
  function tajMarker(name, fallback) {
    const m = TAJ && TAJ.obj && TAJ.obj.getObjectByName(name);
    if (m) { TAJ.obj.updateMatrixWorld(true); const p = m.getWorldPosition(new THREE.Vector3()); const q = m.getWorldQuaternion(new THREE.Quaternion()); return { x: p.x, y: p.y, z: p.z, yaw: new THREE.Euler().setFromQuaternion(q, 'YXZ').y }; }
    return fallback;
  }
  function startTajStairsChase() {
    if (tajChase.started || cutscenePlaying()) return false;
    tajChase.started = true;
    story.stage = 'tajStairsChase'; setObjective('');
    const hide = [hero.group];
    if (TAJ && TAJ.obj) hide.push(TAJ.obj);   // the cutscene brings its own Taj (door animated)
    tajChase.hidden = hide.map((o) => [o, o.visible]);
    playCutscene('level2_taj_stairs_chase', onTajChaseEnd, { anchor: { x: 0, y: 0, z: 0, yaw: 0 }, hide, groundAt, adopt: ['george'] })
      .catch((e) => { console.warn('Taj stairs chase cutscene failed', e); onTajChaseEnd(null); });
    return true;
  }
  function onTajChaseEnd(r) {
    if (tajChase.done) return; tajChase.done = true; tajChase.result = r;
    for (const [o, v] of tajChase.hidden) o.visible = v;
    setMorning(r && r.endLook);
    // Shelly inside the Taj at interior_entry
    const ie = tajMarker('interior_entry', null);
    // interior_entry sits inside the exterior's interior_void; until taj_ma_paul_interior_web.glb is wired, stand Shelly at
    // front_door_interact just outside the front door (same porch height) so the gameplay camera is clean. Checkpoint stays taj_interior_entry.
    const fd = tajMarker('front_door_interact', null);
    const sb = tajMarker('chase_end_stairs_bottom', null);
    // front_door_interact is right against the closed door and the camera ends up inside it, so use the bottom of the front stairs
    const sp = (sb && ie) ? { x: sb.x, y: sb.y, z: sb.z, yaw: ie.yaw } : ((fd && ie) ? { x: fd.x, y: ie.y, z: fd.z, yaw: ie.yaw } : ie);
    if (back) { tajChase.floorLock = false; back.onTajChaseEnd(); tajChase.inside = !!ie; } else {
    tajChase.floorLock = false;
    if (sp) { hero.place(sp.x, sp.z, sp.yaw); hero.group.position.y = sp.y; hero.groundY = sp.y; camYaw = sp.yaw; camInit = false; }
    tajChase.inside = !!ie;
    // the Taj interior scene is not in the game yet: hide the black interior_void so the inside of the shell shows instead of black
    const iv = TAJ && TAJ.obj && TAJ.obj.getObjectByName('interior_void'); if (iv) iv.visible = false;
    const pt = TAJ && TAJ.obj && TAJ.obj.getObjectByName('interior_portal_trigger'); if (pt) pt.visible = false;   // black trigger box around interior_entry
    if (ie) { tajChase.floorY = ie.y; tajChase.floorAt = { x: ie.x, z: ie.z }; }
    }
    // Polish pass: George is placed outside at george_npc_spot either way (this used to sit in the unreachable else branch above,
    // so the checkpoint stayed 'george_boss_fight_start' and friendly George never appeared).
    placeFriendlyGeorge(r && r.adopted && r.adopted.george);
    story.georgeBossDone = true;
    story.checkpoint = 'taj_interior_entry'; story.tajChaseDone = true;
    story.stage = 'tajInterior'; story.objectiveId = 'taj_interior';
  }
  // Friendly no-nose George outside the Taj at george_npc_spot, once the boss fight and the stairs chase are done.
  // Reuses the gameplay George actor when it exists (hidden since the fight ended), otherwise the cutscene's adopted George.
  function placeFriendlyGeorge(adopted) {
    const gs = tajMarker('george_npc_spot', { x: 165.3, y: -70.12, z: 2510.98, yaw: 0 });
    const gy = groundAt(gs.x, gs.z);
    const y = Math.abs(gy - gs.y) < 1.5 ? gy : gs.y;
    tajChase.georgeSpot = { x: gs.x, y, z: gs.z, yaw: gs.yaw };
    if (back && back.placeFriendlyGeorge && back.placeFriendlyGeorge(tajChase.georgeSpot)) { tajChase.george = 'gameplay'; if (adopted && adopted.object) adopted.object.visible = false; return; }
    if (adopted && adopted.object) {
      adopted.object.visible = true; adopted.object.position.set(gs.x, y, gs.z); adopted.object.rotation.set(0, gs.yaw, 0);
      if (adopted.model) adopted.model.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.pose(); if (o.name === 'george_nose_attached') o.visible = false; });
      tajChase.george = adopted.object;
    }
  }
  // Dec 20 chase overhaul: cutaway beat staging. Lit medium shot of Shelly + Four Hands (+ tackle box on beat 3), fog pushed back.
  let chaseCutCam = null, chaseCutFH = null; const _cutRay = new THREE.Raycaster(), _cutO = new THREE.Vector3(), _cutD = new THREE.Vector3();
  const chaseCutLight = new THREE.PointLight(0xfff0d0, 0, 16, 1.2); scene.add(chaseCutLight);
  let chaseCutSaved = null;
  // cutaway: hide only the fern/bush instances standing between the cutaway camera and the two characters, restore after
  let cutFoliageSaved = [];
  const _fm = new THREE.Matrix4(), _fp = new THREE.Vector3(), _fs = new THREE.Vector3(), _fq = new THREE.Quaternion();
  function hideCutFoliage(cx, cz, A, B) {
    restoreCutFoliage();
    const segs = [A, B];
    scene.traverse((o) => {
      if (!o.isInstancedMesh || !o.visible) return;
      const mn = o.material && o.material.name;
      if (mn !== 'woods_foliage' && mn !== 'site_foliage') return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, _fm); _fp.setFromMatrixPosition(_fm);
        const wp = _fp.clone().applyMatrix4(o.matrixWorld);
        let hit = false;
        for (const [tx, tz] of segs) {
          const dx = tx - cx, dz = tz - cz, L2 = dx * dx + dz * dz; if (L2 < 0.01) continue;
          const t = ((wp.x - cx) * dx + (wp.z - cz) * dz) / L2;
          if (t < 0.05 || t > 0.97) continue;
          const d = Math.hypot(wp.x - (cx + dx * t), wp.z - (cz + dz * t));
          if (d < 2.2) { hit = true; break; }
        }
        if (hit) { cutFoliageSaved.push([o, i, _fm.clone()]); _fm.decompose(_fp, _fq, _fs); _fs.set(0.0001, 0.0001, 0.0001); _fm.compose(_fp, _fq, _fs); o.setMatrixAt(i, _fm); o.instanceMatrix.needsUpdate = true; }
      }
    });
  }
  function restoreCutFoliage() { for (const [o, i, m] of cutFoliageSaved) { o.setMatrixAt(i, m); o.instanceMatrix.needsUpdate = true; } cutFoliageSaved = []; }
  function setChaseCutaway(on, beat) {
    if (on) {
      chaseCutSaved = { fogNear: scene.fog.near, fogFar: scene.fog.far, hemi: hemiL ? hemiL.intensity : 0, sun: sunL ? sunL.intensity : 0 };
      scene.fog.near = 30; scene.fog.far = 140;
      if (hemiL) hemiL.intensity = Math.max(hemiL.intensity, 1.3);
      if (sunL) sunL.intensity = Math.max(sunL.intensity, 0.9);
      // portrait phones have a narrow horizontal view, so shoot along the chase line from behind Four Hands (or ahead of Shelly),
      // slightly off to one side: Shelly, Four Hands and the obstacle line up in depth and all stay in frame
      // stage Four Hands close behind Shelly (about 3.2 m) so both read clearly in a medium shot; put him back after the cutaway
      {
        let sx = hero.x - fourHands.x, sz = hero.z - fourHands.z; const sl = Math.hypot(sx, sz);
        if (sl > 3.2) { if (!chaseCutFH) chaseCutFH = [fourHands.x, fourHands.z]; sx /= sl; sz /= sl; fourHands.x = hero.x - sx * 1.4 + sz * 2.0; fourHands.z = hero.z - sz * 1.4 - sx * 2.0;   // beside Shelly (2 m to the side, 1.4 m behind), so neither hides the other
          if (fourHands.group) { fourHands.group.position.x = fourHands.x; fourHands.group.position.z = fourHands.z; fourHands.group.position.y = groundAt(fourHands.x, fourHands.z); } }
      }
      let fx = hero.x - fourHands.x, fz = hero.z - fourHands.z; const fl = Math.hypot(fx, fz);
      if (fl < 0.5) { fx = Math.sin(hero.yaw); fz = Math.cos(hero.yaw); } else { fx /= fl; fz /= fl; }
      const rx = fz, rz = -fx;
      const mx = (hero.x + fourHands.x) / 2, mz = (hero.z + fourHands.z) / 2, my = groundAt(mx, mz);
      const clear = (x, z, tx, tz) => { const cy = groundAt(x, z) + 2.2; _cutD.set(tx - x, (my + 1.0) - cy, tz - z); const L = Math.hypot(_cutD.x, _cutD.z); _cutD.normalize(); _cutRay.set(_cutO.set(x, cy, z), _cutD); _cutRay.far = Math.max(0.5, L - 0.8); return !_cutRay.intersectObjects(camBlockers, true).length; };
      // candidate spots all around the pair, scored by how much foliage sits between the camera and each character's chest
      const cands = [];
      for (const R of [9.5, 11.5]) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; cands.push([mx + Math.sin(a) * R, mz + Math.cos(a) * R]); }
      const blockers = [...camBlockers, ...scene.children.filter((o) => o.isInstancedMesh || /bush|fern|foliage|shrub/i.test(o.name || ''))];
      const chest = (x, z) => new THREE.Vector3(x, groundAt(x, z) + 1.15, z);
      const occ = (cx, cy, cz, tx, tz) => { const t = chest(tx, tz); const d = t.clone().sub(_cutO.set(cx, cy, cz)); const L = d.length(); _cutRay.set(_cutO, d.normalize()); _cutRay.far = Math.max(0.3, L - 0.5); return _cutRay.intersectObjects(blockers, true).length; };
      let best = null;
      for (const [px, pz] of cands) {
        const py = Math.max(my + 3.4, groundAt(px, pz) + 3.0);
        let score = occ(px, py, pz, hero.x, hero.z) * 2 + occ(px, py, pz, fourHands.x, fourHands.z) * 2;
        // mild preference: behind Four Hands, or ahead of Shelly on the jigs beat
        const vx = px - mx, vz = pz - mz; const along = (vx * fx + vz * fz) / (Math.hypot(vx, vz) || 1);
        score += (beat === 2 ? along < 0.3 : along > -0.3) ? 0.5 : 0;
        if (!best || score < best.score) best = { px, py, pz, score };
      }
      const cx = best.px, cz = best.pz;
      chaseCutCam = [cx, best.py, cz, mx, my + 0.9, mz];
      hideCutFoliage(cx, cz, [hero.x, hero.z], [fourHands.x, fourHands.z]);
      chaseCutLight.position.set(cx + (mx - cx) * 0.35, my + 3.2, cz + (mz - cz) * 0.35); chaseCutLight.intensity = 30;
      camInit = false;
    } else {
      chaseCutCam = null; chaseCutLight.intensity = 0;
      restoreCutFoliage();
      if (chaseCutFH) { fourHands.x = chaseCutFH[0]; fourHands.z = chaseCutFH[1]; chaseCutFH = null; if (fourHands.group) { fourHands.group.position.x = fourHands.x; fourHands.group.position.z = fourHands.z; fourHands.group.position.y = groundAt(fourHands.x, fourHands.z); } }
      if (chaseCutSaved) { scene.fog.near = chaseCutSaved.fogNear; scene.fog.far = chaseCutSaved.fogFar; if (hemiL) hemiL.intensity = chaseCutSaved.hemi; if (sunL) sunL.intensity = chaseCutSaved.sun; chaseCutSaved = null; }
      camInit = false;
    }
  }
  ghChase = createChaseGame({
    scene, loader: gltfLoader(), BASE, hero, say, groundAt, fourHands, sfx,
    progress: () => chase.walked || 0, heroPos: () => [+hero.x.toFixed(1), +hero.group.position.y.toFixed(1), +hero.z.toFixed(1)], chaseActive: () => chase.active,
    pointAhead: (m, side) => { const P = RAILS.chasePath; let left = (chase.walked || 0) + m; for (let i = 0; i < P.length - 1; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); if (left <= l || i === P.length - 2) { const t = Math.min(1, left / l); const tx = (P[i + 1][0] - P[i][0]) / l, tz = (P[i + 1][1] - P[i][1]) / l; return [P[i][0] + tx * l * t + tz * side, P[i][1] + tz * l * t - tx * side, Math.atan2(tx, tz)]; } left -= l; } return [hero.x, hero.z, 0]; },
    finishChase: () => { if (ghChase) ghChase.stop(); startChaseEnd(); },
    restartChase: () => {   // missed drop: back to the start of the chase
      hero.place(chase.startX, chase.startZ, chase.startYaw); heroToGround(); camYaw = chase.startYaw; camInit = false; hero.health = Math.max(hero.health, 50);
      chase.walked = 0; chase.lastX = hero.x; chase.lastZ = hero.z; story.chaseLineT = 0.2; story.chaseLineI = 0; story.shitBagSaid = false;
      fourHands.x = hero.x - Math.sin(chase.startYaw) * 6; fourHands.z = hero.z - Math.cos(chase.startYaw) * 6;
      if (fourHands.group) { fourHands.group.rotation.x = 0; fourHands.group.rotation.z = 0; }
      story.hasLight = true; story.lightOn = true; if (heldModel) heldModel.visible = true; setDusk(2);
    },
    cutaway: (on, beat) => setChaseCutaway(on, beat),
    caughtCutsceneId: () => chaseCaughtCutsceneId,
    playBeatScene: (id, beat, done, fail) => {   // Dec 20: approved GLB cutaway beats, played like the caught cutscene
      const hide = [hero.group, fourHands.group, moose.group, alicia.group, ...enemies.filter((e) => e.state !== 'dead').map((e) => e.group)].filter(Boolean);
      const shown = hide.map((o) => [o, o.visible]);
      fadeEl.style.transition = 'opacity .25s'; fadeEl.style.opacity = '1';
      setTimeout(() => {
        playCutscene(id, () => {
          for (const [o, v] of shown) o.visible = v;
          done();
          fadeEl.style.opacity = '0'; setTimeout(() => { fadeEl.style.transition = ''; }, 900);
        }, { anchor: { x: CS_SHIFT.x, y: CS_SHIFT.y, z: CS_SHIFT.z, yaw: 0 }, hide, groundAt, chain: false })
          .catch((e) => { console.warn('chase beat cutscene failed', id, e); for (const [o, v] of shown) o.visible = v; fadeEl.style.opacity = '0'; fail(); });
      }, 260);
    },
    playCaughtCutscene: (id, done) => {   // fade the chase to black, play the catch scene at its fixed spot (shifted like the chase end), then reset
      const hide = [hero.group, fourHands.group, moose.group, alicia.group, ...enemies.filter((e) => e.state !== 'dead').map((e) => e.group)].filter(Boolean);
      const shown = hide.map((o) => [o, o.visible]);
      fadeEl.style.transition = 'opacity .25s'; fadeEl.style.opacity = '1';
      setTimeout(() => {
        playCutscene(id, () => {
          for (const [o, v] of shown) o.visible = v;
          done();
          fadeEl.style.opacity = '0'; setTimeout(() => { fadeEl.style.transition = ''; }, 900);
        }, { anchor: { x: CS_SHIFT.x, y: CS_SHIFT.y, z: CS_SHIFT.z, yaw: 0 }, hide, groundAt })
          .catch((e) => { console.warn('chase caught cutscene failed', e); for (const [o, v] of shown) o.visible = v; done(); fadeEl.style.opacity = '0'; });
      }, 260);
    },
  });

  back = createBackHalf({
    stopMusic: () => { if (boss.music) { boss.music.pause(); boss.music.currentTime = 0; } stopCutsceneMusicKept(); mort.stopMusic(); },
    scene, world, loader: gltfLoader(), BASE, hero, say, sfx, toast, story, groundAt, camera, enemies, moose,
    mode: () => mode, simT: () => simT, cutscenePlaying, fourHands: () => fourHands, alicia: () => alicia, boss: () => boss,
    busResult: () => bus.result, billDoor: () => BILL_DOOR,
    meanwhileHide: () => [hero.group, fourHands.group, alicia.group, ...keptCrashCopies(), ...billObjs(), boss.postElmo && boss.postElmo.object].filter(Boolean),
    hideGameElmo: () => { for (const o of [boss.postElmo && boss.postElmo.object, boss.human, boss.meat]) if (o) o.visible = false; }, tajMarker: (n) => tajMarker(n, null), hermitAnchor: () => HERMIT.anchor, hermitSpots,
    hasLine: (k) => !!LINES[k], hitEnemy, killHero, shake: (v) => shake.add(v), camYaw: () => camYaw,
    setCamYaw: (y) => { camYaw = y; }, camReset: () => { camInit = false; }, setObjective: (t) => setObjective(t),
    startPeptidesTalk: () => { story.stage = 'talking'; story.talkStep = 0; story.talkT = 0; say(TALK[0]); if (railsOn) setObjective(OBJ_M2); },
    takeOffScuba: () => takeOffScuba(), georgeDogsDefeated: () => startTajStairsChase(), setMorning: (look) => setMorning(look), cutscenePlaying: () => cutscenePlaying(), mooseDead: () => !!mooseState.dead,
  });

  // ---------- after Elmo passes out: level2_post_elmo (Remington Steele) ----------
  // Shelly takes Bill's basement key off the sleeping Elmo ("Tucky boy.", "...eighty bucks...") and leaves Remington Steele standing in
  // front of his face ("I think you forgot Remington Steele over here."). Replaces the old manual TAKE KEY prompt. Skip = same end state.
  const postElmo = { wait: -1, started: false, done: false, result: null, hidden: [] };
  function keptCrashCopies() {   // the bus crash's adopted cabin, interior, shed, bus and Elmo
    const ad = bus.result && bus.result.adopted; const out = [];
    if (ad) for (const k of ['cabin', 'cabin_interior', 'shed', 'bus']) if (ad[k] && ad[k].object) out.push(ad[k].object);
    if (boss.human) out.push(boss.human); if (boss.meat) out.push(boss.meat);
    return out;
  }
  function startPostElmo() {
    if (postElmo.started) return; postElmo.started = true;
    story.stage = 'postElmo'; setObjective('');
    stopCutsceneSmoke();   // the bus crash engine smoke would double up with this scene's own
    const hide = [hero.group, ...keptCrashCopies(), ...billObjs()];
    postElmo.hidden = hide.map((o) => [o, o.visible]);
    busPrev.x = null;   // seat the bus on the ground exactly as the bus crash did
    playCutscene('level2_post_elmo', onPostElmoEnd, { anchor: { x: 0, y: 0, z: 0, yaw: 0 }, hide, groundAt, groundCarY: busGroundY, adopt: ['elmo'] })
      .catch((e) => { console.warn('post-Elmo cutscene failed', e); onPostElmoEnd(null); });
  }
  function onPostElmoEnd(r) {
    if (postElmo.done) return; postElmo.done = true; postElmo.result = r;
    for (const [o, v] of postElmo.hidden) o.visible = v;
    if (boss.meat) boss.meat.visible = false;
    // morning light stays for the rest of the level
    setMorning(r && r.endLook);
    // Elmo: the scene's own Elmo stays, asleep on his left side at (140.9, -62.917, 2417.5) yaw PI, not interactive
    const ad = r && r.adopted && r.adopted.elmo;
    if (ad) {
      if (boss.human && boss.human !== ad.object) boss.human.visible = false;
      ad.object.visible = true; ad.object.position.set(140.9, -62.917, 2417.5); ad.object.rotation.set(0, Math.PI, 0);
      boss.postElmo = ad;
      loader.loadAsync(BASE + 'elmo_meat_post_elmo_perf.glb').then((g) => {   // hold his last frame (asleep, breathing pose)
        const clip = g.animations.find((a) => a.name === 'perf') || g.animations[0]; if (!clip || !ad.model) return;
        if (boss.humanMixer) boss.humanMixer.stopAllAction();
        boss.postMixer = new THREE.AnimationMixer(ad.model); const act = boss.postMixer.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
        boss.postMixer.setTime(clip.duration);
      }).catch((e) => console.warn('post-Elmo pose', e));
    }
    if (boss.music) { boss.music.pause(); boss.music.currentTime = 0; }
    stopCutsceneMusicKept();
    // Shelly: (138.996, -62.933, 2416.475) yaw -1.8451, facing Bill's cabin
    hero.place(138.996, 2416.475, -1.8451); heroToGround(); camYaw = -1.8451; camInit = false;
    // the key: collected by the scene (full play and skip)
    boss.keyTaken = true; boss.canTakeKey = false;
    story.hasBasementKey = true; story.inventory = story.inventory || {}; story.inventory.bill_basement_key = true;
    story.stage = 'basementKey'; story.objectiveId = 'open_bill_basement'; setObjective(OBJ_HATCH);   // story step 14
  }
  function stepPostElmo(dt) {
    if (postElmo.wait >= 0 && !postElmo.started) { postElmo.wait -= dt; if (postElmo.wait < 0 && !cutscenePlaying()) startPostElmo(); }
  }

  // ---------- Bonus: revisiting Four Hands' cabin in free roam (story/voice-lines.md "Revisit lines") ----------
  // After the chase/sunrise, Four Hands is back in his Adirondack chair outside the cabin (Alicia has moved to the hermit camp).
  // Walking up to him plays the next revisit line (01..05, cycling) with its subtitle. Cooldown ~20 s, and the line only re-arms
  // once Shelly has walked well away, so standing next to him never spams.
  const REVISIT = { placed: false, i: 0, cool: 0, armed: true, log: [] };
  async function placeRevisitFourHands() {
    if (REVISIT.placed) return; REVISIT.placed = true;
    fourHands.x = FH_SEAT.x; fourHands.z = FH_SEAT.z; fourHands.yaw = FH_SEAT.yaw; fourHands.tired = false;
    if (fourHands.group) fourHands.group.rotation.set(0, fourHands.yaw, 0);
    try { await seatFourHands(); } catch (e) { console.warn('revisit Four Hands seat failed', e); }
  }
  function stepRevisit(dt) {
    if (!story.sunriseDone || !fourHands.group) return;
    if (!REVISIT.placed) placeRevisitFourHands();
    REVISIT.cool = Math.max(0, REVISIT.cool - dt);
    const d = Math.hypot(hero.x - fourHands.x, hero.z - fourHands.z);
    if (d > 13) REVISIT.armed = true;
    if (interiorOn || mode !== 'foot' || cutscenePlaying() || hero.dead) return;
    if (d < 5.5 && REVISIT.armed && REVISIT.cool <= 0) {
      const sub = $('subtitle');
      if (sub.classList.contains('show') && sub.dataset.key && !/^fourhands_m4_revisit/.test(sub.dataset.key)) return;   // let another line finish first
      REVISIT.armed = false; REVISIT.cool = 20;
      const key = 'fourhands_m4_revisit_0' + (REVISIT.i % 5 + 1); REVISIT.i++;
      say(key); REVISIT.log.push(key);
    }
  }

  function stepStory(dt) {
    stepMoose(dt);
    stepRevisit(dt);
    stepEnemies(dt);
    // sunset trigger: moose beaten, Shelly close to the cabin
    if (story.stage === 'toCabin' && !story.sunsetStarted && Math.hypot(hero.x - SUNSET_TRIGGER.x, hero.z - SUNSET_TRIGGER.z) < SUNSET_TRIGGER.reach) startSunset();
    stepTalk(dt);
    stepPart(dt);
    stepCabin(dt);
    stepChase(dt);
    stepPart2(dt);
    if (back) { back.step(dt); document.body.classList.toggle('backfight', back.holdsLeg() || back.inDogFight()); }
    stepElmo(dt);
    if (back && back.inScene()) { mort.stopMusic(); }
    else {
      mary.step(dt);
      jim.step(dt);
      chuck.step(dt);
      mort.step(dt);
      dom.step(dt);
    }
    stepHermit(dt);
    stepPostElmo(dt);
    const mv = input.move;
    const minigameLocked = !!(mary.locked() || jim.locked() || chuck.locked() || mort.locked() || dom.locked() || (back && back.locked && back.locked()));
    idleChatter.step(dt, {
      active: started && mode === 'foot' && !cutscenePlaying() && !hero.dead && !minigameLocked && !(back && back.inScene()) && !story.ending,
      x: hero.x, z: hero.z, moving: mv.len > 0.08,
      busy: say.busy() || cutscenePlaying(),
    });
    if (alicia.mixer) {
      alicia.mixer.update(dt);
      if (story.sunriseDone) {
        const hs = hermitSpots();
        alicia.x = hs.alicia[0]; alicia.z = hs.alicia[2];
        const ay = Math.hypot(hero.x - alicia.x, hero.z - alicia.z) < 16 ? Math.atan2(hero.x - alicia.x, hero.z - alicia.z) : Math.atan2(hs.talk[0] - alicia.x, hs.talk[2] - alicia.z);
        alicia.yaw = ay;
        alicia.group.visible = !cutscenePlaying();
      }
      alicia.group.position.set(alicia.x, groundAt(alicia.x, alicia.z), alicia.z);
      alicia.group.rotation.y = alicia.yaw;
    }
    // flashlight beam
    if (story.hasLight && story.lightOn !== false && mode === 'foot' && !mary.locked() && !chuck.locked() && !mort.locked() && !dom.locked()) {
      heldLight.intensity = 60;
      const gy = hero.groundY || 0;
      heldLight.position.set(hero.x, gy + 1.1, hero.z);
      heldTarget.position.set(hero.x + Math.sin(hero.yaw) * 12, gy + 0.2, hero.z + Math.cos(hero.yaw) * 12);
    } else heldLight.intensity = 0;
  }

  // ---------- first streaming around the spawn ----------
  setLoad(0.92, 'Loading the hills');
  await streamTiles(spawn[0], spawn[2], true);
  streamHouses(spawn[0], spawn[2]); streamCars(spawn[0], spawn[2]);
  rebuildTrees(spawn[0], spawn[2]);
  hero.place(spawn[0], spawn[2], SPAWN_YAW); heroToGround();
  hero.gear.toggle(false);   // the old stand-in gear (yellow tanks stuck on his hips) is not used any more
  // Lenny, Dec 16: Shelly enters Level 2 in the real scuba suit (Level 1's shelly_scuba_web.glb: wetsuit, mask, tank + BCD, regulator, fins),
  // and goes back to his normal look when he says "I'm not walking through Maine in flippers."
  let scubaOn = false;
  const normalLook = hero.look, normalKids = hero.group.children.map((k) => [k, k.visible]);   // remember what was showing (fur pelts etc. stay hidden)
  await hero.useScubaModel('models/l1/shelly_scuba_web.glb');
  if (hero.scubaHolder) { scubaOn = true; hero.gear.toggle(false); }
  function takeOffScuba() {
    if (!scubaOn) return;
    scubaOn = false;
    hero.scubaHolder.visible = false;
    for (const [k, v] of normalKids) k.visible = v;
    hero.look = normalLook;
    hero.gear.toggle(false);
  }
  setMode('foot');

  // ---------- intro (missions.md, Mission 2 step 1 + voice-lines.md) ----------
  let introT = -1, introStage = 0;
  function startGame() {
    if (started) return;
    started = true; sfx.unlock();
    $('loading').classList.add('done');
    introT = 0;
    if (railsOn) setObjective(OBJ_M2);
  }
  function stepIntro(dt) {
    if (introT < 0) return;
    introT += dt;
    if (introStage === 0 && introT > 0.3) { introStage = 1; introT = 0; stepOutT = 1.7; introDur = say('shelly_m3_tree_exit'); }   // he steps out of the portal tree
    else if (introStage === 1 && introT > introDur + 0.3) { introStage = 2; introT = 0; say('shelly_m3_ditch_gear'); takeOffScuba(); scubaPile.visible = true; sfx.crash(0.15); }
  }
  let introDur = 2.5, stepOutT = 0;

  // ---------- frame ----------
  let camOverride = null;   // debug: fixed camera [x,y,z, lookX,lookY,lookZ]
  let forced = null;   // debug: fixed controls for debugSteps
  const ctl = () => forced || input;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), shakeOff = new THREE.Vector3();
  let camInit = false, streamT = 0, mmT = 0, simT = 0;
  function step(dt) {
    simT += dt;
    const c = ctl();
    const look = forced ? (forced.look || 0) : input.takeLook();
    stepIntro(dt);
    if (deadT >= 0) { deadT += dt; if (deadT > 2.6 && (deadT > 14 || !deathVoice.busy())) respawn(); }   // hold Wasted until the death line finishes (max 14 s)
    if (mode === 'foot') {
      const fixedCam = interiorOn || (back && back.isFixedCam && back.isFixedCam());
      if (!fixedCam) camYaw -= look * 0.006;
      let mv = forced ? (forced.move || { x: 0, y: 0, len: 0 }) : input.move;
      if (((ctl().attack && !attackWas) || attackLatch) && (story.fightOn || enemyEngaged || (boss.active && !boss.asleep) || (back && (back.holdsLeg() || back.inDogFight())))) heroPunch();
      attackLatch = false;
      attackWas = ctl().attack;
      if (chase.ended && !story.sunriseDone) mv = { x: 0, y: 0, len: 0 };   // Dec 20: no control between beat 4 and the end of the sunrise
      if (ghChase && chase.active) {   // Guitar Hero chase mini-game is the whole scene: no player steering; Shelly runs on rails by himself only while the note track plays
        const n = nearestOnPath(hero.x, hero.z); const ty = Math.atan2(n.tx, n.tz);
        mv = ghChase.running() ? { x: 0, y: 1, len: 1 } : { x: 0, y: 0, len: 0 }; moveYawChase = ty; hero.sprinting = ghChase.running();
      }
      if (stepOutT > 0 || (started && introStage === 0)) { stepOutT -= dt; mv = { x: 0, y: 0.6, len: 0.6 }; camYaw = SPAWN_YAW; }   // walking out of the tree trunk
      if ((back && back.locked()) || mary.locked() || jim.locked() || chuck.locked() || mort.locked() || dom.locked()) mv = { x: 0, y: 0, len: 0 };
      else if (dom.slow()) mv = { x: mv.x * 0.6, y: mv.y * 0.6, len: mv.len * 0.6 };   // hauling the winch hook through the snow   // standing at Mary's window
      let moveYaw = moveYawChase != null ? moveYawChase : camYaw; moveYawChase = null;
      if ((interiorOn || (back && back.inScene())) && camInit) {   // indoors the camera is clamped/fixed, so steer relative to where the camera really looks
        const vx = camLook.x - camera.position.x, vz = camLook.z - camera.position.z;
        if (Math.hypot(vx, vz) > 0.3) moveYaw = Math.atan2(vx, vz);
      }
      hero.step(dt, deadT >= 0 ? { x: 0, y: 0, len: 0 } : mv, moveYaw, world, world.cars, 0);
      if (started) applyRails(dt);
      heroToGround();
    } else {
      const v = cur, car = v.car;
      const inp = deadT >= 0 ? NO_INPUT : { gas: c.gas, brake: c.brake, steer: c.steer };
      car.step(dt, inp, world);
      if (v.turret) {
        aimTurret(v, dt, look);
        v.turret.cool -= dt;
        if (c.fire && v.turret.cool <= 0 && !v.exploded) { if (fireTurret(v)) v.turret.cool = 0.3; }
      }
      hero.x = car.x; hero.z = car.z;
      // run over mailboxes
      for (const mb of mailboxes) if (mb.alive && car.speed > 3 && Math.abs(mb.x - car.x) < car.r && Math.abs(mb.z - car.z) < car.r && circleVsObb(mb.x, mb.z, 0.3, car)) smashMailbox(mb, car.x, car.z, car.speed * 0.6);
      // a hard hit on Four Hands with the car: push the car back, he reacts
      const dFH = Math.hypot(car.x - fourHands.x, car.z - fourHands.z);
      if (dFH < car.r && circleVsObb(fourHands.x, fourHands.z, 0.45, car) && car.speed > 2 && fourHands.hitT > 0.6) { fourHands.hitT = 0; sfx.hurt(); }
      let dy = Math.atan2(car.vx, car.vz); if (car.fwdSpeed < -0.5) dy += Math.PI;
      let want = car.speed > 1.5 ? dy : car.yaw;
      if (v.turret && v.turret.yaw && car.speed < 4 && (v.turret.target || v.turret.manualT > 0)) want = car.yaw + v.turret.yawA;   // parked turret: look where it aims
      let d = want - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      camYaw += d * Math.min(1, 3 * dt);
    }
    // other cars near the player: they roll, get pushed, burn
    const px = hero.x, pz = hero.z;
    for (const v of vehicles) {
      if (v.state !== 'ready') continue;
      const near = Math.hypot(v.car.x - px, v.car.z - pz) < 180;
      if (v !== cur && near && (v.car.speed > 0.02 || Math.abs(v.car.spin) > 0.01)) v.car.step(dt, NO_INPUT, world);
      if (near || v === cur) syncCar(v);
      if (v.stolen || v === cur) carHitsEnemies(v);
      v.damage.update(dt);
      if (v.damage.wrecked && !v.exploded) { v.burnT += dt; if (v.burnT >= CONFIG.EXPLODE_DELAY) explode(v); }
    }
    stepShots(dt);
    if (moose.mixer) {
      moose.mixer.update(dt);
      moose.group.position.set(moose.x, groundAt(moose.x, moose.z), moose.z);
      moose.group.rotation.set(0, moose.yaw, 0);
    }
    // Four Hands: idle, with a short flinch when hit
    if (fourHands.mixer) {
      fourHands.mixer.update(dt);
      fourHands.hitT += dt;
      const k = fourHands.hitT < 0.6 ? Math.sin(fourHands.hitT / 0.6 * Math.PI) : 0;
      const g = fourHands.group;
      g.position.set(fourHands.x, groundAt(fourHands.x, fourHands.z), fourHands.z);
      if (story.sunriseDone) g.visible = REVISIT.placed && !cutscenePlaying();   // gone during the chase end/sunrise; back in his chair at the cabin afterwards (revisit lines)
      if (fourHands.seated) g.rotation.set(0, fourHands.yaw, 0);
      else g.rotation.set(fourHands.tired ? 0.6 : -0.35 * k, fourHands.yaw, 0.2 * k, 'YXZ');
    }
    updateArrow(dt);
    stepStory(dt);
    if (story.fightOn || story.stage === 'moose') mooseBar.firstChild.style.width = story.mooseHP + '%';
    particles.update(dt); debris.update(dt); explosions.update(dt); vfx.update(dt);
    if (mode === 'foot' && !interiorOn && hero.sprinting && hero.speed > 3.2 && Math.random() < dt * 11) vfx.dustPuff(hero.x - Math.sin(hero.yaw) * 0.35, (hero.groundY || 0) + 0.1, hero.z - Math.cos(hero.yaw) * 0.35, 0, 0.5, 0, 0.65, true);
    if (mode === 'car' && cur && cur.car.speed > 5 && (input.gas || Math.abs(input.steer) > 0.35) && Math.random() < dt * 13) { const c = cur.car; vfx.dustPuff(c.x - c.bx * 1.9, (c.groundY || 0) + 0.15, c.z - c.bz * 1.9, -c.bx, 0.45, -c.bz, 0.85, true); }
    // streaming (every half second)
    streamT += dt;
    if (streamT > 0.5) {
      streamT = 0;
      streamTiles(px, pz, false); streamHouses(px, pz); streamCars(px, pz); streamHermit(px, pz);
      if (trees.dirty || Math.hypot(px - trees.lastX, pz - trees.lastZ) > 22) rebuildTrees(px, pz);
    }
  }
  // ---------- spot camera: near a cabin spot (OPEN showing) and while it opens, shift the camera to the side so Shelly
  // doesn't block the door / drawer / pillows and the item inside; then ease back to the normal follow camera ----------
  const SPOT_VIEW = {   // interior-local camera position and look-at point for each spot
    closet:    { cam: [-1.6, 2.4, -0.6],  look: [-3.9, 2.1, -0.75] },
    kitchen:   { cam: [-2.7, 2.9, -0.5],  look: [-1.45, 1.7, 0.9] },
    bathroom:  { cam: [3.3, 2.6, -0.9],   look: [2.45, 1.7, 1.4] },
    nightstand:{ cam: [2.6, 2.5, -0.4],   look: [4.05, 1.35, -1.2] },
    pillows:   { cam: [3.0, 3.0, 0.6],    look: [3.95, 1.55, -0.45] },
  };
  let spotCamK = 0, spotCamSpot = null, spotCamHold = 0;
  function stepSpotCam(dt) {
    let target = null;
    if (interiorOn && interior) {
      if (spotCamSpot && spotCamSpot.opened && spotCamHold > 0) {
        const [wx, wz] = fromLocal(spotCamSpot.local[0], spotCamSpot.local[1]);
        if (Math.hypot(hero.x - wx, hero.z - wz) < 2.3) { spotCamHold -= dt; target = spotCamSpot; } else spotCamHold = 0;
      }
      if (!target && nearSpot && !nearSpot.opened) { target = nearSpot; spotCamSpot = nearSpot; spotCamHold = 3.5; }
    }
    const want = target && SPOT_VIEW[target.id] ? 1 : 0;
    spotCamK += (want - spotCamK) * (1 - Math.exp(-(want ? 3.5 : 2.2) * dt));
    if (!interiorOn) spotCamK = 0;
  }
  const CAB_CAM = { off: [-1.5, -1.9], h: 5.4, follow: 0.8 };   // inside Four Hands' cabin: camera offset from the look point (cabin-local x, z), height above the floor
  const _sv = new THREE.Vector3(), _sl = new THREE.Vector3();
  const _mcp = new THREE.Vector3(), _mcl = new THREE.Vector3(), _mct = new THREE.Vector3();
  function updateCamera(dt) {
    stepSpotCam(dt);
    if (chaseCutCam) { const c = chaseCutCam; camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); return; }
    if (camOverride) { camera.position.set(camOverride[0], camOverride[1], camOverride[2]); camera.lookAt(camOverride[3], camOverride[4], camOverride[5]); return; }
    const mc = mode === 'foot' && ((back && back.hermitCam && back.hermitCam()) || mary.camShot() || jim.camShot() || chuck.camShot() || mort.camShot() || dom.camShot());
    if (mc) { const k = Math.min(1, dt * 4); camera.position.lerp(_mcp.set(mc[0], mc[1], mc[2]), k); _mcl.lerp(_mct.set(mc[3], mc[4], mc[5]), camInit ? k : 1); camera.lookAt(_mcl); camInit = true; return; }
    const bk = back && back.inScene() && mode === 'foot' ? back.cam() : null;
    if (bk) { const k = camInit ? 1 - Math.exp(-10 * dt) : 1; camPos.set(camPos.x + (bk[0] - camPos.x) * k, camPos.y + (bk[1] - camPos.y) * k, camPos.z + (bk[2] - camPos.z) * k); camLook.set(camLook.x + (bk[3] - camLook.x) * k, camLook.y + (bk[4] - camLook.y) * k, camLook.z + (bk[5] - camLook.z) * k); camInit = true; shake.offset(shakeOff); camera.position.copy(camPos).add(shakeOff); camera.lookAt(camLook); return; }
    _mcl.set(hero.x, (hero.groundY || 0) + 1.5, hero.z);
    let tx, ty, tz, dist, height;
    if (mode === 'car') { const c = cur.car; tx = c.x; tz = c.z; ty = c.groundY + 1.2; dist = cur.turret ? 9.5 : 8; height = cur.turret ? 3.8 : 3.2; }
    else { tx = hero.x; tz = hero.z; ty = (hero.groundY || 0) + 1.5; dist = interiorOn ? 3.3 : 5.6; height = interiorOn ? 2.1 : 1.4; }   // Dec 19: zoomed out a bit indoors
    // keep the camera out of the big trees, the cabin and the houses: pull it in when something is in the way
    _rd.set(-Math.sin(camYaw) * dist, height + ty - ty, -Math.cos(camYaw) * dist); const full = _rd.length(); _rd.normalize();
    camRay.set(_ro.set(tx, ty, tz), _rd); camRay.far = full;
    const inCabin = interiorOn && interior && mode !== 'car';
    if (!inCabin) {
      const hit = camRay.intersectObjects(camBlockers, true)[0];
      if (hit) { const f = Math.max(1.2, hit.distance - 0.35) / full; dist *= f; height *= f; }
    }
    let cx = tx - Math.sin(camYaw) * dist, cz = tz - Math.cos(camYaw) * dist;
    let cy = Math.max(ty + height, groundAt(cx, cz) + 1.0);
    let lx = tx, ly = ty, lz = tz;
    if (inCabin) {
      // Dec 20 (Lenny's phone playtest): fixed overhead room view. The camera sits high above the south-west corner outside the
      // room and looks down into it, so the whole cabin, every spot and Shelly are on screen at once and nothing is clamped
      // against a wall. The two walls between the camera and the room fade out while inside (see stepCabinWalls).
      // GGC-70 (Lenny's phone playtest: Four Hands' cabin camera too far back): same south-west overhead angle, but pulled in to about half
      // the distance and following Shelly, so he and the room read clearly on a phone. Look-at leans mostly on Shelly, a little on the room centre.
      const [hlx, hlz] = toLocal(hero.x, hero.z);
      const clx0 = Math.max(-3.6, Math.min(3.6, hlx)) * CAB_CAM.follow + -0.1 * (1 - CAB_CAM.follow), clz0 = Math.max(-1.8, Math.min(1.2, hlz)) * CAB_CAM.follow + -0.45 * (1 - CAB_CAM.follow);
      const bl = Math.max(0, Math.min(1, (hlx - 1.2) / 1.2));   // in the bedroom the partition wall (local x 2.1) would block a south-west view: slide the camera over the room
      const [fcx, fcz] = fromLocal(clx0 + CAB_CAM.off[0] * (1 - bl) + -0.4 * bl, clz0 + CAB_CAM.off[1]);
      cx = fcx; cz = fcz; cy = interior.position.y + INTERIOR_FLOOR_Y + CAB_CAM.h;
      const [flx, flz] = fromLocal(clx0, clz0); lx = flx; lz = flz; ly = interior.position.y + INTERIOR_FLOOR_Y + 0.6;
    }
    if (false && inCabin) {
      // Inside the cabin (Lenny's phone test: camera too tight). The room is only about 3.4 m deep, so instead of letting the
      // walls and the hidden ceiling/collision meshes pull the camera into Shelly's head, sit it a bit higher than the wall
      // tops (the cabin roof and the interior ceiling are hidden while inside) and keep it inside the room's footprint, so it
      // looks down over his shoulder into the room and never ends up outside an outer wall.
      const c = Math.cos(CABIN_ROT), sn = Math.sin(CABIN_ROT), ox = W.cabin.position[0], oz = W.cabin.position[2];
      let clx = c * (cx - ox) - sn * (cz - oz), clz = sn * (cx - ox) + c * (cz - oz);
      // stay in the same room as Shelly (bedroom and bathroom walls at local x 2.1 reach the ceiling)
      const hlx = c * (tx - ox) - sn * (tz - oz), hlz = sn * (tx - ox) + c * (tz - oz);
      const Z = hlx < 2.1 ? [-3.85, 1.85, -1.45, 1.45] : hlz < 0.58 ? [2.35, 4.1, -1.45, 0.4] : [2.35, 4.1, 0.8, 1.45];
      clx = Math.max(Z[0], Math.min(Z[1], clx)); clz = Math.max(Z[2], Math.min(Z[3], clz));
      if (Math.hypot(clx - hlx, clz - hlz) < 1.6) clz = Math.abs(Z[2] - hlz) > Math.abs(Z[3] - hlz) ? Z[2] : Z[3];   // backed against a wall: slide to the roomier side
      cx = ox + c * clx + sn * clz; cz = oz - sn * clx + c * clz;
      cy = interior.position.y + INTERIOR_FLOOR_Y + 2.75; ly = ty - 0.35;   // just under the wall tops
    }
    if (!inCabin && spotCamK > 0.001 && spotCamSpot && SPOT_VIEW[spotCamSpot.id] && interior) {
      const V = SPOT_VIEW[spotCamSpot.id];
      interior.updateMatrixWorld();
      _sv.copy(interior.localToWorld(new THREE.Vector3(...V.cam))); _sl.copy(interior.localToWorld(new THREE.Vector3(...V.look)));
      const e = spotCamK * spotCamK * (3 - 2 * spotCamK);
      cx += (_sv.x - cx) * e; cy += (_sv.y - cy) * e; cz += (_sv.z - cz) * e;
      lx += (_sl.x - lx) * e; ly += (_sl.y - ly) * e; lz += (_sl.z - lz) * e;
    }
    const k = camInit ? 1 - Math.exp(-10 * dt) : 1;
    camPos.set(camPos.x + (cx - camPos.x) * k, camPos.y + (cy - camPos.y) * k, camPos.z + (cz - camPos.z) * k);
    if (!camInit) camLook.set(lx, ly, lz); camInit = true;
    camLook.set(camLook.x + (lx - camLook.x) * k, camLook.y + (ly - camLook.y) * k, camLook.z + (lz - camLook.z) * k);
    shake.offset(shakeOff);
    camera.position.copy(camPos).add(shakeOff);
    camera.lookAt(camLook);
    const wantFov = inCabin ? 62 : mode === 'car' && cur ? 62 + Math.min(6, cur.car.speed * 0.25) : (hero.sprinting && hero.speed > 3.0 ? 66 : 62);
    if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov += (wantFov - camera.fov) * (1 - Math.exp(-4.5 * dt)); camera.updateProjectionMatrix(); }
  }
  const speedEl = $('speedNum'), healthEl = $('healthFill'), pHealthEl = $('pHealthFill'), actionEl = $('btnAction');
  let shownAction = '';
  function hud() {
    mm.style.display = (back && back.inScene()) ? 'none' : '';
    const bossAct = !cur && deadT < 0 && boss.active && (boss.canGrab || boss.canTakeKey);
    actionEl.classList.toggle('bossAct', bossAct);
    const want = deadT >= 0 || !started ? '' : cur ? 'EXIT CAR' : bossAct ? (boss.canGrab ? 'GRAB ICE CREAM' : 'TAKE KEY') : (!cur && (mary.actionLabel() || jim.actionLabel() || dom.actionLabel() || chuck.actionLabel() || mort.actionLabel() || l2SalvageLabel() || (back && back.actionLabel()))) ? (mary.actionLabel() || jim.actionLabel() || dom.actionLabel() || chuck.actionLabel() || mort.actionLabel() || l2SalvageLabel() || (back && back.actionLabel())) : (!cur && !interiorOn && cabinDoorNear) ? 'OPEN DOOR' : (interiorOn && nearSpot && !nearSpot.opened) ? 'OPEN' : (!hero.swimming && nearestCar()) ? 'ENTER CAR' : '';
    if (want !== shownAction) { shownAction = want; actionEl.textContent = want; actionEl.classList.toggle('show', !!want); }
    if (cur) { speedEl.textContent = Math.round(cur.car.speed * 3.6); healthEl.style.width = Math.round(cur.damage.health) + '%'; }
    if (pHealthEl) pHealthEl.style.width = Math.round(hero.health) + '%';
  }

  let last = performance.now(), frames = 0, fpsT = 0, fps = 0;
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    if (!paused && !cutscenePlaying()) { if (!consumeHitstop(dt)) step(dt); shake.update(dt); }   // the game waits while a cutscene plays
    updateCamera(dt); hud();
    mmT += dt; if (mmT > 0.1) { mmT = 0; drawMinimap(); }
    renderer.render(scene, camera);
    frames++; fpsT += dt; if (fpsT > 1) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    requestAnimationFrame(frame);
  }
  let paused = false;

  // ---------- debug hooks (testing) ----------
  const game = {
    level: 2, W, world, vehicles, hero, fourHands, moose, sfx, vfx, cabinRot: () => CABIN_ROT, mailboxes, hits, renderer, scene, camera,
    get mode() { return mode; }, get cur() { return cur ? cur.id : null; }, get fps() { return fps; },
    get started() { return started; },
    start: startGame,
    state() {
      return { mode, car: cur ? cur.id : null, x: +hero.x.toFixed(2), z: +hero.z.toFixed(2), y: +(hero.groundY || 0).toFixed(2),
        tiles: [...tileState.entries()].filter(([, s]) => s !== 'loading').map(([n]) => n),
        houses: W.houses.filter((h) => h.state === 'ready').length, cars: vehicles.filter((v) => v.state === 'ready').map((v) => v.id),
        stolen: vehicles.filter((v) => v.stolen).map((v) => v.id), trees: trees.meshes.map((l) => l[0] ? l[0].count : 0),
        calls: renderer.info.render.calls, tris: renderer.info.render.triangles, fps: Math.round(fps), hits: { ...hits },
        subtitle: $('subtitle').dataset.key || '', rails: railsOn, story: story.stage, mooseHP: story.mooseHP, chaseWalked: Math.round(chase.walked || 0), interior: interiorOn, objective: $('objective').textContent, scubaPile: scubaPile.visible, wasted: deadT >= 0 };
    },
    teleport(x, z, yaw = 0) { if (cur) exitCar(); hero.place(x, z, yaw); heroToGround(); camYaw = yaw; camInit = false; streamT = 1; },
    async ready() { const px = hero.x, pz = hero.z; await streamTiles(px, pz, true); streamHouses(px, pz); streamCars(px, pz); streamHermit(px, pz);
      for (let i = 0; i < 200; i++) { const ok = W.houses.every((h) => h.state !== 'loading') && vehicles.every((v) => v.state !== 'loading'); if (ok) break; await new Promise((r) => setTimeout(r, 100)); }
      rebuildTrees(px, pz); return game.state(); },
    walkTo(id) { const v = vehicles.find((w) => w.id === id); const c = v.car; c._axes(); game.teleport(c.x + c.ax * (c.hx + 1.2), c.z + c.az * (c.hx + 1.2), c.yaw); },
    enter(id) { const v = vehicles.find((w) => w.id === id); if (v && v.state === 'ready') { if (cur) exitCar(); enterCar(v); } return cur ? cur.id : null; },
    action, exit: exitCar,
    fire() { return cur && cur.turret ? fireTurret(cur) : false; },
    // run the game n steps with fixed controls: { gas, brake, steer, fire, move:{x,y,len}, look }
    debugSteps(n, controls = {}, dt = 1 / 30) { forced = { gas: false, brake: false, steer: 0, fire: false, ...controls }; paused = true; for (let i = 0; i < n; i++) step(dt); forced = null; paused = false; updateCamera(1); return game.state(); },
    setCamYaw(y) { camYaw = y; }, idleChatter: () => idleChatter.state(), mary: mary.debug, chuck: chuck.debug, mort: mort.debug, dom: dom.debug, hermit: () => ({ state: HERMIT.state, pos: HERMIT.obj ? HERMIT.obj.position.toArray() : null, rotY: HERMIT.obj ? HERMIT.obj.rotation.y : null, fire: HERMIT.obj ? (HERMIT.obj.getObjectByName('fire_light') || { getWorldPosition() {} }).getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)) : null, light: [hermitFire.visible, +hermitFire.intensity.toFixed(1)] }), beef: () => ({ started: beef.started, done: beef.done, skipped: beef.result ? !!beef.result.skipped : null, keptMusic: cutsceneMusicKept(), gameMusic: boss.music ? { paused: boss.music.paused, vol: boss.music.volume } : null, tod: story.timeOfDay, bg: scene.background && scene.background.isColor ? '#' + scene.background.getHexString() : (scene.background ? 'texture' : null), phase: boss.phase, checkpoint: boss.checkpoint, elmoCheckpoint: story.elmoCheckpoint, boss: [+boss.x.toFixed(3), +boss.z.toFixed(3), +boss.yaw.toFixed(4)], meat: boss.meat ? { vis: boss.meat.visible, p: boss.meat.position.toArray().map((v) => +v.toFixed(3)), yaw: +boss.meat.rotation.y.toFixed(4) } : null, humanVis: !!(boss.human && boss.human.visible), state: boss.state, sub: ($('subtitle').dataset.key || '') + '|' + $('subtitle').textContent, stage: story.stage }), postElmo: () => ({ started: postElmo.started, done: postElmo.done, wait: postElmo.wait, skipped: postElmo.result ? !!postElmo.result.skipped : null, adopted: postElmo.result && postElmo.result.adopted ? Object.keys(postElmo.result.adopted) : null, key: !!story.hasBasementKey, objectiveId: story.objectiveId, objective: document.getElementById('objective').textContent, tod: story.timeOfDay, stage: story.stage, hero: [+hero.x.toFixed(3), +hero.group.position.y.toFixed(3), +hero.z.toFixed(3), +hero.yaw.toFixed(4)], cs: cutscenePlaying() }), jim: jim.debug, freeRoam() { railsOn = false; chase.ended = true; story.part2 = true; story.stage = 'free'; }, get tokens() { return { ...story.tokens }; },
    view(v) { camOverride = v; },
    turret() { const v = vehicles.find((w) => w.turret); const T = v.turret; return T && T.yaw ? { yaw: +T.yawA.toFixed(3), pitch: +T.pitchA.toFixed(3), shots: T.shots, target: T.target ? { x: +T.target.x.toFixed(1), z: +T.target.z.toFixed(1) } : null } : null; },
    georgeDogsDefeated: () => startTajStairsChase(),
    chaseGame: () => ghChase && ghChase.debug(), chaseBeatVideo: (i, on) => ghChase && ghChase.setBeatVideo(i, on), chaseCutCam: () => chaseCutCam, chaseTap: () => ghChase && ghChase.hitTap(), set chaseCaughtCutscene(id) { chaseCaughtCutsceneId = id; },
    back: () => back, backDbg: () => back && ({ topic: back.debug.topic(), leg: back.debug.leg(), bill: back.debug.bill(), taj: back.debug.taj(), hermit: back.debug.hermit() }),
    elmo: () => ({ sub: ($('subtitle') || {}).dataset ? $('subtitle').dataset.key : '', active: boss.active, state: boss.state, phase: boss.phase, hp: +boss.hp.toFixed(1), checkpoint: boss.checkpoint, asleep: boss.asleep, keyTaken: boss.keyTaken, held: !!boss.held,
      canGrab: boss.canGrab, canTakeKey: boss.canTakeKey, meatLoaded: !!boss.meat, meatVisible: !!(boss.meat && boss.meat.visible), humanVisible: !!(boss.human && boss.human.visible), bottles: boss.bottles.length,
      x: +boss.x.toFixed(2), z: +boss.z.toFixed(2), yaw: +boss.yaw.toFixed(3), ground: +groundAt(boss.x, boss.z).toFixed(2), fridge: boss.fridge && { x: +boss.fridge.x.toFixed(2), y: +boss.fridge.y.toFixed(2), z: +boss.fridge.z.toFixed(2) },
      music: boss.music ? { paused: boss.music.paused, loop: boss.music.loop } : null, objective: ($('objective') || {}).textContent, stage: story.stage, objectiveId: story.objectiveId, heroHP: hero.health, dead: hero.dead }),
    partDbg: { drop: (x, z) => dropBodyPart({ x, z }), held: () => (heldPart ? { uses: heldPart.uses, breakT: +heldPart.breakT.toFixed(2), inHand: !!heldPart.g.parent } : null), label: () => l2SalvageLabel() },
    elmoDbg: { punch: () => heroPunch(), action: () => action(), dodge: () => bossDodge(), setHP: (v) => { boss.hp = v; }, cool: (v) => { boss.cool = v; }, respawn: () => { killHero(); }, invuln: (v) => { boss.invuln = v; } },
    busCrash: () => ({ stage: story.stage, started: !!story.busCrashStarted, done: !!story.busCrashDone, skipped: bus.result ? !!bus.result.skipped : null, endState: bus.result ? !!bus.result.endState : null, action: bus.result && bus.result.action, player: bus.result && bus.result.player, npcs: bus.result && bus.result.npcs, busPos: bus.result && bus.result.bus, adopted: bus.result && bus.result.adopted ? Object.keys(bus.result.adopted) : null, elmo: bus.elmo && { x: +bus.elmo.object.position.x.toFixed(2), y: +bus.elmo.object.position.y.toFixed(2), z: +bus.elmo.object.position.z.toFixed(2), vis: bus.elmo.object.visible, ground: +groundAt(bus.elmo.object.position.x, bus.elmo.object.position.z).toFixed(2) }, billVisible: billObjs().map((o) => o.visible), smoke: cutsceneSmoke(), boxes: world.boxes.filter((b) => /^bill_|^bus$/.test(b.house || '')).map((b) => b.house) }), startBusCrash, cs: { state: cutsceneState, skip: skipCutscene, freeze: freezeCutscene, play: (id, opts) => playCutscene(id, () => {}, opts || { anchor: { x: 0, y: 0, z: 0, yaw: 0 } }), georgeDogsDefeated: () => startTajStairsChase() }, georgeDogsDefeated: () => startTajStairsChase(), tajChase: () => ({ started: tajChase.started, done: tajChase.done, skipped: tajChase.result ? !!tajChase.result.skipped : null, adopted: tajChase.result && tajChase.result.adopted ? Object.keys(tajChase.result.adopted) : null, inside: !!tajChase.inside, tod: story.timeOfDay, checkpoint: story.checkpoint || null, stage: story.stage, hero: [+hero.x.toFixed(3), +hero.group.position.y.toFixed(3), +hero.z.toFixed(3), +hero.yaw.toFixed(3)], george: tajChase.george ? { vis: tajChase.george.visible, p: tajChase.george.position.toArray().map((v) => +v.toFixed(3)), meshes: (() => { let c = 0; tajChase.george.traverse((o) => { if (o.isSkinnedMesh) c++; }); return c; })(), noseShown: (() => { const n = tajChase.george.getObjectByName('george_nose_attached'); return n ? n.visible : null; })() } : null, cam: camera.position.toArray().map((v) => +v.toFixed(2)), voidVis: TAJ && TAJ.obj && TAJ.obj.getObjectByName('interior_void') ? TAJ.obj.getObjectByName('interior_void').visible : null, tajVis: TAJ && TAJ.obj ? TAJ.obj.visible : null, fade: (() => { const f = document.getElementById('l2Fade'); return f ? getComputedStyle(f).opacity : null; })(), heroVis: hero.group.visible, tajLoaded: TAJ ? TAJ.state : null, markers: { fd: tajMarker('front_door_interact', null), entry: tajMarker('interior_entry', null), npc: tajMarker('george_npc_spot', null) } }), busGroundY,
    roadEnemies: () => roadEnemies.map((e) => ({ id: e.id, x: +e.x.toFixed(2), z: +e.z.toFixed(2), home: e.home, y: e.group ? +e.group.position.y.toFixed(2) : null, ground: +groundAt(e.x, e.z).toFixed(2), vis: !!(e.group && e.group.visible), loaded: !!e.group, state: e.state, hp: e.hp, homeD: +Math.hypot(e.home[0] - e.x, e.home[1] - e.z).toFixed(2) })), roadBusy,
    scubaOn: () => scubaOn, landmarks: LANDMARKS, csShift: CS_SHIFT, part2: () => ({ stage: story.stage, target: part2Target(), houses: W.houses.map((h) => [h.owner, h.state]), landmarks: LANDMARKS.map((l) => [l.id, l.state]), cars: vehicles.map((v) => [v.id, v.state]) }), groundAt, RAILS, story, enemies, shedBox: () => shedBox, interiorFloor: () => (interior ? interior.position.y + INTERIOR_FLOOR_Y : null), floorCheck() { if (!interior) return null; const rc = new THREE.Raycaster(new THREE.Vector3(hero.x, hero.group.position.y + 1.2, hero.z), new THREE.Vector3(0, -1, 0), 0, 3); const h = rc.intersectObject(interior, true)[0]; return { feet: +hero.group.position.y.toFixed(3), floorHit: h ? +h.point.y.toFixed(3) : null, terrain: +groundAt(hero.x, hero.z).toFixed(3), hit: h ? h.object.name : null }; }, camDist() { return +camera.position.distanceTo(new THREE.Vector3(hero.x, hero.group.position.y + 1.2, hero.z)).toFixed(2); }, mooseState, alicia, chaseInfo: () => ({ endM: CHASE_END_M, walked: chase.walked, active: chase.active }), door: CABIN_DOOR, spots, openSpotById: (id) => { const sp = spots.find((s) => s.id === id); if (sp) openSpot(sp); return !!sp; }, spotInfo: () => spots.map((s) => ({ id: s.id, local: s.local && s.local.map((v) => +v.toFixed(2)), world: s.local && fromLocal(s.local[0], s.local[1]).map((v) => +v.toFixed(2)), opened: s.opened, open: +s.open.toFixed(2), hingeY: s.hinge ? +s.hinge.rotation.y.toFixed(2) : null, drawer: s.obj && s.kind === 'drawer' ? s.obj.position.toArray().map((v) => +v.toFixed(2)) : null })), bedroomSaid: () => bedroomSaid, nearSpot: () => nearSpot && nearSpot.id, localOf: () => toLocal(hero.x, hero.z).map((v) => +v.toFixed(2)), setStory: (k, v) => { story[k] = v; }, punch: () => heroPunch(),
    // test hook: jump to the end of the dark chase (flashlight in hand, near the 200 m point) so the chase-end cutscene triggers
    debugChaseEnd() { takeOffScuba(); story.hasLight = true; if (heldModel) heldModel.visible = true; if (!chase.active && !chase.ended) startChase(); game.teleport(204.4, 2763.9, -2.114); fourHands.x = 214; fourHands.z = 2769.5; return game.state(); },
    railsInfo() { const o = railsOutside(hero.x, hero.z); return { on: railsOn, outside: +o.out.toFixed(2), distToEnd: +Math.hypot(hero.x - RAILS.end.x, hero.z - RAILS.end.z).toFixed(2), arrow: arrow.visible }; },
  };
  window.__game = game;

  // ---------- go ----------
  setLoad(1, 'Ready');
  const tap = document.createElement('button'); tap.id = 'tapStart'; tap.textContent = 'PLAY';
  $('loading').querySelector('.box').appendChild(tap);
  if (params.get('autostart') === '1') startGame();
  else { tap.classList.add('show'); tap.addEventListener('click', startGame); tap.addEventListener('touchend', (e) => { e.preventDefault(); startGame(); }); }
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
}

main().catch((e) => { console.error(e); const el = $('loadError'); if (el) el.textContent = 'Level 2 failed to load: ' + (e && e.message ? e.message : e); });
