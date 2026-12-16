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
import { Character } from './character.js';
import { Particles, Debris, setDebrisGround } from './effects.js';
import { Sfx, Shake } from './fx.js';
import { makeSay } from './lines.js';
import { makeBox, circleVsObb } from './collision.js';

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
  'body.level2 #hint, body.level2 #titleCard, body.level2 #objective, body.level2 #objBtn, body.level2 #objPanel, body.level2 #btnPick, body.level2 #btnAttack, body.level2 #divePad, body.level2 #air, body.level2 #gearIcon, body.level2 #weaponName, body.level2 #armorPips, body.level2 #btnReset, body.level2 .modeLinks { display: none !important; }',
  'body.level2.foot #phealth { display: flex; }',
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
  if (t && t.h) { const h = sample(t.h, x, z); if (h !== null) return (lastGround = h); }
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
  const SKY = 0xb7b9c4;   // Maine, dusk
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 45, 300);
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
  let toastTimer = 0;
  const toast = (text, ms = 1300) => { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms); };
  const particles = new Particles(scene), debris = new Debris(scene);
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
    boxes: W.boxes.map((b) => makeBox(b.x, b.z, b.hx, b.hz, b.yaw, b.kind)),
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
  const fourHands = { x: 0, z: 0, yaw: 0, hitT: 9, r: 0.45, group: null, mixer: null };
  const trees = { types: ['spruce', 'fir', 'maple', 'birch'], parts: [], meshes: [], lastX: 1e9, lastZ: 1e9, dirty: true };
  let loaded = 0; const total = 9;
  const tick = (what) => { loaded++; setLoad(0.15 + 0.8 * loaded / total, what); };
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
  scene.add(place(cabinG.scene, W.cabin.position, W.cabin.rotY));
  scene.add(place(shedG.scene, W.cabin.position, W.cabin.rotY));
  { // cabin walls stop people and cars (box from the cabin model's footprint)
    const c = Math.cos(W.cabin.rotY), s = Math.sin(W.cabin.rotY), lx = -0.1, lz = -0.5;
    world.boxes.push(makeBox(W.cabin.position[0] + c * lx + s * lz, W.cabin.position[2] - s * lx + c * lz, 5.0, 2.9, W.cabin.rotY, 'house'));
  }
  const scubaPile = place(scubaG.scene, W.scuba.position, W.scuba.rotY);
  scubaPile.visible = false; scene.add(scubaPile);
  scene.add(hero.group);

  // Four Hands: idling near the spawn, facing Shelly
  {
    const g = fhG.scene;
    const box = new THREE.Box3().setFromObject(g), h = box.max.y - box.min.y;
    if (h < 1.4 || h > 2.4) g.scale.setScalar(1.85 / Math.max(0.01, h));
    const holder = new THREE.Group(); holder.add(g); scene.add(holder);
    fourHands.group = holder;
    fourHands.x = spawn[0] + Math.sin(SPAWN_YAW) * 6 + Math.cos(SPAWN_YAW) * 2.5;
    fourHands.z = spawn[2] + Math.cos(SPAWN_YAW) * 6 - Math.sin(SPAWN_YAW) * 2.5;
    fourHands.yaw = Math.atan2(spawn[0] - fourHands.x, spawn[2] - fourHands.z);
    fourHands.mixer = new THREE.AnimationMixer(g);
    const idle = fhG.animations.find((a) => /idle/i.test(a.name)) || fhG.animations[0];
    if (idle) fourHands.mixer.clipAction(idle).play();
    world.circles.push(fourHands);
  }

  // ---------- trees around the player (one InstancedMesh per tree part) ----------
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
  for (let t = 0; t < trees.types.length; t++) {
    trees.meshes[t] = trees.parts[t].map((pt) => { const im = new THREE.InstancedMesh(pt.geo, pt.mat, TREE_CAP); im.count = 0; im.frustumCulled = false; scene.add(im); return im; });
  }
  const woodsOutline = W.woods.outline;
  const woodsBox = (() => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const P of woodsOutline) for (const [x, z] of P) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return { a, b, c, d }; })();
  const inWoods = (x, z) => x > woodsBox.a && x < woodsBox.b && z > woodsBox.c && z < woodsBox.d && pointInPolys(woodsOutline, x, z);
  const treeCircles = [];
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
      if (counts[ti] >= TREE_CAP || inWoods(x, z)) continue;
      const s = d[i + 4];
      _p.set(x, groundAt(x, z) - 0.1, z); _q.setFromAxisAngle(_Y, d[i + 3]); _s.setScalar(s);
      const base = new THREE.Matrix4().compose(_p, _q, _s);
      trees.parts[ti].forEach((pt, k) => trees.meshes[ti][k].setMatrixAt(counts[ti], _m.multiplyMatrices(base, pt.m)));
      counts[ti]++;
      if (dd < 50 * 50) treeCircles.push({ x, z, r: 0.3 * s + 0.1 });
    }
    for (let t = 0; t < 4; t++) for (const im of trees.meshes[t]) { im.count = counts[t]; im.instanceMatrix.needsUpdate = true; }
    world.circles = [fourHands, ...treeCircles];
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
          keepLod0(g.scene); scene.add(g.scene); tileState.set(t.name, g.scene);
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
  for (const h of W.houses) h.state = null;
  function streamHouses(x, z) {
    for (const h of W.houses) {
      if (h.state || Math.hypot(h.position[0] - x, h.position[2] - z) > LOAD_R) continue;
      h.state = 'loading';
      loader.loadAsync(BASE + h.file).then((g) => { scene.add(place(keepLod0(g.scene), h.position, h.rotY)); camBlockers.push(g.scene); h.state = 'ready'; }).catch((e) => { console.warn('house failed', h.id, e); h.state = null; });
    }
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
    particles.dust(mb.x, y + 0.6, mb.z, 6);
    sfx.crash(0.3);
  }

  // ---------- vehicles: one at each house + Dom's tow truck ----------
  const vehicles = W.cars.map((c) => {
    const car = new Car(L2);
    car.hx = c.dims[0] / 2; car.hz = c.dims[1] / 2; car.r = Math.hypot(car.hx, car.hz);
    car.place(c.position[0], c.position[2], c.rotY);
    car.groundY = c.position[1];
    return { id: c.id, data: c, car, damage: null, state: null, stolen: false, exploded: false, burnT: 0, turret: c.turret ? {} : null, gPitch: 0, gRoll: 0 };
  });
  const _X = new THREE.Vector3(1, 0, 0), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
  function streamCars(x, z) {
    for (const v of vehicles) {
      if (v.state || Math.hypot(v.car.x - x, v.car.z - z) > LOAD_R) continue;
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
        scene.add(group);
        v.damage = new CarDamage(v.car, particles);
        v.damage.attach(body);
        v.car.onCrash = (impact, hit, other, local) => {
          sfx.crash(Math.min(1, impact / 15));
          if (v === cur || impact > 6) shake.add(Math.min(0.8, impact / 20));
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

  function heroToGround() { hero.groundY = groundAt(hero.x, hero.z); hero.group.position.y += hero.groundY; }
  function killHero() { if (deadT >= 0) return; hero.health = 0; hero.dead = true; deadT = 0; $('wasted').classList.add('show'); }
  function respawn() {
    deadT = -1; hero.dead = false; hero.health = 100; $('wasted').classList.remove('show');
    hero.place(spawn[0], spawn[2], SPAWN_YAW); heroToGround(); camYaw = SPAWN_YAW;
  }

  // ---------- minimap ----------
  const mm = $('minimap'), mctx = mm.getContext('2d');
  function drawMinimap() {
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
    { const [a, b] = P(fourHands.x, fourHands.z); g.fillStyle = '#ffe14d'; g.beginPath(); g.arc(a, b, 3 * dpr, 0, Math.PI * 2); g.fill(); }
    g.restore();
    // player arrow (points where Shelly / the car faces)
    const yaw = cur ? cur.car.yaw : hero.yaw, rel = yaw - camYaw;
    g.save(); g.translate(w / 2, h / 2); g.rotate(-rel);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = dpr;
    g.beginPath(); g.moveTo(0, -7 * dpr); g.lineTo(5 * dpr, 6 * dpr); g.lineTo(0, 3 * dpr); g.lineTo(-5 * dpr, 6 * dpr); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  // ---------- first streaming around the spawn ----------
  setLoad(0.92, 'Loading the hills');
  await streamTiles(spawn[0], spawn[2], true);
  streamHouses(spawn[0], spawn[2]); streamCars(spawn[0], spawn[2]);
  rebuildTrees(spawn[0], spawn[2]);
  hero.place(spawn[0], spawn[2], SPAWN_YAW); heroToGround();
  hero.gear.toggle(true);   // he comes out of the tree still in the scuba gear
  setMode('foot');

  // ---------- intro (missions.md, Mission 2 step 1 + voice-lines.md) ----------
  let introT = -1, introStage = 0;
  function startGame() {
    if (started) return;
    started = true; sfx.unlock();
    $('loading').classList.add('done');
    introT = 0;
  }
  function stepIntro(dt) {
    if (introT < 0) return;
    introT += dt;
    if (introStage === 0 && introT > 0.3) { introStage = 1; introT = 0; stepOutT = 1.7; introDur = say('shelly_m3_tree_exit'); }   // he steps out of the portal tree
    else if (introStage === 1 && introT > introDur + 0.3) { introStage = 2; introT = 0; say('shelly_m3_ditch_gear'); hero.gear.toggle(false); scubaPile.visible = true; sfx.crash(0.15); }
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
    if (deadT >= 0) { deadT += dt; if (deadT > 2.6) respawn(); }
    if (mode === 'foot') {
      camYaw -= look * 0.006;
      let mv = forced ? (forced.move || { x: 0, y: 0, len: 0 }) : input.move;
      if (stepOutT > 0 || (started && introStage === 0)) { stepOutT -= dt; mv = { x: 0, y: 0.6, len: 0.6 }; camYaw = SPAWN_YAW; }   // walking out of the tree trunk
      hero.step(dt, deadT >= 0 ? { x: 0, y: 0, len: 0 } : mv, camYaw, world, world.cars, 0);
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
      v.damage.update(dt);
      if (v.damage.wrecked && !v.exploded) { v.burnT += dt; if (v.burnT >= CONFIG.EXPLODE_DELAY) explode(v); }
    }
    stepShots(dt);
    // Four Hands: idle, with a short flinch when hit
    if (fourHands.mixer) {
      fourHands.mixer.update(dt);
      fourHands.hitT += dt;
      const k = fourHands.hitT < 0.6 ? Math.sin(fourHands.hitT / 0.6 * Math.PI) : 0;
      const g = fourHands.group;
      g.position.set(fourHands.x, groundAt(fourHands.x, fourHands.z), fourHands.z);
      g.rotation.set(-0.35 * k, fourHands.yaw, 0.2 * k, 'YXZ');
    }
    particles.update(dt); debris.update(dt); explosions.update(dt); shake.update(dt);
    // streaming (every half second)
    streamT += dt;
    if (streamT > 0.5) {
      streamT = 0;
      streamTiles(px, pz, false); streamHouses(px, pz); streamCars(px, pz);
      if (trees.dirty || Math.hypot(px - trees.lastX, pz - trees.lastZ) > 22) rebuildTrees(px, pz);
    }
  }
  function updateCamera(dt) {
    if (camOverride) { camera.position.set(camOverride[0], camOverride[1], camOverride[2]); camera.lookAt(camOverride[3], camOverride[4], camOverride[5]); return; }
    let tx, ty, tz, dist, height;
    if (mode === 'car') { const c = cur.car; tx = c.x; tz = c.z; ty = c.groundY + 1.2; dist = cur.turret ? 9.5 : 8; height = cur.turret ? 3.8 : 3.2; }
    else { tx = hero.x; tz = hero.z; ty = (hero.groundY || 0) + 1.5; dist = 5.6; height = 1.4; }
    // keep the camera out of the big trees, the cabin and the houses: pull it in when something is in the way
    _rd.set(-Math.sin(camYaw) * dist, height + ty - ty, -Math.cos(camYaw) * dist); const full = _rd.length(); _rd.normalize();
    camRay.set(_ro.set(tx, ty, tz), _rd); camRay.far = full;
    const hit = camRay.intersectObjects(camBlockers, true)[0];
    if (hit) { const f = Math.max(1.2, hit.distance - 0.35) / full; dist *= f; height *= f; }
    const cx = tx - Math.sin(camYaw) * dist, cz = tz - Math.cos(camYaw) * dist;
    const cy = Math.max(ty + height, groundAt(cx, cz) + 1.0);
    const k = camInit ? 1 - Math.exp(-10 * dt) : 1; camInit = true;
    camPos.set(camPos.x + (cx - camPos.x) * k, camPos.y + (cy - camPos.y) * k, camPos.z + (cz - camPos.z) * k);
    camLook.set(tx, ty, tz);
    shake.offset(shakeOff);
    camera.position.copy(camPos).add(shakeOff);
    camera.lookAt(camLook);
  }
  const speedEl = $('speedNum'), healthEl = $('healthFill'), pHealthEl = $('pHealthFill'), actionEl = $('btnAction');
  let shownAction = '';
  function hud() {
    const want = deadT >= 0 || !started ? '' : cur ? 'EXIT CAR' : (!hero.swimming && nearestCar()) ? 'ENTER CAR' : '';
    if (want !== shownAction) { shownAction = want; actionEl.textContent = want; actionEl.classList.toggle('show', !!want); }
    if (cur) { speedEl.textContent = Math.round(cur.car.speed * 3.6); healthEl.style.width = Math.round(cur.damage.health) + '%'; }
    if (pHealthEl) pHealthEl.style.width = Math.round(hero.health) + '%';
  }

  let last = performance.now(), frames = 0, fpsT = 0, fps = 0;
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    if (!paused) step(dt);
    updateCamera(dt); hud();
    mmT += dt; if (mmT > 0.1) { mmT = 0; drawMinimap(); }
    renderer.render(scene, camera);
    frames++; fpsT += dt; if (fpsT > 1) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    requestAnimationFrame(frame);
  }
  let paused = false;

  // ---------- debug hooks (testing) ----------
  const game = {
    level: 2, W, world, vehicles, hero, fourHands, mailboxes, hits, renderer, scene, camera,
    get mode() { return mode; }, get cur() { return cur ? cur.id : null; }, get fps() { return fps; },
    get started() { return started; },
    start: startGame,
    state() {
      return { mode, car: cur ? cur.id : null, x: +hero.x.toFixed(2), z: +hero.z.toFixed(2), y: +(hero.groundY || 0).toFixed(2),
        tiles: [...tileState.entries()].filter(([, s]) => s !== 'loading').map(([n]) => n),
        houses: W.houses.filter((h) => h.state === 'ready').length, cars: vehicles.filter((v) => v.state === 'ready').map((v) => v.id),
        stolen: vehicles.filter((v) => v.stolen).map((v) => v.id), trees: trees.meshes.map((l) => l[0] ? l[0].count : 0),
        calls: renderer.info.render.calls, tris: renderer.info.render.triangles, fps: Math.round(fps), hits: { ...hits },
        subtitle: $('subtitle').dataset.key || '', scubaPile: scubaPile.visible, wasted: deadT >= 0 };
    },
    teleport(x, z, yaw = 0) { if (cur) exitCar(); hero.place(x, z, yaw); heroToGround(); camYaw = yaw; camInit = false; streamT = 1; },
    async ready() { const px = hero.x, pz = hero.z; await streamTiles(px, pz, true); streamHouses(px, pz); streamCars(px, pz);
      for (let i = 0; i < 200; i++) { const ok = W.houses.every((h) => h.state !== 'loading') && vehicles.every((v) => v.state !== 'loading'); if (ok) break; await new Promise((r) => setTimeout(r, 100)); }
      rebuildTrees(px, pz); return game.state(); },
    walkTo(id) { const v = vehicles.find((w) => w.id === id); const c = v.car; c._axes(); game.teleport(c.x + c.ax * (c.hx + 1.2), c.z + c.az * (c.hx + 1.2), c.yaw); },
    enter(id) { const v = vehicles.find((w) => w.id === id); if (v && v.state === 'ready') { if (cur) exitCar(); enterCar(v); } return cur ? cur.id : null; },
    action, exit: exitCar,
    fire() { return cur && cur.turret ? fireTurret(cur) : false; },
    // run the game n steps with fixed controls: { gas, brake, steer, fire, move:{x,y,len}, look }
    debugSteps(n, controls = {}, dt = 1 / 30) { forced = { gas: false, brake: false, steer: 0, fire: false, ...controls }; paused = true; for (let i = 0; i < n; i++) step(dt); forced = null; paused = false; updateCamera(1); return game.state(); },
    setCamYaw(y) { camYaw = y; },
    view(v) { camOverride = v; },
    turret() { const v = vehicles.find((w) => w.turret); const T = v.turret; return T && T.yaw ? { yaw: +T.yawA.toFixed(3), pitch: +T.pitchA.toFixed(3), shots: T.shots, target: T.target ? { x: +T.target.x.toFixed(1), z: +T.target.z.toFixed(1) } : null } : null; },
    groundAt,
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
