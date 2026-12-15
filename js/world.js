import * as THREE from 'three';
import { gltfLoader } from './gltf.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeBox, pointInTri } from './collision.js';
import { POOL_LEVEL, POOL_FLOOR, LAKE_FLOOR } from './water.js';

// Replace the fancy (heavy) materials with cheap ones that look fine on phones.
function cheapMaterial(old, cache) {
  if (cache.has(old)) return cache.get(old);
  const m = new THREE.MeshLambertMaterial({
    color: old.color ? old.color.clone() : 0xffffff,
    map: old.map || null,
    side: old.alphaTest > 0 ? THREE.DoubleSide : THREE.FrontSide,
    alphaTest: old.alphaTest || 0,
    name: old.name,
  });
  if (m.map) m.map.anisotropy = 4;
  cache.set(old, m);
  return m;
}

// Same shape, plain float attributes (position, normal, uv) + index, already moved into world space
function plainGeometry(src, matrix) {
  const n = src.attributes.position.count;
  const g = new THREE.BufferGeometry();
  const copy = (attr, size) => {
    const arr = new Float32Array(n * size);
    if (attr) for (let i = 0; i < n; i++) { arr[i * size] = attr.getX(i); arr[i * size + 1] = attr.getY(i); if (size > 2) arr[i * size + 2] = attr.getZ(i); }
    return new THREE.BufferAttribute(arr, size);
  };
  g.setAttribute('position', copy(src.attributes.position, 3));
  g.setAttribute('normal', copy(src.attributes.normal, 3));
  g.setAttribute('uv', copy(src.attributes.uv, 2));
  const ix = new Uint32Array(src.index ? src.index.count : n);
  if (src.index) for (let i = 0; i < ix.length; i++) ix[i] = src.index.getX(i); else for (let i = 0; i < n; i++) ix[i] = i;
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  if (matrix) g.applyMatrix4(matrix);
  return g;
}

const isCage = (o) => { for (let p = o; p; p = p.parent) if (/_poolcage$/.test(p.name)) return true; return false; };

let world_palms_root = null;
export async function loadWorld(config, scene, onProgress) {
  const loader = gltfLoader();
  const [gltf, colliderData] = await Promise.all([
    loader.loadAsync(config.WORLD_MODEL, (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); }),
    fetch(config.COLLIDERS).then((r) => r.json()),
  ]);
  const root = gltf.scene;
  const cache = new Map();
  const waterTris = [];
  const pools = [], roads = [], pavedTris = [];
  let lakeY = -0.3, lakeYn = 0, lakeYsum = 0;
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });

  const cageFrames = { geometry: null, material: null, matrices: [] };
  const palmGroups = new Map();
  const buckets = new Map();
  for (const o of meshes) {
    const mat = cheapMaterial(o.material, cache);
    // lake triangles (flat, top-down) so we know when something is in the water
    if (mat.name === 'lake_water') {
      const pos = o.geometry.attributes.position, idx = o.geometry.index, v = new THREE.Vector3();
      const get = (i) => { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); lakeYsum += v.y; lakeYn++; return [v.x, v.z]; };
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const a = get(idx ? idx.getX(i) : i), b = get(idx ? idx.getX(i + 1) : i + 1), c = get(idx ? idx.getX(i + 2) : i + 2);
        waterTris.push({ a, b, c, minX: Math.min(a[0], b[0], c[0]), maxX: Math.max(a[0], b[0], c[0]), minZ: Math.min(a[1], b[1], c[1]), maxZ: Math.max(a[1], b[1], c[1]) });
      }
    }
    // the paver deck of a pool cage: put a pool in the middle of it (the model has no backyard water)
    if (mat.name === 'pavers_warm' && isCage(o)) {
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, M = o.matrixWorld, e = M.elements;
      if (bb.max.x - bb.min.x > 6 && bb.max.x - bb.min.x < 20) {
        const lcx = (bb.min.x + bb.max.x) / 2, lcz = (bb.min.z + bb.max.z) / 2;
        const c = new THREE.Vector3(lcx, 0, lcz).applyMatrix4(M), d = new THREE.Vector3(lcx, 0, bb.min.z).applyMatrix4(M);
        pools.push({ M: M.clone(), lcx, lcz, hx: Math.min(3.1, (bb.max.x - bb.min.x) / 2 - 2.4), hz: Math.min(2.4, (bb.max.z - bb.min.z) / 2 - 1.6),
          x: c.x, z: c.z, ax: e[0], az: e[2], bx: e[8], bz: e[10], yaw: Math.atan2(-e[2], e[0]),
          door: { lx: lcx, lz: bb.min.z + 0.02, x: d.x, z: d.z } });
      }
    }
    // driveway / sidewalk triangles, to find where a driveway is
    if (mat.name === 'pavers_warm' || mat.name === 'concrete') {
      const pos = o.geometry.attributes.position, idx = o.geometry.index, v = new THREE.Vector3();
      const get = (i) => { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); return [v.x, v.z]; };
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) pavedTris.push([get(idx ? idx.getX(i) : i), get(idx ? idx.getX(i + 1) : i + 1), get(idx ? idx.getX(i + 2) : i + 2)]);
    }
    // road triangles, for the mini map
    if (mat.name === 'asphalt') {
      const pos = o.geometry.attributes.position, idx = o.geometry.index, v = new THREE.Vector3();
      const get = (i) => { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); return [v.x, v.z]; };
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) roads.push([get(idx ? idx.getX(i) : i), get(idx ? idx.getX(i + 1) : i + 1), get(idx ? idx.getX(i + 2) : i + 2)]);
    }
    // neighborhood palms stay separate (one instanced mesh per palm mesh) so a car can knock one over
    let palmNode = null;
    for (let q = o; q; q = q.parent) if (/^palm_/.test(q.name || '')) { palmNode = q; break; }
    if (palmNode) {
      let pg = palmGroups.get(palmNode);
      if (!pg) { pg = { name: palmNode.name, parts: [], base: palmNode.getWorldPosition(new THREE.Vector3()) }; palmGroups.set(palmNode, pg); }
      pg.parts.push({ geometry: o.geometry, matrix: o.matrixWorld.clone(), material: mat });
      continue;
    }
    // pool cage frames stay separate (one instanced mesh) so a broken one can disappear
    if (mat.name === 'details' && isCage(o)) {
      if (!cageFrames.geometry) { cageFrames.geometry = plainGeometry(o.geometry, null); cageFrames.material = mat; }
      cageFrames.matrices.push(o.matrixWorld.clone());
      continue;
    }
    // everything else never moves: glue pieces that share a material and sit close together (few draw calls)
    const g = plainGeometry(o.geometry, o.matrixWorld);
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new THREE.Vector3());
    const key = mat.uuid + '|' + Math.floor(c.x / 160) + '|' + Math.floor(c.z / 160);
    if (!buckets.has(key)) buckets.set(key, { material: mat, geos: [] });
    buckets.get(key).geos.push(g);
  }
  const town = new THREE.Group();
  for (const b of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(b.geos, false), b.material);
    mesh.matrixAutoUpdate = false;
    town.add(mesh);
    for (const g of b.geos) g.dispose();
  }
  const palms = [];
  if (palmGroups.size) {
    const palmRoot = new THREE.Group();
    const all = [...palmGroups.values()];
    const byMesh = new Map();
    all.forEach((pg, i) => { pg.parts.forEach((pt) => { const k = pt.geometry.uuid + '|' + pt.material.uuid; if (!byMesh.has(k)) byMesh.set(k, []); byMesh.get(k).push([i, pt]); }); });
    for (const list of byMesh.values()) {
      const im = new THREE.InstancedMesh(list[0][1].geometry, list[0][1].material, all.length);
      list.forEach(([i, pt]) => { im.setMatrixAt(i, pt.matrix); pt.im = im; });
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false;
      palmRoot.add(im);
    }
    palmRoot.updateMatrixWorld(true); scene.add(palmRoot);
    all.forEach((pg, i) => palms.push({ name: pg.name, x: pg.base.x, z: pg.base.z, index: i, base: pg.base.clone(), parts: pg.parts.map((pt) => ({ im: pt.im, orig: pt.matrix.clone() })) }));
    town.userData.palmRoot = palmRoot;
    scene.userData = scene.userData || {};
  }
  world_palms_root = town.userData.palmRoot || null;
  town.updateMatrixWorld(true);
  scene.add(town);

  // houses: the boxes were made a little small; grow them so the car stops at the wall
  const boxes = colliderData.boxes.map((b) => {
    const grow = b.kind === 'house' ? 0.2 : 0;
    const box = makeBox(b.x, b.z, b.hx + grow, b.hz + grow, b.yaw, b.kind, b.h);
    if (b.variant) { box.variant = b.variant; box.address = b.address; }
    return box;
  });
  const circles = colliderData.circles.map((c) => ({ x: c.x, z: c.z, r: c.r }));
  if (lakeYn) lakeY = lakeYsum / lakeYn;
  // walkers can go through the cage by the door: the cage becomes 4 wall pieces (2 ends + the back wall with a gap)
  for (const p of pools) {
    let best = null, bd = 5;
    for (const b of boxes) if (b.kind === 'cage') { const dd = Math.hypot(b.x - p.x, b.z - p.z); if (dd < bd) { bd = dd; best = b; } }
    p.cage = best;
    if (!best) continue;
    const W = (lx, lz, hx, hz) => { const q = new THREE.Vector3(lx, 0, lz).applyMatrix4(p.M); return makeBox(q.x, q.z, hx, hz, p.yaw, 'wall', 3); };
    best.walls = [W(-6.2, p.lcz + 0.5, 0.2, 6.4), W(6.2, p.lcz + 0.5, 0.2, 6.4), W(-3.65, p.door.lz, 2.75, 0.2), W(3.65, p.door.lz, 2.75, 0.2)];
    best.door = { x: p.door.x, z: p.door.z };
  }
  const bounds = { minX: -235, maxX: 475, minZ: -295, maxZ: 210 };
  // water height here (lake or backyard pool), or null if it is dry land
  const waterAt = (x, z) => {
    for (const p of pools) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz > 30) continue;
      const lx = dx * p.ax + dz * p.az, lz = dx * p.bx + dz * p.bz;
      if (Math.abs(lx) < p.hx && Math.abs(lz) < p.hz) return POOL_LEVEL;
    }
    for (const t of waterTris) {
      if (x < t.minX || x > t.maxX || z < t.minZ || z > t.maxZ) continue;
      if (pointInTri(x, z, t.a, t.b, t.c)) return lakeY;
    }
    return null;
  };
  const inWater = (x, z) => waterAt(x, z) !== null;
  // bottom height under the water here (pool floor or lake bottom), or null on land
  const floorAt = (x, z) => { const l = waterAt(x, z); return l === null ? null : l > 0.1 ? POOL_FLOOR : LAKE_FLOOR; };
  return { root: town, palms, palmRoot: world_palms_root, boxes, circles, bounds, inWater, waterAt, floorAt, pools, roads, pavedTris, lakeTris: waterTris, cageFrames };
}
