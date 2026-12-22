// Road house 4: Mort, "Don't Shake It" (story/levels.md road home 4 + voice-lines.md "Road house 4, Mort").
// A boombox blasts Latin pop on Mort's porch. As Shelly walks up the toilet flushes, Mort steps out of the bathroom ("Ricky Martin!
// Shake a bon bon!") and sticks his hand out. Each round the hand comes from a different angle and Shelly picks a dodge from 3-4
// buttons; each dodge works once. 5 dodges wins. Halfway through a fighter jet screams over ("The god damn jets!") and the hand
// drifts closer. Contact = fail ("Why is it warm."), retry. Win: Mort tosses Shelly a bon bon (the token).
// Content rule (levels.md): Mort is never in sexual content and his disability is never the joke.
import * as THREE from 'three';

const WIN = 5, ROUND = 3.4, ROUND_JETS = 2.7, LOAD_R = 60, INTRO_R = 9, MUSIC_R = 55;
const SHELLY = [0.0, 8.6], MORT_DOOR = [0, 3.7], MORT_SPOT = [0, 7.15], DOOR = [0, 4.11], BOOMBOX = [1.5, 4.75];
const DODGES = [
  ['sneeze', 'FAKE SNEEZE', ['shelly_m4_mort_sneeze']],
  ['backpack', 'BACKPACK!', ['shelly_cp_backpack']],
  ['fist', 'FIST BUMP', ['shelly_m4_mort_fistbump']],
  ['phone', 'FAKE PHONE CALL', ['shelly_m4_mort_phone']],
  ['boombox', 'DUCK BEHIND BOOMBOX', ['shelly_m4_mort_boombox']],
  ['beer', 'HAND HIM A BEER', ['shelly_m4_mort_beer', 'mort_m4_piss', 'shelly_m4_mort_okay']],
  ['smell', 'SMELL THIS', ['shelly_cp_smell_this']],
];
// where the hand comes from each round (offset from Shelly's chest, house-local x / y)
const ANGLES = [[0.0, 0.0], [-0.35, 0.3], [0.35, -0.25], [-0.3, -0.35], [0.3, 0.35], [0.0, 0.45], [0.0, -0.4]];

export function createMort(ctx) {

  // ---------- Dec 19: Level 2 voice hook for recordings that may not be copied into web/ yet ----------
  // Plays audio/voice/level-2/<key>.mp3 only if it is listed in the voice manifest (never requests a missing file), and always shows the subtitle.
  let l2Manifest = null;
  function l2Voice(key, speaker, text, vol = 1) {
    const el = document.getElementById('subtitle');
    const dur = Math.max(1.8, text.split(' ').length * 0.38 + 0.6);
    if (el) { el.innerHTML = '<b>' + speaker + ':</b> ' + text; el.dataset.key = key; el.classList.add('show'); setTimeout(() => { if (el.dataset.key === key) el.classList.remove('show'); }, dur * 1000); }
    if (!l2Manifest) l2Manifest = fetch(new URL('../audio/voice/manifest.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    l2Manifest.then((m) => {
      const list = Array.isArray(m) ? m : (m && m.files) || [];
      if (!list.some((x) => String(typeof x === 'string' ? x : x && x.file).endsWith('/' + key + '.mp3'))) return;
      if (sfx && sfx.on === false) return;
      const a = new Audio(new URL('../audio/voice/level-2/' + key + '.mp3', import.meta.url)); a.volume = vol; a.play().catch(() => {});
    });
    return dur;
  }
  const { scene, loader, BASE, house, hero, say, sfx, shake, groundAt } = ctx;
  const [PX, PY, PZ] = house.position, RY = house.rotY, C = Math.cos(RY), S = Math.sin(RY);
  const wx = (lx, lz) => PX + C * lx + S * lz, wz = (lx, lz) => PZ - S * lx + C * lz;
  const W = (lx, ly, lz) => new THREE.Vector3(wx(lx, lz), PY + ly, wz(lx, lz));
  const M = { state: 'far', loaded: false, loading: false, used: {}, dodges: 0, round: 0, t: 0, dur: ROUND, reach: 0, start: 0, angle: [0, 0], jetsDone: false, shotgunDone: false,
    q: [], qT: 0, seq: null, seqI: 0, seqT: 0, locked: false, cam: null, hasToken: false, tries: 0, pos: MORT_DOOR.slice(), target: null, arm: 0, sky: 0, doorA: 0, doorTo: 0, mortVis: false };

  // ---------- UI: dodge buttons + the hand timer ----------
  const ui = document.createElement('div'); ui.id = 'mortUI';
  ui.innerHTML = '<div class="count"></div><div class="timer"><i></i></div><div class="btns"></div>';
  document.body.appendChild(ui);
  const st = document.createElement('style');
  st.textContent = [
    '#mortUI { position: fixed; left: 0; right: 0; bottom: max(14px, env(safe-area-inset-bottom)); display: none; z-index: 9; padding: 0 12px; font-family: Arial, sans-serif; }',
    '#mortUI.show { display: block; }',
    '#mortUI .count { text-align: center; color: #fff; font: 900 15px Arial, sans-serif; letter-spacing: 2px; text-shadow: 0 2px 4px #000; margin-bottom: 6px; }',
    '#mortUI .timer { height: 10px; border-radius: 6px; background: rgba(0,0,0,.55); border: 2px solid rgba(255,255,255,.75); overflow: hidden; margin: 0 8px 8px; }',
    '#mortUI .timer i { display: block; height: 100%; width: 100%; background: #f0a014; }',
    '#mortUI .timer.low i { background: #e0412e; }',
    '#mortUI .btns { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: rgba(20,24,34,.85); border: 3px solid #c0a060; border-radius: 14px; padding: 10px; }',
    '#mortUI .btns button { font: 800 15px Arial, sans-serif; color: #f4f1e6; background: rgba(255,255,255,.1); border: 2px solid rgba(255,255,255,.4); border-radius: 10px; padding: 14px 6px; touch-action: manipulation; }',
    '#mortUI .btns.off button { opacity: .4; }',
  ].join('\n');
  document.head.appendChild(st);
  const countEl = ui.querySelector('.count'), timerEl = ui.querySelector('.timer'), fill = timerEl.firstChild, btns = ui.querySelector('.btns');

  // ---------- sounds: the boombox loop (Web Audio, gapless), toilet flush, jet flyover ----------
  const SFX = 'audio/sfx/level-2/';
  function oneShot(f, v) { if (!sfx.on) return; const a = new Audio(SFX + f); a.volume = v; a.play().catch(() => {}); }
  let music = null, musicLoading = false;
  function stopMusic() {
    if (music && music.gain) { try { music.gain.gain.value = 0; } catch (_) {} }
  }
  function stepMusic() {
    const indoors = (ctx.inInterior && ctx.inInterior()) || Math.abs((hero.groundY ?? PY) - PY) > 30;
    if (indoors) { stopMusic(); return; }
    const d = Math.hypot(hero.x - wx(...BOOMBOX), hero.z - wz(...BOOMBOX));
    const want = !sfx.on || !sfx.ctx ? 0 : Math.max(0, 1 - d / MUSIC_R) * (M.q.length || M.qT > 0 || M.seq ? 0.28 : 0.6);
    if (!music && want > 0 && !musicLoading) {
      musicLoading = true;
      fetch(SFX + 'mort_latin_pop.mp3').then((r) => r.arrayBuffer()).then((b) => sfx.ctx.decodeAudioData(b)).then((buf) => {
        const src = sfx.ctx.createBufferSource(), gain = sfx.ctx.createGain(); src.buffer = buf; src.loop = true;
        src.loopStart = 1105 / 44100; src.loopEnd = src.loopStart + 10.4347;   // skip the MP3 gap
        gain.gain.value = 0; src.connect(gain).connect(sfx.ctx.destination); src.start(0, src.loopStart); music = { src, gain };
      }).catch(() => {});
    }
    if (music) music.gain.gain.value += (want - music.gain.gain.value) * 0.1;
  }
  function queue(key, after = 0.15) { if (M.q.length > 5) M.q.splice(0, 1); M.q.push([key, after]); }
  function stepQueue(dt) { M.qT -= dt; if (M.qT <= 0 && M.q.length) { const [k, a] = M.q.shift(); M.qT = say(k) + a; } }
  function runSeq(steps) { M.seq = steps; M.seqI = 0; M.seqT = 0; }
  function stepSeq(dt) { if (!M.seq) return; M.seqT -= dt; while (M.seq && M.seqT <= 0) { const s = M.seq[M.seqI++]; if (!s) { M.seq = null; break; } M.seqT = s() || 0; } }
  const talking = () => M.q.length > 0 || M.qT > 0;
  const dHero = (lx, lz) => Math.hypot(hero.x - wx(lx, lz), hero.z - wz(lx, lz));
  function porchY(lx, lz) {   // stand on the porch deck (ray down onto the house), else the ground
    const g = groundAt(wx(lx, lz), wz(lx, lz)); if (!house.obj) return g;
    const rc = new THREE.Raycaster(W(lx, 3, lz), new THREE.Vector3(0, -1, 0), 0, 4); house.obj.updateMatrixWorld(true);
    const h = rc.intersectObject(house.obj, true).find((x) => x.object.visible && x.point.y < PY + 1.2);
    return h ? Math.max(g, h.point.y) : g;
  }

  async function load() {
    if (M.loading) return; M.loading = true;
    const g = (f) => loader.loadAsync(BASE + f);
    try {
      const [boom, door, jet, bon, mort] = await Promise.all([g('boombox_web.glb'), g('mort_bathroom_door_web.glb'), g('fighter_jet_web.glb'), g('mort_bon_bon_web.glb'), g('mort_web.glb')]);
      const root = new THREE.Group(); root.position.set(PX, PY, PZ); root.rotation.y = RY; scene.add(root); M.root = root;
      M.boom = boom.scene; root.add(M.boom); M.boom.position.set(BOOMBOX[0], porchY(...BOOMBOX) - PY, BOOMBOX[1]); M.boom.rotation.y = 0.35;
      M.door = door.scene; root.add(M.door); M.door.position.set(DOOR[0], 0.5, DOOR[1]); M.hinge = M.door.getObjectByName('door_hinge');
      M.jet = jet.scene; M.jet.visible = false; scene.add(M.jet); M.glow = M.jet.getObjectByName('exhaust_glow');
      M.bon = bon.scene; M.bon.visible = false; scene.add(M.bon); M.bonGlow = M.bon.getObjectByName('pickup_glow'); if (M.bonGlow) M.bonGlow.visible = false;
      M.mort = mort.scene; M.mort.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); M.mort.visible = false; root.add(M.mort);
      M.mixer = new THREE.AnimationMixer(M.mort); M.acts = {}; for (const c of mort.animations) M.acts[c.name] = M.mixer.clipAction(c); M.cur = ''; anim('idle');
      M.bones = { ua: M.mort.getObjectByName('upperarm_r'), la: M.mort.getObjectByName('lowerarm_r'), hand: M.mort.getObjectByName('hand_r') };
      M.loaded = true;
    } catch (e) { console.warn('Mort failed to load', e); M.loading = false; }
  }
  function anim(n) { const a = M.acts[n] || M.acts.idle; if (!a || M.cur === n) return; const b = M.acts[M.cur]; a.reset().play(); if (b) a.crossFadeFrom(b, 0.25, false); M.cur = n; }

  // ---------- the hand: aim Mort's right arm at a point (after the animation pose) ----------
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  function aim(bone, child, target, k) {
    bone.updateWorldMatrix(true, false); child.updateWorldMatrix(false, false);
    const bp = bone.getWorldPosition(v1), cur = child.getWorldPosition(v2).sub(bp).normalize(), want = target.clone().sub(bp).normalize();
    q1.setFromUnitVectors(cur, want); q3.identity().slerp(q1, k);
    bone.getWorldQuaternion(q2); q2.premultiply(q3); bone.parent.getWorldQuaternion(q1).invert(); bone.quaternion.copy(q1.multiply(q2));
  }
  const shellyHand = () => new THREE.Vector3(hero.x, hero.group.position.y + 1.05, hero.z);
  function handTarget() {   // from Mort's shoulder toward Shelly's hand, at this round's angle, closing in over the round
    if (M.sky > 0) return W(MORT_SPOT[0] + 0.3, porchY(...MORT_SPOT) - PY + 3.2, MORT_SPOT[1] - 0.4);
    const sh = shellyHand(); const off = new THREE.Vector3(C * M.angle[0], M.angle[1], -S * M.angle[0]).multiplyScalar(1 - M.reach);
    return sh.add(off);
  }
  function poseArm() {
    if (!M.bones.ua || !M.bones.la || !M.bones.hand) return;
    const k = M.sky > 0 ? M.sky : M.arm; if (k <= 0.01) return;
    const t = handTarget(); aim(M.bones.ua, M.bones.la, t, k); aim(M.bones.la, M.bones.hand, t, k);
  }

  // ---------- rounds ----------
  function showButtons() {
    const left = DODGES.filter((d) => !M.used[d[0]]); for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
    const pickN = left.slice(0, Math.min(4, left.length)); btns.innerHTML = ''; btns.classList.remove('off');
    for (const d of pickN) { const b = document.createElement('button'); b.textContent = d[1]; b.dataset.id = d[0]; b.addEventListener('pointerdown', (e) => { e.preventDefault(); dodge(d[0]); }); btns.appendChild(b); }
    M.offered = pickN.map((d) => d[0]);
  }
  function startRound() {
    M.state = 'round'; M.round++; M.angle = ANGLES[(M.round + M.tries * 2) % ANGLES.length]; M.dur = M.jetsDone ? ROUND_JETS : ROUND; M.t = M.dur;
    M.reach = M.jetsDone ? 0.35 : 0; M.arm = 1; ui.classList.add('show'); countEl.textContent = 'DODGES ' + M.dodges + '/' + WIN; showButtons();
  }
  function between(next) {   // hand drops, maybe "Franks and beans!", then the next round
    M.state = 'between'; ui.classList.remove('show'); M.armTo = 0;
    const steps = [() => (talking() ? (M.seqI--, 0.3) : 0.3)];
    if (M.dodges === 2 && !M.jetsDone) steps.push(...jets());
    else if (M.dodges === 3 && !M.shotgunDone) steps.push(() => { M.shotgunDone = true; return Math.max(say('chuck_m4_offscreen_shotgun'), 3.2) + 0.2; });   // Dec 20: redone recording is 2.77 s
    else if (Math.random() < 0.4) steps.push(() => { M.armTo = 1; return say('mort_m4_franks') + 0.2; });
    steps.push(() => { next(); return 0; });
    runSeq(steps);
  }
  function jets() {   // the fighter jet flyover, "The god damn jets!"
    return [
      () => { M.jetsDone = true; M.jet.visible = true; M.jetT = 0; oneShot('fighter_jet_flyover.mp3', 0.9); return 1.0; },
      () => { shake.add(0.6); M.skyTo = 1; return say('mort_m4_jets') + 0.1; },
      () => say('shelly_m4_mort_jets') + 0.2,
      () => { M.skyTo = 0; return 0.4; },
    ];
  }
  function dodge(id) {
    if (M.state !== 'round' || M.used[id] || !M.offered.includes(id)) return false;
    const d = DODGES.find((x) => x[0] === id); M.used[id] = true; M.dodges++; btns.classList.add('off'); M.armTo = 0; M.state = 'dodging';
    for (const k of d[2]) queue(k, 0.1);
    M.hopT = 0;   // Dec 19: Shelly jumps back and returns each time he picks an excuse
    if (id === 'boombox') M.duck = 1;
    countEl.textContent = 'DODGES ' + M.dodges + '/' + WIN;
    if (M.dodges >= WIN) runSeq([() => (talking() ? (M.seqI--, 0.3) : 0.2), ...win()]);
    else between(startRound);
    return true;
  }
  function contact() {   // the hand lands: Shelly gags, wipes his hand on his pants, retry
    M.state = 'fail'; ui.classList.remove('show'); M.q.length = 0; M.qT = 0; shake.add(0.2); sfx.hurt && sfx.hurt(0.3);
    runSeq([
      () => say('shelly_m4_mort_fail') + 0.4,
      () => { M.armTo = 0; M.tries++; M.used = {}; M.dodges = 0; M.round = 0; M.jetsDone = false; return 1.0; },
      () => { M.locked = false; M.cam = null; stopGame(); return 0; },   // Dec 19: stopped until Shelly is back and presses RETRY
    ]);
  }
  function stopGame() { M.state = 'stopped'; M.locked = false; ui.classList.remove('show'); btns.classList.add('off'); M.armTo = 0; M.duck = 0; }
  function retry() { M.seq = null; M.used = {}; M.dodges = 0; M.round = 0; M.jetsDone = false; M.locked = true;
    hero.x = wx(...SHELLY); hero.z = wz(...SHELLY); hero.yaw = Math.atan2(wx(...MORT_SPOT) - hero.x, wz(...MORT_SPOT) - hero.z);
    M.cam = [...W(5.2, 2.0, 7.9).toArray(), ...W(0.0, 1.25, 7.9).toArray()]; startRound(); }
  function win() {
    return [
      () => { M.state = 'win'; ui.classList.remove('show'); M.armTo = 0; return say('mort_m4_crying') + 0.2; },
      () => { M.bon.visible = true; M.bonT = 0; return say('mort_m4_gives_token') + 0.2; },
      () => { M.bon.visible = false; return say('shelly_cp_my_day') + 0.3; },
      () => { M.hasToken = true; M.state = 'done'; M.cam = null; M.locked = false; ctx.onToken('mort'); return 0; },
    ];
  }
  function intro() {   // flush, the bathroom door opens, Mort steps out wiping his hands on his shirt
    M.state = 'intro'; M.locked = true;
    hero.x = wx(...SHELLY); hero.z = wz(...SHELLY); hero.yaw = Math.atan2(wx(...MORT_SPOT) - hero.x, wz(...MORT_SPOT) - hero.z); if (ctx.setCamYaw) ctx.setCamYaw(hero.yaw);
    M.cam = [...W(5.2, 2.0, 7.9).toArray(), ...W(0.0, 1.25, 7.9).toArray()];
    runSeq([
      () => { oneShot('toilet_flush.mp3', 0.9); return 2.2; },
      () => { M.doorTo = -1.7; M.mortVis = true; M.mort.visible = true; M.pos = MORT_DOOR.slice(); M.target = MORT_SPOT; return 0.8; },
      () => say('mort_m4_wave') + 0.1,
      () => (M.target ? (M.seqI--, 0.2) : 0.1),
      () => { M.armTo = 1; M.angle = [0, 0]; M.reach = 0; return say('mort_m4_franks') + 0.2; },
      () => say('shelly_m4_mort_no_sink') + 0.3,
      () => { startRound(); return 0; },
    ]);
  }

  function step(dt) {
    const d = Math.hypot(hero.x - PX, hero.z - PZ);
    if (!M.loaded) { if (d < LOAD_R && ctx.allowed()) load(); return; }
    stepMusic(); stepQueue(dt); stepSeq(dt);
    if (M.door) { M.doorA += (M.doorTo - M.doorA) * Math.min(1, dt * 4); if (M.hinge) M.hinge.rotation.y = M.doorA; }
    if (M.mortVis) {
      if (M.target) { const dx = M.target[0] - M.pos[0], dz = M.target[1] - M.pos[1], l = Math.hypot(dx, dz); if (l < 0.05) { M.target = null; anim('idle'); M.doorTo = 0; } else { const v = 1.1 * dt; M.pos[0] += dx / l * Math.min(v, l); M.pos[1] += dz / l * Math.min(v, l); anim('walk'); } }
      M.mort.position.set(M.pos[0], porchY(...M.pos) - PY, M.pos[1]); M.mort.rotation.y = M.target ? Math.atan2(M.target[0] - M.pos[0], M.target[1] - M.pos[1]) : Math.atan2(SHELLY[0] - M.pos[0], SHELLY[1] - M.pos[1]);
      if (d < 90) M.mixer.update(dt);
      if (M.armTo != null) M.arm += (M.armTo - M.arm) * Math.min(1, dt * 6);
      if (M.skyTo != null) M.sky += (M.skyTo - M.sky) * Math.min(1, dt * 6);
      M.mort.updateMatrixWorld(true); poseArm();
    }
    if (M.jet && M.jet.visible) {   // straight over the house, high and fast
      M.jetT += dt / 3.2; const a = W(-160, 70, -60), b = W(160, 70, 60); M.jet.position.lerpVectors(a, b, M.jetT); M.jet.lookAt(b); if (M.jetT >= 1) M.jet.visible = false;
    }
    if (M.bon && M.bon.visible) {   // the toss, caught in Shelly's sleeve
      M.bonT = Math.min(1, M.bonT + dt / 0.9); const a = W(MORT_SPOT[0] + 0.25, porchY(...MORT_SPOT) - PY + 1.3, MORT_SPOT[1] + 0.3), b = shellyHand();
      M.bon.position.lerpVectors(a, b, M.bonT); M.bon.position.y += Math.sin(M.bonT * Math.PI) * 0.8; M.bon.rotation.y += dt * 8; M.bon.scale.setScalar(2.5);
    }
    if (!M.mashSaid && M.state === 'far' && dHero(...SHELLY) < INTRO_R + 5) { M.mashSaid = true; l2Voice('mort_m4_mash_fest', 'Mort', 'You missed the mayonnaise midget mash fest!'); }
    if (M.state === 'far' && ctx.mode() === 'foot' && !ctx.busy() && dHero(...SHELLY) < INTRO_R) intro();
    if (M.hopT != null && M.hopT < 0.8) {
      M.hopT += dt; const k = Math.min(1, M.hopT / 0.8);
      const back = Math.sin(k * Math.PI) * 0.8, up = Math.sin(k * Math.PI) * 0.55;
      const ax = wx(...SHELLY), az = wz(...SHELLY), bx = wx(...MORT_SPOT), bz = wz(...MORT_SPOT), l = Math.hypot(bx - ax, bz - az) || 1;
      if (M.locked) { hero.x = ax - (bx - ax) / l * back; hero.z = az - (bz - az) / l * back; }
      hero.group.position.y = hero.groundY + up;
      if (k >= 1) { if (M.locked) { hero.x = ax; hero.z = az; } hero.group.position.y = hero.groundY; M.hopT = null; }
    }
    if (M.state === 'round') {
      M.t -= dt; M.reach = Math.min(1, M.reach + dt / M.dur * (M.jetsDone ? 0.65 : 1)); fill.style.width = Math.max(0, M.t / M.dur * 100).toFixed(1) + '%'; timerEl.classList.toggle('low', M.t < 1.2);
      if (M.t <= 0) contact();
    }
  }

  const api = {
    step,
    stopMusic,
    locked: () => M.locked,
    camShot: () => (M.locked && M.cam ? M.cam : null),
    actionLabel: () => (M.state === 'stopped' && dHero(...SHELLY) < 4 ? 'RETRY' : ''),
    action: () => { if (M.state === 'stopped' && dHero(...SHELLY) < 4) { retry(); return true; } return false; },
    debug: {
      state: () => ({ state: M.state, loaded: M.loaded, dodges: M.dodges, round: M.round, t: +M.t.toFixed(2), offered: M.offered || [], used: Object.keys(M.used), jets: M.jetsDone, tries: M.tries,
        locked: M.locked, hasToken: M.hasToken, arm: +M.arm.toFixed(2), music: music ? +music.gain.gain.value.toFixed(2) : null, door: +M.doorA.toFixed(2), mort: M.pos.map((v) => +v.toFixed(2)), ui: ui.classList.contains('show') }),
      dodge: (id) => dodge(id || (M.offered || [])[0]),
      handGap: () => { if (!M.bones.hand) return null; return +M.bones.hand.getWorldPosition(new THREE.Vector3()).distanceTo(shellyHand()).toFixed(2); },
      spots: { SHELLY, MORT_SPOT, BOOMBOX },
      where: (cam) => { const out = {}; for (const [k, o] of [['boom', M.boom], ['door', M.door], ['mort', M.mort]]) { if (!o) continue; const v = o.getWorldPosition(new THREE.Vector3()); out[k] = [+(v.y - PY).toFixed(2), ...(cam ? v.clone().project(cam).toArray().slice(0, 2).map((x) => +x.toFixed(2)) : [])]; } out.deck = [[0, 5], [0, 6], [0, 6.6], [0, 7.2], [1.9, 6], [2, 5], [-2, 5.5]].map(([x, z]) => [x, z, +(porchY(x, z) - PY).toFixed(2), +(groundAt(wx(x, z), wz(x, z)) - PY).toFixed(2)]); return out; }, w: (lx, lz) => [wx(lx, lz), wz(lx, lz)],
    },
  };
  return api;
}
