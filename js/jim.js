// Road house 5: Jim, "Bonfire" (story/levels.md road home 5 + voice-lines.md "Road house 5, Jim").
// Jim on his porch ("Can you read? I made that sign."). Shelly pulls the axe out of the chopping block, chops the trees around
// the yard (about 3 hits each, 2 logs per tree), carries logs to the fire pit and throws them on, yelling at Jim (alternating);
// Jim's rage escalates with the fire (complaining, then the hose, then "1.21 gigawatts"). A fire meter shows the size; the fire
// loses one log about every 10 s. Fire out: "Hook up a hose." (retry). At max size the fire jumps to the porch and burns the
// house down through the real burn stages to an ash pile; Jim ends up on the lawn holding a melted hose; Shelly digs the brass
// nozzle out of the ashes (the token); Paul's hooded silhouette at the tree line: "Good shit." Loads only near Jim's house.
import * as THREE from 'three';

const MAX_FIRE = 6, DECAY = 10, HITS = 3, LOGS_PER_TREE = 2;   // tunable (story: ~3 hits per tree, 2 logs per tree, ~10 s decay)
const LOAD_R = 60, INTRO_R = 14, LEAVE_R = 38;
let glowT = 0;
// house-local layout (h5 front faces +Z; porch at z 4-7). Story: fire pit at the edge of the yard, his NO OPEN FIRES sign,
// a hose coiled by the porch, an axe stuck in the chopping block, trees around the yard.
const PIT = [-4.0, 15.0], SIGN = [-5.8, 13.0], BLOCK = [3.0, 13.0], HOSE = [-2.4, 7.6], JIM_PORCH = [1.6, 5.2], JIM_HOSE = [-1.9, 8.3], JIM_LAWN = [2.6, 11.0];
const PAUL = [-12.5, 24.0], DIG = [-0.6, 4.62];
const TREES = [['birch', -9.5, 9.0], ['fir', -11.5, 15.5], ['birch', -8.5, 21.5], ['fir', 1.0, 23.0], ['birch', 8.5, 18.5], ['fir', 11.5, 9.5],
  // Dec 19: 3 more cuttable trees near the fire pit
  ['birch', -0.8, 16.8], ['fir', -8.6, 17.6], ['birch', -6.9, 11.3]];
const RAGE = ['jim_m4_rage_01', 'jim_m4_rage_02', 'jim_m4_rage_03', 'jim_m4_rage_04', 'jim_m4_rage_05'];   // in order, then loop the last two

export function createJim(ctx) {
  const { scene, loader, BASE, house, hero, say, sfx, shake, groundAt } = ctx;
  const [PX, PY, PZ] = house.position, RY = house.rotY, C = Math.cos(RY), S = Math.sin(RY);
  const wx = (lx, lz) => PX + C * lx + S * lz, wz = (lx, lz) => PZ - S * lx + C * lz;
  const W = (lx, ly, lz) => new THREE.Vector3(wx(lx, lz), PY + ly, wz(lx, lz));
  const onGround = (lx, lz) => new THREE.Vector3(wx(lx, lz), groundAt(wx(lx, lz), wz(lx, lz)), wz(lx, lz));
  const J = { state: 'far', loaded: false, loading: false, fire: 0, peak: 0, decayT: DECAY, logsThrown: 0, rageI: 0, gigaDone: false, yell: 0,
    hasAxe: false, carrying: null, trees: [], logs: [], q: [], qT: 0, seq: null, seqI: 0, seqT: 0, locked: false, hasToken: false, tries: 0, cam: null,
    jim: null, jimMixer: null, jimActs: {}, jimCur: '', jimTarget: null, paceT: 1.4, paceI: 0, paul: null, paulMixer: null, paulActs: {} };
  const JIM_PACE = [[1.6, 5.2], [0.2, 5.6], [-1.3, 5.4], [-1.6, 7.2], [0.8, 7.4], [2.4, 6.4]];
  // ---------- fire meter ----------
  const ui = document.createElement('div'); ui.id = 'jimFire';
  ui.innerHTML = '<small>FIRE</small><div class="bar"></div>';
  document.body.appendChild(ui);
  const st = document.createElement('style');
  st.textContent = [
    '#jimFire { position: fixed; left: 50%; transform: translateX(-50%); top: calc(max(10px, env(safe-area-inset-top)) + 4px); display: none; z-index: 6; text-align: center; color: #fff; font: 900 11px Arial, sans-serif; letter-spacing: 2px; text-shadow: 0 1px 3px #000; pointer-events: none; }',
    '#jimFire.show { display: block; }',
    '#jimFire .bar { display: flex; gap: 3px; margin-top: 3px; padding: 3px; background: rgba(0,0,0,.55); border: 2px solid rgba(255,255,255,.75); border-radius: 8px; }',
    '#jimFire .bar i { width: 20px; height: 12px; border-radius: 3px; background: rgba(255,255,255,.12); }',
    '#jimFire .bar i.on { background: linear-gradient(#ffd84a, #f05a14); }',
    '#jimFire .bar i.decay { opacity: .55; }',
  ].join('\n');
  document.head.appendChild(st);
  const bar = ui.querySelector('.bar'); const segs = []; for (let i = 0; i < MAX_FIRE; i++) { const s = document.createElement('i'); bar.appendChild(s); segs.push(s); }
  function drawMeter() { segs.forEach((s, i) => { s.classList.toggle('on', i < J.fire); s.classList.toggle('decay', i === J.fire - 1 && J.decayT < 3); }); }

  // ---------- sounds: axe chop + fire crackle loop (audio/sfx/level-2, Game Audio) ----------
  const SFX = 'audio/sfx/level-2/';
  function chopSound() { if (!sfx.on) return; const a = new Audio(SFX + 'axe_chop.mp3'); a.volume = 0.8; a.play().catch(() => {}); }
  let crk = null, crkLoading = false;
  function crackle() {
    const want = !sfx.on || !sfx.ctx ? 0 : J.houseLight.intensity > 10 ? 0.9 : J.fire > 0 ? 0.25 + 0.1 * J.fire : 0;
    if (!crk && want > 0 && !crkLoading) {
      crkLoading = true;
      fetch(SFX + 'fire_crackle_loop.mp3').then((r) => r.arrayBuffer()).then((b) => sfx.ctx.decodeAudioData(b)).then((buf) => {
        const src = sfx.ctx.createBufferSource(), gain = sfx.ctx.createGain(); src.buffer = buf; src.loop = true;
        src.loopStart = 1105 / 44100; src.loopEnd = src.loopStart + 10.0;   // skip the MP3 gap
        gain.gain.value = 0; src.connect(gain).connect(sfx.ctx.destination); src.start(0, src.loopStart); crk = { src, gain };
      }).catch(() => {});
    }
    if (crk) { const d = Math.hypot(hero.x - wx(...PIT), hero.z - wz(...PIT)); crk.gain.gain.value = want * Math.max(0, 1 - d / 45); }
  }
  function place(obj, lx, lz, yaw = 0, y = null) { const p = y == null ? onGround(lx, lz) : W(lx, y, lz); obj.position.copy(p); obj.rotation.set(0, RY + yaw, 0); scene.add(obj); return obj; }
  function porchY(lx, lz) {   // stand on h5's porch deck (ray down onto the house), else the ground
    if (!house.obj) return null;
    const rc = new THREE.Raycaster(W(lx, 3, lz), new THREE.Vector3(0, -1, 0), 0, 4); house.obj.updateMatrixWorld(true);
    const h = rc.intersectObject(house.obj, true).find((x) => x.object.visible && x.point.y < PY + 1.2);
    return h ? h.point.y : null;
  }
  async function load() {
    if (J.loading) return; J.loading = true;
    const g = (f) => loader.loadAsync(BASE + f);
    try {
      const [pit, sign, block, blockAxe, axe, logs, hose, melted, burn, jim, paul, bi, bf, fi, ff] = await Promise.all([
        g('jim_fire_pit_web.glb'), g('no_open_fires_sign_web.glb'), g('chopping_block_web.glb'), g('chopping_block_axe_web.glb'), g('axe_web.glb'), g('split_logs_web.glb'),
        g('coiled_hose_token_web.glb'), g('melted_hose_web.glb'), g('jim_house_burn_stages_web.glb'), g('jim_web.glb'), g('paul_robe_web.glb'),
        g('choppable_birch_intact_web.glb'), g('choppable_birch_felled_web.glb'), g('choppable_fir_intact_web.glb'), g('choppable_fir_felled_web.glb')]);
      J.pit = place(pit.scene, ...PIT); J.stages = ['small', 'medium', 'large', 'roaring'].map((n) => pit.scene.getObjectByName('fire_stage_' + n));
      place(sign.scene, ...SIGN, 0.5);
      J.block = place(block.scene, ...BLOCK, 0.4); J.block.visible = false; J.blockAxe = place(blockAxe.scene, ...BLOCK, 0.4);
      J.axe = axe.scene; J.axe.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      J.logProto = logs.scene.getObjectByName('split_log_01');
      J.hose = place(hose.scene, ...HOSE, 0.3);
      J.melted = melted.scene; J.melted.visible = false; scene.add(J.melted);
      J.burn = place(burn.scene, 0, 0, 0, 0); J.burnStages = {};
      for (const n of ['smoking', 'burning', 'collapsed', 'ash_pile']) { const o = burn.scene.getObjectByName('jim_house_' + n); J.burnStages[n] = o; if (o) o.visible = false; }
      J.burn.visible = false; J.nozzle = burn.scene.getObjectByName('jim_house_ash_pile_brass_nozzle');
      J.jim = jim.scene; scene.add(J.jim); J.jim.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      J.jimMixer = new THREE.AnimationMixer(J.jim); for (const c of jim.animations) J.jimActs[c.name] = J.jimMixer.clipAction(c);
      J.jimPos = JIM_PORCH.slice(); jimAnim('idle'); J.jimYaw = 0;
      J.paul = paul.scene; J.paul.visible = false; scene.add(J.paul); J.paulMixer = new THREE.AnimationMixer(J.paul); for (const c of paul.animations) J.paulActs[c.name] = J.paulMixer.clipAction(c);
      if (J.paulActs.idle) J.paulActs.idle.play();
      const proto = { birch: [bi.scene, bf.scene], fir: [fi.scene, ff.scene] };
      J.trees = TREES.map(([k, lx, lz], i) => {
        const a = proto[k][0].clone(), b = proto[k][1].clone(); const yaw = i * 1.3;
        place(a, lx, lz, yaw); place(b, lx, lz, yaw); b.visible = false;
        const glowMats = [];   // Dec 19: cuttable trees glow green so they are easy to spot
        a.traverse((o) => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; const cl = ms.map((m) => { const c = m.clone(); if (c.emissive) { c.emissive.set(0x1fbf3a); c.emissiveIntensity = 0.45; glowMats.push(c); } return c; }); o.material = Array.isArray(o.material) ? cl : cl[0]; });
        return { k, lx, lz, a, b, hits: 0, down: false, glowMats };
      });
      J.fireLight = new THREE.PointLight(0xff8a30, 0, 22, 1.4); J.fireLight.position.copy(W(PIT[0], 0, PIT[1])); J.fireLight.position.y = groundAt(J.fireLight.position.x, J.fireLight.position.z) + 1.4; scene.add(J.fireLight);
      J.houseLight = { intensity: 0 };   // one real light only (phones): the fire light moves to the house while it burns
      setFire(0); J.loaded = true;
    } catch (e) { console.warn('Jim failed to load', e); J.loading = false; }
  }
  function jimAnim(n) { const a = J.jimActs[n] || J.jimActs.idle; if (!a || J.jimCur === n) return; const b = J.jimActs[J.jimCur]; a.reset().play(); if (b) a.crossFadeFrom(b, 0.25, false); J.jimCur = n; }
  function setFire(n) {
    J.fire = Math.max(0, Math.min(MAX_FIRE, n)); J.peak = Math.max(J.peak, J.fire);
    const k = J.fire <= 0 ? -1 : J.fire <= 2 ? 0 : J.fire === 3 ? 1 : J.fire <= 5 ? 2 : 3;
    J.stages.forEach((o, i) => { if (o) o.visible = i === k; });
    J.fireLight.intensity = J.fire * 9; drawMeter();
  }
  // a small voice queue so Shelly's yell and Jim's answer don't cut each other off
  function queue(key, after = 0.15) { if (J.q.length > 5) J.q.splice(0, 1); J.q.push([key, after]); }
  function stepQueue(dt) { J.qT -= dt; if (J.qT <= 0 && J.q.length) { const [k, a] = J.q.shift(); J.qT = say(k) + a; } }
  function runSeq(steps) { J.seq = steps; J.seqI = 0; J.seqT = 0; }
  function stepSeq(dt) { if (!J.seq) return; J.seqT -= dt; while (J.seq && J.seqT <= 0) { const s = J.seq[J.seqI++]; if (!s) { J.seq = null; break; } J.seqT = s() || 0; } }
  const dHero = (lx, lz) => Math.hypot(hero.x - wx(lx, lz), hero.z - wz(lx, lz));
  function faceTo(lx, lz) { hero.yaw = Math.atan2(wx(lx, lz) - hero.x, wz(lx, lz) - hero.z); }
  function nearTree() { let best = null, bd = 2.6; for (const t of J.trees) if (!t.down) { const d = dHero(t.lx, t.lz); if (d < bd) { bd = d; best = t; } } return best; }
  function nearLog() { let best = null, bd = 1.9; for (const l of J.logs) { const d = Math.hypot(hero.x - l.position.x, hero.z - l.position.z); if (d < bd) { bd = d; best = l; } } return best; }
  function takeAxe() {
    J.hasAxe = true; J.blockAxe.visible = false; J.block.visible = true; say('shelly_cp_threaten');
    const hand = hero.group.getObjectByName('hand_r');
    if (hand) { hand.add(J.axe); J.axe.position.set(0, 0.04, 0.02); J.axe.rotation.set(Math.PI / 2, 0, 0); J.axe.scale.setScalar(1 / Math.max(0.001, hand.getWorldScale(new THREE.Vector3()).x)); }
    J.state = 'play'; J.decayT = DECAY; ui.classList.add('show'); drawMeter();
  }
  function chop(t) {
    faceTo(t.lx, t.lz); if (hero.attack) hero.attack(); chopSound(); shake.add(0.06); t.hits++;
    if (t.hits >= HITS) {   // the tree falls, 2 logs drop
      t.down = true; t.a.visible = false; t.b.visible = true; sfx.crash(0.3); shake.add(0.2); queue('jim_m4_chop_tree');
      for (let i = 0; i < LOGS_PER_TREE; i++) {
        const l = J.logProto.clone(); const a = t.lx + (i ? 1.3 : -0.9), b = t.lz + (i ? 0.8 : 1.2);
        place(l, a, b, i * 1.7); J.logs.push(l);
      }
    }
  }
  function pickLog(l) { J.logs.splice(J.logs.indexOf(l), 1); J.carrying = l; hero.group.attach(l); l.position.set(0, 1.0, 0.42); l.rotation.set(0, Math.PI / 2, 0); sfx.hit(0.3); }
  function throwLog() {
    const l = J.carrying; J.carrying = null; l.removeFromParent(); faceTo(PIT[0], PIT[1]);
    sfx.crash(0.12); J.logsThrown++; J.decayT = DECAY; setFire(J.fire + 1);
    queue(J.yell++ % 2 ? 'shelly_m4_jim_log_02' : 'shelly_m4_jim_log_01');
    const r = J.rageI < RAGE.length ? RAGE[J.rageI] : RAGE[3 + ((J.rageI - RAGE.length) % 2)]; J.rageI++;
    queue(r);
    if (r === 'jim_m4_rage_03') J.jimTarget = JIM_HOSE;   // running for the hose
    if (r === 'jim_m4_rage_05' && !J.gigaDone) { J.gigaDone = true; queue('shelly_m4_jim_gigawatts'); }
    if (J.fire >= MAX_FIRE) burnDown();
  }
  function fireOut() {   // Jim gloats, retry: the yard resets
    J.state = 'out'; ui.classList.remove('show'); J.q.length = 0; J.qT = 0; queue('jim_m4_fire_out');
    runSeq([() => 2.6, () => {
      for (const t of J.trees) { t.down = false; t.hits = 0; t.a.visible = true; t.b.visible = false; }
      for (const l of J.logs) l.removeFromParent(); J.logs.length = 0; if (J.carrying) { J.carrying.removeFromParent(); J.carrying = null; }
      J.rageI = 0; J.yell = 0; J.peak = 0; J.jimTarget = JIM_PORCH; J.tries++; setFire(0); J.state = 'stopped'; ui.classList.remove('show'); return 0;   // Dec 19: stopped until Shelly comes back and presses RETRY
    }]);
  }
  function retry() {
    J.seq = null;
    for (const t of J.trees) { t.down = false; t.hits = 0; t.a.visible = true; t.b.visible = false; }
    for (const l of J.logs) l.removeFromParent(); J.logs.length = 0; if (J.carrying) { J.carrying.removeFromParent(); J.carrying = null; }
    if (J.hasAxe) { J.state = 'play'; J.decayT = DECAY; ui.classList.add('show'); drawMeter(); } else J.state = 'axe';
    J.leftAway = false;
  }
  function stage(n) { for (const k in J.burnStages) if (J.burnStages[k]) J.burnStages[k].visible = k === n; }
  function burnDown() {   // max fire: it jumps to the porch and the house burns to the ground
    J.state = 'burn'; J.locked = true; ui.classList.remove('show');
    const cam = (c, l) => { J.cam = [...W(...c).toArray(), ...W(...l).toArray()]; };
    runSeq([
      () => { cam([-6, 4.5, 25], [0, 2.6, 3]); return 0.3; },
      () => { if (J.q.length || J.qT > 0) { J.seqI--; return 0.3; } return 0.4; },   // let Shelly and Jim finish shouting first
      () => { J.burn.visible = true; stage('smoking'); if (house.obj) house.obj.visible = false; if (ctx.onHouseBurned) ctx.onHouseBurned(); J.hose.visible = false; J.jimTarget = JIM_LAWN; J.houseLight.intensity = 25; sfx.crash(0.4); return say('jim_m4_porch_catches') + 0.2; },
      () => say('shelly_m4_jim_porch') + 0.2,
      () => { stage('burning'); J.houseLight.intensity = 90; shake.add(0.25); sfx.crash(0.6); return say('jim_m4_house_burns') + 0.2; },
      () => say('shelly_m4_jim_electrical') + 1.0,
      () => { stage('collapsed'); J.houseLight.intensity = 45; shake.add(0.5); sfx.crash(1); return 2.4; },
      () => { stage('ash_pile'); J.houseLight.intensity = 8; holdMelted(); return 1.6; },   // long pause
      () => say('jim_m4_ashes') + 0.2,
      () => say('shelly_m4_jim_no_association') + 0.2,
      () => say('jim_m4_starting_one') + 0.3,
      () => { J.cam = null; J.locked = false; J.state = 'dig'; if (ctx.toast) ctx.toast('DIG IN THE ASHES FOR THE BRASS NOZZLE', 3000); return 0; },
    ]);
  }
  function holdMelted() { const hand = J.jim.getObjectByName('hand_r'); J.melted.visible = true; if (hand) { hand.add(J.melted); J.melted.position.set(0, 0, 0); J.melted.scale.setScalar(0.6 / Math.max(0.001, hand.getWorldScale(new THREE.Vector3()).x)); } }
  function dig() {   // brass doesn't burn
    if (J.nozzle) J.nozzle.visible = false; J.hasToken = true; J.state = 'done'; faceTo(...DIG); sfx.hit(0.4);
    const dur = say('shelly_cp_my_day'); ctx.onToken('jim');
    if (ctx.toast) ctx.toast('BRASS NOZZLE TOKEN!  JIM\'S TOKEN COLLECTED', 3200);
    runSeq([() => dur + 0.5, () => {   // Paul at the tree line, lit by the fire, then gone
      J.paul.visible = true; place(J.paul, ...PAUL, 0); J.paul.rotation.y = Math.atan2(wx(...PIT) - J.paul.position.x, wz(...PIT) - J.paul.position.z);
      return say('paul_m4_jim_silhouette') + 0.6;
    }, () => { J.paulLeave = 2.2; const w = J.paulActs.walk; if (w) { w.reset().play(); if (J.paulActs.idle) w.crossFadeFrom(J.paulActs.idle, 0.3, false); } return 2.2; },
       () => { J.paul.visible = false; J.paulLeave = 0; return 0; }]);
  }
  // ---------- Dec 19: Four Hands yells from afar while Jim's fire mini-game runs; Jim pauses and looks toward the sound ----------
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
  const YELL_DIR = ctx.fourHands ? [ctx.fourHands[0], ctx.fourHands[2]] : null;   // world x/z of Four Hands' cabin
  function jimLookAt(wxz) { if (!wxz) return; J.jimYaw = Math.atan2(wxz[0] - wx(J.jimPos[0], J.jimPos[1]), wxz[1] - wz(J.jimPos[0], J.jimPos[1])) - RY; }
  function stepYells(dt) {
    if (J.state !== 'play') { if (J.lookT > 0) J.lookT = 0; return; }
    J.yellT = (J.yellT || 0) + dt;
    if (J.lookT > 0) { J.lookT -= dt; J.jimTarget = null; jimAnim('idle'); jimLookAt(YELL_DIR); if (J.lookT <= 0) J.yellPause = false; return; }
    const n = J.yellsDone || 0;
    if (n === 0 && J.yellT > 9) yell(1);
    else if (n === 1 && J.yellT > 24) yell(2);
  }
  function yell(n) {
    J.yellsDone = n; J.lookT = n === 2 ? 7.5 : 3.0; J.yellPause = true;
    if (n === 1) l2Voice('fourhands_m4_jim_01', 'Four Hands (distant)', 'FUCK YOU, JIM!', 0.55);
    else {
      l2Voice('fourhands_m4_jim_02', 'Four Hands (distant)', "JIM'S A FUCKIN' QUEER!", 0.55);
      setTimeout(() => { if (J.state === 'play' || J.state === 'stopped') { const d = l2Voice('jim_m4_honey_badger', 'Jim', "You hear that? That damn honey badger's out there talking shit again. Did you hear anything?"); setTimeout(() => l2Voice('shelly_m4_jim_nothing', 'Shelly', "Nope. Didn't hear a thing."), (d + 0.3) * 1000); } }, 2600);
    }
  }
  function step(dt) {
    const d = Math.hypot(hero.x - PX, hero.z - PZ);
    if (!J.loaded) { if (d < LOAD_R && ctx.allowed()) load(); return; }
    const near = d < 90;
    if (near) { J.jimMixer.update(dt); if (J.paul.visible) J.paulMixer.update(dt); }
    stepQueue(dt); stepSeq(dt);
    // Jim walks around gently during his mini game (and hurries to hose/lawn on fire/burn)
    if ((J.state === 'play' || J.state === 'axe') && !J.jimTarget && !J.yellPause && !(J.lookT > 0)) {
      J.paceT -= dt;
      if (J.paceT <= 0) {
        J.paceI = (J.paceI + 1) % JIM_PACE.length;
        J.jimTarget = JIM_PACE[J.paceI];
        J.paceT = 1.6 + Math.random() * 1.4;
      }
    }
    const tgt = J.jimTarget;
    if (tgt) {
      const dx = tgt[0] - J.jimPos[0], dz = tgt[1] - J.jimPos[1], l = Math.hypot(dx, dz);
      if (l < 0.1) { J.jimTarget = null; jimAnim('idle'); }
      else {
        const paceSpeed = J.state === 'burn' ? 3.2 : (J.state === 'play' || J.state === 'axe') ? 1.25 : 2.2;
        const v = paceSpeed * dt;
        J.jimPos[0] += dx / l * Math.min(v, l); J.jimPos[1] += dz / l * Math.min(v, l);
        const wantYaw = Math.atan2(dx, dz);
        let dyaw = wantYaw - (J.jimYaw || 0);
        while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
        J.jimYaw = (J.jimYaw || 0) + dyaw * Math.min(1, 6 * dt);
        jimAnim(J.state === 'burn' ? 'run' : 'walk');
      }
    } else if (!(J.lookT > 0)) {
      J.jimYaw = Math.atan2(PIT[0] - J.jimPos[0], PIT[1] - J.jimPos[1]);
    }
    const py = porchY(J.jimPos[0], J.jimPos[1]);
    J.jim.position.set(wx(...J.jimPos), house.obj && house.obj.visible && py != null ? Math.max(py, groundAt(wx(...J.jimPos), wz(...J.jimPos))) : groundAt(wx(...J.jimPos), wz(...J.jimPos)), wz(...J.jimPos));
    J.jim.rotation.y = RY + J.jimYaw;
    if (J.paulLeave > 0) { J.paulLeave -= dt; const yaw = J.paul.rotation.y + Math.PI; J.paul.position.x += Math.sin(yaw) * 1.1 * dt; J.paul.position.z += Math.cos(yaw) * 1.1 * dt; J.paul.rotation.y = yaw - Math.PI; }
    if (J.state === 'far' && ctx.mode() === 'foot' && !ctx.busy() && (dHero(...PIT) < INTRO_R || dHero(...BLOCK) < INTRO_R)) { J.state = 'intro'; queue('jim_m4_intro'); runSeq([() => 3.4, () => { J.state = 'axe'; return 0; }]); }
    if (J.state === 'play' && ctx.mode() === 'foot' && Math.hypot(hero.x - PX, hero.z - PZ) > LEAVE_R) {   // ran away: stop cleanly, no auto-restart
      J.state = 'stopped'; ui.classList.remove('show'); for (const l of J.logs) l.removeFromParent(); J.logs.length = 0; if (J.carrying) { J.carrying.removeFromParent(); J.carrying = null; } setFire(0);
    }
    glowT += dt;
    for (const t of J.trees) if (t.glowMats) { const on = !t.down && (J.state === 'play' || J.state === 'axe'); for (const m of t.glowMats) m.emissiveIntensity = on ? 0.75 + 0.3 * Math.sin(glowT * 3) : 0; }
    stepYells(dt);
    if (J.state === 'play') {
      if (J.fire > 0) { J.decayT -= dt; if (J.decayT <= 0) { J.decayT = DECAY; setFire(J.fire - 1); if (J.fire === 0) fireOut(); } }
      if (J.fire > 0) drawMeter();
    }
    if (J.houseLight.intensity > 0 && (J.state === 'burn' || J.state === 'dig' || J.state === 'done')) { J.fireLight.position.copy(W(0, 4, 6)); J.fireLight.distance = 45; J.fireLight.intensity = J.houseLight.intensity * (0.9 + Math.random() * 0.2); }
    else if (J.fireLight && J.fire > 0) J.fireLight.intensity = J.fire * 9 * (0.85 + Math.random() * 0.3);
    crackle();
  }
  const api = {
    step,
    locked: () => J.locked,
    camShot: () => J.cam,
    actionLabel() {
      if (!J.loaded || ctx.mode() !== 'foot') return '';
      if (J.state === 'axe' && dHero(...BLOCK) < 2.3) return 'TAKE AXE';
      if (J.state === 'stopped' && (dHero(...PIT) < 6 || dHero(...BLOCK) < 4)) return 'RETRY';
      if (J.state === 'play') {
        if (J.carrying) return dHero(...PIT) < 3.0 ? 'THROW LOG' : '';
        if (nearLog()) return 'PICK UP LOG';
        if (nearTree()) return 'CHOP';
      }
      if (J.state === 'dig' && (dHero(...DIG) < 5.0 || Math.hypot(hero.x - PX, hero.z - PZ) < 7.0)) return 'DIG';   // Dec 19: reachable from the ashes even if the old walls still block   // the dig spot sits in the ashes, just inside the old house footprint
      return '';
    },
    action() {
      const l = this.actionLabel(); if (!l) return false;
      if (l === 'RETRY') retry(); else if (l === 'TAKE AXE') takeAxe(); else if (l === 'CHOP') chop(nearTree()); else if (l === 'PICK UP LOG') pickLog(nearLog()); else if (l === 'THROW LOG') throwLog(); else if (l === 'DIG') dig();
      return true;
    },
    debug: {
      state: () => ({ state: J.state, loaded: J.loaded, fire: J.fire, peak: J.peak, decayT: +J.decayT.toFixed(1), thrown: J.logsThrown, rageI: J.rageI, hasAxe: J.hasAxe, carrying: !!J.carrying,
        trees: J.trees.map((t) => (t.down ? 'down' : t.hits)), logs: J.logs.length, locked: J.locked, hasToken: J.hasToken, tries: J.tries,
        burn: J.burnStages ? Object.keys(J.burnStages).filter((k) => J.burnStages[k] && J.burnStages[k].visible && J.burn.visible) : [], houseVisible: house.obj ? house.obj.visible : null,
        nozzle: J.nozzle ? J.nozzle.visible : null, jim: J.jimPos && J.jimPos.map((v) => +v.toFixed(2)), melted: J.melted ? J.melted.visible : null, paul: J.paul ? J.paul.visible : null, meter: ui.classList.contains('show') }),
      w: (lx, lz) => [wx(lx, lz), wz(lx, lz)],
      spots: { PIT, BLOCK, DIG, TREES: TREES.map((t) => [t[1], t[2]]) },
      fire: (n) => setFire(n), crackle: () => !!crk,
      act: () => { const l = api.actionLabel(); if (l) api.action(); return l; }, label: () => api.actionLabel(),
      logs: () => J.logs.map((l) => [+l.position.x.toFixed(2), +l.position.z.toFixed(2), +Math.hypot(hero.x - l.position.x, hero.z - l.position.z).toFixed(2)]),
    },
  };
  return api;
}
