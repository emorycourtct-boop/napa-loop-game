import * as THREE from 'three';
import { buildScubaPickup, vcMat } from './shapes.js';

// Scuba gear lying around (stand-in model + a faint blue light beam so you can spot it). One item = one set of gear.
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
export class ScubaSpots {
  constructor(scene, spots) {
    this.scene = scene; this.t = 0; this.spots = spots;
    const geo = buildScubaPickup(), mat = vcMat();
    this.items = spots.map((p) => {
      const mesh = new THREE.Mesh(geo, mat); mesh.scale.setScalar(1.5); scene.add(mesh);
      return { x: p.x, z: p.z, y: 0.15, bob: true, active: true, mesh, home: p };
    });
    const beam = new THREE.CylinderGeometry(0.1, 0.22, 7, 8, 1, true); beam.translate(0, 3.5, 0);
    this.beams = new THREE.InstancedMesh(beam, new THREE.MeshBasicMaterial({ color: 0x66e0ff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }), spots.length);
    this.beams.frustumCulled = false; scene.add(this.beams);
    this.reset();
  }
  reset() { this.items.forEach((it, i) => { it.x = it.home.x; it.z = it.home.z; it.y = 0.15; it.bob = true; it.active = true; it.mesh.visible = true; it.mesh.position.set(it.x, it.y, it.z); }); this._beams(); }
  nearest(x, z, range = 1.6, auto = false) {
    let best = null, bd = range;
    for (const it of this.items) { if (!it.active || (auto && it.noAuto)) continue; const d = Math.hypot(it.x - x, it.z - z); if (d < bd) { bd = d; best = it; } }
    return best;
  }
  take(it) { it.active = false; it.mesh.visible = false; this._beams(); }
  // put the gear back on the ground (floor = water bottom height if dropped in the water)
  drop(x, z, floorY = null) {
    const it = this.items.find((i) => !i.active); if (!it) return;
    it.active = true; it.x = x; it.z = z; it.bob = floorY === null; it.y = floorY === null ? 0.15 : floorY + 0.12; it.mesh.visible = true; it.mesh.position.set(x, it.y, z); it.noAuto = true;   // you just took it off: don't grab it again until you walk away
    this._beams();
  }
  _beams() {
    const m = new THREE.Matrix4();
    this.items.forEach((it, i) => { if (it.active && it.bob) this.beams.setMatrixAt(i, m.makeTranslation(it.x, 0, it.z)); else this.beams.setMatrixAt(i, HIDE); });
    this.beams.instanceMatrix.needsUpdate = true;
  }
  update(dt, hx = 0, hz = 0) {
    this.t += dt;
    for (const it of this.items) {
      if (!it.active) continue;
      if (it.noAuto && Math.hypot(it.x - hx, it.z - hz) > 1.8) it.noAuto = false;
      it.mesh.rotation.y += dt * 1.1;
      if (it.bob) it.mesh.position.y = it.y + Math.sin(this.t * 2.5 + it.x) * 0.06;
    }
  }
}
