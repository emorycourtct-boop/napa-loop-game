// LEVEL 1, PART B: "Walk to the pool". Starts when Part A leaves Shelly on foot.
// Clubhouse scuba gear -> parents' house (egg roll cutscene hook) -> parents' pool -> underground cavern ->
// squid Christine boss (3 drain-switch hits) -> portal -> Level 2 stub (woods south of Four Hands' cabin).
//
// Shelly is a man: he/him everywhere.
// Swimming rule: nothing hurts Shelly while he swims anywhere, EXCEPT his parents' pool cavern, where
// Christine is the only threat.
import * as THREE from 'three';
import { gltfLoader, keepLod0 } from './gltf.js';
import { createLife } from './death.js';
import { chaosTune } from './replay.js';
import { resolveCircle } from './character.js';

const $ = (id) => document.getElementById(id);

// Places from assets/buildings/verdana_village/scene/placements.json and the pool placement
export const PLACES = {
  clubhouse: { x: 285, z: -95 },
  clubDoor: { x: 317.445, z: -135.045 },  // main clubhouse door (clubhouse interior placement.json)
  clubDoorOut: { x: 319.773, z: -136.937 }, // approach point just outside the clubhouse door
  scubaShed: { x: 241.73, z: 3.02 },      // old spot: gear bench in the pool equipment shed (gear now sits inside the clubhouse)
  parentsHouse: { x: 7.73, z: -6.23 },    // 20104 Napa Loop (centre of the house collider)
  parentsDoor: { x: 15.6, z: -10.6 },     // front door + porch of 20104: the door sits in a recess at about (14.8, -10.7); the collider stops Shelly at x of about 17.9
  parentsPool: { x: -5.3, z: -2.7 },      // detected pool centre (20104 pool cage)
};
const CAVERN_OFFSET = new THREE.Vector3(0, -150, 0);   // the cavern lives far below the neighbourhood
const PORTAL_DEPTH = 58.8;

const CSS = [
  'body.level1.foot #footPad { display: flex; }',
  'body.level1 #btnPick { display: none; }',
  'body.level1 #btnAttack { display: none; }',
  'body.level1.foot.canhit #btnAttack { display: block; }',
  'body.level1.freeroam.foot.swim.canhit #btnAttack, body.level1.swim.canhit #btnAttack { display: block; }',   // drain HIT button near the switch (was hidden while swimming)
  'body.level1.foot #phealth { display: none; }',
  'body.level1.foot.cavern #phealth { display: flex; }',
  'body.level1.foot #health { display: none; }',
  '#btnHit { display: none; }',
  '#markerArrow { position: fixed; left: 50%; top: 22%; transform: translateX(-50%); z-index: 9; display: none; pointer-events: none; text-align: center; color: #fff; font-weight: 900; text-shadow: 0 2px 4px #000; }',
  '#markerArrow .arr { font-size: 34px; color: #35e0ff; display: inline-block; }',
  '#markerArrow .lbl { font-size: 13px; white-space: nowrap; }',
  '#bossBar { position: fixed; left: 50%; top: calc(max(10px, env(safe-area-inset-top)) + 44px); transform: translateX(-50%); width: min(60vw, 360px); z-index: 9; display: none; color: #fff; font-weight: 800; font-size: 12px; text-align: center; text-shadow: 0 1px 3px #000; }',
  '#bossBar .hits { display: flex; gap: 6px; justify-content: center; margin-top: 3px; }',
  '#bossBar .hits i { width: 26px; height: 10px; border-radius: 5px; background: rgba(255,255,255,.25); border: 1px solid #fff; }',
  '#bossBar .hits i.on { background: #ff4a4a; }',
  '#switchState { position: fixed; left: 50%; bottom: calc(max(18px, env(safe-area-inset-bottom)) + 132px); transform: translateX(-50%); z-index: 9; display: none; color: #fff; font-weight: 800; font-size: 14px; background: rgba(0,0,0,.45); padding: 4px 10px; border-radius: 10px; pointer-events: none; white-space: nowrap; }',
  '#fadeBlack { position: fixed; inset: 0; z-index: 50; background: #000; opacity: 0; pointer-events: none; transition: opacity .45s; }',
  '#btnDoor { position: fixed; left: 50%; bottom: calc(max(18px, env(safe-area-inset-bottom)) + 168px); transform: translateX(-50%); z-index: 13; display: none; align-items: center; justify-content: center; line-height: 1; white-space: nowrap; min-width: 130px; height: 52px; padding: 0 18px; border-radius: 16px; border: 3px solid rgba(255,255,255,.85); background: rgba(40,120,200,.88); color: #fff; font: 900 17px system-ui,sans-serif; letter-spacing: .5px; }',
  '#btnDoor.show { display: inline-flex; }',
  '#btnDoor.hint { background: rgba(20,24,32,.84); border-color: rgba(255,211,106,.9); color: #ffd36a; pointer-events: none; }',
  '#exitHint { position: fixed; left: 50%; bottom: 24%; transform: translateX(-50%); z-index: 9; display: none; color: #fff; font-weight: 800; font-size: 14px; background: rgba(0,0,0,.45); padding: 4px 10px; border-radius: 10px; pointer-events: none; }',
  '#diveBlur { position: fixed; inset: 0; z-index: 1; pointer-events: none; opacity: 0; background: rgba(20,80,140,.25); transition: opacity .4s; }',
  'body.gag #game { filter: blur(6px); }',
  '#hud { z-index: 6; }',   // Dec 19: keep subtitles/toasts above the no-gear water tint (diveBlur is z-index 1)
  '#subtitle { transform: none; left: 7vw; right: 7vw; margin-left: auto; margin-right: auto; width: auto; }',
  'body.level1.foot #subtitle { bottom: calc(max(18px, env(safe-area-inset-bottom)) + 236px); }',   // keep subtitles cleanly above #btnDoor (bottom 168px + 52px height) and action buttons
  '#levelEnd { position: fixed; inset: 0; z-index: 55; display: none; align-items: center; justify-content: center; background: rgba(0,10,20,.78); }',
  '#levelEnd.show { display: flex; }',
  '#levelEnd .box { width: min(88vw, 460px); background: #14243a; border-radius: 16px; padding: 18px 20px; text-align: center; color: #fff; }',
  '#levelEnd h2 { margin: 4px 0 10px; font-size: 20px; color: #ffd36a; }',
  '#levelEnd button, #levelEnd a { font: inherit; font-weight: 800; font-size: 15px; padding: 10px 14px; border-radius: 12px; border: 0; background: #f0a014; color: #111; text-decoration: none; margin: 4px; display: inline-block; }',
].join('\n');

export function installPartB(A) {
  const { THREE: T, scene, camera, renderer, world, hero, car, tesla, input, game, say, toast, objective, trigger } = A;
  if (!document.getElementById('partbCss')) { const st = document.createElement('style'); st.id = 'partbCss'; st.textContent = CSS; document.head.appendChild(st); }
  const mk = (id, html, parent = document.body) => { let e = $(id); if (!e) { e = document.createElement('div'); e.id = id; if (html) e.innerHTML = html; parent.appendChild(e); } return e; };
  const arrow = mk('markerArrow', '<div class="arr">&#10148;</div><div class="lbl"></div>');
  const bossBar = mk('bossBar', 'CHRISTINE<div class="hits"><i></i><i></i><i></i></div>', document.getElementById('hudLeft') || document.body);
  const switchState = mk('switchState');
  mk('diveBlur'); mk('fadeBlack'); const exitHint = mk('exitHint', 'Walk out the front door to go to the pool');
  const levelEnd = mk('levelEnd', '<div class="box"><h2>LEVEL 1 COMPLETE</h2><p>Shelly swims into the portal.</p><p>He comes out in the woods south of Four Hands\' cabin, at the portal tree.</p><button id="btnEndL2">Start Level 2</button><button id="btnEndReplay">Replay Level 1</button><a href="?mode=sandbox">Sandbox</a></div>');
  $('btnEndReplay').addEventListener('click', () => location.reload());
  const goLevel2 = (info) => { const q = new URLSearchParams({ level: '2', spawn: (info && info.spawn) || 'four_hands_south_woods' }); location.href = location.pathname + '?' + q.toString(); };   // a fresh page load frees Level 1's memory
  $('btnEndL2').addEventListener('click', () => goLevel2(game.levelHandoffData));
  const hitBtn = $('btnAttack');
  if (hitBtn) hitBtn.textContent = 'HIT';

  const B = {
    active: false, stage: 'off', hasScuba: false, houseDone: false, frankDone: false, inCavern: false, depth: 0,
    bossHits: 0, bossDefeated: false, portalOpen: false, gagT: 0, gagCount: 0, loaded: false, ended: false,
    marker: null, health: 100, invuln: 0, checkpointData: null,
  };
  game.partB = B;

  // ---------- checkpoints + death screen + easy mode (shared module) ----------
  const life = createLife({
    onRespawn: (cp) => respawn(cp),
  });
  game.life = life;
  const checkpoint = (id, data) => { life.setCheckpoint({ id, data }); B.checkpointData = { id, data }; };

  // ---------- assets (loaded in the background once Part B starts) ----------
  const loader = gltfLoader();
  const cavern = new THREE.Group(); cavern.visible = false; scene.add(cavern);
  const cavernWalls = [];
  let christineBaseScale = 1; const chrActs = {};
  let sections = {}, christine = null, christineMixer = null, tentacles = [], drain = null, drainMixer = null, suction = [], scubaProp = null;
  let switchBtn = null, switchReadyMat = null, switchDimMat = null;
  let loadPromise = null;
  function loadAssets() {
    if (loadPromise) return loadPromise;
    loadPromise = Promise.all([
      loader.loadAsync('models/l1/pool_deep_dive_web.glb'),
      loader.loadAsync('models/l1/christine_web.glb'),
      loader.loadAsync('models/l1/pool_drain_switch_web.glb'),
      loader.loadAsync('models/l1/scuba_gear_web.glb'),
    ]).then(([dive, chr, dr, sc]) => {
      const root = dive.scene; keepLod0(root);
      root.position.copy(CAVERN_OFFSET);
      cavern.add(root);
      root.updateMatrixWorld(true);
      for (const n of ['section_top', 'section_mid', 'section_bottom']) sections[n] = root.getObjectByName(n);
      for (const n of ['section_top', 'section_mid', 'section_bottom']) if (sections[n]) cavernWalls.push(sections[n]);
      const portal = root.getObjectByName('portal'); if (portal) { portal.visible = false; B.portalMesh = portal; }
      // cheap underwater look: Lambert materials, fog does the depth tint
      root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      // Christine
      christine = chr.scene;
      const bb = new THREE.Box3().setFromObject(christine); const h = bb.max.y - bb.min.y;
      christine.scale.setScalar(2.6 / Math.max(0.1, h));   // boss-sized
      christine.traverse((o) => { if (o.isBone && /^tentacle_\d+_01$/.test(o.name)) tentacles.push(o); if (o.isMesh) { o.frustumCulled = false; } });
      christineMixer = new THREE.AnimationMixer(christine);
      const idle = chr.animations.find((a) => a.name === 'idle'); if (idle) christineMixer.clipAction(idle).play();
      christineBaseScale = christine.scale.x;
      for (const nm of ['tentacle_attack', 'drain_defeat']) { const c = chr.animations.find((a) => a.name === nm); if (c) { const a = christineMixer.clipAction(c); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = nm === 'drain_defeat'; chrActs[nm] = a; } }
      if (idle) chrActs.idle = christineMixer.clipAction(idle);
      christine.position.set(0, CAVERN_OFFSET.y - 55.5, -3);
      cavern.add(christine);
      // drain switch
      drain = dr.scene; keepLod0(drain);
      drain.position.set(-2 + CAVERN_OFFSET.x, CAVERN_OFFSET.y - 59.9, 7 + CAVERN_OFFSET.z);
      cavern.add(drain); drain.updateMatrixWorld(true);
      drainMixer = new THREE.AnimationMixer(drain);
      for (const clip of dr.animations) drainMixer.clipAction(clip).play();
      drain.traverse((o) => {
        if (o.isMesh && /suction_fx/.test(o.name)) { suction.push(o); o.visible = false; }
        if (o.isMesh && o.name === 'switch_button') switchBtn = o;
      });
      if (switchBtn) { switchReadyMat = switchBtn.material; switchDimMat = switchReadyMat.clone(); switchDimMat.emissiveIntensity = 0.35; if (switchDimMat.emissive) switchDimMat.emissive.set(0x661111); }
      const suck = drain.getObjectByName('suck_point'); B.suckPoint = suck ? suck.getWorldPosition(new THREE.Vector3()) : drain.position.clone();
      const hit = drain.getObjectByName('switch_hit_zone'); B.switchPoint = hit ? hit.getWorldPosition(new THREE.Vector3()) : drain.position.clone();
      // suction_fx may be a parent empty; include child meshes
      for (const n of ['suction_fx', 'suction_fx_floor']) { const o = drain.getObjectByName(n); if (o) o.traverse((m) => { if (m.isMesh && !suction.includes(m)) { suction.push(m); m.visible = false; } }); }
      // scuba pickup: placed on the gear bench inside the clubhouse interior (see loadClub)
      scubaProp = sc.scene; keepLod0(scubaProp);
      // worn tank on Shelly's back
      const tank = scubaProp.clone(true); tank.position.set(0, 0.55, -0.28); tank.scale.setScalar(0.8); tank.visible = false;
      hero.group.add(tank); B.wornTank = tank;
      buildFx();
      B.loaded = true;
    }).catch((e) => { console.error('Part B assets failed', e); });
    return loadPromise;
  }

  // ---------- cheap in-engine caustics + marker beam ----------
  let causticTex = null, caustics = [];
  function makeCausticTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(180,240,255,.55)'; g.lineWidth = 2;
    for (let i = 0; i < 26; i++) { g.beginPath(); const x = Math.random() * 128, y = Math.random() * 128; g.ellipse(x, y, 6 + Math.random() * 12, 4 + Math.random() * 8, Math.random() * 3, 0, Math.PI * 2); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t;
  }
  let markerBeam = null;

  // ---------- parents' house interior (20104 Napa Loop) ----------
  // The interior model keeps its own frame (origin = front door threshold). It is parked far from the
  // neighbourhood, at y = 0, so Shelly stands on its floor. Positions below are in the interior frame (placement.json).
  const IO = new THREE.Vector3(-200, 0, -250);
  const interior = new THREE.Group(); interior.visible = false; interior.position.copy(IO); scene.add(interior);
  let interiorPromise = null;
  const interiorLights = [];
  // walkable floor areas (interior frame), from the room boxes of the model
  const WALK = [
    [-1.0, 1.05, -4.2, -0.35],    // foyer, inside the front door
    [-4.85, 1.1, -10.45, -3.55],  // great room
    [0.6, 1.6, -7.6, -3.9],       // opening between the great room and the kitchen
    [1.2, 4.75, -13.85, -5.75],   // kitchen and breakfast nook
    [-2.1, -0.4, -10.5, -9.9],    // up to the great-room sliding back door (Dec 19)
  ];
  const TABLE = { x: 3.316, z: -12.46, r: 0.62 + 0.3 };
  function loadInterior() {
    if (interiorPromise) return interiorPromise;
    interiorPromise = Promise.all([
      loader.loadAsync('models/l1/napa_loop_20104_interior_web.glb'),
      loader.loadAsync('models/l1/egg_roll_web.glb'),
      loader.loadAsync('models/l1/gavin_phone_web.glb'),
      loader.loadAsync('models/l1/takeout_cartons_web.glb'),
    ]).then(([it, egg, phone, cartons]) => {
      const root = it.scene; keepLod0(root);
      // the roof and ceilings would hide the rooms from the follow camera
      root.traverse((o) => { if (/^(ceilings|exterior_roof)/.test(o.name)) o.visible = false; if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      interior.add(root);
      const put = (obj, x, y, z, deg) => { obj.position.set(x, y, z); obj.rotation.y = THREE.MathUtils.degToRad(deg || 0); interior.add(obj); };
      // table dressing from placement.json (table top is 0.76 m)
      put(egg.scene, 3.02, 0.76, -12.36, 90);
      put(phone.scene, 3.6, 0.763, -12.4, 0);
      B.tableEgg = egg.scene; B.tablePhone = phone.scene;   // the egg roll cutscene hides these (Frank and Gavin hold their own)
      const spots = { carton_01: [3.3, -12.7, 0], carton_02: [3.47, -12.62, 25], carton_03: [3.14, -12.74, -15], sauce_packet: [3.27, -12.53, 12], takeout_bag: [3.3, -12.27, -8], chopsticks: [3.44, -12.45, 70] };
      for (const [name, [x, z, deg]] of Object.entries(spots)) {
        const piece = cartons.scene.getObjectByName(name);
        if (piece) put(piece.clone(true), x, 0.76, z, deg);
      }
      // neutral indoor light (cutscene.json environment), only on while inside
      const hemi = new THREE.HemisphereLight(0xf4f2ee, 0xb8b0a4, 1.5);
      const lamp = new THREE.PointLight(0xfff1e0, 6, 9, 1.2); lamp.position.set(IO.x + 3.3, 2.5, IO.z - 12.4);
      const lamp2 = new THREE.PointLight(0xfff1e0, 4, 9, 1.2); lamp2.position.set(IO.x + 0.4, 2.4, IO.z - 2);
      for (const l of [hemi, lamp, lamp2]) { l.visible = false; scene.add(l); interiorLights.push(l); }
      interior.updateMatrixWorld(true);
    }).catch((e) => { console.error('Interior assets failed', e); });
    return interiorPromise;
  }
  const fadeEl = () => $('fadeBlack');
  const fadeTo = (v) => new Promise((res) => { fadeEl().style.opacity = String(v); setTimeout(res, 480); });
  let outsideSpot = null, exitArmed = false;
  async function goInside() {
    await loadInterior();
    outsideSpot = { x: hero.x, z: hero.z, yaw: hero.yaw };
    await fadeTo(1);
    B.inInterior = true; B.stage = 'interior';
    setSurfaceVisible(false);
    interior.visible = true;
    for (const l of interiorLights) l.visible = true;
    savedInteriorLook = { fog: scene.fog, bg: scene.background };
    scene.fog = null; scene.background = new THREE.Color(0xcfd3d6);
    hero.place(IO.x + 3.3, IO.z - 10.95, Math.PI);   // standing_spot_shelly, facing the table
    exitArmed = false;
    objective(B.frankDone ? 'Walk out the front door to go to the pool.' : 'See what Frank and Gavin are doing.');   // no front-door nudge until the egg roll scene has finished
    setMarker(null);
    await fadeTo(0);
  }
  let savedInteriorLook = { fog: null, bg: null };
  async function goOutside(which = 'front') {
    if (!B.inInterior || B.leavingInterior) return;
    B.leavingInterior = true;
    try {
      await fadeTo(1);
      // pick the spot first, so a bad value can never leave the game half switched over
      let o = outsideSpot || { x: PLACES.parentsHouse.x + 9, z: PLACES.parentsHouse.z + 4, yaw: 0 };
      if (which === 'back') { try { o = backYardSpot(); } catch (e) { console.warn('back door spot failed, using front', e); } }
      if (!Number.isFinite(o.x) || !Number.isFinite(o.z) || !Number.isFinite(o.yaw)) o = { x: PLACES.parentsHouse.x + 9, z: PLACES.parentsHouse.z + 4, yaw: 0 };
      B.inInterior = false;
      interior.visible = false;
      for (const l of interiorLights) l.visible = false;
      scene.fog = savedInteriorLook.fog; scene.background = savedInteriorLook.bg;
      setSurfaceVisible(true);
      hero.place(o.x, o.z, o.yaw);
      resolveCircle(hero, world, []);   // never start inside a wall: nudge out of any collider
      hero.sync();
      if (which === 'back' && A.setCamYaw) A.setCamYaw(hero.yaw);   // camera behind Shelly, looking at the pool, so walking forward goes to the pool
      B.stage = 'pool';
      objective(B.hasScuba ? "Jump into your parents' pool and dive down." : "Jump into your parents' pool.");
      setMarker(PLACES.parentsPool, "Parents' pool");
      exitHint.style.display = 'none'; showDoor(null, null);
      document.body.classList.remove('interior');
    } catch (e) {
      console.error('goOutside failed', e);
    } finally {
      B.leavingInterior = false;
      await fadeTo(0);   // always lift the black screen, even if something above threw
    }
  }
  // Back door: Shelly appears OUTSIDE the glass pool enclosure, just beyond its door gap, facing the pool.
  // (The old spot was on the deck inside the enclosure, overlapping the house wall collider.)
  function backYardSpot() {
    const pc = PLACES.parentsPool;
    let door = null;
    for (const p of world.pools) { if (Math.hypot(p.x - pc.x, p.z - pc.z) > 3) continue; if (p.cage && p.cage.door) door = p.cage.door; }
    if (!door) return { x: -11.7, z: -1.0, yaw: Math.atan2(pc.x + 11.7, pc.z + 1.0) };   // measured fallback (enclosure door is at -9.18, -1.65)
    let dx = door.x - pc.x, dz = door.z - pc.z; const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const x = door.x + dx * 2.6, z = door.z + dz * 2.6;
    return { x, z, yaw: Math.atan2(pc.x - x, pc.z - z) };
  }
  const BACK_DOOR = { x: -1.24, z: -10.25 };   // just inside the great-room sliding door to the lanai/pool side (door_great_room_slider)
  function inWalk(x, z) { for (const [x0, x1, z0, z1] of WALK) if (x > x0 && x < x1 && z > z0 && z < z1) return true; return false; }
  function updateInterior(dt) {
    const ox = hero.x, oz = hero.z;
    hero.step(dt, input.move, A.getCamYaw(), { boxes: [], circles: [], bounds: { minX: -235, maxX: 475, minZ: -295, maxZ: 1100 }, waterAt: () => null, floorAt: () => null }, [], 0);
    const lx = hero.x - IO.x, lz = hero.z - IO.z;
    const onTable = Math.hypot(lx - TABLE.x, lz - TABLE.z) < TABLE.r;
    if (!inWalk(lx, lz) || onTable) {
      // slide along the wall: try each axis alone, otherwise stay put
      if (inWalk(lx, oz - IO.z) && Math.hypot(lx - TABLE.x, oz - IO.z - TABLE.z) >= TABLE.r) hero.z = oz;
      else if (inWalk(ox - IO.x, lz) && Math.hypot(ox - IO.x - TABLE.x, lz - TABLE.z) >= TABLE.r) hero.x = ox;
      else { hero.x = ox; hero.z = oz; }
    }
    hero.sync();
    const dDoor = Math.hypot(hero.x - IO.x, hero.z - (IO.z - 0.55));
    if (!exitArmed && dDoor > 2.2) exitArmed = true;
    const dBack = Math.hypot(lx - BACK_DOOR.x, lz - BACK_DOOR.z);
    exitHint.style.display = 'none';
    if (dBack < 2.0) showDoor('OPEN BACK DOOR', () => goOutside('back'));
    else if (dDoor < 2.2 && exitArmed) showDoor('OPEN FRONT DOOR', () => goOutside('front'));
    else showDoor(null, null);
  }
  function interiorCamera() {
    const yaw = A.getCamYaw();
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // pulled further out and higher (Lenny, Dec 15); walls between the camera and Shelly fade so he stays visible
    const p = new T.Vector3(hero.x - fx * 6.5, 4.6, hero.z - fz * 6.5);
    fadeBlockingWalls(p);
    camera.position.copy(p);
    camera.lookAt(hero.x + fx * 1.2, 1.2, hero.z + fz * 1.2);
  }
  const fadedWalls = new Map();
  const wallRay = new T.Raycaster();
  function fadeBlockingWalls(p) {
    const target = new T.Vector3(hero.x, 1.0, hero.z);
    const dir = target.clone().sub(p); const len = dir.length(); dir.normalize();
    wallRay.set(p, dir); wallRay.far = len;
    const hits = new Set(wallRay.intersectObject(interior, true).filter((h) => h.object.isMesh && h.distance < len - 0.4).map((h) => h.object));
    for (const m of hits) {
      if (!fadedWalls.has(m)) { const mats = [].concat(m.material).map((mm) => { const c = mm.clone(); c.transparent = true; c.depthWrite = false; return c; }); fadedWalls.set(m, { orig: m.material, fade: mats.length === 1 ? mats[0] : mats }); }
      const f = fadedWalls.get(m); m.material = f.fade; for (const mm of [].concat(f.fade)) mm.opacity = 0.18;
    }
    for (const [m, f] of fadedWalls) if (!hits.has(m)) { m.material = f.orig; fadedWalls.delete(m); }
  }
  function buildFx() {
    causticTex = makeCausticTexture();
    const mat = new THREE.MeshBasicMaterial({ map: causticTex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 32), mat); floor.rotation.x = -Math.PI / 2; floor.position.set(0, CAVERN_OFFSET.y - 59.6, 0); cavern.add(floor); caustics.push(floor);
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(9, 30), mat.clone()); shaft.position.set(0, CAVERN_OFFSET.y - 16, 0); cavern.add(shaft); caustics.push(shaft);
  }
  function buildMarker() {
    markerBeam = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 14, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 7; markerBeam.add(beam);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.12, 8, 24), new THREE.MeshBasicMaterial({ color: 0x35e0ff })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.15; markerBeam.add(ring);
    scene.add(markerBeam); markerBeam.visible = false;
  }
  buildMarker();
  function setMarker(p, label) { B.marker = p ? { ...p, label } : null; if (markerBeam) { markerBeam.visible = !!p && !B.inCavern; if (p) markerBeam.position.set(p.x, 0, p.z); } }


  // ---------- Dec 19 playtest (Lenny): press a button to open doors (no auto-enter) ----------
  const doorBtn = mk('btnDoor', 'OPEN DOOR');
  let doorBtnFn = null, doorBtnShown = '';
  doorBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (doorBtnFn) doorBtnFn(); });
  function showDoor(label, fn) {
    doorBtnFn = fn || null;
    const key = label || '';
    if (key !== doorBtnShown) { doorBtnShown = key; doorBtn.textContent = key; doorBtn.classList.toggle('show', !!key); }
  }
  let frontArmed = true, backArmed = true, houseArmed = true, clubBtnArmed = true, clubOutBtnArmed = true;

  // ---------- clubhouse interior ----------
  // Parked away from the neighbourhood, like the 20104 interior. Origin = doorway threshold; the room runs toward -Z,
  // the porch/outside toward +Z (placement.json). Colliders from the model's 12 boxes.
  const CO = new THREE.Vector3(200, 0, -250);
  const club = new THREE.Group(); club.visible = false; club.position.copy(CO); scene.add(club);
  const clubLights = [];
  let clubPromise = null;
  const CLUB_GEAR = { x: 0 - 0.45, y: 0.55, z: -5.67 + 0.24 };   // scuba_gear_spot, gear centred on the bench (origin = bottom of tank)
  function loadClub() {
    if (clubPromise) return clubPromise;
    clubPromise = Promise.all([loader.loadAsync('models/l1/verdana_clubhouse_interior_web.glb'), loadAssets()]).then(([ci]) => {
      const root = ci.scene; keepLod0(root);
      root.traverse((o) => { if (/^ceiling/.test(o.name)) o.visible = false; if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      club.add(root);
      if (scubaProp) { scubaProp.position.set(CLUB_GEAR.x, CLUB_GEAR.y, CLUB_GEAR.z); scubaProp.visible = !B.hasScuba; club.add(scubaProp); }
      const hemi = new THREE.HemisphereLight(0xfff6ea, 0xb0a898, 1.7);
      const lamp = new THREE.PointLight(0xfff1e0, 7, 12, 1.2); lamp.position.set(CO.x, 2.8, CO.z - 3);
      for (const l of [hemi, lamp]) { l.visible = false; scene.add(l); clubLights.push(l); }
      club.updateMatrixWorld(true);
    }).catch((e) => { console.error('Clubhouse interior failed', e); });
    return clubPromise;
  }
  function clubWalk(x, z) {
    const inside = x > -3.25 && x < 3.25 && z > -5.95 && z < 0.05;
    const door = x > -1.0 && x < 1.0 && z >= 0.0 && z < 2.3;
    if (!inside && !door) return false;
    if (x > -1.35 && x < 1.35 && z > -6.0 && z < -5.26) return false;          // gear bench
    if (x < -2.72 && z > -3.5 && z < -1.2) return false;                         // lockers
    if (x > 2.73 && z > -3.7 && z < -1.5) return false;                          // side bench
    return true;
  }
  const CLUB_DOOR_R = 5.8;
  let clubArmed = false, clubBusy = false, clubSavedLook = null, clubOutArmed = false;
  // Live player position: the stolen car's current spot while driving, otherwise Shelly himself.
  // (freeRoam.inCar is only a true/false flag, so read freeRoam.playerPos(), which returns the car or Shelly.)
  function playerXZ() {
    const fr = game.freeRoam;
    if (fr && fr.inCar) {
      const p = typeof fr.playerPos === 'function' ? fr.playerPos() : (fr.cur && fr.cur.car);
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) return p;
    }
    return hero;
  }
  function clubDoorCheck() {
    if (clubBusy || B.inClub || B.inInterior || B.inCavern) return;
    const pp = playerXZ();
    const px = pp.x, pz = pp.z;
    const d = Math.hypot(px - PLACES.clubDoor.x, pz - PLACES.clubDoor.z);
    if (d > CLUB_DOOR_R + 1.0) clubArmed = true;
    if (d < CLUB_DOOR_R) {
      if (game.freeRoamDriving && game.freeRoamDriving()) { showDoor('EXIT CAR TO ENTER', null); doorBtn.classList.add('hint'); }
      else { doorBtn.classList.remove('hint'); showDoor('OPEN DOOR', () => enterClub()); }
    } else if (!B.inClub) { doorBtn.classList.remove('hint'); showDoor(null, null); }
  }
  async function enterClub() {
    if (clubBusy || B.inClub) return;
    clubBusy = true; clubArmed = false;
    clearBlur();
    await loadClub();
    await fadeTo(1);
    B.inClub = true;
    setSurfaceVisible(false);
    club.visible = true; for (const l of clubLights) l.visible = true;
    clubSavedLook = { fog: scene.fog, bg: scene.background };
    scene.fog = null; scene.background = new THREE.Color(0xd6d2cc);
    if (scubaProp) scubaProp.visible = !B.hasScuba;
    hero.place(CO.x, CO.z - 1.3, Math.PI);   // player_spawn_inside, facing the gear bench
    hero.sync && hero.sync();
    clubOutArmed = false;
    document.body.classList.add('interior');
    await fadeTo(0);
    clubBusy = false;
  }
  async function leaveClub() {
    if (clubBusy || !B.inClub) return;
    clubBusy = true;
    await fadeTo(1);
    B.inClub = false;
    club.visible = false; for (const l of clubLights) l.visible = false;
    scene.fog = clubSavedLook.fog; scene.background = clubSavedLook.bg;
    setSurfaceVisible(true);
    hero.place(PLACES.clubDoorOut.x, PLACES.clubDoorOut.z, Math.atan2(PLACES.clubDoorOut.x - PLACES.clubDoor.x, PLACES.clubDoorOut.z - PLACES.clubDoor.z));
    clubArmed = false;
    showDoor(null, null);
    document.body.classList.remove('interior');
    await fadeTo(0);
    clubBusy = false;
  }
  function updateClub(dt) {
    const ox = hero.x, oz = hero.z;
    hero.step(dt, input.move, A.getCamYaw(), { boxes: [], circles: [], bounds: { minX: -235, maxX: 475, minZ: -295, maxZ: 1100 }, waterAt: () => null, floorAt: () => null }, [], 0);
    const lx = hero.x - CO.x, lz = hero.z - CO.z;
    if (!clubWalk(lx, lz)) {
      if (clubWalk(lx, oz - CO.z)) hero.z = oz;
      else if (clubWalk(ox - CO.x, lz)) hero.x = ox;
      else { hero.x = ox; hero.z = oz; }
    }
    hero.sync();
    if (!B.hasScuba && scubaProp && Math.hypot(hero.x - (CO.x + CLUB_GEAR.x), hero.z - (CO.z + CLUB_GEAR.z)) < 2.6) { giveScuba(); scubaProp.visible = false; }
    const dExit = Math.hypot(hero.x - CO.x, hero.z - (CO.z + 1.6));   // exit_outside
    if (dExit > 2.0) clubOutArmed = true;
    if (dExit < 2.0) showDoor('OPEN DOOR', () => leaveClub()); else showDoor(null, null);
  }
  function clubCamera() {
    const yaw = A.getCamYaw();
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    let p = new T.Vector3(hero.x - fx * 3.0, 2.6, hero.z - fz * 3.0);
    if (!clubWalk(p.x - CO.x, p.z - CO.z)) {
      for (let k = 0.85; k >= 0.1; k -= 0.1) {
        const q = new T.Vector3(hero.x - fx * 3.0 * k, 2.6, hero.z - fz * 3.0 * k);
        if (clubWalk(q.x - CO.x, q.z - CO.z)) { p = q; break; }
        if (k < 0.2) p = new T.Vector3(hero.x, 2.8, hero.z + 0.01);
      }
    }
    p.y = Math.min(p.y, 2.9);
    camera.position.copy(p);
    camera.lookAt(hero.x + fx * 1.2, 1.1, hero.z + fz * 1.2);
  }

  // ---------- tentacle attack warning ----------
  const warnRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.2, 28), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }));
  warnRing.rotation.x = -Math.PI / 2; warnRing.visible = false; cavern.add(warnRing);

  // ---------- flow ----------
  const savedFog = { fog: scene.fog, bg: scene.background };
  const UW_FOG = new THREE.FogExp2(0x063a52, 0.035);
  const hidden = [];
  function setSurfaceVisible(v) {
    if (!v) { hidden.length = 0; for (const o of scene.children) { if (o !== cavern && o !== interior && o !== club && o !== hero.group && !interiorLights.includes(o) && o.visible && o !== camera && !o.isLight) { hidden.push(o); o.visible = false; } } }
    else { for (const o of hidden) o.visible = true; hidden.length = 0; hero.group.visible = true; }
  }

  function begin() {
    if (B.active) return;
    B.active = true; game.part = 'B';
    clearBlur();
    $('partDone').classList.remove('show');
    loadAssets();
    B.stage = 'clubhouse';
    objective('');   // nothing points to the scuba gear at the start (Lenny)
    checkpoint('partb_start', { stage: 'clubhouse', x: hero.x, z: hero.z });
    // removed the second "If you're comfortable, you're worthless." on Tesla exit (Lenny, Dec 24); the intro cutscene still plays it
  }

  function giveScuba() {
    if (B.hasScuba) return;
    B.hasScuba = true; hero.setScuba(true);
    hero.useScubaModel();
    if (scubaProp) scubaProp.visible = false;
    if (B.wornTank) B.wornTank.visible = true;
    say('shelly_cp_backpack');
    toast('SCUBA GEAR STOLEN', 1600);
    if (game.preloadCutscene) game.preloadCutscene('level1_egg_roll');   // fetch the egg roll scene while he walks to the house
    B.stage = 'house';
    objective("Go to your parents' house.");
    setMarker(PLACES.parentsDoor, "Parents' house");
    checkpoint('scuba', { stage: 'house', x: hero.x, z: hero.z, scuba: true });
  }

  async function enterHouse() {
    if (B.inInterior || B.leavingInterior) return;
    clearBlur();
    if (B.houseDone) { document.body.classList.add('interior'); await goInside(); return; }   // went back in later: no second cutscene
    B.houseDone = true;
    checkpoint('house', { stage: 'house', x: hero.x, z: hero.z, scuba: B.hasScuba });
    document.body.classList.add('interior');
    await goInside();
    // Gavin's "Close the fucking door!" now plays inside Egg Roll v6 itself (0.7 s), so no separate call here (it doubled).
    const played = await trigger('level1_egg_roll', { house: '20104 Napa Loop', interior: 'models/l1/napa_loop_20104_interior_web.glb', note: 'Frank eats an egg roll; hook only' });
    if (!played) { B.frankDone = true; say('frank_m2_getting_hungry'); setTimeout(() => say('shelly_m2_youre_eating'), 3200); objective('Walk out the front door to go to the pool.'); }
  }

  function deckSpot() {
    // a spot on the pool deck beside the parents' pool
    const p = PLACES.parentsPool; return { x: p.x + 4.6, z: p.z + 1.2 };
  }
  // Gavin stands poolside filming Shelly during the no-gear gag (Lenny: Gavin was missing)
  let poolGavin = null, poolGavinLoading = null;
  function showPoolGavin() {
    if (poolGavin) { poolGavin.visible = true; return; }
    if (poolGavinLoading) return;
    poolGavinLoading = Promise.all([loader.loadAsync('models/l1/gavin_web.glb'), loader.loadAsync('models/l1/gavin_phone_web.glb')]).then(([gv, ph]) => {
      const g = gv.scene; keepLod0(g);
      const box = new T.Box3().setFromObject(g); const h = box.max.y - box.min.y; if (h > 0.1) g.scale.setScalar(1.7 / h);
      const grp = new T.Group(); grp.add(g);
      const d = deckSpot();
      const px = PLACES.parentsPool.x, pz = PLACES.parentsPool.z;
      // on the deck, a bit to the side of the pool, facing the pool
      // across the pool from Shelly's deck spot, so he is in the camera view facing Shelly
      const gx = -8.2, gz = -1.5;
      grp.position.set(gx, 0, gz); grp.rotation.y = Math.atan2(d.x - gx, d.z - gz);
      const hand = g.getObjectByName('hand_r');
      const phone = ph.scene.clone(true); keepLod0(phone);
      if (hand) { hand.add(phone); phone.position.set(0, 0.05, 0.05); phone.scale.setScalar(1 / Math.max(0.01, g.scale.x) * 1.0); }
      else { grp.add(phone); phone.position.set(-0.25, 1.3, 0.35); }
      // hold the right arm out in front like he is recording
      // aim the right arm forward and slightly up, like he is holding the phone out to record
      grp.updateMatrixWorld(true);
      const arm = g.getObjectByName('upperarm_r');
      if (arm && hand) {
        const sh = arm.getWorldPosition(new T.Vector3()), hp = hand.getWorldPosition(new T.Vector3());
        const fwd = new T.Vector3(Math.sin(grp.rotation.y), 0.25, Math.cos(grp.rotation.y)).normalize();
        const cur = hp.clone().sub(sh).normalize();
        const q = new T.Quaternion().setFromUnitVectors(cur, fwd);
        const pw = arm.parent.getWorldQuaternion(new T.Quaternion());
        const aw = arm.getWorldQuaternion(new T.Quaternion());
        arm.quaternion.copy(pw.invert().multiply(q.multiply(aw)));
      }
      const mixer = new T.AnimationMixer(g); const idle = gv.animations.find((a) => /idle/i.test(a.name)); if (idle) mixer.clipAction(idle).play();
      grp.userData.mixer = mixer;
      scene.add(grp); poolGavin = grp;
    }).catch((e) => console.warn('pool Gavin failed', e));
  }
  // The pool blur has three parts (page class, water tint, timer). Always drop all three together.
  function clearBlur() {
    B.gagT = 0;
    document.body.classList.remove('gag');
    const d = $('diveBlur'); if (d) d.style.opacity = '0';
  }
  function nogearGag() {
    showPoolGavin();
    B.gagCount++;
    B.gagT = 3.2;
    document.body.classList.add('gag');
    $('diveBlur').style.opacity = '1';
    say(['gavin_m2_nogear_01', 'gavin_m2_nogear_02', 'gavin_m2_nogear_03'][Math.min(2, B.gagCount - 1)]);
  }
  function endGag() {
    clearBlur();
    const d = deckSpot(); hero.place(d.x, d.z, Math.atan2(PLACES.parentsPool.x - d.x, PLACES.parentsPool.z - d.z));
    resolveCircle(hero, world, []);
    hero.depth = 0; hero.swimming = false; hero.sync && hero.sync();
    say('shelly_m2_nogear_tank');
    B.nogearSeen = true;
    if (!B.hasScuba) { setMarker(PLACES.clubDoor, 'Clubhouse: scuba gear'); objective('Get scuba gear at the clubhouse.'); }   // Lenny: clubhouse marker appears ONLY after the failed dive
  }

  async function enterCavern(depth = 1.5) {
    await loadAssets();
    clearBlur();
    B.inCavern = true; B.stage = B.bossDefeated ? 'portal' : 'cavern';
    setSurfaceVisible(false);
    cavern.visible = true;
    scene.fog = UW_FOG; scene.background = new THREE.Color(0x063a52);
    camera.near = 0.1; camera.far = 160; camera.updateProjectionMatrix();
    hero.swimming = true; hero.swimBlend = 1; hero.waterY = CAVERN_OFFSET.y; hero.scuba = true;
    B.depth = depth;
    hero.place(CAVERN_OFFSET.x + 0.5, CAVERN_OFFSET.z + 0.5, 0);
    document.body.classList.add('swim', 'cavern');
    setMarker(null);
    if (!B.bossDefeated) {
      objective('Beat Christine. Hit the drain switch 3 times.');
      if (game.preloadCutscene) game.preloadCutscene('level1_christine_defeat');   // fetch the defeat scene during the fight
      bossBar.style.display = 'block';
      setTimeout(() => say('christine_m2_boss_01'), 1200);
    }
    if (!life.checkpoint || !/^drain|^cavern/.test(life.checkpoint.id)) checkpoint('cavern', { stage: 'cavern', hits: B.bossHits });
  }
  function leaveCavernToDeck() {
    B.inCavern = false; cavern.visible = false;
    setSurfaceVisible(true);
    scene.fog = savedFog.fog; scene.background = savedFog.bg;
    camera.far = 600; camera.updateProjectionMatrix();
    hero.swimming = false; hero.swimBlend = 0; hero.depth = 0;
    document.body.classList.remove('swim', 'cavern', 'canhit');
    bossBar.style.display = 'none'; switchState.style.display = 'none';
  }

  // ---------- boss ----------
  let atkClock = 0, atkHit = false;
  let atkT = 3.5, atkPhase = 'wait', atkKind = 'swipe', stunT = 0, suctionT = 0, rechargeT = 0, lineT = 6, lineI = 1;
  let defeatT = 0;
  const bossHome = new THREE.Vector3(0, CAVERN_OFFSET.y - 55.5, -3);
  function hurtShelly(amount, cause) {
    if (!B.inCavern || life.dead || B.invuln > 0 || B.bossDefeated) return;   // only Christine, only in this pool
    B.health = Math.max(0, B.health - amount * life.damageScale() * chaosTune().dmg);
    B.invuln = 1.2; $('hurtFlash').classList.add('on'); setTimeout(() => $('hurtFlash').classList.remove('on'), 160);
    A.shake && A.shake.add(0.5);
    if (B.health <= 0) life.die(cause);
  }
  function pressSwitch() {
    if (!B.inCavern || B.bossDefeated || rechargeT > 0 || defeatT > 0) return false;
    const d = Math.hypot(hero.x - B.switchPoint.x, hero.z - B.switchPoint.z, (CAVERN_OFFSET.y - B.depth) - B.switchPoint.y);
    if (d > 3.2) return false;
    B.bossHits++;
    rechargeT = life.easy ? 4 : 6;
    suctionT = 4.5; stunT = 5;
    if (drainMixer) { drainMixer.stopAllAction(); for (const c of drainMixer._actions) c.reset().play(); }
    for (const m of suction) m.visible = true;
    A.shake && A.shake.add(0.4);
    if (B.bossHits >= 3 && game.cutscenePlayer && game.cutscenePlayer.has && game.cutscenePlayer.has('level1_christine_defeat')) {
      // the Christine defeat cutscene replaces the in-game defeat and the swim to the portal (it ends Level 1)
      checkpoint('drain_3', { stage: 'defeat', hits: 3 });
      paintHits();
      trigger('level1_christine_defeat', { cavernOffset: CAVERN_OFFSET, drain: B.suckPoint, playerPos: { x: hero.x, y: CAVERN_OFFSET.y - B.depth, z: hero.z } }).then((played) => { if (!played) startDefeat(); });
      return true;
    }
    if (B.bossHits >= 3) {
      startDefeat();
    } else {
      toast('DRAIN ON! Christine is stunned (' + B.bossHits + '/3)', 1800);
      checkpoint('drain_' + B.bossHits, { stage: 'cavern', hits: B.bossHits });
      say('christine_m2_boss_0' + (B.bossHits === 1 ? 5 : 7));
      christineKnockback();
    }
    paintHits();
    return true;
  }
  // in-game defeat (used when the defeat cutscene can't play)
  function startDefeat() {
    defeatT = 3.0;   // drain_defeat clip is 3.0 s, she is gone by the end
    if (christine) {
      christine.position.set(B.suckPoint.x, B.suckPoint.y, B.suckPoint.z);   // origin on the drain's suck_point: she is pulled straight down
      christine.rotation.z = 0; christine.scale.setScalar(christineBaseScale); christine.visible = true;
      for (const a of Object.values(chrActs)) a.stop();
      if (chrActs.drain_defeat) { chrActs.drain_defeat.reset().play(); }
    }
    say('christine_m2_defeat', 4);
    checkpoint('drain_3', { stage: 'defeat', hits: 3 });
  }
  // after each drain hit Christine hits Shelly and knocks him back (Lenny, Dec 15)
  function christineKnockback() {
    setTimeout(() => {
      if (!B.inCavern || B.bossDefeated) return;
      const cx = christine ? christine.position.x : B.switchPoint.x, cz = christine ? christine.position.z : B.switchPoint.z;
      let dx = hero.x - cx, dz = hero.z - cz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      hurtShelly(15, 'christine');
      say('christine_m2_bicep_jiggles');   // Dec 19 (Lenny): after each drain hit (subtitle only until the MP3 is in web)
      hero.x += dx * 3.5; hero.z += dz * 3.5;
      hero.kx = (hero.kx || 0) + dx * 6; hero.kz = (hero.kz || 0) + dz * 6;
      toast('CHRISTINE HIT SHELLY!', 1200);
    }, 700);
  }
  function paintHits() { bossBar.querySelectorAll('.hits i').forEach((e, i) => e.classList.toggle('on', i < B.bossHits)); }
  hitBtn && hitBtn.addEventListener('click', () => pressSwitch());

  function respawn(cp) {
    B.health = 100; B.invuln = 2;
    clearBlur();
    if (game.freeRoamRespawn) game.freeRoamRespawn();
    if (!B.inCavern && !(cp && /^drain|^cavern/.test(cp.id))) {   // free-roam death on the surface: back to the last surface checkpoint
      const d0 = cp && cp.data ? cp.data : {};
      if (d0.x !== undefined) hero.place(d0.x, d0.z, hero.yaw);
      hero.health = 100; hero.dead = false;
      return;
    }
    const d = cp && cp.data ? cp.data : { stage: 'cavern', hits: 0 };
    B.bossHits = d.hits || 0; paintHits();
    if (!B.inCavern) enterCavern(50);
    hero.place(CAVERN_OFFSET.x + 3, CAVERN_OFFSET.z - 4, 0); B.depth = 52;
    if (christine) christine.position.copy(bossHome);
    stunT = 0; suctionT = 0; rechargeT = 0; atkPhase = 'wait'; atkT = 3;
    if (B.bossHits >= 3) finishBoss();
  }

  function finishBoss() {
    B.bossDefeated = true; B.portalOpen = true; defeatT = 0;
    if (christine) christine.visible = false;
    for (const m of suction) m.visible = false;
    if (B.portalMesh) B.portalMesh.visible = true;
    bossBar.style.display = 'none';
    B.stage = 'portal';
    objective('Swim into the portal.');
    checkpoint('portal_open', { stage: 'portal', hits: 3 });
  }

  function endLevel() {
    if (B.ended) return;
    B.ended = true; B.stage = 'done';
    const info = { spawn: 'four_hands_south_woods' };
    game.levelHandoffData = { level: 'level2', ...info };
    window.dispatchEvent(new CustomEvent('level-handoff', { detail: { level: 'level2', ...info } }));
    if (typeof game.levelHandoffHook === 'function') game.levelHandoffHook('level2', info);
    levelEnd.classList.add('show');
    objective('');
    if (!game.noAutoLevel2) setTimeout(() => goLevel2(info), 6000);   // then Level 2 loads by itself
  }
  game.levelHandoff = (level, info = {}) => { game.levelHandoffData = { level, ...info }; window.dispatchEvent(new CustomEvent('level-handoff', { detail: { level, ...info } })); return game.levelHandoffData; };

  // ---------- per-frame ----------
  const tmp = new THREE.Vector3();
  function isInParentsPool() {
    for (const p of world.pools) {
      if (Math.hypot(p.x - PLACES.parentsPool.x, p.z - PLACES.parentsPool.z) > 3) continue;
      // pool rectangle test in pool local frame
      const dx = hero.x - p.x, dz = hero.z - p.z;
      const lx = dx * p.ax + dz * p.az, lz = dx * p.bx + dz * p.bz;
      if (Math.abs(lx) < p.hx + 0.3 && Math.abs(lz) < p.hz + 0.3) return true;
    }
    return false;
  }

  function updateSurface(dt) {
    if (B.gagT > 0) {
      B.gagT -= dt;
      hero.depth = Math.min(1.1, hero.depth + dt * 0.5);
      if (B.gagT <= 0) endGag(); else if (!isInParentsPool()) clearBlur();   // out of the pool some other way: drop the blur at once
      return;
    }
    if (document.body.classList.contains('gag')) clearBlur();   // safety net: never leave the screen blurred
    // scuba pickup
    clubDoorCheck();
    // enter-house trigger (after the gear, or anyway once near the house)
    // (measured from the real front door, covers the porch, doorstep and front walk; works before and after the Frank scene)
    if (!(game.freeRoamDriving && game.freeRoamDriving())) {
      const dh = Math.hypot(hero.x - PLACES.parentsDoor.x, hero.z - PLACES.parentsDoor.z);
      const dc = Math.hypot(hero.x - PLACES.clubDoor.x, hero.z - PLACES.clubDoor.z);
      if (dh < 7.5 && dc >= CLUB_DOOR_R) { doorBtn.classList.remove('hint'); showDoor('OPEN DOOR', () => enterHouse()); }
      else if (dc >= CLUB_DOOR_R) { doorBtn.classList.remove('hint'); showDoor(null, null); }
    }
    // parents' pool
    if (hero.swimming && isInParentsPool()) {
      if (!B.hasScuba) { if (B.gagT <= 0 && B.frankDone) nogearGag(); }   // before the Frank scene the pool is just a pool (no blur, no Gavin, no gear objective)
      else enterCavern(1.5);
    } else if (hero.swimming) {
      // any other water: harmless. Nothing to do.
    }
    if (scubaProp && scubaProp.visible) scubaProp.rotation.y += dt * 0.8;
    if (markerBeam && markerBeam.visible) markerBeam.rotation.y += dt;
  }

  function cavernRadius(depth) {
    if (depth < 8) return 3.4;
    if (depth < 35) return 3.4 + (depth - 8) / 27 * 4.5;
    return 12;
  }
  function updateCavern(dt, time) {
    // movement
    const move = input.move;
    hero.step(dt, move, A.getCamYaw(), { boxes: [], circles: [], bounds: { minX: -40, maxX: 40, minZ: -40, maxZ: 40 }, waterAt: () => CAVERN_OFFSET.y, floorAt: () => null }, [], 0);
    hero.swimming = true; hero.waterY = CAVERN_OFFSET.y;
    let v = 0;
    if (input.dive) v = 1; else if (input.up) v = -1;
    B.depth = Math.max(0.6, Math.min(59.0, B.depth + v * 3.0 * dt));
    hero.depth = B.depth;   // hero.sync draws him at waterY - depth
    // keep inside the shaft / cavern
    const rx = hero.x - CAVERN_OFFSET.x, rz = hero.z - CAVERN_OFFSET.z, r = Math.hypot(rx, rz), maxR = cavernRadius(B.depth);
    if (r > maxR) { hero.x = CAVERN_OFFSET.x + rx / r * maxR; hero.z = CAVERN_OFFSET.z + rz / r * maxR; }
    hero.sync();
    // swimming up to the top returns to the pool deck (only before the boss is engaged? always allowed)
    // streamed sections
    if (sections.section_top) sections.section_top.visible = B.depth < 14;
    if (sections.section_mid) sections.section_mid.visible = B.depth > 4 && B.depth < 42;
    if (sections.section_bottom) sections.section_bottom.visible = B.depth > 28;
    if (causticTex) { causticTex.offset.x += dt * 0.03; causticTex.offset.y += dt * 0.02; }
    for (const c of caustics) c.visible = true;
    if (christineMixer) christineMixer.update(dt);
    if (drainMixer) drainMixer.update(dt);
    if (B.invuln > 0) B.invuln -= dt;
    // health regen out of danger
    if (!life.dead && B.health < 100 && B.invuln <= 0) B.health = Math.min(100, B.health + (life.easy ? 4 : 2) * dt);
    $('pHealthFill').style.width = Math.round(B.health) + '%';

    if (B.bossDefeated) {
      switchState.style.display = 'none'; document.body.classList.remove('canhit');
      if (B.portalMesh) B.portalMesh.rotation.y += dt * 0.8;
      const py = CAVERN_OFFSET.y - PORTAL_DEPTH;
      if (Math.hypot(hero.x - CAVERN_OFFSET.x, hero.z - CAVERN_OFFSET.z) < 3.2 && Math.abs((CAVERN_OFFSET.y - B.depth) - py) < 3.5) { game.levelHandoff('level2', { spawn: 'four_hands_south_woods' }); endLevel(); }
      return;
    }
    if (!christine) return;
    const hy = CAVERN_OFFSET.y - B.depth;   // Shelly's height
    // timers
    if (rechargeT > 0) { rechargeT -= dt; if (switchBtn) switchBtn.material = rechargeT > 0 ? switchDimMat : switchReadyMat; }
    if (suctionT > 0) { suctionT -= dt; if (suctionT <= 0 && defeatT <= 0) for (const m of suction) m.visible = false; }
    if (stunT > 0) stunT -= dt;
    lineT -= dt;
    if (lineT <= 0 && defeatT <= 0) { lineI = lineI % 9 + 1; say('christine_m2_boss_0' + lineI); lineT = 11; }

    // defeat sequence: drain_defeat clip, origin on the suck_point
    if (defeatT > 0) {
      defeatT -= dt;
      christine.position.set(B.suckPoint.x, B.suckPoint.y, B.suckPoint.z);
      if (defeatT <= 0) finishBoss();
      return;
    }
    // stunned: pulled toward drain
    if (stunT > 0) {
      christine.position.lerp(new THREE.Vector3(B.suckPoint.x, B.suckPoint.y + 2.2, B.suckPoint.z), Math.min(1, dt * 0.9));
      christine.rotation.z = Math.sin(time * 20) * 0.08;
    } else {
      christine.rotation.z = 0;
      // drift toward Shelly slowly, staying in the cavern
      const dx = hero.x - christine.position.x, dz = hero.z - christine.position.z, d = Math.hypot(dx, dz);
      if (d > 5) { const sp = (life.easy ? 0.8 : 1.2) * chaosTune().speed * dt; christine.position.x += dx / d * sp; christine.position.z += dz / d * sp; }
      christine.position.y += ((CAVERN_OFFSET.y - 55.5) - christine.position.y) * Math.min(1, dt);
      christine.rotation.y = Math.atan2(hero.x - christine.position.x, hero.z - christine.position.z);
      const cr = Math.hypot(christine.position.x, christine.position.z); if (cr > 9) { christine.position.x *= 9 / cr; christine.position.z *= 9 / cr; }
      // attacks: tentacle_attack clip (2.0 s, starts and ends on idle). Damage only during its sweep, 0.75-1.1 s.
      const reach = atkKind === 'grab' ? 4.5 : 5.5;
      if (atkPhase === 'wait') {
        atkT -= dt;
        if (atkT <= 0 && B.depth > 36) { atkPhase = 'attack'; atkClock = 0; atkHit = false; atkKind = Math.random() < 0.4 ? 'grab' : 'swipe'; warnRing.visible = true; if (atkKind === 'grab') say('christine_m2_boss_08');
          if (chrActs.tentacle_attack) { if (chrActs.idle) chrActs.idle.stop(); chrActs.tentacle_attack.reset().play(); } }
        else if (atkT <= 0) atkT = 1;
      } else if (atkPhase === 'attack') {
        atkClock += dt;
        const sweeping = atkClock >= 0.75 && atkClock <= 1.1;
        warnRing.position.set(christine.position.x, christine.position.y - 2.5, christine.position.z);
        warnRing.material.opacity = atkClock < 0.75 ? 0.35 + 0.35 * Math.sin(time * 14) : 0;
        if (atkClock >= 0.75) warnRing.visible = false;
        if (sweeping && !atkHit) {
          const dd = Math.hypot(hero.x - christine.position.x, hero.z - christine.position.z, hy - christine.position.y);
          if (dd < reach) {
            atkHit = true;
            hurtShelly(atkKind === 'grab' ? 24 : 16, atkKind);
            if (atkKind === 'grab') { const l = dd || 1; hero.x += (hero.x - christine.position.x) / l * 3; hero.z += (hero.z - christine.position.z) / l * 3; }
          }
        }
        if (atkClock >= 2.0) {
          atkPhase = 'wait'; atkT = (life.easy ? 4.5 : 3.2) * chaosTune().cd;
          warnRing.material.opacity = 0; warnRing.visible = false;
          if (chrActs.tentacle_attack) chrActs.tentacle_attack.stop();
          if (chrActs.idle) chrActs.idle.reset().play();
        }
      }
    }
    // switch prompt
    const sd = Math.hypot(hero.x - B.switchPoint.x, hero.z - B.switchPoint.z, hy - B.switchPoint.y);
    const near = sd < 3.2;
    document.body.classList.toggle('canhit', near && rechargeT <= 0);
    if (near) { switchState.style.display = 'block'; switchState.textContent = rechargeT > 0 ? 'Switch recharging... ' + Math.ceil(rechargeT) + ' s' : 'Tap HIT to turn on the drain'; }
    else switchState.style.display = 'none';
  }

  // camera in the cavern: behind and slightly above Shelly, kept inside the rock walls.
  // If a wall gets between the camera and Shelly, the camera slides in closer until the view is clear.
  const camRay = new T.Raycaster();
  function cavernCamera() {
    const yaw = A.getCamYaw();
    const hy = CAVERN_OFFSET.y - B.depth;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const narrow = B.depth < 35;
    const back = narrow ? 3.2 : 6, up = narrow ? 1.4 : 2.2;
    const limit = cavernRadius(B.depth) - 0.6;
    const target = new T.Vector3(hero.x, hy + 0.2, hero.z);
    let pos = null;
    for (let k = 1; k >= 0.2; k -= 0.1) {
      const p = new T.Vector3(hero.x - fx * back * k, hy + up * k + (1 - k) * 0.6, hero.z - fz * back * k);
      const cx = p.x - CAVERN_OFFSET.x, cz = p.z - CAVERN_OFFSET.z, cr = Math.hypot(cx, cz);
      if (cr > limit) { p.x = CAVERN_OFFSET.x + cx / cr * limit; p.z = CAVERN_OFFSET.z + cz / cr * limit; }
      const dir = target.clone().sub(p); const len = dir.length();
      camRay.set(p, dir.normalize()); camRay.near = 0.02; camRay.far = Math.max(0.05, len - 0.7);
      const walls = cavernWalls.length ? camRay.intersectObjects(cavernWalls, true) : [];
      pos = p;
      if (!walls.length) break;
    }
    camera.position.copy(pos);
    camera.lookAt(hero.x + fx * 1.5, hy - 0.3, hero.z + fz * 1.5);
  }
  // marker arrow on screen
  function updateArrow() {
    const frDrive = !!(game.freeRoamDriving && game.freeRoamDriving());
    if (!B.marker || B.inCavern || (A.getMode() !== 'foot' && !frDrive)) { arrow.style.display = 'none'; return; }
    const pp = playerXZ();
    const px = pp.x, pz = pp.z;
    const dx = B.marker.x - px, dz = B.marker.z - pz, dist = Math.hypot(dx, dz);
    arrow.style.display = 'block';
    const cam = A.getCamYaw();
    const ang = Math.atan2(dx, dz) - cam;   // relative to camera forward
    arrow.querySelector('.arr').style.transform = 'rotate(' + (-ang - Math.PI / 2) + 'rad)';
    arrow.querySelector('.lbl').textContent = B.marker.label + ' - ' + Math.round(dist) + ' m';
  }

  let clock = 0;
  function update(dt) {
    if (!B.active || life.dead || B.ended) { if (B.gagT <= 0 && document.body.classList.contains('gag')) clearBlur(); if (B.active) updateArrow(); return; }
    clock += dt;
    if (A.getMode() !== 'foot') {
      if (game.freeRoamDriving && game.freeRoamDriving()) { clubDoorCheck(); updateArrow(); }
      return;
    }
    if (B.inCavern) updateCavern(dt, clock); else if (B.inClub) updateClub(dt); else if (B.inInterior) updateInterior(dt); else if (B.loaded || true) updateSurface(dt);
    updateArrow();
  }

  // ---------- debug jumps for each stage ----------
  const stages = {
    async foot() { begin(); },
    async clubhouse() { begin(); await loadAssets(); hero.place(PLACES.clubDoorOut.x + 3, PLACES.clubDoorOut.z - 2.5, 0); },
    async clubin() { begin(); await loadAssets(); await loadClub(); hero.place(PLACES.clubDoorOut.x, PLACES.clubDoorOut.z, 0); await enterClub(); },
    async scuba() { begin(); await loadAssets(); hero.place(PLACES.clubDoorOut.x, PLACES.clubDoorOut.z, 0); giveScuba(); },
    async house() { begin(); await loadAssets(); giveScuba(); hero.place(PLACES.parentsHouse.x + 9, PLACES.parentsHouse.z + 4, 0); },
    async interior() { begin(); await loadAssets(); giveScuba(); hero.place(PLACES.parentsHouse.x + 9, PLACES.parentsHouse.z + 4, 0); await enterHouse(); },
    async pool() { begin(); await loadAssets(); giveScuba(); await enterHouse(); if (B.inInterior) { B.inInterior = false; interior.visible = false; for (const l of interiorLights) l.visible = false; scene.fog = savedInteriorLook.fog; scene.background = savedInteriorLook.bg; setSurfaceVisible(true); document.body.classList.remove('interior'); B.stage = 'pool'; } hero.place(PLACES.parentsPool.x + 4.5, PLACES.parentsPool.z + 1, 0); },
    async nogear() { begin(); await loadAssets(); hero.place(PLACES.parentsPool.x + 4.5, PLACES.parentsPool.z + 1, 0); },
    async cavern() { begin(); await loadAssets(); giveScuba(); B.houseDone = true; B.frankDone = true; await enterCavern(4); },
    async boss() { begin(); await loadAssets(); giveScuba(); B.houseDone = true; B.frankDone = true; await enterCavern(52); },
    async hit1() { await stages.boss(); B.bossHits = 1; paintHits(); checkpoint('drain_1', { stage: 'cavern', hits: 1 }); },
    async hit2() { await stages.boss(); B.bossHits = 2; paintHits(); checkpoint('drain_2', { stage: 'cavern', hits: 2 }); },
    async portal() { await stages.boss(); B.bossHits = 3; finishBoss(); },
  };
  game.debugStage = async (name) => {
    if (!stages[name]) return Object.keys(stages);
    if (A.getMode() !== 'foot') A.forceFoot();
    if (B.inCavern && !['cavern', 'boss', 'hit1', 'hit2', 'portal'].includes(name)) leaveCavernToDeck();
    if (B.inInterior && name !== 'interior') { B.inInterior = false; interior.visible = false; for (const l of interiorLights) l.visible = false; scene.fog = savedInteriorLook.fog; scene.background = savedInteriorLook.bg; setSurfaceVisible(true); document.body.classList.remove('interior'); }
    await stages[name]();
    return name;
  };
  game.partBPressSwitch = pressSwitch;
  // ---------- cutscene hooks (js/cutscene.js) ----------
  game.csHooks = {
    interiorOffset: IO, interiorGroup: interior, interiorRoot: interior, cavernRoot: cavern,
    eggRollBegin() { clearBlur(); if (B.tableEgg) B.tableEgg.visible = false; if (B.tablePhone) B.tablePhone.visible = false; exitHint.style.display = 'none'; },
    // end state of the egg roll (also after SKIP): Shelly by the table facing the lanai glass door, objective "Go to the pool"
    eggRollEnd(p) {
      B.frankDone = true;   // the pool gag and the scuba objective can fire from now on
      clearBlur();
      if (B.tableEgg) B.tableEgg.visible = true;   // Gavin took his phone with him; the egg roll plate stays
      hero.place(IO.x + p.x, IO.z + p.z, p.yaw); hero.group.visible = true;
      const o = p.objective || {}; B.objectiveId = o.id || 'go_to_pool';
      objective('Walk out the front door to go to the pool.');   // egg roll scene finished (or skipped)
      game.handoffs.end_cutscene({ camYaw: p.yaw });
    },
    christineBegin() {
      B.bossDefeated = true; defeatT = 0; stunT = 0;
      if (christine) christine.visible = false;
      if (drain) drain.visible = false;
      for (const m of suction) m.visible = false;
      bossBar.style.display = 'none'; switchState.style.display = 'none'; document.body.classList.remove('canhit');
    },
    // end of the defeat cutscene (also after SKIP): boss beaten, Level 1 over, LEVEL 1 COMPLETE card with Start Level 2
    christineEnd() {
      B.bossDefeated = true; B.portalOpen = true; B.stage = 'portal';
      if (drain) drain.visible = true;
      game.handoffs.end_cutscene();
      endLevel();
    },
  };
  if (game.preloadCutscene === undefined) game.preloadCutscene = null;
  game.partBHurt = (n) => hurtShelly(n || 20, 'debug');

  return {
    begin, update, cavernCamera, B,
    get inCavern() { return B.inCavern; },
    get inInterior() { return !!B.inInterior; },
    interiorCamera,
    get inClub() { return !!B.inClub; },
    get bossDebug() { return { phase: atkPhase, clock: +atkClock.toFixed(2), defeatT: +defeatT.toFixed(2), hits: B.bossHits, defeated: B.bossDefeated, hp: B.health, acts: Object.fromEntries(Object.entries(chrActs).map(([k, a]) => [k, { running: a.isRunning(), t: +a.time.toFixed(2) }])), pos: christine ? christine.position.toArray().map((v) => +v.toFixed(2)) : null, suck: B.suckPoint ? B.suckPoint.toArray().map((v) => +v.toFixed(2)) : null, visible: christine ? christine.visible : null }; },
    clubCamera,
    get blocked() { return life.dead || B.ended || B.gagT > 0; },
    mapMarkers() {
      if (B.inCavern || B.inInterior || B.inClub) return [];
      const out = [{ ...PLACES.parentsDoor, label: "Parents' house", kind: 'home' }];   // marked from the start of Level 1
      if (B.marker && B.marker.label !== "Parents' house") out.push(B.marker);
      // scuba gear (clubhouse): only after the failed no-gear dive, and gone once he has the gear
      if (B.nogearSeen && !B.hasScuba && !(B.marker && B.marker.label === 'Clubhouse: scuba gear')) out.push({ ...PLACES.clubDoor, label: 'Clubhouse: scuba gear' });
      if (B.hasScuba) return out.filter((m) => !/clubhouse/i.test(m.label || ''));
      return out;
    },
  };
}
