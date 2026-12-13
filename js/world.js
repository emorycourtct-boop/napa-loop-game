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
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });

  const cageFrames = { geometry: null, material: null, matrices: [] };
  const buckets = new Map();
  for (const o of meshes) {
    const mat = cheapMaterial(o.material, cache);
    // lake triangles (flat, top-down) so we know when something is in the water
    if (mat.name === 'lake_water') {
      const pos = o.geometry.attributes.position, idx = o.geometry.index, v = new THREE.Vector3();
      const get = (i) => { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); return [v.x, v.z]; };
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const a = get(idx ? idx.getX(i) : i), b = get(idx ? idx.getX(i + 1) : i + 1), c = get(idx ? idx.getX(i + 2) : i + 2);
        waterTris.push({ a, b, c, minX: Math.min(a[0], b[0], c[0]), maxX: Math.max(a[0], b[0], c[0]), minZ: Math.min(a[1], b[1], c[1]), maxZ: Math.max(a[1], b[1], c[1]) });
      }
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
  const bounds = { minX: -235, maxX: 475, minZ: -295, maxZ: 210 };
  const inWater = (x, z) => {
    for (const t of waterTris) {
      if (x < t.minX || x > t.maxX || z < t.minZ || z > t.maxZ) continue;
      if (pointInTri(x, z, t.a, t.b, t.c)) return true;
    }
    return false;
  };
  return { root: town, boxes, circles, bounds, inWater, cageFrames };
}
