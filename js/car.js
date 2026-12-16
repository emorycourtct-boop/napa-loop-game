import * as THREE from 'three';
import { gltfLoader, keepLod0 } from './gltf.js';
import { carVsBox, carVsCircle } from './collision.js';
import { buildCarShape } from './shapes.js';

// ---------- The car's 3D look ----------

function buildSimpleCar() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const paint = new THREE.MeshLambertMaterial({ color: 0xd8262b });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1b2330 });
  const glass = new THREE.MeshLambertMaterial({ color: 0x25384f });
  // boxes are split into small squares so they can be dented
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w * 4)), Math.max(1, Math.round(h * 4)), Math.max(1, Math.round(d * 4))), mat); m.position.set(x, y, z); body.add(m); return m; };
  box(1.9, 0.55, 4.6, paint, 0, 0.62, 0);          // lower body
  box(1.62, 0.5, 2.3, glass, 0, 1.15, -0.15);      // cabin glass
  box(1.5, 0.08, 1.9, paint, 0, 1.43, -0.15);      // roof
  box(1.85, 0.12, 4.5, dark, 0, 0.3, 0);           // underside
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  box(0.4, 0.16, 0.06, lightMat, 0.65, 0.7, 2.31); box(0.4, 0.16, 0.06, lightMat, -0.65, 0.7, 2.31);
  box(0.4, 0.14, 0.06, tailMat, 0.65, 0.78, -2.31); box(0.4, 0.14, 0.06, tailMat, -0.65, 0.78, -2.31);
  const wheels = [];
  const wGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14); wGeo.rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
  const pos = [[0.9, 1.45, true], [-0.9, 1.45, true], [0.9, -1.4, false], [-0.9, -1.4, false]];
  for (const [x, z, front] of pos) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.36, z); body.add(pivot);
    const w = new THREE.Mesh(wGeo, wMat); w.userData.noDamage = true; pivot.add(w);
    wheels.push({ pivot, mesh: w, front });
  }
  return { group: g, body, wheels };
}

async function loadCarModel(url, length, forwardYaw) {
  const gltf = await gltfLoader().loadAsync(url);
  const model = keepLod0(gltf.scene);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const longest = Math.max(size.x, size.z);
  const s = length / longest;
  const holder = new THREE.Group();        // fixes the facing direction
  holder.rotation.y = forwardYaw;
  holder.add(model);
  model.scale.setScalar(s);
  box.setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body); body.add(holder);
  // Tesla-style wheel pivots (wheel_FL / wheel_FR / wheel_RL / wheel_RR, axle = local X): steer the front ones, spin all four
  const wheels = [];
  model.traverse((o) => {
    const m = /^wheel_([FR])([LR])$/.exec(o.name);
    if (!m) return;
    const spin = o.children[0] || o;
    wheels.push({ pivot: o, mesh: spin, front: m[1] === 'F', glb: true, baseP: o.quaternion.clone(), baseM: spin.quaternion.clone(), same: spin === o });
  });
  return { group: g, body, wheels };
}

// ---------- The car's driving ----------

export class Car {
  constructor(config) {
    this.cfg = config.CAR;
    this.hx = this.cfg.halfWidth; this.hz = this.cfg.halfLength;
    this.r = Math.hypot(this.hx, this.hz);
    this.x = 0; this.z = 0; this.yaw = 0; this.vx = 0; this.vz = 0; this.spin = 0;
    this.steer = 0; this.speed = 0; this.fwdSpeed = 0;
    this.pitch = 0; this.roll = 0; this.wheelSpin = 0;
    this.crashes = 0; this.inWater = 0;
    this.onCrash = null;
    this._axes();
  }

  // spec = { type: 'sedan' | 'suv' | 'pickup', color, model: optional .glb path }
  async load(config, spec = {}) {
    let built = null;
    const model = spec.model !== undefined ? spec.model : config.CAR_MODEL;
    if (model) {
      try { built = await loadCarModel(model, config.CAR_MODEL_LENGTH, config.CAR_MODEL_FORWARD_YAW); }
      catch (e) { console.warn('Car model failed, using the simple car instead:', e); }
    }
    if (!built) {
      built = buildCarShape(spec.type || 'sedan', spec.color ?? 0xd8262b);
      this.hx = built.hw; this.hz = built.hl; this.r = Math.hypot(this.hx, this.hz);
    }
    this.group = built.group; this.body = built.body; this.wheels = built.wheels;
    // cheap round blob shadow under the car
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 5.8), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.55 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.06; this.group.add(sh);
    return this.group;
  }

  place(x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw; this.vx = 0; this.vz = 0; this.spin = 0; this.steer = 0;
    this.pitch = 0; this.roll = 0; this.inWater = 0; this.sinkY = 0; this.waterLevel = null;
    this._axes(); this.syncMesh();
  }

  _axes() {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.ax = c; this.az = -s;   // car's left (+x local)
    this.bx = s; this.bz = c;    // car's forward
  }

  step(dt, input, world) {
    const cfg = this.cfg;
    this._axes();
    let vf = this.vx * this.bx + this.vz * this.bz;
    if (this.engineOff) input = { gas: false, brake: input.brake, steer: input.steer };
    let vl = this.vx * this.ax + this.vz * this.az;
    const accelBefore = vf;

    // gas / brake / reverse
    if (this.inWater) { vf *= Math.exp(-3 * dt); }
    else if (input.gas && !input.brake) {
      if (vf < -0.5) vf = Math.min(0, vf + cfg.brakeDecel * dt);
      else vf += (cfg.engineAccel * Math.max(0.12, 1 - vf / cfg.maxSpeed)) * dt;
    } else if (input.brake) {
      if (vf > 0.4) vf = Math.max(0, vf - cfg.brakeDecel * dt);
      else vf = Math.max(-cfg.maxReverse, vf - 7 * dt);
    } else {
      const drag = (cfg.rollingDrag + 0.03 * Math.abs(vf)) * dt;
      vf = Math.abs(vf) <= drag ? 0 : vf - Math.sign(vf) * drag;
    }
    vf = Math.min(cfg.maxSpeed, vf);

    // sideways grip (a little drift is OK)
    vl *= Math.exp(-cfg.sideGrip * dt);

    // steering (less turn at high speed), smooth
    const target = input.steer;
    const rate = target === 0 ? 7 : 4.5;
    this.steer += Math.max(-rate * dt, Math.min(rate * dt, target - this.steer));
    const maxAngle = 0.55 / (1 + Math.pow(Math.abs(vf) / 9, 1.6));
    const yawRate = (vf / cfg.wheelBase) * Math.tan(this.steer * maxAngle);

    // back to world velocity
    this.vx = this.bx * vf + this.ax * vl;
    this.vz = this.bz * vf + this.az * vl;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.yaw += (yawRate + this.spin) * dt;
    this.spin *= Math.exp(-6 * dt);
    this._axes();

    // collisions (two passes so corners work)
    for (let pass = 0; pass < 2; pass++) {
      for (const b of world.boxes) {
        if (b.disabled || b.scriptPass) continue;
        const hit = carVsBox(this, b);
        if (!hit) continue;
        // pool cages: smash through them when fast enough
        if (b.kind === 'cage' && this.speed >= (this.cageBreakSpeed || 4) && this.onSmashCage && this.onSmashCage(b)) { this.vx *= 0.82; this.vz *= 0.82; continue; }
        this._bounce(hit, b);
      }
      // other cars: push both apart
      if (world.cars) for (const o of world.cars) {
        if (o === this) continue;
        const hit = carVsBox(this, o);
        if (!hit) continue;
        const vn = (this.vx - o.vx) * hit.nx + (this.vz - o.vz) * hit.nz;
        this.x += hit.nx * hit.depth * 0.5; this.z += hit.nz * hit.depth * 0.5;
        o.x -= hit.nx * hit.depth * 0.5; o.z -= hit.nz * hit.depth * 0.5; o._axes();
        if (vn < 0) {
          const j = -vn * 0.6;
          this.vx += hit.nx * j; this.vz += hit.nz * j; o.vx -= hit.nx * j; o.vz -= hit.nz * j;
          o.spin += (Math.random() - 0.5) * j * 0.3;
          if (-vn > 2.5 && this.onCrash) {
            this.crashes++;
            const local = { x: -hit.nx * this.hz * this.ax - hit.nz * this.hz * this.az, z: -hit.nx * this.hz * this.bx - hit.nz * this.hz * this.bz, nx: hit.nx * this.ax + hit.nz * this.az, nz: hit.nx * this.bx + hit.nz * this.bz };
            local.x = Math.max(-this.hx, Math.min(this.hx, local.x)); local.z = Math.max(-this.hz, Math.min(this.hz, local.z));
            this.onCrash(-vn, hit, o, local);
          }
        }
      }
      for (const c of world.circles) { const hit = carVsCircle(this, c); if (hit) this._bounce(hit); }
    }
    // keep inside the map
    const B = world.bounds;
    if (this.x < B.minX || this.x > B.maxX || this.z < B.minZ || this.z > B.maxZ) {
      this.x = Math.max(B.minX, Math.min(B.maxX, this.x)); this.z = Math.max(B.minZ, Math.min(B.maxZ, this.z));
      this.vx *= 0.3; this.vz *= 0.3;
    }
    this._axes();

    // water
    this.waterLevel = world.waterAt ? world.waterAt(this.x, this.z) : null;
    if (this.waterLevel !== null) { if (!this.inWater) { this.inWater = 0.001; if (this.onSplash) this.onSplash(); } this.inWater += dt; }
    else if (!this.inWater) this.inWater = 0;

    // look: body leans
    const fwdNow = this.vx * this.bx + this.vz * this.bz;
    const accel = (fwdNow - accelBefore) / dt;
    const latNow = this.vx * this.ax + this.vz * this.az;
    const tp = THREE.MathUtils.clamp(-accel * 0.004, -0.06, 0.06);
    const tr = THREE.MathUtils.clamp(this.steer * fwdNow * 0.0035 + latNow * 0.01, -0.12, 0.12);
    const k = 1 - Math.exp(-9 * dt);
    this.pitch += (tp - this.pitch) * k; this.roll += (tr - this.roll) * k;
    this.fwdSpeed = fwdNow; this.speed = Math.hypot(this.vx, this.vz);
    this.wheelSpin += (fwdNow * dt) / 0.36;
  }

  _bounce(hit, box = null) {
    this.x += hit.nx * hit.depth; this.z += hit.nz * hit.depth;
    const vn = this.vx * hit.nx + this.vz * hit.nz;
    if (vn < 0) {
      const e = 0.22;
      const impulse = -(1 + e) * vn;
      this.vx += hit.nx * impulse; this.vz += hit.nz * impulse;
      // scrub sideways speed a bit
      const tx = this.vx - hit.nx * (this.vx * hit.nx + this.vz * hit.nz), tz = this.vz - hit.nz * (this.vx * hit.nx + this.vz * hit.nz);
      this.vx -= tx * 0.12; this.vz -= tz * 0.12;
      // spin from an off-center hit: find the car corner that pushed in the most
      let best = Infinity, rx = 0, rz = 0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const cx = sx * this.hx * this.ax + sz * this.hz * this.bx, cz = sx * this.hx * this.az + sz * this.hz * this.bz;
        const d = cx * hit.nx + cz * hit.nz; if (d < best) { best = d; rx = cx; rz = cz; }
      }
      const torque = rz * hit.nx * impulse - rx * hit.nz * impulse;
      this.spin = THREE.MathUtils.clamp(this.spin + torque * 0.12, -3, 3);
      if (-vn > 2.5) {
        this.crashes++; this.pitch -= 0.04;
        // where on the car it hit, in the car's own space (x = left, z = forward)
        const local = { x: rx * this.ax + rz * this.az, z: rx * this.bx + rz * this.bz, nx: hit.nx * this.ax + hit.nz * this.az, nz: hit.nx * this.bx + hit.nz * this.bz };
        if (this.onCrash) this.onCrash(-vn, hit, box, local);
      }
    }
  }

  syncMesh() {
    if (!this.group) return;
    this.group.position.set(this.x, this.sinkY || 0, this.z);
    this.group.rotation.set(0, this.yaw, 0);
    this.body.rotation.set(this.pitch, 0, this.roll);
    for (const w of this.wheels) {
      if (w.glb) {
        _q.setFromAxisAngle(_Y, w.front ? this.steer * 0.45 : 0);
        if (w.same) { w.pivot.quaternion.copy(w.baseP).multiply(_q).multiply(_q2.setFromAxisAngle(_X, this.wheelSpin)); continue; }
        w.pivot.quaternion.copy(w.baseP).multiply(_q);
        w.mesh.quaternion.copy(w.baseM).multiply(_q.setFromAxisAngle(_X, this.wheelSpin));
        continue;
      }
      if (w.front) w.pivot.rotation.y = this.steer * 0.45;
      w.mesh.rotation.x = this.wheelSpin;
    }
  }
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0);
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.9)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
