import * as THREE from 'three';
import { attachContactShadow } from './pbr.js';
import { setTelegraph } from './vfx.js';
import { triggerHitstop } from './polish.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { gltfLoader, keepLod0 } from './gltf.js';
import { resolveCircle } from './character.js';
import { CONFIG } from './config.js';
import { chaosTune } from './replay.js';

// LEVEL 1 clubhouse enemies (story/missions.md "Clubhouse enemies", confirmed by Lenny Dec 16, 2026):
// Walker Walt, Juice Bro and Golf Cart Gary (driving his golf cart). They hang around the Verdana Village
// clubhouse and fight Shelly on sight. Easy fights: low health, slow attacks. Models: Forge 1 v2 (approved Dec 16).
// Loaded lazily when Shelly gets within LOAD_R of the clubhouse door, so the Level 1 start stays light.

const DOOR = { x: 317.445, z: -135.045 };      // main clubhouse door (same as partb.js; the clubhouse itself is never moved)
const OUT = { x: 0.7761, z: -0.6306 };          // outward normal of the door wall (toward the parking lot)
const SIDE = { x: -OUT.z, z: OUT.x };
const LOAD_R = 95;
const MPH9 = 4.02;                             // Gary rams Shelly at 9 mph

const at = (out, side) => ({ x: DOOR.x + OUT.x * out + SIDE.x * side, z: DOOR.z + OUT.z * out + SIDE.z * side });

export function installClubEnemies(A) {
  const { scene, world, hero, game, say, toast, particles, sfx } = A;
  const E = { loaded: false, loading: null, list: [], gary: null, shots: [], time: 0, sayT: 0 };
  const loader = gltfLoader();

  const inside = () => { const p = game.partBApi; return !!(p && (p.inClub || p.inInterior || p.inCavern)); };
  const inCar = () => !!(game.freeRoam && game.freeRoam.inCar);
  const dead = () => !!(game.life && game.life.dead) || hero.dead;
  const shellySafe = () => inside() || hero.swimming || dead();   // nothing hurts Shelly while swimming; indoors is out of reach

  function hurtShelly(dmg, fx, fz, push) {
    dmg *= chaosTune().dmg;   // CHAOS: enemies hit harder
    if (shellySafe() || inCar()) return;
    hero.hurt(dmg, fx, fz, push);
  }
  function bark(key) {
    if (E.sayT > 0 || inside()) return;
    E.sayT = 3.5; say(key);
  }

  // ---------- animation helpers ----------
  function makeActor(root, clips) {
    const mixer = new THREE.AnimationMixer(root);
    const acts = {};
    for (const c of clips) acts[c.name] = mixer.clipAction(c);
    const a = { root, mixer, acts, cur: null };
    a.play = (name, once = false, fade = 0.2) => {
      const next = acts[name]; if (!next || a.cur === next) return next;
      next.reset();
      if (once) { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; } else { next.setLoop(THREE.LoopRepeat, Infinity); next.clampWhenFinished = false; }
      next.fadeIn(fade).play();
      if (a.cur) a.cur.fadeOut(fade);
      a.cur = next;
      return next;
    };
    return a;
  }
  const dur = (a, name, fb) => (a.acts[name] ? a.acts[name].getClip().duration : fb);

  // ---------- melee enemies: Walt + Juice Bro ----------
  function makeMelee(kind, gltf, home, patrol) {
    const root = SkeletonUtils.clone(gltf.scene); keepLod0(root);
    const group = new THREE.Group(); group.add(root); scene.add(group);
    const a = makeActor(root, gltf.animations);
    const spec = kind === 'walt'
      ? { hp: 24, speed: 0.75, aggro: 13, reach: 2.1, dmg: 6, hitAt: 0.55, cd: 2.4, r: 0.55, spot: ['enemy_m2_walt_01'], name: 'WALT' }
      : kind === 'garyfoot' ? { hp: 12, speed: 1.4, aggro: 14, reach: 1.7, dmg: 6, hitAt: 0.5, cd: 2.0, r: 0.45, spot: ['enemy_m2_gary_01'], name: 'GARY' }
      : { hp: 32, speed: 1.7, aggro: 15, reach: 1.9, dmg: 7, hitAt: 0.5, cd: 1.9, r: 0.5, spot: ['enemy_m2_juicebro_01', 'enemy_m2_juicebro_03'], name: 'JUICE BRO' };
    const e = { kind, a, group, spec, x: home.x, z: home.z, r: spec.r, yaw: 0, hp: spec.hp, state: 'patrol', wp: 0, patrol,
      t: 0, atkT: -1, atkHit: false, cd: 0, spotted: false, koT: 0, thrown: false, throwT: -1, home };
    a.play('idle');
    E.list.push(e);
    return e;
  }

  function face(e, x, z, dt, rate = 6) {
    const want = Math.atan2(x - e.x, z - e.z);
    let d = want - e.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    e.yaw += d * Math.min(1, rate * dt);
  }
  function moveTo(e, x, z, speed, dt) {
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return d;
    const s = Math.min(d, speed * dt);
    e.x += dx / d * s; e.z += dz / d * s;
    resolveCircle(e, world, world.cars);
    face(e, x, z, dt);
    return d;
  }
  function syncGroup(e) { e.group.position.set(e.x, 0, e.z); e.group.rotation.y = e.yaw; }

  function knockOut(e) {
    setTelegraph(e.group, false);
    const gVfx = window.__game && window.__game.vfx;
    if (gVfx) gVfx.hitBurst(e.x, 1.2, e.z, true);
    triggerHitstop(0.052);
    e.state = 'ko'; e.koT = 0; e.atkT = -1;
    e.koCounted = true;
    e.a.play('hit_knockdown', true, 0.1);
    toast(e.spec.name + ' KO!');
    particles.dust(e.x, 0.4, e.z, 6);
  }

  function throwDumbbell(e) {
    const src = e.a.root.getObjectByName('dumbbell_r') || e.a.root.getObjectByName('dumbbell_l');
    let mesh;
    if (src) { mesh = src.clone(); mesh.scale.setScalar(1); }
    else mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3), new THREE.MeshLambertMaterial({ color: 0x555555 }));
    const g = new THREE.Group(); g.add(mesh); mesh.position.set(0, 0, 0);
    if (src) { src.updateWorldMatrix(true, false); const p = new THREE.Vector3(); src.getWorldPosition(p); g.position.copy(p); mesh.position.set(0, 0, 0); mesh.quaternion.identity(); }
    else g.position.set(e.x, 1.2, e.z);
    scene.add(g);
    const dx = hero.x - e.x, dz = hero.z - e.z, d = Math.hypot(dx, dz) || 1;
    E.shots.push({ g, x: e.x, z: e.z, dx: dx / d, dz: dz / d, speed: 6, life: 2.2, y0: g.position.y });
    bark('enemy_m2_juicebro_02');
  }

  function updateMelee(e, dt) {
    const s = e.spec;
    const CH = chaosTune();
    e.cd -= dt;
    const dHero = Math.hypot(hero.x - e.x, hero.z - e.z);
    if (e.state === 'ko') {
      e.koT += dt;
      e.a.mixer.update(dt);
      if (e.koT > 25) {   // easy game: they get back up later, away from Shelly
        e.hp = s.hp; e.state = 'patrol'; e.spotted = false; e.thrown = false; e.x = e.home.x; e.z = e.home.z;
        e.a.cur = null; e.a.play('idle');
      }
      syncGroup(e);
      return;
    }
    const canSee = !shellySafe() && !inCar() && dHero < s.aggro;
    if (e.state === 'patrol' && canSee) {
      e.state = 'chase';
      if (!e.spotted) { e.spotted = true; bark(s.spot[Math.floor(Math.random() * s.spot.length)]); }
    }
    if (e.state === 'chase' && (shellySafe() || inCar() || dHero > s.aggro * 1.8)) e.state = 'patrol';

    if (e.throwT >= 0) {   // Juice Bro's single dumbbell throw at half health
      e.throwT += dt;
      face(e, hero.x, hero.z, dt);
      if (e.throwT > 0.45 && !e.throwDone) { e.throwDone = true; throwDumbbell(e); }
      if (e.throwT > dur(e.a, 'attack', 1.4)) { e.throwT = -1; e.a.play('idle'); }
      e.a.mixer.update(dt); syncGroup(e); return;
    }

    if (e.atkT >= 0) {
      e.atkT += dt;
      face(e, hero.x, hero.z, dt, 3);
      const D = dur(e.a, 'attack', 1.5);
      const windEnd = D * s.hitAt;
      setTelegraph(e.group, !e.atkHit && e.atkT < windEnd, Math.sin(Math.min(1, e.atkT / Math.max(0.05, windEnd)) * Math.PI));
      if (!e.atkHit && e.atkT >= windEnd) {
        e.atkHit = true; setTelegraph(e.group, false);
        if (Math.hypot(hero.x - e.x, hero.z - e.z) < s.reach + 0.4 && !shellySafe()) hurtShelly(s.dmg, e.x, e.z, 3);
      }
      if (e.atkT >= D) { e.atkT = -1; e.cd = s.cd * CH.cd; setTelegraph(e.group, false); e.a.play(e.state === 'chase' ? 'walk' : 'idle'); }
      e.a.mixer.update(dt); syncGroup(e); return;
    }

    if (e.state === 'chase') {
      if (e.kind === 'bro' && !e.thrown && e.hp <= s.hp / 2 && dHero > 3 && dHero < 12) {
        e.thrown = true; e.throwT = 0; e.throwDone = false; e.a.play('attack', true, 0.15);
      } else if (dHero < s.reach && e.cd <= 0) {
        e.atkT = 0; e.atkHit = false; e.a.play('attack', true, 0.12);
      } else if (dHero >= s.reach * 0.85) {
        moveTo(e, hero.x, hero.z, s.speed * CH.speed, dt); e.a.play(e.kind === 'bro' && dHero > 7 ? 'run' : 'walk');
      } else { face(e, hero.x, hero.z, dt); e.a.play('idle'); }
    } else {
      const p = e.patrol[e.wp];
      const d = moveTo(e, p.x, p.z, s.speed * 0.7, dt);
      if (d < 0.4) e.wp = (e.wp + 1) % e.patrol.length;
      e.a.play('walk');
    }
    e.a.mixer.update(dt); syncGroup(e);
  }

  // ---------- Golf Cart Gary ----------
  function makeGary(garyGltf, cartGltf) {
    const cart = cartGltf.scene.clone(true); keepLod0(cart);
    const cartGroup = new THREE.Group(); cartGroup.name = 'gary_golf_cart'; cartGroup.add(cart); attachContactShadow(cartGroup, 0.95, 1.55, 0.04, 0.46); scene.add(cartGroup);
    const gary = SkeletonUtils.clone(garyGltf.scene); keepLod0(gary);
    const a = makeActor(gary, garyGltf.animations);
    const seat = cart.getObjectByName('seat_driver');
    const sp = seat ? seat.position.clone() : new THREE.Vector3(0.27, 0.3, -0.28);
    gary.position.copy(sp); cartGroup.add(gary);
    a.play('drive');
    const wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map((n) => cart.getObjectByName(n)).filter(Boolean);
    const home = at(17, 11);
    const g = { kind: 'gary', cartGroup, gary, a, wheels, seatPos: sp.clone(), x: home.x, z: home.z, yaw: Math.atan2(-SIDE.x, -SIDE.z), home,
      hp: 40, state: 'patrol', wp: 0, patrol: [at(17, 11), at(22, -6), at(14, -12), at(12, 6)], speed: 0,
      turnT: 0, turnPhase: 0, ramCD: 0, spotted: false, out: false, koT: 0, r: 1.3, hitSaid: false };
    E.gary = g;
    return g;
  }

  function garyOut(g) {   // Gary climbs out and fights on foot once knocked out of / beaten in the cart
    if (g.out) return;
    g.out = true;
    E.cartHome = { x: g.x, z: g.z, yaw: g.yaw };
    scene.attach(g.gary);
    const ex = g.cartGroup.localToWorld(new THREE.Vector3(1.3, 0, -0.28));
    g.foot = makeMelee('garyfoot', { scene: g.gary, animations: Object.values(g.a.acts).map((x) => x.getClip()), cloneFree: true }, { x: ex.x, z: ex.z }, [at(12, 6), at(16, 2)]);
    // makeMelee cloned; drop the attached original
    scene.remove(g.gary);
    g.foot.gary = true;
    g.foot.yaw = g.yaw;
    g.state = 'parked';
  }

  // makeMelee clones its gltf scene; for Gary on foot we pass the already-cloned model, so handle cloneFree.
  const _makeMelee = makeMelee;

  function updateGary(g, dt) {
    g.ramCD -= dt;
    if (g.state === 'ko') { g.koT += dt; g.speed = 0; g.a.mixer.update(dt); return; }
    if (g.out) {
      g.cartGroup.position.set(g.x, 0, g.z); g.cartGroup.rotation.y = g.yaw;
      return;
    }
    const dHero = Math.hypot(hero.x - g.x, hero.z - g.z);
    const canSee = !shellySafe() && dHero < 24;
    if (g.state === 'patrol' && canSee) { g.state = 'chase'; if (!g.spotted) { g.spotted = true; bark('enemy_m2_gary_01'); } }
    if ((g.state === 'chase' || g.state === 'turn') && (shellySafe() || dHero > 42)) g.state = 'patrol';

    let targetSpeed = 2.2, tx, tz;
    if (g.state === 'chase') {
      tx = hero.x; tz = hero.z; targetSpeed = MPH9;
      const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
      const ahead = (hero.x - g.x) * fx + (hero.z - g.z) * fz;
      if (ahead < -1.0 && dHero < 6) { g.state = 'turn'; g.turnT = 0; g.turnPhase = 0; bark('enemy_m2_gary_02'); }
    } else if (g.state === 'turn') {
      // 7-point turn: back up turning one way, pull forward turning the other, repeat until facing Shelly
      g.turnT += dt;
      const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
      const want = Math.atan2(hero.x - g.x, hero.z - g.z);
      let d = want - g.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) < 0.35 || g.turnT > 9) { g.state = 'chase'; if (dHero < 24 && !shellySafe()) bark('enemy_m2_gary_03'); }
      const leg = Math.floor(g.turnT / 1.3) % 2;        // 0 = reverse, 1 = forward
      const dir = leg === 0 ? -1 : 1;
      targetSpeed = dir * 1.6;
      g.yaw += (d >= 0 ? 1 : -1) * dir * 0.9 * dt;
      tx = null;
    } else {
      const p = g.patrol[g.wp]; tx = p.x; tz = p.z;
      if (Math.hypot(p.x - g.x, p.z - g.z) < 1.5) g.wp = (g.wp + 1) % g.patrol.length;
    }
    if (tx !== null && tx !== undefined) {
      const want = Math.atan2(tx - g.x, tz - g.z);
      let d = want - g.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      g.yaw += Math.max(-1.4 * dt, Math.min(1.4 * dt, d));
      if (Math.abs(d) > 1.2) targetSpeed *= 0.4;
    }
    g.speed += (targetSpeed - g.speed) * Math.min(1, 2.5 * dt);
    const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
    g.x += fx * g.speed * dt; g.z += fz * g.speed * dt;
    const c = { x: g.x, z: g.z, r: g.r }; resolveCircle(c, world, world.cars); g.x = c.x; g.z = c.z;
    // keep clear of the clubhouse door so entry is never blocked
    const dd = Math.hypot(g.x - DOOR.x, g.z - DOOR.z);
    if (dd < 4.2) { g.x = DOOR.x + (g.x - DOOR.x) / (dd || 1) * 4.2; g.z = DOOR.z + (g.z - DOOR.z) / (dd || 1) * 4.2; if (g.state !== 'turn') g.state = 'turn', g.turnT = 0; }
    // ram Shelly
    if (!shellySafe() && !inCar() && g.ramCD <= 0) {
      const dx = hero.x - g.x, dz = hero.z - g.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (Math.abs(along) < 1.7 && side < 1.05 && Math.abs(g.speed) > 1.5) {
        g.ramCD = 2.0; hurtShelly(8, g.x, g.z, 6); bark('enemy_m2_gary_03');
        if (sfx) sfx.hit(0.5);
      }
    }
    for (const w of g.wheels) w.rotation.x += g.speed * dt / 0.23;
    g.cartGroup.position.set(g.x, 0, g.z); g.cartGroup.rotation.y = g.yaw;
    g.a.mixer.update(dt);
  }

  function hitGaryCart(dmg) {
    const g = E.gary; if (!g || g.out) return false;
    g.hp -= dmg;
    if (sfx) sfx.hit(0.4);
    if (g.hp <= 0) { garyOut(g); const f = g.foot; if (f) { f.hp = 12; } toast('GARY IS OUT OF HIS CART!'); }
    else if (!g.hitSaid) { g.hitSaid = true; }
    return true;
  }

  // ---------- cars hit the clubhouse enemies hard (Dec 19) ----------
  E.carHit = (c) => {
    if (!E.loaded || !c || c.speed < 2.5) return;
    const dmg = Math.max(45, c.speed * 14);
    for (const e of E.list) {
      if (e.state === 'ko' || e.carHitT > E.time) continue;
      if (Math.hypot(e.x - c.x, e.z - c.z) < e.r + Math.max(c.hx || 1, 1) + 0.6) { e.carHitT = E.time + 1.0; e.hp -= dmg / chaosTune().hp; if (e.hp <= 0) knockOut(e); }
    }
    const g = E.gary;
    if (g && !g.out && Math.hypot(g.x - c.x, g.z - c.z) < 2.6 && !(g.carHitT > E.time)) { g.carHitT = E.time + 1.0; hitGaryCart(dmg); }
  };

  // ---------- body-part salvage (story: every non-boss enemy drops a body part) ----------
  E.nearestBody = (x, z, range = 2.2) => {
    let best = null, bd = range;
    for (const e of E.list) {
      if (e.state !== 'ko' || e.taken) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };
  E.takePart = (e) => {
    e.taken = true;
    const id = e.kind === 'walt' ? 'leg' : 'arm';   // Walt: the walker leg; Juice Bro / Gary: an arm
    return id;
  };

  // ---------- steal the golf cart (Dec 19) ----------
  E.cartStolen = false;
  E.cartDriven = false;
  E.cartNear = (x, z) => {
    const g = E.gary;
    if (!E.loaded || !g || E.cartDriven || g.cartBlown) return false;
    return Math.hypot(g.x - x, g.z - z) < 3.2;
  };
  E.stealCart = () => {
    const g = E.gary; if (!g) return null;
    if (!g.out) garyOut(g);
    E.cartStolen = true; E.cartDriven = true;
    g.speed = 0;
    // Seat Shelly visibly in the open-sided golf cart driver's seat
    const sp = g.seatPos || new THREE.Vector3(0.27, 0.3, -0.28);
    g.cartGroup.add(hero.group);
    hero.group.visible = true;
    hero.group.position.set(sp.x, sp.y - 0.12, sp.z);
    hero.group.rotation.set(0, 0, 0);
    hero.group.scale.set(0.88, 0.82, 0.88);
    if (hero.look && hero.look.animate) hero.look.animate(0, 0, 0, 0);
    return g;
  };
  E.leaveCart = () => {
    E.cartDriven = false;
    if (hero.group.parent !== scene) scene.add(hero.group);
    hero.group.scale.set(1, 1, 1);
    hero.group.rotation.set(0, hero.yaw, 0);
    hero.group.visible = true;
  };
  E.cartPose = () => { const g = E.gary; return g ? { x: g.x, z: g.z, yaw: g.yaw } : null; };
  E.driveCart = (dt, inp, world) => {
    const g = E.gary; if (!g) return;
    // same feel as the cars: gas, brake/reverse, steer
    const maxF = 7.5, maxR = 3;
    if (inp.gas) g.speed += 6 * dt; else if (inp.brake) g.speed -= (g.speed > 0.2 ? 10 : 4) * dt; else g.speed *= Math.exp(-1.2 * dt);
    g.speed = Math.max(-maxR, Math.min(maxF, g.speed));
    const steer = inp.steer || 0;
    g.yaw += steer * 1.6 * dt * Math.max(-1, Math.min(1, g.speed / 2));
    hero.x = g.x; hero.z = g.z; hero.yaw = g.yaw;
    if (hero.look && hero.look.animate) hero.look.animate(0, 0, dt, 0);
    const px = g.x, pz = g.z;
    g.x += Math.sin(g.yaw) * g.speed * dt; g.z += Math.cos(g.yaw) * g.speed * dt;
    const c = { x: g.x, z: g.z, r: 1.2 }; resolveCircle(c, world, world.cars);
    if (Math.hypot(c.x - g.x, c.z - g.z) > 0.01 && Math.abs(g.speed) > 3) E.cartHit(Math.abs(g.speed));
    if (Math.hypot(c.x - g.x, c.z - g.z) > 0.01) g.speed *= 0.5;
    g.x = c.x; g.z = c.z;
    // cart runs over enemies
    if (Math.abs(g.speed) > 2.5) E.carHit({ x: g.x, z: g.z, speed: Math.abs(g.speed), hx: 1.0 });
    for (const w of g.wheels) w.rotation.x += g.speed * dt / 0.23;
    g.cartGroup.position.set(g.x, 0, g.z); g.cartGroup.rotation.y = g.yaw;
  };
  E.cartHits = 0;
  E.cartHit = (impact) => {
    const g = E.gary; if (!g || g.cartBlown || g.cartFire) return;
    E.cartHits++;
    if (E.cartHits >= 3) { g.cartFire = true; g.fireT = 0; toast('GOLF CART ON FIRE! GET AWAY!'); if (sfx) sfx.fire(); }
  };

  // ---------- Shelly's swing ----------
  const prevSwing = hero.onSwingHit;
  hero.onSwingHit = (weapon) => {
    if (prevSwing) prevSwing(weapon);
    if (!E.loaded) return;
    const w = weapon || CONFIG.WEAPONS.fists;
    const fx = Math.sin(hero.yaw), fz = Math.cos(hero.yaw);
    for (const e of E.list) {
      if (e.state === 'ko') continue;
      const dx = e.x - hero.x, dz = e.z - hero.z, d = Math.hypot(dx, dz);
      if (d < w.reach + e.r + 0.3 && (dx * fx + dz * fz) / (d || 1) > (w.arc ?? 0.25) - 0.1) {
        e.hp -= w.damage / chaosTune().hp; particles.dust(e.x, 1.0, e.z, 4);   // CHAOS: tougher
        const k = e.gary ? null : e;
        if (e.hp <= 0) knockOut(e);
        else {
          e.a.play('hit_knockdown', true, 0.08); e.flinch = 0.35;
          if (e.kind === 'walt') bark('enemy_m2_walt_02');
          e.state = 'chase';
          e.x += dx / (d || 1) * 0.3; e.z += dz / (d || 1) * 0.3;
        }
        if (sfx) sfx.hit(0.5);
      }
    }
    const g = E.gary;
    if (g && !g.out) {
      const px = hero.x + fx * w.reach * 0.65, pz = hero.z + fz * w.reach * 0.65;
      if (Math.hypot(g.x - px, g.z - pz) < 1.9) hitGaryCart(w.damage);
    }
  };

  // flinch recovery
  function flinchCheck(e, dt) {
    if (e.flinch > 0) {
      e.flinch -= dt;
      if (e.flinch <= 0 && e.state !== 'ko') { e.a.cur = null; e.a.play('idle'); }
      e.a.mixer.update(dt); syncGroup(e);
      return true;
    }
    return false;
  }

  // ---------- loading ----------
  async function load() {
    if (E.loading) return E.loading;
    E.loading = Promise.all([
      loader.loadAsync('models/l1/enemy_walker_senior_web.glb'),
      loader.loadAsync('models/l1/enemy_juice_bro_web.glb'),
      loader.loadAsync('models/l1/enemy_golf_cart_gary_web.glb'),
      loader.loadAsync('models/l1/golf_cart_web.glb'),
    ]).then(([walt, bro, gary, cart]) => {
      for (const gl of [walt, bro, gary]) keepLod0(gl.scene);
      const w1 = makeMelee('walt', walt, at(7, -4), [at(7, -4), at(9, 3)]);
      const w2 = makeMelee('walt', walt, at(12, 7), [at(12, 7), at(6, 9)]);
      const b1 = makeMelee('bro', bro, at(9, 5), [at(9, 5), at(14, 1)]);
      const b2 = makeMelee('bro', bro, at(15, -7), [at(15, -7), at(10, -9)]);
      for (const e of [w1, w2, b1, b2]) { e.yaw = Math.random() * 6.28; syncGroup(e); }
      makeGary(gary, cart);
      E.loaded = true;
    }).catch((e) => { console.error('Clubhouse enemies failed to load', e); });
    return E.loading;
  }

  function updateShots(dt) {
    for (let i = E.shots.length - 1; i >= 0; i--) {
      const s = E.shots[i];
      s.life -= dt;
      s.x += s.dx * s.speed * dt; s.z += s.dz * s.speed * dt;
      s.g.position.x = s.x; s.g.position.z = s.z; s.g.rotation.x += dt * 9;
      let gone = s.life <= 0;
      if (!gone && !shellySafe() && Math.hypot(hero.x - s.x, hero.z - s.z) < 0.8) { hurtShelly(6, s.x - s.dx, s.z - s.dz, 3); gone = true; }
      if (gone) { scene.remove(s.g); E.shots.splice(i, 1); }
    }
  }

  E.update = (dt) => {
    E.time += dt; E.sayT -= dt;
    if (!E.loaded) {
      if (game.freeRoam && Math.hypot(hero.x - DOOR.x, hero.z - DOOR.z) < LOAD_R) load();
      return;
    }
    updateShots(dt);
    if (inside()) { for (const e of E.list) e.a.mixer.update(dt); if (E.gary) E.gary.a.mixer.update(dt); return; }
    for (const e of E.list) { if (!flinchCheck(e, dt)) updateMelee(e, dt); }
    if (E.gary) updateGary(E.gary, dt);
    if (E.cartDriven && E.gary) { const g = E.gary; g.cartGroup.position.set(g.x, 0, g.z); g.cartGroup.rotation.y = g.yaw; }
    const g = E.gary;
    if (g && g.cartFire && !g.cartBlown) {
      g.fireT += dt;
      particles.flame(g.x + (Math.random() - .5), 1.0, g.z + (Math.random() - .5));
      E.fireLeft = 5 - g.fireT;
      if (g.fireT >= 5) {
        g.cartBlown = true; g.cartFire = false; E.fireLeft = 0;
        particles.dust(g.x, 1, g.z, 12);
        const inIt = E.cartDriven;
        const d = Math.hypot(hero.x - g.x, hero.z - g.z);
        if ((inIt || d < 4) && !hero.swimming) { hero.health = 0; }
        if (E.onCartBoom) E.onCartBoom();
        g.cartGroup.traverse((o) => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.setHex(0x161616); } });
      }
    }
    E.fireTick && E.fireTick(g && g.cartFire ? E.fireLeft : null);
  };
  E.debug = () => ({
    loaded: E.loaded,
    enemies: E.list.map((e) => ({ kind: e.kind, x: +e.x.toFixed(1), z: +e.z.toFixed(1), hp: e.hp, state: e.state, clip: e.a.cur ? e.a.cur.getClip().name : null })),
    gary: E.gary ? { x: +E.gary.x.toFixed(1), z: +E.gary.z.toFixed(1), hp: E.gary.hp, state: E.gary.state, out: E.gary.out, speed: +E.gary.speed.toFixed(2) } : null,
    shots: E.shots.length, hero: { x: +hero.x.toFixed(1), z: +hero.z.toFixed(1), hp: Math.round(hero.health) },
  });
  E.hit = (kind, dmg) => { const e = E.list.find((q) => q.kind === kind && q.state !== 'ko'); if (e) { e.hp -= dmg / chaosTune().hp; if (e.hp <= 0) knockOut(e); } };
E.fireTick = (left) => {
    let el = document.getElementById('fireCountdown');
    if (left === null || left === undefined) { if (el && el.dataset.cart) { el.style.display = 'none'; delete el.dataset.cart; } return; }
    if (!el) { el = document.createElement('div'); el.id = 'fireCountdown'; el.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:14;pointer-events:none;padding:6px 14px;border-radius:12px;background:rgba(120,20,0,.78);color:#fff;font:900 20px system-ui,sans-serif;text-align:center;text-shadow:0 2px 4px #000'; document.body.appendChild(el); }
    el.dataset.cart = '1'; el.style.display = 'block';
    el.innerHTML = 'CART ON FIRE!<br>GET AWAY! ' + Math.max(0, Math.ceil(left));
  };
  game.clubEnemies = E;
  return E;
}
