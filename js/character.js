import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { circleVsObb } from './collision.js';

// ---------- Simple low-poly person built in code (used until a real character model exists) ----------
function buildSimplePerson() {
  const root = new THREE.Group();
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const skin = lam(0xd9a47c), shirt = lam(0x2f6fd0), pants = lam(0x2b2f3a), shoe = lam(0x1a1a1a), hair = lam(0x3b2a1e);
  const hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const torso = add(hips, new THREE.BoxGeometry(0.44, 0.58, 0.24), shirt, 0, 0.31, 0);
  const head = add(hips, new THREE.SphereGeometry(0.125, 10, 8), skin, 0, 0.75, 0);
  add(head, new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 0.02, -0.01);
  add(head, new THREE.BoxGeometry(0.06, 0.03, 0.02), lam(0x222222), 0, 0.01, 0.12);   // eyes, so you can see where he looks
  const limb = (w, h, d, mat, px, py) => {
    const pivot = new THREE.Group(); pivot.position.set(px, py, 0); hips.add(pivot);
    add(pivot, new THREE.BoxGeometry(w, h, d), mat, 0, -h / 2, 0);
    return pivot;
  };
  const armL = limb(0.1, 0.56, 0.11, shirt, 0.28, 0.57), armR = limb(0.1, 0.56, 0.11, shirt, -0.28, 0.57);
  for (const a of [armL, armR]) add(a, new THREE.BoxGeometry(0.09, 0.1, 0.1), skin, 0, -0.6, 0);
  const legL = limb(0.15, 0.86, 0.16, pants, 0.11, 0.02), legR = limb(0.15, 0.86, 0.16, pants, -0.11, 0.02);
  for (const l of [legL, legR]) add(l, new THREE.BoxGeometry(0.15, 0.09, 0.26), shoe, 0, -0.9, 0.05);
  return {
    group: root,
    animate(phase, amount, idleT) {
      const s = Math.sin(phase);
      legL.rotation.x = s * 0.8 * amount; legR.rotation.x = -s * 0.8 * amount;
      armL.rotation.x = -s * 0.7 * amount; armR.rotation.x = s * 0.7 * amount;
      armL.rotation.z = 0.06; armR.rotation.z = -0.06;
      hips.position.y = 0.95 + Math.abs(Math.cos(phase)) * 0.05 * amount;
      torso.rotation.x = amount * 0.12;
      const breathe = 1 + Math.sin(idleT * 2.2) * 0.012 * (1 - amount);
      torso.scale.set(breathe, 1, breathe);
    },
  };
}

// A rigged .glb (with idle/walk/run animations if it has them)
async function loadPersonModel(url, height, forwardYaw) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  model.scale.setScalar(height / Math.max(0.01, box.max.y - box.min.y));
  box.setFromObject(model);
  model.position.y -= box.min.y;
  const holder = new THREE.Group(); holder.rotation.y = forwardYaw; holder.add(model);
  const root = new THREE.Group(); root.add(holder);
  const mixer = new THREE.AnimationMixer(model);
  const find = (re) => gltf.animations.find((a) => re.test(a.name));
  const clips = { idle: find(/idle|stand/i), walk: find(/walk/i), run: find(/run|jog/i) };
  const actions = {};
  for (const k in clips) if (clips[k]) { actions[k] = mixer.clipAction(clips[k]); actions[k].play(); actions[k].setEffectiveWeight(0); }
  let lastT = 0;
  return {
    group: root,
    animate(phase, amount, idleT, speed) {
      const dt = Math.max(0, idleT - lastT); lastT = idleT;
      const w = { idle: 1 - amount, walk: amount * (speed > 3.5 ? 0 : 1), run: amount * (speed > 3.5 ? 1 : 0) };
      if (!actions.run) w.walk += w.run; if (!actions.walk) w.run += w.walk;
      for (const k in actions) actions[k].setEffectiveWeight(w[k]);
      mixer.update(dt);
    },
  };
}

export class Character {
  constructor(config) {
    this.cfg = config; this.r = 0.35;
    this.x = 0; this.z = 0; this.yaw = 0; this.speed = 0; this.phase = 0; this.t = 0; this.amount = 0;
  }
  async load() {
    let built = null;
    if (this.cfg.CHARACTER_MODEL) {
      try { built = await loadPersonModel(this.cfg.CHARACTER_MODEL, this.cfg.CHARACTER_HEIGHT, this.cfg.CHARACTER_FORWARD_YAW); }
      catch (e) { console.warn('Character model failed, using the simple person instead:', e); }
    }
    this.look = built || buildSimplePerson();
    this.group = this.look.group;
    return this.group;
  }
  place(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.speed = 0; this.sync(); }

  // move = {x,y,len} from the joystick; camYaw = which way the camera looks
  step(dt, move, camYaw, world, car) {
    this.t += dt;
    let want = 0, dx = 0, dz = 0;
    if (move.len > 0.08) {
      // camera forward = (sin, cos), camera right = (-cos, sin)
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
      dx = fx * move.y + rx * move.x; dz = fz * move.y + rz * move.x;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      want = move.len > 0.75 ? this.cfg.RUN_SPEED : this.cfg.WALK_SPEED * Math.max(0.4, move.len / 0.75);
      const target = Math.atan2(dx, dz);
      let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, 12 * dt);
    }
    this.speed += (want - this.speed) * Math.min(1, 10 * dt);
    const nx = this.x + dx * this.speed * dt, nz = this.z + dz * this.speed * dt;
    if (!(world.inWater && world.inWater(nx, nz))) { this.x = nx; this.z = nz; }   // no swimming (yet)
    else this.speed *= 0.5;
    // bump into houses, cages, trees and the car
    for (let pass = 0; pass < 2; pass++) {
      for (const b of world.boxes) { if (b.disabled) continue; const h = circleVsObb(this.x, this.z, this.r, b); if (h) { this.x += h.nx * h.depth; this.z += h.nz * h.depth; } }
      for (const c of world.circles) { const ddx = this.x - c.x, ddz = this.z - c.z, d = Math.hypot(ddx, ddz), m = this.r + c.r; if (d < m && d > 1e-4) { this.x += ddx / d * (m - d); this.z += ddz / d * (m - d); } }
      if (car) { const h = circleVsObb(this.x, this.z, this.r, car); if (h) { this.x += h.nx * h.depth; this.z += h.nz * h.depth; } }
    }
    const B = world.bounds; this.x = Math.max(B.minX, Math.min(B.maxX, this.x)); this.z = Math.max(B.minZ, Math.min(B.maxZ, this.z));
    this.phase += this.speed * dt * 2.7;
    this.amount += (Math.min(1, this.speed / 2.5) - this.amount) * Math.min(1, 10 * dt);
    this.sync();
  }
  sync() {
    if (!this.group) return;
    this.group.position.set(this.x, 0, this.z); this.group.rotation.y = this.yaw;
    this.look.animate(this.phase, this.amount, this.t, this.speed);
  }
}
