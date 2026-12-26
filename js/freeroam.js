// LEVEL 1 FREE ROAM (Lenny, Dec 15, 2026): once Shelly gets out of the dead Tesla, Level 1 plays like the sandbox:
// walk anywhere, fight people and animals, cause damage, pick up things, steal parked or traffic cars and drive them.
// It reuses the sandbox systems (vehicles, crowd, birds, props, pickups, cages, house marks, explosions).
import * as THREE from 'three';
import { attachContactShadow } from './pbr.js';
import { attachHeadlights } from './vfx.js';
import { triggerHitstop } from './polish.js';
import { CONFIG } from './config.js';
import { NO_INPUT } from './input.js';
import { Cages, HouseMarks } from './breakables.js';
import { circleVsObb } from './collision.js';
import { Vehicle, Explosions } from './vehicles.js';
import { Pickups, Props, weaponMesh } from './combat.js';
import { Crowd } from './npcs.js';
import { Ripples } from './water.js';
import { Flock } from './birds.js';
import { installKnockables } from './knockables.js';

const $ = (id) => document.getElementById(id);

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
export async function installFreeRoam(A) {
  const { scene, world, hero, tesla, input, game, sfx, shake, particles, debris, pallets, toast, partB } = A;
  const style = document.createElement('style');
  style.textContent = [
    'body.level1.freeroam.foot #phealth { display: flex; }',
    'body.level1.freeroam #btnPick.show { display: block; }',
    'body.level1.freeroam.foot #btnAttack { display: block; }',
    'body.level1.freeroam.foot.swim #btnAttack { display: none; }',
    'body.level1.freeroam.car #btnAction { display: block; }',
    'body.level1.freeroam #armorPips.show { display: inline; }',
  ].join('\n');
  document.head.appendChild(style);

  const ripples = new Ripples(scene);
  const cages = new Cages(scene, world, debris);
  const marks = new HouseMarks(scene, debris, particles);
  const explosions = new Explosions(scene, particles, debris);
  const spots = layout(world);
  const props = new Props(scene, debris, particles, [...spots.mailbox.map((p) => ({ type: 'mailbox', ...p })), ...spots.flamingo.map((p) => ({ type: 'flamingo', ...p })), ...spots.trashcan.map((p) => ({ type: 'trashcan', ...p }))]);
  const pickups = new Pickups(scene, CONFIG);
  const crowd = new Crowd(scene, CONFIG, spots);
  const flock = new Flock(scene, CONFIG, CONFIG.SPAWN);
  for (const n of crowd.list) n.onBlood = (x, y, z, k) => particles.bloodBurst(x, y, z, k);

  const parkedSpots = spots.parked;
  const parkedV = CONFIG.PARKED_CARS.slice(0, parkedSpots.length).map((spec) => new Vehicle(CONFIG, particles, spec));
  const trafficV = CONFIG.TRAFFIC_CARS.map((spec) => new Vehicle(CONFIG, particles, spec));
  const vehicles = [...parkedV, ...trafficV];
  await Promise.all(vehicles.map((v) => v.load(scene)));
  parkedV.forEach((v, i) => v.place(parkedSpots[i].x, parkedSpots[i].z, parkedSpots[i].yaw));
  // 3 stealable cars moved from house driveways to the clubhouse parking lot (Lenny, Dec 15)
  {
    const drive = parkedSpots.map((sp, i) => [sp, i]).filter(([sp]) => sp.where === 'driveway');
    const lot = [{ x: 330, z: -160 }, { x: 334, z: -156.5 }, { x: 338, z: -153 }];
    drive.slice(-3).forEach(([sp, i], k) => {
      const q = lot[k];
      for (let r = 0; r < 6; r++) { const c = { x: q.x + r * 3.2, z: q.z - r * 1.2 }; if (!world.inWater(c.x, c.z) && !world.boxes.some((bx) => !bx.disabled && circleVsObb(c.x, c.z, 1.7, bx))) { parkedSpots[i] = { ...sp, x: c.x, z: c.z, yaw: 2.3, where: 'clubhouse lot' }; parkedV[i].place(c.x, c.z, 2.3); break; } }
    });
  }
  world.cars = [tesla.car, ...vehicles.map((v) => v.car)];
  const knockables = installKnockables({ scene, world, pickups, sfx, shake, particles, toast, roadPalms: A.roadPalms, gateRoot: A.gateRoot,
    cars: () => [tesla.car, ...vehicles.map((v) => v.car)] });
  pickups.spawn(spots.pickups);

  const F = { active: false, cur: null, dead: false };
  const vehicleOf = (car) => vehicles.find((v) => v.car === car);
  const inCar = () => F.active && !!F.cur;
  const playerPos = () => (inCar() ? F.cur.car : hero);
  const near = (x, z, r) => { const p = playerPos(); return Math.hypot(p.x - x, p.z - z) < r; };
  const flash = (id, ms) => { const el = $(id); if (!el) return; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), ms); };
  const blockedInside = () => partB.inCavern || partB.inInterior || partB.inClub;

  for (const v of vehicles) {
    attachContactShadow(v.car.group, (v.car.hx || 1.0) * 1.22, (v.car.hz || 2.2) * 1.18, 0.04, 0.46);
    const hl = attachHeadlights(v.car.group, v.car.hx || 0.95, v.car.hz || 2.15, 0.65); if (hl) hl.visible = false;
    v.car.onCrash = (impact, hit, box, local) => {
      const mineNow = v === F.cur;
      if (mineNow || v.stolen || v.drivenByShelly) v.wreckedByShelly = true;
      if (mineNow && impact >= 8) fuckening('crash');   // big high-speed crash   // big high-speed crash
      const power = Math.min(1, impact / 16);
      if (mineNow) { shake.add(0.25 + power * 0.75); if (game && game.vfx) game.vfx.sparkBurst(v.car.x + local.x, 0.65, v.car.z + local.z, 10); if (impact > 7) { flash('crashFlash', 120); triggerHitstop(0.045); } if (impact > 10) toast('CRASH!'); }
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
      if (v === F.cur) { shake.add(0.4); toast('SMASH!'); }
      v.damage.hit(new THREE.Vector3(0, 0.9, v.car.hz), new THREE.Vector3(0, 0, -1), 5, 4);
      return true;
    };
    v.car.onSplash = () => { if (v === F.cur) { sfx.splash(); toast('SPLASH!'); } };
    v.damage.onWrecked = () => { v.car.engineOff = true; if (near(v.car.x, v.car.z, 40)) sfx.fire(); if (v === F.cur) { shake.add(0.8); toast('ON FIRE! GET OUT!'); } };
  }

  // ---------- traffic ----------
  const roadXc = (z) => 36.99 + 0.2704 * z;
  const TRAFFIC_Z0 = -85, TRAFFIC_Z1 = 135;
  trafficV.forEach((v, i) => { v.traffic = true; v.lane = i % 2 ? 1 : -1; v.dir = i % 2 ? 1 : -1; v.aiStopped = false; v.holdT = 0; v.z0 = TRAFFIC_Z0 + (i >> 1) * 50; });
  function placeTraffic(v) {
    const zz = v.dir > 0 ? v.z0 : TRAFFIC_Z1 - (v.z0 - TRAFFIC_Z0);
    v.place(roadXc(zz) + v.lane * 2.3, zz, Math.atan2(0.2704 * v.lane, v.lane));
    v.aiStopped = false; v.holdT = 0;
  }
  trafficV.forEach(placeTraffic);
  const trafficInput = { gas: false, brake: false, steer: 0, left: false, right: false };
  function driveTraffic(v, dt) {
    const c = v.car;
    if (v === F.cur || v.stolen || v.exploded || v.sunk) return;
    if (v.aiStopped) { v.holdT += dt; c.vx *= 0.9; c.vz *= 0.9; if (v.holdT > 25) { v.aiStopped = false; v.holdT = 0; } return; }
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    if ((v.dir > 0 && c.z > TRAFFIC_Z1) || (v.dir < 0 && c.z < TRAFFIC_Z0)) { v.dir *= -1; v.lane *= -1; c.yaw += Math.PI; c.vx = c.vz = 0; return; }
    const tz = c.z + v.dir * 9, tx = roadXc(tz) + v.lane * 2.3;
    const want = Math.atan2(tx - c.x, tz - c.z);
    let d = want - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    let stop = false;
    if (!inCar() && !F.dead && !blockedInside()) { const dx = hero.x - c.x, dz = hero.z - c.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > 0 && along < 9 && side < 2.2) stop = true; }
    for (const o of [tesla, ...vehicles]) { if (o === v || o.sunk) continue; const dx = o.car.x - c.x, dz = o.car.z - c.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > 0 && along < 9 && side < 1.6) stop = true; }
    const target = stop ? 0 : CONFIG.TRAFFIC_SPEED;
    trafficInput.steer = Math.max(-1, Math.min(1, d * 2.2));
    trafficInput.gas = c.speed < target && !stop; trafficInput.brake = stop || c.speed > target + 1;
    c.step(dt, trafficInput, world);
    if (stop && !inCar() && c.speed < 1.2) { v.aiStopped = true; v.holdT = 0; }
  }

  hero.onArmorBreak = () => {
    particles.dust(hero.x, 1.1, hero.z, 8);
    for (let i = 0; i < 7; i++) particles.fire.emit(hero.x, 1.1, hero.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.16, 0.75, 0.6, 0.4, 1);
    sfx.hit(0.6); toast('ARMOR BROKE!');
  };
  // Shelly catchphrase "Oh the fuckening!! So deep !!" - only 2 triggers: a big high-speed crash, or a car he wrecked blowing up.
  let fuckLast = -1e9, fuckCount = 0;
  const FUCK_COOLDOWN = 60;   // seconds
  function fuckening(why) {
    const now = performance.now() / 1000;
    if (now - fuckLast < FUCK_COOLDOWN) return;
    fuckLast = now; fuckCount++;
    if (A.say) A.say('shelly_cp_fuckening');
  }
  game.fuckening = { try: fuckening, get count() { return fuckCount; }, cooldown: FUCK_COOLDOWN };

  // ---------- player hurt / death ----------
  const playerCtx = {
    get x() { return playerPos().x; }, get z() { return playerPos().z; }, get swimming() { return !inCar() && hero.swimming; },
    get onFoot() { return !inCar(); }, get dead() { return F.dead || !!(game.life && game.life.dead); },
    hurt(dmg, fx, fz, push) { if (!F.active || inCar() || F.dead || hero.swimming || blockedInside()) return; hero.hurt(dmg, fx, fz, push); checkDead(); },
  };
  function checkDead() {
    if (F.dead || hero.health > 0) return;
    F.dead = true; hero.dead = true;
    if (game.life) game.life.die('fight');
  }
  function afterRespawn() {   // called by the Level 1 respawn
    if (!F.active) return;
    F.dead = false; hero.dead = false; hero.health = 100;
    if (F.cur) exitCar();
  }

  function explode(v) {
    if (v.wreckedByShelly || v.stolen || v.drivenByShelly || v === F.cur) setTimeout(() => fuckening('boom'), 600);
    const x = v.car.x, z = v.car.z, R = CONFIG.BLAST_RADIUS, R2 = R * 1.6;
    explosions.boom(x, z);
    const p = playerPos(), pd = Math.hypot(p.x - x, p.z - z);
    if (pd < 60) { shake.add(Math.max(0.3, 1 - pd / 60)); sfx.boom(Math.max(0.3, 1 - pd / 80)); }
    if (pd < 35) flash('boomFlash', 160);
    v.car.vx *= 0.2; v.car.vz *= 0.2;
    if (inCar() && F.cur === v) { exitCar(); hero.health = 0; checkDead(); }
    else if (!inCar() && hero.swimming) { /* swimming rule: nothing hurts Shelly while swimming except Christine in the cavern */ }
    else if (!inCar() && !blockedInside() && Math.hypot(hero.x - x, hero.z - z) < R) { hero.health = 0; checkDead(); }
    else if (!inCar() && !blockedInside() && Math.hypot(hero.x - x, hero.z - z) < R2) { hero.hurt(40, x, z, 10); checkDead(); }
    for (const n of crowd.list) { if (!n.active || n.dead) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < R2) { if (n.hit(30 + 220 * (1 - d / R2), x, z, 14, 7)) crowd.kills++; } }
    for (const o of vehicles) { if (o === v || o.exploded) continue; const d = Math.hypot(o.car.x - x, o.car.z - z); if (d < R2) { const dx = (o.car.x - x) / (d || 1), dz = (o.car.z - z) / (d || 1); o.car.vx += dx * 6; o.car.vz += dz * 6; o.damage.hit(new THREE.Vector3(0, 0.8, 0), new THREE.Vector3(-dx * o.car.ax - dz * o.car.az, 0, -dx * o.car.bx - dz * o.car.bz), 14, 70 * (1 - d / R2) + 15); } }
    for (const b of flock.list) if (b.active && !b.dead && Math.hypot(b.x - x, b.z - z) < R2 && b.y < 6) { if (b.hit(200, particles)) flock.kills++; }
    for (const it of pallets.items) if (!it.broken && Math.hypot(it.x - x, it.z - z) < R2) pallets._break(it, { vx: (it.x - x) * 2, vz: (it.z - z) * 2, speed: 8 });
    for (const pr of props.near(x, z, R2)) props.smash(pr, x, z, 9);
    for (const cg of cages.list) if (!cg.broken && circleVsObb(x, z, R, cg.box)) cages.smash(cg.box, { x, z, vx: 0, vz: 0 }, null);
    for (const b of world.boxes) if (b.kind === 'house' && circleVsObb(x, z, R * 0.8, b)) { const h = circleVsObb(x, z, R * 0.8, b); marks.add(b, { nx: -h.nx, nz: -h.nz }, { x, z, hx: 0.5, hz: 0.5, ax: 1, az: 0, bx: 0, bz: 1 }, 18, null); }
  }

  // ---------- enter / exit cars ----------
  function spotIsFree(x, z) {
    if (world.inWater(x, z)) return false;
    for (const b of world.boxes) if (!b.disabled && !b.driveOnly && circleVsObb(x, z, 0.4, b)) return false;
    for (const c of world.cars) if (circleVsObb(x, z, 0.4, c)) return false;
    return true;
  }
  function exitCar() {
    if (!F.cur) return;
    if (F.cur.golfCart) {
      const g = F.cur.g; CE().leaveCart();
      hero.place(g.x + Math.cos(g.yaw) * 1.6, g.z - Math.sin(g.yaw) * 1.6, g.yaw);
      F.cur = null; A.setMode('foot'); A.setCamYaw(g.yaw);
      return;
    }
    const car = F.cur.car;
    car._axes();
    const cands = [[car.hx + 0.7, 0.4], [-(car.hx + 0.7), 0.4], [0, -(car.hz + 0.9)], [0, car.hz + 0.9]];
    let px = car.x + car.ax * cands[0][0] + car.bx * cands[0][1], pz = car.z + car.az * cands[0][0] + car.bz * cands[0][1];
    for (const [lx, lz] of cands) {
      const x = car.x + car.ax * lx + car.bx * lz, z = car.z + car.az * lx + car.bz * lz;
      if (spotIsFree(x, z)) { px = x; pz = z; break; }
    }
    hero.place(px, pz, car.yaw);
    F.cur = null;
    A.setMode('foot'); A.setCamYaw(car.yaw);
  }
  const nearestCar = () => {
    let best = null, bd = CONFIG.ENTER_CAR_DISTANCE + 1.2;
    for (const v of vehicles) { if (v.exploded || v.sunk) continue; const d = Math.hypot(hero.x - v.car.x, hero.z - v.car.z) - v.car.hx * 0.5; if (d < bd) { bd = d; best = v; } }
    return best;
  };
  // ---------- Dec 19: stolen golf cart (clubenemies.js) ----------
  const CE = () => game.clubEnemies;
  let cartVeh = null;
  function cartVehicle() {
    const ce = CE(); if (!ce || !ce.loaded || !ce.gary) return null;
    if (!cartVeh || cartVeh.g !== ce.gary) {
      const g = ce.gary;
      const proxy = { get x() { return g.x; }, set x(v) { g.x = v; }, get z() { return g.z; }, set z(v) { g.z = v; }, get yaw() { return g.yaw; }, get speed() { return Math.abs(g.speed); },
        hx: 0.8, hz: 1.3, ax: 1, az: 0, bx: 0, bz: 1, vx: 0, vz: 0, _axes() {}, place(x, z, yaw) { g.x = x; g.z = z; g.yaw = yaw; }, step() {} };
      cartVeh = { g, car: proxy, golfCart: true, damage: { health: 100, stolenRule: true }, stolen: false, exploded: false, sunk: false };
    }
    cartVeh.damage.health = Math.max(0, 100 * (1 - ce.cartHits / 3));
    cartVeh.exploded = !!ce.gary.cartBlown;
    return cartVeh;
  }
  const nearCart = () => { const ce = CE(); return !!(ce && ce.cartNear && ce.cartNear(hero.x, hero.z)) && !hero.swimming; };

  function enterCar(v) {
    F.cur = v; A.setMode('car'); A.setCamYaw(v.car.yaw);
    hero.place(v.car.x, v.car.z, v.car.yaw);
    if (!v.stolen) { v.stolen = true; toast('CAR STOLEN!'); } v.drivenByShelly = true;
    if (v.traffic) v.aiStopped = false;
  }
  function action() {
    if (!F.active || F.dead || (game.life && game.life.dead) || blockedInside()) return;
    if (inCar()) exitCar();
    else if (!hero.swimming) { const v = nearestCar(); if (v && !nearCart()) enterCar(v); else if (nearCart()) { const cv = cartVehicle(); CE().stealCart(); cv.stolen = true; F.cur = cv; A.setMode('car'); A.setCamYaw(cv.car.yaw); toast('GOLF CART STOLEN!'); } else if (v) enterCar(v); }
  }
  input.onAction = action;
  $('btnAction').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.unlock(); action(); });

  // ---------- pick up / drop ----------
  function takeBirdPart(b) {
    if (!hero.addArmor(b.armorColor)) { toast('ARMOR FULL (3)'); return; }
    b.taken = true; particles.bloodBurst(b.x, 0.4, b.z, 8); sfx.hit(0.5);
    toast('FEATHER ARMOR ' + hero.armor + '/' + CONFIG.ARMOR_MAX);
  }
  function takePart(n) {
    const d = n.spec.drop || {};
    if (d.armor !== undefined) {
      if (!hero.addArmor(d.armor)) { toast('ARMOR FULL (3)'); return; }
      toast('PELT ARMOR ' + hero.armor + '/' + CONFIG.ARMOR_MAX);
    } else {
      const id = d.weapons[Math.floor(Math.random() * d.weapons.length)], spec = CONFIG.WEAPONS[id];
      if (hero.weapon) dropHeld();
      hero.hold(spec, weaponMesh(spec)); hero.weaponId = id; hero.uses = 2; toast(spec.name.toUpperCase());
    }
    n.taken = true; if (n.stump) n.stump.visible = true; particles.bloodBurst(n.x, 0.5, n.z, 14); sfx.hit(0.7);
  }
  function takeClubPart(e) {
    const id = CE().takePart(e), spec = CONFIG.WEAPONS[id];
    if (hero.weapon) dropHeld();
    hero.hold(spec, weaponMesh(spec)); hero.weaponId = id; hero.uses = 2; toast(spec.name.toUpperCase());
    particles.bloodBurst(e.x, 0.5, e.z, 14); sfx.hit(0.7);
  }
  function dropHeld() {
    const mesh = hero.weaponMesh, id = hero.weaponId;
    hero.hold(null, null); hero.weaponId = null;
    if (mesh) { const a = hero.yaw + 1.2; pickups.drop(id, hero.x + Math.sin(a) * 0.7, hero.z + Math.cos(a) * 0.7, mesh); }
  }
  function pickOrDrop() {
    if (!F.active || F.dead || inCar() || blockedInside()) return;
    const it = pickups.nearest(hero.x, hero.z), body = hero.swimming ? null : crowd.nearestBody(hero.x, hero.z), bb = hero.swimming ? null : flock.nearestBody(hero.x, hero.z);
    const cb = (!hero.swimming && CE() && CE().nearestBody) ? CE().nearestBody(hero.x, hero.z) : null;
    const dist = (o) => Math.hypot(o.x - hero.x, o.z - hero.z) - (o === body ? 1.0 : 0);
    const cands = [[it, 'item'], [body, 'body'], [bb, 'bird'], [cb, 'club']].filter((c) => c[0]).sort((a, b) => dist(a[0]) - dist(b[0]));
    if (cands.length) {
      const [o, kind] = cands[0];
      if (kind === 'club') return takeClubPart(o);
      if (kind === 'body') return takePart(o);
      if (kind === 'bird') return takeBirdPart(o);
      if (hero.weapon) dropHeld();
      pickups.take(o);
      if (o.spec.health) { hero.health = Math.min(CONFIG.PLAYER_HEALTH, hero.health + o.spec.heal); toast(o.spec.name.toUpperCase() + ' +' + o.spec.heal); }
      else { hero.hold(o.spec, o.mesh); hero.weaponId = o.id; hero.uses = 2; toast(o.spec.name.toUpperCase()); }
    } else if (hero.weapon) dropHeld();
  }
  input.onPick = pickOrDrop;
  $('btnPick').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.unlock(); pickOrDrop(); });

  hero.onSwingHit = (weapon) => {
    if (!F.active || inCar()) return;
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
    for (const v of [tesla, ...vehicles]) {
      const h = circleVsObb(px, pz, 0.5, v.car);
      if (h && v.traffic && !v.stolen) { v.aiStopped = true; v.holdT = 0; }
      if (h) { v.wreckedByShelly = true; const c = v.car; v.damage.hit(new THREE.Vector3((px - c.x) * c.ax + (pz - c.z) * c.az, 0.8, (px - c.x) * c.bx + (pz - c.z) * c.bz), new THREE.Vector3(fx * c.ax + fz * c.az, 0, fx * c.bx + fz * c.bz), 4, w.damage * 0.25); hitSomething = true; }
    }
    if (!hitSomething) for (const b of world.boxes) {
      if (b.kind !== 'house' && b.kind !== 'clubhouse') continue;
      const h = circleVsObb(px, pz, 0.5, b);
      if (h) { marks.add(b, { nx: -fx, nz: -fz }, fake, 6, null); hitSomething = true; break; }
    }
    if (hitSomething) { sfx.hit(Math.min(1, w.damage / 30)); shake.add(0.15); game.stats.hits++; } else sfx.whoosh();
    // every picked-up melee weapon breaks after two hits that land (Lenny, Dec 15)
    if (hitSomething && hero.weapon) {
      hero.uses = (hero.uses || 2) - 1;
      if (hero.uses <= 0) {
        const nm = hero.weapon.name.toUpperCase();
        hero.hold(null, null); hero.weaponId = null;
        particles.dust(hero.x + fx * 0.6, 1.0, hero.z + fz * 0.6, 10);
        for (let i = 0; i < 6; i++) particles.fire.emit(hero.x + fx * 0.6, 1.0, hero.z + fz * 0.6, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.18, 0.9, 0.8, 0.6, 1);
        sfx.glass(1); toast(nm + ' BROKE!');
      }
    }
  };

  // ---------- simulation ----------
  let rippleT = 0, noFightT = 0;
  function step(dt) {
    if (!F.active) return;
    { const ce = CE(); if (ce && !ce.onCartBoom) ce.onCartBoom = () => { const wasIn = !!(F.cur && F.cur.golfCart); if (wasIn) exitCar(); if (ce.gary) explosions.boom(ce.gary.x, ce.gary.z); if (hero.health <= 0) checkDead(); }; }
    if (F.cur && F.cur.golfCart) {
      const ce = CE();
      if (ce.gary.cartBlown) { exitCar(); }
      else ce.driveCart(dt, { gas: input.gas, brake: input.brake, steer: input.steer }, world);
      if (F.cur && F.cur.golfCart) { hero.x = F.cur.g.x; hero.z = F.cur.g.z; hero.yaw = F.cur.g.yaw; hero.group.visible = true; }
    }
    // cars hit clubhouse enemies hard
    if (CE() && CE().carHit) for (const v of vehicles) if (v.car.speed >= 2.5) CE().carHit(v.car);
    for (const v of vehicles) {
      if (v.traffic && v !== F.cur && !v.stolen && !v.exploded && !v.sunk) { driveTraffic(v, dt); continue; }
      if (v === F.cur) continue;   // the driven car is stepped by Level 1 with the player's input
      v.car.step(dt, NO_INPUT, world);
    }
    for (const v of vehicles) {
      const c = v.car;
      if (c.speed >= 2.5) {
        for (const n of crowd.list) {
          if (!n.active || n.dead) continue;
          if (circleVsObb(n.x, n.z, n.r, c)) {
            if (n.hit(Math.max(45, c.speed * 14), c.x - c.vx, c.z - c.vz, c.speed * 0.8, c.speed * 0.3)) crowd.kills++;   // Dec 19: cars hit enemies hard
            c.vx *= n.spec.build === 'monster' ? 0.5 : 0.92; c.vz *= n.spec.build === 'monster' ? 0.5 : 0.92;
            if (v === F.cur) { shake.add(0.3); sfx.hit(1); }
          }
        }
        for (const pr of props.near(c.x, c.z, c.r + 0.3)) if (circleVsObb(pr.x, pr.z, 0.3, c)) props.smash(pr, c.x - c.vx, c.z - c.vz, c.speed * 0.6, v === F.cur ? sfx : null);
        if (!inCar() && !F.dead && !blockedInside() && !hero.swimming && circleVsObb(hero.x, hero.z, hero.r || 0.4, c) && c.speed > 4) { hero.hurt(c.speed * 4, c.x - c.vx, c.z - c.vz, c.speed); checkDead(); }
      }
      if (!v.sunk && c.inWater > 1.2 && c.waterLevel !== null) {
        v.sunk = true; c.engineOff = true; ripples.spawn(c.x, c.waterLevel, c.z, 2.5);
        if (near(c.x, c.z, 40)) sfx.splash();
        if (v === F.cur) { exitCar(); toast('SWIM FOR IT!'); }
      }
      if (v.sunk) { const lim = c.waterLevel !== null && c.waterLevel > 0 ? -0.3 : -1.0; c.sinkY = Math.max(lim, (c.sinkY || 0) - 0.8 * dt); c.vx *= 0.97; c.vz *= 0.97; }
    }
    if (!inCar() && hero.swimming) { rippleT -= dt; if (rippleT <= 0) { rippleT = hero.speed > 0.6 ? 0.45 : 1.1; ripples.spawn(hero.x, hero.waterY, hero.z, 0.8); } }
    if (inCar() && !F.cur.golfCart) hero.place(F.cur.car.x, F.cur.car.z, F.cur.car.yaw);   // keep the mission's position checks with the car
  }
  function update(dt) {
    if (!F.active) return;
    const dead = F.dead || !!(game.life && game.life.dead);
    if (input.attack && !inCar() && !dead && !blockedInside()) {
      if (hero.swimming) { const real = input.touch.attack.size > 0 || input.codes.has('KeyJ'); noFightT -= dt; if (real && noFightT <= 0) { noFightT = 1.2; toast("CAN'T FIGHT IN WATER"); } }
      else hero.attack();
    }
    if (!blockedInside()) {
      crowd.update(dt, playerCtx, world, world.cars);
      flock.update(dt, { x: playerPos().x, z: playerPos().z, onFoot: !inCar(), swimming: hero.swimming, dead, hurt: (dmg, fx, fz, push) => playerCtx.hurt(dmg, fx, fz, push) });
    }
    for (const v of vehicles) if (v.update(dt)) explode(v);
    knockables.update(dt); ripples.update(dt); pickups.update(dt, hero.x, hero.z); explosions.update(dt);
    for (const v of vehicles) v.car.syncMesh();
    hud(dead);
  }
  const actionEl = $('btnAction'), pickEl = $('btnPick'), pHealthEl = $('pHealthFill'), weaponEl = $('weaponName'), armorEl = $('armorPips');
  let shownAction = '', shownPick = '', shownPH = -1, shownW = '', shownArmor = -1;
  function hud(dead) {
    const want = dead || blockedInside() ? '' : inCar() ? (F.cur && F.cur.golfCart ? 'EXIT CART' : 'EXIT CAR') : nearCart() ? 'STEAL CART' : (!hero.swimming && nearestCar()) ? 'ENTER CAR' : '';
    if (want !== shownAction) { shownAction = want; actionEl.textContent = want; actionEl.classList.toggle('show', !!want); }
    let pk = '';
    if (!dead && !inCar() && !blockedInside()) {
      const it = pickups.nearest(hero.x, hero.z), bd = hero.swimming ? null : crowd.nearestBody(hero.x, hero.z), bbd = hero.swimming ? null : flock.nearestBody(hero.x, hero.z);
      const cbd = (!hero.swimming && CE() && CE().nearestBody) ? CE().nearestBody(hero.x, hero.z) : null;
      let bestD = 99;
      for (const [o, label] of [[it, 'PICK UP'], [bd, 'TAKE PART'], [bbd, 'TAKE PART'], [cbd, 'TAKE PART']]) if (o) { const d = Math.hypot(o.x - hero.x, o.z - hero.z) - (o === bd ? 1.0 : 0); if (d < bestD) { bestD = d; pk = label; } }
      if (!pk) pk = hero.weapon ? 'DROP' : '';
    }
    if (pk !== shownPick) { shownPick = pk; pickEl.textContent = pk; pickEl.classList.toggle('show', !!pk); }
    const ph = Math.round(hero.health);
    if (ph !== shownPH && pHealthEl) { shownPH = ph; pHealthEl.style.width = ph + '%'; }
    const wn = hero.weapon ? hero.weapon.name : 'Fists';
    if (wn !== shownW && weaponEl) { shownW = wn; weaponEl.textContent = wn; }
    const ab = $('btnAttack'); if (ab) { const t = partB.inCavern ? 'HIT' : 'ATTACK'; if (ab.textContent !== t) ab.textContent = t; }
    if (hero.armor !== shownArmor && armorEl) { shownArmor = hero.armor; armorEl.textContent = '\u25C6'.repeat(hero.armor) + '\u25C7'.repeat(CONFIG.ARMOR_MAX - hero.armor); armorEl.classList.toggle('show', hero.armor > 0); }
  }

  function start() {
    if (F.active) return;
    F.active = true;
    document.body.classList.add('freeroam');
    // the invisible road-edge walls only kept the drive straight; free-roam cars must be able to leave the road
    for (const b of world.boxes) if (b.driveOnly) b.disabled = true;
  }

  return {
    start, step, update, action, afterRespawn, vehicles, parkedSpots,
    get active() { return F.active; },
    get inCar() { return inCar(); }, get inGolfCart() { return !!(inCar() && F.cur && F.cur.golfCart); },
    get cur() { return F.cur; },
    get dead() { return F.dead; },
    playerPos,
    crowd, flock, props, pickups, cages, knockables,
    parkedInfo: parkedV.map((v, i) => ({ type: v.spec ? v.spec.type : null, x: +parkedSpots[i].x.toFixed(1), z: +parkedSpots[i].z.toFixed(1), where: parkedSpots[i].where })),
  };
}
