import * as THREE from 'three';

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const WALL_TOP = 3.2, ROOF_TOP = 4.4;

// ---------- Pool cages: see-through screen panels that shatter ----------
export class Cages {
  constructor(scene, world, debris) {
    this.debris = debris; this.broken = 0;
    this.list = world.boxes.filter((b) => b.kind === 'cage').map((box) => ({ box, frame: -1, start: 0, count: 0, broken: false }));

    // the metal frames from the village model: one instanced mesh
    const cf = world.cageFrames;
    if (cf.geometry) {
      this.frames = new THREE.InstancedMesh(cf.geometry, cf.material, cf.matrices.length);
      cf.geometry.computeBoundingBox();
      const lc = cf.geometry.boundingBox.getCenter(new THREE.Vector3());
      cf.matrices.forEach((m, i) => {
        this.frames.setMatrixAt(i, m);
        const c = lc.clone().applyMatrix4(m);
        let best = null, bd = 1e9;
        for (const cg of this.list) { const d = Math.hypot(cg.box.x - c.x, cg.box.z - c.z); if (d < bd) { bd = d; best = cg; } }
        if (best && bd < 4) best.frame = i;
      });
      this.frameMatrices = cf.matrices;
      this.frames.computeBoundingSphere();
      scene.add(this.frames);
    }

    // screen panels for all cages in ONE mesh; a broken cage's panels are collapsed
    const pos = [];
    for (const cg of this.list) {
      const b = cg.box, HX = b.hx + 0.2, HZ = b.hz + 0.2;
      const ridge = Math.max(0, Math.abs(HX - HZ));
      const P = (lx, y, lz) => [b.x + lx * b.ax + lz * b.bx, y, b.z + lx * b.az + lz * b.bz];
      const quad = (p1, p2, p3, p4) => { pos.push(...p1, ...p2, ...p3, ...p1, ...p3, ...p4); };
      const tri = (p1, p2, p3) => { pos.push(...p1, ...p2, ...p3); };
      cg.start = pos.length / 3;
      const c = [P(-HX, 0, -HZ), P(HX, 0, -HZ), P(HX, 0, HZ), P(-HX, 0, HZ)];
      const t = [P(-HX, WALL_TOP, -HZ), P(HX, WALL_TOP, -HZ), P(HX, WALL_TOP, HZ), P(-HX, WALL_TOP, HZ)];
      for (let i = 0; i < 4; i++) {
        const p = c[i], q = c[(i + 1) % 4], tq = t[(i + 1) % 4], tp = t[i], d = b.door;
        if (d) {   // the wall with the doorway: left piece, right piece, and a bar over the door
          const wx = q[0] - p[0], wz = q[2] - p[2], L2 = wx * wx + wz * wz, s = ((d.x - p[0]) * wx + (d.z - p[2]) * wz) / L2;
          const mx = p[0] + wx * s, mz = p[2] + wz * s;
          if (s > 0 && s < 1 && Math.hypot(d.x - mx, d.z - mz) < 1.0) {
            const hw = 0.95 / Math.sqrt(L2), At = (u, y) => [p[0] + wx * u, y, p[2] + wz * u];
            quad(p, At(s - hw, 0), At(s - hw, WALL_TOP), tp); quad(At(s + hw, 0), q, tq, At(s + hw, WALL_TOP));
            quad(At(s - hw, 2.3), At(s + hw, 2.3), At(s + hw, WALL_TOP), At(s - hw, WALL_TOP));
            continue;
          }
        }
        quad(p, q, tq, tp);
      }
      const r1 = P(-ridge, ROOF_TOP, 0), r2 = P(ridge, ROOF_TOP, 0);
      quad(t[0], t[1], r2, r1); quad(t[2], t[3], r1, r2); tri(t[1], t[2], r2); tri(t[3], t[0], r1);
      cg.count = pos.length / 3 - cg.start;
    }
    this.screenPos = new Float32Array(pos);
    this.screenOrig = this.screenPos.slice();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.screenPos, 3));
    g.computeVertexNormals();
    this.screens = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xd6ecf7, emissive: 0x1d3140, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    scene.add(this.screens);
  }

  // the car hit this cage box hard enough: smash it
  smash(box, car, sfx) {
    const cg = this.list.find((c) => c.box === box);
    if (!cg || cg.broken) return false;
    cg.broken = true; box.disabled = true; this.broken++;
    this.screenPos.fill(0, cg.start * 3, (cg.start + cg.count) * 3);
    this.screens.geometry.attributes.position.needsUpdate = true;
    if (this.frames && cg.frame >= 0) { this.frames.setMatrixAt(cg.frame, HIDDEN); this.frames.instanceMatrix.needsUpdate = true; }
    const b = box, HX = b.hx + 0.2, HZ = b.hz + 0.2;
    const randomPanelPoint = () => {
      const side = Math.floor(Math.random() * 5);
      let lx, lz, y;
      if (side === 4) { lx = (Math.random() * 2 - 1) * HX * 0.8; lz = (Math.random() * 2 - 1) * HZ * 0.8; y = WALL_TOP + (1 - Math.max(Math.abs(lz) / HZ, 0)) * (ROOF_TOP - WALL_TOP); }
      else { const u = Math.random() * 2 - 1; y = 0.2 + Math.random() * (WALL_TOP - 0.2);
        if (side === 0) { lx = u * HX; lz = -HZ; } else if (side === 1) { lx = u * HX; lz = HZ; } else if (side === 2) { lx = -HX; lz = u * HZ; } else { lx = HX; lz = u * HZ; } }
      return [b.x + lx * b.ax + lz * b.bx, y, b.z + lx * b.az + lz * b.bz];
    };
    for (let i = 0; i < 70; i++) {
      const [x, y, z] = randomPanelPoint();
      let ox = x - b.x, oz = z - b.z; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
      const near = Math.hypot(x - car.x, z - car.z) < 6 ? 0.6 : 0.1;
      const out = 1.5 + Math.random() * 3;
      this.debris.glass.spawn(x, y, z, ox * out + car.vx * near, 1 + Math.random() * 3.5, oz * out + car.vz * near, 0.25 + Math.random() * 0.45);
    }
    for (let i = 0; i < 12; i++) {
      const [x, y, z] = randomPanelPoint();
      this.debris.bars.spawn(x, y, z, car.vx * 0.4 + (Math.random() - .5) * 3, 2 + Math.random() * 3, car.vz * 0.4 + (Math.random() - .5) * 3, 1.5 + Math.random() * 2);
    }
    if (sfx) sfx.glass(1);
    return true;
  }

  reset() {
    for (const cg of this.list) { cg.broken = false; cg.box.disabled = false; if (this.frames && cg.frame >= 0) this.frames.setMatrixAt(cg.frame, this.frameMatrices[cg.frame]); }
    if (this.frames) this.frames.instanceMatrix.needsUpdate = true;
    this.screenPos.set(this.screenOrig); this.screens.geometry.attributes.position.needsUpdate = true;
    this.broken = 0;
  }
}

// ---------- House marks: holes/cracks that stay, plus flying wall chunks and window glass ----------
function crackTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const hole = [];
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2, r = 22 + Math.random() * 16; hole.push([64 + Math.cos(a) * r, 64 + Math.sin(a) * r]); }
  g.fillStyle = 'rgba(150,140,125,0.95)'; g.beginPath(); hole.forEach(([x, y], i) => { const k = 1.35; const px = 64 + (x - 64) * k, py = 64 + (y - 64) * k; i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); g.fill();
  g.fillStyle = 'rgba(25,22,20,0.97)'; g.beginPath(); hole.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(30,28,25,0.9)'; g.lineWidth = 2.2;
  for (let i = 0; i < 9; i++) {
    let a = Math.random() * Math.PI * 2, x = 64 + Math.cos(a) * 28, y = 64 + Math.sin(a) * 28;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 4; s++) { a += (Math.random() - .5) * 0.8; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class HouseMarks {
  constructor(scene, debris, particles) {
    this.debris = debris; this.particles = particles;
    this.cap = 60; this.next = 0; this.count = 0;
    const mat = new THREE.MeshLambertMaterial({ map: crackTexture(), transparent: true, alphaTest: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, this.cap);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < this.cap; i++) this.mesh.setMatrixAt(i, HIDDEN);
    scene.add(this.mesh);
    this.colors = [new THREE.Color(0xf2efe8), new THREE.Color(0xd9cfbf), new THREE.Color(0xc9c2b4)];
  }

  // box = house collider, hit = {nx,nz} push direction for the car, impact = crash speed (m/s)
  add(box, hit, car, impact, sfx) {
    // which face of the house did we hit?
    const da = hit.nx * box.ax + hit.nz * box.az, db = hit.nx * box.bx + hit.nz * box.bz;
    let Fx, Fz, half, Tx, Tz, tHalf;
    if (Math.abs(da) > Math.abs(db)) { const s = Math.sign(da); Fx = box.ax * s; Fz = box.az * s; half = box.hx; Tx = box.bx; Tz = box.bz; tHalf = box.hz; }
    else { const s = Math.sign(db); Fx = box.bx * s; Fz = box.bz * s; half = box.hz; Tx = box.ax; Tz = box.az; tHalf = box.hx; }
    const reach = Math.abs(car.hx * (Fx * car.ax + Fz * car.az)) + Math.abs(car.hz * (Fx * car.bx + Fz * car.bz));
    const cx = car.x - Fx * reach, cz = car.z - Fz * reach;
    const t = Math.max(-tHalf + 0.8, Math.min(tHalf - 0.8, (cx - box.x) * Tx + (cz - box.z) * Tz));
    const px = box.x + Fx * (half + 0.04) + Tx * t, pz = box.z + Fz * (half + 0.04) + Tz * t;
    const py = 0.9 + Math.random() * 0.5;
    const size = Math.max(1.3, Math.min(2.8, 0.9 + impact * 0.1));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(Fx, Fz), Math.random() * 6.28, 'YXZ')), new THREE.Vector3(size, size, 1));
    this.mesh.setMatrixAt(this.next, m); this.mesh.instanceMatrix.needsUpdate = true;
    this.next = (this.next + 1) % this.cap; this.count++;

    // wall chunks + window glass fly back toward the street
    const n = Math.round(8 + impact * 0.6);
    for (let i = 0; i < n; i++) {
      const out = 2 + Math.random() * 4, side = (Math.random() - .5) * 4;
      this.debris.chunks.spawn(px + Tx * (Math.random() - .5) * size, py + (Math.random() - .5) * size * 0.6, pz + Tz * (Math.random() - .5) * size,
        Fx * out + Tx * side, 1 + Math.random() * 3.5, Fz * out + Tz * side, 0.12 + Math.random() * 0.25, this.colors[i % 3]);
    }
    const glassy = Math.random() < 0.75;
    if (glassy) for (let i = 0; i < 16; i++) {
      const out = 1.5 + Math.random() * 3.5, side = (Math.random() - .5) * 3;
      this.debris.glass.spawn(px + Tx * (Math.random() - .5) * 1.6, 1 + Math.random() * 1.2, pz + Tz * (Math.random() - .5) * 1.6, Fx * out + Tx * side, 1 + Math.random() * 3, Fz * out + Tz * side, 0.15 + Math.random() * 0.25);
    }
    this.particles.dust(px + Fx * 0.5, py, pz + Fz * 0.5, 14);
    if (sfx && glassy) sfx.glass(0.6);
  }

  reset() { for (let i = 0; i < this.cap; i++) this.mesh.setMatrixAt(i, HIDDEN); this.mesh.instanceMatrix.needsUpdate = true; this.next = 0; this.count = 0; }
}
