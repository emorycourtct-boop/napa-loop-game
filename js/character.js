import * as THREE from 'three';
import { gltfLoader } from './gltf.js';
import { circleVsObb } from './collision.js';
import { buildPerson, buildScubaWorn, buildPelts } from './shapes.js';

// Push a round walker (player, neighbor, dog...) out of houses, cages, trees and cars.
export function resolveCircle(e, world, cars) {
  for (let pass = 0; pass < 2; pass++) {
    for (const b of world.boxes) {
      if (b.disabled || b.driveOnly) continue;   // road-edge walls only stop the car
      if (b.walls) { for (const w of b.walls) { const h = circleVsObb(e.x, e.z, e.r, w); if (h) { e.x += h.nx * h.depth; e.z += h.nz * h.depth; } } continue; }   // pool cage: walls with a door gap
      const h = circleVsObb(e.x, e.z, e.r, b); if (h) { e.x += h.nx * h.depth; e.z += h.nz * h.depth; }
    }
    for (const c of world.circles) { const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz), m = e.r + c.r; if (d < m && d > 1e-4) { e.x += dx / d * (m - d); e.z += dz / d * (m - d); } }
    if (cars) for (const car of cars) { const h = circleVsObb(e.x, e.z, e.r, car); if (h) { e.x += h.nx * h.depth; e.z += h.nz * h.depth; } }
  }
  const B = world.bounds; e.x = Math.max(B.minX, Math.min(B.maxX, e.x)); e.z = Math.max(B.minZ, Math.min(B.maxZ, e.z));
}

// A rigged .glb (with idle/walk/run animations if it has them)
async function loadPersonModel(url, height, forwardYaw) {
  const gltf = await gltfLoader().loadAsync(url);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  model.scale.setScalar(height / Math.max(0.01, box.max.y - box.min.y));
  box.setFromObject(model);
  model.position.y -= box.min.y;
  const holder = new THREE.Group(); holder.rotation.y = forwardYaw; holder.add(model);
  const root = new THREE.Group(); root.add(holder);
  const hand = new THREE.Group(); hand.position.set(-0.3, 1.0, 0.2); root.add(hand);
  const mixer = new THREE.AnimationMixer(model);
  const find = (re) => gltf.animations.find((a) => re.test(a.name));
  const clips = { idle: find(/idle|stand/i), walk: find(/walk/i), run: find(/run|jog/i), swim: find(/swim/i) };   // a clip named "swim" is used in the water
  const actions = {};
  for (const k in clips) if (clips[k]) { actions[k] = mixer.clipAction(clips[k]); actions[k].play(); actions[k].setEffectiveWeight(0); }
  let lastT = 0;
  return {
    group: root, armR: hand, handOffset: [0, 0, 0],
    animate(phase, amount, t, swing = -1, speed = 0, swim = 0) {
      const dt = Math.max(0, t - lastT); lastT = t;
      const sw = actions.swim ? swim : 0;
      const w = { idle: (1 - amount) * (1 - sw), walk: amount * (speed > 3.5 ? 0 : 1) * (1 - sw), run: amount * (speed > 3.5 ? 1 : 0) * (1 - sw), swim: sw };
      if (!actions.run) w.walk += w.run; if (!actions.walk) w.run += w.walk;
      for (const k in actions) actions[k].setEffectiveWeight(w[k]);
      mixer.update(dt);
      hand.rotation.x = swing >= 0 ? (swing < 0.35 ? -2.6 * swing / 0.35 : -2.6 + 3.3 * (swing - 0.35) / 0.65) : 0;
    },
  };
}

export class Character {
  constructor(config) {
    this.cfg = config; this.r = 0.35;
    this.x = 0; this.z = 0; this.yaw = 0; this.speed = 0; this.phase = 0; this.t = 0; this.amount = 0;
    this.health = 100; this.dead = false; this.hurtT = 9;
    this.weapon = null; this.weaponMesh = null; this.swingT = -1; this.onSwingHit = null;
    this.kx = 0; this.kz = 0;
    this.swimming = false; this.swimBlend = 0; this.waterY = 0; this.onWater = null;
    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 100);   // cuts the body off at the water line
    // diving + worn gear
    this.scuba = false; this.depth = 0; this.vy = 0; this.air = config.BREATH_AIR; this.airMax = config.BREATH_AIR; this.outOfAir = false; this.onOutOfAir = null;
    this.armor = 0; this.pelts = []; this.peltColors = [];
  }
  async load() {
    let built = null;
    if (this.cfg.CHARACTER_MODEL) {
      try { built = await loadPersonModel(this.cfg.CHARACTER_MODEL, this.cfg.CHARACTER_HEIGHT, this.cfg.CHARACTER_FORWARD_YAW); }
      catch (e) { console.warn('Character model failed, using the simple person instead:', e); }
    }
    this.look = built || buildPerson();
    this.group = this.look.group;
    this.gear = buildScubaWorn(this.look); this.gear.toggle(false);
    this.peltMeshes = buildPelts(this.look);
    this.group.traverse((o) => { if (o.isMesh && o.material) { for (const m of [].concat(o.material)) m.clippingPlanes = [this.clipPlane]; } });
    return this.group;
  }
  // swap Shelly's model for the scuba Shelly asset (Lenny: when he picks up the scuba gear)
  async useScubaModel(url = 'models/l1/shelly_scuba_web.glb') {
    if (this.scubaModelOn || !this.look) return;
    this.scubaModelOn = true;
    try {
      const built = await loadPersonModel(url, this.cfg.CHARACTER_HEIGHT, this.cfg.CHARACTER_FORWARD_YAW);
      const root = this.look.group;
      const oldKids = root.children.slice();
      for (const k of oldKids) k.visible = false;
      // built.group holds a rotated holder; move its children into the same root so position/yaw stay the same
      const holder = built.group.children[0];
      root.add(holder);
      built.group = root;
      built.armR = this.look.armR;
      holder.traverse((o) => { if (o.isMesh && o.material) for (const m of [].concat(o.material)) m.clippingPlanes = [this.clipPlane]; });
      const base = this.look;
      this.look = built;
      this.baseLook = base;
      this.scubaHolder = holder;
    } catch (e) { console.warn('scuba Shelly model failed', e); this.scubaModelOn = false; }
  }
  place(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.speed = 0; this.kx = this.kz = 0; this.sync(); }

  // hold a weapon (spec from CONFIG.WEAPONS) with its 3D model (or null for fists)
  hold(spec, mesh) {
    if (this.weaponMesh) this.look.armR.remove(this.weaponMesh);
    this.weapon = spec; this.weaponMesh = mesh;
    if (mesh) { mesh.position.set(0, -0.6, 0.02); mesh.rotation.set(Math.PI / 2, 0, 0); this.look.armR.add(mesh); }
  }
  // worn gear (separate from the held item)
  setScuba(on) {
    this.scuba = on; this.gear.toggle(on);
    this.airMax = on ? this.cfg.SCUBA_AIR : this.cfg.BREATH_AIR; this.air = this.airMax; this.outOfAir = false;
  }
  addArmor(color) {
    if (this.armor >= this.cfg.ARMOR_MAX) return false;
    this.peltColors[this.armor] = color; this.armor++; this._showPelts(); return true;
  }
  clearArmor() { this.armor = 0; this.peltColors = []; this._showPelts(); }
  _showPelts() { this.peltMeshes.forEach((m, i) => { m.visible = i < this.armor; if (i < this.armor) m.material.color.setHex(this.peltColors[i]); }); }
  attack() { if (this.swingT < 0 && !this.dead && !this.swimming) { this.swingT = 0; this._hitDone = false; return true; } return false; }
  hurt(amount, fromX, fromZ, push = 3) {
    if (this.dead || this.swimming) return;
    amount *= Math.pow(1 - this.cfg.ARMOR_PER_PIECE, this.armor);   // pelts soak up damage
    // armor breaks and disappears after two hits (Lenny, Dec 15): each hit breaks the top piece after its second hit
    if (this.armor > 0) {
      this.armorHits = (this.armorHits || 0) + 1;
      if (this.armorHits >= 2) { this.armorHits = 0; this.armor--; this.peltColors.pop(); this._showPelts(); if (this.onArmorBreak) this.onArmorBreak(this.armor); }
    }
    this.health = Math.max(0, this.health - amount); this.hurtT = 0;
    const dx = this.x - fromX, dz = this.z - fromZ, l = Math.hypot(dx, dz) || 1;
    this.kx += dx / l * push; this.kz += dz / l * push;
    if (this.onHurt) this.onHurt(amount);
  }

  // move = {x,y,len} from the joystick; camYaw = which way the camera looks
  // vert: +1 = dive, -1 = go up (while swimming)
  step(dt, move, camYaw, world, cars, vert = 0) {
    this.t += dt;
    const ox = this.x, oz = this.z;
    let want = 0, dx = 0, dz = 0;
    if (move.len > 0.08 && !this.dead) {
      // camera forward = (sin, cos), camera right = (-cos, sin)
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
      dx = fx * move.y + rx * move.x; dz = fz * move.y + rz * move.x;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      want = this.swimming ? this.cfg.SWIM_SPEED * Math.max(0.45, Math.min(1, move.len / 0.75)) : move.len > 0.75 ? this.cfg.RUN_SPEED : this.cfg.WALK_SPEED * Math.max(0.4, move.len / 0.75);
      if (this.sprinting && !this.swimming) want *= 2;   // hold SPRINT: 2x faster on foot
      if (this.swingT >= 0) want *= 0.5;
      const target = Math.atan2(dx, dz);
      let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, 12 * dt);
    }
    this.speed += (want - this.speed) * Math.min(1, 10 * dt);
    const nx = this.x + (dx * this.speed + this.kx) * dt, nz = this.z + (dz * this.speed + this.kz) * dt;
    this.kx *= Math.exp(-6 * dt); this.kz *= Math.exp(-6 * dt);
    this.x = nx; this.z = nz;
    resolveCircle(this, world, cars);
    // invisible anti-stuck net: if he pushes and barely moves for ~1.5 s (wedged in a corner or seam),
    // quietly slide him to the nearest open spot next to the obstacle. No message, no marker.
    if (!this.swimming && move.len > 0.08 && !this.dead) {
      const moved = Math.hypot(this.x - ox, this.z - oz);
      this._stuckT = moved < want * dt * 0.2 ? (this._stuckT || 0) + dt : 0;
      if (this._stuckT > 1.5) {
        const save = { x: this.x, z: this.z };
        let best = null;
        for (let r = 0.8; r <= 3.2 && !best; r += 0.6) for (let k = 0; k < 16; k++) {
          const a = Math.atan2(dx, dz) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
          const tx = save.x + Math.sin(a) * r, tz = save.z + Math.cos(a) * r;
          this.x = tx; this.z = tz; resolveCircle(this, world, cars);
          if (Math.hypot(this.x - tx, this.z - tz) < 0.02) { best = { x: tx, z: tz }; break; }
        }
        if (best) { this.x = best.x; this.z = best.z; } else { this.x = save.x; this.z = save.z; }
        this._stuckT = 0;
      }
    } else this._stuckT = 0;
    // water: lakes and backyard pools are swimmable
    let lvl = world.waterAt ? world.waterAt(this.x, this.z) : null;
    if (lvl === null && this.swimming && this.depth > 0.35) { this.x = ox; this.z = oz; this.kx = this.kz = 0; lvl = this.waterY; }   // underwater you can't swim out through the bank
    const sw = lvl !== null;
    if (sw) this.waterY = lvl;
    if (sw !== this.swimming) { this.swimming = sw; if (this.weaponMesh) this.weaponMesh.visible = !sw; if (this.onWater) this.onWater(sw, this.x, this.z, this.waterY); }
    this.swimBlend += ((sw ? 1 : 0) - this.swimBlend) * Math.min(1, 7 * dt);
    this._dive(dt, vert, world);
    if (this.swimming && this.swingT >= 0) this.swingT = -1;
    // swinging
    if (this.swingT >= 0) {
      this.swingT += dt / (this.weapon ? this.weapon.swing : 0.35);
      if (!this._hitDone && this.swingT >= 0.55) { this._hitDone = true; if (this.onSwingHit) this.onSwingHit(this.weapon); }
      if (this.swingT >= 1) this.swingT = -1;
    }
    // heal slowly when not hurt for a while
    this.hurtT += dt;
    if (!this.dead && this.hurtT > 5 && this.health < 100) this.health = Math.min(100, this.health + 4 * dt);
    this.phase += (this.speed * 2.7 + (this.swimming ? 2.4 : 0)) * dt;
    this.amount += (Math.min(1, this.speed / 2.5) - this.amount) * Math.min(1, 10 * dt);
    this.sync();
  }
  // up and down in the water. Without gear: a short dip, you float back up. With gear: go as deep as the bottom, lots of air.
  _dive(dt, vert, world) {
    const cfg = this.cfg;
    if (!this.swimming || this.dead) { this.depth = 0; this.vy = 0; this.air = Math.min(this.airMax, this.air + dt * this.airMax / 3); this.outOfAir = false; return; }
    const floor = world.floorAt ? world.floorAt(this.x, this.z) : null;
    const room = floor === null ? 3 : this.waterY - floor - 0.55;
    const maxD = Math.max(0, Math.min(this.scuba ? 99 : cfg.BREATH_MAX_DEPTH, room));
    if (this.outOfAir && this.air > this.airMax * 0.25) this.outOfAir = false;
    let v;
    if (this.air <= 0 && this.depth > 0) { v = -1.5; if (!this.outOfAir) { this.outOfAir = true; if (this.onOutOfAir) this.onOutOfAir(); } }   // out of air: float gently up (no harm)
    else if (this.outOfAir) v = -1.2;
    else if (vert > 0) v = cfg.DIVE_SPEED;
    else if (vert < 0) v = -cfg.DIVE_SPEED;
    else v = this.scuba ? 0 : (this.depth > 0 ? -0.9 : 0);   // without gear you bob back up
    this.vy += (v - this.vy) * Math.min(1, 8 * dt);
    this.depth = Math.max(0, Math.min(Math.max(maxD, 0), this.depth + this.vy * dt));
    if (this.depth > maxD) this.depth = Math.max(maxD, this.depth - 2 * dt);
    if (this.depth > 0.3) this.air = Math.max(0, this.air - dt);
    else this.air = Math.min(this.airMax, this.air + dt * this.airMax / (this.scuba ? 6 : 3));
  }
  sync() {
    if (!this.group) return;
    const b = this.swimBlend, th = b * 1.2;
    // swimming: lie forward on the water with the hips at the surface
    const sy = b * (this.waterY - this.depth - 0.95 * Math.cos(1.2) - 0.1), back = 0.8 * b;
    this.group.position.set(this.x - Math.sin(this.yaw) * back, sy, this.z - Math.cos(this.yaw) * back);
    this.group.rotation.set(this.dead ? -Math.PI / 2 : th, this.yaw, 0, 'YXZ');
    if (this.dead) this.group.position.y = this.waterY < -10 ? b * (this.waterY - this.depth) : Math.max(0.25, b * (this.waterY + 0.1));
    const k = Math.min(1, b * 3);
    const kd = Math.min(1, this.depth / 0.5);   // once he's under, nothing is cut off
    // underwater nothing is cut off, even when the water surface is far below ground (the cavern)
    this.clipPlane.constant = kd >= 1 ? 10000 : -((1 - k) * -50 + k * (this.waterY * (1 - kd) - 5 * kd));
    this.look.animate(this.phase, this.amount, this.t, this.swingT, this.speed, this.dead ? 0 : b);
  }
}
