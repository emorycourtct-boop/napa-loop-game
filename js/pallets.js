import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Wooden pallets: they sit on the street, and burst into flying planks when hit fast enough.

// Plank layout of one pallet (sizes in meters, positions relative to pallet center, y = height of plank center)
const PARTS = [];
for (let i = 0; i < 5; i++) PARTS.push({ s: [1.2, 0.03, 0.1], p: [0, 0.13, -0.45 + i * 0.225] });   // top boards
for (let i = 0; i < 3; i++) PARTS.push({ s: [1.2, 0.03, 0.1], p: [0, 0.015, -0.45 + i * 0.45] });    // bottom boards
for (let i = 0; i < 3; i++) PARTS.push({ s: [0.1, 0.09, 1.0], p: [-0.5 + i * 0.5, 0.075, 0] });     // beams in the middle

export class Pallets {
  constructor(scene, config, onBreak) {
    this.scene = scene; this.cfg = config; this.onBreak = onBreak;
    this.items = []; this.debris = [];
    this.broken = 0;
    this.scale = config.PALLET_SCALE || 1;
    this.group = new THREE.Group(); scene.add(this.group);
  }

  async load(onProgress) {
    const gltf = await new GLTFLoader().loadAsync(this.cfg.PALLET_MODEL, (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); });
    this.template = gltf.scene;
    let wood = null;
    this.template.traverse((o) => {
      if (o.isMesh) {
        const old = o.material;
        wood = wood || old.map;
        o.material = new THREE.MeshLambertMaterial({ map: old.map, color: old.color });
      }
    });
    this.plankMat = new THREE.MeshLambertMaterial({ map: wood || null, color: wood ? 0xffffff : 0xb98a52 });
    const k = this.scale;
    this.plankGeos = PARTS.map((p) => new THREE.BoxGeometry(p.s[0] * k, p.s[1] * k, p.s[2] * k));
  }

  // place pallets (also used by "reset")
  spawn(list) {
    for (const it of this.items) this.group.remove(it.mesh);
    this.items = [];
    this.broken = 0;
    for (const d of this.debris) this.group.remove(d.mesh);
    this.debris = [];
    for (const p of list) {
      const mesh = this.template.clone(true);
      mesh.position.set(p.x, 0, p.z); mesh.rotation.y = p.yaw; mesh.scale.setScalar(this.scale);
      this.group.add(mesh);
      this.items.push({ x: p.x, z: p.z, yaw: p.yaw, mesh, broken: false });
    }
  }

  // check the car against each pallet
  update(dt, car) {
    for (const it of this.items) {
      if (it.broken) continue;
      const dx = it.x - car.x, dz = it.z - car.z;
      if (dx * dx + dz * dz > 9) continue;
      // pallet center in the car's own space
      const lx = dx * car.ax + dz * car.az, lz = dx * car.bx + dz * car.bz;
      const reach = 0.5 * this.scale;
      if (Math.abs(lx) < car.hx + reach && Math.abs(lz) < car.hz + reach) {
        if (car.speed >= this.cfg.PALLET_BREAK_SPEED) this._break(it, car);
      }
    }
    this._updateDebris(dt);
  }

  _break(it, car) {
    it.broken = true; this.broken++;
    this.group.remove(it.mesh);
    const c = Math.cos(it.yaw), s = Math.sin(it.yaw);
    const sp = car.speed;
    PARTS.forEach((part, i) => {
      const mesh = new THREE.Mesh(this.plankGeos[i], this.plankMat);
      const lx = part.p[0] * this.scale, lz = part.p[2] * this.scale;
      const px = it.x + lx * c + lz * s, pz = it.z - lx * s + lz * c;
      mesh.position.set(px, part.p[1] * this.scale, pz);
      mesh.rotation.y = it.yaw;
      this.group.add(mesh);
      const k = 0.55 + Math.random() * 0.5;
      this.debris.push({
        mesh, half: (part.s[1] / 2) * this.scale + 0.03, life: 0,
        vx: car.vx * k + (Math.random() - 0.5) * 4, vz: car.vz * k + (Math.random() - 0.5) * 4, vy: 2.5 + Math.random() * 3.5 + sp * 0.12,
        wx: (Math.random() - 0.5) * 14, wy: (Math.random() - 0.5) * 10, wz: (Math.random() - 0.5) * 14,
      });
    });
    while (this.debris.length > 90) { const d = this.debris.shift(); this.group.remove(d.mesh); }
    if (this.onBreak) this.onBreak(it, sp);
  }

  _updateDebris(dt) {
    for (const d of this.debris) {
      if (d.settled) continue;
      d.life += dt;
      d.vy -= 15 * dt;
      const m = d.mesh;
      m.position.x += d.vx * dt; m.position.y += d.vy * dt; m.position.z += d.vz * dt;
      m.rotation.x += d.wx * dt; m.rotation.y += d.wy * dt; m.rotation.z += d.wz * dt;
      if (m.position.y < d.half) {
        m.position.y = d.half;
        if (Math.abs(d.vy) > 1.2) d.vy = -d.vy * 0.32; else d.vy = 0;
        const f = Math.exp(-6 * dt);
        d.vx *= f; d.vz *= f; d.wx *= 0.7; d.wy *= 0.7; d.wz *= 0.7;
        // lay the plank flat on the ground
        const k = Math.min(1, 12 * dt), PI = Math.PI;
        m.rotation.x += (Math.round(m.rotation.x / PI) * PI - m.rotation.x) * k;
        m.rotation.z += (Math.round(m.rotation.z / PI) * PI - m.rotation.z) * k;
        if (d.vy === 0 && Math.hypot(d.vx, d.vz) < 0.1) d.settled = true;
        m.position.y = d.half - (d.settled ? 0.02 : 0);
      }
    }
  }
}
