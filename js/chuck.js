// Road house 3: Chuck, "Shopping List" (story/levels.md road home 3 + voice-lines.md "Road house 3, Chuck").
// Chuck behind his old register on a card table ("Bradbury Market. Open. Technically."). Shelly has 60 s to find pickled eggs,
// red hot dogs and a VHS tape on the sagging shelves; tapping the wrong junk costs 5 s (lunch / tackle box / EVIDENCE get Chuck's
// quips). Grabbing the VHS collapses the shelf. Then Chuck rings it up (ka-ching), Shelly haggles, and Chuck hands over the
// TUMBLEDOWN tape (the token). Fail: time runs out, Chuck closes up (retry). Props: assets/level-2-part-2/props/chuck_store
// (placement.json: Chuck's covered front porch). Loads only near Chuck's house.
import * as THREE from 'three';

const LEAVE_R = 25;
const TIME = 60, PENALTY = 5, LOAD_R = 60, INTRO_R = 7.5;
const DECK = 0.5;                                   // porch deck top (house-local y)
const SHELLY = [-0.9, 8.0], CHUCK = [2.4, 4.95], PORCH = [0, 7.2];
const PLACE = {                                     // placement.json (house-local glTF: x, y, z, rotY)
  chuck_shelves: [-3.3, 0.5, 4.72, 0], chuck_card_table: [2.4, 0.5, 5.55, 0], chuck_open_sign: [4.75, 0.5, 6.25, 0],
  chuck_cash_register: [2.4, 1.203, 5.5, 0], chuck_scratch_tickets: [2.12, 1.203, 5.78, 0.2618],
  chuck_tackle_box: [-3.85, 0.62, 4.74, 0], chuck_bait_cooler: [-2.8, 0.62, 4.74, 0], chuck_evidence_box: [-3.82, 1.115, 4.74, 0],
  chuck_lunch_bag: [-3.3, 1.075, 4.74, 0], chuck_exwife_box: [-2.8, 1.11, 4.74, 0], chuck_pickled_egg_jar: [-3.85, 1.565, 4.74, 0],
  chuck_red_hot_dogs: [-3.32, 1.555, 4.74, 0], chuck_vhs_tapes: [-2.78, 1.585, 4.74, 0], chuck_moose_antler: [-3.72, 2.12, 4.74, 0.1745],
  chuck_snowshoe: [-2.88, 2.12, 4.72, 1.5708],
};
const VHS_KIDS = { chuck_vhs_tumbledown: [-0.075, 0.2094], chuck_vhs_cop_dog_3: [-0.025, -0.0698], chuck_vhs_aerobics_for_big_men: [0.025, 0.0524], chuck_vhs_night_shift_bait_shop: [0.075, -0.1745] };
const LIST = { chuck_pickled_egg_jar: 'Pickled eggs', chuck_red_hot_dogs: 'Red hot dogs', chuck_vhs_tapes: 'VHS tape' };
const QUIP = { chuck_lunch_bag: 'chuck_m4_wrong_01', chuck_tackle_box: 'chuck_m4_wrong_02', chuck_evidence_box: 'chuck_m4_wrong_03' };
const SHELF_ITEMS = ['chuck_tackle_box', 'chuck_bait_cooler', 'chuck_evidence_box', 'chuck_lunch_bag', 'chuck_exwife_box', 'chuck_pickled_egg_jar', 'chuck_red_hot_dogs', 'chuck_vhs_tapes', 'chuck_moose_antler', 'chuck_snowshoe'];

export function createChuck(ctx) {
  const { scene, loader, BASE, house, hero, say, sfx, shake, groundAt, camera, canvas } = ctx;
  const [PX, PY, PZ] = house.position, RY = house.rotY, C = Math.cos(RY), S = Math.sin(RY);
  const wx = (lx, lz) => PX + C * lx + S * lz, wz = (lx, lz) => PZ - S * lx + C * lz;
  const W = (lx, ly, lz) => new THREE.Vector3(wx(lx, lz), PY + ly, wz(lx, lz));
  const K = { state: 'far', loaded: false, loading: false, t: TIME, found: {}, items: {}, home: {}, fall: null, q: [], qT: 0, seq: null, seqI: 0, seqT: 0,
    locked: false, cam: null, hasToken: false, tries: 0, wrong: 0, chuck: null, mixer: null, acts: {} };

  // ---------- UI: timer + shopping list; a tap layer over the 3D view ----------
  const ui = document.createElement('div'); ui.id = 'chuckUI';
  ui.innerHTML = '<div class="time"></div><div class="list"></div><div class="pen"></div>';
  document.body.appendChild(ui);
  const tapLayer = document.createElement('div'); tapLayer.id = 'chuckTap'; document.body.appendChild(tapLayer);
  const fade = document.createElement('div'); fade.id = 'chuckFade'; document.body.appendChild(fade);
  const st = document.createElement('style');
  st.textContent = [
    '#chuckUI { position: fixed; left: 50%; transform: translateX(-50%); top: calc(max(10px, env(safe-area-inset-top)) + 4px); display: none; z-index: 9; text-align: center; color: #fff; font-family: Arial, sans-serif; text-shadow: 0 1px 3px #000; pointer-events: none; }',
    '#chuckUI.show { display: block; }',
    '#chuckUI .time { font: 900 30px Arial, sans-serif; color: #ffd84a; }',
    '#chuckUI .time.low { color: #ff5a3c; }',
    '#chuckUI .list { margin-top: 4px; padding: 6px 12px; background: rgba(0,0,0,.6); border: 2px solid rgba(255,255,255,.7); border-radius: 10px; font: 800 14px Arial, sans-serif; text-align: left; }',
    '#chuckUI .list div.got { color: #7be08a; text-decoration: line-through; }',
    '#chuckUI .pen { font: 900 22px Arial, sans-serif; color: #ff5a3c; min-height: 26px; }',
    '#chuckTap { position: fixed; inset: 0; z-index: 8; display: none; touch-action: none; }',
    '#chuckTap.show { display: block; }',
    '#chuckFade { position: fixed; inset: 0; z-index: 20; background: #000; opacity: 0; pointer-events: none; transition: opacity .5s; }',
    '#chuckFade.on { opacity: 1; }',
    /* mini-game close-up: keep Chuck's subtitle off the shelf items (Level 2 normally pins it at 27% height, right across the middle shelf) */
    'body.chuckPlay #subtitle { top: auto !important; bottom: calc(max(18px, env(safe-area-inset-bottom)) + 92px) !important; font-size: 15px; padding: 5px 12px; max-width: min(84vw, 460px); }',
    '@media (max-height: 500px) { body.chuckPlay #subtitle { top: auto !important; bottom: calc(max(8px, env(safe-area-inset-bottom)) + 62px) !important; font-size: 14px; } }',
  ].join('\n');
  document.head.appendChild(st);
  const timeEl = ui.querySelector('.time'), listEl = ui.querySelector('.list'), penEl = ui.querySelector('.pen');
  function drawUI() {
    timeEl.textContent = Math.ceil(Math.max(0, K.t)); timeEl.classList.toggle('low', K.t < 10);
    listEl.innerHTML = Object.entries(LIST).map(([k, n]) => '<div class="' + (K.found[k] ? 'got' : '') + '">' + (K.found[k] ? '&#10003; ' : '&#9633; ') + n + '</div>').join('');
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  tapLayer.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = (canvas || tapLayer).getBoundingClientRect(); tapAt((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); });
  function tapAt(x, y) {
    if (K.state !== 'play') return null;
    ndc.set(x, y); ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(SHELF_ITEMS.map((n) => K.items[n]).concat([K.items.chuck_scratch_tickets]).filter((o) => o && o.visible), true);
    for (const h of hits) { let o = h.object; while (o && !(o.name in PLACE)) o = o.parent; if (o) { pick(o.name); return o.name; } }
    return null;
  }

  // ---------- sounds ----------
  function kaChing() { if (!sfx.on) return; const a = new Audio('audio/sfx/level-2/cash_register.mp3'); a.volume = 0.9; a.play().catch(() => {}); }
  function queue(key, after = 0.15) { if (K.q.length > 5) K.q.splice(0, 1); K.q.push([key, after]); }
  function stepQueue(dt) { K.qT -= dt; if (K.qT <= 0 && K.q.length) { const [k, a] = K.q.shift(); const d = say(k); K.qT = (k === 'chuck_m4_red' ? Math.max(d, 4.3) : d) + a; } }   // Dec 20: chuck_m4_red recording is 4.08 s
  function runSeq(steps) { K.seq = steps; K.seqI = 0; K.seqT = 0; }
  function stepSeq(dt) { if (!K.seq) return; K.seqT -= dt; while (K.seq && K.seqT <= 0) { const s = K.seq[K.seqI++]; if (!s) { K.seq = null; break; } K.seqT = s() || 0; } }
  const busyTalking = () => K.q.length > 0 || K.qT > 0;
  const dHero = (lx, lz) => Math.hypot(hero.x - wx(lx, lz), hero.z - wz(lx, lz));

  async function load() {
    if (K.loading) return; K.loading = true;
    const g = (f) => loader.loadAsync(BASE + f);
    try {
      const [furn, junk, reg, eggs, dogs, vhs, token, chuck] = await Promise.all([g('chuck_store_furniture_web.glb'), g('chuck_store_junk_web.glb'), g('chuck_cash_register_web.glb'),
        g('chuck_pickled_egg_jar_web.glb'), g('chuck_red_hot_dogs_web.glb'), g('chuck_vhs_tapes_web.glb'), g('chuck_vhs_tumbledown_web.glb'), g('chuck_web.glb')]);
      const root = new THREE.Group(); root.position.set(PX, PY, PZ); root.rotation.y = RY; scene.add(root); K.root = root;
      const put = (o, name) => { const p = PLACE[name]; o.removeFromParent(); o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[3], 0); root.add(o); K.items[name] = o; K.home[name] = [p[0], p[1], p[2], 0, p[3], 0]; return o; };
      for (const n of ['chuck_shelves', 'chuck_card_table', 'chuck_open_sign']) put(furn.scene.getObjectByName(n), n);
      for (const n of ['chuck_scratch_tickets', 'chuck_tackle_box', 'chuck_bait_cooler', 'chuck_evidence_box', 'chuck_lunch_bag', 'chuck_exwife_box', 'chuck_moose_antler', 'chuck_snowshoe']) put(junk.scene.getObjectByName(n), n);
      put(reg.scene, 'chuck_cash_register'); K.drawer = reg.scene.getObjectByName('register_drawer_pivot'); K.drawerZ = K.drawer ? K.drawer.position.z : 0;
      put(eggs.scene, 'chuck_pickled_egg_jar'); put(dogs.scene, 'chuck_red_hot_dogs'); put(vhs.scene, 'chuck_vhs_tapes');
      for (const [n, [x, ry]] of Object.entries(VHS_KIDS)) { const o = vhs.scene.getObjectByName(n); if (o) { o.position.x = x; o.rotation.y = ry; } }
      K.boards = ['shelf_board_01', 'shelf_board_02', 'shelf_board_03', 'shelf_board_04'].map((n) => K.items.chuck_shelves.getObjectByName(n));
      K.frame = K.items.chuck_shelves.getObjectByName('chuck_shelves_frame');
      K.partHome = new Map([K.frame, ...K.boards].filter(Boolean).map((o) => [o, [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z]]));
      K.token = token.scene; K.token.visible = false; scene.add(K.token); K.glow = K.token.getObjectByName('pickup_glow');
      K.chuck = chuck.scene; K.chuck.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); root.add(K.chuck);
      K.chuck.position.set(CHUCK[0], DECK, CHUCK[1]); K.chuck.rotation.y = 0;
      K.mixer = new THREE.AnimationMixer(K.chuck); for (const c of chuck.animations) K.acts[c.name] = K.mixer.clipAction(c); if (K.acts.idle) K.acts.idle.play();
      drawUI(); K.loaded = true;
    } catch (e) { console.warn('Chuck failed to load', e); K.loading = false; }
  }

  function startGame() {
    // Dec 20: straight-on shelf camera, perpendicular to the shelf front (shelf faces +Z local), so every item is clear to tap
    K.cam = [...W(-3.32, 1.58, 4.74 + 2.05).toArray(), ...W(-3.32, 1.36, 4.74).toArray()];
    K.state = 'play'; K.t = TIME; K.found = {}; K.wrong = 0; ui.classList.add('show'); tapLayer.classList.add('show'); drawUI();
  }
  function penalty() { K.t -= PENALTY; penEl.textContent = '-' + PENALTY + 's'; clearTimeout(K.penT); K.penT = setTimeout(() => { penEl.textContent = ''; }, 900); }
  function pick(name) {
    if (LIST[name]) {
      if (K.found[name]) return;
      K.found[name] = true; sfx.hit(0.3); drawUI();
      if (name === 'chuck_pickled_egg_jar') { K.items[name].visible = false; queue('chuck_m4_eggs'); }
      else if (name === 'chuck_red_hot_dogs') { K.items[name].visible = false; queue('chuck_m4_poor_cows'); queue('shelly_m4_chuck_red'); queue('chuck_m4_red'); }
      else { collapse(); queue('chuck_m4_carpenters', 0.2); queue('shelly_m4_chuck_you_built_it'); queue('chuck_m4_learned_nothing'); }
      if (Object.keys(K.found).length === 3) ringUp();
      return;
    }
    penalty(); sfx.hit(0.15); K.wrong++;
    if (QUIP[name] && !busyTalking()) queue(QUIP[name]);
  }
  // the shelf gives out: boards drop to the deck, everything left on them falls
  function collapse() {
    const tapes = K.items.chuck_vhs_tapes; const tum = tapes.getObjectByName('chuck_vhs_tumbledown'); if (tum) tum.visible = false;
    sfx.crash(0.6); shake.add(0.35);
    const fall = []; const rnd = (a) => (Math.random() * 2 - 1) * a;
    // boards: from their own spots down onto the deck (shelves origin = deck), stacked and skewed; the frame racks over a little
    K.boards.forEach((b, i) => { if (!b) return; const h = K.partHome.get(b); fall.push({ o: b, from: h.slice(), to: [h[0] + rnd(0.12), 0.03 + 0.035 * i, h[2] + 0.3 + 0.12 * i, rnd(0.12), h[4] + rnd(0.25), (i % 2 ? 1 : -1) * (0.04 + 0.03 * i)], delay: 0.05 * (3 - i) }); });
    if (K.frame) { const h = K.partHome.get(K.frame); fall.push({ o: K.frame, from: h.slice(), to: [h[0], h[1] - 0.03, h[2], h[3] - 0.07, h[4], h[5] + 0.1], delay: 0 }); }
    for (const n of SHELF_ITEMS) {
      const o = K.items[n]; if (!o || !o.visible) continue; const p = PLACE[n];
      fall.push({ o, from: [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z], to: [p[0] + rnd(0.35), DECK + 0.02 * (p[1] > 1.3 ? 1 : 0), p[2] + 0.45 + Math.random() * 0.6, rnd(0.5), p[3] + rnd(1.2), (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2) * (n === 'chuck_vhs_tapes' ? 1 : Math.random() < 0.5 ? 1 : 0)], delay: 0.08 + Math.random() * 0.12 });
    }
    K.fall = { list: fall, t: 0 };
  }
  function stepFall(dt) {
    if (!K.fall) return; K.fall.t += dt; let done = true;
    for (const f of K.fall.list) {
      const k = Math.min(1, Math.max(0, (K.fall.t - f.delay) / 0.45)); if (k < 1) done = false; const e = k * k;
      f.o.position.set(f.from[0] + (f.to[0] - f.from[0]) * e, f.from[1] + (f.to[1] - f.from[1]) * e, f.from[2] + (f.to[2] - f.from[2]) * e);
      f.o.rotation.set(f.from[3] + (f.to[3] - f.from[3]) * e, f.from[4] + (f.to[4] - f.from[4]) * e, f.from[5] + (f.to[5] - f.from[5]) * e);
    }
    if (done) K.fall = null;
  }
  function resetShelf() {
    K.fall = null;
    for (const [n, h] of Object.entries(K.home)) { const o = K.items[n]; o.position.set(h[0], h[1], h[2]); o.rotation.set(h[3], h[4], h[5]); o.visible = true; }
    for (const [o, h] of K.partHome) { o.position.set(h[0], h[1], h[2]); o.rotation.set(h[3], h[4], h[5]); }
    const tum = K.items.chuck_vhs_tapes.getObjectByName('chuck_vhs_tumbledown'); if (tum) tum.visible = true;
  }
  function ringUp() {   // all three found: Chuck rings it up by hand on the old register
    K.state = 'ring'; ui.classList.remove('show'); tapLayer.classList.remove('show');
    const cam = (c, l) => { K.cam = [...W(...c).toArray(), ...W(...l).toArray()]; };
    runSeq([
      () => { if (busyTalking()) { K.seqI--; return 0.3; } cam([0.5, 2.0, 6.55], [2.4, 1.4, 5.0]); return 0.6; },
      () => { kaChing(); K.drawerT = 0; return say('chuck_m4_ring_up') + 0.2; },
      () => say('shelly_m4_chuck_haggle') + 0.2,
      () => Math.max(say('chuck_m4_offscreen_shotgun'), 3.2) + 0.2,   // Dec 20: redone recording is 2.77 s; don't let Mort's reply cut it off
      () => say('mort_m4_offscreen_franks') + 0.3,
      () => say('shelly_m4_chuck_pays') + 0.2,
      () => { K.token.visible = true; K.tokenT = 0; return say('chuck_m4_gives_token') + 0.4; },
      () => { K.token.visible = false; K.hasToken = true; K.state = 'done'; K.cam = null; K.locked = false; ctx.onToken('chuck'); return 0; },
    ]);
  }
  function fail() {   // time's up: "We're closed. Forever. Again." and the door comes down (fade), then retry
    K.state = 'fail'; ui.classList.remove('show'); tapLayer.classList.remove('show'); K.q.length = 0; K.qT = 0;
    runSeq([
      () => say('chuck_m4_fail') + 0.1,
      () => { fade.classList.add('on'); sfx.crash(0.25); return 1.1; },
      () => { resetShelf(); K.tries++; fade.classList.remove('on'); return 0.6; },
      () => { K.state = 'stopped'; K.locked = false; K.cam = null; return 0; },   // Dec 19: stopped until Shelly is back at the porch and presses RETRY
    ]);
  }
  function retry() { K.seq = null; resetShelf(); startGame(); K.locked = true; }
  function intro() {
    K.state = 'intro'; K.locked = true;
    hero.x = wx(...SHELLY); hero.z = wz(...SHELLY); hero.yaw = Math.atan2(wx(-3.3, 4.7) - hero.x, wz(-3.3, 4.7) - hero.z); if (ctx.setCamYaw) ctx.setCamYaw(hero.yaw);
    K.cam = [...W(-0.75, 1.95, 6.6).toArray(), ...W(-3.3, 1.2, 4.85).toArray()];   // from the porch, over the tarp-covered woodpile
    for (const k of ['chuck_m4_greet', 'shelly_m4_chuck_register', 'chuck_m4_register', 'shelly_m4_chuck_belts', 'chuck_m4_big_johnson', 'shelly_m4_chuck_list', 'chuck_m4_list']) queue(k);
    runSeq([() => (busyTalking() ? (K.seqI--, 0.3) : 0.2), () => { startGame(); return 0; }]);
  }

  // close-up cleanup: the blue tarp over the porch woodpile sits right in front of the shelf camera (bottom third of the
  // play view), and foundation weeds poke up through the porch floorboards in front of the shelf. Hide both only while the
  // shelf close-up is on screen, then put them back.
  const hiddenForPlay = [];
  function setCloseupClean(on) {
    if (on && !hiddenForPlay.length) {
      scene.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        const tarp = ms.some((m) => m && m.name === 'tarp_blue');
        if (!tarp && o.name !== 'foundation_weeds') return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
        if (bb.distanceToPoint(camera.position) > 7) return;   // only the porch woodpile / house tarp and weeds right by the shelf camera
        o.visible = false; hiddenForPlay.push(o);
      });
    } else if (!on && hiddenForPlay.length) {
      for (const o of hiddenForPlay) o.visible = true;
      hiddenForPlay.length = 0;
    }
  }
  function step(dt) {
    const closeup = K.locked && K.state === 'play';
    setCloseupClean(closeup);
    document.body.classList.toggle('chuckPlay', closeup);
    const d = Math.hypot(hero.x - PX, hero.z - PZ);
    if (!K.loaded) { if (d < LOAD_R && ctx.allowed()) load(); return; }
    if (d < 90) K.mixer.update(dt);
    stepQueue(dt); stepSeq(dt); stepFall(dt);
    if (K.chuck) K.chuck.rotation.y = K.state === 'play' || K.state === 'intro' ? Math.atan2(SHELLY[0] - CHUCK[0], SHELLY[1] - CHUCK[1]) : 0;
    if (K.drawer && K.drawerT != null) { K.drawerT = Math.min(1, K.drawerT + dt / 0.35); K.drawer.position.z = K.drawerZ + 0.18 * K.drawerT; }
    if (K.token.visible) {   // Chuck hands the tape over
      K.tokenT = Math.min(1, K.tokenT + dt / 1.2); const a = W(CHUCK[0] - 0.3, 1.25, CHUCK[1] + 0.6), b = new THREE.Vector3(hero.x, hero.group.position.y + 1.1, hero.z);
      K.token.position.lerpVectors(a, b, K.tokenT); K.token.position.y += Math.sin(K.tokenT * Math.PI) * 0.3; K.token.rotation.set(0, RY + K.tokenT * 3, 0); K.token.scale.setScalar(1.6);
    }
    if (K.state === 'far' && ctx.mode() === 'foot' && !ctx.busy() && dHero(...PORCH) < INTRO_R) intro();
    if (K.state === 'play') { K.t -= dt; drawUI(); if (K.t <= 0) fail(); }
  }

  const api = {
    step,
    locked: () => K.locked,
    camShot: () => (K.locked && K.cam ? K.cam : null),
    actionLabel: () => (K.state === 'stopped' && dHero(...PORCH) < 5 ? 'RETRY' : ''),
    action: () => { if (K.state === 'stopped' && dHero(...PORCH) < 5) { retry(); return true; } return false; },
    debug: {
      state: () => ({ state: K.state, loaded: K.loaded, t: +K.t.toFixed(1), found: Object.keys(K.found), wrong: K.wrong, tries: K.tries, locked: K.locked, hasToken: K.hasToken,
        collapsed: !!K.fall || (K.boards && K.boards[3] && K.partHome ? K.boards[3].position.y < K.partHome.get(K.boards[3])[1] - 0.5 : false), drawer: K.drawer ? +(K.drawer.position.z - K.drawerZ).toFixed(3) : null, ui: ui.classList.contains('show'), q: K.q.length }),
      tap: (name) => { if (K.state !== 'play') return false; pick(name); return true; },
      tapAt: (x, y) => tapAt(x, y),
      screenOf: (name) => { const o = K.items[name]; if (!o) return null; const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()).project(camera); return [c.x, c.y]; },
      time: (t) => { K.t = t; },
      objs: () => [K.frame, ...K.boards, ...SHELF_ITEMS.map((n) => K.items[n])].filter(Boolean).map((o) => { const v = o.getWorldPosition(new THREE.Vector3()); let vis = true; o.traverseAncestors((x) => { if (!x.visible) vis = false; }); return [o.name, o.visible && vis, +v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2), +new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y.toFixed(2)]; }),
      spots: { SHELLY, PORCH, CHUCK }, w: (lx, lz) => [wx(lx, lz), wz(lx, lz)],
    },
  };
  return api;
}
