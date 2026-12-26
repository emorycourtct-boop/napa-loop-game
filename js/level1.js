// LEVEL 1, PART A: "The drive" (Mission 1, If You're Comfortable, You're Worthless).
// Shelly drives the Tesla home on a straight road outside Verdana Village, dodging pallets.
// One pallet is a guaranteed scripted hit: the car starts leaking, gets weaker, and stalls just past the community gate.
// Then Shelly gets out on foot (Part B comes next).
//
// Cutscene hooks (playback is NOT built yet; see README "Level 1 cutscene hooks"):
//   game.cutscenePlayer = async (id, ctx) => {...}   // set this later; the game calls it at each trigger
//   game.freeCam = { pos, target, fov }              // camera override ([x,y,z] arrays or THREE.Vector3)
//   game.hidePallet(id) / game.showPallet(id)        // 'scripted_pallet', 'game_pallet_1'...
//   game.handoffs.handoff_to_driving_gameplay(onEnd, ctx)
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { loadWorld } from './world.js';
import { Vehicle } from './vehicles.js';
import { Character } from './character.js';
import { Pallets } from './pallets.js';
import { Input, NO_INPUT } from './input.js';
import { Sfx, Shake } from './fx.js';
import { Particles, Debris } from './effects.js';
import { Minimap } from './minimap.js';
import { makeBox } from './collision.js';
import { gltfLoader, keepLod0 } from './gltf.js';
import { LINES, makeSay, randomShellyQuip, makeIdleChatter } from './lines.js';
import { installPartB } from './partb.js';
import { installFreeRoam } from './freeroam.js';
import { buildHouseNumbers } from './housenumbers.js';
import { buildPools } from './water.js';
import { installCutscenes } from './cutscene.js';
import { installClubEnemies } from './clubenemies.js';
import { enhanceWorldMaterials, attachContactShadow } from './pbr.js';
import { PooledVFX, attachHeadlights } from './vfx.js';
import { triggerHitstop, consumeHitstop, applyRendererPolish } from './polish.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- Level 1 settings ----------
const L1 = {
  ...CONFIG,
  CAR: { ...CONFIG.CAR, halfWidth: 1.02, halfLength: 2.38, maxSpeed: 24 },
  WORLD_MODEL: 'models/l1/verdana_village_napa_loop_web.glb',   // Forge web-slim copy of the Verdana Village scene
  PALLET_MODEL: 'models/l1/wooden_pallet_web.glb',
  CAR_MODEL: 'models/l1/tesla_model_y_2024_web.glb',   // Forge web-slim copy of assets/cars/tesla_model_y_2024
  CAR_MODEL_LENGTH: 4.75,
  CAR_MODEL_FORWARD_YAW: 0,
  CHARACTER_MODEL: 'models/l1/shelly_web.glb',          // Forge web-slim copy of assets/characters/shelly
  CHARACTER_HEIGHT: 1.815,
  CHARACTER_FORWARD_YAW: 0,
  ROAD_MODEL: 'models/l1/estero_road_segment_web.glb',   // Forge web-slim road tile (20 m long)
  GATE_MODEL: 'models/l1/verdana_village_gate_web.glb',   // Forge web-slim Verdana Village entry gate (Part A end point)
  PALM_MODEL: 'models/l1/vv_palm_web.glb',              // Forge web-slim Verdana Village palm
  START_SPEED: 9,                                // m/s the car is rolling at when control starts (matches the opening cutscene hand-off)
  LEAK_MIN_SPEED: 10,                            // the leaking car slowly loses top speed down to this (m/s)
};
const HEAD = -2.8776;                                  // driving direction (toward the community)
const FX = Math.sin(HEAD), FZ = Math.cos(HEAD);        // forward
const LX = Math.cos(HEAD), LZ = -Math.sin(HEAD);       // left (car's +x)
const Z0 = 900, START = { x: 36.99 + 0.2704 * Z0, z: Z0 };   // the road is the straight line of Napa Loop, continued out of town
const P = (s, lat = 0) => ({ x: START.x + FX * s + LX * lat, z: START.z + FZ * s + LZ * lat });   // s = meters along the road
const sOf = (x, z) => (x - START.x) * FX + (z - START.z) * FZ;
const latOf = (x, z) => (x - START.x) * LX + (z - START.z) * LZ;
const GATE_S = (Z0 - 226) / -FZ;          // community gate (just outside the Verdana Village ground)
let STALL_S = GATE_S + 10.2;              // the car stops here; replaced at load by the gate model's car_stall_point (12 m past the gate)
const STALL_COAST = 14;                   // the engine dies this many meters before the stall point, then the car rolls to a stop on it
const ROAD_END_S = (Z0 - 221) / -FZ;
const STUB_END = { x: 95.53, z: 218.21 };          // middle of the Napa Loop scene road's end edge (scene road vertices (92.13, 219.55) and (98.93, 216.87))
const STUB_END_LAT = (STUB_END.x - START.x) * LX + (STUB_END.z - START.z) * LZ;      // where the outside road meets Napa Loop
const ROAD_BACK_S = -150;                  // the road runs back to here behind the spawn (the opening cutscene drives in from s = -117)      // where the outside road meets Napa Loop
const SCRIPTED_S = 170;                    // the one pallet he always hits (moved up from 380: the entry monument's stall point is now ~390 m from spawn)
const DODGE = [[70, -1.6], [105, 1.9], [140, -0.4], [205, -2.2], [228, 0.9], [250, -1.2], [272, 2.0], [295, -2.4], [318, 0.4],
  [345, 1.8], [372, -1.5]];
const CHECKPOINTS = [0, 120, SCRIPTED_S + 25, 300];

// ---------- loading screen ----------
const parts = {}, weights = { world: 0.55, models: 0.35, extra: 0.1 };
function setProgress(name, v, text) {
  parts[name] = v;
  const total = Object.keys(parts).reduce((s, k) => s + parts[k] * (weights[k] || 0), 0);
  $('barFill').style.width = Math.round(total * 100) + '%';
  if (text) $('loadText').textContent = text;
}

async function main() {
  const t0 = performance.now();
  document.body.classList.add('level1');
  document.title = 'Level 1: The drive home';
  $('loadTitle').textContent = 'Level 1: The drive home';
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = false;
  const SKY = 0xf6cba4;    // late-afternoon / dusk drive home
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.FogExp2(0xf4c49a, 0.0028);
  applyRendererPolish(renderer, scene, 'level1');
  const hemi = new THREE.HemisphereLight(0xffe2c8, 0x5d5a4a, 1.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc08a, 1.7); sun.position.set(-40, 60, -100); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 600);
  function resize() { renderer.setSize(window.innerWidth, window.innerHeight, false); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  const input = new Input();
  const sfx = new Sfx(), shake = new Shake();
  input.onFirstInput = () => sfx.unlock();
  { const sb = $('btnSprint'); if (sb) { const on = (v) => { hero.sprinting = v; sb.classList.toggle('on', v); };
    sb.addEventListener('pointerdown', (e) => { e.preventDefault(); try { sb.setPointerCapture(e.pointerId); } catch (_) {} on(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) sb.addEventListener(ev, () => on(false));
    window.addEventListener('keydown', (e) => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') on(true); });
    window.addEventListener('keyup', (e) => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') on(false); }); } }
  const say = makeSay($('subtitle'), sfx);
  const idleChatter = makeIdleChatter((k) => say(k));
  let toastTimer = 0;
  const toast = (text, ms = 1300) => { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms); };
  let currentObjective = '';
  const objective = (text) => { currentObjective = text || ''; $('objective').textContent = text; $('objective').classList.toggle('show', !!text); if ($('objText')) $('objText').textContent = panelObjective(); };
  // The objective panel never mentions the scuba gear or the clubhouse before the failed no-gear dive.
  const panelObjective = () => {
    const t = currentObjective;
    if (t && !/scuba|clubhouse|tank/i.test(t)) return t;
    if (/scuba|clubhouse|tank/i.test(t)) return t;   // only set by the game after the failed dive
    return 'Get home.';
  };
  if ($('objBtn')) {
    $('objBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const p = $('objPanel'); p.classList.toggle('open'); $('objText').textContent = panelObjective(); });
  }

  // ---------- load ----------
  setProgress('world', 0, 'Loading Verdana Village');
  const particles = new Particles(scene), debris = new Debris(scene), vfx = new PooledVFX(scene, 160);
  const tesla = new Vehicle(L1, particles, { type: 'suv', color: 0x111111 });
  const hero = new Character(L1);
  const pallets = new Pallets(scene, L1, null);
  const loader = gltfLoader();
  const [world, , roadGltf, palmGltf, gateGltf] = await Promise.all([
    loadWorld(L1, scene, (p) => setProgress('world', p, 'Loading Verdana Village')),
    Promise.all([tesla.load(scene), hero.load(), pallets.load(() => {})]).then(() => setProgress('models', 1, 'Loading the Tesla and Shelly')),
    loader.loadAsync(L1.ROAD_MODEL),
    loader.loadAsync(L1.PALM_MODEL).catch(() => null),
    loader.loadAsync(L1.GATE_MODEL),
  ]);
  setProgress('extra', 1, 'Building the road');
  scene.add(hero.group);
  const car = tesla.car;
  world.cars = [car];
  buildPools(scene, world.pools);   // backyard pool water (was only built in the sandbox, so Level 1 pools had no water)
  const houseNumbers = buildHouseNumbers(scene, world);
  world.bounds = { minX: -235, maxX: 475, minZ: -295, maxZ: Z0 + 200 };

  // ---------- the Verdana Village entry monument + boulevard (Forge model v2; the real entry has no gate) ----------
  // Model space: local -Z = inbound, +X = right shoulder when entering. Placed rotated 180 deg about Y relative to the
  // inbound direction (placement.json), so local -Z points along the road toward the community.
  // Lined up with boulevard_end_joins_terrain_roads on the road centre line where the outside road meets the Napa Loop scene.
  enhanceWorldMaterials(world.group, { defaultGround: 'grass' });
  enhanceWorldMaterials(roadGltf.scene, { forceKind: 'asphalt' });
  enhanceWorldMaterials(gateGltf.scene, { defaultGround: 'concrete' });
  const gateRoot = gateGltf.scene;
  gateRoot.rotation.y = HEAD + Math.PI;
  scene.add(gateRoot); gateRoot.updateMatrixWorld(true);
  const emptyLocal = (name) => { const n = gateRoot.getObjectByName(name); return n ? n.getWorldPosition(new THREE.Vector3()) : null; };
  // Placement so both ends line up:
  //  - the far end: boulevard_end_joins_terrain_roads goes on the middle of the Napa Loop scene road's end edge (the stub),
  //    STUB_END below, measured from the scene model; the boulevard's inbound end edge there matches the stub edge.
  //  - turned so the boulevard_start empty (inbound carriageway centre at County Rd 850) lands on the outside road's centre line.
  //    That needs about -0.36 deg from a straight 180 deg turn, because the scene road leaves its end at a slight angle.
  { const S = emptyLocal('boulevard_start_at_county_rd_850'), E = emptyLocal('boulevard_end_joins_terrain_roads');
    if (S && E) {
      const Ls = Math.hypot(E.x - S.x, E.z - S.z);
      const latS = latOf(S.x, S.z), latE = latOf(E.x, E.z);
      const want = Math.asin(Math.max(-1, Math.min(1, (latS - latE + STUB_END_LAT) / Ls)));   // turn so end lat -> STUB_END_LAT while start stays on lat 0
      gateRoot.rotation.y += want; gateRoot.updateMatrixWorld(true);
    }
    const E2 = emptyLocal('boulevard_end_joins_terrain_roads') || new THREE.Vector3();
    gateRoot.position.x += STUB_END.x - E2.x; gateRoot.position.z += STUB_END.z - E2.z; gateRoot.updateMatrixWorld(true);
    const S2 = emptyLocal('boulevard_start_at_county_rd_850');
    if (S2) { const dl = -latOf(S2.x, S2.z); gateRoot.position.x += LX * dl; gateRoot.position.z += LZ * dl; gateRoot.updateMatrixWorld(true); }
  }
  const empty = (name) => { const n = gateRoot.getObjectByName(name); return n ? n.getWorldPosition(new THREE.Vector3()) : null; };
  const bStart = empty('boulevard_start_at_county_rd_850');
  const BOULEVARD_START_S = bStart ? sOf(bStart.x, bStart.z) : ROAD_END_S;   // the boulevard model has its own road from here on
  // clubhouse: the two big axis-aligned boxes around the rotated clubhouse buildings blocked the main door
  // (the door at (317.4, -135.0) was ~17 m inside the box). Replace them with boxes turned to match the buildings.
  {
    const deg = Math.PI / 180, YAW = 129.09 * deg;
    const ux = Math.cos(YAW), uz = -Math.sin(YAW), nx = 0.7761, nz = -0.6306;
    const obb = (u0, u1, n0, n1, h) => { const u = (u0 + u1) / 2, n = (n0 + n1) / 2; return makeBox(u * ux + n * nx, u * uz + n * nz, (u1 - u0) / 2, (n1 - n0) / 2, YAW, 'clubhouse', h); };
    for (const b of world.boxes) {
      if (b.kind === 'clubhouse' && ((Math.abs(b.x - 282.82) < 0.1 && Math.abs(b.z + 100.9) < 0.1) || (Math.abs(b.x - 310.14) < 0.1 && Math.abs(b.z + 40.91) < 0.1))) b.disabled = true;
    }
    world.boxes.push(obb(-135, -73, 239, 330.3, 10));   // clubhouse main building; door side ends at the wall
    world.boxes.push(obb(-191.5, -132.5, 251.5, 289.5, 8));   // second clubhouse building
  }
  const gateCols = [];
  gateRoot.traverse((o) => { if (o.isMesh && /convcolonly|col-colonly/.test(o.name)) gateCols.push(o); });
  for (const o of gateCols) {   // the model's box colliders (sign, pillar, gazebo, lamp, median islands) -> 2D collision boxes
    o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const w = o.localToWorld(c.clone());
    const mb = makeBox(w.x, w.z, sz.x * o.scale.x / 2, sz.z * o.scale.z / 2, gateRoot.rotation.y, 'wall', sz.y * o.scale.y);
    if (/median/.test(o.name)) mb.median = true;
    world.boxes.push(mb);
  }
  keepLod0(gateRoot);
  gateRoot.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const stallPt = empty('car_stall_point'), stallZone = empty('stall_trigger_zone') || stallPt;
  if (stallPt) STALL_S = sOf(stallPt.x, stallPt.z);
  const LEAK_CREEP = 4;                     // m/s: slowest the leaking car moves before the stall trigger
  let leakSlowT = 0;
  const STALL_TRIGGER_S = (stallZone ? sOf(stallZone.x, stallZone.z) : STALL_S) - STALL_COAST;   // old spot: just past the entrance sign
  // New stop (Lenny, Dec 15, 2026): about 50 m before the first houses of the Napa Loop houses area.
  // First house edges (from data/colliders.json) start at s = 819.2 along the road, so the car stops at s = 769.2.
  const FIRST_HOUSE_S = 819.2;
  const DIE_S = FIRST_HOUSE_S - 50;
  const DIE_TRIGGER_S = DIE_S - STALL_COAST;
  const gateInfo = { root: gateRoot, stallPoint: stallPt, stallZone, spawnA: empty('spawn_inbound_lane_A'), spawnB: empty('spawn_inbound_lane_B'),
    monumentSignFront: empty('monument_sign_front'), boulevardStart: bStart, boulevardEnd: empty('boulevard_end_joins_terrain_roads') };

  // ---------- the road out of town (tiled road segment, instanced) ----------
  const roadYaw = Math.atan2(-FZ, FX);   // tile's long axis (+x) along the road
  const tiles = [];
  for (let s = ROAD_BACK_S; s + 20 <= BOULEVARD_START_S + 0.5; s += 20) tiles.push(s + 10);
  if (!tiles.length || tiles[tiles.length - 1] + 10 < BOULEVARD_START_S - 0.5) tiles.push(BOULEVARD_START_S - 10);   // last tile ends right where the boulevard road begins (no gap)
  keepLod0(roadGltf.scene); roadGltf.scene.updateMatrixWorld(true);
  const tileM = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roadYaw), one = new THREE.Vector3(1, 1, 1);
  roadGltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mat = new THREE.MeshLambertMaterial({ map: o.material.map || null, color: o.material.color });
    const im = new THREE.InstancedMesh(o.geometry, mat, tiles.length);
    tiles.forEach((s, i) => { const p = P(s); tileM.compose(new THREE.Vector3(p.x, 0.14, p.z), q, one).multiply(o.matrixWorld); im.setMatrixAt(i, tileM); });
    im.computeBoundingSphere(); scene.add(im);
  });
  // ground outside the community (the Verdana Village ground stops at z = 221)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, Z0 + 200 - 220.9), new THREE.MeshLambertMaterial({ color: 0x5e8a3c }));
  enhanceWorldMaterials(ground, { forceKind: 'grass' });
  ground.rotation.x = -Math.PI / 2; ground.position.set(160, -0.02, (220.9 + Z0 + 200) / 2); scene.add(ground);
  // the outside road on the mini map
  { const a = P(ROAD_BACK_S, 3.65), b = P(ROAD_BACK_S, -3.65), c = P(BOULEVARD_START_S, 3.65), d = P(BOULEVARD_START_S, -3.65);
    world.roads.push([[a.x, a.z], [b.x, b.z], [c.x, c.z]], [[b.x, b.z], [d.x, d.z], [c.x, c.z]]); }
  // road edges: invisible walls so the drive stays linear
  const wall = (s0, s1, lat) => { const m = P((s0 + s1) / 2, lat); const wb = makeBox(m.x, m.z, 0.3, (s1 - s0) / 2, HEAD, 'wall', 1); wb.driveOnly = true; world.boxes.push(wb); };   // driveOnly: on foot these invisible walls are ignored
  const WALL_END_S = DIE_S + 12;   // the drive now continues down Napa Loop to the new stop
  for (let s = ROAD_BACK_S; s < WALL_END_S; s += 40) { const e = Math.min(WALL_END_S, s + 40); wall(s, e, 6.9); wall(s, e, -6.9); }
  { const m = P(ROAD_BACK_S); world.boxes.push(makeBox(m.x, m.z, 7, 0.4, HEAD, 'wall', 1)); }

  // palms along the road (one instanced mesh per palm part)
  const roadPalms = { meshes: [], spots: [] };
  if (palmGltf) {
    const spots = [];
    for (let s = ROAD_BACK_S + 12; s < BOULEVARD_START_S - 6; s += 23) for (const side of [1, -1]) spots.push(P(s + (side > 0 ? 0 : 11), side * (9.5 + ((s * 7) % 3))));
    keepLod0(palmGltf.scene); palmGltf.scene.updateMatrixWorld(true);
    palmGltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const mat = new THREE.MeshLambertMaterial({ map: o.material.map || null, color: o.material.color, alphaTest: o.material.alphaTest || 0, transparent: false, side: o.material.side });
      const im = new THREE.InstancedMesh(o.geometry, mat, spots.length);
      spots.forEach((p, i) => { tileM.compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), new THREE.Vector3(1, 1, 1).multiplyScalar(0.9 + (i % 4) * 0.08)).multiply(o.matrixWorld); im.setMatrixAt(i, tileM); });
      im.computeBoundingSphere(); scene.add(im); roadPalms.meshes.push(im);
    });
    roadPalms.spots = spots;
  }

  // ---------- code-built set dressing: gas station ----------
  const box = (w, h, d, color, s, lat, y = h / 2, yaw = 0, collide = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    const p = P(s, lat); m.position.set(p.x, y, p.z); m.rotation.y = HEAD + yaw; scene.add(m);
    if (collide) world.boxes.push(makeBox(p.x, p.z, w / 2, d / 2, HEAD + yaw, 'wall', h));
    return m;
  };
  const signTex = (lines, bg, fg, w = 512, h = 160) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((t, i) => { g.font = 'bold ' + (i ? 40 : 64) + 'px sans-serif'; g.fillText(t, w / 2, h * (lines.length === 1 ? 0.5 : 0.33 + i * 0.36)); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const sign = (tex, w, h, s, lat, y, yaw = Math.PI) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); const p = P(s, lat); m.position.set(p.x, y, p.z); m.rotation.y = HEAD + yaw; scene.add(m); return m; };
  // gas station (right side) - Shelly's gas line plays as he passes it
  const GAS_S = 228;
  box(12, 0.5, 8, 0xf2f2f2, GAS_S, -16, 4.6);
  for (const [a, b] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) box(0.35, 4.4, 0.35, 0xcccccc, GAS_S + a, -16 + b, 2.2);
  box(1, 1.3, 2.2, 0xc0392b, GAS_S - 2, -16, 0.65, 0, true); box(1, 1.3, 2.2, 0xc0392b, GAS_S + 2, -16, 0.65, 0, true);
  box(9, 3.2, 6, 0xe9e4da, GAS_S + 1, -25, 1.6, 0, true);
  box(0.3, 5, 0.3, 0x777777, GAS_S - 10, -9.5, 2.5);
  sign(signTex(['GAS', 'Regular $4.89'], '#b8231b', '#fff'), 3.2, 1.1, GAS_S - 10, -9.5, 5.4);
  // ---------- pallets ----------
  const palletList = DODGE.map(([s, lat], i) => { const p = P(s, lat); return { ...p, yaw: (i * 1.3) % 3, id: 'game_pallet_' + (i + 1) }; });
  const sp = P(SCRIPTED_S, 0.8);
  palletList.push({ ...sp, yaw: 0.12, id: 'scripted_pallet' });
  pallets.spawn(palletList);
  pallets.items.forEach((it, i) => { it.id = palletList[i].id; });
  const scripted = pallets.items.find((it) => it.id === 'scripted_pallet');
  pallets.onBreak = (it, speed) => { if (it === scripted) return; shake.add(0.32); sfx.woodBreak(); vfx.woodBurst(it.x, 0.35, it.z, 12); triggerHitstop(0.042); };
  function hidePallet(id) { const it = pallets.items.find((p) => p.id === id); if (!it || it.hidden) return false; it.hidden = true; it.broken = true; pallets.group.remove(it.mesh); return true; }
  function showPallet(id) { const it = pallets.items.find((p) => p.id === id); if (!it || !it.hidden) return false; it.hidden = false; it.broken = false; pallets.group.add(it.mesh); return true; }

  // ---------- fluid trail after the hit (one instanced mesh, ring buffer) ----------
  const TRAIL_N = 700;
  const trailGeo = new THREE.CircleGeometry(0.17, 8); trailGeo.rotateX(-Math.PI / 2);
  const trail = new THREE.InstancedMesh(trailGeo, new THREE.MeshBasicMaterial({ color: 0x0b1f1a, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), TRAIL_N);
  trail.frustumCulled = false; trail.count = 0; scene.add(trail);
  let trailI = 0, trailOn = false, trailLastX = 0, trailLastZ = 0;
  function dropTrail() {
    const x = car.x + car.ax * 0.55 + car.bx * 0.9, z = car.z + car.az * 0.55 + car.bz * 0.9;
    if (Math.hypot(x - trailLastX, z - trailLastZ) < 0.32) return;
    trailLastX = x; trailLastZ = z;
    const k = 0.6 + Math.random() * 0.9;
    tileM.compose(new THREE.Vector3(x + (Math.random() - 0.5) * 0.1, 0.03, z), q.identity(), new THREE.Vector3(k, 1, k * 1.3));
    trail.setMatrixAt(trailI, tileM); trailI = (trailI + 1) % TRAIL_N; trail.count = Math.min(TRAIL_N, trail.count + 1);
    trail.instanceMatrix.needsUpdate = true;
  }

  // ---------- state ----------
  let mode = 'car', phase = 'intro', camYaw = HEAD, snapCamera = true, camFov = 62, cutsceneActive = false;

  let checkpoint = 0, sputterT = 6, sputterOn = 0, stopT = 0, gasSaid = false, myDaySaid = false;
  const game = { houseNumbers,
    THREE, scene, camera, renderer, world, car, tesla, hero, pallets, input, vfx, config: L1, level: 'level-1', part: 'A',
    get phase() { return phase; }, get mode() { return mode; }, get cutsceneActive() { return cutsceneActive; },
    freeCam: null, cutscenePlayer: null, triggersFired: [], lines: LINES, say,
    hidePallet, showPallet, roadPoint: P, roadS: sOf,
    marks: { ROAD_BACK_S, START_S: 0, SCRIPTED_S, GATE_S, STALL_S, GAS_S, BOULEVARD_START_S },
    stats: { loadMs: 0, hits: 0 },
    paused: false,
  };
  game.gate = gateInfo;   // the entry monument model and its empties (stall point, trigger zone, inbound spawn points, monument sign, boulevard start/end)
  window.__game = game;

  function setMode(m) {
    mode = m; input.mode = m;
    document.body.classList.toggle('foot', m === 'foot'); document.body.classList.toggle('car', m === 'car');
    hero.group.visible = m === 'foot' || !!(freeRoam && freeRoam.inGolfCart);
    if (m === 'foot') input.clearDriving();
  }
  function placeCar(s, lat, speed, yaw = HEAD) {
    const p = P(s, lat); tesla.place(p.x, p.z, yaw);
    car.vx = Math.sin(yaw) * speed; car.vz = Math.cos(yaw) * speed;
    camYaw = yaw; snapCamera = true;
  }
  attachContactShadow(car.group, 1.28, 2.75, 0.04, 0.50);
  attachHeadlights(car.group, 0.96, 2.35, 0.68);
  attachContactShadow(hero.group, 0.48, 0.48, 0.03, 0.42);
  car.onCrash = (impact, hit, b, local) => {
    if (cutsceneActive) return;
    const power = Math.min(1, impact / 16);
    shake.add(0.2 + power * 0.6); sfx.crash(power); vfx.sparkBurst(car.x + local.x, 0.65, car.z + local.z, 10); if (impact > 7) triggerHitstop(0.046);
    if (tesla.damage) tesla.damage.stolenRule = false;   // the story Tesla keeps its own scripted breakdown
    if (impact > 3) tesla.damage.hit(new THREE.Vector3(local.x, 0.75, local.z), new THREE.Vector3(local.nx, 0, local.nz), impact, (impact - 3) * 0.8);
    tesla.damage.health = Math.max(phase === 'drive' ? 60 : 30, tesla.damage.health);   // the Tesla can't die before the gate
  };

  // ---------- cutscene hooks ----------
  function setCam(fc) {
    if (!fc) { game.freeCam = null; return; }
    const v = (a) => (a && a.isVector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]));
    game.freeCam = { pos: v(fc.pos), target: v(fc.target), fov: fc.fov || 62 };
  }
  game.setFreeCam = (pos, target, fov) => setCam({ pos, target, fov });
  game.debugSteps = (n) => { for (let i = 0; i < n; i++) step(); };
  game.idleChatter = () => idleChatter.state();   // test helper: advance the simulation
  game.debugJump = (s, speed = 15) => { if (mode === 'car') placeCar(s, 0, speed); };   // test helper: move the car along the road
  game.releaseFreeCam = () => { game.freeCam = null; snapCamera = true; camYaw = car.yaw; };
  const cutsceneCan = (id) => typeof game.cutscenePlayer === 'function' && (!game.cutscenePlayer.has || game.cutscenePlayer.has(id));
  async function trigger(id, ctx) {
    game.triggersFired.push({ id, t: performance.now(), ctx });
    window.dispatchEvent(new CustomEvent('cutscene-trigger', { detail: { id, ctx } }));
    if (!cutsceneCan(id)) return false;   // no player for this one: the game runs its own simple version
    cutsceneActive = true; document.body.classList.add('cutscene'); input.clearDriving();
    let handled = true;
    try { handled = await game.cutscenePlayer(id, ctx); } catch (e) { console.warn('cutscene failed', id, e); handled = false; }
    if (handled === false) { if (cutsceneActive) { cutsceneActive = false; document.body.classList.remove('cutscene'); game.freeCam = null; } return false; }   // it could not play: fall back
    if (cutsceneActive) game.handoffs.handoff_to_driving_gameplay({}, ctx);   // player forgot the hand-off: give control back anyway
    return true;
  }
  // onEnd { action: 'handoff_to_driving_gameplay', car: { pose: {x,z,yaw} | finalPose, speed }, gameplay: { startFluidTrail, carDamaged, leavePalletDebris } }
  game.handoffs = {
    handoff_to_driving_gameplay(onEnd = {}, ctx = {}) {
      const c = onEnd.car || {};
      // explicit onEnd.car.pose {x, z, yaw} wins; otherwise (useFinalPose: true or nothing) use the car actor's final pose,
      // which the cutscene player passes as ctx.finalPose in world space; if it doesn't, the car stays where the cutscene left it
      const raw = c.pose || ctx.finalPose || null;
      const pose = raw && (Array.isArray(raw.pos) ? { x: raw.pos[0], z: raw.pos[2], yaw: raw.yaw } : raw);
      if (pose && Number.isFinite(pose.x) && Number.isFinite(pose.z)) { const yaw = pose.yaw ?? pose.headingRad ?? pose.heading ?? c.headingRad ?? car.yaw; tesla.car.place(pose.x, pose.z, yaw); }
      const sp = c.speed ?? car.speed;
      car.vx = Math.sin(car.yaw) * sp; car.vz = Math.cos(car.yaw) * sp;
      const g = onEnd.gameplay || {};
      if (g.carDamaged || g.startFluidTrail || phase === 'hitArmed') applyPalletDamage(false);
      if (ctx.fromCutscene === 'level1_opening') { myDaySaid = true; gasSaid = true; }   // both lines were already spoken in the opening
      game.freeCam = null; camYaw = car.yaw; snapCamera = true;
      cutsceneActive = false; document.body.classList.remove('cutscene');
      if (phase === 'intro') startDriving();
    },
    // on-foot cutscenes (egg roll, Christine): just give control back; the scene's own hook placed Shelly
    end_cutscene(opts = {}) {
      game.freeCam = null;
      if (Number.isFinite(opts.camYaw)) camYaw = opts.camYaw;
      snapCamera = true;
      cutsceneActive = false; document.body.classList.remove('cutscene');
    },
  };

  // ---------- the story beats ----------
  function startDriving() {
    phase = 'drive'; objective('Get home.');
    setTimeout(() => { if (!myDaySaid) { myDaySaid = true; say('shelly_cp_my_day'); } }, 1500);
  }
  function applyPalletDamage(withLine) {
    if (phase === 'leaking' || phase === 'stalling' || phase === 'stopped' || phase === 'foot') return;
    phase = 'leaking'; checkpoint = 2;
    // underside of the driver's side (car's left = +x, front)
    tesla.damage.hit(new THREE.Vector3(0.75, 0.25, 1.3), new THREE.Vector3(-0.3, 1, 0).normalize(), 9, 12);
    tesla.damage.health = Math.min(tesla.damage.health, 55);
    trailOn = true; trailLastX = trailLastZ = 1e9;
    if (withLine) setTimeout(() => say('shelly_m1_what_was_that'), 700);
    objective('Keep driving. The car is leaking.');
  }
  function doScriptedHit() {
    if (!scripted.broken) pallets._break(scripted, car);
    game.stats.hits++;
    shake.add(0.85); sfx.woodBreak(); sfx.crash(0.7); vfx.woodBurst(car.x, 0.5, car.z, 16); vfx.sparkBurst(car.x, 0.6, car.z, 14); triggerHitstop(0.052);
    $('crashFlash').classList.add('on'); setTimeout(() => $('crashFlash').classList.remove('on'), 140);
    for (let i = 0; i < 14; i++) particles.fire.emit(car.x + car.ax * 0.8 + car.bx * 2, 0.2, car.z + car.az * 0.8 + car.bz * 2, (Math.random() - 0.5) * 4, 1 + Math.random() * 2, (Math.random() - 0.5) * 4, 0.25, 1, 0.8, 0.3, 1);
    applyPalletDamage(true);   // the Tesla no longer slows down when it hits the pallet (Lenny, Dec 15)
  }
  async function palletTrigger() {
    phase = 'hitArmed';
    if (cutsceneCan('level1_pallet_hit')) hidePallet('scripted_pallet');   // the cutscene brings its own pallet
    const anchor = { x: car.x, z: car.z, heading: car.yaw, speed: car.speed };
    const played = await trigger('level1_pallet_hit', { anchor, pallet: 'scripted_pallet', onHide: () => hidePallet('scripted_pallet') });
    if (played) return;
    // no cutscene: put the pallet right in front of the driver's-side wheel so the hit always happens
    const x = car.x + car.bx * 7 + car.ax * 0.78, z = car.z + car.bz * 7 + car.az * 0.78;
    scripted.x = x; scripted.z = z; scripted.mesh.position.set(x, 0, z);
  }
  // ---------- intro music (Level 1 only) ----------
  // Starts low (0.25), looping, when Level 1 starts; on phones it waits for the first tap/touch (autoplay rules).
  // Fades out over ~1 s and stops when Shelly gets out of the Tesla, and never restarts after that.
  // Main file: level1_intro_loop.ogg (seamless loop). Fallback: level1_intro_loop.mp3 (loop points skip MP3 padding).
  // Missing files: fails silently.
  let introWanted = false;
  setInterval(() => { if (introWanted && !intro.started && !intro.ended && intro.ctx && intro.ctx.state !== 'running') intro.ctx.resume().then(() => introStart()).catch(() => {}); else if (introWanted && !intro.started && !intro.ended) introStart(); }, 400);
  const intro = { ctx: null, gain: null, src: null, buffer: null, file: null, started: false, ended: false, loading: null, starts: 0, loops: 0 };
  function introLoad() {
    if (intro.loading) return intro.loading;
    const probe = document.createElement('audio');
    const ogg = !!(probe.canPlayType && probe.canPlayType('audio/ogg; codecs="vorbis"'));
    const file = ogg ? 'audio/music/level1_intro_loop.ogg' : 'audio/music/level1_intro_loop.mp3';
    intro.file = file;
    intro.loading = fetch(file).then((r) => { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); })
      .then((buf) => intro.ctx.decodeAudioData(buf)).then((b) => { intro.buffer = b; })
      .catch(() => { if (ogg) { intro.file = 'audio/music/level1_intro_loop.mp3'; return fetch(intro.file).then((r) => { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); }).then((buf) => intro.ctx.decodeAudioData(buf)).then((b) => { intro.buffer = b; }).catch(() => {}); } });
    return intro.loading;
  }
  function introStart() {
    if (intro.ended || intro.started) return;
    if (phase === 'foot') return;
    try {
      if (!intro.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { intro.ended = true; return; } intro.ctx = new AC(); intro.gain = intro.ctx.createGain(); intro.gain.gain.value = 0.25; intro.gain.connect(intro.ctx.destination); }
      if (intro.ctx.state === 'suspended') intro.ctx.resume().catch(() => {});
    } catch (e) { return; }
    introLoad().then(() => {
      if (intro.ended || intro.started || !intro.buffer || !intro.ctx) return;
      if (intro.ctx.state !== 'running') {
        // resume() is async on some phones: start as soon as the context is really running
        if (!intro.waitRun) { intro.waitRun = true; const onRun = () => { if (intro.ctx.state === 'running') { intro.ctx.removeEventListener('statechange', onRun); intro.waitRun = false; introStart(); } }; intro.ctx.addEventListener('statechange', onRun); }
        return;
      }
      const src = intro.ctx.createBufferSource();
      src.buffer = intro.buffer; src.loop = true;
      // whole song loops (no fixed loop points)   // Lenny: new full 152 s intro
      src.connect(intro.gain);
      src.start(0);
      intro.src = src; intro.started = true; intro.starts++; intro.startedAt = intro.ctx.currentTime;
    }).catch(() => {});
  }
  function introStop() {
    if (intro.ended) return;
    intro.ended = true;
    const ctx = intro.ctx, g = intro.gain, src = intro.src;
    if (!ctx || !g) return;
    try {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + 1.0);
      if (src) src.stop(now + 1.05);
    } catch (e) {}
  }
  // Music starts on the very first touch/keypress anywhere on the page (loading screen, title card, controls).
  const introGesture = () => { if (!intro.ended && !intro.started) { introWanted = true; introStart(); } };
  for (const ev of ['pointerdown', 'touchstart', 'touchend', 'keydown']) window.addEventListener(ev, introGesture, { passive: true });
  Object.defineProperty(intro, 'playTime', { get() { return intro.startedAt !== undefined && intro.ctx ? +(intro.ctx.currentTime - intro.startedAt).toFixed(2) : 0; } });
  Object.defineProperty(intro, 'state', { get() { return intro.ctx ? intro.ctx.state : null; } });
  game.introMusic = intro;
  game.introMusicStart = () => { if (!intro.ended && !intro.started) { introWanted = true; introStart(); } };   // the opening cutscene owns the music start (never restarts it)
  game.sfx = sfx;

  function stall() {
    phase = 'stalling'; car.engineOff = true; objective('');
    toast('THE TESLA DIED', 1800);
    for (let i = 0; i < 6; i++) particles.smokePuff(car.x + car.bx * 2, 1.0, car.z + car.bz * 2, true);
  }
  // Dec 19 playtest (Lenny): rampage objective after the Tesla dies: break things, kill 5 enemies, steal a car.
  const rampage = { on: false, broke: false, kills: 0, stole: false, text: '' };
  function updateRampage() {
    if (!rampage.on || !freeRoam) return;
    const pb = partB && partB.B;
    if (pb && (pb.nogearSeen || pb.hasScuba || pb.houseDone || !['clubhouse', 'off'].includes(pb.stage))) { rampage.on = false; return; }   // story moved on
    let broken = freeRoam.props ? freeRoam.props.broken : 0;
    for (const it of pallets.items) if (it.broken) broken++;
    if (broken > (rampage.baseBroken || 0)) rampage.broke = true;   // only things broken after the Tesla died count
    let kills = freeRoam.crowd ? freeRoam.crowd.kills : 0;
    if (clubEnemies) for (const e of clubEnemies.list) if (e.koCounted) kills++;
    rampage.kills = kills;
    if (freeRoam.vehicles.some((v) => v.stolen) || (clubEnemies && clubEnemies.cartStolen)) rampage.stole = true;
    if (rampage.broke && rampage.kills >= 5 && rampage.stole) { rampage.on = false; objective(''); toast('RAMPAGE DONE!'); return; }
    const t = 'Let off some steam: break things ' + (rampage.broke ? '\u2713' : '\u2717') + ', enemies ' + Math.min(5, rampage.kills) + '/5, steal a car ' + (rampage.stole ? '\u2713' : '\u2717');
    if (t !== rampage.text) { rampage.text = t; objective(t); }
  }
  function startRampage() { rampage.on = true; rampage.broke = false; rampage.baseBroken = (freeRoam && freeRoam.props ? freeRoam.props.broken : 0) + pallets.items.filter((it) => it.broken).length; rampage.text = ''; updateRampage(); }
  game.rampage = rampage;

  function partADone() {
    phase = 'foot';
    // Shelly gets out on the driver's side
    const x = car.x + car.ax * (car.hx + 0.7), z = car.z + car.az * (car.hx + 0.7);
    hero.place(x, z, car.yaw + Math.PI / 2); hero.health = 100;
    setMode('foot'); camYaw = car.yaw; snapCamera = true;
    introStop();   // music ends when Shelly gets out
    // Tesla death: "Super manifold my balls! Guess I'm walking home." first, then "My Tesla's dead. Somebody's paying for this.",
    // chained so the second never starts while the first recording is still playing (muted / not decoded: falls back to the subtitle length).
    setTimeout(() => {
      const d1 = say('shelly_m1_walking_home') || 3.6;
      const t0 = performance.now();
      let seenAudio = false, done = false;
      const second = () => { if (done) return; done = true; setTimeout(() => say('shelly_m2_tesla_rage'), 200); };
      const watch = () => {
        if (done) return;
        const el = (performance.now() - t0) / 1000;
        const a = say.current ? say.current() : null;
        if (a && $('subtitle').dataset.key === 'shelly_m1_walking_home') {
          seenAudio = true;
          if (a.ended) { second(); return; }
          if (el > 12) { second(); return; }
        } else if (seenAudio) { second(); return; }   // the clip was stopped
        else if (el >= d1 + 0.6) { second(); return; }   // no recording playing (muted or missing): use the subtitle length
        setTimeout(watch, 100);
      };
      setTimeout(watch, 100);
    }, 250);
    if (freeRoam) freeRoam.start();   // free roam starts once Shelly is out of the Tesla
    window.dispatchEvent(new CustomEvent('level1-partA-complete'));
    partB.begin();
    startRampage();   // after begin(), which clears the objective
  }
  function reset() {   // back to the last checkpoint (easy game: nothing is lost)
    if (phase === 'foot' && freeRoam && freeRoam.inCar) { freeRoam.action(); }
    if (phase === 'foot' && game.life && game.life.checkpoint && !partB.inCavern) { const d = game.life.checkpoint.data || {}; if (d.x !== undefined) hero.place(d.x, d.z, hero.yaw); toast('CHECKPOINT'); return; }
    if (mode === 'foot' && game.life && game.life.checkpoint && !partB.inCavern) { const d = game.life.checkpoint.data || {}; if (d.x !== undefined) hero.place(d.x, d.z, hero.yaw); toast('CHECKPOINT'); return; }
    const s = CHECKPOINTS[checkpoint];
    placeCar(s, 0, 0); car.engineOff = false;
    if (mode === 'foot' && phase !== 'foot') setMode('car');
    toast('CHECKPOINT');
  }
  input.onReset = reset;
  $('btnReset').addEventListener('click', reset);
  $('btnSound').addEventListener('click', () => { sfx.on = !sfx.on; $('btnSound').innerHTML = sfx.on ? '&#128266;' : '&#128263;'; sfx.unlock(); });
  const fsEl = document.documentElement;
  if (!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen)) $('btnFull').style.display = 'none';
  $('btnFull').addEventListener('click', () => { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl); });
  $('btnKeepWalking').addEventListener('click', () => $('partDone').classList.remove('show'));
  $('btnReplay').addEventListener('click', () => location.reload());

  // ---------- camera ----------
  const camPos = new THREE.Vector3(), lookAt = new THREE.Vector3(), sh = new THREE.Vector3();
  function updateCamera(dt) {
    if (game.freeCam) {
      const f = game.freeCam;
      camera.position.copy(f.pos.isVector3 ? f.pos : new THREE.Vector3(...f.pos));
      camera.lookAt(f.target.isVector3 ? f.target : new THREE.Vector3(...f.target));
      if (f.fov && camera.fov !== f.fov) { camera.fov = f.fov; camFov = f.fov; camera.updateProjectionMatrix(); }
      return;
    }
    if (partB.inCavern && mode === 'foot') { partB.cavernCamera(); return; }
    if (partB.inClub && mode === 'foot') { partB.clubCamera(); return; }
    if (partB.inInterior && mode === 'foot') { partB.interiorCamera(); return; }
    let tx, tz, back, up, lookY, ahead, speed;
    if (mode === 'car') {
      const dc = freeRoam && freeRoam.inCar ? freeRoam.cur.car : car;
      let d = dc.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      camYaw += snapCamera ? d : d * (1 - Math.exp(-3.2 * dt));
      tx = dc.x; tz = dc.z; speed = dc.speed;
      back = 8.2 + Math.min(3, speed * 0.08); up = 3.7 + Math.min(1.2, speed * 0.03); lookY = 1.3; ahead = 4;
    } else {
      const look = input.takeLook(); if (look) camYaw -= look * 0.007;
      if (hero.speed > 0.5 && input.move.y > 0.3) { let d = hero.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * (1 - Math.exp(-1.6 * dt)); }
      tx = hero.x; tz = hero.z; speed = hero.speed; back = 4.6; up = 2.5; lookY = 1.4; ahead = 1.5;
    }
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    camPos.set(tx - fx * back, up, tz - fz * back);
    lookAt.set(tx + fx * ahead, lookY, tz + fz * ahead);
    // diving in a pool: the follow camera goes under the surface with Shelly (check: pool seen from underwater)
    const diving = mode === 'foot' && hero.swimming && hero.depth > 0.35;
    if (diving) {
      const wy = hero.waterY;
      camPos.y = Math.min(wy - 0.3, wy - hero.depth + 0.35);
      camPos.x = tx - fx * 3.2; camPos.z = tz - fz * 3.2;
      lookAt.set(tx + fx * 1.5, wy - hero.depth - 0.4, tz + fz * 1.5);
    }
    const uwEl = document.getElementById('underwater');
    if (uwEl) uwEl.classList.toggle('on', diving && camPos.y < hero.waterY - 0.1);
    shake.offset(sh); camPos.add(sh);
    if (snapCamera) camera.position.copy(camPos); else camera.position.lerp(camPos, 1 - Math.exp(-9 * dt));
    camera.lookAt(lookAt);
    const sprintKick = (mode === 'foot' && hero.sprinting && speed > 2.8) ? 4.5 : 0;
    const fov = 60 + Math.min(12, (mode === 'car' ? speed : 0) * 0.45) + sprintKick;
    camFov += (fov - camFov) * (snapCamera ? 1 : 1 - Math.exp(-3 * dt));
    if (Math.abs(camera.fov - camFov) > 0.05) { camera.fov = camFov; camera.updateProjectionMatrix(); }
    snapCamera = false;
  }

  // ---------- fixed-step simulation ----------
  const STEP = 1 / 60;
  const carIn = { gas: false, brake: false, steer: 0, left: false, right: false };
  let dustT = 0, wasHeroSwim = false;
  function step() {
    if (cutsceneActive) return;
    for (const b of world.boxes) if (b.median) b.scriptPass = phase !== 'foot';   // scripted Tesla drive passes the boulevard medians
   // the cutscene player moves things itself
    const s = sOf(car.x, car.z);
    // car controls (with the leaking car sputtering now and then)
    if (mode === 'car' && freeRoam && freeRoam.inCar) {
      carIn.gas = input.gas; carIn.brake = input.brake; carIn.steer = input.steer;
      freeRoam.cur.car.step(STEP, carIn, world);
      partB.update(STEP);   // stolen-car driving: keep the clubhouse compass + "EXIT CAR TO ENTER" tracking the car
    } else if (mode === 'car') {
      carIn.gas = input.gas; carIn.brake = input.brake; carIn.steer = input.steer;
      if (phase === 'intro') { carIn.gas = false; carIn.brake = false; carIn.steer = 0; }
      if (phase === 'leaking') {
        sputterT -= STEP;
        if (sputterT <= 0) { sputterOn = 0.45 + Math.random() * 0.4; sputterT = 4 + Math.random() * 4; particles.smokePuff(car.x + car.bx * 2.1, 0.9, car.z + car.bz * 2.1, true); }
        // regular top speed while leaking, until the engine dies at the stop (Lenny, Dec 15)
      }
      if (phase === 'stalling' || phase === 'stopped') { carIn.gas = false; carIn.brake = false; }
      car.step(STEP, phase === 'foot' ? NO_INPUT : carIn, world);
    } else {
      car.step(STEP, NO_INPUT, world);
      if (!partB.inCavern && !partB.inInterior && !partB.inClub && !partB.blocked) {
        const diving = hero.swimming ? (input.dive ? 1 : 0) - (input.up ? 1 : 0) : 0;
        hero.step(STEP, input.move, camYaw, world, world.cars, diving);
        if (hero.swimming && !wasHeroSwim) vfx.splashBurst(hero.x, (hero.waterY || 0) + 0.1, hero.z, 12);
        wasHeroSwim = !!hero.swimming;
        dustT -= STEP;
        if (!hero.swimming && hero.sprinting && hero.speed > 3.2 && dustT <= 0) { dustT = 0.09; vfx.dustPuff(hero.x - Math.sin(hero.yaw) * 0.35, 0.1, hero.z - Math.cos(hero.yaw) * 0.35, 0, 0.55, 0, 0.65); }
        document.body.classList.toggle('swim', hero.swimming);
      }
      partB.update(STEP);
      const mv = input.move;
      idleChatter.step(STEP, {
        active: mode === 'foot' && !cutsceneActive && !hero.dead && !(game.life && game.life.dead) && !hero.swimming && !(partB && partB.blocked) && !(partB && partB.inCavern),
        x: hero.x, z: hero.z, moving: mv.len > 0.08,
        busy: say.busy() || cutsceneActive,
      });
    }
    pallets.update(STEP, freeRoam && freeRoam.inCar ? freeRoam.cur.car : car);
    if (freeRoam) freeRoam.step(STEP);
    if (clubEnemies) clubEnemies.update(STEP);   // clubhouse enemies (Walt, Juice Bro, Gary)
    updateRampage();
    // story triggers
    if (phase === 'drive') {
      if (!gasSaid && s > GAS_S - 22) { gasSaid = true; say('shelly_cp_gas'); }
      if (s > CHECKPOINTS[1] && checkpoint < 1) checkpoint = 1;
      const dx = scripted.x - car.x, dz = scripted.z - car.z, ahead = dx * car.bx + dz * car.bz, side = dx * car.ax + dz * car.az;
      if ((ahead > 0 && ahead <= 7 + car.hz && Math.abs(side) < 7 && car.speed > 1) || s > SCRIPTED_S - 6) palletTrigger();
    } else if (phase === 'hitArmed') {
      const dx = scripted.x - car.x, dz = scripted.z - car.z, ahead = dx * car.bx + dz * car.bz;
      if (scripted.hidden) { /* a cutscene owns the hit */ } else if (ahead < car.hz + 0.25) doScriptedHit();
    } else if (phase === 'leaking') {
      if (trailOn && car.speed > 0.3) dropTrail();
      if (s > CHECKPOINTS[3] && checkpoint < 3) checkpoint = 3;
      if (s > DIE_TRIGGER_S) stall();   // the engine dies shortly before the new stop, then the car rolls to a stop there
    } else if (phase === 'stalling') {
      if (trailOn && car.speed > 0.3) dropTrail();
      // roll to a stop on the gate model's car_stall_point
      const left = DIE_S - s, want = left > 0 ? Math.sqrt(2 * 2.2 * left) : 0;
      if (car.speed > want && car.speed > 0.01) { const k = Math.max(0, want / car.speed); car.vx *= Math.max(k, 0.9); car.vz *= Math.max(k, 0.9); }
      if (car.speed < 0.4) { phase = 'stopped'; stopT = 0; }
    } else if (phase === 'stopped') {
      stopT += STEP; if (stopT > 1.2) partADone();
    }
      // The leaking car must always reach the stall: if it stops or gets wedged (for example sideways against
      // the monument after drifting onto the shoulder), keep it creeping forward along the road toward the lane centre.
      if ((phase === 'leaking' && s < DIE_TRIGGER_S) || ((phase === 'stalling' || phase === 'stopped') && s < DIE_S - 1.0)) {
        if (car.speed < LEAK_CREEP) leakSlowT += STEP; else leakSlowT = 0;
        if (phase === 'stopped' && leakSlowT > 0.5) { phase = 'stalling'; }
        if (leakSlowT > 0.5) {
          const lat = latOf(car.x, car.z);
          const nlat = Math.abs(lat) > 0.3 ? lat - Math.sign(lat) * Math.min(Math.abs(lat), 2.5 * STEP) : 0;
          let dy = HEAD - car.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          const p = P(s + LEAK_CREEP * STEP, nlat);
          tesla.place(p.x, p.z, car.yaw + dy * Math.min(1, 3 * STEP));
          car.vx = FX * LEAK_CREEP; car.vz = FZ * LEAK_CREEP;
        }
      }
    if (mode === 'car') {
      const dc = freeRoam && freeRoam.inCar ? freeRoam.cur.car : car;
      dustT -= STEP;
      if (dc.speed > 5 && (input.gas || Math.abs(input.steer) > 0.35) && dustT <= 0) {
        dustT = 0.08;
        const rx = dc.x - dc.bx * 1.9, rz = dc.z - dc.bz * 1.9;
        vfx.dustPuff(rx + dc.ax * 0.85, 0.14, rz + dc.az * 0.85, -dc.bx * 1.2, 0.45, -dc.bz * 1.2, 0.85);
        vfx.dustPuff(rx - dc.ax * 0.85, 0.14, rz - dc.az * 0.85, -dc.bx * 1.2, 0.45, -dc.bz * 1.2, 0.85);
      }
    }
    if (trailOn && phase !== 'foot' && car.speed < 0.3 && Math.random() < 0.02) dropTrail();
  }

  // ---------- HUD ----------
  const speedEl = $('speedNum'), healthEl = $('healthFill'), fpsEl = $('fps');
  const minimap = new Minimap(world, $('minimap'));
  const showFps = params.has('debug');
  let acc = 0, last = performance.now(), frames = 0, fpsT = 0, shownH = -1;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!game.paused) {
      const frozen = consumeHitstop(dt);
      if (!frozen) {
        acc += dt;
        while (acc >= STEP) { step(); acc -= STEP; }
        tesla.update(dt); particles.update(dt); debris.update(dt); vfx.update(dt);
        if (freeRoam) freeRoam.update(dt);
      }
      shake.update(dt);
    }
    car.syncMesh();
    updateCamera(dt);
    renderer.render(scene, camera);
    const pp = mode === 'car' ? (freeRoam && freeRoam.inCar ? freeRoam.cur.car : car) : hero;
    minimap.draw(dt, { x: pp.x, z: pp.z, yaw: mode === 'car' ? car.yaw : hero.yaw, camYaw: game.freeCam ? 0 : camYaw, cars: freeRoam ? [car, ...freeRoam.vehicles.map((v) => v.car)] : [car], gear: partB.mapMarkers(), npcs: [], pickups: [], birds: [] });
    speedEl.textContent = Math.round((mode === 'car' ? car.speed : hero.speed) * 3.6);
    const hv = freeRoam && freeRoam.inCar && freeRoam.cur && freeRoam.cur.damage ? freeRoam.cur.damage : tesla.damage;   // show the car Shelly is driving
    const h = Math.round(hv.health);
    if (h !== shownH) { shownH = h; healthEl.style.width = h + '%'; healthEl.style.background = h > 60 ? '#5be37d' : h > 30 ? '#f2c14e' : '#ff5a4a'; }
    frames++; fpsT += dt;
    if (fpsT >= 1) { game.fps = frames / fpsT; frames = 0; fpsT = 0; if (showFps) fpsEl.textContent = Math.round(game.fps) + ' fps, ' + renderer.info.render.calls + ' calls'; }
  }

  // ---------- free roam (sandbox systems, starts when Shelly gets out) ----------
  let freeRoam = null;
  let partB = null;
  try {
    freeRoam = await installFreeRoam({ say, roadPalms, gateRoot, scene, world, hero, tesla, input, game, sfx, shake, particles, debris, pallets, toast,
      partB: { get inCavern() { return partB ? partB.inCavern : false; }, get inInterior() { return partB ? partB.inInterior : false; }, get inClub() { return partB ? partB.inClub : false; } },
      setMode, setCamYaw: (y) => { camYaw = y; snapCamera = true; } });
  } catch (e) { console.error('free roam failed to load', e); }
  game.freeRoam = freeRoam;
  game.pallets = pallets;   // Pass 2 scorecard: count smashed pallets
  game.freeRoamDriving = () => !!(freeRoam && freeRoam.inCar);
  game.freeRoamRespawn = () => { if (freeRoam) freeRoam.afterRespawn(); };

  // ---------- Part B ----------
  partB = installPartB({
    THREE, scene, camera, renderer, world, hero, car, tesla, input, game, say, toast, objective, trigger, shake,
    getCamYaw: () => camYaw, setCamYaw: (y) => { camYaw = y; snapCamera = true; }, getMode: () => mode,
    forceFoot: () => { if (sOf(car.x, car.z) < DIE_S - 5) { placeCar(DIE_S, 0, 0); car.vx = car.vz = 0; } phase = 'foot'; car.engineOff = true; const x = car.x + car.ax * (car.hx + 0.7), z = car.z + car.az * (car.hx + 0.7); hero.place(x, z, car.yaw + Math.PI / 2); setMode('foot'); camYaw = car.yaw; snapCamera = true; },
  });
  game.partBApi = partB;
  const clubEnemies = installClubEnemies({ scene, world, hero, game, say, toast, particles, sfx });
  // Batch 12 (Dec 19): Shelly sometimes shouts a random catchphrase (incl. "Three six nine") when a swing connects
  {
    const prevSwing = hero.onSwingHit; let quipT = 0, swings = 0;
    hero.onSwingHit = (weapon) => {
      const res = prevSwing ? prevSwing(weapon) : undefined;
      swings++;
      const now = performance.now() / 1000;
      if (phase === 'foot' && !hero.swimming && now > quipT && Math.random() < 0.3) { quipT = now + 9; say(randomShellyQuip()); }
      return res;
    };
  }
  installCutscenes(game);   // js/cutscene.js: opening, egg roll, Christine defeat (pallet hit keeps the game's own version)

  // ---------- go ----------
  setMode('car');
  placeCar(0, 0, L1.START_SPEED);
  $('loading').classList.add('done');
  game.stats.loadMs = Math.round(performance.now() - t0);
  if (params.get('stage')) { phase = 'foot'; if (freeRoam) freeRoam.start(); game.debugStage(params.get('stage')); setTimeout(() => $('titleCard').classList.remove('show'), 1300); }
  if (params.get('stage')) intro.ended = true;   // debug jumps start on foot
  else { if (window.__firstGesture) introWanted = true; introStart(); }
  game.ready = true;
  requestAnimationFrame((t) => { last = t; frame(t); });
  // opening: a cutscene hook first; without a player, a title card over the drive
  const played = await trigger('level1_opening', { startPose: { ...P(0), yaw: HEAD }, speed: L1.START_SPEED });
  if (!played) {
    setTimeout(() => $('titleCard').classList.add('show'), 700);   // after the loading screen has faded
    setTimeout(() => $('titleCard').classList.remove('show'), 3900);
    setTimeout(() => game.handoffs.handoff_to_driving_gameplay({ car: { speed: Math.max(car.speed, 0) } }), 1200);
  }
}

main().catch((e) => {
  console.error(e);
  $('loadError').textContent = 'Could not start Level 1: ' + (e && e.message ? e.message : e);
  window.__gameError = String(e && e.stack || e);
});
