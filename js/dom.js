// Road house 2: Dom, "Stuck Flat Lander" (story/levels.md + voice-lines.md "Road house 2, Dom").
// A lone snowbank sits at the end of Dom's driveway with a tourist minivan buried nose-first. Dom is late for bingo.
// Shelly carries the tow-truck hook to the van, then holds to reel while keeping the tension needle in the green.
// Too hard snaps the cable (resets to the last third); too slow and the van slides back. Halfway a YELL prompt.
// Dom cuts everyone off with the full "WHAT!? I can't hear you. I'm nearly deaf!" each time.
// van_horn.mp3 (Game Audio, approved Dec 17) plays when the van honks for the YELL prompt.
import * as THREE from 'three';

const LEAVE_R = 30;   // farther than this from the bank and Dom: Shelly ran away, the mini-game stops
const TIME = 90, LOAD_R = 70, INTRO_R = 16, GREEN = [0.32, 0.68], SNAP_AT = 0.92, SLOW_AT = 0.12;
// driveway snowbank + van (world x/z). Tow truck already streams as car_dom_tow_truck near Dom's house.
// driveway (layout, world x/z): road end [275.92, 2645.95] -> [287.89, 2642.08] -> [299.34, 2632.24]
const BANK = [278.4, 2644.8], VAN = [282.39, 2643.51];
const VAN_LIFT = 0.31;   // driveway surface is up to ~0.44 m above the van's tyre bottoms once it is pulled out
const VAN_YAW = Math.atan2(BANK[0] - VAN[0], BANK[1] - VAN[1]), BANK_YAW = VAN_YAW;   // nose (+Z) into the snowbank
const DOM_SPOT = [289.6, 2637.2], TOURIST_SPOT = [284.6, 2645.6];
const EXPLAIN = ['tourist_m4_explain_01', 'tourist_m4_explain_02', 'tourist_m4_explain_03'];

export function createDom(ctx) {
  const { scene, loader, BASE, house, hero, say, sfx, shake, groundAt } = ctx;
  const [PX, , PZ] = house.position;
  const D = { state: 'far', loaded: false, loading: false, t: TIME, hold: false, tension: 0.5, pull: 0, snapPull: 0.66,
    yellOn: false, yelled: false, yellFlash: 0, carrying: false, hooked: false, q: [], qT: 0, seq: null, seqI: 0, seqT: 0,
    locked: false, cam: null, talkCam: false, fiveT: null, hasToken: false, tries: 0, explainI: 0, truck: null, hookHome: null, cable: null, cablePivot: null };

  // ---------- UI: bingo clock, tension meter, YELL ----------
  const ui = document.createElement('div'); ui.id = 'domUI';
  ui.innerHTML = '<div class="clock"><small>BINGO</small><b></b></div><div class="meter"><div class="green"></div><i></i></div><div class="hint"></div>';
  document.body.appendChild(ui);
  const yellBtn = document.createElement('button'); yellBtn.id = 'domYell'; yellBtn.textContent = 'YELL'; document.body.appendChild(yellBtn);
  const holdBtn = document.createElement('button'); holdBtn.id = 'domHold'; holdBtn.textContent = 'HOLD TO REEL'; document.body.appendChild(holdBtn);
  const st = document.createElement('style');
  st.textContent = [
    '#domUI { position: fixed; left: 50%; transform: translateX(-50%); top: calc(max(10px, env(safe-area-inset-top)) + 4px); display: none; z-index: 9; text-align: center; color: #fff; font-family: Arial, sans-serif; text-shadow: 0 1px 3px #000; pointer-events: none; }',
    '#domUI.show { display: block; }',
    '#domUI .clock b { font: 900 30px Arial, sans-serif; color: #ffd84a; display: block; }',
    '#domUI .clock.low b { color: #ff5a3c; }',
    '#domUI .clock small { letter-spacing: 2px; font: 800 11px Arial, sans-serif; }',
    '#domUI .meter { position: relative; width: 220px; height: 18px; margin: 8px auto 0; background: rgba(0,0,0,.55); border: 2px solid rgba(255,255,255,.75); border-radius: 9px; overflow: hidden; display: none; }',
    '#domUI .meter.show { display: block; }',
    '#domUI .meter .green { position: absolute; left: 32%; width: 36%; top: 0; bottom: 0; background: rgba(80,200,90,.55); }',
    '#domUI .meter i { position: absolute; top: -2px; bottom: -2px; width: 4px; margin-left: -2px; background: #fff; box-shadow: 0 0 4px #000; }',
    '#domUI .hint { margin-top: 4px; font: 800 13px Arial, sans-serif; min-height: 18px; }',
    '#domYell, #domHold { position: fixed; left: 50%; transform: translateX(-50%); z-index: 10; display: none; font: 900 18px Arial, sans-serif; color: #fff; border: 3px solid #fff; border-radius: 14px; padding: 14px 28px; touch-action: none; }',
    '#domYell.show, #domHold.show { display: block; }',
    '#domHold { bottom: calc(max(18px, env(safe-area-inset-bottom)) + 88px); background: rgba(40,120,220,.9); }',
    '#domHold.on { background: rgba(30,180,80,.95); }',
    '#domYell { bottom: calc(max(18px, env(safe-area-inset-bottom)) + 160px); background: rgba(220,60,40,.95); animation: domPulse .6s ease-in-out infinite alternate; }',
    '@keyframes domPulse { from { transform: translateX(-50%) scale(1); } to { transform: translateX(-50%) scale(1.08); } }',
  ].join('\n');
  document.head.appendChild(st);
  const clockB = ui.querySelector('.clock b'), clockEl = ui.querySelector('.clock'), meter = ui.querySelector('.meter'), needle = meter.querySelector('i'), hint = ui.querySelector('.hint');
  function drawUI() {
    clockB.textContent = Math.ceil(Math.max(0, D.t)); clockEl.classList.toggle('low', D.t < 15);
    needle.style.left = (D.tension * 100).toFixed(1) + '%';
  }
  const onHold = (v) => { D.hold = v; holdBtn.classList.toggle('on', v); };
  holdBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); onHold(true); });
  holdBtn.addEventListener('pointerup', () => onHold(false));
  holdBtn.addEventListener('pointercancel', () => onHold(false));
  holdBtn.addEventListener('pointerleave', () => onHold(false));
  yellBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (D.yellOn) doYell(); });

  function queue(key, after = 0.15) { if (D.q.length > 5) D.q.splice(0, 1); D.q.push([key, after]); }
  function stepQueue(dt) { D.qT -= dt; if (D.qT <= 0 && D.q.length) { const [k, a] = D.q.shift(); D.qT = say(k) + a; } }
  function runSeq(steps) { D.seq = steps; D.seqI = 0; D.seqT = 0; }
  function stepSeq(dt) { if (!D.seq) return; D.seqT -= dt; while (D.seq && D.seqT <= 0) { const s = D.seq[D.seqI++]; if (!s) { D.seq = null; break; } D.seqT = s() || 0; } }
  const talking = () => D.q.length > 0 || D.qT > 0;
  const gy = (x, z) => groundAt(x, z);
  const dHero = (x, z) => Math.hypot(hero.x - x, hero.z - z);

  function findTruck() {
    if (D.truck) return D.truck;
    const list = ctx.vehicles && ctx.vehicles();
    const v = list && list.find((x) => x.id === 'dom_tow_truck' && x.car && x.car.group);
    if (!v) return null;
    D.truck = v.car.group; D.truckCar = v.car;
    D.cablePivot = D.truck.getObjectByName('tow_cable_pivot');
    D.cable = D.truck.getObjectByName('tow_cable');
    D.hookNode = D.truck.getObjectByName('tow_hook');
    if (D.hookNode) {
      D.hookHome = D.hookNode.position.clone();
      // a free hook Shelly can carry (clone of the mesh under the hook empty)
      const mesh = D.hookNode.getObjectByName('tow_hook_LOD0') || D.hookNode.children[0];
      if (mesh) { D.hookCarry = mesh.clone(true); D.hookCarry.visible = false; scene.add(D.hookCarry); }
    }
    return D.truck;
  }

  function tourAnim(name) {   // tourist_web.glb (Forge 2 dedicated tourist): idle / walk / run / wave / sit_in_car
    const a = D.tourActs && D.tourActs[name]; if (!a || D.tourCur === name) return;
    const b = D.tourActs[D.tourCur]; a.reset(); if (name === 'sit_in_car' || name === 'wave') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    a.play(); if (b) a.crossFadeFrom(b, 0.25, false); D.tourCur = name;
  }
  async function load() {
    if (D.loading) return; D.loading = true;
    const g = (f) => loader.loadAsync(BASE + f);
    try {
      const [bank, van, dom, tourist, dauber] = await Promise.all([
        g('snowbank_web.glb'), g('tourist_minivan_web.glb'), g('dom_web.glb'), g('tourist_web.glb'), g('dom_bingo_dauber_web.glb')]);
      D.bank = bank.scene; scene.add(D.bank); D.bank.position.set(BANK[0], gy(...BANK), BANK[1]); D.bank.rotation.y = BANK_YAW;
      D.van = van.scene; scene.add(D.van); D.van.position.set(VAN[0], gy(...VAN), VAN[1]); D.van.rotation.y = VAN_YAW;
      D.van.traverse((o) => { if (/collision|_col$/i.test(o.name)) o.visible = false; });
      D.bumper = new THREE.Vector3(VAN[0] - Math.sin(VAN_YAW) * 2.55, gy(...VAN) + 0.55, VAN[1] - Math.cos(VAN_YAW) * 2.55);
      D.lights = []; D.van.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (/headlight|taillight/.test(m.name) && !D.lights.includes(m)) D.lights.push(m); });
      D.dom = dom.scene; D.dom.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); scene.add(D.dom);
      D.dom.position.set(DOM_SPOT[0], gy(...DOM_SPOT), DOM_SPOT[1]);
      D.domMix = new THREE.AnimationMixer(D.dom); D.domActs = {}; for (const c of dom.animations) D.domActs[c.name] = D.domMix.clipAction(c); anim('idle');
      D.tourist = tourist.scene; D.tourist.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); scene.add(D.tourist);
      D.tourist.position.set(TOURIST_SPOT[0], gy(...TOURIST_SPOT), TOURIST_SPOT[1]);
      D.tourMix = new THREE.AnimationMixer(D.tourist); D.tourMix.addEventListener('finished', (e) => { if (e.action === D.tourActs.wave) tourAnim('idle'); }); D.tourActs = {}; for (const c of tourist.animations) D.tourActs[c.name] = D.tourMix.clipAction(c);
      tourAnim('idle');
      D.dauber = dauber.scene; D.dauber.visible = false; scene.add(D.dauber); const glow = D.dauber.getObjectByName('pickup_glow'); if (glow) glow.visible = false;
      D.loaded = true; findTruck();
    } catch (e) { console.warn('Dom failed to load', e); D.loading = false; }
  }
  function anim(n) { const a = D.domActs[n] || D.domActs.idle; if (!a || D.domCur === n) return; const b = D.domActs[D.domCur]; a.reset().play(); if (b) a.crossFadeFrom(b, 0.25, false); D.domCur = n; }

  function setCable(to) {
    if (!D.cablePivot || !D.hookNode) return;
    const from = D.cablePivot.getWorldPosition(new THREE.Vector3());
    const len = from.distanceTo(to);
    D.cablePivot.lookAt(to); D.cablePivot.rotateX(-Math.PI / 2);
    if (D.cable) { const l = Math.max(0.05, len); D.cable.scale.set(1, l / 2, 1); D.cable.position.set(0, -l / 2, 0); }   // cable mesh is 2 m long, centred
    if (!D.carrying) { D.hookNode.position.copy(D.cablePivot.worldToLocal(to.clone())); }
  }

  function takeHook() {
    if (!findTruck() || !D.hookNode) return;
    D.carrying = true; D.state = 'carry';
    if (D.hookCarry) { D.hookCarry.visible = true; hero.group.attach(D.hookCarry); D.hookCarry.position.set(0, 1.0, 0.35); D.hookCarry.rotation.set(0, 0, 0); }
    D.hookNode.visible = false; sfx.hit(0.3); queue('dom_m4_hook_it');
  }
  function hookVan() {
    D.carrying = false; D.hooked = true; D.state = 'reel';
    if (D.hookCarry) { D.hookCarry.removeFromParent(); D.hookCarry.visible = false; }
    if (D.hookNode) { D.hookNode.visible = true; }
    setCable(D.bumper.clone()); sfx.hit(0.4);
    queue('shelly_m4_dom_hooked'); queue('dom_m4_cant_hear');
    ui.classList.add('show'); meter.classList.add('show'); holdBtn.classList.add('show'); hint.textContent = 'Hold to reel — keep the needle in the green';
    D.tension = 0.5; D.locked = true; D.cam = [280.0, gy(280.0, 2634.5) + 3.8, 2634.5, 284.5, gy(...VAN) + 0.8, 2642.5]; drawUI();   // side-on: truck, cable, van
  }
  function snap() {
    D.hooked = false; D.state = 'carry'; D.carrying = true; D.locked = false; D.pull = Math.floor(D.pull * 3) / 3; D.tension = 0.5;   // resets to the last third
    if (D.hookCarry) { D.hookCarry.visible = true; hero.group.attach(D.hookCarry); D.hookCarry.position.set(0, 1.0, 0.35); }
    if (D.hookNode) D.hookNode.visible = false;
    holdBtn.classList.remove('show'); meter.classList.remove('show'); onHold(false);
    queue('dom_m4_too_hard'); hint.textContent = 'Cable snapped — hook it again';
    // van slides a little back into the bank
    D.van.position.lerp(new THREE.Vector3(VAN[0], gy(...VAN), VAN[1]), 0.35);
  }
  function startYell() {
    if (sfx.on) { const h = new Audio('audio/sfx/level-2/van_horn.mp3'); h.volume = 0.9; h.play().catch(() => {}); }   // Game Audio van horn
    D.yellOn = true; D.yellFlash = 4.5; D.hornT = 1.6; yellBtn.classList.add('show'); hint.textContent = 'YELL at Dom!';   // the van's horn goes off (lights flash; no SFX)
  }
  function doYell() {
    if (!D.yellOn) return; D.yellOn = false; D.yelled = true; yellBtn.classList.remove('show');
    queue('shelly_m4_dom_yell'); hint.textContent = 'Hold to reel';
  }
  function win() {
    D.state = 'win'; holdBtn.classList.remove('show'); yellBtn.classList.remove('show'); meter.classList.remove('show'); onHold(false);
    anim('five_fingers');
    // Dec 20: camera pause on the win: frame Shelly and Dom together, from the side, at head height
    D.locked = true; D.talkCam = true;
    runSeq([
      () => (talking() ? (D.seqI--, 0.3) : 0.2),
      () => { D.fiveT = 0; anim('five_fingers'); return Math.max(say('dom_m4_five_hundred'), 3.4) + 0.2; },   // Dec 20: redone recording is 2.98 s; hold long enough, no dead pause
      () => { tourAnim('wave'); return say('tourist_m4_pays') + 0.1; },
      () => say('dom_m4_cant_hear') + 0.2,
      () => { D.dauber.visible = true; D.dauberT = 0; return say('dom_m4_gives_token') + 0.3; },
      () => { D.dauber.visible = false; D.hasToken = true; D.state = 'done'; D.cam = null; D.locked = false; ui.classList.remove('show'); ctx.onToken('dom');
        // tourist drives off, Dom walks to the truck
        D.driveOff = 0; return 0; },
    ]);
  }
  function fail() {
    D.state = 'fail'; holdBtn.classList.remove('show'); yellBtn.classList.remove('show'); meter.classList.remove('show'); ui.classList.remove('show'); onHold(false);
    D.q.length = 0; D.qT = 0; D.carrying = false; D.hooked = false;
    if (D.hookCarry) { D.hookCarry.removeFromParent(); D.hookCarry.visible = false; }
    if (D.hookNode) { D.hookNode.visible = true; if (D.hookHome) D.hookNode.position.copy(D.hookHome); }
    runSeq([
      () => say('dom_m4_fail') + 0.4,
      () => { D.tries++; D.t = TIME; D.pull = 0; D.snapPull = 0.66; D.yelled = false; D.yellOn = false; D.van.position.set(VAN[0], gy(...VAN), VAN[1]); return 1.0; },
      () => { D.state = 'stopped'; D.locked = false; D.cam = null; ui.classList.remove('show'); return 0; },   // Dec 19: stays stopped until Shelly comes back and presses RETRY
    ]);
  }
  function stopAway() {   // Shelly ran away mid-game: stop it cleanly (no timer, no auto-restart from afar)
    D.state = 'stopped'; D.locked = false; D.cam = null; D.seq = null; onHold(false); D.q.length = 0; D.qT = 0; D.carrying = false; D.hooked = false;
    holdBtn.classList.remove('show'); yellBtn.classList.remove('show'); meter.classList.remove('show'); ui.classList.remove('show');
    if (D.hookCarry) { D.hookCarry.removeFromParent(); D.hookCarry.visible = false; }
    if (D.hookNode) { D.hookNode.visible = true; if (D.hookHome) D.hookNode.position.copy(D.hookHome); }
    D.yellOn = false; D.pull = 0; D.snapPull = 0.66; D.yelled = false; D.t = TIME; D.van.position.set(VAN[0], gy(...VAN), VAN[1]); D.tries++;
  }
  function retry() { D.seq = null; startPlay(); }
  function startPlay() {
    D.state = 'hook'; D.t = TIME; ui.classList.add('show'); meter.classList.remove('show'); holdBtn.classList.remove('show');
    hint.textContent = 'Take the hook from Dom\'s tow truck'; D.locked = false; D.cam = null; drawUI();
    queue('dom_m4_bingo');
  }
  function intro() {
    D.state = 'intro'; D.locked = true; findTruck();
    const look = BANK; hero.yaw = Math.atan2(look[0] - hero.x, look[1] - hero.z); if (ctx.setCamYaw) ctx.setCamYaw(hero.yaw);
    D.cam = [285.8, gy(285.8, 2641.4) + 1.95, 2641.4, DOM_SPOT[0], gy(...DOM_SPOT) + 1.2, DOM_SPOT[1]];   // framed directly on Dom so he is clearly visible on 390x844
    for (const k of ['dom_m4_whats_this', 'shelly_m4_dom_hi', 'dom_m4_cant_hear', 'shelly_m4_dom_snow', 'dom_m4_road_open']) queue(k);
    runSeq([() => (talking() ? (D.seqI--, 0.3) : 0.2), () => { startPlay(); return 0; }]);
  }

  function step(dt) {
    const d = Math.hypot(hero.x - PX, hero.z - PZ);
    if (!D.loaded) { if (d < LOAD_R && ctx.allowed()) load(); return; }
    findTruck();
    if (d < 100) { D.domMix.update(dt); D.tourMix.update(dt); }
    stepQueue(dt); stepSeq(dt);
    // Dom faces Shelly / the van
    if (D.dom) {
      const tx = D.state === 'done' ? TOURIST_SPOT[0] : hero.x, tz = D.state === 'done' ? TOURIST_SPOT[1] : hero.z;   // Dec 20: on the win Dom faces Shelly
      D.dom.rotation.y = Math.atan2(tx - D.dom.position.x, tz - D.dom.position.z);
    }
    if (D.tourist) D.tourist.rotation.y = Math.atan2(D.dom.position.x - D.tourist.position.x, D.dom.position.z - D.tourist.position.z);

    if (D.state === 'far' && ctx.mode() === 'foot' && !ctx.busy() && dHero(...BANK) < INTRO_R) intro();

    // cable follows the carried hook / bumper
    if (D.carrying && D.hookCarry) setCable(D.hookCarry.getWorldPosition(new THREE.Vector3()));
    else if (D.hooked) {
      const nose = new THREE.Vector3(0, 0.55, -2.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), D.van.rotation.y).add(D.van.position);
      D.bumper.copy(nose); setCable(D.bumper);
    }

    if (D.state === 'hook' || D.state === 'carry' || D.state === 'reel') {
      const away = Math.min(dHero(...BANK), dHero(DOM_SPOT[0], DOM_SPOT[1]));
      if (away > LEAVE_R) { stopAway(); return; }
      D.t -= dt; drawUI(); if (D.t <= 0) fail();
      // tourist keeps trying to explain; Dom cuts him off
      if (!talking() && Math.random() < dt * 0.08) { tourAnim('wave'); queue(EXPLAIN[D.explainI++ % EXPLAIN.length]); queue('dom_m4_cant_hear'); }
    }
    if (D.state === 'reel') {
      if (D.hold) {
        D.tension = Math.min(1, D.tension + dt * 0.22);
        if (D.yellOn) { /* Dom stops reeling until Shelly yells */ }
        else if (D.tension > GREEN[0] && D.tension < GREEN[1]) D.pull = Math.min(1, D.pull + dt * 0.22);
        else if (D.tension >= SNAP_AT) { snap(); return; }
      } else {
        D.tension = Math.max(0, D.tension - dt * 0.18);
        if (D.tension < SLOW_AT) { D.pull = Math.max(0, D.pull - dt * 0.12); if (!talking()) queue('dom_m4_too_slow'); }
      }
      // van inches out of the bank as pull rises
      const out = new THREE.Vector3(VAN[0] + Math.sin(VAN_YAW) * (-3.2), gy(...VAN), VAN[1] + Math.cos(VAN_YAW) * (-3.2));
      D.van.position.lerpVectors(new THREE.Vector3(VAN[0], gy(...VAN), VAN[1]), out, D.pull);
      if (!D.yelled && D.pull > 0.45) startYell();
      if (D.hornT > 0) { D.hornT -= dt; const on = D.hornT > 0 && Math.floor(D.hornT * 6) % 2 === 0; for (const m of D.lights) if (m.emissive) { m.emissive.setRGB(on ? 1 : 0, on ? 0.95 : 0, on ? 0.7 : 0); m.emissiveIntensity = on ? 3 : 1; } }
      if (D.yellOn) { D.yellFlash -= dt; if (D.yellFlash <= 0) { D.yellOn = false; yellBtn.classList.remove('show'); D.tension = Math.min(1, D.tension + 0.25); } }
      drawUI();
      if (D.pull >= 1) win();
    }
    if (D.van && (D.state === 'win' || D.state === 'done') && D.driveOff == null) D.van.position.y = gy(D.van.position.x, D.van.position.z) + VAN_LIFT;   // Dec 20: pulled-out van sits on top of the dirt driveway, tyres not sunk
    if (D.talkCam && D.dom && (D.state === 'win')) {
      // Dec 20 (late): Shelly stands on the dirt beside the van (not inside it); camera sits just past Shelly, looking back at Dom's front
      const vanP = D.van ? D.van.position : new THREE.Vector3(VAN[0], 0, VAN[1]);
      const vanYaw = D.van ? D.van.rotation.y : VAN_YAW;
      const vanC = new THREE.Vector3(0.2, 0, -0.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), vanYaw).add(vanP);   // footprint centre
      if (!D.talkSpot) {
        // beside the van on the side facing Dom, 2.3 m out from the van's side, level with its middle
        const side = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), vanYaw);
        if (side.x * (D.dom.position.x - vanC.x) + side.z * (D.dom.position.z - vanC.z) < 0) side.negate();
        D.talkSpot = [vanC.x + side.x * 2.3, vanC.z + side.z * 2.3];
      }
      hero.x = D.talkSpot[0]; hero.z = D.talkSpot[1];
      const dx = D.dom.position.x, dz = D.dom.position.z;
      let sx = hero.x, sz = hero.z;
      let vx = sx - dx, vz = sz - dz; const sep = Math.hypot(vx, vz);
      if (sep < 0.5) { vx = 0; vz = 1; } else { vx /= sep; vz /= sep; }
      const px = -vz, pz = vx;
      const cx = sx + vx * 6.6 + px * 1.0, cz = sz + vz * 6.6 + pz * 1.0;   // past Shelly, offset to one side for a three-quarter view of Dom
      D.cam = [cx, gy(cx, cz) + 3.0, cz, dx * 0.58 + vanC.x * 0.42, gy(dx, dz) + 0.9, dz * 0.58 + vanC.z * 0.42];
      if (sep > 0.5 && !hero.dead) hero.yaw = Math.atan2(dx - sx, dz - sz);   // Shelly faces Dom while they talk
    }
    if (D.fiveT != null && D.dom) {   // five fingers forward: raise Dom's right arm toward the camera during "FIVE HUNDRED DOLLARS"
      D.fiveT += dt;
      const dur = 4.2, k = D.fiveT < dur ? Math.min(1, D.fiveT / 0.35) * Math.min(1, (dur - D.fiveT) / 0.4) : 0;
      const ua = D.dom.getObjectByName('upperarm_r'), la = D.dom.getObjectByName('lowerarm_r'), hd = D.dom.getObjectByName('hand_r');
      if (k > 0 && ua && ctx.camera) {
        const cam = ctx.camera; const sh = ua.getWorldPosition(new THREE.Vector3());
        const dir = cam.position.clone().sub(sh).normalize();
        const parentQ = ua.parent.getWorldQuaternion(new THREE.Quaternion());
        const localDir = dir.clone().applyQuaternion(parentQ.clone().invert());
        // arm bones run along +Y toward the hand: rotate so +Y aims at the camera
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), localDir);
        ua.quaternion.slerp(q, k);
        if (la) la.quaternion.slerp(new THREE.Quaternion(), k);
        if (hd) hd.quaternion.slerp(new THREE.Quaternion(), k);
      }
      if (D.fiveT >= dur) D.fiveT = null;
    }
    if (D.dauber && D.dauber.visible) {
      D.dauberT = Math.min(1, D.dauberT + dt / 1.0);
      const a = new THREE.Vector3(DOM_SPOT[0], gy(...DOM_SPOT) + 1.3, DOM_SPOT[1]), b = new THREE.Vector3(hero.x, hero.group.position.y + 1.1, hero.z);
      D.dauber.position.lerpVectors(a, b, D.dauberT); D.dauber.position.y += Math.sin(D.dauberT * Math.PI) * 0.4; D.dauber.scale.setScalar(2.2);
    }
    if (D.state === 'done' && D.driveOff != null) {
      D.driveOff += dt;
      if (D.driveOff < 0.6) tourAnim('sit_in_car');   // the tourist gets in
      else if (D.driveOff < 1.6) { if (D.tourist) D.tourist.visible = false; }
      else if (D.driveOff < 4.6) { D.van.rotation.y = VAN_YAW + 0.7 * Math.min(1, (D.driveOff - 0.6) / 1.2); D.van.position.x += Math.sin(D.van.rotation.y) * 5 * dt; D.van.position.z += Math.cos(D.van.rotation.y) * 5 * dt; D.van.position.y = gy(D.van.position.x, D.van.position.z); }
      else if (D.van.visible) D.van.visible = false;   // off down the road
    }
  }

  const nearTruck = () => { findTruck(); if (!D.cablePivot) return false; const p = D.cablePivot.getWorldPosition(new THREE.Vector3()); return dHero(p.x, p.z) < 2.8; };
  const nearBumper = () => dHero(D.bumper.x, D.bumper.z) < 2.4;

  const api = {
    step,
    locked: () => D.locked,
    slow: () => D.carrying,   // carrying the hook through the snow
    camShot: () => (D.locked && D.cam ? D.cam : null),
    actionLabel() {
      if (D.state === 'stopped' && dHero(...BANK) < 12) return 'RETRY';
      if (D.state === 'hook' && nearTruck()) return 'TAKE HOOK';
      if (D.state === 'carry' && nearBumper()) return 'HOOK VAN';
      return '';
    },
    action() {
      const l = this.actionLabel(); if (!l) return false;
      if (l === 'RETRY') retry(); else if (l === 'TAKE HOOK') takeHook(); else if (l === 'HOOK VAN') hookVan();
      return true;
    },
    debug: {
      tourist: () => { if (!D.tourist) return null; const bb = new THREE.Box3().setFromObject(D.tourist); let bones = 0, mesh = ''; D.tourist.traverse((o) => { if (o.isBone) bones++; if (o.isSkinnedMesh) mesh = o.name; });
        return { mesh, bones, clips: Object.keys(D.tourActs), cur: D.tourCur, running: Object.entries(D.tourActs).filter(([, a]) => a.isRunning()).map(([n, a]) => n + '@' + a.time.toFixed(2)), y: +D.tourist.position.y.toFixed(2), ground: +gy(D.tourist.position.x, D.tourist.position.z).toFixed(2), boxMinY: +bb.min.y.toFixed(2), boxMaxY: +bb.max.y.toFixed(2), visible: D.tourist.visible, pos: [+D.tourist.position.x.toFixed(2), +D.tourist.position.z.toFixed(2)] }; },
      state: () => ({ state: D.state, loaded: D.loaded, t: +D.t.toFixed(1), pull: +D.pull.toFixed(2), tension: +D.tension.toFixed(2), hooked: D.hooked, carrying: D.carrying,
        yell: D.yellOn, yelled: D.yelled, tries: D.tries, locked: D.locked, hasToken: D.hasToken, truck: !!D.truck, ui: ui.classList.contains('show') }),
      cableInfo: () => { if (!D.cable) return null; D.cable.geometry.computeBoundingBox(); const bb = D.cable.geometry.boundingBox; const ws = D.cablePivot.getWorldScale(new THREE.Vector3()); const end = D.cable.localToWorld(new THREE.Vector3(0, bb.min.y, 0)); const st = D.cable.localToWorld(new THREE.Vector3(0, bb.max.y, 0)); return { bbMin: bb.min.toArray(), bbMax: bb.max.toArray(), ws: ws.toArray(), start: st.toArray().map((v) => +v.toFixed(2)), end: end.toArray().map((v) => +v.toFixed(2)), hook: D.hookNode.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)) }; },
      take: () => takeHook(), hook: () => hookVan(), yell: () => doYell(), hold: (v) => onHold(!!v),
      setPull: (n) => { D.pull = n; }, setTension: (n) => { D.tension = n; }, time: (t) => { D.t = t; },
      spots: { BANK, VAN, DOM_SPOT }, w: (x, z) => [x, z],
      hookAt: () => (D.cablePivot ? D.cablePivot.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)) : null), bumper: () => (D.bumper ? [+D.bumper.x.toFixed(2), +D.bumper.z.toFixed(2)] : null), label: () => api.actionLabel(), act: () => { const l = api.actionLabel(); if (l) api.action(); return l; },
    },
  };
  return api;
}
