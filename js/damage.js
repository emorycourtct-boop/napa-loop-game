import * as THREE from 'three';

// Every car damage object, so the on-screen fire countdown can be drawn (Level 1 and Level 2).
const ALL_CAR_DAMAGE = new Set();
let fireEl = null;
function showFireCountdown() {
  if (typeof document === 'undefined') return;
  let best = null;
  for (const d of ALL_CAR_DAMAGE) if (d.stolenRule && d.wrecked && !d.exploded && d.fireDelay) { const left = d.fireDelay - d.burnClock; if (best === null || left < best) best = left; }
  if (best === null) { if (fireEl) fireEl.style.display = 'none'; return; }
  if (!fireEl) {
    fireEl = document.createElement('div'); fireEl.id = 'fireCountdown';
    fireEl.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:14;pointer-events:none;padding:6px 14px;border-radius:12px;background:rgba(120,20,0,.78);color:#fff;font:900 20px system-ui,sans-serif;text-align:center;text-shadow:0 2px 4px #000;display:none';
    document.body.appendChild(fireEl);
  }
  fireEl.style.display = 'block';
  fireEl.innerHTML = 'CAR ON FIRE!<br>GET AWAY! ' + Math.max(0, Math.ceil(best));
}


// Car damage that works on ANY car model (the simple box car or a Tesla .glb later):
// - dents: vertices near the hit point get pushed in (each hit adds more)
// - paint gets darker/sootier
// - smoke when hurt, black smoke when badly hurt, fire when wrecked
export class CarDamage {
  constructor(car, particles) {
    this.car = car; this.particles = particles;
    this.health = 100; this.wrecked = false;
    // Dec 19 playtest (Lenny): any car Shelly has stolen catches fire after 3 hits, then burns for 5 s before it blows up.
    this.stolenRule = true; this.stolenHits = 0; this.fireDelay = 5;   // Dec 19: 3 hits -> fire, 5 s -> explosion (all cars Shelly can steal, Levels 1 and 2)
    this.burnClock = 0; ALL_CAR_DAMAGE.add(this);
    this.parts = []; this.mats = [];
    this.smokeT = 0;
  }

  // call once after the car model is built/loaded
  attach(body) {
    body.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
    const seenMat = new Set();
    body.traverse((o) => {
      if (!o.isMesh || o.userData.noDamage) return;
      // own copies so dents/paint don't affect other things using the same geometry/material
      o.geometry = o.geometry.clone();
      // compressed (quantized) models store positions as integers: turn them back into plain floats so dents work
      const pa = o.geometry.attributes.position;
      if (!(pa.array instanceof Float32Array) || pa.isInterleavedBufferAttribute) {
        const f = new Float32Array(pa.count * 3);
        for (let i = 0; i < pa.count; i++) { f[i * 3] = pa.getX(i); f[i * 3 + 1] = pa.getY(i); f[i * 3 + 2] = pa.getZ(i); }
        o.geometry.setAttribute('position', new THREE.BufferAttribute(f, 3));
      }
      const toBody = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const pos = o.geometry.attributes.position;
      this.parts.push({ mesh: o, toLocal: toBody.clone().invert(), orig: pos.array.slice(), scale: new THREE.Vector3().setFromMatrixScale(toBody).x || 1 });
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const cloned = mats.map((m) => { const c = m.clone(); this.mats.push({ m: c, color: c.color ? c.color.clone() : null }); return c; });
      o.material = Array.isArray(o.material) ? cloned : cloned[0];
    });
  }

  // point / dir are in the car's own space (x = left, z = forward, y = up); dir points INTO the car
  hit(point, dir, impact, amount) {
    if (amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    if (this.stolenRule && !this.wrecked) {
      this.stolenHits++;
      // health bar shows the 3 hits: 100 -> 67 -> 33 -> 0 (on fire)
      this.health = Math.min(this.health, Math.max(0, 100 * (1 - this.stolenHits / 3)));
      if (this.stolenHits >= 3) this.health = 0;
    }
    const radius = 0.9 + Math.min(0.9, impact * 0.05);
    const depth = Math.min(0.45, 0.08 + impact * 0.025);
    const p = new THREE.Vector3(), d = new THREE.Vector3(), v = new THREE.Vector3();
    for (const part of this.parts) {
      p.copy(point).applyMatrix4(part.toLocal);
      d.copy(dir).transformDirection(part.toLocal);
      const R = radius / part.scale, D = depth / part.scale, maxMove = 0.6 / part.scale;
      const a = part.mesh.geometry.attributes.position, arr = a.array, o = part.orig;
      let changed = false;
      for (let i = 0; i < a.count; i++) {
        v.set(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]);
        const dist = v.distanceTo(p);
        if (dist >= R) continue;
        const f = (1 - dist / R) ** 2;
        // crumple: same original spot always gets the same bumpiness
        const h = Math.sin(o[i * 3] * 12.9898 + o[i * 3 + 1] * 78.233 + o[i * 3 + 2] * 37.719) * 43758.5453;
        const rough = 0.7 + 0.6 * (h - Math.floor(h));
        v.addScaledVector(d, D * f * rough);
        v.y -= D * f * 0.35;           // squash down a little too
        // never move too far from the original shape
        const ox = v.x - o[i * 3], oy = v.y - o[i * 3 + 1], oz = v.z - o[i * 3 + 2], len = Math.hypot(ox, oy, oz);
        if (len > maxMove) { const k = maxMove / len; v.set(o[i * 3] + ox * k, o[i * 3 + 1] + oy * k, o[i * 3 + 2] + oz * k); }
        arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z; changed = true;
      }
      if (changed) { a.needsUpdate = true; part.mesh.geometry.computeVertexNormals(); }
    }
    if (!this.exploded) this._paint();
    if (this.health <= 0 && !this.wrecked) { this.wrecked = true; if (this.onWrecked) this.onWrecked(); }
  }

  _paint() {
    const k = Math.min(0.92, (1 - this.health / 100) * 0.75 + (this.wrecked ? 0.2 : 0));
    const soot = new THREE.Color(0x1a1a1a);
    for (const { m, color } of this.mats) if (color && m.color) m.color.copy(color).lerp(soot, k);
  }

  // after the explosion: a black burnt shell
  burnOut() {
    this.health = 0; this.wrecked = true; this.burntT = 0;
    for (const { m } of this.mats) if (m.color) m.color.setHex(0x161616);
  }

  repair() {
    this.stolenHits = 0; this.burnClock = 0;
    this.exploded = false; this.burntT = 0;
    this.health = 100; this.wrecked = false;
    for (const part of this.parts) { const a = part.mesh.geometry.attributes.position; a.array.set(part.orig); a.needsUpdate = true; part.mesh.geometry.computeVertexNormals(); }
    this._paint();
  }

  // smoke / fire from the hood
  update(dt) {
    if (this.wrecked && !this.exploded) this.burnClock += dt; else if (!this.wrecked) this.burnClock = 0;
    if (this.stolenRule && this.fireDelay) showFireCountdown();
    if (this.health >= 60) return;
    const c = this.car, gy = c.groundY || 0;
    const hx = c.x + c.bx * c.hz * 0.6, hz = c.z + c.bz * c.hz * 0.6;
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = this.exploded ? (this.burntT > 12 ? 0.6 : 0.12) : this.wrecked ? 0.05 : this.health < 30 ? 0.08 : 0.22;
      this.particles.smokePuff(hx, gy + 1.2, hz, this.health < 30);
    }
    if (this.exploded) {
      this.burntT += dt;
      if (this.burntT < 7) this.particles.flame(c.x + (Math.random() - .5) * 2, gy + 0.8, c.z + (Math.random() - .5) * 3);
    } else if (this.wrecked) for (let i = 0; i < 2; i++) this.particles.flame(hx - c.bx * 0.6, gy + 0.9, hz - c.bz * 0.6);
  }
}
