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

const $ = (id) => document.getElementById(id);

// Places from assets/buildings/verdana_village/scene/placements.json and the pool placement
export const PLACES = {
  clubhouse: { x: 285, z: -95 },
  scuba: { x: 241.73, z: 3.02 },          // gear bench in the pool equipment shed, south side of the clubhouse pool deck
  parentsHouse: { x: 7.73, z: -6.23 },    // 20104 Napa Loop
  parentsPool: { x: -5.3, z: -2.7 },      // detected pool centre (20104 pool cage)
};
const CAVERN_OFFSET = new THREE.Vector3(0, -150, 0);   // the cavern lives far below the neighbourhood
const PORTAL_DEPTH = 58.8;

const CSS = [
  'body.level1.foot #footPad { display: flex; }',
  'body.level1 #btnPick { display: none; }',
  'body.level1 #btnAttack { display: none; }',
  'body.level1.foot.canhit #btnAttack { display: block; }',
  'body.level1.foot #phealth { display: none; }',
  'body.level1.foot.cavern #phealth { display: flex; }',
  'body.level1.foot #health { display: none; }',
  '#btnHit { display: none; }',
  '#markerArrow { position: fixed; left: 50%; top: 22%; transform: translateX(-50%); z-index: 9; display: none; pointer-events: none; text-align: center; color: #fff; font-weight: 900; text-shadow: 0 2px 4px #000; }',
  '#markerArrow .arr { font-size: 34px; color: #35e0ff; display: inline-block; }',
  '#markerArrow .lbl { font-size: 13px; }',
  '#bossBar { position: fixed; left: 50%; top: calc(max(10px, env(safe-area-inset-top)) + 44px); transform: translateX(-50%); width: min(60vw, 360px); z-index: 9; display: none; color: #fff; font-weight: 800; font-size: 12px; text-align: center; text-shadow: 0 1px 3px #000; }',
  '#bossBar .hits { display: flex; gap: 6px; justify-content: center; margin-top: 3px; }',
  '#bossBar .hits i { width: 26px; height: 10px; border-radius: 5px; background: rgba(255,255,255,.25); border: 1px solid #fff; }',
  '#bossBar .hits i.on { background: #ff4a4a; }',
  '#switchState { position: fixed; left: 50%; bottom: 22%; transform: translateX(-50%); z-index: 9; display: none; color: #fff; font-weight: 800; font-size: 14px; background: rgba(0,0,0,.45); padding: 4px 10px; border-radius: 10px; pointer-events: none; }',
  '#fadeBlack { position: fixed; inset: 0; z-index: 50; background: #000; opacity: 0; pointer-events: none; transition: opacity .45s; }',
  '#exitHint { position: fixed; left: 50%; bottom: 24%; transform: translateX(-50%); z-index: 9; display: none; color: #fff; font-weight: 800; font-size: 14px; background: rgba(0,0,0,.45); padding: 4px 10px; border-radius: 10px; pointer-events: none; }',
  '#diveBlur { position: fixed; inset: 0; z-index: 8; pointer-events: none; opacity: 0; backdrop-filter: blur(6px); background: rgba(20,80,140,.25); transition: opacity .4s; }',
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
  const bossBar = mk('bossBar', 'CHRISTINE<div class="hits"><i></i><i></i><i></i></div>');
  const switchState = mk('switchState');
  mk('diveBlur'); mk('fadeBlack'); const exitHint = mk('exitHint', 'Walk out the front door to go to the pool');
  const levelEnd = mk('levelEnd', '<div class="box"><h2>LEVEL 1 COMPLETE</h2><p>Shelly swims into the portal.</p><p>He comes out in the woods south of Four Hands\' cabin, at the portal tree.</p><p class="soft" style="opacity:.7;font-size:13px">Level 2 starts here (coming next).</p><button id="btnEndReplay">Replay Level 1</button><a href="?mode=sandbox">Sandbox</a></div>');
  $('btnEndReplay').addEventListener('click', () => location.reload());
  const hitBtn = $('btnAttack');
  if (hitBtn) hitBtn.textContent = 'HIT';

  const B = {
    active: false, stage: 'off', hasScuba: false, houseDone: false, inCavern: false, depth: 0,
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
      // scuba pickup at the clubhouse
      scubaProp = sc.scene; keepLod0(scubaProp);
      const sb = new THREE.Box3().setFromObject(scubaProp); const sc0 = sb.getCenter(new THREE.Vector3());
      scubaProp.position.set(PLACES.scuba.x - sc0.x, 0.6 - sb.min.y, PLACES.scuba.z - sc0.z);
      scene.add(scubaProp);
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
    objective('See what Frank and Gavin are doing. Walk out the front door to go to the pool.');
    setMarker(null);
    await fadeTo(0);
  }
  let savedInteriorLook = { fog: null, bg: null };
  async function goOutside() {
    if (!B.inInterior || B.leavingInterior) return;
    B.leavingInterior = true;
    await fadeTo(1);
    B.inInterior = false;
    interior.visible = false;
    for (const l of interiorLights) l.visible = false;
    scene.fog = savedInteriorLook.fog; scene.background = savedInteriorLook.bg;
    setSurfaceVisible(true);
    const o = outsideSpot || { x: PLACES.parentsHouse.x + 9, z: PLACES.parentsHouse.z + 4, yaw: 0 };
    hero.place(o.x, o.z, o.yaw);
    B.stage = 'pool';
    objective(B.hasScuba ? "Jump into your parents' pool and dive down." : "Jump into your parents' pool.");
    setMarker(PLACES.parentsPool, "Parents' pool");
    exitHint.style.display = 'none';
    document.body.classList.remove('interior');
    B.leavingInterior = false;
    await fadeTo(0);
  }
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
    if (!exitArmed && dDoor > 2.2) exitArmed = true;   // don't leave until he has walked away from the door area
    exitHint.style.display = dDoor < 2.4 ? 'block' : 'none';
    if (exitArmed && dDoor < 1.1) goOutside();
  }
  function interiorCamera() {
    const yaw = A.getCamYaw();
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const p = new T.Vector3(hero.x - fx * 3.4, 2.35, hero.z - fz * 3.4);
    // keep the camera inside the walkable rooms (a little margin), so it does not go through walls
    const lx = p.x - IO.x, lz = p.z - IO.z;
    if (!inWalk(lx, lz)) {
      for (let k = 0.9; k >= 0.15; k -= 0.1) {
        const q = new T.Vector3(hero.x - fx * 3.4 * k, 2.35, hero.z - fz * 3.4 * k);
        if (inWalk(q.x - IO.x, q.z - IO.z)) { p.copy(q); break; }
        if (k < 0.2) p.set(hero.x, 2.5, hero.z + 0.01);
      }
    }
    p.y = Math.min(p.y, 2.5);
    camera.position.copy(p);
    camera.lookAt(hero.x + fx * 1.2, 1.2, hero.z + fz * 1.2);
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

  // ---------- tentacle attack warning ----------
  const warnRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.2, 28), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }));
  warnRing.rotation.x = -Math.PI / 2; warnRing.visible = false; cavern.add(warnRing);

  // ---------- flow ----------
  const savedFog = { fog: scene.fog, bg: scene.background };
  const UW_FOG = new THREE.FogExp2(0x063a52, 0.035);
  const hidden = [];
  function setSurfaceVisible(v) {
    if (!v) { hidden.length = 0; for (const o of scene.children) { if (o !== cavern && o !== interior && o !== hero.group && !interiorLights.includes(o) && o.visible && o !== camera && !o.isLight) { hidden.push(o); o.visible = false; } } }
    else { for (const o of hidden) o.visible = true; hidden.length = 0; hero.group.visible = true; }
  }

  function begin() {
    if (B.active) return;
    B.active = true; game.part = 'B';
    $('partDone').classList.remove('show');
    loadAssets();
    B.stage = 'clubhouse';
    objective('Go to the clubhouse and steal the scuba gear.');
    setMarker(PLACES.scuba, 'Clubhouse: scuba gear');
    checkpoint('partb_start', { stage: 'clubhouse', x: hero.x, z: hero.z });
    say('shelly_cp_comfortable');
  }

  function giveScuba() {
    if (B.hasScuba) return;
    B.hasScuba = true; hero.setScuba(true);
    if (scubaProp) scubaProp.visible = false;
    if (B.wornTank) B.wornTank.visible = true;
    say('shelly_cp_backpack');
    toast('SCUBA GEAR STOLEN', 1600);
    B.stage = 'house';
    objective("Go to your parents' house.");
    setMarker(PLACES.parentsHouse, "Parents' house");
    checkpoint('scuba', { stage: 'house', x: hero.x, z: hero.z, scuba: true });
  }

  async function enterHouse() {
    if (B.houseDone || B.inInterior) return;
    B.houseDone = true;
    checkpoint('house', { stage: 'house', x: hero.x, z: hero.z, scuba: B.hasScuba });
    document.body.classList.add('interior');
    await goInside();
    const played = await trigger('level1_egg_roll', { house: '20104 Napa Loop', interior: 'models/l1/napa_loop_20104_interior_web.glb', note: 'Frank eats an egg roll; hook only' });
    if (!played) { say('frank_m2_getting_hungry'); setTimeout(() => say('shelly_m2_youre_eating'), 3200); }
  }

  function deckSpot() {
    // a spot on the pool deck beside the parents' pool
    const p = PLACES.parentsPool; return { x: p.x + 4.6, z: p.z + 1.2 };
  }
  function nogearGag() {
    B.gagCount++;
    B.gagT = 3.2;
    document.body.classList.add('gag');
    $('diveBlur').style.opacity = '1';
    say(['gavin_m2_nogear_01', 'gavin_m2_nogear_02', 'gavin_m2_nogear_03'][Math.min(2, B.gagCount - 1)]);
  }
  function endGag() {
    B.gagT = 0; $('diveBlur').style.opacity = '0';
    const d = deckSpot(); hero.place(d.x, d.z, Math.atan2(PLACES.parentsPool.x - d.x, PLACES.parentsPool.z - d.z));
    hero.depth = 0; hero.swimming = false;
    say('shelly_m2_nogear_tank');
    if (!B.hasScuba) { setMarker(PLACES.scuba, 'Clubhouse: scuba gear'); objective('Get scuba gear at the clubhouse.'); }
  }

  async function enterCavern(depth = 1.5) {
    await loadAssets();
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
  let atkT = 3.5, atkPhase = 'wait', atkKind = 'swipe', stunT = 0, suctionT = 0, rechargeT = 0, lineT = 6, lineI = 1;
  let defeatT = 0;
  const bossHome = new THREE.Vector3(0, CAVERN_OFFSET.y - 55.5, -3);
  function hurtShelly(amount, cause) {
    if (!B.inCavern || life.dead || B.invuln > 0 || B.bossDefeated) return;   // only Christine, only in this pool
    B.health = Math.max(0, B.health - amount * life.damageScale());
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
    if (B.bossHits >= 3) {
      defeatT = 4.5;
      say('christine_m2_defeat', 4);
      checkpoint('drain_3', { stage: 'defeat', hits: 3 });
    } else {
      toast('DRAIN ON! Christine is stunned (' + B.bossHits + '/3)', 1800);
      checkpoint('drain_' + B.bossHits, { stage: 'cavern', hits: B.bossHits });
      say('christine_m2_boss_0' + (B.bossHits === 1 ? 5 : 7));
    }
    paintHits();
    return true;
  }
  function paintHits() { bossBar.querySelectorAll('.hits i').forEach((e, i) => e.classList.toggle('on', i < B.bossHits)); }
  hitBtn && hitBtn.addEventListener('click', () => pressSwitch());

  function respawn(cp) {
    B.health = 100; B.invuln = 2;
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
      if (B.gagT <= 0) endGag();
      return;
    }
    // scuba pickup
    if (!B.hasScuba && scubaProp && Math.hypot(hero.x - PLACES.scuba.x, hero.z - PLACES.scuba.z) < 2.6) giveScuba();
    // enter-house trigger (after the gear, or anyway once near the house)
    if (!B.houseDone && Math.hypot(hero.x - PLACES.parentsHouse.x, hero.z - PLACES.parentsHouse.z) < 13) enterHouse();
    // parents' pool
    if (hero.swimming && isInParentsPool()) {
      if (!B.hasScuba) { if (B.gagT <= 0) nogearGag(); }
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
    if (lineT <= 0 && defeatT <= 0) { lineI = lineI % 8 + 1; say('christine_m2_boss_0' + lineI); lineT = 11; }

    // defeat sequence: pulled into the drain
    if (defeatT > 0) {
      defeatT -= dt;
      christine.position.lerp(new THREE.Vector3(B.suckPoint.x, B.suckPoint.y + 0.3, B.suckPoint.z), Math.min(1, dt * 1.2));
      christine.rotation.y += dt * 6; christine.scale.multiplyScalar(Math.max(0.9, 1 - dt * 0.25));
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
      if (d > 5) { const sp = (life.easy ? 0.8 : 1.2) * dt; christine.position.x += dx / d * sp; christine.position.z += dz / d * sp; }
      christine.position.y += ((CAVERN_OFFSET.y - 55.5) - christine.position.y) * Math.min(1, dt);
      christine.rotation.y = Math.atan2(hero.x - christine.position.x, hero.z - christine.position.z);
      const cr = Math.hypot(christine.position.x, christine.position.z); if (cr > 9) { christine.position.x *= 9 / cr; christine.position.z *= 9 / cr; }
      // attacks
      const reach = atkKind === 'grab' ? 4.5 : 5.5;
      if (atkPhase === 'wait') {
        atkT -= dt;
        if (atkT <= 0 && B.depth > 36) { atkPhase = 'warn'; atkT = life.easy ? 1.8 : 1.3; atkKind = Math.random() < 0.4 ? 'grab' : 'swipe'; warnRing.visible = true; if (atkKind === 'grab') say('christine_m2_boss_08'); }
        else if (atkT <= 0) atkT = 1;
      } else if (atkPhase === 'warn') {
        atkT -= dt;
        warnRing.position.set(christine.position.x, christine.position.y - 2.5, christine.position.z);
        warnRing.material.opacity = 0.35 + 0.35 * Math.sin(time * 14);
        for (const t of tentacles) t.rotation.x = -0.6 * (1 - Math.max(0, atkT) / 1.3);
        if (atkT <= 0) {
          atkPhase = 'wait'; atkT = life.easy ? 4.5 : 3.2;
          warnRing.material.opacity = 0; warnRing.visible = false;
          for (const t of tentacles) t.rotation.x = 0.5;
          const dd = Math.hypot(hero.x - christine.position.x, hero.z - christine.position.z, hy - christine.position.y);
          if (dd < reach) {
            hurtShelly(atkKind === 'grab' ? 24 : 16, atkKind);
            if (atkKind === 'grab') { const l = dd || 1; hero.x += (hero.x - christine.position.x) / l * 3; hero.z += (hero.z - christine.position.z) / l * 3; }
          }
        }
      }
      for (const t of tentacles) t.rotation.z = Math.sin(time * 2 + t.id) * 0.12;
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
    if (!B.marker || B.inCavern || A.getMode() !== 'foot') { arrow.style.display = 'none'; return; }
    const dx = B.marker.x - hero.x, dz = B.marker.z - hero.z, dist = Math.hypot(dx, dz);
    arrow.style.display = 'block';
    const cam = A.getCamYaw();
    const ang = Math.atan2(dx, dz) - cam;   // relative to camera forward
    arrow.querySelector('.arr').style.transform = 'rotate(' + (-ang + Math.PI / 2) + 'rad)';
    arrow.querySelector('.lbl').textContent = B.marker.label + ' - ' + Math.round(dist) + ' m';
  }

  let clock = 0;
  function update(dt) {
    if (!B.active || life.dead || B.ended) { if (B.active) updateArrow(); return; }
    clock += dt;
    if (A.getMode() !== 'foot') return;
    if (B.inCavern) updateCavern(dt, clock); else if (B.inInterior) updateInterior(dt); else if (B.loaded || true) updateSurface(dt);
    updateArrow();
  }

  // ---------- debug jumps for each stage ----------
  const stages = {
    async foot() { begin(); },
    async clubhouse() { begin(); await loadAssets(); hero.place(PLACES.scuba.x + 6, PLACES.scuba.z + 6, 0); },
    async scuba() { begin(); await loadAssets(); hero.place(PLACES.scuba.x + 6, PLACES.scuba.z + 6, 0); giveScuba(); },
    async house() { begin(); await loadAssets(); giveScuba(); hero.place(PLACES.parentsHouse.x + 9, PLACES.parentsHouse.z + 4, 0); },
    async interior() { begin(); await loadAssets(); giveScuba(); hero.place(PLACES.parentsHouse.x + 9, PLACES.parentsHouse.z + 4, 0); await enterHouse(); },
    async pool() { begin(); await loadAssets(); giveScuba(); await enterHouse(); if (B.inInterior) { B.inInterior = false; interior.visible = false; for (const l of interiorLights) l.visible = false; scene.fog = savedInteriorLook.fog; scene.background = savedInteriorLook.bg; setSurfaceVisible(true); document.body.classList.remove('interior'); B.stage = 'pool'; } hero.place(PLACES.parentsPool.x + 4.5, PLACES.parentsPool.z + 1, 0); },
    async nogear() { begin(); await loadAssets(); hero.place(PLACES.parentsPool.x + 4.5, PLACES.parentsPool.z + 1, 0); },
    async cavern() { begin(); await loadAssets(); giveScuba(); B.houseDone = true; await enterCavern(4); },
    async boss() { begin(); await loadAssets(); giveScuba(); B.houseDone = true; await enterCavern(52); },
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
  game.partBHurt = (n) => hurtShelly(n || 20, 'debug');

  return {
    begin, update, cavernCamera, B,
    get inCavern() { return B.inCavern; },
    get inInterior() { return !!B.inInterior; },
    interiorCamera,
    get blocked() { return life.dead || B.ended || B.gagT > 0; },
    mapMarkers() { return B.marker && !B.inCavern && !B.inInterior ? [B.marker] : []; },
  };
}
