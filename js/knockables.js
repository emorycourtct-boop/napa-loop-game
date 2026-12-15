import * as THREE from 'three';

// Palm trees and lamp posts that a car knocks over (Level 1).
// A car that hits one at more than ~3 m/s tips it over, away from the car. The post/trunk loses its collider once it is down,
// the car only loses a little speed, and a piece (palm frond / lamp post piece) is left on the ground for Shelly to pick up.
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

export function installKnockables({ scene, world, pickups, sfx, shake, particles, toast, cars, roadPalms, gateRoot }) {
  const list = [];

  // ---------- neighborhood palms (instanced, kept separate by world.js) ----------
  for (const p of world.palms || []) {
    const col = world.circles.find((c) => Math.hypot(c.x - p.x, c.z - p.z) < 0.8) || null;
    list.push({ kind: 'palm', x: p.x, z: p.z, r: 0.6, h: 7, state: 'up', t: 0, col, apply: (M) => {
      for (const pt of p.parts) { pt.im.setMatrixAt(p.index, M ? M.clone().multiply(pt.orig) : pt.orig); pt.im.instanceMatrix.needsUpdate = true; }
    } });
  }

  // ---------- palms along the straight road (instanced in level1.js) ----------
  if (roadPalms && roadPalms.meshes.length) {
    roadPalms.spots.forEach((sp, i) => {
      const orig = roadPalms.meshes.map((im) => { const m = new THREE.Matrix4(); im.getMatrixAt(i, m); return m; });
      const col = { x: sp.x, z: sp.z, r: 0.45 };
      world.circles.push(col);
      list.push({ kind: 'palm', x: sp.x, z: sp.z, r: 0.45, h: 6.5, state: 'up', t: 0, col, apply: (M) => {
        roadPalms.meshes.forEach((im, k) => { im.setMatrixAt(i, M ? M.clone().multiply(orig[k]) : orig[k]); im.instanceMatrix.needsUpdate = true; });
      } });
    });
  }

  // ---------- the entry lamp at the Verdana Village monument ----------
  if (gateRoot) {
    const lamp = gateRoot.getObjectByName('entry_lamp_LOD0');
    if (lamp) {
      const base = lamp.getWorldPosition(new THREE.Vector3());
      const box = world.boxes.find((b) => b.kind === 'wall' && Math.hypot(b.x - base.x, b.z - base.z) < 1.5) || null;
      const pivot = new THREE.Group(); pivot.position.copy(base); scene.add(pivot);
      const inner = new THREE.Group(); pivot.add(inner);
      const parent = lamp.parent; parent.updateMatrixWorld(true);
      inner.matrixAutoUpdate = false;
      inner.matrix.copy(new THREE.Matrix4().makeTranslation(-base.x, -base.y, -base.z)).multiply(parent.matrixWorld);
      const moved = lamp; moved.removeFromParent(); inner.add(moved);
      const l1 = gateRoot.getObjectByName('entry_lamp_LOD1'); if (l1) l1.visible = false;
      list.push({ kind: 'lamp', x: base.x, z: base.z, r: 0.4, h: 4, state: 'up', t: 0, box, pivot, model: true });
    }
  }

  // ---------- street lamp posts along Napa Loop (code-built: the village model has no street lamps) ----------
  const roadX = (z) => 36.99 + 0.2704 * z;
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x2f3a33 });
  const headMat = new THREE.MeshLambertMaterial({ color: 0xfff1c2, emissive: 0x6a5a20 });
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.11, 4.6, 7); poleGeo.translate(0, 2.3, 0);
  const armGeo = new THREE.BoxGeometry(0.08, 0.08, 1.1); armGeo.translate(0, 4.5, 0.5);
  const headGeo = new THREE.BoxGeometry(0.34, 0.16, 0.5); headGeo.translate(0, 4.42, 1.0);
  const baseGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.35, 8); baseGeo.translate(0, 0.17, 0);
  const houses = world.boxes.filter((b) => b.kind === 'house');
  for (let z = -222; z <= 104; z += 27) for (const side of [-1, 1]) {
    const zz = z + (side > 0 ? 13 : 0);
    const x = roadX(zz) + side * 6.3;
    if (world.inWater(x, zz)) continue;
    if (houses.some((h) => Math.hypot(h.x - x, h.z - zz) < 6)) continue;
    if (world.circles.some((c) => Math.hypot(c.x - x, c.z - zz) < 1.5)) continue;
    const pivot = new THREE.Group(); pivot.position.set(x, 0, zz);
    // the arm points toward the road
    pivot.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    pivot.add(new THREE.Mesh(poleGeo, poleMat), new THREE.Mesh(armGeo, poleMat), new THREE.Mesh(headGeo, headMat), new THREE.Mesh(baseGeo, poleMat));
    scene.add(pivot);
    const col = { x, z: zz, r: 0.25 }; world.circles.push(col);
    list.push({ kind: 'lamp', x, z: zz, r: 0.25, h: 4.6, state: 'up', t: 0, col, pivot, baseYaw: pivot.rotation.y });
  }

  const pieces = [];   // dropped pieces waiting to be picked up: { id, x, z, mesh }
  function dropPiece(k, dx, dz) {
    const id = k.kind === 'palm' ? 'frond' : 'lamppiece';
    const x = k.x + dx * 1.6, z = k.z + dz * 1.6;
    const before = pickups.items.length;
    pickups.drop(id, x, z, null);
    const it = pickups.items[pickups.items.length - 1];
    if (pickups.items.length > before && it) { it.mesh.rotation.set(0, Math.atan2(dx, dz), Math.PI / 2, 'YXZ'); pieces.push(it); }
  }

  function knock(k, dx, dz) {
    if (k.state !== 'up') return;
    k.state = 'falling'; k.t = 0; k.dx = dx; k.dz = dz;
    // tip axis: perpendicular to the fall direction, horizontal
    k.axis = new THREE.Vector3(dz, 0, -dx).normalize();
    if (k.col) { const i = world.circles.indexOf(k.col); if (i >= 0) world.circles.splice(i, 1); k.col = null; }
    if (k.box) { k.box.disabled = true; }
    if (sfx) sfx.woodBreak && (k.kind === 'palm' ? sfx.woodBreak() : sfx.crash && sfx.crash(0.4));
    if (shake) shake.add(0.25);
    if (particles) particles.dust(k.x, 0.3, k.z, 8);
    dropPiece(k, dx, dz);
  }

  const tmpM = new THREE.Matrix4(), tmpT = new THREE.Matrix4(), tmpR = new THREE.Matrix4(), tmpT2 = new THREE.Matrix4();
  function pose(k, ang) {
    if (k.pivot) {
      // rotate the pivot about the fall axis (pivot may have its own yaw: apply world rotation)
      const q = new THREE.Quaternion().setFromAxisAngle(k.axis, ang);
      k.pivot.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(UP, k.baseYaw || 0));
      return;
    }
    tmpT.makeTranslation(k.x, 0, k.z); tmpT2.makeTranslation(-k.x, 0, -k.z);
    tmpR.makeRotationAxis(k.axis, ang);
    tmpM.copy(tmpT).multiply(tmpR).multiply(tmpT2);
    k.apply(tmpM);
  }

  function update(dt) {
    const seen = cars();
    for (const k of list) {
      if (k.state === 'up') {
        for (const c of cars()) {
          if (!c) continue;
          const d = Math.hypot(c.x - k.x, c.z - k.z);
          if (d > k.r + c.r + 0.35 && d > k.r + 2.6) continue;
          // close enough? use the car rectangle roughly: centre distance vs half length
          // the bounce can stop the car before this check, so also use the speed from the previous frame
          const spNow = Math.hypot(c.vx, c.vz), spPrev = c._knockPrev ? Math.hypot(c._knockPrev[0], c._knockPrev[1]) : 0;
          const usePrev = spPrev > spNow;
          const sp = Math.max(spNow, spPrev);
          const vx = usePrev ? c._knockPrev[0] : c.vx, vz = usePrev ? c._knockPrev[1] : c.vz;
          if (sp < 3) continue;
          const near = d < Math.max(c.hx, c.hz) + k.r + 0.4;
          if (!near) continue;
          // the car must be moving toward it
          const tx = k.x - c.x, tz = k.z - c.z;
          if ((tx * vx + tz * vz) / (d * sp || 1) < 0.2) continue;
          knock(k, vx / sp, vz / sp);
          c.vx *= 0.8; c.vz *= 0.8;   // keeps most of its speed
          break;
        }
      } else if (k.state === 'falling') {
        k.t += dt;
        const u = Math.min(1, k.t / 0.9);
        let ang = (Math.PI / 2 - 0.06) * (u * u);          // accelerates as it falls
        if (u >= 1) { k.state = 'down'; }
        if (k.t > 0.9) { const b = Math.min(1, (k.t - 0.9) / 0.35); ang = (Math.PI / 2 - 0.06) + Math.sin(b * Math.PI) * 0.05 * (1 - b); }
        pose(k, ang);
        if (k.state === 'down' && k.t > 1.25) k.state = 'fallen';
      } else if (k.state === 'down') {
        k.t += dt;
        const b = Math.min(1, (k.t - 0.9) / 0.35);
        pose(k, (Math.PI / 2 - 0.06) + Math.sin(b * Math.PI) * 0.05 * (1 - b));
        if (b >= 1) k.state = 'fallen';
      }
    }
    for (const c of seen) if (c) c._knockPrev = [c.vx, c.vz];
  }

  return { list, update, pieces, knock, stats: () => ({ total: list.length, palms: list.filter((k) => k.kind === 'palm').length, lamps: list.filter((k) => k.kind === 'lamp').length, down: list.filter((k) => k.state !== 'up').length }) };
}
