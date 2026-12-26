import * as THREE from 'three';
import { colored, vcMat } from './shapes.js';
import { chaosTune } from './replay.js';

// Cheap code-built birds: body, head, beak, tail and two wings that flap by rotating (no skeleton).
const KINDS = {
  crow: { body: 0x1d1d22, wing: 0x2a2a32, beak: 0x555555, scale: 1.0, health: 14, damage: 1.3, speed: 7 },
  gull: { body: 0xf2f2f2, wing: 0xd8dde2, beak: 0xf2b632, scale: 1.1, health: 14, damage: 1.3, speed: 7.5 },
  hawk: { body: 0x8a5a2e, wing: 0x6e4522, beak: 0xe0b040, scale: 1.45, health: 40, damage: 3, speed: 9 },
};
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function buildBird(kind) {
  const k = KINDS[kind], mat = vcMat();
  const root = new THREE.Group();
  const body = new THREE.Mesh(colored([
    { g: B(0.22, 0.18, 0.55), c: k.body, p: [0, 0, 0] },
    { g: B(0.16, 0.15, 0.16), c: k.body, p: [0, 0.08, 0.32] },
    { g: B(0.05, 0.04, 0.14), c: k.beak, p: [0, 0.06, 0.46] },
    { g: B(0.16, 0.03, 0.26), c: k.wing, p: [0, 0.02, -0.36] },
    { g: B(0.03, 0.03, 0.02), c: 0xffdd33, p: [0.06, 0.11, 0.38] }, { g: B(0.03, 0.03, 0.02), c: 0xffdd33, p: [-0.06, 0.11, 0.38] },
  ]), mat);
  root.add(body);
  const wingGeo = (side) => colored([{ g: B(0.62, 0.03, 0.26), c: k.wing, p: [side * 0.31, 0, -0.02] }, { g: B(0.22, 0.025, 0.16), c: k.body, p: [side * 0.7, 0, -0.06] }]);
  const wl = new THREE.Group(), wr = new THREE.Group();
  wl.position.set(0.1, 0.05, 0); wr.position.set(-0.1, 0.05, 0);
  wl.add(new THREE.Mesh(wingGeo(1), mat)); wr.add(new THREE.Mesh(wingGeo(-1), mat));
  root.add(wl, wr);
  root.scale.setScalar(k.scale);
  return { root, wl, wr, mat };
}

class Bird {
  constructor(kind, i, home) {
    this.kind = kind; this.spec = KINDS[kind]; this.i = i; this.home = home;
    this.look = buildBird(kind); this.group = this.look.root;
    this.armorColor = kind === 'gull' ? 0xe8e8e8 : kind === 'hawk' ? 0x8a5a2e : 0x2c2c34;
    this.spawn();
  }
  spawn() {
    this.state = 'fly'; this.health = this.spec.health; this.active = true; this.dead = false; this.taken = false;
    this.a = Math.random() * 6.28; this.r = 14 + Math.random() * 14; this.dir = Math.random() < 0.5 ? 1 : -1;
    this.h = 9 + Math.random() * 4; this.cx = this.home.x; this.cz = this.home.z;
    this.x = this.cx + Math.cos(this.a) * this.r; this.z = this.cz + Math.sin(this.a) * this.r; this.y = this.h;
    this.yaw = 0; this.flap = Math.random() * 6; this.swoopCD = 12 + Math.random() * 14 + this.i * 3; this.t = 0;
    this.pecked = false; this.deadT = 0; this.vy = 0; this.flashT = 0; this.respawnT = 0;
    this.group.visible = true; this.group.rotation.set(0, 0, 0);
  }
  hit(dmg, particles) {
    if (this.dead || !this.active) return false;
    this.health -= dmg; this.flashT = 0.15;
    if (particles) particles.bloodBurst(this.x, this.y, this.z, this.health <= 0 ? 8 : 3);
    if (this.health <= 0) { this.dead = true; this.deadT = 0; this.state = 'fall'; this.vy = 0; return true; }
    if (this.state === 'swoop' || this.state === 'rise') this.state = 'rise';
    return false;
  }
}

export class Flock {
  constructor(scene, config, home) {
    this.cfg = config; this.list = []; this.kills = 0;
    config.BIRDS.forEach((b, i) => { const bird = new Bird(b.kind, i, home); this.list.push(bird); scene.add(bird.group); });
  }

  // player: { x, z, onFoot, swimming, dead }
  update(dt, player, particles) {
    for (const b of this.list) {
      if (!b.active) {
        b.respawnT += dt;
        if (b.respawnT > this.cfg.BIRD_RESPAWN_SECONDS && Math.hypot(b.home.x - player.x, b.home.z - player.z) > 0) { b.spawn(); }
        continue;
      }
      b.t += dt;
      if (b.flashT > 0) { b.flashT -= dt; b.look.mat.emissive.setHex(b.flashT > 0 ? 0xff4444 : 0x000000); }
      const px = player.x, pz = player.z;
      if (b.state === 'fall') {
        b.vy -= 14 * dt; b.y += b.vy * dt;
        b.group.rotation.z += dt * 7;
        if (b.y <= 0.15) { b.y = 0.15; b.state = 'body'; b.deadT = 0; }
      } else if (b.state === 'body') {
        b.deadT += dt;
        const stay = this.cfg.BODY_STAY_SECONDS;
        if (b.deadT > stay - 3) b.y = 0.15 - (b.deadT - (stay - 3)) * 0.2;
        if (b.deadT > stay) { b.active = false; b.group.visible = false; b.respawnT = 0; }
      } else {
        // the circle slowly follows the player so birds stay around the neighborhood near him
        b.cx += (px - b.cx) * Math.min(1, 0.15 * dt); b.cz += (pz - b.cz) * Math.min(1, 0.15 * dt);
        const canSwoop = player.onFoot && !player.swimming && !player.dead;
        b.swoopCD -= dt;
        if (b.state === 'fly') {
          b.a += b.dir * (b.spec.speed / b.r) * dt;
          const tx = b.cx + Math.cos(b.a) * b.r, tz = b.cz + Math.sin(b.a) * b.r;
          this._move(b, tx, tz, b.h, dt, 3);
          if (canSwoop && b.swoopCD <= 0 && Math.hypot(px - b.x, pz - b.z) < 45) { b.state = 'swoop'; b.pecked = false; b.swoopT = 0; }
          else if (b.swoopCD <= 0) b.swoopCD = 3;
        } else if (b.state === 'swoop') {
          b.swoopT += dt;
          if (!canSwoop || b.swoopT > 6) b.state = 'rise';
          else {
            this._move(b, px, pz, 1.25, dt, 2.2, b.spec.speed * 1.5 * chaosTune().hazard);
            const d = Math.hypot(px - b.x, pz - b.z);
            if (!b.pecked && d < 1.3 && b.y < 2.2) { b.pecked = true; if (player.hurt) player.hurt(b.spec.damage, b.x, b.z, 2, b); b.state = 'rise'; }
            if (d < 0.6 && b.y < 1.6) b.state = 'rise';
          }
        } else if (b.state === 'rise') {
          b.a += b.dir * 0.3 * dt;
          this._move(b, b.cx + Math.cos(b.a) * b.r, b.cz + Math.sin(b.a) * b.r, b.h, dt, 2, b.spec.speed);
          if (b.y > b.h - 0.6) { b.state = 'fly'; b.swoopCD = (18 + Math.random() * 18) / chaosTune().hazard; }
        }
      }
      this._sync(b, dt);
    }
  }
  _move(b, tx, tz, ty, dt, turn, speed) {
    const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz);
    const sp = speed || b.spec.speed;
    if (d > 0.05) {
      const step = Math.min(d, sp * dt);
      b.x += dx / d * step; b.z += dz / d * step;
      const ty2 = Math.atan2(dx, dz); let da = ty2 - b.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      b.yaw += da * Math.min(1, 5 * dt);
    }
    b.y += (ty - b.y) * Math.min(1, turn * dt);
  }
  _sync(b, dt) {
    const g = b.group;
    g.position.set(b.x, b.y, b.z);
    if (b.state !== 'fall' && b.state !== 'body') g.rotation.set(b.state === 'swoop' ? 0.5 : b.state === 'rise' ? -0.3 : 0, b.yaw, 0, 'YXZ');
    else if (b.state === 'body') g.rotation.set(0, b.yaw, Math.PI / 2 + 0.2, 'YXZ');
    const flying = b.state === 'fly' || b.state === 'swoop' || b.state === 'rise';
    b.flap += dt * (b.state === 'swoop' ? 16 : 11);
    const w = flying ? Math.sin(b.flap) * 0.7 : 0.1;
    b.look.wl.rotation.z = w; b.look.wr.rotation.z = -w;
  }

  // nearest live bird the player can hit: within reach and not too high (attacks reach upward a bit)
  hittable(x, z, reach) {
    const out = [];
    for (const b of this.list) if (b.active && !b.dead && b.y < 3.0 && Math.hypot(b.x - x, b.z - z) < reach + 0.6) out.push(b);
    return out;
  }
  nearestBody(x, z, range = 2.0) {
    let best = null, bd = range;
    for (const b of this.list) { if (b.state !== 'body' || b.taken || b.deadT < 0.4) continue; const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  reset() { for (const b of this.list) b.spawn(); }
}
