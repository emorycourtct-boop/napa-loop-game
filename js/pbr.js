// Procedural PBR surface detail & soft ground contact shadows (Pass 1 — zero external downloads).
import * as THREE from 'three';

const TEX_CACHE = new Map();
let _shadowGeo = null;
let _shadowTex = null;

// Deterministic fast PRNG so procedural textures look identical across sessions
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function makeRepeatTex(canvas, repeatX = 4, repeatY = 4) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function buildSurfaceSet(kind) {
  if (TEX_CACHE.has(kind)) return TEX_CACHE.get(kind);
  const S = 256;
  const rng = mulberry32(
    kind === 'asphalt' ? 101 : kind === 'concrete' ? 202 : kind === 'grass' ? 303 :
    kind === 'forest' ? 404 : kind === 'wood' ? 505 : 606
  );

  const roughC = makeCanvas(S), bumpC = makeCanvas(S);
  const rCtx = roughC.getContext('2d'), bCtx = bumpC.getContext('2d');

  if (kind === 'asphalt') {
    // Dark asphalt aggregate + tire wear lanes + subtle micro-cracks
    rCtx.fillStyle = '#c8c8c8'; rCtx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#808080'; bCtx.fillRect(0, 0, S, S);
    // Subtle smoother tire-wear bands (darker roughness = slightly glossier)
    for (const x of [68, 188]) {
      const g = rCtx.createLinearGradient(x - 28, 0, x + 28, 0);
      g.addColorStop(0, 'rgba(120,120,120,0)');
      g.addColorStop(0.5, 'rgba(90,90,90,0.42)');
      g.addColorStop(1, 'rgba(120,120,120,0)');
      rCtx.fillStyle = g; rCtx.fillRect(x - 28, 0, 56, S);
    }
    // Fine mineral aggregate speckles
    for (let i = 0; i < 3200; i++) {
      const x = rng() * S, y = rng() * S, sz = 1 + rng() * 2;
      const v = 155 + Math.floor(rng() * 85);
      rCtx.fillStyle = `rgb(${v},${v},${v})`; rCtx.fillRect(x, y, sz, sz);
      const bv = 90 + Math.floor(rng() * 80);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`; bCtx.fillRect(x, y, sz, sz);
    }
    // Subtle branching hairline cracks
    bCtx.strokeStyle = 'rgba(30,30,30,0.65)'; bCtx.lineWidth = 1.2;
    rCtx.strokeStyle = 'rgba(245,245,245,0.5)'; rCtx.lineWidth = 1.4;
    for (let c = 0; c < 4; c++) {
      let cx = rng() * S, cy = rng() * S;
      bCtx.beginPath(); bCtx.moveTo(cx, cy);
      rCtx.beginPath(); rCtx.moveTo(cx, cy);
      for (let s = 0; s < 8; s++) {
        cx += (rng() - 0.5) * 34; cy += (rng() - 0.5) * 34;
        bCtx.lineTo(cx, cy); rCtx.lineTo(cx, cy);
      }
      bCtx.stroke(); rCtx.stroke();
    }
  } else if (kind === 'concrete') {
    // Sidewalk / basement concrete slab: trowel mottling + fine grit + faint expansion joints
    rCtx.fillStyle = '#d4d4d4'; rCtx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#828282'; bCtx.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) {
      const x = rng() * S, y = rng() * S, rad = 10 + rng() * 26;
      const v = 185 + Math.floor(rng() * 55);
      rCtx.fillStyle = `rgba(${v},${v},${v},0.22)`;
      rCtx.beginPath(); rCtx.arc(x, y, rad, 0, Math.PI * 2); rCtx.fill();
    }
    for (let i = 0; i < 2000; i++) {
      const x = rng() * S, y = rng() * S;
      const bv = 108 + Math.floor(rng() * 44);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`; bCtx.fillRect(x, y, 1.5, 1.5);
    }
    // Expansion joints
    bCtx.strokeStyle = 'rgba(42,42,42,0.55)'; bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(0, 128); bCtx.lineTo(S, 128);
    bCtx.moveTo(128, 0); bCtx.lineTo(128, S);
    bCtx.stroke();
  } else if (kind === 'grass') {
    // Lawn turf blade grain + organic tonal patches
    rCtx.fillStyle = '#dedede'; rCtx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#7c7c7c'; bCtx.fillRect(0, 0, S, S);
    for (let i = 0; i < 55; i++) {
      const x = rng() * S, y = rng() * S, rad = 14 + rng() * 32;
      const v = 190 + Math.floor(rng() * 55);
      rCtx.fillStyle = `rgba(${v},${v},${v},0.2)`;
      rCtx.beginPath(); rCtx.arc(x, y, rad, 0, Math.PI * 2); rCtx.fill();
    }
    for (let i = 0; i < 2600; i++) {
      const x = rng() * S, y = rng() * S, h = 3 + rng() * 6, dx = (rng() - 0.5) * 2.4;
      const bv = 90 + Math.floor(rng() * 90);
      bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`; bCtx.lineWidth = 1;
      bCtx.beginPath(); bCtx.moveTo(x, y); bCtx.lineTo(x + dx, y - h); bCtx.stroke();
    }
  } else if (kind === 'forest') {
    // Maine pine needles, dirt clumps, woodland litter
    rCtx.fillStyle = '#e0e0e0'; rCtx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#7a7a7a'; bCtx.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) {
      const x = rng() * S, y = rng() * S, rad = 1 + rng() * 3.5;
      const bv = 70 + Math.floor(rng() * 110);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.beginPath(); bCtx.arc(x, y, rad, 0, Math.PI * 2); bCtx.fill();
    }
    for (let i = 0; i < 900; i++) {
      const x = rng() * S, y = rng() * S, ang = rng() * Math.PI * 2, len = 4 + rng() * 8;
      const bv = 135 + Math.floor(rng() * 70);
      bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`; bCtx.lineWidth = 1;
      bCtx.beginPath(); bCtx.moveTo(x, y); bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); bCtx.stroke();
      const rv = 175 + Math.floor(rng() * 65);
      rCtx.strokeStyle = `rgb(${rv},${rv},${rv})`; rCtx.lineWidth = 1;
      rCtx.beginPath(); rCtx.moveTo(x, y); rCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); rCtx.stroke();
    }
  } else if (kind === 'wood') {
    // Cabin / hardwood planks: longitudinal wood grain + plank seams + subtle sheen variation
    rCtx.fillStyle = '#b4b4b4'; rCtx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#848484'; bCtx.fillRect(0, 0, S, S);
    const planks = 6, ph = S / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * ph;
      const pv = 155 + Math.floor(rng() * 50);
      rCtx.fillStyle = `rgb(${pv},${pv},${pv})`; rCtx.fillRect(0, y0, S, ph);
      // Grain lines along plank
      for (let g = 0; g < 18; g++) {
        const gy = y0 + rng() * ph;
        const bv = 105 + Math.floor(rng() * 52);
        bCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.55)`; bCtx.lineWidth = 0.8 + rng() * 1.1;
        bCtx.beginPath(); bCtx.moveTo(0, gy);
        bCtx.bezierCurveTo(S * 0.33, gy + (rng() - 0.5) * 3, S * 0.66, gy + (rng() - 0.5) * 3, S, gy);
        bCtx.stroke();
      }
      // Plank seam
      bCtx.fillStyle = 'rgba(36,36,36,0.75)'; bCtx.fillRect(0, y0, S, 1.5);
      rCtx.fillStyle = 'rgba(235,235,235,0.7)'; rCtx.fillRect(0, y0, S, 1.5);
    }
  } else {
    // Pool deck stone / patio tile grit
    rCtx.fillStyle = '#c0c0c0'; rCtx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#868686'; bCtx.fillRect(0, 0, S, S);
    const step = 64;
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        const v = 165 + Math.floor(rng() * 45);
        rCtx.fillStyle = `rgb(${v},${v},${v})`; rCtx.fillRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
    for (let i = 0; i < 1600; i++) {
      const x = rng() * S, y = rng() * S;
      const bv = 108 + Math.floor(rng() * 48);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`; bCtx.fillRect(x, y, 1.5, 1.5);
    }
    bCtx.strokeStyle = 'rgba(42,42,42,0.7)'; bCtx.lineWidth = 2;
    for (let k = 0; k <= S; k += step) {
      bCtx.beginPath(); bCtx.moveTo(k, 0); bCtx.lineTo(k, S); bCtx.stroke();
      bCtx.beginPath(); bCtx.moveTo(0, k); bCtx.lineTo(S, k); bCtx.stroke();
    }
  }

  const rep = kind === 'wood' ? 3 : kind === 'pool' ? 4 : 6;
  const set = {
    roughnessMap: makeRepeatTex(roughC, rep, rep),
    bumpMap: makeRepeatTex(bumpC, rep, rep),
    bumpScale: kind === 'asphalt' ? 0.032 : kind === 'wood' ? 0.025 : kind === 'concrete' ? 0.024 : 0.038,
    roughness: kind === 'wood' ? 0.72 : kind === 'pool' ? 0.76 : 0.9,
  };
  TEX_CACHE.set(kind, set);
  return set;
}

function classifySurface(mesh, mat, defaultGround = 'grass') {
  const tag = ((mesh.name || '') + ' ' + (mesh.parent && mesh.parent.name || '') + ' ' + (mat.name || '')).toLowerCase();
  if (/glass|window|water|pool_water|sky|leaf|leaves|palm|foliage|canopy|tinfoil|chrome|metal|skin|hair|shirt|pant|shoe|eye|head|arm|leg|car|tesla|wheel|tire|light|lamp|glow|flame|fire|smoke|shadow|screen|tv|picture|frame|art/.test(tag)) {
    return null;
  }
  if (/road|asphalt|street|driveway|lane|parking|pavement|highway/.test(tag)) return 'asphalt';
  if (/sidewalk|curb|concrete|basement|slab|cement|foundation|step|stair/.test(tag)) return 'concrete';
  if (/pool_deck|patio|tile|paver|stone|terrace|porch/.test(tag)) return 'pool';
  if (/wood|plank|cabin|hardwood|deck|floor|loft|beam|wall_wood|log/.test(tag)) return 'wood';
  if (/grass|lawn|yard|turf|meadow|green/.test(tag)) return 'grass';
  if (/terrain|ground|dirt|forest|woods|trail|path|soil|pine/.test(tag)) return defaultGround;

  // Color heuristic for large flat untextured horizontal surfaces (roads, lawns, concrete)
  if (!mat.map && mat.color && mesh.geometry) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    if (bb) {
      const dx = bb.max.x - bb.min.x, dy = bb.max.y - bb.min.y, dz = bb.max.z - bb.min.z;
      const flat = (dx > 2.5 || dz > 2.5) && dy < Math.max(dx, dz) * 0.25;
      if (flat) {
        const c = mat.color;
        if (c.g > c.r * 1.12 && c.g > c.b * 1.12) return defaultGround;
        if (c.r < 0.25 && c.g < 0.25 && c.b < 0.25) return 'asphalt';
        if (Math.abs(c.r - c.g) < 0.08 && Math.abs(c.g - c.b) < 0.08 && c.r > 0.35) return 'concrete';
        if (c.r > c.b * 1.25 && c.g > c.b * 1.08) return 'wood';
      }
    }
  }
  return null;
}

/**
 * Safely augments opaque world materials with procedural PBR roughness + bump maps
 * without overwriting existing diffuse maps or breaking transparency / wall-fade.
 */
export function enhanceWorldMaterials(root, opts = {}) {
  if (!root) return 0;
  const defaultGround = opts.defaultGround || 'grass';
  const forceKind = opts.forceKind || null;
  let count = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (o.isSkinnedMesh || o.userData.__isVfx || o.userData.__isContactShadow) return;
    const isArr = Array.isArray(o.material);
    const mats = isArr ? o.material : [o.material];
    for (let mi = 0; mi < mats.length; mi++) {
      let mat = mats[mi];
      if (!mat || mat.__pbrEnhanced) continue;
      if (mat.transparent || mat.opacity < 0.99 || mat.alphaMap || mat.alphaTest > 0) continue;
      const isStd = mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial;
      const isLamb = mat.isMeshLambertMaterial;
      if (!isStd && !isLamb) continue;
      if (isStd && (mat.emissiveIntensity > 0.5 || mat.metalness > 0.55)) continue;

      if (mat.map && mat.map.anisotropy < 4) {
        mat.map.anisotropy = 4;
        mat.map.needsUpdate = true;
      }

      const kind = forceKind || classifySurface(o, mat, defaultGround);
      if (!kind) continue;

      const set = buildSurfaceSet(kind);
      if (isLamb) {
        // Upgrade flat Lambert world surface to PBR MeshStandardMaterial preserving exact diffuse map/color
        const std = new THREE.MeshStandardMaterial({
          name: mat.name || '',
          color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
          map: mat.map || null,
          vertexColors: !!mat.vertexColors,
          side: mat.side,
          roughness: set.roughness,
          metalness: 0.02,
          roughnessMap: set.roughnessMap,
          bumpMap: set.bumpMap,
          bumpScale: set.bumpScale,
        });
        std.__pbrEnhanced = true;
        if (isArr) mats[mi] = std; else o.material = std;
        count++;
        continue;
      }
      let changed = false;
      if (!mat.roughnessMap) {
        mat.roughnessMap = set.roughnessMap;
        mat.roughness = Math.max(mat.roughness ?? 0.85, set.roughness);
        changed = true;
      }
      if (!mat.bumpMap && !mat.normalMap) {
        mat.bumpMap = set.bumpMap;
        mat.bumpScale = set.bumpScale;
        changed = true;
      }
      if (changed) {
        mat.__pbrEnhanced = true;
        mat.needsUpdate = true;
        count++;
      }
    }
  });
  return count;
}

// ---------- Soft Ground Contact Shadow Blobs ----------
function getContactShadowTexture() {
  if (_shadowTex) return _shadowTex;
  const c = makeCanvas(128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(8, 10, 14, 0.85)');
  g.addColorStop(0.45, 'rgba(8, 10, 14, 0.48)');
  g.addColorStop(0.78, 'rgba(8, 10, 14, 0.14)');
  g.addColorStop(1.0, 'rgba(8, 10, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _shadowTex = new THREE.CanvasTexture(c);
  _shadowTex.needsUpdate = true;
  return _shadowTex;
}

function getContactShadowGeo() {
  if (_shadowGeo) return _shadowGeo;
  _shadowGeo = new THREE.PlaneGeometry(2, 2);
  _shadowGeo.rotateX(-Math.PI / 2);
  return _shadowGeo;
}

export function makeContactShadow(radiusX = 0.5, radiusZ = 0.5, opacity = 0.44) {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const m = new THREE.Mesh(getContactShadowGeo(), mat);
  m.scale.set(radiusX, 1, radiusZ);
  m.renderOrder = 1;
  m.frustumCulled = false;
  m.userData.__isContactShadow = true;
  m.name = '__contactShadow';
  return m;
}

export function attachContactShadow(group, radiusX = 0.5, radiusZ = 0.5, y = 0.03, opacity = 0.44) {
  if (!group) return null;
  const existing = group.getObjectByName('__contactShadow');
  if (existing) return existing;
  const m = makeContactShadow(radiusX, radiusZ, opacity);
  m.position.y = y;
  group.add(m);
  return m;
}
