// Road house 1: Mary Ellis, "Order Up" (story/levels.md road home 1 + voice-lines.md "Road house 1, Mary Ellis").
// Shelly walks up to her takeout window: it slides open ("What.", the dogs go off), the Barbie exchange (she slams the window and
// slams it back open), "You ordering or what?", then the mini game: menu items flash on a board, she calls one, Shelly taps it
// before a shrinking timer runs out while she insults him; 3 misses and she slams the window (retry). Win: she gives up her order
// pad (the token), Shelly grabs it ("Backpack! Backpack!"). Everything loads only when Shelly gets near her house.
import * as THREE from 'three';

const MENU = ['Red hot dog', 'Whoopie pie', 'Chuckwich', 'Tuna salad rolls', 'Chicken salad rolls', 'Dagwood'];   // Dec 20: Lenny's 6 menu items   // levels.md DECIDED defaults
const WIN_ORDERS = 5, MISSES = 3;          // tunable (story gives "3 misses"; the win count is a default)
const T0 = 5.0, T_MIN = 2.6, T_STEP = 0.45; // seconds per order: the timer shrinks each order
const LOAD_R = 55, TRIGGER_R = 1.6;
const FLOOR = 0.60;   // h1 interior floor (house-local y); Mary's living room is behind the takeout window
const DOGS = [   // behind Mary inside the window (house-local x, z), facing the window; "her 4 dogs barking behind her" (clear of the aquarium at x 2.96-3.96, z 1.71-2.11)
  ['mary_dog_great_dane_web.glb', 1.85, 2.75], ['mary_dog_german_shepherd_web.glb', 4.25, 2.85],
  ['mary_dog_bernese_web.glb', 2.35, 2.25], ['mary_dog_black_lab_web.glb', 3.6, 2.55],
];
const INSULTS = ['mary_m4_insult_01', 'mary_m4_insult_02', 'mary_m4_insult_03', 'mary_m4_insult_04', 'mary_m4_insult_05'];

export function createMary(ctx) {
  const { scene, loader, BASE, house, hero, say, sfx, shake } = ctx;
  const [PX, PY, PZ] = house.position, RY = house.rotY, C = Math.cos(RY), S = Math.sin(RY);
  const W = (lx, ly, lz) => new THREE.Vector3(PX + C * lx + S * lz, PY + ly, PZ - S * lx + C * lz);
  const WIN_POS = [3.0, 1.14, 4.175];                         // mary_takeout_window notes: house-local glTF position, rotation 0
  const SPOT = W(3.0, 0, 5.425);                              // customer_stand_spot (window-local 0,-0.75,1.25)
  const M = { state: 'far', loaded: false, loading: false, t: 0, seq: null, seqI: 0, seqT: 0, misses: 0, done: 0, failedOnce: false, order: -1, orderT: 0, orderDur: T0,
    insultT: 0, lastInsult: -1, hinge: null, hingeAngle: 0, hingeWant: 0, mary: null, maryMixer: null, dogs: [], pad: null, hasToken: false, tries: 0,
    lockedNow: false, retryReady: false, first: true };
  // ---------- UI: the menu board (tap targets), the call, the timer, misses ----------
  const ui = document.createElement('div'); ui.id = 'maryUI';
  ui.innerHTML = '<div class="call"><small>MARY WANTS</small><b></b></div><div class="timer"><i></i></div><div class="miss"></div><div class="board"></div>';
  document.body.appendChild(ui);
  const st = document.createElement('style');
  st.textContent = [
    '#maryUI { position: fixed; left: 0; right: 0; bottom: max(14px, env(safe-area-inset-bottom)); display: none; z-index: 9; padding: 0 12px; font-family: Arial, sans-serif; }',
    '#maryUI.show { display: block; }',
    '#maryUI .call { text-align: center; color: #fff; text-shadow: 0 2px 4px #000; margin-bottom: 6px; }',
    '#maryUI .call small { display: block; font-size: 11px; letter-spacing: 2px; opacity: .85; }',
    '#maryUI .call b { font-size: 26px; font-weight: 900; color: #ffd84a; }',
    '#maryUI .timer { height: 10px; border-radius: 6px; background: rgba(0,0,0,.55); border: 2px solid rgba(255,255,255,.75); overflow: hidden; margin: 0 8px 6px; }',
    '#maryUI .timer i { display: block; height: 100%; width: 100%; background: #f0a014; }',
    '#maryUI .timer.low i { background: #e0412e; }',
    '#maryUI .miss { text-align: center; color: #e0412e; font: 900 20px Arial, sans-serif; letter-spacing: 6px; min-height: 22px; text-shadow: 0 1px 3px #000; }',
    '#maryUI .board { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: rgba(28,34,30,.88); border: 3px solid #8a6a3a; border-radius: 14px; padding: 10px; }',
    '#maryUI .board button { font: 800 16px Arial, sans-serif; color: #f4f1e6; background: rgba(255,255,255,.08); border: 2px solid rgba(255,255,255,.35); border-radius: 10px; padding: 14px 6px; touch-action: manipulation; }',
    '#maryUI .board button.flash { animation: maryFlash .35s ease-out; }',
    '#maryUI .board button.good { background: rgba(60,180,80,.8); }',
    '#maryUI .board button.bad { background: rgba(220,60,40,.85); }',
    '@keyframes maryFlash { 0% { background: rgba(255,216,74,.7); transform: scale(1.06); } 100% { background: rgba(255,255,255,.08); transform: scale(1); } }',
    '#tokens { position: fixed; right: max(12px, env(safe-area-inset-right)); top: calc(max(10px, env(safe-area-inset-top)) + 186px); display: none; z-index: 5; color: #fff; font: 900 13px Arial, sans-serif; letter-spacing: 1px; background: rgba(0,0,0,.5); border: 2px solid rgba(255,255,255,.7); border-radius: 10px; padding: 5px 9px; pointer-events: none; }',
    '#tokens.show { display: block; }',
    'body.marygame #joystick, body.marygame #footPad, body.marygame #btnSprint { visibility: hidden; }',
  ].join('\n');
  document.head.appendChild(st);
  const callEl = ui.querySelector('.call b'), timerEl = ui.querySelector('.timer'), timerFill = timerEl.firstChild, missEl = ui.querySelector('.miss'), board = ui.querySelector('.board');
  const buttons = MENU.map((name, i) => { const b = document.createElement('button'); b.textContent = name; b.dataset.i = i; b.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(i, b); }); board.appendChild(b); return b; });
  let tokenEl = document.getElementById('tokens'); if (!tokenEl) { tokenEl = document.createElement('div'); tokenEl.id = 'tokens'; document.body.appendChild(tokenEl); }

  async function load() {
    if (M.loading) return; M.loading = true;
    const g = (f) => loader.loadAsync(BASE + f);
    const place = (obj, lx, ly, lz, yaw = 0) => { const p = W(lx, ly, lz); obj.position.copy(p); obj.rotation.set(0, RY + yaw, 0); scene.add(obj); return obj; };
    try {
      const [win, sign, pad, mary, inside] = await Promise.all([g('mary_takeout_window_web.glb'), g('mary_eats_sign_web.glb'), g('mary_order_pad_web.glb'), g('mary_web.glb'), g('house_h1_interior_web.glb')]);
      place(win.scene, ...WIN_POS); place(sign.scene, -3.0, 0.51, 5.35);
      // see through the takeout window into Mary's real living room: drop the prop's painted dark backing and h1's window glass there
      win.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.name === 'interior_dark') m.visible = false; });
      M.inside = place(inside.scene, 0, 0, 0); for (const nm of ['markers']) { const o = inside.scene.getObjectByName(nm); if (o) o.visible = false; }

      M.hinge = win.scene.getObjectByName('takeout_shutter_hinge');
      M.pad = place(pad.scene, 3.25, 1.491, 4.415); M.pad.visible = false;   // order_pad_spot on the counter ledge
      M.mary = place(mary.scene, 3.0, FLOOR, 3.425);                       // mary_stand_spot (on the interior floor), facing out of the window
      mary.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      M.maryMixer = new THREE.AnimationMixer(mary.scene); const idle = mary.animations.find((a) => a.name === 'idle'); if (idle) M.maryMixer.clipAction(idle).play();
      const dogs = await Promise.all(DOGS.map(([f]) => g(f)));
      dogs.forEach((d, i) => {
        const [, lx, lz] = DOGS[i]; const o = place(d.scene, lx, FLOOR, lz); d.scene.traverse((k) => { if (k.isMesh) k.frustumCulled = false; });
        const mixer = new THREE.AnimationMixer(d.scene); const acts = {}; for (const c of d.animations) acts[c.name] = mixer.clipAction(c);
        if (acts.sit) acts.sit.play(); else if (acts.idle) acts.idle.play();
        M.dogs.push({ o, mixer, acts, cur: acts.sit ? 'sit' : 'idle', phase: i * 0.31 });
      });
      M.loaded = true;
    } catch (e) { console.warn('Mary failed to load', e); M.loading = false; }
  }
  function dogs(mode) {   // 'bark' when the window is open, 'sit' when it's shut
    if (mode === 'bark' && M.dogMode !== 'bark') maryOneShot('dog_bark.mp3', 0.75);
    M.dogMode = mode;
    for (const d of M.dogs) {
      const want = mode === 'bark' ? (d.acts.bark ? 'bark' : 'idle') : (d.acts.sit ? 'sit' : 'idle');
      if (d.cur === want) continue;
      const a = d.acts[want], b = d.acts[d.cur]; if (!a) continue;
      a.reset().play(); a.time = d.phase; if (b) a.crossFadeFrom(b, 0.2, false); d.cur = want;
    }
  }
  function shutter(open, slam) { M.hingeWant = open ? -50 * Math.PI / 180 : 0; M.hingeSpeed = slam ? 18 : 4; if (slam) { maryOneShot('window_slam.mp3', 0.9); shake.add(0.15); } }
  function maryOneShot(f, v) { if (!sfx.on) return; const a = new Audio('audio/sfx/level-2/' + f); a.volume = v; a.play().catch(() => {}); }   // Game Audio SFX
  function runSeq(steps) { M.seq = steps; M.seqI = 0; M.seqT = 0; }
  function stepSeq(dt) {
    if (!M.seq) return;
    M.seqT -= dt;
    while (M.seq && M.seqT <= 0) {
      const s = M.seq[M.seqI++];
      if (!s) { M.seq = null; break; }
      M.seqT = s(M) || 0;
    }
  }
  function intro() {
    M.state = 'intro'; M.tries++; M.lockedNow = true;
    const first = M.first; M.first = false;
    const steps = [
      () => { shutter(true); dogs('bark'); return 0.5; },
      () => say('mary_m4_window_open') + 0.2,
    ];
    if (first) steps.push(
      () => say('shelly_m4_mary_barbie') + 0.2,
      () => say('mary_m4_barbie_01') + 0.1,
      () => { shutter(false, true); dogs('sit'); return 0.7; },      // she slams the window...
      () => { shutter(true, true); dogs('bark'); return 0.5; },      // ...then slams it back open
      () => say('mary_m4_barbie_02') + 0.2,
    );
    steps.push(() => say('mary_m4_start') + 0.2, () => { startGame(); return 0; });
    runSeq(steps);
  }
  function startGame() {
    M.state = 'game'; M.misses = 0; M.done = 0; M.order = -1; M.insultT = 3.5;
    ui.classList.add('show'); document.body.classList.add('marygame'); missEl.textContent = '';
    nextOrder();
  }
  function nextOrder() {
    let i; do { i = Math.floor(Math.random() * MENU.length); } while (i === M.order);
    M.order = i; M.orderDur = Math.max(T_MIN, T0 - T_STEP * M.done); M.orderT = M.orderDur; M.wait = 0;
    callEl.textContent = MENU[i].toUpperCase() + '!';
    // the board flashes: items swap places each order
    const order = buttons.slice().sort(() => Math.random() - 0.5);
    for (const b of order) { b.classList.remove('good', 'bad', 'flash'); void b.offsetWidth; b.classList.add('flash'); board.appendChild(b); }
  }
  function insult() {
    let k; do { k = Math.floor(Math.random() * INSULTS.length); } while (k === M.lastInsult);
    M.lastInsult = k; return say(INSULTS[k]);
  }
  function miss(b) {
    M.misses++; missEl.textContent = 'X '.repeat(M.misses).trim(); sfx.hurt(); if (b) b.classList.add('bad');
    if (M.misses >= MISSES) { fail(); return; }
    M.insultT = insult() + 1.5; M.wait = 0.5;
  }
  function tap(i, b) {
    if (M.state !== 'game' || M.wait > 0) return;
    if (i === M.order) { M.done++; b.classList.add('good'); sfx.hit(0.5); if (M.done >= WIN_ORDERS) { win(); return; } M.wait = 0.45; M.nextAfter = true; }
    else { miss(b); M.nextAfter = M.state === 'game'; }
  }
  function endGameUI() { ui.classList.remove('show'); document.body.classList.remove('marygame'); }
  function fail() {   // 3 misses: "Next." and the window slams (retry)
    endGameUI(); M.state = 'failed'; M.retryReady = false;
    const firstFail = !M.failedOnce; M.failedOnce = true;
    runSeq([() => say('mary_m4_fail') * 0.5, () => { shutter(false, true); dogs('sit'); return 1.2; }, () => firstFail ? Math.max(say('shelly_m4_mary_hint'), 5.0) + 0.3 : 0, () => { M.lockedNow = false; M.retryReady = true; M.state = 'closed'; return 0; }]);   // Dec 20: hint recording is 4.68 s
  }
  function win() {
    endGameUI(); M.state = 'won';
    runSeq([() => { M.pad.visible = true; return say('mary_m4_win') + 0.2; }, () => { M.lockedNow = false; M.state = 'padReady'; return 0; }]);
  }
  function takePad() {
    M.pad.visible = false; M.hasToken = true; M.state = 'done'; dogs('sit');
    say('shelly_cp_backpack'); sfx.hit(0.4);
    ctx.onToken('mary');
  }
  function step(dt) {
    const d = Math.hypot(hero.x - PX, hero.z - PZ);
    if (!M.loaded) { if (d < LOAD_R && ctx.allowed()) load(); return; }
    if (M.inside) { const near = d < 45; M.inside.visible = near; M.mary.visible = near; for (const g of M.dogs) g.o.visible = near; }
    if (house.obj && M.glassOf !== house.obj) { const o = house.obj.getObjectByName('window_02_intact'); if (o) { o.visible = false; M.glass = o; } M.glassOf = house.obj; }   // h1's glass in the takeout window
    if (M.maryMixer && d < 80) M.maryMixer.update(dt);
    if (d < 80) for (const g of M.dogs) g.mixer.update(dt);
    if (M.hinge) { M.hingeAngle += (M.hingeWant - M.hingeAngle) * Math.min(1, (M.hingeSpeed || 4) * dt); M.hinge.rotation.x = M.hingeAngle; }
    stepSeq(dt);
    if (M.lockedNow) {   // step Shelly up to the customer spot at the window
      const dx = SPOT.x - hero.x, dz = SPOT.z - hero.z, d = Math.hypot(dx, dz);
      if (d > 0.05) { const k = Math.min(1, 1.6 * dt / d); hero.x += dx * k; hero.z += dz * k; }
    }
    const ds = Math.hypot(hero.x - SPOT.x, hero.z - SPOT.z);
    if (M.state === 'far' && ds < TRIGGER_R && ctx.mode() === 'foot' && !ctx.busy()) { faceWindow(); intro(); }
    if (M.state === 'game') {
      if (M.wait > 0) { M.wait -= dt; if (M.wait <= 0 && M.nextAfter) { M.nextAfter = false; nextOrder(); } }
      else {
        M.orderT -= dt; const k = Math.max(0, M.orderT / M.orderDur);
        timerFill.style.width = (k * 100).toFixed(1) + '%'; timerEl.classList.toggle('low', k < 0.3);
        if (M.orderT <= 0) { miss(null); M.nextAfter = M.state === 'game'; }
      }
      M.insultT -= dt; if (M.state === 'game' && M.insultT <= 0) M.insultT = insult() + 2.5 + Math.random() * 2;   // nonstop
    }
  }
  function faceWindow() { const y = Math.atan2(PX + C * 3 + S * 4.2 - hero.x, PZ - S * 3 + C * 4.2 - hero.z); hero.yaw = y; ctx.setCamYaw(y); }
  return {
    step,
    locked: () => M.lockedNow,
    // while Shelly stands at the window: an over-the-shoulder view into the takeout window so Mary and the dogs are in frame
    camShot() { if (!M.lockedNow) return null; const c = W(1.7, 1.9, 8.4), l = W(3.0, 1.3, 3.4); return [c.x, c.y, c.z, l.x, l.y, l.z]; },
    actionLabel() {
      if (!M.loaded) return '';
      const ds = Math.hypot(hero.x - SPOT.x, hero.z - SPOT.z);
      if (M.state === 'closed' && M.retryReady && ds < 2.2) return 'RETRY';
      if (M.state === 'padReady' && ds < 2.2) return 'TAKE PAD';
      return '';
    },
    action() {
      const l = this.actionLabel(); if (!l) return false;
      if (l === 'RETRY') { faceWindow(); intro(); return true; }
      if (l === 'TAKE PAD') { takePad(); return true; }
      return false;
    },
    debug: {
      state: () => ({ state: M.state, loaded: M.loaded, misses: M.misses, done: M.done, order: M.order >= 0 ? MENU[M.order] : null, orderT: +M.orderT.toFixed(2), orderDur: M.orderDur, hasToken: M.hasToken, locked: M.lockedNow,
        padVisible: !!(M.pad && M.pad.visible), shutter: +M.hingeAngle.toFixed(2), glassHidden: !!(M.glass && !M.glass.visible), maryY: M.mary ? +M.mary.position.y.toFixed(2) : null, inside: !!M.inside, dogs: M.dogs.map((d) => d.cur), spot: [+SPOT.x.toFixed(2), +SPOT.z.toFixed(2)], uiShown: ui.classList.contains('show'), tries: M.tries }),
      tapRight: () => { const b = buttons[M.order]; tap(M.order, b); },
      tapWrong: () => { const i = (M.order + 1) % MENU.length; tap(i, buttons[i]); },
      spot: () => [SPOT.x, SPOT.z],
    },
  };
}
