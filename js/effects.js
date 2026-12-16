import * as THREE from 'three';

// ---------- Flying bits (glass shards, wall chunks, metal bars) ----------
// Each kind is ONE instanced mesh (one draw call) with a fixed number of pieces that get reused.

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

class DebrisPool {
  constructor(scene, geometry, material, capacity, thickness) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < capacity; i++) this.mesh.setMatrixAt(i, HIDDEN);
    this.cap = capacity; this.next = 0; this.thick = thickness;
    this.items = new Array(capacity).fill(null);
    this.active = 0;
    scene.add(this.mesh);
  }
  spawn(x, y, z, vx, vy, vz, size, color) {
    const i = this.next; this.next = (this.next + 1) % this.cap;
    this.items[i] = { x, y, z, vx, vy, vz, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      wx: (Math.random() - .5) * 16, wy: (Math.random() - .5) * 12, wz: (Math.random() - .5) * 16, s: size, live: true };
    if (color && this.mesh.instanceColor !== undefined) this.mesh.setColorAt(i, color), this.mesh.instanceColor.needsUpdate = true;
    this._write(i);
  }
  _write(i) {
    const d = this.items[i];
    _q.setFromEuler(_e.set(d.rx, d.ry, d.rz)); _s.setScalar(d.s); _p.set(d.x, d.y, d.z);
    this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.cap; i++) {
      const d = this.items[i]; if (!d || !d.live) continue;
      any = true;
      d.vy -= 15 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
      const floor = this.thick * d.s * 0.5 + 0.01 + (DebrisPool.groundAt ? DebrisPool.groundAt(d.x, d.z) : 0);   // Level 2: hilly ground
      if (d.y < floor) {
        d.y = floor;
        d.vy = Math.abs(d.vy) > 1.2 ? -d.vy * 0.3 : 0;
        const f = Math.exp(-7 * dt); d.vx *= f; d.vz *= f; d.wx *= 0.6; d.wy *= 0.6; d.wz *= 0.6;
        const k = Math.min(1, 12 * dt), PI = Math.PI;     // lie flat
        d.rx += (Math.round(d.rx / PI) * PI - d.rx) * k; d.rz += (Math.round(d.rz / PI) * PI - d.rz) * k;
        if (d.vy === 0 && Math.hypot(d.vx, d.vz) < 0.08) d.live = false;
      }
      this._write(i);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { for (let i = 0; i < this.cap; i++) { this.items[i] = null; this.mesh.setMatrixAt(i, HIDDEN); } this.mesh.instanceMatrix.needsUpdate = true; }
}

function shardGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.35, 0.5, 0, -0.2, 0.05, 0, 0.55], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  return g;
}

export function setDebrisGround(fn) { DebrisPool.groundAt = fn; }
export class Debris {
  constructor(scene) {
    this.glass = new DebrisPool(scene, shardGeometry(), new THREE.MeshLambertMaterial({ color: 0xcdeeff, emissive: 0x2a4a60, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }), 420, 0.02);
    const chunkMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.chunks = new DebrisPool(scene, new THREE.BoxGeometry(1, 0.6, 0.8), chunkMat, 160, 0.6);
    this.chunks.mesh.setColorAt(0, new THREE.Color(0xffffff));   // turn on per-piece colors
    this.bars = new DebrisPool(scene, new THREE.BoxGeometry(0.06, 0.06, 1), new THREE.MeshLambertMaterial({ color: 0x3a3d40 }), 80, 0.06);
    this.pools = [this.glass, this.chunks, this.bars];
  }
  update(dt) { for (const p of this.pools) p.update(dt); }
  clear() { for (const p of this.pools) p.clear(); }
}

// ---------- Smoke, fire and dust (cheap point sprites) ----------

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

class PointCloud {
  constructor(scene, cap, size, additive, tex, grav = 0) {
    this.cap = cap; this.next = 0; this.grav = grav;
    this.pos = new Float32Array(cap * 3).fill(-999);
    this.col = new Float32Array(cap * 4);
    this.p = new Array(cap).fill(null);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, r, g, b, a) {
    const i = this.next; this.next = (this.next + 1) % this.cap;
    this.p[i] = { x, y, z, vx, vy, vz, life, t: 0, r, g, b, a };
  }
  update(dt) {
    for (let i = 0; i < this.cap; i++) {
      const q = this.p[i];
      if (!q) continue;
      q.t += dt;
      if (q.t >= q.life) { this.p[i] = null; this.pos[i * 3 + 1] = -999; this.col[i * 4 + 3] = 0; continue; }
      q.vy -= this.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vx *= 0.98; q.vz *= 0.98;
      const k = 1 - q.t / q.life;
      this.pos[i * 3] = q.x; this.pos[i * 3 + 1] = q.y; this.pos[i * 3 + 2] = q.z;
      this.col[i * 4] = q.r; this.col[i * 4 + 1] = q.g; this.col[i * 4 + 2] = q.b; this.col[i * 4 + 3] = q.a * k;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
  clear() { this.p.fill(null); this.pos.fill(-999); this.col.fill(0); }
}

export class Particles {
  constructor(scene) {
    const tex = softDot();
    this.smoke = new PointCloud(scene, 240, 2.4, false, tex);
    this.fire = new PointCloud(scene, 180, 1.3, true, tex);
    this.blood = new PointCloud(scene, 90, 0.5, false, tex, 9);      // small red splashes
    this.bubbles = new PointCloud(scene, 70, 0.4, false, tex, -0.9); // little bubbles that rise
  }
  bloodBurst(x, y, z, n = 10) {
    for (let i = 0; i < n; i++) this.blood.emit(x, y, z, (Math.random() - .5) * 4, 1.5 + Math.random() * 2.5, (Math.random() - .5) * 4, 0.7, 0.7, 0.04, 0.06, 0.95);
  }
  bubble(x, y, z) {
    this.bubbles.emit(x + (Math.random() - .5) * .5, y, z + (Math.random() - .5) * .5, (Math.random() - .5) * .3, 0.5 + Math.random() * 0.4, (Math.random() - .5) * .3, 2.2, 0.8, 0.95, 1, 0.8);
  }
  smokePuff(x, y, z, dark) {
    const c = dark ? 0.12 : 0.55;
    this.smoke.emit(x + (Math.random() - .5) * .4, y, z + (Math.random() - .5) * .4, (Math.random() - .5) * .6, 1.3 + Math.random(), (Math.random() - .5) * .6, 2.2, c, c, c, dark ? 0.75 : 0.5);
  }
  flame(x, y, z) {
    this.fire.emit(x + (Math.random() - .5) * .9, y, z + (Math.random() - .5) * 1.4, (Math.random() - .5) * .4, 1.8 + Math.random() * 1.5, (Math.random() - .5) * .4, 0.55, 1, 0.45 + Math.random() * 0.3, 0.1, 0.9);
  }
  dust(x, y, z, n) {
    for (let i = 0; i < n; i++) this.smoke.emit(x, y, z, (Math.random() - .5) * 5, Math.random() * 2.5, (Math.random() - .5) * 5, 1.4, 0.85, 0.8, 0.72, 0.6);
  }
  update(dt) { this.smoke.update(dt); this.fire.update(dt); this.blood.update(dt); this.bubbles.update(dt); }
  clear() { this.smoke.clear(); this.fire.clear(); this.blood.clear(); this.bubbles.clear(); }
}
