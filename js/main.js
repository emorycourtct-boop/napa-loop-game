import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Input } from './input.js';
import { Car } from './car.js';
import { loadWorld } from './world.js';
import { Pallets } from './pallets.js';
import { Sfx, Shake } from './fx.js';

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
  const pallets = new Pallets(scene, CONFIG, null);
  const [world] = await Promise.all([
    loadWorld(CONFIG, scene, (p) => setProgress('world', p, 'Loading Napa Loop street')),
    pallets.load((p) => setProgress('pallet', p, 'Loading pallet')),
    car.load(CONFIG).then(() => setProgress('car', 1, 'Loading car')),
  ]);
  scene.add(car.group);
  setProgress('world', 1, 'Almost ready');

  // ---------- game events ----------
  let toastTimer = 0;
  const toast = (text) => { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1100); };
  let flashTimer = 0;
  car.onCrash = (impact) => {
    const power = Math.min(1, impact / 16);
    shake.add(0.25 + power * 0.75);
    sfx.crash(power);
    if (impact > 7) { $('crashFlash').classList.add('on'); clearTimeout(flashTimer); flashTimer = setTimeout(() => $('crashFlash').classList.remove('on'), 120); }
    if (impact > 10) toast('CRASH!');
  };
  car.onSplash = () => { sfx.splash(); toast('SPLASH!'); };
  pallets.onBreak = (it, speed) => { shake.add(0.35); car.pitch += 0.05; sfx.woodBreak(); toast('SMASH!'); };

  const palletList = () => CONFIG.PALLETS.map((p) => ({ x: p.x, z: p.z, yaw: p.yaw || 0 }));
  const stats = { respawns: 0 };
  function reset() {
    const s = CONFIG.SPAWN;
    car.place(s.x, s.z, s.heading);
    pallets.spawn(palletList());
    camYaw = s.heading; stats.respawns++;
    snapCamera = true;
  }
  input.onReset = reset;
  $('btnReset').addEventListener('click', reset);
  $('btnSound').addEventListener('click', () => { sfx.on = !sfx.on; $('btnSound').innerHTML = sfx.on ? '&#128266;' : '&#128263;'; sfx.unlock(); });
  const fsBtn = $('btnFull');
  const fsEl = document.documentElement;
  if (!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen)) fsBtn.style.display = 'none';
  fsBtn.addEventListener('click', () => { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl); });

  // ---------- camera ----------
  let camYaw = 0, snapCamera = true, camFov = 62;
  const camPos = new THREE.Vector3(), lookAt = new THREE.Vector3(), sh = new THREE.Vector3();
  const game = { THREE, renderer, scene, camera, car, pallets, world, input, stats, freeCam: null, config: CONFIG, paused: false };
  window.__game = game;

  function updateCamera(dt) {
    if (game.freeCam) { camera.position.copy(game.freeCam.pos); camera.lookAt(game.freeCam.target); if (game.freeCam.fov) { camera.fov = game.freeCam.fov; camera.updateProjectionMatrix(); } return; }
    let d = car.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    camYaw += snapCamera ? d : d * (1 - Math.exp(-3.2 * dt));
    const back = 8.2 + Math.min(3, car.speed * 0.08), up = 3.7 + Math.min(1.2, car.speed * 0.03);
    camPos.set(car.x - Math.sin(camYaw) * back, up, car.z - Math.cos(camYaw) * back);
    lookAt.set(car.x + Math.sin(camYaw) * 4, 1.3, car.z + Math.cos(camYaw) * 4);
    shake.offset(sh); camPos.add(sh);
    if (snapCamera) camera.position.copy(camPos); else camera.position.lerp(camPos, 1 - Math.exp(-9 * dt));
    camera.lookAt(lookAt);
    const fov = 60 + Math.min(12, car.speed * 0.45);
    camFov += (fov - camFov) * (1 - Math.exp(-3 * dt));
    if (Math.abs(camera.fov - camFov) > 0.05) { camera.fov = camFov; camera.updateProjectionMatrix(); }
    snapCamera = false;
  }

  // ---------- main loop ----------
  reset();
  const STEP = 1 / 60;
  let acc = 0, last = performance.now(), frames = 0, fpsT = 0, slowT = 0, fpsShown = 0;
  const showFps = params.has('debug');
  const speedEl = $('speedNum');
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!game.paused) {
      acc += dt;
      while (acc >= STEP) {
        car.step(STEP, input, world);
        pallets.update(STEP, car);
        if (car.inWater > 1.3) { reset(); toast('Back on the road'); }
        acc -= STEP;
      }
      shake.update(dt);
    }
    car.syncMesh();
    updateCamera(dt);
    renderer.render(scene, camera);
    speedEl.textContent = Math.round(car.speed * 3.6);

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
