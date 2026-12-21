import * as THREE from 'three';
import { CONFIG } from './config.js';
import { wastedLineShow, wastedLineHide, deathVoice } from './death.js';
import { Input, NO_INPUT } from './input.js';
import { Character } from './character.js';
import { loadWorld } from './world.js';
import { Pallets } from './pallets.js';
import { Sfx, Shake } from './fx.js';
import { Debris, Particles } from './effects.js';
import { Cages, HouseMarks } from './breakables.js';
import { circleVsObb } from './collision.js';
import { Vehicle, Explosions } from './vehicles.js';
import { Pickups, Props, weaponMesh } from './combat.js';
import { Crowd } from './npcs.js';
import { buildPools, Ripples, buildLakeBottom } from './water.js';
import { ScubaSpots } from './scuba.js';
import { Minimap } from './minimap.js';
import { Flock } from './birds.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- loading screen ----------
const parts = { world: 0, pallet: 0, car: 0 };
const weights = { world: 0.8, pallet: 0.1, car: 0.1 };
function setProgress(name, v, text) {
  parts[name] = v;
  const total = Object.keys(parts).reduce((s, k) => s + parts[k] * weights[k], 0);
  $('barFill').style.width = Math.round(total * 100) + '%';
  if (text) $('loadText').textContent = text + ' ' + Math.round(total * 100) + '%';
}

// Does the line from (x1,z1) to (x2,z2) go into this box? Returns 0..1 (how far along) or 1 if not.
function segmentHitsBox(x1, z1, x2, z2, b) {
  const l1x = (x1 - b.x) * b.ax + (z1 - b.z) * b.az, l1z = (x1 - b.x) * b.bx + (z1 - b.z) * b.bz;
  const l2x = (x2 - b.x) * b.ax + (z2 - b.z) * b.az, l2z = (x2 - b.x) * b.bx + (z2 - b.z) * b.bz;
  let t0 = 0, t1 = 1;
  for (const [p, q, h] of [[l1x, l2x - l1x, b.hx], [l1z, l2z - l1z, b.hz]]) {
    if (Math.abs(q) < 1e-9) { if (p < -h || p > h) return 1; continue; }
    let ta = (-h - p) / q, tb = (h - p) / q; if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return 1;
  }
  return t0;
}

// ---------- where things go in the neighborhood (worked out from the houses) ----------
function layout(world) {
  const S = CONFIG.SPAWN;
  const roadX = (z) => 36.99 + 0.2704 * z;
  const free = (x, z, r = 0.6) => !world.inWater(x, z) && !world.boxes.some((b) => circleVsObb(x, z, r, b)) && !world.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r);
  const houses = world.boxes.filter((b) => b.kind === 'house' && Math.abs(b.x - roadX(b.z)) < 45 && b.z > -110 && b.z < 150)
    .sort((a, b) => Math.hypot(a.x - S.x, a.z - S.z) - Math.hypot(b.x - S.x, b.z - S.z));
  // point in a house's front yard: lx = sideways, out = meters out from the front wall
  const yard = (h, lx, out) => ({ x: h.x + h.bx * (h.hz + out) + h.ax * lx, z: h.z + h.bz * (h.hz + out) + h.az * lx });
  const L = { parked: [], mailbox: [], flamingo: [], trashcan: [], pickups: [], neighbor: [], dog: [], monster: [], critter: [], deer: [], bear: [], scuba: [] };
  // driveways: find the paved strip in front of each house (works for every house style) and park a car on it
  const paved = (x, z) => {
    for (const t of world.pavedTris) {
      const [p, q, r] = t;
      const d1 = (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (z - q[1]), d2 = (x - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (z - r[1]), d3 = (x - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (z - p[1]);
      if (!(((d1 < 0) || (d2 < 0) || (d3 < 0)) && ((d1 > 0) || (d2 > 0) || (d3 > 0)))) return true;
    }
    return false;
  };
  const drivewayLx = (h) => {
    let best = null, run = [];
    for (let lx = -10; lx <= 10.01; lx += 0.5) {
      let cnt = 0;
      for (let o = 1.5; o <= 7; o += 0.5) { const p = yard(h, lx, o); if (paved(p.x, p.z)) cnt++; }
      if (cnt >= 9) run.push(lx); else { if (run.length >= 5 && (!best || run.length > best.length)) best = run; run = []; }
    }
    if (run.length >= 5 && (!best || run.length > best.length)) best = run;
    return best ? (best[0] + best[best.length - 1]) / 2 : null;
  };
  const clearForCar = (x, z) => !world.inWater(x, z) && !world.boxes.some((bx) => circleVsObb(x, z, 1.7, bx)) && !world.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.6)
    && L.parked.every((p) => Math.hypot(p.x - x, p.z - z) > 5.5);
  L.drivewayMisses = 0;
  // take houses in turn from each house style, so every style gets cars in its driveways
  const byStyle = {};
  for (const h of houses) (byStyle[h.variant] ||= []).push(h);
  const styleLists = Object.values(byStyle), order = [];
  for (let k = 0; order.length < houses.length; k++) for (const l of styleLists) if (l[k]) order.push(l[k]);
  for (const h of order) {
    if (L.parked.length >= CONFIG.DRIVEWAY_CARS) break;
    const lx = drivewayLx(h);
    if (lx === null) { L.drivewayMisses++; continue; }
    let placed = false;
    for (const o of [4.2, 5.4, 3.2, 6.4]) {
      const p = yard(h, lx, o);
      if (clearForCar(p.x, p.z)) { L.parked.push({ ...p, yaw: Math.atan2(-h.bx, -h.bz), where: 'driveway' }); placed = true; break; }
    }
  }
  // street curbs: cars parked along the road, pointing along it
  const roadYaw = Math.atan2(0.2704, 1);
  // spread the curb slots along the whole street (take every 3rd slot first, then fill gaps)
  const curbSlots = [];
  { let k = 0; for (let z = -95; z <= 140; z += 17) for (const side of [1, -1]) curbSlots.push({ z, side, k: k++ }); }
  curbSlots.sort((a, b) => (a.k % 3) - (b.k % 3) || a.k - b.k);
  for (const { z, side } of curbSlots) {
    {
      if (L.parked.length >= CONFIG.PARKED_CARS.length - 2) break;
      const x = roadX(z) + side * 4.3;
      if (Math.hypot(x - S.x, z - S.z) < 16) continue;
      if (clearForCar(x, z) && !world.boxes.some((bx) => bx.kind === 'house' && circleVsObb(x, z, 3.2, bx))) L.parked.push({ x, z, yaw: roadYaw + (side > 0 ? 0 : Math.PI), where: 'curb' });
    }
  }
  houses.forEach((h, i) => {
    if (i < CONFIG.PROPS.mailbox) L.mailbox.push({ ...yard(h, -4.6, 9.2), yaw: h.yaw });
    if (i < CONFIG.PROPS.flamingo) L.flamingo.push({ ...yard(h, 3.2 + (i % 3), 4 + (i % 2) * 1.5), yaw: Math.random() * 6 });
    if (i < CONFIG.PROPS.trashcan) L.trashcan.push({ ...yard(h, (i % 2 ? 1 : -1) * (h.hx + 0.7), -2.5), yaw: 0 });
    if (i % 2 === 0) L.dog.push(yard(h, -2.5, 5));
  });
  for (let z = -80; z <= 130; z += 21) for (const side of [-6.3, 6.3]) L.neighbor.push({ x: roadX(z) + side, z });
  // small critters in the yards; big animals at the lake edges
  houses.slice(1, 14).forEach((h, i) => { const p = yard(h, i % 2 ? 6 : -6.5, 7.5); if (free(p.x, p.z, 0.6)) L.critter.push(p); });
  if (!L.critter.length) L.critter.push({ x: S.x + 8, z: S.z + 8 });
  const edges = [];
  for (let z = -150; z <= 200; z += 6) for (let x = roadX(z) - 150; x <= roadX(z) + 150; x += 6) {
    if (world.inWater(x, z)) continue;
    let wet = false; for (let a = 0; a < 6.28; a += 0.785) if (world.inWater(x + Math.cos(a) * 5, z + Math.sin(a) * 5)) { wet = true; break; }
    if (wet && free(x, z, 1)) edges.push({ x, z, d: Math.hypot(x - S.x, z - S.z) });
  }
  edges.sort((a, b) => a.d - b.d);
  for (const e of edges) if (L.deer.length < 3 && L.deer.every((g) => Math.hypot(g.x - e.x, g.z - e.z) > 60)) L.deer.push(e);
  for (const e of edges.slice(8)) if (L.bear.length < 3 && L.deer.every((g) => Math.hypot(g.x - e.x, g.z - e.z) > 25) && L.bear.every((g) => Math.hypot(g.x - e.x, g.z - e.z) > 60)) L.bear.push(e);
  // scuba gear: one near the start, two on the lake shore, two at backyard pools
  { const sx = S.x + Math.cos(S.heading) * 3.3 + Math.sin(S.heading) * 2.2, sz = S.z - Math.sin(S.heading) * 3.3 + Math.cos(S.heading) * 2.2; L.scuba.push({ x: sx, z: sz }); }
  if (edges[0]) L.scuba.push({ x: edges[0].x, z: edges[0].z });
  const far = edges.slice(0, 80).find((e) => edges[0] && Math.hypot(e.x - edges[0].x, e.z - edges[0].z) > 45);
  if (far) L.scuba.push({ x: far.x, z: far.z });
  world.pools.slice().sort((a, b) => Math.hypot(a.x - S.x, a.z - S.z) - Math.hypot(b.x - S.x, b.z - S.z)).slice(0, 2).forEach((p) => {
    const q = new THREE.Vector3(p.lcx + p.hx + 1.3, 0, p.lcz).applyMatrix4(p.M); L.scuba.push({ x: q.x, z: q.z });
  });
  // items: spread through every yard, driveways, the street and the lake shore
  {
    const cand = [];
    houses.forEach((h, i) => {
      const lx = drivewayLx(h);
      const opts = [[-6.5, 7.5], [6.5, 6.5], [-3, 8.5], [4, 9], [0, 7], [7, 3.5], [-7.5, 3], [2, 5.5]];
      for (let k = 0; k < 3; k++) {
        const [ox, oo] = opts[(i * 3 + k) % opts.length];
        if (lx !== null && Math.abs(ox - lx) < 2.2 && oo < 8) continue;   // don't put items where a car is parked
        cand.push(yard(h, ox, oo));
      }
    });
    for (let z = -100; z <= 145; z += 13) for (const side of [-5.6, 5.6]) cand.push({ x: roadX(z) + side, z: z + (side > 0 ? 4 : 0) });
    edges.filter((e, i) => i % 3 === 0).forEach((e) => cand.push({ x: e.x, z: e.z }));
    const okSpot = (p) => free(p.x, p.z, 0.7) && L.parked.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > 3.2) && L.pickups.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 3.5) && Math.hypot(p.x - S.x, p.z - S.z) > 5;
    // a few along the lake shore first, so the shore always has something
    const lakeCand = edges.filter((e, i) => i % 2 === 0);
    let li = 0, lakeN = 0;
    for (const id of CONFIG.PICKUPS.slice(-8)) {
      for (let tries = 0; tries < lakeCand.length && lakeN < 8; tries++) {
        const p = lakeCand[(li++) % lakeCand.length];
        if (okSpot(p)) { L.pickups.push({ id, x: p.x, z: p.z }); lakeN++; break; }
      }
    }
    let ci = 0;
    for (const id of CONFIG.PICKUPS.slice(0, -8)) {
      for (let tries = 0; tries < cand.length; tries++) {
        const p = cand[(ci++) % cand.length];
        if (okSpot(p)) { L.pickups.push({ id, x: p.x, z: p.z }); break; }
      }
    }
  }
  // put the first item right next to the start, so it's easy to find
  if (L.pickups.length) {
    const fx = Math.cos(S.heading), fz = -Math.sin(S.heading);
    for (const [side, fwd] of [[-2, 3.3], [2, 3.3], [-2, -3], [2.5, 0], [-2.5, 0]]) {
      const x = S.x + fx * fwd + Math.cos(S.heading + Math.PI / 2) * side, z = S.z + fz * fwd - Math.sin(S.heading + Math.PI / 2) * side;
      if (free(x, z, 0.6) && L.parked.every((c) => Math.hypot(c.x - x, c.z - z) > 3)) { L.pickups[0].x = x; L.pickups[0].z = z; break; }
    }
  }
  // lake shore: a couple of cars parked near the water
  for (const e of edges) {
    if (L.parked.length >= CONFIG.PARKED_CARS.length) break;
    if (clearForCar(e.x, e.z) && L.parked.filter((p) => p.where === 'lake').length < 2 && L.parked.every((p) => Math.hypot(p.x - e.x, p.z - e.z) > 30)) L.parked.push({ x: e.x, z: e.z, yaw: Math.random() * 6.28, where: 'lake' });
  }
  for (const m of CONFIG.MONSTER_SPOTS) {   // move the spot a bit if it lands in a house or a lake
    let best = m;
    for (let r = 0; r < 30 && !free(best.x, best.z, 1); r += 2) for (let a = 0; a < 6.28; a += 0.5) { const p = { x: m.x + Math.cos(a) * r, z: m.z + Math.sin(a) * r }; if (free(p.x, p.z, 1)) { best = p; break; } }
    L.monster.push(best);
  }
  if (!L.deer.length) L.deer = L.monster.slice();
  if (!L.bear.length) L.bear = L.monster.slice();
  L.raccoon = L.squirrel = L.critter;
  return L;
}

async function main() {
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.localClippingEnabled = true;   // the swimmer is cut off at the water line
  let pixelRatio = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_PIXEL_RATIO);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = false;

  const SKY = 0x9cc6ea;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 90, 380);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6b7a55, 1.55); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6); sun.position.set(-60, 120, 40); scene.add(sun);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 600);
  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  const input = new Input();
  const sfx = new Sfx();
  const shake = new Shake();
  input.onFirstInput = () => { sfx.unlock(); $('hint').classList.add('hide'); };

  // ---------- load everything ----------
  setProgress('world', 0, 'Loading Napa Loop street');
  const hero = new Character(CONFIG);
  const pallets = new Pallets(scene, CONFIG, null);
  const debris = new Debris(scene);
  const particles = new Particles(scene);
  const mine = new Vehicle(CONFIG, particles, CONFIG.PLAYER_CAR);
  const parkedV = CONFIG.PARKED_CARS.map((spec) => new Vehicle(CONFIG, particles, spec));
  const trafficV = CONFIG.TRAFFIC_CARS.map((spec) => new Vehicle(CONFIG, particles, spec));
  const vehicles = [mine, ...parkedV, ...trafficV];
  const [world] = await Promise.all([
    loadWorld(CONFIG, scene, (p) => setProgress('world', p, 'Loading Napa Loop street')),
    pallets.load((p) => setProgress('pallet', p, 'Loading pallet')),
    Promise.all(vehicles.map((v) => v.load(scene))).then(() => hero.load()).then(() => setProgress('car', 1, 'Loading cars')),
  ]);
  scene.add(hero.group);
  setProgress('world', 1, 'Almost ready');
  world.cars = vehicles.map((v) => v.car);

  const spots = layout(world);
  const parkedSpots = spots.parked;
  for (let i = parkedV.length - 1; i >= parkedSpots.length; i--) { scene.remove(parkedV[i].car.group); vehicles.splice(vehicles.indexOf(parkedV[i]), 1); world.cars.splice(world.cars.indexOf(parkedV[i].car), 1); parkedV.splice(i, 1); }
  buildPools(scene, world.pools);
  const minimap = new Minimap(world, $('minimap'));
  buildLakeBottom(scene, world.lakeTris, CONFIG.SPAWN);
  const ripples = new Ripples(scene);
  const cages = new Cages(scene, world, debris);
  const marks = new HouseMarks(scene, debris, particles);
  const explosions = new Explosions(scene, particles, debris);
  const props = new Props(scene, debris, particles, [...spots.mailbox.map((p) => ({ type: 'mailbox', ...p })), ...spots.flamingo.map((p) => ({ type: 'flamingo', ...p })), ...spots.trashcan.map((p) => ({ type: 'trashcan', ...p }))]);
  const pickups = new Pickups(scene, CONFIG);
  const crowd = new Crowd(scene, CONFIG, spots);
  const scubaSpots = new ScubaSpots(scene, spots.scuba);
  const flock = new Flock(scene, CONFIG, CONFIG.SPAWN);
  for (const n of crowd.list) n.onBlood = (x, y, z, k) => particles.bloodBurst(x, y, z, k);

  // ---------- messages ----------
  let toastTimer = 0;
  const toast = (text) => { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1100); };
  const flash = (id, ms) => { const el = $(id); el.classList.add('on'); setTimeout(() => el.classList.remove('on'), ms); };

  // ---------- state ----------
  let mode = 'foot', cur = null, lastCar = mine, dead = false, deadT = 0;
  const vehicleOf = (car) => vehicles.find((v) => v.car === car);
  const playerPos = () => (mode === 'car' && cur ? cur.car : hero);
  const near = (x, z, r) => { const p = playerPos(); return Math.hypot(p.x - x, p.z - z) < r; };

  // crashes (any car)
  for (const v of vehicles) {
    v.car.onCrash = (impact, hit, box, local) => {
      const mineNow = v === cur;
      const power = Math.min(1, impact / 16);
      if (mineNow) { shake.add(0.25 + power * 0.75); if (impact > 7) flash('crashFlash', 120); if (impact > 10) toast('CRASH!'); }
      if (near(v.car.x, v.car.z, 40)) sfx.crash(power);
      v.damage.hit(new THREE.Vector3(local.x, 0.75, local.z), new THREE.Vector3(local.nx, 0, local.nz), impact, (impact - 2.5) * CONFIG.CAR_DAMAGE_PER_HIT);
      const other = box && vehicleOf(box);
      if (v.traffic && !v.stolen) { v.aiStopped = true; v.holdT = 0; }
      if (other && other.traffic && !other.stolen) { other.aiStopped = true; other.holdT = 0; }
      if (other) other.damage.hit(new THREE.Vector3(0, 0.75, 0), new THREE.Vector3(-hit.nx * other.car.ax - hit.nz * other.car.az, 0, -hit.nx * other.car.bx - hit.nz * other.car.bz), impact, (impact - 2.5) * CONFIG.CAR_DAMAGE_PER_HIT * 0.8);
      if (box && (box.kind === 'house' || box.kind === 'clubhouse') && impact >= CONFIG.HOUSE_MARK_SPEED) marks.add(box, hit, v.car, impact, sfx);
    };
    v.car.onSmashCage = (box) => {
      if (!cages.smash(box, v.car, sfx)) return false;
      if (v === cur) { shake.add(0.4); toast('SMASH!'); }
      v.damage.hit(new THREE.Vector3(0, 0.9, v.car.hz), new THREE.Vector3(0, 0, -1), 5, 4);
      return true;
    };
    v.car.onSplash = () => { if (v === cur) { sfx.splash(); toast('SPLASH!'); } };
    v.damage.onWrecked = () => { v.car.engineOff = true; if (near(v.car.x, v.car.z, 40)) sfx.fire(); if (v === cur) { shake.add(0.8); toast('ON FIRE! GET OUT!'); } };
  }
  pallets.onBreak = () => { shake.add(0.35); sfx.woodBreak(); toast('SMASH!'); };

  // ---------- swimming ----------
  hero.onWater = (inWater, x, z, y) => {
    sfx.splash(); particles.dust(x, y + 0.2, z, 8);
    ripples.spawn(x, y, z, 1.3); setTimeout(() => ripples.spawn(x, y, z, 0.9), 140);
    if (inWater) { toast('SWIMMING!'); shake.add(0.1); }
  };
  let rippleT = 0, noFightT = 0;


  // ---------- slow traffic driving up and down the street (can be stopped and stolen) ----------
  const roadXc = (z) => 36.99 + 0.2704 * z;
  const TRAFFIC_Z0 = -85, TRAFFIC_Z1 = 135;
  trafficV.forEach((v, i) => {
    v.traffic = true; v.lane = i % 2 ? 1 : -1; v.dir = i % 2 ? 1 : -1; v.aiStopped = false; v.holdT = 0;
    v.z0 = TRAFFIC_Z0 + (i >> 1) * 50;
  });
  function placeTraffic(v) {
    // cars going north start from the south end, cars going south start from the north end
    const zz = v.dir > 0 ? v.z0 : TRAFFIC_Z1 - (v.z0 - TRAFFIC_Z0);
    v.place(roadXc(zz) + v.lane * 2.3, zz, Math.atan2(0.2704 * v.lane, v.lane));
    v.aiStopped = false; v.holdT = 0;
  }
  const trafficInput = { gas: false, brake: false, steer: 0, left: false, right: false };
  function driveTraffic(v, dt) {
    const c = v.car;
    if (v === cur || v.stolen || v.exploded || v.sunk) return;
    if (v.aiStopped) {
      v.holdT += dt;
      c.vx *= 0.9; c.vz *= 0.9;
      if (v.holdT > 25) { v.aiStopped = false; v.holdT = 0; }   // nobody took it: drive on
      return;
    }
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    // reached the end of the street: turn around
    if ((v.dir > 0 && c.z > TRAFFIC_Z1) || (v.dir < 0 && c.z < TRAFFIC_Z0)) { v.dir *= -1; v.lane *= -1; c.yaw += Math.PI; c.vx = c.vz = 0; return; }
    // stay in the lane: steer toward a point ahead on the lane line
    const tz = c.z + v.dir * 9, tx = roadXc(tz) + v.lane * 2.3;
    const want = Math.atan2(tx - c.x, tz - c.z);
    let d = want - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    let stop = false;
    // something in front? the player on foot, or another car
    if (mode === 'foot' && !dead) { const dx = hero.x - c.x, dz = hero.z - c.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > 0 && along < 9 && side < 2.2) stop = true; }
    for (const o of vehicles) { if (o === v || o.sunk) continue; const dx = o.car.x - c.x, dz = o.car.z - c.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > 0 && along < 9 && side < 1.6) stop = true; }   // only cars in its own lane (parked curb cars don't count)
    const target = stop ? 0 : CONFIG.TRAFFIC_SPEED;
    trafficInput.steer = Math.max(-1, Math.min(1, d * 2.2));
    trafficInput.gas = c.speed < target && !stop; trafficInput.brake = stop || c.speed > target + 1;
    c.step(dt, trafficInput, world);
    if (stop && mode === 'foot' && c.speed < 1.2) { v.aiStopped = true; v.holdT = 0; }
  }

  // ---------- player getting hurt / dying ----------
  hero.onHurt = (amount) => { flash('hurtFlash', 150); sfx.hurt(); shake.add(0.2); if (hero.health <= 0) die(); };
  const playerCtx = {
    get x() { return playerPos().x; }, get z() { return playerPos().z; }, get swimming() { return mode === 'foot' && hero.swimming; },
    get onFoot() { return mode === 'foot'; }, get dead() { return dead; },
    hurt(dmg, fx, fz, push, who) { if (mode !== 'foot' || dead || hero.swimming) return; if (who && who.spec.build === 'dog') sfx.bite(); hero.hurt(dmg, fx, fz, push); },
  };
  function die() {
    if (dead) return;
    dead = true; deadT = 0; hero.dead = true; hero.health = 0;
    if (mode === 'car' && cur) { hero.place(cur.car.x + cur.car.ax * 2, cur.car.z + cur.car.az * 2, cur.car.yaw); mode = 'foot'; setMode('foot'); }
    hero.group.visible = true;
    setTimeout(() => { if (dead) { document.body.classList.add('dead'); $('wasted').classList.add('show'); wastedLineShow(); } }, 1300);
    game.deaths++;
  }

  // ---------- explosions ----------
  function explode(v) {
    const x = v.car.x, z = v.car.z, R = CONFIG.BLAST_RADIUS, R2 = R * 1.6;
    explosions.boom(x, z);
    const p = playerPos(), pd = Math.hypot(p.x - x, p.z - z);
    if (pd < 60) { shake.add(Math.max(0.3, 1 - pd / 60)); sfx.boom(Math.max(0.3, 1 - pd / 80)); }
    if (pd < 35) { flash('boomFlash', 160); hemi.intensity = 4; setTimeout(() => (hemi.intensity = 1.55), 140); }
    v.car.vx *= 0.2; v.car.vz *= 0.2;
    game.explosions++;
    // the player
    if (mode === 'car' && cur === v) die();
    else if (mode === 'foot' && hero.swimming) { /* swimmers are safe from blasts for now */ }
    else if (mode === 'foot' && Math.hypot(hero.x - x, hero.z - z) < R) die();
    else if (mode === 'foot' && Math.hypot(hero.x - x, hero.z - z) < R2) hero.hurt(40, x, z, 10);
    // people, animals, monsters
    for (const n of crowd.list) { if (!n.active || n.dead) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < R2) { if (n.hit(30 + 220 * (1 - d / R2), x, z, 14, 7)) crowd.kills++; } }
    // other cars (can set off a chain!)
    for (const o of vehicles) { if (o === v || o.exploded) continue; const d = Math.hypot(o.car.x - x, o.car.z - z); if (d < R2) { const dx = (o.car.x - x) / (d || 1), dz = (o.car.z - z) / (d || 1); o.car.vx += dx * 6; o.car.vz += dz * 6; o.damage.hit(new THREE.Vector3(0, 0.8, 0), new THREE.Vector3(-dx * o.car.ax - dz * o.car.az, 0, -dx * o.car.bx - dz * o.car.bz), 14, 70 * (1 - d / R2) + 15); } }
    for (const b of flock.list) if (b.active && !b.dead && Math.hypot(b.x - x, b.z - z) < R2 && b.y < 6) { if (b.hit(200, particles)) flock.kills++; }
    // pallets, props, cages, houses
    for (const it of pallets.items) if (!it.broken && Math.hypot(it.x - x, it.z - z) < R2) pallets._break(it, { vx: (it.x - x) * 2, vz: (it.z - z) * 2, speed: 8 });
    for (const pr of props.near(x, z, R2)) props.smash(pr, x, z, 9);
    for (const cg of cages.list) if (!cg.broken && circleVsObb(x, z, R, cg.box)) cages.smash(cg.box, { x, z, vx: 0, vz: 0 }, null);
    for (const b of world.boxes) if (b.kind === 'house' && circleVsObb(x, z, R * 0.8, b)) { const h = circleVsObb(x, z, R * 0.8, b); marks.add(b, { nx: -h.nx, nz: -h.nz }, { x, z, hx: 0.5, hz: 0.5, ax: 1, az: 0, bx: 0, bz: 1 }, 18, null); }
  }

  // ---------- on foot / in a car ----------
  function setMode(m) {
    mode = m; input.mode = m;
    document.body.classList.toggle('foot', m === 'foot');
    document.body.classList.toggle('car', m === 'car');
    hero.group.visible = m === 'foot';
    if (m === 'foot') input.clearDriving();
    game.mode = m;
  }
  function spotIsFree(x, z) {
    if (world.inWater(x, z)) return false;
    for (const b of world.boxes) if (!b.disabled && circleVsObb(x, z, 0.4, b)) return false;
    for (const c of world.cars) if (circleVsObb(x, z, 0.4, c)) return false;
    return true;
  }
  function exitCar() {
    const car = cur ? cur.car : mine.car;
    car._axes();
    const spots2 = [[car.hx + 0.7, 0.4], [-(car.hx + 0.7), 0.4], [0, -(car.hz + 0.9)], [0, car.hz + 0.9]];
    let px = car.x + car.ax * spots2[0][0] + car.bx * spots2[0][1], pz = car.z + car.az * spots2[0][0] + car.bz * spots2[0][1];
    for (const [lx, lz] of spots2) {
      const x = car.x + car.ax * lx + car.bx * lz, z = car.z + car.az * lx + car.bz * lz;
      if (spotIsFree(x, z)) { px = x; pz = z; break; }
    }
    hero.place(px, pz, car.yaw);
    camYaw = car.yaw;
    cur = null;
    setMode('foot');
  }
  const nearestCar = () => {
    let best = null, bd = CONFIG.ENTER_CAR_DISTANCE + 1.2;
    for (const v of vehicles) { if (v.exploded || v.sunk) continue; const d = Math.hypot(hero.x - v.car.x, hero.z - v.car.z) - v.car.hx * 0.5; if (d < bd) { bd = d; best = v; } }
    return best;
  };
  function enterCar(v) { cur = v; lastCar = v; setMode('car'); camYaw = v.car.yaw; if (v !== mine && !v.stolen) { v.stolen = true; toast('CAR STOLEN!'); } }
  function action() {
    if (dead) return;
    if (mode === 'car') exitCar();
    else { const v = nearestCar(); if (v) enterCar(v); }
  }
  input.onAction = action;
  $('btnAction').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.unlock(); action(); });

  // ---------- grabbing things and fighting ----------
  // PICK UP: the closest of a lying item, scuba gear, or a fallen body (TAKE PART)
  function takeBirdPart(b) {
    if (!hero.addArmor(b.armorColor)) { toast('ARMOR FULL (3)'); return; }
    b.taken = true; particles.bloodBurst(b.x, 0.4, b.z, 8); sfx.hit(0.5);
    toast('FEATHER ARMOR ' + hero.armor + '/' + CONFIG.ARMOR_MAX); game.parts++;
  }
  function takePart(n) {
    const d = n.spec.drop || {};
    if (d.armor !== undefined) {
      if (!hero.addArmor(d.armor)) { toast('ARMOR FULL (3)'); return; }
      toast('PELT ARMOR ' + hero.armor + '/' + CONFIG.ARMOR_MAX);
    } else {
      const id = d.weapons[Math.floor(Math.random() * d.weapons.length)], spec = CONFIG.WEAPONS[id];
      if (hero.weapon) dropHeld();
      hero.hold(spec, weaponMesh(spec)); hero.weaponId = id; toast(spec.name.toUpperCase());
    }
    n.taken = true; n.stump.visible = true; particles.bloodBurst(n.x, 0.5, n.z, 14); sfx.hit(0.7); shake.add(0.1); game.parts++;
  }
  function equipScuba(it) { scubaSpots.take(it); hero.setScuba(true); toast('SCUBA GEAR ON!'); sfx.hit(0.3); }
  function takeOffScuba() {
    hero.setScuba(false);
    const fl = hero.swimming ? world.floorAt(hero.x, hero.z) : null;
    scubaSpots.drop(hero.x + (hero.swimming ? 0 : Math.sin(hero.yaw) * 0.8), hero.z + (hero.swimming ? 0 : Math.cos(hero.yaw) * 0.8), fl);
    toast('GEAR OFF');
  }
  function pickOrDrop() {
    if (dead || mode !== 'foot') return;
    const it = pickups.nearest(hero.x, hero.z), sg = scubaSpots.nearest(hero.x, hero.z, 1.8), body = hero.swimming ? null : crowd.nearestBody(hero.x, hero.z), bb = hero.swimming ? null : flock.nearestBody(hero.x, hero.z);
    const dist = (o) => Math.hypot(o.x - hero.x, o.z - hero.z) - (o === body ? 1.0 : 0);   // a fresh body beats a dropped item lying next to it
    const cands = [[it, 'item'], [sg && !hero.scuba ? sg : null, 'gear'], [body, 'body'], [bb, 'bird']].filter((c) => c[0]).sort((a, b) => dist(a[0]) - dist(b[0]));
    if (cands.length) {
      const [o, kind] = cands[0];
      if (kind === 'gear') return equipScuba(o);
      if (kind === 'body') return takePart(o);
      if (kind === 'bird') return takeBirdPart(o);
      if (hero.weapon) dropHeld();
      pickups.take(o);
      if (o.spec.health) {   // soda / first-aid kit
        hero.health = Math.min(CONFIG.PLAYER_HEALTH, hero.health + o.spec.heal);
        toast(o.spec.name.toUpperCase() + ' +' + o.spec.heal);
      } else { hero.hold(o.spec, o.mesh); hero.weaponId = o.id; hero.uses = o.spec.uses || 0; toast(o.spec.name.toUpperCase()); }
    } else if (hero.weapon) dropHeld();
    else if (hero.scuba) takeOffScuba();
  }
  function dropHeld() {
    const mesh = hero.weaponMesh, id = hero.weaponId;
    hero.hold(null, null); hero.weaponId = null;
    if (mesh) { const a = hero.yaw + 1.2; pickups.drop(id, hero.x + Math.sin(a) * 0.7, hero.z + Math.cos(a) * 0.7, mesh); }
  }
  input.onPick = pickOrDrop;
  $('btnPick').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.unlock(); pickOrDrop(); });

  hero.onSwingHit = (weapon) => {
    const w = weapon || CONFIG.WEAPONS.fists;
    const fx = Math.sin(hero.yaw), fz = Math.cos(hero.yaw);
    const px = hero.x + fx * w.reach * 0.65, pz = hero.z + fz * w.reach * 0.65;
    let hitSomething = false;
    for (const n of crowd.list) {
      if (!n.active || n.dead) continue;
      const dx = n.x - hero.x, dz = n.z - hero.z, d = Math.hypot(dx, dz);
      if (d < w.reach + n.r && (dx * fx + dz * fz) / (d || 1) > (w.arc ?? 0.25)) {
        hitSomething = true;
        if (n.hit(w.damage, hero.x, hero.z, w.knock, 0.5)) { crowd.kills++; toast('KO!'); }
        particles.dust(n.x, 1.0, n.z, 4);
      }
    }
    for (const b of flock.hittable(hero.x, hero.z, w.reach)) {
      const dx = b.x - hero.x, dz = b.z - hero.z, d = Math.hypot(dx, dz);
      if (d < 0.9 || (dx * fx + dz * fz) / (d || 1) > (w.arc ?? 0.25) - 0.2) { hitSomething = true; if (b.hit(w.damage, particles)) { flock.kills++; toast('KO!'); } }
    }
    for (const pr of props.near(px, pz, w.reach * 0.6 + 0.4)) { props.smash(pr, hero.x, hero.z, 4, sfx); hitSomething = true; }
    const fake = { x: hero.x, z: hero.z, hx: 0.3, hz: 0.3, ax: Math.cos(hero.yaw), az: -Math.sin(hero.yaw), bx: fx, bz: fz, vx: fx * 4, vz: fz * 4, speed: 4 };
    for (const it of pallets.items) if (!it.broken && Math.hypot(it.x - px, it.z - pz) < w.reach * 0.6 + 0.9) { pallets._break(it, fake); hitSomething = true; }
    for (const cg of cages.list) if (!cg.broken && circleVsObb(px, pz, 0.6, cg.box)) { cages.smash(cg.box, fake, sfx); hitSomething = true; }
    for (const v of vehicles) {
      const h = circleVsObb(px, pz, 0.5, v.car);
      if (h && v.traffic && !v.stolen) { v.aiStopped = true; v.holdT = 0; }   // hitting a traffic car makes it stop, so you can steal it
      if (h) { const c = v.car; v.damage.hit(new THREE.Vector3((px - c.x) * c.ax + (pz - c.z) * c.az, 0.8, (px - c.x) * c.bx + (pz - c.z) * c.bz), new THREE.Vector3(fx * c.ax + fz * c.az, 0, fx * c.bx + fz * c.bz), 4, w.damage * 0.25); hitSomething = true; }
    }
    if (!hitSomething) for (const b of world.boxes) {
      if (b.kind !== 'house' && b.kind !== 'clubhouse') continue;
      const h = circleVsObb(px, pz, 0.5, b);
      if (h) { marks.add(b, { nx: -fx, nz: -fz }, fake, 6, null); hitSomething = true; break; }
    }
    if (hitSomething) { sfx.hit(Math.min(1, w.damage / 30)); shake.add(0.15); game.hits++; } else sfx.whoosh();
    if (hitSomething && hero.weapon && hero.weapon.uses) {   // beer bottle smashes after a few hits
      hero.uses--;
      if (hero.uses <= 0) { hero.hold(null, null); hero.weaponId = null; particles.dust(hero.x + fx, 1.0, hero.z + fz, 6); sfx.glass(); toast('BOTTLE BROKE!'); }
    }
  };

  // ---------- reset / respawn ----------
  const palletList = () => CONFIG.PALLETS.map((p) => ({ x: p.x, z: p.z, yaw: p.yaw || 0 }));
  const stats = { respawns: 0 };
  function reset() {
    const s = CONFIG.SPAWN;
    mine.place(s.x, s.z, s.heading);
    parkedV.forEach((v, i) => { v.place(parkedSpots[i].x, parkedSpots[i].z, parkedSpots[i].yaw); v.stolen = false; });
    trafficV.forEach((v) => { v.stolen = false; placeTraffic(v); });
    pallets.spawn(palletList());
    flock.reset();
    ripples.clear(); hero.swimming = false; hero.swimBlend = 0; hero.depth = 0; hero.setScuba(false); hero.clearArmor(); scubaSpots.reset();
    cages.reset(); marks.reset(); debris.clear(); particles.clear(); props.reset(); crowd.reset();
    hero.hold(null, null); hero.weaponId = null; pickups.spawn(spots.pickups);
    hero.health = CONFIG.PLAYER_HEALTH; hero.dead = false; dead = false;
    document.body.classList.remove('dead'); $('wasted').classList.remove('show'); wastedLineHide();
    cur = mine; lastCar = mine; camYaw = s.heading; stats.respawns++;
    snapCamera = true;
    if (CONFIG.START_ON_FOOT) { exitCar(); snapCamera = true; } else enterCar(mine);
  }
  input.onReset = reset;
  $('btnReset').addEventListener('click', reset);
  $('btnSound').addEventListener('click', () => { sfx.on = !sfx.on; $('btnSound').innerHTML = sfx.on ? '&#128266;' : '&#128263;'; sfx.unlock(); });
  const fsBtn = $('btnFull');
  const fsEl = document.documentElement;
  if (!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen)) fsBtn.style.display = 'none';
  fsBtn.addEventListener('click', () => { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl); });

  // ---------- camera ----------
  let camYaw = 0, snapCamera = true, camFov = 62, lookHold = 0;
  const camPos = new THREE.Vector3(), lookAt = new THREE.Vector3(), sh = new THREE.Vector3();
  const game = { THREE, renderer, scene, camera, hero, pallets, sfx, world, input, stats, cages, marks, debris, vehicles, mine, crowd, props, pickups, explosions,
    flock, minimap, scubaSpots, parts: 0, ripples, setCamYaw: (v) => { camYaw = v; snapCamera = true; }, freeCam: null, config: CONFIG, paused: false, mode, action, reset, pickOrDrop, deaths: 0, explosions: 0, hits: 0,
    get cur() { return cur; }, get dead() { return dead; }, get car() { return (cur || lastCar).car; }, get damage() { return (cur || lastCar).damage; } };
  game.explosionsFx = explosions; game.explosions = 0;
  window.__game = game;

  function clearDistance(tx, tz, dirx, dirz, want) {
    let t = 1;
    const ex = tx - dirx * want, ez = tz - dirz * want;
    for (const b of world.boxes) {
      if (b.disabled || b.kind === 'cage') continue;
      const dx = b.x - tx, dz = b.z - tz; if (dx * dx + dz * dz > (b.r + want) * (b.r + want)) continue;
      t = Math.min(t, segmentHitsBox(tx, tz, ex, ez, b));
    }
    return Math.max(1.6, want * t - 0.3);
  }

  function updateCamera(dt) {
    if (game.freeCam) { camera.position.copy(game.freeCam.pos); camera.lookAt(game.freeCam.target); if (game.freeCam.fov) { camera.fov = game.freeCam.fov; camera.updateProjectionMatrix(); } return; }
    let tx, tz, back, up, lookY, ahead, speed, yb = 0;
    const look = input.takeLook();
    if (mode === 'car' && cur) {
      const car = cur.car;
      let d = car.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      camYaw += snapCamera ? d : d * (1 - Math.exp(-3.2 * dt));
      tx = car.x; tz = car.z; speed = car.speed;
      back = 8.2 + Math.min(3, speed * 0.08); up = 3.7 + Math.min(1.2, speed * 0.03); lookY = 1.3; ahead = 4;
    } else {
      if (look) { camYaw -= look * 0.007; lookHold = 2.5; }
      lookHold -= dt;
      if (lookHold <= 0 && hero.speed > 0.5 && input.move.y > 0.3) { let d = hero.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * (1 - Math.exp(-1.6 * dt)); }
      tx = hero.x; tz = hero.z; speed = hero.speed;
      const sb = hero.swimBlend;
      yb = sb * (hero.waterY - hero.depth);
      back = dead ? 7 : 4.6 - 0.7 * sb; up = dead ? 5 : 2.5 - 1.15 * sb; lookY = dead ? 0.3 : 1.4 - 0.95 * sb; ahead = dead ? 0 : 1.5;
    }
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    back = clearDistance(tx, tz, fx, fz, back);
    camPos.set(tx - fx * back, yb + up, tz - fz * back);
    if (mode === 'foot' && hero.depth > 0.35) camPos.y = Math.min(camPos.y, hero.waterY - 0.25);   // diving: the camera goes under too
    lookAt.set(tx + fx * ahead, yb + lookY, tz + fz * ahead);
    shake.offset(sh); camPos.add(sh);
    if (snapCamera) camera.position.copy(camPos); else camera.position.lerp(camPos, 1 - Math.exp(-9 * dt));
    camera.lookAt(lookAt);
    const fov = 60 + Math.min(12, (mode === 'car' ? speed : 0) * 0.45);
    camFov += (fov - camFov) * (1 - Math.exp(-3 * dt));
    if (Math.abs(camera.fov - camFov) > 0.05) { camera.fov = camFov; camera.updateProjectionMatrix(); }
    snapCamera = false;
  }

  // ---------- main loop ----------
  setMode('foot');
  reset();
  const STEP = 1 / 60;
  let acc = 0, last = performance.now(), frames = 0, fpsT = 0, slowT = 0, fpsShown = 0;
  const showFps = params.has('debug');
  const speedEl = $('speedNum'), healthEl = $('healthFill'), pHealthEl = $('pHealthFill'), actionEl = $('btnAction'), pickEl = $('btnPick'), weaponEl = $('weaponName');
  const armorEl = $('armorPips'), gearEl = $('gearIcon'), airEl = $('air'), airFill = $('airFill'), airIcon = $('airIcon'), uwEl = $('underwater');
  let shownArmor = -1, shownGear = null, shownSwim = null, wasUw = false, bubbleT = 0;
  hero.onOutOfAir = () => toast('OUT OF AIR! FLOATING UP');
  let shownAction = '', shownPick = '', shownHealth = -1, shownPH = -1, shownW = '';
  function step() {
    for (const v of vehicles) { if (v.traffic && v !== cur && !v.stolen && !v.exploded && !v.sunk) { driveTraffic(v, STEP); continue; } v.car.step(STEP, mode === 'car' && cur === v && !dead ? input : NO_INPUT, world); }
    if (mode === 'foot') hero.step(STEP, dead ? { x: 0, y: 0, len: 0 } : input.move, camYaw, world, world.cars, dead || !hero.swimming ? 0 : (input.dive ? 1 : 0) - (input.up ? 1 : 0));
    pallets.update(STEP, (cur || lastCar).car);
    // cars hitting people and yard props
    for (const v of vehicles) {
      const c = v.car;
      if (c.speed < 2.5) continue;
      for (const n of crowd.list) {
        if (!n.active || n.dead) continue;
        if (circleVsObb(n.x, n.z, n.r, c)) {
          if (n.hit(c.speed * 7, c.x - c.vx, c.z - c.vz, c.speed * 0.8, c.speed * 0.3)) crowd.kills++;
          c.vx *= n.spec.build === 'monster' ? 0.5 : 0.92; c.vz *= n.spec.build === 'monster' ? 0.5 : 0.92;
          if (v === cur) { shake.add(0.3); sfx.hit(1); }
        }
      }
      for (const pr of props.near(c.x, c.z, c.r + 0.3)) if (circleVsObb(pr.x, pr.z, 0.3, c)) props.smash(pr, c.x - c.vx, c.z - c.vz, c.speed * 0.6, v === cur ? sfx : null);
      // run over the player
      if (mode === 'foot' && !dead && v !== cur && circleVsObb(hero.x, hero.z, hero.r, c) && c.speed > 4) hero.hurt(c.speed * 4, c.x - c.vx, c.z - c.vz, c.speed);
    }
    // a car in the water sinks; the driver pops out swimming
    for (const v of vehicles) {
      const c = v.car;
      if (!v.sunk && c.inWater > 1.2 && c.waterLevel !== null) {
        v.sunk = true; c.engineOff = true; ripples.spawn(c.x, c.waterLevel, c.z, 2.5); ripples.spawn(c.x, c.waterLevel, c.z, 1.6);
        if (near(c.x, c.z, 40)) sfx.splash();
        if (v === cur) { exitCar(); toast('SWIM FOR IT!'); }
      }
      if (v.sunk) { const lim = c.waterLevel !== null && c.waterLevel > 0 ? -0.3 : -1.0; c.sinkY = Math.max(lim, (c.sinkY || 0) - 0.8 * STEP); c.vx *= 0.97; c.vz *= 0.97; }
    }
    // swimming: ripples while moving
    if (mode === 'foot' && hero.swimming && !dead) { rippleT -= STEP; if (rippleT <= 0) { rippleT = hero.speed > 0.6 ? 0.45 : 1.1; ripples.spawn(hero.x, hero.waterY, hero.z, 0.8); } }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!game.paused) {
      acc += dt;
      while (acc >= STEP) { step(); acc -= STEP; }
      if (input.attack && mode === 'foot' && !dead) { if (hero.swimming) { const real = input.touch.attack.size > 0 || input.codes.has('KeyJ'); noFightT -= dt; if (real && noFightT <= 0) { noFightT = 1.2; toast("CAN'T FIGHT IN WATER"); } } else hero.attack(); }
      ripples.update(dt); scubaSpots.update(dt, hero.x, hero.z);
      crowd.update(dt, playerCtx, world, world.cars);
      flock.update(dt, { x: playerPos().x, z: playerPos().z, onFoot: mode === 'foot', swimming: hero.swimming, dead, hurt: (dmg, fx, fz, push) => playerCtx.hurt(dmg, fx, fz, push) });
      for (const v of vehicles) if (v.update(dt)) explode(v);
      debris.update(dt); particles.update(dt); explosions.update(dt); pickups.update(dt, hero.x, hero.z);
      shake.update(dt);
      if (dead) { deadT += dt; if (deadT > 5 && (deadT > 16 || !deathVoice.busy())) reset(); }   // hold Wasted until the death line finishes
    }
    for (const v of vehicles) v.car.syncMesh();
    updateCamera(dt);
    renderer.render(scene, camera);
    { const pp = playerPos();
      minimap.draw(dt, { x: pp.x, z: pp.z, yaw: mode === 'car' && cur ? cur.car.yaw : hero.yaw, camYaw: game.freeCam ? 0 : camYaw,
        cars: vehicles.filter((v) => !v.exploded && !v.sunk).map((v) => v.car),
        gear: scubaSpots.items.filter((i) => i.active),
        npcs: crowd.list.filter((n) => n.active).map((n) => ({ x: n.x, z: n.z, type: n.type, dead: n.dead, body: n.dead && !n.taken })).concat(flock.list.filter((b) => b.state === 'body' && !b.taken).map((b) => ({ x: b.x, z: b.z, type: 'bird', dead: true, body: true }))),
        pickups: pickups.items.map((p) => ({ x: p.x, z: p.z, health: !!p.spec.health })),
        birds: flock.list.filter((b) => b.active && !b.dead).map((b) => ({ x: b.x, z: b.z })) }); }
    speedEl.textContent = Math.round((mode === 'car' && cur ? cur.car.speed : hero.speed) * 3.6);
    const h = Math.round((cur || lastCar).damage.health);
    if (h !== shownHealth) { shownHealth = h; healthEl.style.width = h + '%'; healthEl.style.background = h > 60 ? '#5be37d' : h > 30 ? '#f2c14e' : '#ff5a4a'; }
    const ph = Math.round(hero.health);
    if (ph !== shownPH) { shownPH = ph; pHealthEl.style.width = ph + '%'; }
    const wn = hero.weapon ? hero.weapon.name : 'Fists';
    if (wn !== shownW) { shownW = wn; weaponEl.textContent = wn; }
    const want = dead ? '' : mode === 'car' ? 'EXIT CAR' : nearestCar() ? 'ENTER CAR' : '';
    if (want !== shownAction) { shownAction = want; actionEl.textContent = want; actionEl.classList.toggle('show', !!want); }
    // walking into scuba gear puts it on
    if (!hero.scuba && !dead && mode === 'foot' && !hero.swimming) { const gg = scubaSpots.nearest(hero.x, hero.z, 0.9, true); if (gg) equipScuba(gg); }
    let pk = '';
    if (!dead && mode === 'foot') {
      const it = pickups.nearest(hero.x, hero.z), sg = hero.scuba ? null : scubaSpots.nearest(hero.x, hero.z, 1.8), bd = hero.swimming ? null : crowd.nearestBody(hero.x, hero.z), bbd = hero.swimming ? null : flock.nearestBody(hero.x, hero.z);
      let bestD = 99;
      for (const [o, label] of [[it, 'PICK UP'], [sg, 'PICK UP'], [bd, 'TAKE PART'], [bbd, 'TAKE PART']]) if (o) { const d = Math.hypot(o.x - hero.x, o.z - hero.z) - (o === bd ? 1.0 : 0); if (d < bestD) { bestD = d; pk = label; } }
      if (!pk) pk = hero.weapon ? 'DROP' : hero.scuba ? 'GEAR OFF' : '';
    }
    if (pk !== shownPick) { shownPick = pk; pickEl.textContent = pk; pickEl.classList.toggle('show', !!pk); }
    // armor pips, gear icon, swim buttons, air meter, underwater look
    if (hero.armor !== shownArmor) { shownArmor = hero.armor; armorEl.textContent = '\u25C6'.repeat(hero.armor) + '\u25C7'.repeat(CONFIG.ARMOR_MAX - hero.armor); armorEl.classList.toggle('show', hero.armor > 0); }
    if (hero.scuba !== shownGear) { shownGear = hero.scuba; gearEl.classList.toggle('show', hero.scuba); airIcon.innerHTML = hero.scuba ? '&#129343;' : '&#128168;'; }
    const swimNow = mode === 'foot' && hero.swimming && !dead;
    if (swimNow !== shownSwim) { shownSwim = swimNow; document.body.classList.toggle('swim', swimNow); }
    const showAir = swimNow && (hero.scuba || hero.air < hero.airMax - 0.3);
    airEl.classList.toggle('show', showAir);
    if (showAir) { airFill.style.width = Math.round(hero.air / hero.airMax * 100) + '%'; airFill.classList.toggle('low', hero.air < hero.airMax * 0.2); }
    const uw = swimNow && camera.position.y < hero.waterY - 0.1;
    if (uw !== wasUw) {
      wasUw = uw; uwEl.classList.toggle('on', uw);
      if (uw) { scene.fog.color.setHex(0x1a6f80); scene.fog.near = 1; scene.fog.far = 34; scene.background.setHex(0x1a6f80); }
      else { scene.fog.color.setHex(SKY); scene.fog.near = 90; scene.fog.far = 380; scene.background.setHex(SKY); }
    }
    if (uw || (swimNow && hero.depth > 0.2)) { bubbleT -= dt; if (bubbleT <= 0) { bubbleT = 0.3; const by = hero.waterY - hero.depth; particles.bubble(hero.x + Math.sin(hero.yaw) * 0.6, by + 0.1, hero.z + Math.cos(hero.yaw) * 0.6); particles.bubble(hero.x + (Math.random() - 0.5) * 6, by - 0.8 + Math.random() * 1.5, hero.z + (Math.random() - 0.5) * 6); } }

    frames++; fpsT += dt;
    if (fpsT >= 1) {
      fpsShown = frames / fpsT; frames = 0; fpsT = 0;
      if (showFps) $('fps').textContent = Math.round(fpsShown) + ' fps  x' + pixelRatio.toFixed(2);
      slowT = fpsShown < 28 ? slowT + 1 : 0;
      if (slowT >= 3 && pixelRatio > 0.75) { pixelRatio = Math.max(0.75, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); resize(); slowT = 0; }
    }
  }
  requestAnimationFrame((t) => { last = t; frame(t); });

  game.ready = true;
  $('loadText').textContent = 'Ready!';
  $('loading').classList.add('done');
  setTimeout(() => { $('hint').classList.add('hide'); }, 9000);
}

main().catch((e) => {
  console.error(e);
  $('loadError').textContent = 'Could not start the game: ' + (e && e.message ? e.message : e);
  window.__gameError = String(e && e.stack || e);
});
