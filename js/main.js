import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Input, NO_INPUT } from './input.js';
import { Car } from './car.js';
import { Character } from './character.js';
import { loadWorld } from './world.js';
import { Pallets } from './pallets.js';
import { Sfx, Shake } from './fx.js';
import { Debris, Particles } from './effects.js';
import { Cages, HouseMarks } from './breakables.js';
import { CarDamage } from './damage.js';
import { circleVsObb } from './collision.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- loading screen ----------
const parts = { world: 0, pallet: 0, car: 0 };
const weights = { world: 0.8, pallet: 0.1, car: 0.1 };
function setProgress(name, v, text) {
  parts[name] = v;
  const total = Object.keys(parts).reduce((s, k) => s + parts[k] * weights[k], 0);
  $('barFill').style.width = Math.round(total * 100) + '%';
  if (text) $('loadText').textContent = text + ' ' + Math.round(total * 100) + '%';
}

// Does the line from (x1,z1) to (x2,z2) go into this box? Returns 0..1 (how far along) or 1 if not.
function segmentHitsBox(x1, z1, x2, z2, b) {
  const l1x = (x1 - b.x) * b.ax + (z1 - b.z) * b.az, l1z = (x1 - b.x) * b.bx + (z1 - b.z) * b.bz;
  const l2x = (x2 - b.x) * b.ax + (z2 - b.z) * b.az, l2z = (x2 - b.x) * b.bx + (z2 - b.z) * b.bz;
  let t0 = 0, t1 = 1;
  for (const [p, q, h] of [[l1x, l2x - l1x, b.hx], [l1z, l2z - l1z, b.hz]]) {
    if (Math.abs(q) < 1e-9) { if (p < -h || p > h) return 1; continue; }
    let ta = (-h - p) / q, tb = (h - p) / q; if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return 1;
  }
  return t0;
}

async function main() {
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_PIXEL_RATIO);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = false;

  const SKY = 0x9cc6ea;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 90, 380);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7a55, 1.55));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6); sun.position.set(-60, 120, 40); scene.add(sun);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 600);
  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  const input = new Input();
  const sfx = new Sfx();
  const shake = new Shake();
  input.onFirstInput = () => { sfx.unlock(); $('hint').classList.add('hide'); };

  // ---------- load everything ----------
  setProgress('world', 0, 'Loading Napa Loop street');
  const car = new Car(CONFIG);
  car.cageBreakSpeed = CONFIG.CAGE_BREAK_SPEED;
  const hero = new Character(CONFIG);
  const pallets = new Pallets(scene, CONFIG, null);
  const [world] = await Promise.all([
    loadWorld(CONFIG, scene, (p) => setProgress('world', p, 'Loading Napa Loop street')),
    pallets.load((p) => setProgress('pallet', p, 'Loading pallet')),
    car.load(CONFIG).then(() => hero.load()).then(() => setProgress('car', 1, 'Loading car')),
  ]);
  scene.add(car.group); scene.add(hero.group);
  setProgress('world', 1, 'Almost ready');

  const debris = new Debris(scene);
  const particles = new Particles(scene);
  const cages = new Cages(scene, world, debris);
  const marks = new HouseMarks(scene, debris, particles);
  const damage = new CarDamage(car, particles);
  damage.attach(car.body);

  // ---------- game events ----------
  let toastTimer = 0;
  const toast = (text) => { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1100); };
  let flashTimer = 0;
  car.onCrash = (impact, hit, box, local) => {
    const power = Math.min(1, impact / 16);
    shake.add(0.25 + power * 0.75);
    sfx.crash(power);
    if (impact > 7) { $('crashFlash').classList.add('on'); clearTimeout(flashTimer); flashTimer = setTimeout(() => $('crashFlash').classList.remove('on'), 120); }
    if (impact > 10) toast('CRASH!');
    damage.hit(new THREE.Vector3(local.x, 0.75, local.z), new THREE.Vector3(local.nx, 0, local.nz), impact, (impact - 2.5) * CONFIG.CAR_DAMAGE_PER_HIT);
    if (box && (box.kind === 'house' || box.kind === 'clubhouse') && impact >= CONFIG.HOUSE_MARK_SPEED) marks.add(box, hit, car, impact, sfx);
  };
  car.onSmashCage = (box) => {
    if (!cages.smash(box, car, sfx)) return false;
    shake.add(0.4); toast('SMASH!');
    damage.hit(new THREE.Vector3(0, 0.9, car.hz), new THREE.Vector3(0, 0, -1), 5, 4);
    return true;
  };
  car.onSplash = () => { sfx.splash(); toast('SPLASH!'); };
  pallets.onBreak = () => { shake.add(0.35); car.pitch += 0.05; sfx.woodBreak(); toast('SMASH!'); };
  damage.onWrecked = () => { car.engineOff = true; sfx.fire(); shake.add(0.8); toast('WRECKED! Press ↺ to fix'); };

  // ---------- on foot / in the car ----------
  let mode = 'foot';
  function setMode(m) {
    mode = m;
    document.body.classList.toggle('foot', m === 'foot');
    document.body.classList.toggle('car', m === 'car');
    hero.group.visible = m === 'foot';
    if (m === 'foot') input.clearDriving();
    game.mode = m;
  }
  function spotIsFree(x, z) {
    if (world.inWater(x, z)) return false;
    for (const b of world.boxes) if (!b.disabled && circleVsObb(x, z, 0.4, b)) return false;
    return true;
  }
  function exitCar() {
    car._axes();
    const spots = [[car.hx + 0.7, 0.4], [-(car.hx + 0.7), 0.4], [0, -(car.hz + 0.9)], [0, car.hz + 0.9]];
    let px = car.x + car.ax * spots[0][0] + car.bx * spots[0][1], pz = car.z + car.az * spots[0][0] + car.bz * spots[0][1];
    for (const [lx, lz] of spots) {
      const x = car.x + car.ax * lx + car.bx * lz, z = car.z + car.az * lx + car.bz * lz;
      if (spotIsFree(x, z)) { px = x; pz = z; break; }
    }
    hero.place(px, pz, car.yaw);
    camYaw = car.yaw;
    setMode('foot');
  }
  function enterCar() { setMode('car'); camYaw = car.yaw; }
  const nearCar = () => Math.hypot(hero.x - car.x, hero.z - car.z) < CONFIG.ENTER_CAR_DISTANCE;
  function action() {
    if (mode === 'car') exitCar();
    else if (nearCar()) enterCar();
  }
  input.onAction = action;
  $('btnAction').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.unlock(); action(); });

  const palletList = () => CONFIG.PALLETS.map((p) => ({ x: p.x, z: p.z, yaw: p.yaw || 0 }));
  const stats = { respawns: 0 };
  function reset() {
    const s = CONFIG.SPAWN;
    car.place(s.x, s.z, s.heading);
    car.engineOff = false; damage.repair();
    pallets.spawn(palletList());
    cages.reset(); marks.reset(); debris.clear(); particles.clear();
    camYaw = s.heading; stats.respawns++;
    snapCamera = true;
    if (CONFIG.START_ON_FOOT) { exitCar(); snapCamera = true; } else setMode('car');
  }
  input.onReset = reset;
  $('btnReset').addEventListener('click', reset);
  $('btnSound').addEventListener('click', () => { sfx.on = !sfx.on; $('btnSound').innerHTML = sfx.on ? '&#128266;' : '&#128263;'; sfx.unlock(); });
  const fsBtn = $('btnFull');
  const fsEl = document.documentElement;
  if (!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen)) fsBtn.style.display = 'none';
  fsBtn.addEventListener('click', () => { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl); });

  // ---------- camera ----------
  let camYaw = 0, snapCamera = true, camFov = 62, lookHold = 0;
  const camPos = new THREE.Vector3(), lookAt = new THREE.Vector3(), sh = new THREE.Vector3();
  const game = { THREE, renderer, scene, camera, car, hero, pallets, world, input, stats, cages, marks, damage, debris, freeCam: null, config: CONFIG, paused: false, mode, action, reset };
  window.__game = game;

  // keep the camera from going inside a house
  function clearDistance(tx, tz, dirx, dirz, want) {
    let t = 1;
    const ex = tx - dirx * want, ez = tz - dirz * want;
    for (const b of world.boxes) {
      if (b.disabled || b.kind === 'cage') continue;
      const dx = b.x - tx, dz = b.z - tz; if (dx * dx + dz * dz > (b.r + want) * (b.r + want)) continue;
      t = Math.min(t, segmentHitsBox(tx, tz, ex, ez, b));
    }
    return Math.max(1.6, want * t - 0.3);
  }

  function updateCamera(dt) {
    if (game.freeCam) { camera.position.copy(game.freeCam.pos); camera.lookAt(game.freeCam.target); if (game.freeCam.fov) { camera.fov = game.freeCam.fov; camera.updateProjectionMatrix(); } return; }
    let tx, tz, back, up, lookY, ahead, speed;
    const look = input.takeLook();
    if (mode === 'car') {
      let d = car.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      camYaw += snapCamera ? d : d * (1 - Math.exp(-3.2 * dt));
      tx = car.x; tz = car.z; speed = car.speed;
      back = 8.2 + Math.min(3, speed * 0.08); up = 3.7 + Math.min(1.2, speed * 0.03); lookY = 1.3; ahead = 4;
    } else {
      if (look) { camYaw -= look * 0.007; lookHold = 2.5; }
      lookHold -= dt;
      if (lookHold <= 0 && hero.speed > 0.5 && input.move.y > 0.3) { let d = hero.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * (1 - Math.exp(-1.6 * dt)); }
      tx = hero.x; tz = hero.z; speed = hero.speed;
      back = 4.6; up = 2.5; lookY = 1.4; ahead = 1.5;
    }
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    back = clearDistance(tx, tz, fx, fz, back);
    camPos.set(tx - fx * back, up, tz - fz * back);
    lookAt.set(tx + fx * ahead, lookY, tz + fz * ahead);
    shake.offset(sh); camPos.add(sh);
    if (snapCamera) camera.position.copy(camPos); else camera.position.lerp(camPos, 1 - Math.exp(-9 * dt));
    camera.lookAt(lookAt);
    const fov = 60 + Math.min(12, (mode === 'car' ? speed : 0) * 0.45);
    camFov += (fov - camFov) * (1 - Math.exp(-3 * dt));
    if (Math.abs(camera.fov - camFov) > 0.05) { camera.fov = camFov; camera.updateProjectionMatrix(); }
    snapCamera = false;
  }

  // ---------- main loop ----------
  setMode('foot');
  reset();
  const STEP = 1 / 60;
  let acc = 0, last = performance.now(), frames = 0, fpsT = 0, slowT = 0, fpsShown = 0;
  const showFps = params.has('debug');
  const speedEl = $('speedNum'), healthEl = $('healthFill'), actionEl = $('btnAction');
  let shownAction = '', shownHealth = -1;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!game.paused) {
      acc += dt;
      while (acc >= STEP) {
        car.step(STEP, mode === 'car' ? input : NO_INPUT, world);
        if (mode === 'foot') hero.step(STEP, input.move, camYaw, world, car);
        pallets.update(STEP, car);
        if (car.inWater > 1.3) { reset(); toast('Back on the road'); }
        acc -= STEP;
      }
      debris.update(dt); particles.update(dt); damage.update(dt);
      shake.update(dt);
    }
    car.syncMesh();
    updateCamera(dt);
    renderer.render(scene, camera);
    speedEl.textContent = Math.round((mode === 'car' ? car.speed : hero.speed) * 3.6);
    const h = Math.round(damage.health);
    if (h !== shownHealth) { shownHealth = h; healthEl.style.width = h + '%'; healthEl.style.background = h > 60 ? '#5be37d' : h > 30 ? '#f2c14e' : '#ff5a4a'; }
    const want = mode === 'car' ? 'EXIT CAR' : nearCar() ? 'ENTER CAR' : '';
    if (want !== shownAction) { shownAction = want; actionEl.textContent = want; actionEl.classList.toggle('show', !!want); }

    // keep it smooth: if the phone is struggling, lower the sharpness a little
    frames++; fpsT += dt;
    if (fpsT >= 1) {
      fpsShown = frames / fpsT; frames = 0; fpsT = 0;
      if (showFps) $('fps').textContent = Math.round(fpsShown) + ' fps  x' + pixelRatio.toFixed(2);
      slowT = fpsShown < 28 ? slowT + 1 : 0;
      if (slowT >= 3 && pixelRatio > 0.75) { pixelRatio = Math.max(0.75, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); resize(); slowT = 0; }
    }
  }
  requestAnimationFrame((t) => { last = t; frame(t); });

  game.ready = true;
  $('loadText').textContent = 'Ready!';
  $('loading').classList.add('done');
  setTimeout(() => { $('hint').classList.add('hide'); }, 9000);
}

main().catch((e) => {
  console.error(e);
  $('loadError').textContent = 'Could not start the game: ' + (e && e.message ? e.message : e);
  window.__gameError = String(e && e.stack || e);
});
