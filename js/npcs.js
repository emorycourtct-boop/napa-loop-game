import * as THREE from 'three';
import { attachContactShadow } from './pbr.js';
import { setTelegraph } from './vfx.js';
import { triggerHitstop } from './polish.js';
import { buildPerson, buildDog, buildRaccoon, buildSquirrel, buildBear, buildDeer } from './shapes.js';
import { resolveCircle } from './character.js';
import { chaosTune } from './replay.js';

// Builders for each kind of stand-in character
const SHIRTS = [0xe0533c, 0x3fa34d, 0xf0c419, 0x8e44ad, 0x1abc9c, 0xffffff, 0xe67e22, 0x34495e];
const PANTS = [0x2b2f3a, 0x5d4037, 0x1f3a60, 0x7f8c8d];
const SKINS = [0xd9a47c, 0x8d5524, 0xf1c27d, 0xc68642, 0xe0ac69];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const BUILDERS = {
  person: () => buildPerson({ shirt: pick(SHIRTS), pants: pick(PANTS), skin: pick(SKINS), hair: pick([0x3b2a1e, 0x111111, 0xb5651d, 0xd8c078, 0x888888]) }),
  dog: buildDog, raccoon: buildRaccoon, squirrel: buildSquirrel, bear: buildBear, deer: buildDeer,
  monster: () => buildPerson({ shirt: 0x4a2a6a, pants: 0x2a1a3a, skin: 0x5fae4a, hair: 0x2f5a20, eyes: 0xff2020, scale: 1.65 }),
};

// a flat dark-red puddle under a fallen body, and the red stump where a part was taken
const bloodGeo = new THREE.CircleGeometry(1, 12); bloodGeo.rotateX(-Math.PI / 2);
const bloodMat = new THREE.MeshBasicMaterial({ color: 0x5a0a0c, transparent: true, opacity: 0.8, depthWrite: false });
const stumpGeo = new THREE.SphereGeometry(1, 6, 4);
const stumpMat = new THREE.MeshBasicMaterial({ color: 0xb01418 });

export class NPC {
  constructor(type, spec, home) {
    this.type = type; this.spec = spec; this.home = home;
    this.look = BUILDERS[spec.build]();
    this.group = this.look.group;
    this.r = spec.radius;
    this.flashT = 0;
    this.blood = new THREE.Mesh(bloodGeo, bloodMat); this.blood.visible = false; this.blood.renderOrder = 1;
    const q = spec.build === 'person' || spec.build === 'monster';
    const sc = Math.max(0.5, spec.radius * 2.2);
    this.stump = new THREE.Mesh(stumpGeo, stumpMat); this.stump.visible = false;
    this.stump.scale.setScalar(q ? 0.1 : 0.09 + spec.radius * 0.12); this.stump.position.set(q ? 0.3 : 0, q ? 0.95 : 0.3, q ? 0 : 0.3 * sc); this.group.add(this.stump);
    attachContactShadow(this.group, (spec.radius || 0.42) * 1.15, (spec.radius || 0.42) * 1.15, 0.03, 0.40);
    this.spawn(home);
  }
  spawn(p) {
    this.x = p.x; this.z = p.z; this.yaw = Math.random() * 6.28; this.y = 0; this.vy = 0; this.kx = 0; this.kz = 0;
    this.health = this.spec.health; this.dead = false; this.deadT = 0; this.active = true;
    this.state = 'wander'; this.stateT = 0; this.target = null; this.speed = 0; this.phase = 0; this.t = 0;
    this.swingT = -1; this.attackCD = 0; this.fall = 0; this.taken = false;
    this.group.visible = true; this.stump.visible = false; this.blood.visible = false;
  }
  // got hit by the player or a car or a blast
  hit(dmg, fromX, fromZ, knock = 3, lift = 0) {
    if (this.dead) return false;
    this.health -= dmg / chaosTune().hp; this.flashT = 0.15;   // CHAOS: tougher
    const dx = this.x - fromX, dz = this.z - fromZ, l = Math.hypot(dx, dz) || 1;
    this.kx += dx / l * knock; this.kz += dz / l * knock; this.vy = Math.max(this.vy, lift);
    if (this.onBlood) this.onBlood(this.x, 0.9, this.z, this.health <= 0 ? 10 : 3);
    const gVfx = window.__game && window.__game.vfx;
    if (gVfx) gVfx.hitBurst(this.x, 1.1, this.z, this.health <= 0 || dmg >= 15);
    if (this.health <= 0 || dmg >= 18) triggerHitstop(this.health <= 0 ? 0.05 : 0.04);
    if (this.health <= 0) { setTelegraph(this.group, false); this.dead = true; this.deadT = 0; this.state = 'dead'; return true; }
    // how does it react?
    const s = this.spec;
    if (s.ai === 'neighbor') {
      if (s.build === 'person') { this.state = 'fight'; this.stateT = 14; this.yaw = Math.atan2(fromX - this.x, fromZ - this.z); }
      else { this.state = Math.random() < s.fightBack ? 'fight' : 'flee'; this.stateT = 7; }
    }
    else this.state = 'chase';
    return false;
  }

  step(dt, player, world, cars) {
    const s = this.spec;
    this.t += dt;
    if (this.flashT > 0) { this.flashT -= dt; this.look.mat.emissive.setHex(this.flashT > 0 ? 0xff4444 : 0x000000); }
    // flying from a hit / car / blast
    this.y += this.vy * dt; if (this.y > 0) this.vy -= 18 * dt; else { this.y = 0; this.vy = 0; }
    if (this.dead) {
      this.deadT += dt; this.fall = Math.min(1, this.fall + dt * 3);
      this.x += this.kx * dt; this.z += this.kz * dt; this.kx *= Math.exp(-4 * dt); this.kz *= Math.exp(-4 * dt);
      resolveCircle(this, world, null);
      const stay = this.stay || 60;                                    // the body stays so you can take a part
      if (this.deadT > stay - 3) this.y = -(this.deadT - (stay - 3)) * 0.5;   // then sinks away
      if (this.deadT > stay) { this.active = false; this.group.visible = false; this.blood.visible = false; }
      this._sync(); return;
    }
    const pdx = player.x - this.x, pdz = player.z - this.z, pd = Math.hypot(pdx, pdz);
    const canSee = player.onFoot && !player.dead && !player.swimming;   // nobody bothers a swimmer
    this.stateT -= dt; this.attackCD -= dt;
    // choose what to do
    if (s.ai === 'neighbor') {
      if ((this.state === 'flee' || this.state === 'fight') && this.stateT <= 0) this.state = 'wander';
      if (this.state === 'fight' && !canSee) this.state = 'wander';
    } else {
      const homeD = Math.hypot(this.x - this.home.x, this.z - this.home.z);
      if (canSee && pd < s.chase && homeD < s.leash) this.state = 'chase';
      else if (this.state === 'chase' && (!canSee || pd > s.chase * 1.4 || homeD > s.leash)) this.state = 'wander';
    }
    let dirX = 0, dirZ = 0, want = 0;
    const aggressive = this.state === 'chase' || this.state === 'fight';
    if (aggressive) {
      if (pd > s.reach * 0.8) { dirX = pdx / pd; dirZ = pdz / pd; want = s.run * chaosTune().speed; }
      else { this.yaw = Math.atan2(pdx, pdz); }
      if (pd < s.reach && this.attackCD <= 0 && this.swingT < 0) { this.swingT = 0; this.attackCD = s.attackEvery * chaosTune().cd; this._bit = false; }
    } else if (this.state === 'flee') {
      dirX = -pdx / (pd || 1); dirZ = -pdz / (pd || 1); want = s.run;
    } else {
      if (!this.target || this.stateT <= 0 || Math.hypot(this.target.x - this.x, this.target.z - this.z) < 1) {
        const a = Math.random() * 6.28, r = Math.random() * s.roam;
        this.target = Math.random() < 0.3 ? null : { x: this.home.x + Math.cos(a) * r, z: this.home.z + Math.sin(a) * r };
        this.stateT = 3 + Math.random() * 5;
      }
      if (this.target) { const dx = this.target.x - this.x, dz = this.target.z - this.z, l = Math.hypot(dx, dz) || 1; dirX = dx / l; dirZ = dz / l; want = s.walk; }
    }
    // attack swing (punch / bite / chomp) with brief wind-up telegraph before impact
    if (this.swingT >= 0) {
      this.swingT += dt / 0.5; want *= 0.3;
      setTelegraph(this.group, this.swingT < 0.5, Math.sin(Math.min(1, this.swingT / 0.5) * Math.PI));
      if (!this._bit && this.swingT > 0.5) { this._bit = true; if (canSee && pd < s.reach + 0.5 && player.hurt) player.hurt(s.damage * chaosTune().dmg, this.x, this.z, s.push || 3, this); }
      if (this.swingT >= 1) { this.swingT = -1; setTelegraph(this.group, false); }
    } else if (this.group.userData.__teleOn) { setTelegraph(this.group, false); }
    if (want > 0) { const ty = Math.atan2(dirX, dirZ); let d = ty - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, 8 * dt); }
    this.speed += (want - this.speed) * Math.min(1, 6 * dt);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const nx = this.x + (fx * this.speed + this.kx) * dt, nz = this.z + (fz * this.speed + this.kz) * dt;
    this.kx *= Math.exp(-6 * dt); this.kz *= Math.exp(-6 * dt);
    const wet = world.inWater(nx, nz);
    if (!wet) { this.x = nx; this.z = nz; } else if (this.target) this.target = null;
    resolveCircle(this, world, cars);
    this.phase += this.speed * dt * 2.7;
    this._sync();
  }
  _sync() {
    const g = this.group;
    g.position.set(this.x, this.y, this.z);
    const quad = !(this.spec.build === 'person' || this.spec.build === 'monster');
    g.rotation.set(quad ? 0 : -this.fall * Math.PI / 2, this.yaw, quad ? this.fall * Math.PI / 2 : 0, 'YXZ');
    if (this.fall > 0 && !quad && this.y >= 0) g.position.y = this.y + this.fall * 0.2;
    if (this.dead && this.active) {
      this.blood.visible = true; this.blood.position.set(this.x, 0.04, this.z);
      this.blood.scale.setScalar(Math.min(1, this.deadT * 1.2) * Math.max(0.6, this.spec.radius * 2.4) * (this.y < 0 ? Math.max(0, 1 + this.y) : 1));
    }
    this.look.animate(this.phase, this.dead ? 0 : Math.min(1, this.speed / 2.2), this.t, this.swingT);
  }
}

// Keeps a few of each kind alive around their spawn spots; dead ones come back after a while, out of sight.
export class Crowd {
  constructor(scene, config, spots) {
    this.scene = scene; this.cfg = config; this.spots = spots; this.list = []; this.kills = 0;
    for (const entry of config.NPCS) {
      const spec = config.NPC_TYPES[entry.type];
      for (let i = 0; i < entry.count; i++) {
        const sp = spots[entry.type] || spots.neighbor;
        const home = sp[i % sp.length];
        const n = new NPC(entry.type, spec, { x: home.x, z: home.z });
        n.respawnT = 0;
        n.stay = config.BODY_STAY_SECONDS;
        this.list.push(n); scene.add(n.group); scene.add(n.blood);
      }
    }
  }
  update(dt, player, world, cars) {
    for (const n of this.list) {
      if (n.active) { n.step(dt, player, world, cars); continue; }
      n.respawnT += dt;
      if (n.respawnT > this.cfg.NPC_RESPAWN_SECONDS) {
        const sp = this.spots[n.type] || this.spots.neighbor;
        const far = sp.filter((p) => Math.hypot(p.x - player.x, p.z - player.z) > 30);
        if (far.length) { const p = far[Math.floor(Math.random() * far.length)]; n.home = { x: p.x, z: p.z }; n.spawn(n.home); n.respawnT = 0; }
      }
    }
  }
  // nearest fallen body that still has its part
  nearestBody(x, z, range = 2.0) {
    let best = null, bd = range;
    for (const n of this.list) { if (!n.dead || !n.active || n.taken || n.deadT < 0.5) continue; const d = Math.hypot(n.x - x, n.z - z) - n.r * 0.5; if (d < bd) { bd = d; best = n; } }
    return best;
  }
  reset() { for (const n of this.list) { n.spawn(n.home); n.respawnT = 0; n.flashT = 0; n.look.mat.emissive.setHex(0); n.blood.visible = false; } }
  get alive() { return this.list.filter((n) => n.active && !n.dead).length; }
}
