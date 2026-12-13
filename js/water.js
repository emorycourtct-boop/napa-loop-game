import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Backyard pools: a raised rim, a blue floor, a see-through water surface and a little white door frame on the cage.
export const POOL_LEVEL = 0.28;
const tint = (geo, hex) => {
  geo.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
};
export function buildPools(scene, pools) {
  const solid = [], water = [];
  const box = (M, x, y, z, w, h, d, hex) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); g.applyMatrix4(M); solid.push(tint(g, hex)); };
  for (const p of pools) {
    const M = p.M, hx = p.hx, hz = p.hz, cx = p.lcx, cz = p.lcz, y0 = 0.02;
    box(M, cx, y0 + 0.175, cz - hz - 0.15, 2 * hx + 0.6, 0.35, 0.3, 0xeeeae0);
    box(M, cx, y0 + 0.175, cz + hz + 0.15, 2 * hx + 0.6, 0.35, 0.3, 0xeeeae0);
    box(M, cx - hx - 0.15, y0 + 0.175, cz, 0.3, 0.35, 2 * hz, 0xeeeae0);
    box(M, cx + hx + 0.15, y0 + 0.175, cz, 0.3, 0.35, 2 * hz, 0xeeeae0);
    box(M, cx, 0.05, cz, 2 * hx, 0.02, 2 * hz, 0x2fb7cf);
    const w = new THREE.PlaneGeometry(2 * hx, 2 * hz); w.rotateX(-Math.PI / 2); w.translate(cx, POOL_LEVEL, cz); w.applyMatrix4(M); w.deleteAttribute('uv'); water.push(w);
    if (p.door) {   // the doorway: two white posts and a top bar
      const dz = p.door.lz;
      box(M, p.door.lx - 0.95, 1.15, dz, 0.12, 2.3, 0.12, 0xf4f4f4);
      box(M, p.door.lx + 0.95, 1.15, dz, 0.12, 2.3, 0.12, 0xf4f4f4);
      box(M, p.door.lx, 2.3, dz, 2.0, 0.12, 0.12, 0xf4f4f4);
    }
  }
  if (!pools.length) return;
  const rim = new THREE.Mesh(mergeGeometries(solid, false), new THREE.MeshLambertMaterial({ vertexColors: true }));
  rim.matrixAutoUpdate = false; scene.add(rim);
  const surf = new THREE.Mesh(mergeGeometries(water, false), new THREE.MeshLambertMaterial({ color: 0x35b8e8, emissive: 0x0b3550, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }));
  surf.matrixAutoUpdate = false; surf.renderOrder = 2; scene.add(surf);
}

// A few reused rings that spread out on the water.
export class Ripples {
  constructor(scene, n = 10) {
    const geo = new THREE.RingGeometry(0.55, 0.72, 20); geo.rotateX(-Math.PI / 2);
    this.list = Array.from({ length: n }, () => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 3; scene.add(m); return { m, t: 9, s: 1 };
    });
    this.i = 0;
  }
  spawn(x, y, z, size = 1) {
    const r = this.list[this.i++ % this.list.length]; r.t = 0; r.s = size; r.m.position.set(x, y + 0.03, z); r.m.visible = true;
  }
  update(dt) {
    for (const r of this.list) {
      if (r.t > 1.2) continue;
      r.t += dt;
      if (r.t > 1.2) { r.m.visible = false; continue; }
      const k = r.t / 1.2;
      r.m.scale.setScalar((0.5 + k * 2.4) * r.s); r.m.material.opacity = (1 - k) * 0.7;
    }
  }
  clear() { for (const r of this.list) { r.t = 9; r.m.visible = false; } }
}
