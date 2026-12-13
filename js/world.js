import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeBox, pointInTri } from './collision.js';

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

export async function loadWorld(config, scene, onProgress) {
  const loader = new GLTFLoader();
  const [gltf, colliderData] = await Promise.all([
    loader.loadAsync(config.WORLD_MODEL, (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); }),
    fetch(config.COLLIDERS).then((r) => r.json()),
  ]);
  const root = gltf.scene;
  const cache = new Map();
  const waterTris = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const cheap = mats.map((m) => cheapMaterial(m, cache));
    o.material = Array.isArray(o.material) ? cheap : cheap[0];
    o.frustumCulled = true;
    // collect lake triangles (flat, top-down) so we know when the car is in the water
    if (mats[0] && mats[0].name === 'lake_water') {
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      const v = new THREE.Vector3();
      const get = (i) => { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); return [v.x, v.z]; };
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const a = get(idx ? idx.getX(i) : i), b = get(idx ? idx.getX(i + 1) : i + 1), c = get(idx ? idx.getX(i + 2) : i + 2);
        waterTris.push({ a, b, c, minX: Math.min(a[0], b[0], c[0]), maxX: Math.max(a[0], b[0], c[0]), minZ: Math.min(a[1], b[1], c[1]), maxZ: Math.max(a[1], b[1], c[1]) });
      }
    }
  });
  // The town never moves, so glue the pieces that share a material (and sit close together)
  // into a few big meshes. Far fewer draw calls = smoother on phones.
  const buckets = new Map();
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const src = o.geometry, n = src.attributes.position.count;
    const g = new THREE.BufferGeometry();
    const f32 = (attr, size) => { const arr = new Float32Array(n * size); if (attr) for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) arr[i * size + k] = [attr.getX, attr.getY, attr.getZ][k].call(attr, i); return new THREE.BufferAttribute(arr, size); };
    g.setAttribute('position', f32(src.attributes.position, 3));
    g.setAttribute('normal', f32(src.attributes.normal, 3));
    g.setAttribute('uv', f32(src.attributes.uv ? { getX: (i) => src.attributes.uv.getX(i), getY: (i) => src.attributes.uv.getY(i) } : null, 2));
    const ix = new Uint32Array(src.index ? src.index.count : n);
    if (src.index) for (let i = 0; i < ix.length; i++) ix[i] = src.index.getX(i); else for (let i = 0; i < n; i++) ix[i] = i;
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.applyMatrix4(o.matrixWorld);
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new THREE.Vector3());
    const key = o.material.uuid + '|' + Math.floor(c.x / 160) + '|' + Math.floor(c.z / 160);
    if (!buckets.has(key)) buckets.set(key, { material: o.material, geos: [] });
    buckets.get(key).geos.push(g);
  }
  const town = new THREE.Group();
  for (const b of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(b.geos, false), b.material);
    mesh.matrixAutoUpdate = false;
    town.add(mesh);
    for (const g of b.geos) g.dispose();
  }
  town.updateMatrixWorld(true);
  scene.add(town);
  const root2 = town;

  const boxes = colliderData.boxes.map((b) => makeBox(b.x, b.z, b.hx, b.hz, b.yaw, b.kind, b.h));
  const circles = colliderData.circles.map((c) => ({ x: c.x, z: c.z, r: c.r }));
  const bounds = { minX: -235, maxX: 475, minZ: -295, maxZ: 210 };
  const inWater = (x, z) => {
    for (const t of waterTris) {
      if (x < t.minX || x > t.maxX || z < t.minZ || z > t.maxZ) continue;
      if (pointInTri(x, z, t.a, t.b, t.c)) return true;
    }
    return false;
  };
  return { root: root2, boxes, circles, bounds, inWater };
}
