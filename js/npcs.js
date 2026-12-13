import * as THREE from 'three';
import { buildPerson, buildDog, buildGator } from './shapes.js';
import { resolveCircle } from './character.js';

// Builders for each kind of stand-in character
const SHIRTS = [0xe0533c, 0x3fa34d, 0xf0c419, 0x8e44ad, 0x1abc9c, 0xffffff, 0xe67e22, 0x34495e];
const PANTS = [0x2b2f3a, 0x5d4037, 0x1f3a60, 0x7f8c8d];
const SKINS = [0xd9a47c, 0x8d5524, 0xf1c27d, 0xc68642, 0xe0ac69];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const BUILDERS = {
  person: () => buildPerson({ shirt: pick(SHIRTS), pants: pick(PANTS), skin: pick(SKINS), hair: pick([0x3b2a1e, 0x111111, 0xb5651d, 0xd8c078, 0x888888]) }),
  dog: buildDog,
  gator: buildGator,
  monster: () => buildPerson({ shirt: 0x4a2a6a, pants: 0x2a1a3a, skin: 0x5fae4a, hair: 0x2f5a20, eyes: 0xff2020, scale: 1.65 }),
};

export class NPC {
  constructor(type, spec, home) {
    this.type = type; this.spec = spec; this.home = home;
    this.look = BUILDERS[spec.build]();
    this.group = this.look.group;
    this.r = spec.radius;
    this.flashT = 0;
    this.spawn(home);
  }
  spawn(p) {
    this.x = p.x; this.z = p.z; this.yaw = Math.random() * 6.28; this.y = 0; this.vy = 0; this.kx = 0; this.kz = 0;
    this.health = this.spec.health; this.dead = false; this.deadT = 0; this.active = true;
    this.state = 'wander'; this.stateT = 0; this.target = null; this.speed = 0; this.phase = 0; this.t = 0;
    this.swingT = -1; this.attackCD = 0; this.fall = 0;
    this.group.visible = true;
  }
  // got hit by the player or a car or a blast
  hit(dmg, fromX, fromZ, knock = 3, lift = 0) {
    if (this.dead) return false;
    this.health -= dmg; this.flashT = 0.15;
    const dx = this.x - fromX, dz = this.z - fromZ, l = Math.hypot(dx, dz) || 1;
    this.kx += dx / l * knock; this.kz += dz / l * knock; this.vy = Math.max(this.vy, lift);
    if (this.health <= 0) { this.dead = true; this.deadT = 0; this.state = 'dead'; return true; }
    // how does it react?
    const s = this.spec;
    if (s.ai === 'neighbor') { this.state = Math.random() < s.fightBack ? 'fight' : 'flee'; this.stateT = s.ai === 'neighbor' ? 7 : 4; }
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
      if (this.deadT > 7) this.y = -(this.deadT - 7) * 0.6;           // sink away
      if (this.deadT > 9) { this.active = false; this.group.visible = false; }
      this._sync(); return;
    }
    const pdx = player.x - this.x, pdz = player.z - this.z, pd = Math.hypot(pdx, pdz);
    const canSee = player.onFoot && !player.dead;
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
      if (pd > s.reach * 0.8) { dirX = pdx / pd; dirZ = pdz / pd; want = s.run; }
      else { this.yaw = Math.atan2(pdx, pdz); }
      if (pd < s.reach && this.attackCD <= 0 && this.swingT < 0) { this.swingT = 0; this.attackCD = s.attackEvery; this._bit = false; }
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
    // attack swing (punch / bite / chomp)
    if (this.swingT >= 0) {
      this.swingT += dt / 0.5; want *= 0.3;
      if (!this._bit && this.swingT > 0.5) { this._bit = true; if (canSee && pd < s.reach + 0.5 && player.hurt) player.hurt(s.damage, this.x, this.z, s.push || 3, this); }
      if (this.swingT >= 1) this.swingT = -1;
    }
    if (want > 0) { const ty = Math.atan2(dirX, dirZ); let d = ty - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, 8 * dt); }
    this.speed += (want - this.speed) * Math.min(1, 6 * dt);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const nx = this.x + (fx * this.speed + this.kx) * dt, nz = this.z + (fz * this.speed + this.kz) * dt;
    this.kx *= Math.exp(-6 * dt); this.kz *= Math.exp(-6 * dt);
    const wet = world.inWater(nx, nz);
    if (!wet || s.swims) { this.x = nx; this.z = nz; } else if (this.target) this.target = null;
    resolveCircle(this, world, cars);
    this.phase += this.speed * dt * 2.7;
    this._sync();
  }
  _sync() {
    const g = this.group;
    g.position.set(this.x, this.y, this.z);
    const quad = this.spec.build === 'dog' || this.spec.build === 'gator';
    g.rotation.set(quad ? 0 : -this.fall * Math.PI / 2, this.yaw, quad ? this.fall * Math.PI / 2 : 0, 'YXZ');
    if (this.fall > 0 && !quad && this.y >= 0) g.position.y = this.y + this.fall * 0.2;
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
        this.list.push(n); scene.add(n.group);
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
  reset() { for (const n of this.list) { n.spawn(n.home); n.respawnT = 0; n.flashT = 0; n.look.mat.emissive.setHex(0); } }
  get alive() { return this.list.filter((n) => n.active && !n.dead).length; }
}
