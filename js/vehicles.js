import * as THREE from 'three';
import { Car } from './car.js';
import { CarDamage } from './damage.js';

// One drivable car: driving + damage + burning/exploding.
// seconds a stolen car burns (fire) before it blows up (Lenny, Dec 19)
export const STOLEN_FIRE_SECONDS = 5;

export class Vehicle {
  constructor(config, particles, spec) {
    this.cfg = config; this.spec = spec;
    this.car = new Car(config);
    this.car.cageBreakSpeed = config.CAGE_BREAK_SPEED;
    this.particles = particles;
    this.burnT = 0; this.exploded = false; this.sunk = false;
  }
  async load(scene) {
    await this.car.load(this.cfg, this.spec);
    this.damage = new CarDamage(this.car, this.particles);
    this.damage.attach(this.car.body);
    scene.add(this.car.group);
  }
  place(x, z, yaw) {
    this.car.place(x, z, yaw); this.car.engineOff = false;
    this.damage.repair(); this.damage.exploded = false; this.burnT = 0; this.exploded = false; this.sunk = false;
  }
  // returns true the moment it blows up
  update(dt) {
    this.damage.update(dt);
    if (this.damage.wrecked && !this.exploded) {
      this.burnT += dt;
      if (this.burnT >= (this.damage.stolenRule ? (this.damage.fireDelay || STOLEN_FIRE_SECONDS) : this.cfg.EXPLODE_DELAY)) { this.exploded = true; this.damage.exploded = true; this.damage.burnOut(); return true; }
    }
    return false;
  }
}

// Fireballs (a few reused glowing balls) + white flash
export class Explosions {
  constructor(scene, particles, debris) {
    this.particles = particles; this.debris = debris; this.balls = [];
    const geo = new THREE.SphereGeometry(1, 12, 8);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; scene.add(m); this.balls.push({ m, t: 9 });
    }
    this.next = 0;
  }
  boom(x, z, y0 = 0) {
    const b = this.balls[this.next]; this.next = (this.next + 1) % this.balls.length;
    b.t = 0; b.x = x; b.z = z; b.y0 = y0; b.m.visible = true; b.m.position.set(x, 1 + y0, z);
    for (let i = 0; i < 40; i++) this.particles.fire.emit(x + (Math.random() - .5) * 2, y0 + 0.6 + Math.random() * 1.5, z + (Math.random() - .5) * 2, (Math.random() - .5) * 9, 3 + Math.random() * 6, (Math.random() - .5) * 9, 0.6 + Math.random() * 0.4, 1, 0.5 + Math.random() * 0.4, 0.1, 1);
    for (let i = 0; i < 25; i++) this.particles.smokePuff(x + (Math.random() - .5) * 3, y0 + 1 + Math.random() * 2, z + (Math.random() - .5) * 3, true);
    const dark = new THREE.Color(0x1c1c1c), metal = new THREE.Color(0x555555);
    for (let i = 0; i < 18; i++) this.debris.chunks.spawn(x, y0 + 1 + Math.random(), z, (Math.random() - .5) * 16, 5 + Math.random() * 7, (Math.random() - .5) * 16, 0.15 + Math.random() * 0.3, i % 2 ? dark : metal);
    for (let i = 0; i < 8; i++) this.debris.bars.spawn(x, y0 + 1, z, (Math.random() - .5) * 14, 6 + Math.random() * 6, (Math.random() - .5) * 14, 0.8 + Math.random() * 1.2);
    for (let i = 0; i < 4; i++) this.debris.glass.spawn(x, y0 + 1.2, z, (Math.random() - .5) * 10, 4 + Math.random() * 4, (Math.random() - .5) * 10, 0.3);
  }
  update(dt) {
    for (const b of this.balls) {
      if (!b.m.visible) continue;
      b.t += dt;
      const k = b.t / 0.7;
      if (k >= 1) { b.m.visible = false; continue; }
      b.m.scale.setScalar(1 + k * 6); b.m.position.y = (b.y0 || 0) + 1 + k * 2;
      b.m.material.opacity = 1 - k; b.m.material.color.setHSL(0.08 - k * 0.06, 1, 0.6 - k * 0.3);
    }
  }
}
