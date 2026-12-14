import * as THREE from 'three';
import { WEAPON_SHAPES, PROP_SHAPES, PROP_COLORS, vcMat, colored } from './shapes.js';

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const mat = vcMat();

// Make the 3D model for a weapon entry from CONFIG.WEAPONS (built-in shape name, or a .glb path in "model")
export function weaponMesh(spec, gltfCache) {
  if (spec.model && gltfCache && gltfCache[spec.model]) return gltfCache[spec.model].clone(true);
  const make = WEAPON_SHAPES[spec.shape];
  const geo = make ? make() : colored([{ g: new THREE.BoxGeometry(0.06, 0.9, 0.06), c: spec.color ?? 0x888888, p: [0, 0.35, 0] }]);
  return geo ? new THREE.Mesh(geo, mat) : null;
}

// ---------- things lying around that you can pick up ----------
const GLOW_HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
export class Pickups {
  constructor(scene, config) {
    this.scene = scene; this.cfg = config; this.items = []; this.t = 0; this.spots = [];
    // one faint glowing disc under every item, all in ONE instanced mesh
    const geo = new THREE.CircleGeometry(0.55, 14); geo.rotateX(-Math.PI / 2);
    this.glow = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff1a0, transparent: true, opacity: 0.38, depthWrite: false }), 90);
    this.glow.frustumCulled = false; this.glow.renderOrder = 1; scene.add(this.glow);
    this._m = new THREE.Matrix4();
  }
  specOf(id) { return this.cfg.WEAPONS[id] || (this.cfg.HEALTH_PICKUPS[id] ? { ...this.cfg.HEALTH_PICKUPS[id], health: true } : null); }
  spawn(list) {   // list: [{ id, x, z }]
    for (const it of this.items) if (it.mesh.parent === this.scene) this.scene.remove(it.mesh);
    this.items = []; this.spots = list.map((p) => ({ ...p, taken: false, t: 0 }));
    for (const p of this.spots) this.drop(p.id, p.x, p.z, null, p);
  }
  drop(id, x, z, mesh, spot = null) {
    const spec = this.specOf(id);
    if (!spec) return;
    let m = mesh;
    if (!m) { m = spec.health ? new THREE.Mesh(WEAPON_SHAPES[id](), vcMat()) : weaponMesh(spec); }
    if (!m) return;
    m.position.set(x, 0.12, z); m.rotation.set(0, Math.random() * 6.28, spec.health ? 0 : Math.PI / 2, 'YXZ');
    this.scene.add(m);
    this.items.push({ id, spec, x, z, mesh: m, spot });
  }
  nearest(x, z, range = 1.6) {
    let best = null, bd = range;
    for (const it of this.items) { const d = Math.hypot(it.x - x, it.z - z); if (d < bd) { bd = d; best = it; } }
    return best;
  }
  take(it) {
    this.items = this.items.filter((i) => i !== it); this.scene.remove(it.mesh);
    if (it.spot) { it.spot.taken = true; it.spot.t = 0; }
    return it;
  }
  update(dt, px = 0, pz = 0) {   // slow spin + bob so you notice them; taken items come back later
    this.t += dt;
    for (const s of this.spots) {
      if (!s.taken) continue;
      s.t += dt;
      if (s.t > this.cfg.PICKUP_RESPAWN_SECONDS && Math.hypot(s.x - px, s.z - pz) > 25) { s.taken = false; this.drop(s.id, s.x, s.z, null, s); }
    }
    let i = 0;
    for (const it of this.items) {
      it.mesh.rotation.y += dt * 1.2; it.mesh.position.y = 0.14 + Math.sin(this.t * 3 + it.x) * 0.04;
      if (i < 90) { const k = 1 + Math.sin(this.t * 3 + it.x) * 0.12; this.glow.setMatrixAt(i++, this._m.makeScale(k, 1, k).setPosition(it.x, 0.05, it.z)); }
    }
    for (; i < 90; i++) this.glow.setMatrixAt(i, GLOW_HIDE);
    this.glow.instanceMatrix.needsUpdate = true;
    this.glow.material.opacity = 0.3 + Math.sin(this.t * 2.5) * 0.1;
  }
}

// ---------- breakable yard props: mailboxes, flamingos, trash cans (one instanced mesh per type) ----------
export class Props {
  constructor(scene, debris, particles, list) {
    this.debris = debris; this.particles = particles; this.list = list.map((p) => ({ ...p, alive: true }));
    this.meshes = {}; this.broken = 0;
    const byType = {};
    for (const p of this.list) (byType[p.type] ??= []).push(p);
    for (const type in byType) {
      const im = new THREE.InstancedMesh(PROP_SHAPES[type](), mat, byType[type].length);
      byType[type].forEach((p, i) => { p.idx = i; p.matrix = new THREE.Matrix4().compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw || 0), new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, p.matrix); });
      im.computeBoundingSphere();
      scene.add(im); this.meshes[type] = im;
    }
  }
  near(x, z, range) { return this.list.filter((p) => p.alive && Math.hypot(p.x - x, p.z - z) < range); }
  smash(p, fromX, fromZ, power = 4, sfx) {
    if (!p.alive) return;
    p.alive = false; this.broken++;
    const im = this.meshes[p.type]; im.setMatrixAt(p.idx, HIDDEN); im.instanceMatrix.needsUpdate = true;
    const dx = p.x - fromX, dz = p.z - fromZ, l = Math.hypot(dx, dz) || 1;
    const cols = PROP_COLORS[p.type].map((c) => new THREE.Color(c));
    for (let i = 0; i < 9; i++) this.debris.chunks.spawn(p.x, 0.4 + Math.random() * 0.7, p.z, dx / l * power * (0.5 + Math.random()) + (Math.random() - .5) * 2, 2 + Math.random() * 3, dz / l * power * (0.5 + Math.random()) + (Math.random() - .5) * 2, 0.08 + Math.random() * 0.14, cols[i % cols.length]);
    this.particles.dust(p.x, 0.6, p.z, 6);
    if (sfx) sfx.crash(0.3);
  }
  reset() {
    for (const p of this.list) { p.alive = true; this.meshes[p.type].setMatrixAt(p.idx, p.matrix); }
    for (const t in this.meshes) this.meshes[t].instanceMatrix.needsUpdate = true;
    this.broken = 0;
  }
}
