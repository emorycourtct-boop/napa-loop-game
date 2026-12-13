import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Backyard pools: a raised rim, a blue floor, a see-through water surface and a little white door frame on the cage.
export const POOL_LEVEL = 0.28;
export const POOL_FLOOR = -2.2;   // the pool goes this deep (below the deck)
export const LAKE_FLOOR = -3.5;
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
    // the deep part (under the ground: you only see it when you dive): floor + 4 walls
    const dh = 0.05 - POOL_FLOOR;
    box(M, cx, POOL_FLOOR - 0.05, cz, 2 * hx + 0.3, 0.1, 2 * hz + 0.3, 0x23a0b6);
    box(M, cx - hx - 0.05, POOL_FLOOR + dh / 2, cz, 0.1, dh, 2 * hz + 0.3, 0x5ccbdc); box(M, cx + hx + 0.05, POOL_FLOOR + dh / 2, cz, 0.1, dh, 2 * hz + 0.3, 0x5ccbdc);
    box(M, cx, POOL_FLOOR + dh / 2, cz - hz - 0.05, 2 * hx + 0.3, dh, 0.1, 0x5ccbdc); box(M, cx, POOL_FLOOR + dh / 2, cz + hz + 0.05, 2 * hx + 0.3, dh, 0.1, 0x5ccbdc);
    // a couple of things on the pool bottom (a toy ring and a coin stack)
    box(M, cx + (p.lcx > 0 ? 1 : -1) * 1.2, POOL_FLOOR + 0.06, cz + 0.6, 0.5, 0.1, 0.5, 0xff5a4a); box(M, cx - 1.4, POOL_FLOOR + 0.05, cz - 0.7, 0.3, 0.08, 0.3, 0xf2c230);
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

// ---------- the lake bottom: a sandy floor under the whole lake + rocks, weeds and sunken treasure ----------
export function buildLakeBottom(scene, tris, near) {
  if (!tris.length) return;
  const pos = new Float32Array(tris.length * 9);
  tris.forEach((t, i) => { const p = [t.a, t.b, t.c]; for (let k = 0; k < 3; k++) { pos[i * 9 + k * 3] = p[k][0]; pos[i * 9 + k * 3 + 1] = LAKE_FLOOR; pos[i * 9 + k * 3 + 2] = p[k][1]; } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
  const floor = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8c8a62, side: THREE.DoubleSide })); scene.add(floor);
  // decorations near the player's end of town only (cheap): pick random spots inside nearby lake triangles
  const cand = tris.filter((t) => Math.hypot((t.a[0] + t.b[0] + t.c[0]) / 3 - near.x, (t.a[1] + t.b[1] + t.c[1]) / 3 - near.z) < 160);
  const list = cand.length ? cand : tris;
  const pt = () => { const t = list[Math.floor(Math.random() * list.length)]; let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } return [t.a[0] + (t.b[0] - t.a[0]) * u + (t.c[0] - t.a[0]) * v, t.a[1] + (t.b[1] - t.a[1]) * u + (t.c[1] - t.a[1]) * v]; };
  const parts = [];
  const add = (geo, hex, x, y, z, ry = 0, sc = [1, 1, 1]) => {
    const gg = geo.index ? geo.toNonIndexed() : geo.clone(); gg.deleteAttribute('uv'); const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(...sc)); gg.applyMatrix4(m);
    const c = new THREE.Color(hex), n = gg.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    gg.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(gg);
  };
  const rock = new THREE.IcosahedronGeometry(1, 0), blade = new THREE.BoxGeometry(0.06, 1, 0.06), chest = new THREE.BoxGeometry(0.8, 0.45, 0.5), lid = new THREE.BoxGeometry(0.82, 0.12, 0.52);
  for (let i = 0; i < 40; i++) { const [x, z] = pt(), s = 0.25 + Math.random() * 0.7; add(rock, [0x6f6f6a, 0x5d6360, 0x7b756a][i % 3], x, LAKE_FLOOR + s * 0.3, z, Math.random() * 6, [s, s * 0.7, s * 0.9]); }
  for (let i = 0; i < 30; i++) { const [x, z] = pt(); for (let k = 0; k < 4; k++) { const h = 0.8 + Math.random() * 1.3; add(blade, [0x2f8f4a, 0x3fa85a, 0x226f3a][k % 3], x + (Math.random() - 0.5) * 0.5, LAKE_FLOOR + h / 2, z + (Math.random() - 0.5) * 0.5, 0, [1, h, 1]); } }
  const chests = [];
  for (let i = 0; i < 2; i++) { const [x, z] = pt(), ry = Math.random() * 6; add(chest, 0x7a4a22, x, LAKE_FLOOR + 0.22, z, ry); add(lid, 0xf2c230, x, LAKE_FLOOR + 0.5, z, ry); chests.push({ x, z }); }
  const deco = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshLambertMaterial({ vertexColors: true })); scene.add(deco);
  return { chests };
}
