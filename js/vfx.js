// Pooled lightweight impact & movement VFX, car headlight glow, and enemy wind-up telegraphs (Pass 1).
// Zero per-frame allocations in hot loops; single InstancedMesh draw call for all bursts.
import * as THREE from 'three';

let _glowTex = null;
function getGlowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 250, 225, 0.95)');
  g.addColorStop(0.32, 'rgba(255, 236, 185, 0.50)');
  g.addColorStop(0.7, 'rgba(255, 220, 150, 0.14)');
  g.addColorStop(1.0, 'rgba(255, 210, 130, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  _glowTex.needsUpdate = true;
  return _glowTex;
}

export class PooledVFX {
  constructor(scene, capacity = 160) {
    this.cap = capacity;
    this.cursor = 0;
    this.activeCount = 0;
    const geo = new THREE.IcosahedronGeometry(0.18, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.userData.__isVfx = true;
    scene.add(this.mesh);

    // Flat typed arrays — zero GC churn
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.px = new Float32Array(capacity);
    this.py = new Float32Array(capacity);
    this.pz = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.vz = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.scale0 = new Float32Array(capacity);
    this.scale1 = new Float32Array(capacity);
    this.rot = new Float32Array(capacity);
    this.spin = new Float32Array(capacity);

    // Pre-allocated scratch transforms
    this._m4 = new THREE.Matrix4();
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._euler = new THREE.Euler();
    this._scl = new THREE.Vector3();
    this._col = new THREE.Color();

    // Hide all slots initially
    this._m4.makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, this._m4);
      this.mesh.setColorAt(i, this._col.setRGB(1, 1, 1));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  _spawn(x, y, z, vx, vy, vz, life, grav, drag, s0, s1, spin, r, g, b) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.cap;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    this.grav[i] = grav; this.drag[i] = drag;
    this.scale0[i] = s0; this.scale1[i] = s1;
    this.rot[i] = Math.random() * 6.283;
    this.spin[i] = spin;
    this._col.setRGB(r, g, b);
    this.mesh.setColorAt(i, this._col);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dustPuff(x, y, z, vx = 0, vy = 0.7, vz = 0, scale = 0.85, dark = false) {
    const c = dark ? 0.42 : 0.82;
    this._spawn(
      x + (Math.random() - 0.5) * 0.25, y, z + (Math.random() - 0.5) * 0.25,
      vx + (Math.random() - 0.5) * 0.9, vy + Math.random() * 0.6, vz + (Math.random() - 0.5) * 0.9,
      0.42 + Math.random() * 0.25, -0.4, 2.6, scale * 0.55, scale * 1.65, (Math.random() - 0.5) * 3,
      c, c * 0.94, c * 0.84
    );
  }

  woodBurst(x, y, z, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = 2.2 + Math.random() * 4.5;
      const shade = 0.55 + Math.random() * 0.35;
      this._spawn(
        x + (Math.random() - 0.5) * 0.4, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.4,
        Math.cos(a) * sp, 2.4 + Math.random() * 3.8, Math.sin(a) * sp,
        0.55 + Math.random() * 0.35, 13.5, 0.8, 0.85, 0.2, (Math.random() - 0.5) * 14,
        0.78 * shade, 0.56 * shade, 0.32 * shade
      );
    }
  }

  sparkBurst(x, y, z, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = 3.0 + Math.random() * 5.8;
      this._spawn(
        x + (Math.random() - 0.5) * 0.25, y + Math.random() * 0.25, z + (Math.random() - 0.5) * 0.25,
        Math.cos(a) * sp, 1.8 + Math.random() * 4.2, Math.sin(a) * sp,
        0.24 + Math.random() * 0.22, 12.0, 1.5, 0.55, 0.05, (Math.random() - 0.5) * 18,
        1.0, 0.72 + Math.random() * 0.25, 0.2 + Math.random() * 0.3
      );
    }
  }

  hitBurst(x, y, z, heavy = false) {
    const n = heavy ? 11 : 6;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = (heavy ? 3.2 : 2.0) + Math.random() * 3.2;
      this._spawn(
        x + (Math.random() - 0.5) * 0.2, y + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2,
        Math.cos(a) * sp, 1.2 + Math.random() * 2.5, Math.sin(a) * sp,
        0.22 + Math.random() * 0.16, 9.5, 2.0, heavy ? 0.72 : 0.48, 0.05, (Math.random() - 0.5) * 14,
        1.0, heavy ? 0.55 : 0.85, heavy ? 0.18 : 0.45
      );
    }
  }

  splashBurst(x, y, z, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = 1.4 + Math.random() * 3.0;
      this._spawn(
        x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4,
        Math.cos(a) * sp, 2.2 + Math.random() * 3.0, Math.sin(a) * sp,
        0.45 + Math.random() * 0.3, 10.5, 1.2, 0.65, 0.15, (Math.random() - 0.5) * 8,
        0.72, 0.92, 1.0
      );
    }
  }

  update(dt) {
    let any = false;
    const cap = this.cap;
    const m4 = this._m4, pos = this._pos, quat = this._quat, euler = this._euler, scl = this._scl;
    for (let i = 0; i < cap; i++) {
      let l = this.life[i];
      if (l <= 0) continue;
      l -= dt;
      this.life[i] = l;
      any = true;
      if (l <= 0) {
        m4.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, m4);
        continue;
      }
      const damp = Math.exp(-this.drag[i] * dt);
      this.vx[i] *= damp;
      this.vz[i] *= damp;
      this.vy[i] -= this.grav[i] * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      this.rot[i] += this.spin[i] * dt;

      const t = 1 - l / this.maxLife[i];
      const s = this.scale0[i] + (this.scale1[i] - this.scale0[i]) * t;
      pos.set(this.px[i], this.py[i], this.pz[i]);
      euler.set(this.rot[i], this.rot[i] * 0.7, 0);
      quat.setFromEuler(euler);
      scl.set(s, s, s);
      m4.compose(pos, quat, scl);
      this.mesh.setMatrixAt(i, m4);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- Soft Additive Headlight Glow Sprites / Cones ----------
let _coneGeo = null;
export function attachHeadlights(carGroup, hx = 0.95, hz = 2.25, y = 0.68) {
  if (!carGroup || carGroup.getObjectByName('__headlights')) return null;
  const root = new THREE.Group();
  root.name = '__headlights';
  root.userData.__isVfx = true;
  const tex = getGlowTexture();
  const spriteMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: 0xfff2cc,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: 0xffecc2,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  if (!_coneGeo) {
    _coneGeo = new THREE.PlaneGeometry(1.7, 4.8);
    _coneGeo.rotateX(-Math.PI / 2);
  }
  const orbGeo = new THREE.PlaneGeometry(0.68, 0.44);

  for (const side of [-1, 1]) {
    const x = side * hx * 0.72;
    const orb = new THREE.Mesh(orbGeo, spriteMat);
    orb.position.set(x, y, hz + 0.08);
    orb.renderOrder = 3;
    root.add(orb);

    const cone = new THREE.Mesh(_coneGeo, coneMat);
    cone.position.set(x * 1.05, 0.08, hz + 2.55);
    cone.renderOrder = 2;
    root.add(cone);
  }
  carGroup.add(root);
  return root;
}

// ---------- Enemy Wind-Up Telegraph (Zero-Allocation Emissive + Anticipation) ----------
const _teleColor = new THREE.Color(0xc8280c);
const _teleZero = new THREE.Color(0x000000);

export function setTelegraph(group, active, amount = 1) {
  if (!group) return;
  const was = !!group.userData.__teleOn;
  if (!active && !was) return;

  if (!group.userData.__teleMats) {
    const list = [];
    group.traverse((o) => {
      if (!o.isMesh || !o.material || o.userData.__isContactShadow || o.userData.__isVfx) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m && m.emissive && !list.some((e) => e.m === m)) {
          list.push({ m, baseCol: m.emissive.clone(), baseInt: m.emissiveIntensity ?? 1 });
        }
      }
    });
    group.userData.__teleMats = list;
    group.userData.__teleBaseSy = group.scale.y;
  }

  const list = group.userData.__teleMats;
  if (active) {
    const k = Math.max(0, Math.min(1, amount));
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      it.m.emissive.copy(it.baseCol).lerp(_teleColor, 0.72 * k);
      it.m.emissiveIntensity = Math.max(it.baseInt, 0.55 * k);
    }
    group.scale.y = (group.userData.__teleBaseSy || 1) * (1 + 0.045 * k);
    group.userData.__teleOn = true;
  } else {
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      it.m.emissive.copy(it.baseCol);
      it.m.emissiveIntensity = it.baseInt;
    }
    if (group.userData.__teleBaseSy) group.scale.y = group.userData.__teleBaseSy;
    group.userData.__teleOn = false;
  }
}
