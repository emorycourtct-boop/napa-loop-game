import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Build one mesh geometry out of many simple colored pieces (one draw call, colors stored per vertex).
// part: { g: geometry, c: color, p: [x,y,z], r: [rx,ry,rz] }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
export function colored(parts) {
  const geos = parts.map(({ g, c, p = [0, 0, 0], r = [0, 0, 0] }) => {
    let geo = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal'].includes(k)) geo.deleteAttribute(k);
    geo.applyMatrix4(_m.compose(_v.set(...p), _q.setFromEuler(_e.set(...r)), _one));
    const col = new THREE.Color(c), n = geo.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  });
  return mergeGeometries(geos, false);
}
export const vcMat = () => new THREE.MeshLambertMaterial({ vertexColors: true });
const B = (w, h, d, seg = 0) => new THREE.BoxGeometry(w, h, d, seg ? Math.max(1, Math.round(w / seg)) : 1, seg ? Math.max(1, Math.round(h / seg)) : 1, seg ? Math.max(1, Math.round(d / seg)) : 1);
const C = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
const S = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);

// ---------- cars (x = sideways, y = up, z = forward) ----------
// size: half width / half length used for crashing
export const CAR_TYPES = {
  sedan: { hw: 0.95, hl: 2.3, wheelR: 0.36, wheels: [[0.9, 1.45], [-0.9, 1.45], [0.9, -1.4], [-0.9, -1.4]] },
  suv: { hw: 1.0, hl: 2.4, wheelR: 0.43, wheels: [[0.95, 1.5], [-0.95, 1.5], [0.95, -1.5], [-0.95, -1.5]] },
  pickup: { hw: 1.0, hl: 2.65, wheelR: 0.42, wheels: [[0.95, 1.7], [-0.95, 1.7], [0.95, -1.65], [-0.95, -1.65]] },
  sports: { hw: 0.98, hl: 2.25, wheelR: 0.34, wheels: [[0.92, 1.4], [-0.92, 1.4], [0.92, -1.4], [-0.92, -1.4]] },
  van: { hw: 1.02, hl: 2.7, wheelR: 0.38, wheels: [[0.95, 1.75], [-0.95, 1.75], [0.95, -1.7], [-0.95, -1.7]] },
};
export function buildCarShape(type = 'sedan', color = 0xd8262b) {
  const T = CAR_TYPES[type] || CAR_TYPES.sedan;
  const glass = 0x25384f, dark = 0x1b2330, head = 0xfff2b0, tail = 0xff2a2a, D = 0.25;
  let parts;
  if (type === 'suv') parts = [
    { g: B(2.0, 0.75, 4.8, D), c: color, p: [0, 0.8, 0] }, { g: B(1.86, 0.7, 3.3, D), c: glass, p: [0, 1.5, -0.4] },
    { g: B(1.8, 0.1, 3.1, D), c: color, p: [0, 1.88, -0.4] }, { g: B(1.95, 0.15, 4.7), c: dark, p: [0, 0.38, 0] },
  ];
  else if (type === 'sports') parts = [
    { g: B(1.96, 0.42, 4.5, D), c: color, p: [0, 0.5, 0] }, { g: B(1.5, 0.4, 1.9, D), c: glass, p: [0, 0.92, -0.3] },
    { g: B(1.4, 0.07, 1.5, D), c: color, p: [0, 1.14, -0.35] }, { g: B(1.7, 0.05, 0.3), c: dark, p: [0, 0.95, -2.1] }, { g: B(1.9, 0.1, 4.4), c: dark, p: [0, 0.26, 0] },
  ];
  else if (type === 'van') parts = [
    { g: B(2.04, 1.75, 5.4, D), c: color, p: [0, 1.2, -0.1] }, { g: B(1.9, 0.6, 0.08), c: glass, p: [0, 1.55, 2.61] },
    { g: B(0.06, 0.5, 1.1), c: glass, p: [1.03, 1.55, 1.7] }, { g: B(0.06, 0.5, 1.1), c: glass, p: [-1.03, 1.55, 1.7] }, { g: B(1.95, 0.15, 5.2), c: dark, p: [0, 0.36, 0] },
  ];
  else if (type === 'pickup') parts = [
    { g: B(2.0, 0.65, 5.3, D), c: color, p: [0, 0.78, 0] }, { g: B(1.86, 0.65, 1.7, D), c: glass, p: [0, 1.42, 0.55] },
    { g: B(1.8, 0.1, 1.5, D), c: color, p: [0, 1.78, 0.55] }, { g: B(0.1, 0.4, 2.3, D), c: color, p: [0.95, 1.3, -1.45] },
    { g: B(0.1, 0.4, 2.3, D), c: color, p: [-0.95, 1.3, -1.45] }, { g: B(2.0, 0.4, 0.1, D), c: color, p: [0, 1.3, -2.6] },
    { g: B(1.95, 0.15, 5.2), c: dark, p: [0, 0.38, 0] },
  ];
  else parts = [
    { g: B(1.9, 0.55, 4.6, D), c: color, p: [0, 0.62, 0] }, { g: B(1.62, 0.5, 2.3, D), c: glass, p: [0, 1.15, -0.15] },
    { g: B(1.5, 0.08, 1.9, D), c: color, p: [0, 1.43, -0.15] }, { g: B(1.85, 0.12, 4.5), c: dark, p: [0, 0.3, 0] },
  ];
  const zf = T.hl + 0.01, ly = type === 'sedan' || type === 'sports' ? 0.62 : type === 'van' ? 0.8 : 0.85;
  parts.push({ g: B(0.4, 0.16, 0.06), c: head, p: [0.65, ly, zf] }, { g: B(0.4, 0.16, 0.06), c: head, p: [-0.65, ly, zf] },
    { g: B(0.4, 0.14, 0.06), c: tail, p: [0.65, ly + 0.08, -zf] }, { g: B(0.4, 0.14, 0.06), c: tail, p: [-0.65, ly + 0.08, -zf] });
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  body.add(new THREE.Mesh(colored(parts), vcMat()));
  const wGeo = C(T.wheelR, T.wheelR, 0.3, 12); wGeo.rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
  const wheels = [];
  for (const [x, z] of T.wheels) {
    const pivot = new THREE.Group(); pivot.position.set(x, T.wheelR, z); body.add(pivot);
    const w = new THREE.Mesh(wGeo, wMat); w.userData.noDamage = true; pivot.add(w);
    wheels.push({ pivot, mesh: w, front: z > 0 });
  }
  return { group: g, body, wheels, hw: T.hw, hl: T.hl };
}

// ---------- people (player, neighbors, monster) ----------
export function buildPerson(o = {}) {
  const skin = o.skin ?? 0xd9a47c, shirt = o.shirt ?? 0x2f6fd0, pants = o.pants ?? 0x2b2f3a, hair = o.hair ?? 0x3b2a1e, eyes = o.eyes ?? 0x222222;
  const mat = vcMat();
  const root = new THREE.Group(), hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const upper = colored([
    { g: B(0.44, 0.58, 0.24), c: shirt, p: [0, 0.31, 0] }, { g: S(0.125, 8, 6), c: skin, p: [0, 0.75, 0] },
    { g: new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), c: hair, p: [0, 0.77, -0.01] },
    { g: B(0.07, 0.03, 0.02), c: eyes, p: [0, 0.76, 0.12] },
  ]);
  const torso = new THREE.Mesh(upper, mat); hips.add(torso);
  const limb = (geo, px, py) => { const pv = new THREE.Group(); pv.position.set(px, py, 0); hips.add(pv); pv.add(new THREE.Mesh(geo, mat)); return pv; };
  const armGeo = colored([{ g: B(0.1, 0.56, 0.11), c: shirt, p: [0, -0.28, 0] }, { g: B(0.09, 0.1, 0.1), c: skin, p: [0, -0.6, 0] }]);
  const legGeo = colored([{ g: B(0.15, 0.86, 0.16), c: pants, p: [0, -0.43, 0] }, { g: B(0.15, 0.09, 0.26), c: 0x1a1a1a, p: [0, -0.9, 0.05] }]);
  const armL = limb(armGeo, 0.28, 0.57), armR = limb(armGeo, -0.28, 0.57), legL = limb(legGeo, 0.11, 0.02), legR = limb(legGeo, -0.11, 0.02);
  if (o.scale) root.scale.setScalar(o.scale);
  return {
    group: root, mat, armR, hips, legL, legR,
    animate(phase, amount, t, swing = -1, speed = 0, swim = 0) {
      const s = Math.sin(phase);
      legL.rotation.x = s * 0.8 * amount; legR.rotation.x = -s * 0.8 * amount;
      armL.rotation.x = -s * 0.7 * amount; armL.rotation.z = 0.06; armR.rotation.z = -0.06;
      // swing: 0..1 = attack in progress (raise, then chop down)
      if (swing >= 0) armR.rotation.x = swing < 0.35 ? -2.6 * (swing / 0.35) : -2.6 + 3.3 * ((swing - 0.35) / 0.65);
      else armR.rotation.x = s * 0.7 * amount;
      hips.position.y = 0.95 + Math.abs(Math.cos(phase)) * 0.05 * amount;
      torso.rotation.x = amount * 0.12;
      // swimming: front crawl (arms go round, legs kick, body rolls a little)
      if (swim > 0.02) {
        const a = phase * 0.7, k = Math.min(1, swim * 1.5);
        armL.rotation.x += (-a - armL.rotation.x) * k; armR.rotation.x += (-a - Math.PI - armR.rotation.x) * k;
        legL.rotation.x += (Math.sin(phase * 2.4) * 0.35 - legL.rotation.x) * k; legR.rotation.x += (-Math.sin(phase * 2.4) * 0.35 - legR.rotation.x) * k;
        hips.rotation.z = Math.sin(a) * 0.22 * swim; torso.rotation.x = 0;
      } else hips.rotation.z = 0;
    },
  };
}

// ---------- animals ----------
function quadruped(o) {
  const mat = vcMat(), root = new THREE.Group(), body = new THREE.Group(); body.position.y = o.legH; root.add(body);
  body.add(new THREE.Mesh(colored(o.parts), mat));
  const legGeo = colored([{ g: B(o.legW, o.legH, o.legW), c: o.legC, p: [0, -o.legH / 2, 0] }]);
  const legs = o.legs.map(([x, z]) => { const pv = new THREE.Group(); pv.position.set(x, 0, z); body.add(pv); pv.add(new THREE.Mesh(legGeo, mat)); return pv; });
  return {
    group: root, mat,
    animate(phase, amount, t, swing = -1) {
      const s = Math.sin(phase * 1.4) * 0.7 * amount;
      legs.forEach((l, i) => { l.rotation.x = (i === 0 || i === 3) ? s : -s; });
      body.rotation.x = swing >= 0 ? -Math.sin(swing * Math.PI) * 0.35 : 0;   // lunge
      body.position.y = o.legH + Math.abs(Math.cos(phase * 1.4)) * 0.04 * amount;
    },
  };
}
export const buildDog = () => quadruped({
  legH: 0.32, legW: 0.08, legC: 0x6b4423,
  legs: [[0.11, 0.25], [-0.11, 0.25], [0.11, -0.25], [-0.11, -0.25]],
  parts: [{ g: B(0.28, 0.26, 0.72), c: 0x8b5a2b, p: [0, 0.1, 0] }, { g: B(0.22, 0.22, 0.26), c: 0x8b5a2b, p: [0, 0.3, 0.42] },
    { g: B(0.12, 0.1, 0.16), c: 0x3a2a1a, p: [0, 0.25, 0.6] }, { g: B(0.06, 0.1, 0.04), c: 0x5a3a1b, p: [0.08, 0.45, 0.36] },
    { g: B(0.06, 0.1, 0.04), c: 0x5a3a1b, p: [-0.08, 0.45, 0.36] }, { g: B(0.05, 0.05, 0.3), c: 0x8b5a2b, p: [0, 0.2, -0.45], r: [-0.6, 0, 0] }],
});
// ---------- small critters (give pelts) and big animals (give weapons) ----------
export const buildRaccoon = () => quadruped({
  legH: 0.12, legW: 0.06, legC: 0x3a3a3a, legs: [[0.07, 0.17], [-0.07, 0.17], [0.07, -0.17], [-0.07, -0.17]],
  parts: [{ g: B(0.22, 0.2, 0.5), c: 0x7c7c80, p: [0, 0.1, 0] }, { g: B(0.16, 0.15, 0.18), c: 0x9a9aa0, p: [0, 0.16, 0.33] }, { g: B(0.17, 0.05, 0.05), c: 0x1c1c1c, p: [0, 0.19, 0.42] },
    { g: B(0.05, 0.05, 0.04), c: 0x1c1c1c, p: [0, 0.14, 0.43] }, { g: B(0.07, 0.07, 0.4), c: 0x55555a, p: [0, 0.14, -0.4], r: [0.3, 0, 0] }, { g: B(0.07, 0.08, 0.05), c: 0x1c1c1c, p: [0, 0.14, -0.55] }],
});
export const buildSquirrel = () => quadruped({
  legH: 0.08, legW: 0.04, legC: 0x7a4a22, legs: [[0.05, 0.12], [-0.05, 0.12], [0.05, -0.1], [-0.05, -0.1]],
  parts: [{ g: B(0.14, 0.14, 0.32), c: 0xa8662c, p: [0, 0.07, 0] }, { g: B(0.11, 0.11, 0.12), c: 0xb8763c, p: [0, 0.12, 0.2] }, { g: B(0.1, 0.34, 0.12), c: 0xc8884c, p: [0, 0.3, -0.22], r: [0.25, 0, 0] }],
});
export const buildBear = () => quadruped({
  legH: 0.42, legW: 0.2, legC: 0x3a2314, legs: [[0.24, 0.55], [-0.24, 0.55], [0.24, -0.55], [-0.24, -0.55]],
  parts: [{ g: B(0.78, 0.66, 1.4), c: 0x4b2e1a, p: [0, 0.2, 0] }, { g: B(0.5, 0.42, 0.42), c: 0x5a3a22, p: [0, 0.35, 0.85] }, { g: B(0.22, 0.16, 0.2), c: 0x2a1a10, p: [0, 0.27, 1.12] },
    { g: B(0.12, 0.12, 0.08), c: 0x4b2e1a, p: [0.18, 0.62, 0.8] }, { g: B(0.12, 0.12, 0.08), c: 0x4b2e1a, p: [-0.18, 0.62, 0.8] }, { g: B(0.1, 0.1, 0.06), c: 0xff3030, p: [0.12, 0.44, 1.04] }, { g: B(0.1, 0.1, 0.06), c: 0xff3030, p: [-0.12, 0.44, 1.04] }],
});
export const buildDeer = () => quadruped({
  legH: 0.7, legW: 0.07, legC: 0x6b4a28, legs: [[0.14, 0.4], [-0.14, 0.4], [0.14, -0.4], [-0.14, -0.4]],
  parts: [{ g: B(0.38, 0.42, 1.0), c: 0xb27a42, p: [0, 0.2, 0] }, { g: B(0.14, 0.5, 0.16), c: 0xb27a42, p: [0, 0.6, 0.5], r: [-0.4, 0, 0] }, { g: B(0.15, 0.17, 0.3), c: 0xc08a50, p: [0, 0.86, 0.68] },
    { g: B(0.06, 0.35, 0.05), c: 0xd9c9a0, p: [0.07, 1.1, 0.6], r: [0, 0, -0.4] }, { g: B(0.06, 0.35, 0.05), c: 0xd9c9a0, p: [-0.07, 1.1, 0.6], r: [0, 0, 0.4] }, { g: B(0.1, 0.12, 0.06), c: 0xffffff, p: [0, 0.3, -0.52] }],
});

// ---------- scuba gear (stand-in): lying on the ground, and worn ----------
export const buildScubaPickup = () => colored([
  { g: C(0.13, 0.13, 0.7, 8), c: 0xf2c230, p: [0, 0.14, 0], r: [0, 0, Math.PI / 2] }, { g: C(0.05, 0.05, 0.12, 6), c: 0x222222, p: [0.4, 0.14, 0], r: [0, 0, Math.PI / 2] },
  { g: B(0.3, 0.1, 0.22), c: 0x2a2a30, p: [0, 0.08, 0.5] }, { g: B(0.24, 0.07, 0.04), c: 0x39a8e8, p: [0, 0.1, 0.62] },
  { g: B(0.14, 0.03, 0.4), c: 0x1e90c8, p: [-0.2, 0.03, -0.55] }, { g: B(0.14, 0.03, 0.4), c: 0x1e90c8, p: [0.2, 0.03, -0.55] },
]);
// attaches to the person's body: tank on the back, mask on the face, fins on the feet. Returns toggle(on).
export function buildScubaWorn(look) {
  const hips = look.hips || look.group, parts = [];
  const body = new THREE.Mesh(colored([
    { g: C(0.09, 0.09, 0.55, 8), c: 0xf2c230, p: [-0.09, 0.32, -0.22] }, { g: C(0.09, 0.09, 0.55, 8), c: 0xf2c230, p: [0.09, 0.32, -0.22] }, { g: B(0.08, 0.06, 0.08), c: 0x222222, p: [0, 0.62, -0.22] },
    { g: B(0.26, 0.09, 0.05), c: 0x2a2a30, p: [0, 0.77, 0.125] }, { g: B(0.2, 0.06, 0.03), c: 0x39a8e8, p: [0, 0.77, 0.155] }, { g: B(0.3, 0.03, 0.26), c: 0x222222, p: [0, 0.8, 0] },
  ]), vcMat());
  hips.add(body); parts.push(body);
  const fin = colored([{ g: B(0.17, 0.03, 0.36), c: 0x1e90c8, p: [0, -0.9, 0.2] }, { g: B(0.17, 0.035, 0.05), c: 0x111111, p: [0, -0.9, 0.38] }]);
  for (const leg of [look.legL, look.legR]) if (leg) { const m = new THREE.Mesh(fin, vcMat()); leg.add(m); parts.push(m); }
  const meshes = parts;
  return { toggle(on) { for (const m of meshes) m.visible = on; }, meshes };
}
// a furry pelt for each armor slot (0 shoulders, 1 back cape, 2 belly wrap + tail); colored by the animal
export function buildPelts(look) {
  const hips = look.hips || look.group, slots = [];
  const geos = [
    colored([{ g: B(0.2, 0.1, 0.3), c: 0xffffff, p: [0.27, 0.6, 0] }, { g: B(0.2, 0.1, 0.3), c: 0xffffff, p: [-0.27, 0.6, 0] }]),
    colored([{ g: B(0.4, 0.5, 0.06), c: 0xffffff, p: [0, 0.34, -0.17] }]),
    colored([{ g: B(0.48, 0.16, 0.3), c: 0xffffff, p: [0, 0.1, 0] }, { g: B(0.08, 0.3, 0.1), c: 0xffffff, p: [0, -0.05, -0.2] }]),
  ];
  for (const g of geos) { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8a6a44 })); m.visible = false; hips.add(m); slots.push(m); }
  return slots;
}

// ---------- things you can hold (grip at 0,0,0, the long side points up +y) ----------
const wood = 0x8a6236, steel = 0x9aa2a8, darkSteel = 0x50565c;
const skinC = 0xd9a47c, redC = 0xa01418, woodTop = 0x8a6236;
export const WEAPON_SHAPES = {
  fists: () => null,
  // ---- round 9 everyday items ----
  crowbar: () => colored([{ g: C(0.025, 0.025, 0.8, 6), c: 0xc0392b, p: [0, 0.36, 0] }, { g: B(0.05, 0.14, 0.04), c: 0xc0392b, p: [0.05, 0.8, 0], r: [0, 0, -0.6] }, { g: B(0.05, 0.12, 0.04), c: 0xc0392b, p: [0.0, -0.06, 0], r: [0, 0, 0.5] }]),
  wrench: () => colored([{ g: B(0.05, 0.6, 0.025), c: 0xaab2b8, p: [0, 0.3, 0] }, { g: B(0.14, 0.1, 0.03), c: 0xaab2b8, p: [0, 0.64, 0] }, { g: B(0.04, 0.08, 0.035), c: 0x555555, p: [0, 0.66, 0] }, { g: B(0.12, 0.08, 0.03), c: 0xaab2b8, p: [0, -0.02, 0] }]),
  pan: () => colored([{ g: C(0.2, 0.2, 0.07, 12), c: 0x2b2b2b, p: [0, 0.42, 0] }, { g: B(0.05, 0.3, 0.03), c: 0x1a1a1a, p: [0, 0.1, 0] }, { g: C(0.17, 0.17, 0.01, 12), c: 0x555555, p: [0, 0.46, 0] }]),
  noodle: () => colored([{ g: C(0.06, 0.06, 1.4, 8), c: 0xff5fa2, p: [0, 0.66, 0] }, { g: C(0.065, 0.065, 0.12, 8), c: 0xfff06a, p: [0, 0.2, 0] }, { g: C(0.065, 0.065, 0.12, 8), c: 0x6ad0ff, p: [0, 1.1, 0] }]),
  torch: () => colored([{ g: C(0.025, 0.03, 1.5, 6), c: 0xb08a4a, p: [0, 0.7, 0] }, { g: C(0.07, 0.05, 0.22, 8), c: 0x3a2a1a, p: [0, 1.55, 0] }, { g: S(0.08, 6, 5), c: 0xff9a1f, p: [0, 1.72, 0] }]),
  pitchfork: () => colored([{ g: C(0.025, 0.025, 1.6, 6), c: wood, p: [0, 0.75, 0] }, { g: B(0.42, 0.04, 0.04), c: steel, p: [0, 1.55, 0] },
    ...[-0.18, -0.06, 0.06, 0.18].map((x) => ({ g: C(0.012, 0.018, 0.4, 5), c: steel, p: [x, 1.76, 0] }))]),
  sledge: () => colored([{ g: C(0.03, 0.035, 1.2, 6), c: wood, p: [0, 0.55, 0] }, { g: B(0.16, 0.2, 0.42), c: 0x4a4f55, p: [0, 1.2, 0] }]),
  broom: () => colored([{ g: C(0.02, 0.02, 1.4, 6), c: 0xc9a25a, p: [0, 0.85, 0] }, { g: B(0.36, 0.28, 0.08), c: 0xd8c27a, p: [0, 0.12, 0] }, { g: B(0.1, 0.08, 0.1), c: 0x777777, p: [0, 0.28, 0] }]),
  machete: () => colored([{ g: B(0.05, 0.22, 0.04), c: 0x3a2a1a, p: [0, 0.1, 0] }, { g: B(0.09, 0.7, 0.015), c: 0xd0d6da, p: [0.01, 0.56, 0] }, { g: B(0.07, 0.12, 0.015), c: 0xd0d6da, p: [0.02, 0.96, 0], r: [0, 0, 0.3] }]),
  axe: () => colored([{ g: C(0.028, 0.032, 1.1, 6), c: wood, p: [0, 0.5, 0] }, { g: B(0.05, 0.26, 0.3), c: steel, p: [0, 1.02, 0.1] }, { g: B(0.02, 0.3, 0.06), c: 0xe8eef2, p: [0, 1.02, 0.27] }]),
  cricket: () => colored([{ g: C(0.022, 0.022, 0.4, 6), c: 0x2a2a2a, p: [0, 0.2, 0] }, { g: B(0.12, 0.8, 0.05), c: 0xd9b36c, p: [0, 0.8, 0] }]),
  hockey: () => colored([{ g: B(0.05, 1.3, 0.03), c: 0x222222, p: [0, 0.65, 0] }, { g: B(0.05, 0.04, 0.34), c: 0xeeeeee, p: [0, 0.02, 0.15] }, { g: B(0.052, 0.3, 0.032), c: 0xffffff, p: [0, 1.15, 0] }]),
  gnome: () => colored([{ g: C(0.13, 0.16, 0.36, 8), c: 0x3a6fd8, p: [0, 0.18, 0] }, { g: S(0.11, 8, 6), c: 0xf1c9a5, p: [0, 0.44, 0] }, { g: C(0.005, 0.12, 0.26, 8), c: 0xd8262b, p: [0, 0.64, 0] }, { g: B(0.1, 0.12, 0.06), c: 0xeeeeee, p: [0, 0.36, 0.08] }]),
  bottle: () => colored([{ g: C(0.045, 0.045, 0.26, 8), c: 0x3b6b2a, p: [0, 0.13, 0] }, { g: C(0.018, 0.04, 0.12, 8), c: 0x3b6b2a, p: [0, 0.32, 0] }, { g: C(0.046, 0.046, 0.1, 8), c: 0xe8d27a, p: [0, 0.14, 0] }]),
  chainsaw: () => colored([{ g: B(0.16, 0.2, 0.36), c: 0xf28c1e, p: [0, 0.12, -0.05] }, { g: B(0.04, 0.12, 0.8), c: 0xb0b6ba, p: [0, 0.12, 0.5] }, { g: B(0.05, 0.14, 0.8), c: 0x555555, p: [0, 0.12, 0.5] }, { g: B(0.2, 0.04, 0.05), c: 0x222222, p: [0, 0.26, -0.02] }]),
  soda: () => colored([{ g: C(0.045, 0.045, 0.16, 10), c: 0xd8262b, p: [0, 0.08, 0] }, { g: C(0.046, 0.046, 0.05, 10), c: 0xf0f0f0, p: [0, 0.08, 0] }, { g: C(0.04, 0.04, 0.01, 10), c: 0xcccccc, p: [0, 0.165, 0] }]),
  medkit: () => colored([{ g: B(0.34, 0.22, 0.14), c: 0xf4f4f4, p: [0, 0.11, 0] }, { g: B(0.16, 0.05, 0.145), c: 0xe0202a, p: [0, 0.11, 0] }, { g: B(0.05, 0.16, 0.145), c: 0xe0202a, p: [0, 0.11, 0] }, { g: B(0.1, 0.03, 0.04), c: 0x333333, p: [0, 0.235, 0] }]),
  // ---- body parts (stylized block stand-ins; the red end is the cut) ----
  arm: () => colored([{ g: B(0.12, 0.12, 0.1), c: skinC, p: [0, 0.06, 0] }, { g: B(0.1, 0.42, 0.1), c: skinC, p: [0, 0.34, 0] }, { g: B(0.13, 0.5, 0.13), c: 0x2f6fd0, p: [0, 0.8, 0] }, { g: S(0.075, 6, 4), c: redC, p: [0, 1.06, 0] }]),
  leg: () => colored([{ g: B(0.14, 0.09, 0.26), c: 0x1a1a1a, p: [0, 0.05, 0.05] }, { g: B(0.15, 0.95, 0.16), c: 0x2b2f3a, p: [0, 0.6, 0] }, { g: S(0.09, 6, 4), c: redC, p: [0, 1.1, 0] }]),
  bone: () => colored([{ g: C(0.05, 0.05, 1.45, 6), c: 0xf2ecd8, p: [0, 0.65, 0] }, { g: S(0.12, 6, 5), c: 0xf2ecd8, p: [0.06, 0, 0] }, { g: S(0.12, 6, 5), c: 0xf2ecd8, p: [-0.06, 0, 0] },
    { g: S(0.15, 6, 5), c: 0xf2ecd8, p: [0.07, 1.4, 0] }, { g: S(0.15, 6, 5), c: 0xf2ecd8, p: [-0.07, 1.4, 0] }, { g: S(0.08, 6, 4), c: redC, p: [0, 1.52, 0] }]),
  antler: () => colored([{ g: C(0.025, 0.025, 1.9, 5), c: woodTop, p: [0, 0.75, 0] }, { g: B(0.06, 0.5, 0.06), c: 0xd9c9a0, p: [0, 1.8, 0] },
    ...[-1, 1].map((k) => ({ g: B(0.05, 0.45, 0.05), c: 0xd9c9a0, p: [k * 0.17, 1.95, 0], r: [0, 0, -k * 0.5] })),
    ...[-1, 1].map((k) => ({ g: B(0.04, 0.3, 0.04), c: 0xd9c9a0, p: [k * 0.32, 2.15, 0], r: [0, 0, -k * 0.2] })), { g: S(0.06, 6, 4), c: redC, p: [0, -0.2, 0] }]),
  horn: () => colored([{ g: C(0.015, 0.075, 1.6, 6), c: 0xe8dfc0, p: [0, 0.9, 0] }, { g: C(0.04, 0.075, 0.5, 6), c: 0xb9a878, p: [0, 0.25, 0] }, { g: S(0.085, 6, 4), c: redC, p: [0, -0.02, 0] }]),
  rake: () => colored([{ g: C(0.02, 0.02, 1.5, 5), c: wood, p: [0, 0.45, 0] }, { g: B(0.5, 0.04, 0.04), c: darkSteel, p: [0, 1.2, 0] },
    ...[-0.22, -0.11, 0, 0.11, 0.22].map((x) => ({ g: B(0.02, 0.12, 0.02), c: darkSteel, p: [x, 1.25, 0.05], r: [1.2, 0, 0] }))]),
  shovel: () => colored([{ g: C(0.022, 0.022, 1.1, 5), c: wood, p: [0, 0.35, 0] }, { g: B(0.12, 0.06, 0.04), c: wood, p: [0, -0.2, 0] }, { g: B(0.24, 0.32, 0.03), c: steel, p: [0, 1.05, 0] }]),
  blower: () => colored([{ g: B(0.26, 0.26, 0.34), c: 0xe8761e, p: [0, 0, 0] }, { g: C(0.05, 0.05, 0.8, 6), c: 0x333333, p: [0, 0.5, 0.05] }]),
  trimmer: () => colored([{ g: B(0.12, 0.3, 0.15), c: 0xf2c81e, p: [0, 0, 0] }, { g: B(0.07, 0.65, 0.02), c: steel, p: [0, 0.45, 0] }]),
  hose: () => colored([{ g: C(0.28, 0.28, 0.14, 10), c: 0x2f8f3a, p: [0, 0.3, 0], r: [0, 0, Math.PI / 2] }, { g: C(0.02, 0.02, 0.4, 5), c: 0x555555, p: [0, 0.05, 0] }]),
  mower: () => colored([{ g: B(0.5, 0.25, 0.6), c: 0xc62828, p: [0, 0.75, 0] }, { g: C(0.02, 0.02, 0.8, 5), c: 0x333333, p: [0, 0.3, 0] }, { g: C(0.25, 0.25, 0.08, 10), c: 0x222222, p: [0, 0.62, 0] }]),
  bat: () => colored([{ g: C(0.045, 0.02, 0.85, 7), c: 0xc9a06a, p: [0, 0.32, 0] }]),
  golf: () => colored([{ g: C(0.012, 0.012, 1.0, 5), c: steel, p: [0, 0.42, 0] }, { g: B(0.12, 0.06, 0.05), c: darkSteel, p: [0.04, 0.93, 0] }]),
  lid: () => colored([{ g: C(0.32, 0.32, 0.04, 12), c: 0x7a8288, p: [0, 0.05, 0.05], r: [Math.PI / 2, 0, 0] }, { g: B(0.12, 0.04, 0.04), c: 0x444444, p: [0, 0.05, 0] }]),
};

// ---------- breakable yard props (each type = one instanced mesh) ----------
export const PROP_SHAPES = {
  mailbox: () => colored([{ g: B(0.1, 1.0, 0.1), c: wood, p: [0, 0.5, 0] }, { g: B(0.24, 0.24, 0.46), c: 0x2b2b2b, p: [0, 1.1, 0] }, { g: B(0.02, 0.18, 0.05), c: 0xd62b2b, p: [0.13, 1.18, -0.1] }]),
  frond: () => colored([{ g: C(0.03, 0.045, 1.3, 6), c: 0x8a6a3a, p: [0, 0.55, 0] }, { g: B(0.5, 0.9, 0.04), c: 0x3f8a3a, p: [0, 1.45, 0] }, { g: B(0.8, 0.35, 0.03), c: 0x4f9a42, p: [0, 1.35, 0] }, { g: B(0.3, 0.4, 0.04), c: 0x357a32, p: [0, 2.0, 0] }]),
  lamppiece: () => colored([{ g: C(0.06, 0.08, 1.7, 7), c: 0x2f3a33, p: [0, 0.75, 0] }, { g: B(0.3, 0.16, 0.42), c: 0xfff1c2, p: [0, 1.65, 0] }]),
  flamingo: () => colored([{ g: S(0.16, 7, 5), c: 0xff6fa8, p: [0, 0.75, 0] }, { g: C(0.025, 0.03, 0.35, 5), c: 0xff6fa8, p: [0, 1.0, 0.1], r: [0.3, 0, 0] }, { g: S(0.06, 6, 4), c: 0xff6fa8, p: [0, 1.2, 0.16] }, { g: B(0.03, 0.03, 0.08), c: 0x222222, p: [0, 1.18, 0.24] }, { g: C(0.01, 0.01, 0.6, 4), c: 0x333333, p: [0.04, 0.3, 0] }, { g: C(0.01, 0.01, 0.6, 4), c: 0x333333, p: [-0.04, 0.3, 0] }]),
  trashcan: () => colored([{ g: C(0.3, 0.26, 0.85, 10), c: 0x3c6e3c, p: [0, 0.43, 0] }, { g: C(0.33, 0.33, 0.06, 10), c: 0x2e552e, p: [0, 0.88, 0] }]),
};
export const PROP_COLORS = { mailbox: [0x2b2b2b, 0x8a6236, 0xd62b2b], flamingo: [0xff6fa8, 0xff8fbc], trashcan: [0x3c6e3c, 0x2e552e] };
