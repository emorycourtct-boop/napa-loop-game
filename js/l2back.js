import * as THREE from 'three';
import { enhanceWorldMaterials } from './pbr.js';
import { playCutscene, cutsceneState } from './cutscene.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { makeBox } from './collision.js';
import { chaosTune } from './replay.js';

// Level 2 back half + Dec 19 extras (missions.md Mission 2 step 4, Mission 3 steps 2, 14-27; level2_part2_layout.json).
// Lazy-loads Bill's basement, the Taj Ma"Paul" interior, the Supercharger and the moose leg only when needed,
// so the initial Level 2 download stays the same.
export function createBackHalf(ctx) {
  const { scene, loader, BASE, hero, say, sfx, toast, story, groundAt } = ctx;
  const BILL_POS = [130.82, -63.32, 2415.12], BILL_ROT = -1.1664;
  let TAJ_OFF = new THREE.Vector3(0, 400, 0);   // the Taj interior is its own scene at its own origin (layout how_to_load); parked high above the middle of the map
  let tajBoxes = null;   // the Taj interior is its own scene at its own origin (layout how_to_load)

  // ---------- manifest-safe voice helper: plays audio/voice/level-2/<key>.mp3 only when the manifest lists it, always shows the subtitle ----------
  let manifestP = null;
  function voice(key, speaker, text) {
    const el = document.getElementById('subtitle');
    const dur = Math.max(2.0, text.split(' ').length * 0.38 + 0.8);
    if (el) { el.innerHTML = '<b>' + speaker + ':</b> ' + text; el.dataset.key = key; el.classList.add('show'); clearTimeout(voice.t); voice.t = setTimeout(() => { if (el.dataset.key === key) el.classList.remove('show'); }, dur * 1000); }
    if (!manifestP) manifestP = fetch(new URL('../audio/voice/manifest.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    manifestP.then((m) => {
      const list = Array.isArray(m) ? m : (m && m.files) || [];
      if (!list.some((x) => String(typeof x === 'string' ? x : x && x.file).endsWith('/' + key + '.mp3'))) return;
      if (sfx && sfx.on === false) return;
      const hit = list.find((x) => String(typeof x === 'string' ? x : x && x.file).endsWith('/' + key + '.mp3')); const rel = typeof hit === 'string' ? hit : hit.file;
      if (voice.el) { try { voice.el.pause(); voice.el.currentTime = 0; } catch (_) {} }
      const a = new Audio(new URL('../' + String(rel).replace(/^web\//, ''), import.meta.url)); voice.el = a; a.play().catch(() => {});
    });
    return dur;
  }
  const cache = {};
  const load = (f) => (cache[f] ||= loader.loadAsync(BASE + f));
  let savedBoxes = null;
  function boxesOff() { if (savedBoxes || !ctx.world) return; savedBoxes = ctx.world.boxes; ctx.world.boxes = savedBoxes.filter((b) => Math.hypot(b.x - BILL_POS[0], b.z - BILL_POS[2]) > 16); }
  function boxesOn() { if (savedBoxes && ctx.world) { ctx.world.boxes = savedBoxes; savedBoxes = null; } }
  const d2 = (x, z) => Math.hypot(hero.x - x, hero.z - z);
  const btn = (id, css) => { const b = document.createElement('button'); b.id = id; b.style.cssText = css; document.body.appendChild(b); return b; };

  // =====================================================================
  // Four Hands & Alicia topic picker (Mission 2 step 4)
  // =====================================================================
  const topic = { open: false, done: false, wrong: 0, picks: [] };
  const topicUI = document.createElement('div'); topicUI.id = 'topicPicker';
  topicUI.style.cssText = 'position:fixed;left:50%;top:calc(max(8px, env(safe-area-inset-top)) + 360px);transform:translateX(-50%);z-index:16;display:none;flex-direction:column;gap:6px;width:78vw;max-width:320px;padding:10px;border-radius:14px;background:rgba(10,14,20,.84);color:#fff;font:700 14px system-ui';
  topicUI.innerHTML = '<div style="text-align:center;margin-bottom:2px">Pick a topic</div>';
  const TOPICS = [
    ['sunset', 'The sunset', 'fourhands_m3_wrong_sunset', 'FOUR HANDS', 'Yeah, real nice sunset. Shut up, Shelly.'],
    ['degree', "Four Hands' masters degree", 'fourhands_m3_wrong_degree', 'FOUR HANDS', 'Damn right. Masters degree!'],
    ['engaged', 'Your 14-year engagement', 'alicia_m3_wrong_engaged', 'ALICIA', "We're not doing that today, Shelly."],
    ['peptides', 'Peptides', null],
  ];
  for (const [id, label] of TOPICS) {
    const b = document.createElement('button'); b.textContent = label; b.dataset.topic = id;
    b.style.cssText = 'padding:9px 10px;border-radius:10px;border:2px solid #f2c14e;background:#243044;color:#fff;font:700 14px system-ui';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); pickTopic(id); });
    topicUI.appendChild(b);
  }
  document.body.appendChild(topicUI);
  function pickTopic(id) {
    if (!topic.open) return false;
    topic.picks.push(id);
    const t = TOPICS.find((x) => x[0] === id);
    if (id === 'peptides') { topic.open = false; topic.done = true; topicUI.style.display = 'none'; ctx.startPeptidesTalk(); return true; }
    topic.wrong++;
    if (t[2] === 'fourhands_m3_wrong_sunset' || t[2] === 'fourhands_m3_wrong_degree' || t[2] === 'alicia_m3_wrong_engaged') {
      // registered lines play through say(); otherwise the manifest-safe helper
      if (ctx.hasLine(t[2])) say(t[2]); else voice(t[2], t[3], t[4]);
    }
    return true;
  }
  function stepTopic() {
    if (topic.done || story.stage !== 'talk' || ctx.mode() !== 'foot') { if (topic.open && story.stage !== 'talk') { topic.open = false; topicUI.style.display = 'none'; } return; }
    if (ctx.simT() <= (story.talkReadyAt || 0)) return;
    const fh = ctx.fourHands(), al = ctx.alicia();
    const d = Math.min(d2(fh.x, fh.z), al && al.group ? d2(al.x, al.z) : 1e9);
    if (!topic.open && d < 6) { topic.open = true; topicUI.style.display = 'flex'; }
  }

  // =====================================================================
  // Moose leg weapon (Mission 2 step 2, Dec 19)
  // =====================================================================
  const leg = { obj: null, dropped: false, held: false, swingT: 0, uses: 0, broken: false, breakT: 0 };
  function dropMooseLeg() {
    if (leg.dropped) return; leg.dropped = true;
    load('moose_leg_weapon_web.glb').then((g) => {
      const m = ctx.moose; const o = g.scene; o.traverse((x) => { if (/LOD[1-9]/.test(x.name)) x.visible = false; });
      o.position.set(m.x + 0.9, groundAt(m.x + 0.9, m.z + 0.5) + 0.15, m.z + 0.5); o.rotation.set(0, 0.8, Math.PI / 2);
      scene.add(o); leg.obj = o;
    }).catch((e) => console.warn('moose leg failed', e));
  }
  const moose3 = () => ctx.moose();
  const legNear = () => leg.obj && !leg.held && !leg.broken && ctx.mode() === 'foot' && Math.hypot(hero.x - leg.obj.position.x, hero.z - leg.obj.position.z) < 2.2;
  function takeLeg() {
    leg.held = true; leg.obj.rotation.set(0, 0, 0);
    const hand = hero.group.getObjectByName('hand_r');
    if (hand) { hand.add(leg.obj); leg.obj.position.set(0, 0, 0); leg.obj.rotation.set(Math.PI / 2, 0, 0); leg.obj.scale.setScalar(1 / Math.max(0.001, hand.getWorldScale(new THREE.Vector3()).x)); }
    else { hero.group.add(leg.obj); leg.obj.position.set(0.35, 1.0, 0.3); }
    say('shelly_cp_backpack'); toast('MOOSE LEG!  ATTACK swings it', 2200);
  }
  function breakLeg() {   // Dec 20: the moose leg breaks after 2 attack swings
    leg.broken = true; leg.held = false; leg.breakT = 0;
    if (leg.obj) { leg.obj.removeFromParent(); leg.obj.visible = false; }
    toast('MOOSE LEG BROKE!', 1800); sfx.crash(0.4);
  }
  function swingLeg() {   // Dec 20: breaks after the 2nd swing
    if (leg.broken || !leg.obj) return;
    leg.swingT = 0.3; leg.restX = leg.obj.rotation.x;
    leg.uses++; if (leg.uses >= 2) leg.breakT = 0.32;   // break right after the 2nd swing finishes
    let hit = false;
    for (const e of (typeof ctx.enemies === 'function' ? ctx.enemies() : ctx.enemies)) {   // level2 passes the enemies array (GGC-53: calling it as a function threw and froze the game)
      if (!e.group || e.state === 'dead') continue;
      const dx = e.x - hero.x, dz = e.z - hero.z, d = Math.hypot(dx, dz);
      if (d < 3.0) { ctx.hitEnemy(e, dx / (d || 1), dz / (d || 1)); hit = true; }
    }
    if (hit) sfx.hit(0.8);
  }

  // =====================================================================
  // Bill's cabin interior + basement (Mission 3 step 14: only the Supercharger and Paul's key; George + dogs are outside, see GR)
  // =====================================================================
  const B = { state: 'out', interior: null, basement: null, loading: false, hatchOpen: false, keyTaken: false, outside: null };
  const bc = Math.cos(BILL_ROT), bs = Math.sin(BILL_ROT);
  let bOff = null;   // [x, y, z, rot] of Bill's interior (from the adopted cutscene interior if present)
  function bt() {
    if (bOff) return bOff;
    bOff = [...BILL_POS, BILL_ROT];
    const m = B.interior || adoptedInterior();
    if (m) { m.updateMatrixWorld(true); const p = m.getWorldPosition(new THREE.Vector3()); const e = m.matrixWorld.elements; bOff = [p.x, p.y, p.z, Math.atan2(e[8], e[10])]; }
    return bOff;
  }
  const bW = (lx, ly, lz) => { const [ox, oy, oz, r] = bt(); const c = Math.cos(r), sn = Math.sin(r); return new THREE.Vector3(ox + c * lx + sn * lz, oy + ly, oz - sn * lx + c * lz); };
  const bL = (x, z) => { const [ox, , oz, r] = bt(); const c = Math.cos(r), sn = Math.sin(r); const dx = x - ox, dz = z - oz; return [c * dx - sn * dz, sn * dx + c * dz]; };
  // Dec 20 interior v4 (layout bill_cabin.interior_v4): hatch moved to the left wall below the fridge, basement shaft realigned under it
  const BILL_ENTRY = [-1.15, 0.6, -2.31], HATCH = [-2.65, 0.05], BASE_ENTRY = [-2.65, -2.5, -0.3], SC_SPOT = [0.15, -2.5, -0.8], KEY_SPOT = [0.15, -0.88, -0.8];
  const billDoor = () => ctx.billDoor();
  // Dec 20 interior v4: solid boxes read off bill_cabin_interior_col (local glTF x0, x1, z0, z1). Outer walls are handled by the room clamp.
  const BILL_COL_GROUND = [
    [-3.51, -2.83, -1.95, -1.25],   // fridge
    [-3.45, -2.95, 1.65, 2.15],     // TV
    [-2.20, -1.30, 1.65, 2.45],     // table
    [-0.05, 1.25, -2.92, -2.28],    // kitchen range
    [0.30, 1.25, 0.70, 1.90],       // fireplace
    [1.21, 1.29, -0.95, -0.75],     // centre partition
    [1.21, 1.29, 0.10, 2.91],       // centre partition (bedroom side)
    [1.35, 1.81, 0.80, 1.85],       // loft ladder
    [1.81, 1.89, -2.91, -2.55],     // bathroom wall
    [1.81, 1.89, -1.80, -1.45],     // bathroom wall
    [1.25, 3.51, -1.00, -0.90],     // bedroom / closet wall
    [1.85, 3.51, -1.50, -1.41],     // bathroom / closet wall
    [2.70, 2.80, -1.45, -0.95],     // closet
    [2.44, 2.86, -2.85, -2.13],     // bathroom fixtures
    [2.60, 3.50, -2.90, -2.00],     // shower
    [2.51, 3.48, 1.01, 2.88],       // bed
    [2.06, 2.46, 2.46, 2.86],       // bedside table
  ];
  const BILL_COL_LOFT = [
    [-3.25, -1.35, -0.12, 0.78],    // loft_bed_01
    [2.15, 3.40, -0.78, 0.12],      // loft_bed_02
    [-1.85, -1.65, -0.57, -0.15],   // loft_nightstand
  ];
  const LADDER_B = [1.58, 2.20], LADDER_T = [1.58, 0.45], LOFT_LAND = [1.58, -0.10], LOFT_Y = 3.02;
  let billCols = null, billColsFor = null;
  function setBillCols(which) {
    if (!ctx.world) return;
    if (billColsFor === which) return;
    if (billCols) { ctx.world.boxes = ctx.world.boxes.filter((b) => !b.billInt); billCols = null; }
    billColsFor = which;
    if (!which) return;
    const list = which === 'loft' ? BILL_COL_LOFT : BILL_COL_GROUND; const t0 = bt();
    billCols = list.map(([x0, x1, z0, z1]) => { const w = bW((x0 + x1) / 2, 0, (z0 + z1) / 2); const b = makeBox(w.x, w.z, (x1 - x0) / 2, (z1 - z0) / 2, t0[3], 'house'); b.billInt = true; return b; });
    ctx.world.boxes.push(...billCols);
  }
  // ladder climb animation (ground <-> loft)
  const climb = { on: false, t: 0, dur: 1.3, up: true };
  const billOpenable = () => !!story.busCrashDone && (story.hasBasementKey || (ctx.boss() && ctx.boss().keyTaken));
  function adoptedInterior() { const r = ctx.busResult(); const ci = r && r.adopted && r.adopted.cabin_interior; return ci ? (ci.model || ci.object) : null; }
  async function enterBill() {
    if (B.loading) return; B.loading = true;
    try {
      let m = adoptedInterior();
      if (!m) { const g = await load('bill_cabin_interior_web.glb'); m = g.scene; scene.add(placeAt(m, BILL_POS, BILL_ROT)); }
      B.interior = m; m.visible = true;
      applyLoftEndState(m);
      for (const n of ['dishes_01_broken', 'kitchen_table_broken', 'lamp_01_broken', 'tv_broken']) { const o = m.getObjectByName(n); if (o) o.visible = false; }
      const col = m.getObjectByName('bill_cabin_interior_col'); if (col) col.visible = false;
      B.state = 'inside'; B.loft = false; boxesOff(); setBillCols('ground');
      const p = bW(...BILL_ENTRY); hero.place(p.x, p.z, bt()[3] + Math.PI); ctx.setCamYaw(bt()[3] + Math.PI); ctx.camReset();
      toast('BILL\'S CABIN', 1200);
    } catch (e) { console.warn('bill interior failed', e); }
    B.loading = false;
  }
  const placeAt = (o, p, r) => { o.position.set(p[0], p[1], p[2]); o.rotation.y = r; return o; };
  function exitBill() {
    B.state = 'out'; B.loft = false; setBillCols(null); boxesOn(); const d = billDoor();
    if (d) { hero.place(d.x, d.z, bt()[3]); ctx.setCamYaw(bt()[3]); ctx.camReset(); }
    if (B.keyTaken && !story.leftBillWithKey) { story.leftBillWithKey = true; }
  }
  async function enterBasement() {
    if (B.loading) return; B.loading = true;
    try {
      if (!B.basement) {
        const [g, sc, key] = await Promise.all([load('bill_cabin_basement_web.glb'), load('supercharger_web.glb'), load('house_key_web.glb')]);
        const m = g.scene; enhanceWorldMaterials(m, { forceKind: 'concrete' }); const t0 = bt(); scene.add(placeAt(m, [t0[0], t0[1], t0[2]], t0[3])); B.basement = m;
        const col = m.getObjectByName('bill_cabin_basement_col'); if (col) col.visible = false;
        for (const n of ['jar_shelf_01_broken']) { const o = m.getObjectByName(n); if (o) o.visible = false; }
        const s = sc.scene; const sp = bW(...SC_SPOT); s.position.copy(sp); s.rotation.y = bt()[3]; scene.add(s); B.sc = s;
        const k = key.scene; k.position.copy(bW(...KEY_SPOT)); k.rotation.y = bt()[3]; k.scale.setScalar(1.6); scene.add(k); B.key = k;
        // Warm overhead interior PointLight parented to B.basement (toggles automatically with B.basement.visible)
        const bl = new THREE.PointLight(0xffe8c2, 5.5, 11, 1.4);
        bl.name = 'bill_basement_light'; bl.position.set(-0.4, -0.35, 0.0); m.add(bl);
        // GGC-79: no George / leash / dogs down here. They only appear outside at george_spawn (GR).
      }
      B.basement.visible = true; if (B.sc) B.sc.visible = true; if (B.key) B.key.visible = !B.keyTaken;
      if (B.interior) B.interior.visible = false;
      B.state = 'basement'; setBillCols(null);
      const p = bW(...BASE_ENTRY); hero.place(p.x, p.z, bt()[3] + Math.PI); ctx.setCamYaw(bt()[3]); ctx.camReset();
    } catch (e) { console.warn('basement failed', e); }
    B.loading = false;
  }
  function leaveBasement() {
    B.state = 'inside'; setBillCols('ground'); if (B.basement) B.basement.visible = false; if (B.sc) B.sc.visible = false; if (B.key) B.key.visible = false;
    if (B.interior) B.interior.visible = true;
    const p = bW(HATCH[0], 0.6, HATCH[1] - 1.0); hero.place(p.x, p.z, bt()[3]); ctx.setCamYaw(bt()[3] + Math.PI); ctx.camReset();
  }
  function openHatch() {
    B.hatchOpen = true;
    const h = B.interior && B.interior.getObjectByName('basement_hatch_hinge'); if (h) h.rotation.x += 100 * Math.PI / 180;
    const pl = B.interior && B.interior.getObjectByName('basement_hatch_padlock'); if (pl) pl.visible = false;
    sfx.crash(0.2);
  }
  function takePaulKey() { B.keyTaken = true; if (B.key) B.key.visible = false; story.hasPaulKey = true; story.objectiveId = 'return_to_taj_with_key'; ctx.setObjective(OBJ_TAJ_KEY); say('shelly_cp_backpack'); toast("PAUL'S FRONT DOOR KEY!", 2400); }
  function punchDogs() {
    if (GR.fight) { punchGeorgeBoss(); return; }
    return false;   // GGC-79: the basement dog fight is gone; only the outdoor GR fight uses punches
  }

  // =====================================================================
  // Taj Ma"Paul" interior (Mission 3 steps 21-27)
  // =====================================================================
  const T = { state: 'none', obj: null, loading: false, showered: false, fell: false, paul: null, paulStage: 0, portalOpen: false, complete: false, seq: null };
  const tW = (lx, ly, lz) => new THREE.Vector3(TAJ_OFF.x + lx, TAJ_OFF.y + ly, TAJ_OFF.z + lz);
  const tL = (x, z) => [x - TAJ_OFF.x, z - TAJ_OFF.z];
  const MK = { entry: [0, 0, -2.2], exit: [0, 0, -0.15], kitchen: [4.6, 0, -6], hearth: [-2.2, 0, -11], portal: [-2.2, 0.9, -12.35], canyon: [2.5, 0, -12.8],
    loftB: [1.9, 0, -5], loftT: [1.9, 2.9, -0.6], shower: [3.26, 3.04, -1.9], baseT: [1.9, 0, -0.55], baseB: [1.9, -2.7, -5.1], baseC: [2, -2.7, -6.5], emerge: [0.8, 0, -0.6], fall: [1.4, 0, -5.6] };
  async function enterTaj() {
    if (ctx.stopMusic) ctx.stopMusic();
    if (T.loading || T.obj) { if (T.obj) placeTaj(); return; }
    T.loading = true;
    try {
      if (ctx.world) { const b = ctx.world.bounds; TAJ_OFF = new THREE.Vector3((b.minX + b.maxX) / 2, 400, (b.minZ + b.maxZ) / 2); if (!tajBoxes) { tajBoxes = ctx.world.boxes; ctx.world.boxes = []; } }
      const g = await load('taj_ma_paul_interior_web.glb'); const m = g.scene; enhanceWorldMaterials(m, { forceKind: 'wood' }); m.position.copy(TAJ_OFF); scene.add(m); T.obj = m;
      for (const n of ['taj_ma_paul_interior_col', 'exit_portal_trigger', 'hallway_end_reveal_trigger', 'exit_void', 'canyon_door_left_col', 'canyon_door_right_col']) { const o = m.getObjectByName(n); if (o) o.visible = false; }
      T.doorL = m.getObjectByName('canyon_door_left_hinge'); T.doorR = m.getObjectByName('canyon_door_right_hinge');
      T.doorL0 = T.doorL ? T.doorL.rotation.y : 0; T.doorR0 = T.doorR ? T.doorR.rotation.y : 0; T.doorsOpen = false; T.doorK = 0;
      const pg = await load('paul_lod1_web.glb').catch(() => null);
      if (pg) {
        T.paul = pg.scene;
        T.paul.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) {
            if (m.normalScale) m.normalScale.set(0.35, 0.35);
            for (const tk of ['map', 'normalMap', 'roughnessMap']) {
              if (m[tk]) { m[tk].wrapS = THREE.ClampToEdgeWrapping; m[tk].wrapT = THREE.ClampToEdgeWrapping; m[tk].needsUpdate = true; }
            }
          }
        });
        T.paul.visible = false; scene.add(T.paul);
        T.paulMix = new THREE.AnimationMixer(T.paul);
        const pi = pg.animations.find((a) => /idle/i.test(a.name)); if (pi) T.paulMix.clipAction(pi).play();
        T.paulWalk = pg.animations.find((a) => /walk/i.test(a.name));
      }
      // portal glow in the fireplace (hidden until Paul opens it)
      T.portalFx = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), new THREE.MeshBasicMaterial({ color: 0x66e0ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
      T.portalFx.position.copy(tW(...MK.portal)); T.portalFx.visible = false; scene.add(T.portalFx);
      placeTaj();
    } catch (e) { console.warn('taj interior failed', e); }
    T.loading = false;
  }
  let lastTajObj = '';
  function updateTajObjective(force) {
    if (T.state !== 'in' || T.revealPlaying || T.complete) return;
    const n = tokenCount();
    let txt = '';
    if (!T.showered) {
      txt = (T.doorsOpen || T.explored || T.hintDone)
        ? 'Head upstairs to the loft and take a shower'
        : "Explore Uncle Paul's house — check the back doors";
    } else if (n < 5) {
      txt = "Find all 5 tokens (" + n + "/5) to open Paul's fireplace portal";
    } else if (!T.portalOpen) {
      txt = 'Talk to Uncle Paul by the fireplace to open the portal';
    } else {
      txt = 'Walk into the glowing fireplace portal';
    }
    if (force || txt !== lastTajObj) { lastTajObj = txt; ctx.setObjective(txt); }
  }
  function placeTaj() {
    if (ctx.stopMusic) ctx.stopMusic();
    T.state = 'in'; T.outside = { x: hero.x, z: hero.z, yaw: hero.yaw };
    if (ctx.takeOffScuba) ctx.takeOffScuba();
    const p = tW(...MK.entry); hero.place(p.x, p.z, Math.PI); ctx.setCamYaw(Math.PI); ctx.camReset();   // interior_entry, facing -Z into the great room
    story.stage = 'tajInterior';
    T.hintT = 0; T.callT = 0.8; T.explored = false; T.outT = 0;
    startWater();
    updateTajObjective(true);
  }
  function stepShowerHint(dt) {   // Dec 19 (Lenny): hint to head upstairs, once, after exploring Coos Canyon
    T.hintT = (T.hintT || 0) + dt;
    if (T.state === 'in' && T.callT != null && T.callT > 0) { T.callT -= dt; if (T.callT <= 0) { T.callT = null; T.callDone = true; voice('shelly_m4_paul_call', 'Shelly', 'Paul?! You home, Paul?!'); } }
    stepWater(dt);
    if (T.hintDone || T.state !== 'in' || T.showered) return;
    // hint comes after exploring Coos Canyon: stepped out past the open doors, or a few seconds after opening them
    if (!T.explored) return;
    const gy = hero.groundY - TAJ_OFF.y;
    if (T.hintT > 2.5 && gy < 1.5) {
      T.hintDone = true; voice('shelly_m4_need_shower', 'Shelly', "Being at Bill's cabin that long, I could really use a shower.");
    }
  }
  function exitTaj() {
    stopWater();
    T.state = 'outside'; if (tajBoxes && ctx.world) { ctx.world.boxes = tajBoxes; tajBoxes = null; }
    const fd = ctx.tajMarker('front_door_interact') || ctx.tajMarker('chase_end_stairs_bottom');
    if (fd) { hero.place(fd.x, fd.z, (fd.yaw || 0) + Math.PI); ctx.setCamYaw(fd.yaw || 0); ctx.camReset(); }   // just outside the front door, so OPEN DOOR is in reach to go back in
    if (T.portalCold) {
      const n = tokenCount();
      ctx.setObjective(n >= 5 ? 'Return to Uncle Paul inside the Taj Ma"Paul"' : 'Find all 5 tokens (' + n + '/5) from the houses on the road');
    }
  }
  function reenterTaj() { if (ctx.stopMusic) ctx.stopMusic(); T.state = 'in'; T.hintT = 0; if (!T.callDone) T.callT = 0.8; startWater(); if (ctx.world && !tajBoxes) { tajBoxes = ctx.world.boxes; ctx.world.boxes = []; } const p = tW(...MK.entry); hero.place(p.x, p.z, Math.PI); ctx.setCamYaw(Math.PI); ctx.camReset(); updateTajObjective(true); }
  // floor height inside the Taj (local), including the loft and basement stairs
  // stairs run along x ~1.9: loft stairs z -5.0 (bottom, y 0) .. -0.6 (top, y 2.9); basement stairs z -0.55 (top, y 0) .. -5.1 (bottom, y -2.7)
  function tajFloor(lx, lz) {
    const prev = T.floorL || 0;
    const onStairs = Math.abs(lx - 1.9) < 0.75 && lz <= -0.5 && lz >= -5.15;
    if (onStairs) {
      const loftY = 2.9 * Math.max(0, Math.min(1, (lz + 5.0) / 4.4));
      const baseY = -2.7 * Math.max(0, Math.min(1, (lz + 0.55) / -4.55));
      return Math.abs(prev - loftY) <= Math.abs(prev - baseY) ? loftY : baseY;
    }
    const inLoft = lz > -4.85 && lz < 0.2 && lx > 2.62 && lx < 6.5;
    if (inLoft || (prev > 1.5 && lz > -4.85 && lz < 0.2 && lx > -2.0)) return 2.9;
    if (lz < -4.85 && lx > 1.05 && lx < 2.75 && prev > 1.5) return 2.9;
    const inBase = prev < -0.3 && lx > -2.6 && lx < 6.6 && lz > -9.1 && lz < -0.25 && (lx < 1.1 || lz < -5.15);
    if (inBase || (prev < -0.3 && lz < -0.25 && lx > -2.6)) return -2.7;
    return 0;
  }
  function tajClamp() {
    let [lx, lz] = tL(hero.x, hero.z);
    const gy = hero.groundY - TAJ_OFF.y;
    if (gy > 1.5) { lx = Math.max(-1.9, Math.min(6.3, lx)); lz = Math.max(-4.7, Math.min(-0.2, lz)); }
    else if (gy < -0.3) { lx = Math.max(-1.5, Math.min(6.0, lx)); lz = Math.max(-9.5, Math.min(-0.3, lz)); }
    else {
      lx = Math.max(-6.3, Math.min(6.3, lx)); lz = Math.min(-0.1, lz);
      const inDoorway = lx > 0.75 && lx < 4.25;
      if (T.doorsOpen && T.doorK > 0.6) {   // open: walk through the doorway out onto the ledge (overlook spot z -18)
        if (lz < -12.3 && !inDoorway && !(hero._wasOut)) lz = -12.3;
        if (lz < -12.9) { lx = Math.max(0.8, Math.min(4.2, lx)); hero._wasOut = true; }
        if (lz > -12.2) hero._wasOut = false;
        lz = Math.max(-17.6, lz);
      } else { lz = Math.max(-12.3, lz); hero._wasOut = false; }   // closed doors block (their *_col boxes)
    }
    hero.x = TAJ_OFF.x + lx; hero.z = TAJ_OFF.z + lz;
  }
  // rushing water from behind the Coos Canyon double doors: the sfx file if it exists, else procedural noise
  const W = { on: false, src: null, gain: null, ctx: null, buf: null, fileChecked: false, fileBuf: null };
  async function startWater() {
    if (W.on) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      W.ctx = W.ctx || new AC(); if (W.ctx.state === 'suspended') W.ctx.resume().catch(() => {});
      if (!W.fileChecked) {
        W.fileChecked = true;
        try { const rr = await fetch('audio/sfx/coos_rushing_water.mp3'); if (rr.ok && !/text\/html/.test(rr.headers.get('content-type') || '')) W.fileBuf = await W.ctx.decodeAudioData(await rr.arrayBuffer()); } catch (_) { W.fileBuf = null; }
      }
      if (W.on || T.state !== 'in') return;
      let src;
      if (W.fileBuf) { src = W.ctx.createBufferSource(); src.buffer = W.fileBuf; src.loopStart = 1105 / 44100; src.loopEnd = Math.min(src.loopStart + 12.0, W.fileBuf.duration); }   // gapless loop of the 12 s seamless file
      else {
        if (!W.buf) { const n = W.ctx.sampleRate * 3; W.buf = W.ctx.createBuffer(1, n, W.ctx.sampleRate); const d = W.buf.getChannelData(0); let b0 = 0, b1 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.97 * b0 + 0.03 * w; b1 = 0.85 * b1 + 0.15 * w; d[i] = b0 * 2.2 + b1 * 0.5; } }
        src = W.ctx.createBufferSource(); src.buffer = W.buf;
      }
      src.loop = true;
      const lp = W.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
      const hp = W.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
      W.gain = W.ctx.createGain(); W.gain.gain.value = 0.0001;
      src.connect(hp).connect(lp).connect(W.gain).connect(W.ctx.destination); src.start();
      W.src = src; W.on = true;
    } catch (e) { console.warn('water sound', e); }
  }
  function stopWater() { if (!W.on) return; W.on = false; try { W.gain.gain.setTargetAtTime(0, W.ctx.currentTime, 0.15); const s = W.src; setTimeout(() => { try { s.stop(); } catch (_) {} }, 700); } catch (_) {} }
  function stepWater(dt) {
    if (T.state !== 'in' || T.complete) { stopWater(); return; }
    const [lx, lz] = tL(hero.x, hero.z);
    if (T.doorsOpen) { T.doorOpenT = (T.doorOpenT || 0) + dt; if (T.doorOpenT > 7 && !T.explored) { T.explored = true; T.hintT = 0; } }
    if (lz < -13.2 && !T.explored) { T.explored = true; T.wentOut = true; T.hintT = 0; }
    else if (lz < -13.2) T.wentOut = true;
    if (!W.on || !W.gain) return;
    const dist = Math.hypot(lx - 2.5, lz + 12.3);
    const near = Math.max(0, Math.min(1, 1 - dist / 16));
    const open = T.doorsOpen ? T.doorK : 0;
    const target = (0.025 + 0.06 * near) * (1 + 2.2 * open) + (lz < -12.3 ? 0.12 : 0);
    W.gain.gain.setTargetAtTime(target, W.ctx.currentTime, 0.3);
  }



  // ---------- George at george_spawn: level2_george_nose_back v3 -> George (nose back) + 2 dogs boss fight (Dec 20) ----------
  // Mission 4: Shelly comes back from Alicia's camp with the peptides and reaches George, who now guards the Taj front door (GGC-81; george_spawn is only the cutscene's authored origin).
  const GS = { x: 147.02, y: -65.58, z: 2480.66 };
  const GEORGE_HP = 260, DOG_HP = 110, GEORGE_SHOT_AT = 0.70, GEORGE_AIM_DUR = 2.6, GEORGE_LOCK_AT = 1.8;
  const GR = { george: null, dogs: [], started: false, done: false, fight: false, over: false, loading: false, nose: false, model: null,
    dodgeInvuln: 0, dodgeCool: 0,
    shot: { state: 'idle', t: 0, cool: 2.2, ax: 0, az: 1, locked: false, beam: null, ring: null, flashT: 0, fired: 0, dodged: 0, hits: 0 } };
  const georgeBar = document.createElement('div'); georgeBar.id = 'georgeBar';
  georgeBar.innerHTML = '<span>GEORGE <em id="georgeDogs"></em></span><div><i></i></div>';
  document.body.appendChild(georgeBar);
  const georgeWarn = document.createElement('div'); georgeWarn.id = 'georgeWarn';
  document.body.appendChild(georgeWarn);
  { const st = document.createElement('style'); st.textContent = [
    '#georgeBar { position: fixed; left: 50%; transform: translateX(-50%); top: calc(max(10px, env(safe-area-inset-top)) + 196px); width: 186px; display: none; z-index: 6; text-align: center; pointer-events: none; }',
    '#georgeBar.show { display: block; }',
    '#georgeBar span { display: block; font: 900 12px Arial, sans-serif; letter-spacing: 1.8px; color: #fff; text-shadow: 0 1px 3px #000; margin-bottom: 2px; }',
    '#georgeBar em { font-style: normal; font-size: 11px; letter-spacing: 1px; color: #ffd36a; }',
    '#georgeBar div { height: 11px; border-radius: 6px; background: rgba(0,0,0,.55); border: 2px solid rgba(255,255,255,.8); overflow: hidden; position: relative; }',
    '#georgeBar i { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; background: #d8402f; transition: width .12s; }',
    '#georgeBar div::after { content: ""; position: absolute; left: 70%; top: 0; bottom: 0; width: 2px; background: rgba(255,230,120,.85); }',
    '#georgeBar.aiming i { background: #ff9f1c; }',
    '#georgeWarn { position: fixed; left: 50%; transform: translateX(-50%); top: calc(max(10px, env(safe-area-inset-top)) + 234px); padding: 6px 14px; border-radius: 10px; background: rgba(190,20,20,.88); border: 2px solid #ffd36a; color: #fff; font: 900 13px system-ui, sans-serif; letter-spacing: .8px; text-shadow: 0 1px 2px #000; display: none; z-index: 7; pointer-events: none; white-space: nowrap; }',
    '#georgeWarn.show { display: block; }',
    '#georgeWarn.locked { background: rgba(230,110,0,.95); border-color: #fff; }',
  ].join('\n'); document.head.appendChild(st); }
  function updateGeorgeHud() {
    if (!GR.fight || !GR.george) { georgeBar.classList.remove('show', 'aiming'); georgeWarn.classList.remove('show', 'locked'); return; }
    georgeBar.classList.add('show');
    georgeBar.classList.toggle('aiming', GR.shot.state === 'aim');
    const pct = Math.max(0, Math.min(100, (GR.george.hp / (GR.george.maxHp || GEORGE_HP)) * 100));
    georgeBar.querySelector('i').style.width = pct.toFixed(1) + '%';
    const dogsLeft = GR.dogs.filter((d) => d && d.hp > 0).length;
    const dgEl = document.getElementById('georgeDogs');
    if (dgEl) dgEl.textContent = dogsLeft > 0 ? ' + ' + dogsLeft + (dogsLeft === 1 ? ' DOG' : ' DOGS') : '';
  }
  function ensureShotFx() {
    if (!GR.shot.beam) {
      const geo = new THREE.BoxGeometry(0.14, 0.14, 1); geo.translate(0, 0, 0.5);
      GR.shot.beam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.78, depthWrite: false }));
      GR.shot.beam.visible = false; GR.shot.beam.renderOrder = 4; scene.add(GR.shot.beam);
    }
    if (!GR.shot.ring) {
      const rgeo = new THREE.RingGeometry(0.85, 1.15, 28); rgeo.rotateX(-Math.PI / 2);
      GR.shot.ring = new THREE.Mesh(rgeo, new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      GR.shot.ring.visible = false; GR.shot.ring.renderOrder = 4; scene.add(GR.shot.ring);
    }
  }
  function clearShotFx() {
    if (GR.shot.beam) GR.shot.beam.visible = false;
    if (GR.shot.ring) GR.shot.ring.visible = false;
    georgeWarn.classList.remove('show', 'locked');
  }
  function resetShotState() {
    GR.shot.state = 'idle'; GR.shot.t = 0; GR.shot.cool = 2.2; GR.shot.locked = false; GR.shot.flashT = 0;
    clearShotFx();
  }
  function georgeDodge(mv) {
    if (!GR.fight || hero.dead || ctx.mode() !== 'foot' || GR.dodgeCool > 0) return false;
    const m = mv || { x: 0, y: 0, len: 0 };
    let dx, dz;
    if (m.len > 0.15) {
      const cy = ctx.camYaw(), fx = Math.sin(cy), fz = Math.cos(cy), rx = -Math.cos(cy), rz = Math.sin(cy);
      dx = fx * m.y + rx * m.x; dz = fz * m.y + rz * m.x;
    } else if (GR.shot.state === 'aim') {
      dx = -GR.shot.az; dz = GR.shot.ax;   // perpendicular to George's shotgun line!
    } else if (GR.george) {
      const ax = hero.x - GR.george.x, az = hero.z - GR.george.z; dx = -az; dz = ax;
    } else { dx = 1; dz = 0; }
    const l = Math.hypot(dx, dz) || 1;
    hero.kx += dx / l * 11.5; hero.kz += dz / l * 11.5;
    GR.dodgeInvuln = 0.6; GR.dodgeCool = 0.75; sfx.whoosh();
    return true;
  }
  // GGC-81: George + his 2 dogs guard the Taj Ma"Paul" front door as soon as Shelly has Paul's key (story steps 16-17).
  // Taj marks (level2_part2_layout): front_door_interact [163.68, 2517.69], chase_end_stairs_bottom [162.3, 2514.43]; the front stairs run north (-Z) from the door.
  const TJ_DOOR = [163.68, 2517.69], TJ_FOOT = [162.3, 2514.43];
  const TJ_U = (() => { const dx = TJ_FOOT[0] - TJ_DOOR[0], dz = TJ_FOOT[1] - TJ_DOOR[1], l = Math.hypot(dx, dz); return [dx / l, dz / l]; })();   // out from the door, down the stairs, toward Shelly
  const TJ_P = [-TJ_U[1], TJ_U[0]];   // sideways
  const TG = { x: TJ_FOOT[0] + TJ_U[0] * 1.8, z: TJ_FOOT[1] + TJ_U[1] * 1.8, yaw: Math.atan2(TJ_U[0], TJ_U[1]) };   // George stands just in front of the foot of the stairs, facing out
  const TG_DOGS = [[1.5, 0.45], [-1.5, 0.45]].map(([s, f]) => ({ x: TG.x + TJ_P[0] * s + TJ_U[0] * f, z: TG.z + TJ_P[1] * s + TJ_U[1] * f, yaw: TG.yaw + (s > 0 ? 0.25 : -0.25) }));
  const TG_BLOCK = 3.8;   // Shelly cannot get closer than this to the foot of the stairs while George guards the door
  // the nose-back cutscene is authored at george_spawn; play it (and the boss fight after it) turned and moved onto the Taj door spot
  const GS_YAW = -1.1165, GX_TH = TG.yaw - GS_YAW;
  const GX_T = (() => { const c = Math.cos(GX_TH), sn = Math.sin(GX_TH); return [TG.x - (GS.x * c + GS.z * sn), TG.z - (-GS.x * sn + GS.z * c)]; })();
  const GX = (x, z) => { const c = Math.cos(GX_TH), sn = Math.sin(GX_TH); return [GX_T[0] + x * c + z * sn, GX_T[1] - x * sn + z * c]; };
  // first meeting (voice-lines.md, in order); secs = the recording's length
  const MEET = [
    ['george_m4_hold_it', 9.62], ['shelly_m4_bills_on_fire', 1.42], ['george_m4_one_eye', 1.86], ['shelly_m4_your_face', 1.23], ['george_m4_motorcycle', 6.85],
    ['george_m4_quit_doctors', 4.34], ['george_m4_two_moons', 6.67], ['george_m4_shotgun', 7.48], ['george_m4_no_pass', 7.32], ['shelly_cp_threaten', 1.68], ['george_m4_seek_hermit', 5.93],
  ];
  const G = { talking: false, i: -1, timer: 0, cool: 0, armed: true };
  const OBJ_TAJ_KEY = "Head back to the Taj Ma\"Paul\" with Paul's key", OBJ_HERMIT = 'Head west into the woods to find the wise hermit', OBJ_PEPTIDES = 'Take the peptides back to George at the Taj Ma"Paul"';
  const loadM = (f) => loader.loadAsync(BASE + f);
  function gAnim(o, n) { const a = o.acts[n]; if (!a || o.cur === n) return; a.reset().play(); if (o.acts[o.cur]) a.crossFadeFrom(o.acts[o.cur], 0.2, false); o.cur = n; }
  function mkActor(g, x, z, yaw) {
    const o = SkeletonUtils.clone(g.scene); o.position.set(x, groundAt(x, z), z); o.rotation.y = yaw; scene.add(o);
    const mix = new THREE.AnimationMixer(o); const acts = {}; for (const c of g.animations) acts[c.name] = mix.clipAction(c);
    const a = { o, mix, acts, cur: '', x, z }; gAnim(a, 'idle'); return a;
  }
  async function spawnGeorgeSpot() {   // no-nose George + dogs waiting at george_spawn (lazy, only once Shelly has Paul's key)
    if (GR.george || GR.loading || story.georgeNoseBack) return; GR.loading = true;
    try {
      const [gg, d1, d2] = await Promise.all([loadM('george_web.glb'), loadM('george_dog_web.glb'), loadM('george_dog_b_web.glb')]);
      GR.george = mkActor(gg, TG.x, TG.z, TG.yaw); GR.george.hp = GEORGE_HP; GR.george.maxHp = GEORGE_HP; GR.george.kind = 'george'; GR.model = 'george_web.glb'; GR.george.rest = TG.yaw;
      GR.dogs = [mkActor(d1, TG_DOGS[0].x, TG_DOGS[0].z, TG_DOGS[0].yaw), mkActor(d2, TG_DOGS[1].x, TG_DOGS[1].z, TG_DOGS[1].yaw)]; GR.dogs.forEach((d, i) => { d.rest = TG_DOGS[i].yaw; });
      GR.dogs.forEach((d, i) => { d.hp = DOG_HP; d.maxHp = DOG_HP; d.kind = 'dog'; d.i = i; });
    } catch (e) { console.warn('george spawn failed', e); }
    GR.loading = false;
  }
  async function swapGeorgeNose() {   // gameplay George becomes the refitted nose-back model
    if (!GR.george || GR.nose) return;
    try {
      const g = await loadM('george_nose_web.glb'); const old = GR.george;
      const n = mkActor(g, old.x, old.z, old.o.rotation.y); n.hp = old.hp || GEORGE_HP; n.maxHp = old.maxHp || GEORGE_HP; n.kind = 'george'; n.o.visible = GR.started && !GR.done ? false : old.o.visible;   // stay hidden if the swap lands mid-cutscene
      scene.remove(old.o); GR.george = n; GR.nose = true; GR.model = 'george_nose_web.glb';
    } catch (e) { console.warn('george nose swap failed', e); }
  }
  function startGeorgeNoseBack() {
    if (GR.started || ctx.cutscenePlaying()) return false;
    GR.started = true; story.stage = 'georgeNoseBack';
    const hide = [hero.group, GR.george && GR.george.o, ...GR.dogs.map((d) => d.o)].filter(Boolean);
    const shown = hide.map((o) => [o, o.visible]);
    let swapped = false;
    const watch = setInterval(() => { const st = cutsceneState(); if (!swapped && st && st.id === 'level2_george_nose_back' && st.t >= 28.76) { swapped = true; swapGeorgeNose(); } }, 100);
    playCutscene('level2_george_nose_back', (r) => {
      clearInterval(watch);
      for (const [o, v] of shown) o.visible = v;
      onGeorgeNoseBackEnd(r);
    }, { anchor: { x: GX_T[0], y: groundAt(TG.x, TG.z) - GS.y, z: GX_T[1], yaw: GX_TH }, hide, groundAt, chain: false })
      .catch((e) => { console.warn('george nose back cutscene failed', e); clearInterval(watch); for (const [o, v] of shown) o.visible = v; onGeorgeNoseBackEnd(null); });
    return true;
  }
  async function onGeorgeNoseBackEnd(r) {
    if (GR.done) return; GR.done = true;
    if (ctx.setMorning) ctx.setMorning(r && r.endLook);
    { const [hx, hz] = GX(145.987, 2481.165); hero.place(hx, hz, 2.0251 + GX_TH); hero.groundY = groundAt(hx, hz); ctx.setCamYaw(2.0251 + GX_TH); ctx.camReset(); }
    if (!GR.george) { await spawnGeorgeSpot(); }
    await swapGeorgeNose();   // also on skip
    story.georgeNoseBack = true;
    if (GR.george) { GR.george.o.visible = true; GR.george.hp = GEORGE_HP; GR.george.maxHp = GEORGE_HP; GR.george.bite = 1.2; GR.george.x = TG.x; GR.george.z = TG.z; GR.george.o.position.set(TG.x, groundAt(TG.x, TG.z), TG.z); GR.george.o.rotation.y = TG.yaw; }
    const spots = [GX(147.437, 2481.76), GX(146.289, 2479.837)];
    GR.dogs.forEach((d, i) => { d.o.visible = true; d.hp = DOG_HP; d.maxHp = DOG_HP; d.bite = 1.1; d.x = spots[i][0]; d.z = spots[i][1]; d.o.position.set(d.x, groundAt(d.x, d.z), d.z); });
    GR.fight = true; GR.dodgeInvuln = 0; GR.dodgeCool = 0; resetShotState();
    document.body.classList.add('fight', 'george');
    updateGeorgeHud();
    story.checkpoint = 'george_boss_fight_start'; story.stage = 'georgeBossFight'; story.objectiveId = 'george_boss_fight';
    ctx.setObjective('Beat George and his dogs — dodge his shotgun!'); toast('GEORGE AND HIS DOGS!', 1800);
  }

  // camera sits inside tree crowns at george_spawn: shrink foliage instances near the camera while the boss fight runs, restore after
  const folSaved = []; const _fm = new THREE.Matrix4(), _fp = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fs = new THREE.Vector3();
  function clearFightFoliage() {
    const c = ctx.camera; if (!c) return;
    scene.traverse((o) => {
      if (!o.isInstancedMesh || !o.visible) return;
      const mn = o.material && o.material.name;
      if (!/foliage|conifer_fill|canopy_fill|bark/.test(mn || '')) return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, _fm); if (Math.hypot(_fm.elements[0], _fm.elements[1], _fm.elements[2]) < 0.01) continue;
        _fp.setFromMatrixPosition(_fm).applyMatrix4(o.matrixWorld);
        if (Math.hypot(_fp.x - c.position.x, _fp.z - c.position.z) < 6.5) { folSaved.push([o, i, _fm.clone()]); _fm.decompose(_fp, _fq, _fs); _fs.setScalar(0.0001); _fm.compose(_fp, _fq, _fs); o.setMatrixAt(i, _fm); o.instanceMatrix.needsUpdate = true; }
      }
    });
  }
  function restoreFightFoliage() { for (const [o, i, m] of folSaved) { o.setMatrixAt(i, m); o.instanceMatrix.needsUpdate = true; } folSaved.length = 0; }
  function stepGeorgeSpot(dt) {
    if (GR.over) { for (const a of [GR.george, ...GR.dogs]) if (a) a.mix.update(dt); return; }
    if (GR.fight) { GR.folT = (GR.folT || 0) - dt; if (GR.folT <= 0) { GR.folT = 0.25; clearFightFoliage(); } }
    if (!GR.started && story.hasPaulKey && B.state === 'out' && T.state !== 'in') spawnGeorgeSpot();
    if (GR.started && !GR.done) { if (GR.george) GR.george.o.visible = false; for (const d of GR.dogs) d.o.visible = false; }   // gameplay George + dogs hidden for the whole cutscene
    for (const a of [GR.george, ...GR.dogs]) if (a) a.mix.update(dt);
    stepGuard(dt);
    if (!GR.fight) return;
    if (GR.dodgeInvuln > 0) GR.dodgeInvuln = Math.max(0, GR.dodgeInvuln - dt);
    if (GR.dodgeCool > 0) GR.dodgeCool = Math.max(0, GR.dodgeCool - dt);
    if (GR.shot.flashT > 0) { GR.shot.flashT = Math.max(0, GR.shot.flashT - dt); if (GR.shot.flashT <= 0 && GR.shot.state !== 'aim') clearShotFx(); }
    const foes = [GR.george, ...GR.dogs].filter((a) => a && a.hp > 0);
    const g = GR.george;
    // Slow, telegraphed instant-kill shotgun once George loses 30% HP (<= 70% HP)
    if (g && g.hp > 0 && g.hp <= (g.maxHp || GEORGE_HP) * GEORGE_SHOT_AT && !hero.dead) {
      const sh = GR.shot;
      const gdx = hero.x - g.x, gdz = hero.z - g.z, gd = Math.hypot(gdx, gdz) || 1;
      if (sh.state === 'idle') {
        sh.cool -= dt;
        if (sh.cool <= 0 && gd < 22) {
          sh.state = 'aim'; sh.t = 0; sh.locked = false;
          sh.ax = gdx / gd; sh.az = gdz / gd;
          ensureShotFx();
        }
      } else if (sh.state === 'aim') {
        sh.t += dt;
        gAnim(g, 'fire_shotgun');
        if (sh.t < GEORGE_LOCK_AT) {
          // gently track Shelly during the early aim window
          const tx = gdx / gd, tz = gdz / gd;
          const k = Math.min(1, dt * 2.8);
          sh.ax += (tx - sh.ax) * k; sh.az += (tz - sh.az) * k;
          const al = Math.hypot(sh.ax, sh.az) || 1; sh.ax /= al; sh.az /= al;
        } else {
          sh.locked = true;
        }
        g.o.rotation.y = Math.atan2(sh.ax, sh.az);
        g.o.position.set(g.x, groundAt(g.x, g.z), g.z);
        const rem = Math.max(0, GEORGE_AIM_DUR - sh.t);
        georgeWarn.textContent = sh.locked ? 'SHOTGUN LOCKED — DODGE NOW!' : ('GEORGE IS AIMING — DODGE! (' + rem.toFixed(1) + 's)');
        georgeWarn.classList.add('show');
        georgeWarn.classList.toggle('locked', sh.locked);
        if (sh.beam) {
          const gy = groundAt(g.x, g.z) + 1.15;
          sh.beam.visible = true;
          sh.beam.position.set(g.x + sh.ax * 0.6, gy, g.z + sh.az * 0.6);
          sh.beam.rotation.set(0, Math.atan2(sh.ax, sh.az), 0);
          sh.beam.scale.set(sh.locked ? 1.4 : 1.0, sh.locked ? 1.4 : 1.0, 20);
          sh.beam.material.color.setHex(sh.locked ? 0xffe066 : 0xff3b2f);
          sh.beam.material.opacity = sh.locked ? (0.75 + 0.25 * Math.sin(sh.t * 28)) : 0.65;
        }
        if (sh.ring) {
          const rx = g.x + sh.ax * Math.min(18, gd), rz = g.z + sh.az * Math.min(18, gd);
          sh.ring.visible = true;
          sh.ring.position.set(rx, groundAt(rx, rz) + 0.12, rz);
          sh.ring.material.color.setHex(sh.locked ? 0xffe066 : 0xff3b2f);
          const sc = sh.locked ? 1.05 + 0.12 * Math.sin(sh.t * 24) : 1.0;
          sh.ring.scale.setScalar(sc);
        }
        if (sh.t >= GEORGE_AIM_DUR) {
          // FIRE!
          sh.fired++;
          sfx.crash(0.9); ctx.shake(0.55);
          // check if Shelly is still in the line of fire
          const proj = gdx * sh.ax + gdz * sh.az;
          const perp = Math.abs(gdx * (-sh.az) + gdz * sh.ax);
          const hit = proj > 0 && proj < 21 && perp < 1.15 && GR.dodgeInvuln <= 0 && !hero.dead;
          if (sh.beam) { sh.beam.material.color.setHex(0xffffff); sh.beam.material.opacity = 1.0; sh.beam.scale.set(2.0, 2.0, 21); }
          if (sh.ring) sh.ring.visible = false;
          georgeWarn.classList.remove('show', 'locked');
          sh.flashT = 0.22;
          if (hit) {
            sh.hits++;
            sh.state = 'recover'; sh.t = 0;
            hero.health = 0; ctx.killHero();
          } else {
            sh.dodged++;
            toast('DODGED!', 1100);
            sh.state = 'recover'; sh.t = 0;
          }
        }
      } else if (sh.state === 'recover') {
        sh.t += dt;
        gAnim(g, 'idle');
        g.o.position.set(g.x, groundAt(g.x, g.z), g.z);
        if (sh.t >= 1.2) { sh.state = 'idle'; sh.t = 0; sh.cool = 3.8; }
      }
    } else if (GR.shot.state !== 'idle') {
      resetShotState();
    }
    for (const a of foes) {
      if (a.kind === 'george' && (GR.shot.state === 'aim' || GR.shot.state === 'recover')) continue;
      const dx = hero.x - a.x, dz = hero.z - a.z, d = Math.hypot(dx, dz);
      a.o.rotation.y = Math.atan2(dx, dz);
      const reach = a.kind === 'dog' ? 1.35 : 2.1, sp = (a.kind === 'dog' ? 2.2 : 1.5) * chaosTune().speed;
      if (d > reach) { a.x += dx / d * sp * dt; a.z += dz / d * sp * dt; gAnim(a, 'run'); }
      else {
        gAnim(a, a.kind === 'dog' ? 'bark' : 'fire_shotgun');
        a.bite = (a.bite || 0) - dt;
        if (a.bite <= 0) {
          a.bite = (a.kind === 'dog' ? 1.9 : 2.4) * chaosTune().cd;
          if (!hero.dead && GR.dodgeInvuln <= 0) { hero.hurt((a.kind === 'dog' ? 4 : 6) * chaosTune().dmg, a.x, a.z, 2.6); sfx.hurt(); if (hero.health <= 0) ctx.killHero(); }
        }
      }
      a.o.position.set(a.x, groundAt(a.x, a.z), a.z);
    }
    updateGeorgeHud();
    if (!foes.length) {
      restoreFightFoliage();
      resetShotState();
      GR.fight = false; GR.over = true; story.georgeBossDone = true;
      document.body.classList.remove('fight', 'george');
      updateGeorgeHud();
      toast('GEORGE AND HIS DOGS BEATEN', 1800);
      setTimeout(() => { for (const a of [GR.george, ...GR.dogs]) if (a) a.o.visible = false; ctx.georgeDogsDefeated(); }, 1200);   // the stairs-chase cutscene brings its own George
    }
  }

  // ---------- GGC-81: George guards the Taj Ma"Paul" door (first meeting -> seek the hermit -> peptides -> nose back + boss fight) ----------
  const turnTo = (o, yaw, dt) => { let d = yaw - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rotation.y += d * Math.min(1, 6 * dt); };
  function endMeeting() {
    clearTimeout(G.timer); G.timer = 0; G.talking = false;
    if (say.stop) say.stop();
    story.georgeMet = true; story.stage = 'georgeMet'; story.objectiveId = 'find_the_hermit';
    ctx.setObjective(OBJ_HERMIT);
    G.cool = 30; G.armed = false;
  }
  function meetingNext() {
    clearTimeout(G.timer); G.i++;
    if (G.i >= MEET.length) { endMeeting(); return; }
    const [k, secs] = MEET[G.i]; say(k, secs + 0.2);
    G.timer = setTimeout(meetingNext, (secs + 0.35) * 1000);
  }
  function startMeeting() {
    G.talking = true; G.i = -1; story.stage = 'georgeMeeting'; story.objectiveId = 'meet_george_at_taj';
    const yaw = Math.atan2(GR.george.x - hero.x, GR.george.z - hero.z);
    hero.place(hero.x, hero.z, yaw); ctx.setCamYaw(yaw); ctx.camReset();
    meetingNext();
  }
  function stepGuard(dt) {
    const g = GR.george; if (!g || GR.started || GR.fight || story.georgeBossDone || story.georgeNoseBack) return;
    const gd = Math.hypot(hero.x - g.x, hero.z - g.z);
    for (const a of [g, ...GR.dogs]) {   // grounded on the terrain, turned toward Shelly when she is close, back to the door-guard pose when she is not
      a.o.position.y = groundAt(a.x, a.z);
      turnTo(a.o, gd < 14 ? Math.atan2(hero.x - a.x, hero.z - a.z) : a.rest, dt);
    }
    if (hero.dead) { if (G.talking) endMeeting(); return; }
    if (G.talking) { if (ctx.cutscenePlaying()) endMeeting(); return; }
    if (ctx.mode() !== 'foot' || ctx.cutscenePlaying() || T.state === 'in' || B.state !== 'out') return;
    G.cool = Math.max(0, G.cool - dt); if (gd > 14) G.armed = true;   // re-arm only once Shelly has walked well away from the door
    if (story.hasPeptides) { if (gd < 8) startGeorgeNoseBack(); return; }   // back with the peptides: nose back, then the fight
    // not yet: George keeps the door shut (no sneaking past to the stairs)
    // keep Shelly out of a corridor around the whole front stairs (foot -> door), not just the foot, so she cannot walk around George to the porch
    const ex = TJ_DOOR[0] - TJ_FOOT[0], ez = TJ_DOOR[1] - TJ_FOOT[1], k = Math.max(0, Math.min(1, ((hero.x - TJ_FOOT[0]) * ex + (hero.z - TJ_FOOT[1]) * ez) / (ex * ex + ez * ez)));
    const cx = TJ_FOOT[0] + ex * k, cz = TJ_FOOT[1] + ez * k, sx = hero.x - cx, sz = hero.z - cz, sd = Math.hypot(sx, sz);
    if (sd < TG_BLOCK) { const n = sd < 1e-3 ? [TJ_U[0], TJ_U[1]] : [sx / sd, sz / sd]; hero.x = cx + n[0] * TG_BLOCK; hero.z = cz + n[1] * TG_BLOCK; }
    if (!story.georgeMet) { if (gd < 6.5) startMeeting(); return; }
    if (gd < 5.0 && G.armed && G.cool <= 0) { G.armed = false; G.cool = 30; say('george_m4_seek_hermit'); }   // repeat the reminder only after walking far away and coming back up close
  }
  function georgeTarget() {   // quest marker / compass arrow
    if (!story.hasPaulKey || story.georgeBossDone || GR.fight) return null;
    if (!story.georgeMet || story.hasPeptides) return { x: TG.x, z: TG.z, label: 'taj' };
    const a = ctx.hermitAnchor(); return { x: a[0], z: a[2], label: 'hermit' };
  }
  function georgeRespawn() {   // lost to George: start the fight again at the door
    if (!GR.fight) return false;
    GR.george.hp = GEORGE_HP; GR.george.maxHp = GEORGE_HP; GR.george.bite = 1.2; GR.george.o.rotation.z = 0; gAnim(GR.george, 'idle');
    GR.george.x = TG.x; GR.george.z = TG.z;
    const spots = [GX(147.437, 2481.76), GX(146.289, 2479.837)];
    GR.dogs.forEach((d, i) => { d.hp = DOG_HP; d.maxHp = DOG_HP; d.o.rotation.z = 0; gAnim(d, 'idle'); d.x = spots[i][0]; d.z = spots[i][1]; d.bite = 1.1; });
    for (const a of [GR.george, ...GR.dogs]) a.o.position.set(a.x, groundAt(a.x, a.z), a.z);
    GR.dodgeInvuln = 0; GR.dodgeCool = 0; resetShotState();
    document.body.classList.add('fight', 'george');
    updateGeorgeHud();
    const [hx, hz] = GX(145.987, 2481.165); hero.place(hx, hz, 2.0251 + GX_TH); hero.groundY = groundAt(hx, hz); ctx.setCamYaw(2.0251 + GX_TH); ctx.camReset();
    return true;
  }
  function punchGeorgeBoss() {
    if (!GR.fight) return false;
    let hit = false;
    const hasLeg = leg.held && !leg.broken;
    for (const a of [GR.george, ...GR.dogs]) {
      if (!a || a.hp <= 0) continue;
      const dx = a.x - hero.x, dz = a.z - hero.z, d = Math.hypot(dx, dz);
      const facing = (dx * Math.sin(hero.yaw) + dz * Math.cos(hero.yaw)) / (d || 1);
      if (d < 2.7 && facing > 0.0) {
        const dmg = a.kind === 'dog' ? (hasLeg ? 36 : 22) : (hasLeg ? 28 : 16);
        a.hp = Math.max(0, a.hp - dmg / chaosTune().hp); hit = true; sfx.hit(0.7);
        if (a.hp <= 0) { a.o.rotation.z = Math.PI / 2; if (a.kind === 'george') resetShotState(); }
      }
    }
    if (hit) updateGeorgeHud();
    return hit;
  }

  // ---------- level2_paul_reveal v2 (Cutscene Director, approved by Lenny Dec 20) replaces the old scripted beats ----------
  const tokenCount = () => Object.keys(story.tokens || {}).length;
  function paulReveal(returning) {
    if (T.revealPlaying || !T.obj) return;
    if (ctx.stopMusic) ctx.stopMusic();
    T.revealPlaying = true; T.locked = true;
    if (!returning) { T.showered = true; hero.health = 100; toast('SHOWER: HEALTH FULL', 1600); }
    const hasAll = tokenCount() >= 5;
    const missing = !hasAll;
    const id = (returning && hasAll) ? 'level2_paul_reveal_tail' : missing ? 'level2_paul_reveal_missing' : 'level2_paul_reveal';
    const hide = [hero.group, T.paul, T.portalFx].filter(Boolean);
    const shown = hide.map((o) => [o, o.visible]);
    let healthSet = false;
    const watch = setInterval(() => {   // t = 19.6 s: the stair fall sets Shelly to exactly 50% health
      const st = cutsceneState && cutsceneState();
      if (!returning && st && st.id && String(st.id).startsWith('level2_paul_reveal') && st.t >= 19.6 && !healthSet) { healthSet = true; hero.health = 50; }
    }, 100);
    if (T.keptAtv) { T.keptAtv.removeFromParent(); T.keptAtv = null; }   // a replay replaces the parked ATV
    if (T.keptGlow) { T.keptGlow.removeFromParent(); T.keptGlow = null; }
    playCutscene(id, (r) => {
      clearInterval(watch);
      const ad = (r && r.adopted) || {};
      if (ad.atv) { T.keptAtv = ad.atv.object; const c = T.keptAtv.getObjectByName('paul_atv_col'); if (c) c.visible = false; }
      const glowActive = tokenCount() >= 5;
      if (ad.portal_glow) { if (glowActive) T.keptGlow = ad.portal_glow.object; else ad.portal_glow.object.removeFromParent(); }
      for (const [o, v] of shown) o.visible = v;
      T.revealPlaying = false;
      hero.health = 50;   // also on skip
      T.fell = true;
      const p = tW(-0.95, 0, -9.15); hero.place(p.x, p.z, 3.534); hero.groundY = TAJ_OFF.y;
      ctx.setCamYaw(3.534); ctx.camReset();
      if (T.paul) { T.paul.visible = true; T.paul.position.copy(tW(-3.65, 0, -10.8)); T.paul.rotation.y = 0.55; T.paulStage = 3; }
      const cold = tokenCount() < 5;
      if (cold) {
        T.portalOpen = false; T.portalCold = true;
        if (T.portalFx) T.portalFx.visible = false;
        if (T.keptGlow) { T.keptGlow.removeFromParent(); T.keptGlow = null; }
        story.objectiveId = 'find_missing_tokens'; story.missingTokensMarked = true;
        toast('THE FIREPLACE STAYS COLD: FIND ALL 5 TOKENS (' + tokenCount() + '/5)', 2600);
      } else {
        T.portalOpen = true; T.portalCold = false; if (T.portalFx) T.portalFx.visible = true;
        story.objectiveId = 'fireplace_portal';
      }
      story.checkpoint = 'taj_paul_reveal';
      T.locked = false;
      updateTajObjective(true);
    }, { anchor: { x: TAJ_OFF.x, y: TAJ_OFF.y, z: TAJ_OFF.z, yaw: 0 }, world: T.obj, hide, chain: false, startAt: returning ? 121.0704069999999 : 0, adopt: ['atv', 'portal_glow'] })
      .catch((e) => { console.warn('paul reveal cutscene failed', e); clearInterval(watch); for (const [o, v] of shown) o.visible = v; T.revealPlaying = false; T.locked = false; });
  }

  // scripted beats: shower -> stair fall -> Paul robe reveal -> recap -> portal
  let beatQ = [], beatT = 0;
  function runBeats(list) { beatQ = list.slice(); beatT = 0; }
  function stepBeats(dt) {
    if (!beatQ.length) return; beatT -= dt; if (beatT > 0) return;
    const s = beatQ.shift(); beatT = s() || 0;
  }
  const RECAP = [
    ['shelly_m4_recap_01', 'Drove over a pallet leaving Costco. Ripped the bottom out of the Tesla.', 'paul_m4_not_good_shit', 'Not good shit.'],
    ['shelly_m4_recap_02', 'Dad ate an egg roll at me.', 'paul_m4_not_good_shit', 'Not good shit.'],
    ['shelly_m4_recap_03', 'Stole scuba gear from the clubhouse.', 'paul_m4_good_shit', 'Good shit.'],
    ['shelly_m4_recap_04', 'Mom turned into a squid, so I flushed her down the pool drain.', 'paul_m4_good_shit', 'Good shit.'],
    ['shelly_m4_recap_05', 'Punched a moose. It was a dishwasher.', 'paul_m4_good_shit', 'Good shit.'],
    ['shelly_m4_recap_06', "Took Brandon's flashlight.", 'paul_m4_good_shit', 'Good shit.'],
    ['shelly_m4_recap_07', 'Got him and Alicia fighting about peptides.', 'paul_m4_good_shit', 'Good shit.'],
    ['shelly_m4_recap_08', "Elmo drove a school bus through Bill's place.", 'paul_m4_not_good_shit', 'Not good shit.'],
    ['shelly_m4_recap_09', 'Mo Mo turned into ground beef. So I fed him ice cream.', 'paul_m4_good_shit', 'Good shit.'],
    ['shelly_m4_recap_10', 'Gave George a nose.', 'paul_m4_good_shit', 'Good shit.'],
    ['shelly_m4_recap_10b', 'Then he shot it off again.', 'paul_m4_george_soul', "A face should tell the truth. George's finally does."],
    ['shelly_m4_recap_11', 'Took a shower upstairs.', 'paul_m4_good_shit', 'Good shit.'],
    ['shelly_m4_recap_12', 'Fell down your stairs.', 'paul_m4_not_good_shit', 'Not good shit.'],
    ['shelly_m4_recap_13', "I'm forty-five and I live with my parents.", 'paul_m4_not_good_shit', 'Not good shit.'],
  ];
  function shower() {
    if (!T.showered && !T.revealPlaying) { paulReveal(false); return; }
    if (T.showered) return; T.showered = true; T.locked = true;
    hero.health = 100; toast('SHOWER: HEALTH FULL', 1600);
    runBeats([
      () => 1.6,
      () => {   // Paul pulls into the basement garage in his robe and walks up
        if (T.paul) { T.paul.visible = true; T.paul.position.copy(tW(2.0, -2.7, -6.5)); T.paulStage = 1; }
        return 2.0;
      },
      () => {   // Shelly falls down the loft stairs, -50% health
        T.fell = true; const p = tW(...MK.fall); hero.place(p.x, p.z, 0); hero.groundY = TAJ_OFF.y; T.floorL = 0;
        hero.health = Math.max(1, hero.health - 50); shake(); sfx.crash(0.6); ctx.setCamYaw(Math.PI); ctx.camReset();
        if (T.paul) { T.paul.position.copy(tW(...MK.emerge)); T.paul.rotation.y = Math.PI; T.paulStage = 2; }
        return 2.2;
      },
      () => voice('paul_m4_what_are_you_doing_here', 'Uncle Paul', 'Shelly. Why are you on my floor?') + 0.3,
      ...RECAP.flatMap((r) => [() => voice(r[0], 'Shelly', r[1]) + 0.2, () => voice(r[2], 'Uncle Paul', r[3]) + 0.2]),
      () => voice('paul_m4_advice_01', 'Uncle Paul', "Shelly. A man who lives in his father's house will always eat his father's egg rolls.") + 0.3,
      () => { if (tokenCount() >= 5) { T.portalOpen = true; if (T.portalFx) T.portalFx.visible = true; story.objectiveId = 'fireplace_portal'; } else { T.portalOpen = false; T.portalCold = true; story.objectiveId = 'find_missing_tokens'; } updateTajObjective(true); return voice('paul_m4_you_earned_it', 'Uncle Paul', 'You earned it.') + 0.3; },
      () => { T.locked = false; return 0; },
    ]);
  }
  const shake = () => ctx.shake(0.6);
  const doneEl = document.createElement('div'); doneEl.id = 'l2Complete';
  doneEl.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;flex-direction:column;background:rgba(0,0,0,.86);color:#fff;font:900 30px system-ui;text-align:center;gap:10px';
  doneEl.innerHTML = '<div>LEVEL 2 COMPLETE</div><div style="font:600 16px system-ui;opacity:.85">Good shit.</div>' +
    '<a id="l2ToL3" href="?level=3" style="margin-top:18px;font:900 20px system-ui;letter-spacing:1px;color:#111;background:#f0a014;border-radius:16px;padding:16px 26px;text-decoration:none;box-shadow:0 0 22px rgba(240,160,20,.6)">CONTINUE TO LARINO LOOP</a>' +
    '<div style="font:600 13px system-ui;opacity:.7">Level 3: It\'s My Day</div>';
  document.body.appendChild(doneEl);
  function completeLevel() {
    if (tokenCount() < 5) { toast('THE PORTAL NEEDS ALL 5 TOKENS (' + tokenCount() + '/5)', 2200); return; }
    if (T.complete) return; T.complete = true; T.locked = true; story.stage = 'level2Complete'; doneEl.style.display = 'flex'; stopWater();
    // no auto-advance: players read the Level 2 Run Scorecard and tap through to the Final Level when ready (same as Level 1)
  }

  // =====================================================================
  // Alicia, the wise hermit (Mission 3 steps 18-19): tap-to-advance scene with a progress bar
  // =====================================================================
  const H = { started: false, done: false, i: -1, busy: 0 };
  const HERMIT_LINES = [
    ['shelly_m4_hermit_reveal', 'Shelly', '...Alicia?'],
    ['alicia_m4_ramble_01', 'Alicia', "Oh, it's you. Of course it's you. Nobody comes out here unless they want something."],
    ['alicia_m4_ramble_02', 'Alicia', "My mother called eleven times today. She's ninety. She wants to know why Brandon bought the wrong paper towels. I said ask Brandon. She did. He cried."],
    ['alicia_m4_ramble_03', 'Alicia', "A kid walked up to my Ring camera last week. Just stood there. Breathing. I told him exactly what I think of his parents."],
    ['alicia_m4_ramble_04', 'Alicia', "I don't hike. I don't swim. I don't do 'fun.' I came out here to be miserable in peace."],
    ['alicia_m4_ramble_05', 'Alicia', 'The bugs. The air. The trees. Who needs this many trees?'],
    ['alicia_m4_brandon_rant', 'Alicia', "Fourteen years. I have forty thousand followers on TikTok. And Brandon tells people I 'sell vitamins for dogs.' It's a wellness brand, Brandon. For pets."],
    ['alicia_m4_peptide_claims_01', 'Alicia', 'A shih tzu in Ohio grew back a whole leg. A cat in Tampa got its eyesight back and left its owner.'],
    ['alicia_m4_peptide_claims_02', 'Alicia', "My mother's parakeet takes them. Now it does her taxes."],
    ['alicia_m4_peptide_claims_03', 'Alicia', 'Do they work on people? They work on everything. A man in Bangor grew back an ear. Two, actually. He only lost one.'],
    ['shelly_m4_no_nose_pitch', 'Shelly', 'I know a guy back there with two dogs and no nose. You fix that nose, Brandon has to admit you were right. On camera.'],
    ['alicia_m4_on_camera', 'Alicia', "...On camera? Take the bottle. Don't touch the dropper, you'll contaminate it. And tag me."],
  ];
  // ---------- story step 19a: level2_meanwhile_bills_loft (cutaway to Bill's loft, GGC-74) ----------
  // Plays once, right after Alicia's camp scene and before Shelly goes back to George. Shelly is not in it. The game's own cabin, shed, bus, interior
  // copy, outdoor Elmo and Four Hands are hidden while it plays (the cutscene brings its own, in the post-bus smashed state).
  // End (or skip): Shelly is back with the peptides (story step 20, nothing else changes), loft_bed_01 stays at the far wall of Bill's loft
  // (cabin-local centre -2.54, 3.02, 0.33) with Elmo lying in it and Four Hands asleep on loft_bed_02; the outdoor Elmo is gone.
  const M = { started: false, done: false, wait: -1, result: null, actors: [], bedShift: 0, bedMoved: false };
  const LOFT_BED_X = -2.54;
  function startMeanwhile() {
    if (M.started || story.meanwhileDone) { H.locked = false; return; }
    M.started = true; M.wait = -1;
    const hide = ctx.meanwhileHide ? ctx.meanwhileHide() : [hero.group];
    playCutscene('level2_meanwhile_bills_loft', onMeanwhileEnd, { anchor: { x: 0, y: 0, z: 0, yaw: 0 }, hide, chain: false, adopt: ['elmo', 'four_hands'] })
      .catch((e) => { console.warn('meanwhile cutscene failed', e); onMeanwhileEnd(null); });
  }
  function onMeanwhileEnd(r) {
    if (M.done) return; M.done = true; M.result = r; story.meanwhileDone = true;
    story.storyStep = 20;   // back to Shelly (returning to George); inventory and objective are untouched
    H.locked = false;
    const ad = (r && r.adopted) || {};
    M.actors = ['elmo', 'four_hands'].map((id) => ad[id] && ad[id].object).filter(Boolean);
    // the cutscene lets go of the skeletons when it ends: hold the last frame of each 'perf' clip (lying in bed / asleep) with a frozen mixer, like the bus crash Elmo
    M.mixers = [];
    for (const [id, file] of [['elmo', 'elmo_meanwhile_perf.glb'], ['four_hands', 'four_hands_meanwhile_perf.glb']]) {
      const rec = ad[id]; if (!rec || !rec.model) continue;
      load(file).then((g) => {
        const clip = g.animations.find((c) => c.name === 'perf') || g.animations[0]; if (!clip) return;
        const mix = new THREE.AnimationMixer(rec.model); const act = mix.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
        mix.setTime(clip.duration); rec.model.updateMatrixWorld(true); M.mixers.push(mix);
      }).catch((e) => console.warn('meanwhile pose', id, e));
    }
    if (M.actors.length) {
      if (ctx.hideGameElmo) ctx.hideGameElmo();   // Elmo sleeps in his loft bed now, not outside
      for (const o of M.actors) o.visible = true;
      applyLoftEndState(B.interior || adoptedInterior());
    }
  }
  // loft_bed_01 slid to the far wall (centre x -2.54 in cabin-local space), Elmo and Four Hands parented to the interior so they show and hide with it
  function applyLoftEndState(m) {
    if (!m || !story.meanwhileDone || !M.actors.length) return;
    if (!M.bedMoved) {
      const bed = m.getObjectByName('loft_bed_01');
      if (bed && bed.parent) {
        m.updateMatrixWorld(true);
        const c = new THREE.Box3().setFromObject(bed).getCenter(new THREE.Vector3());
        const lc = m.worldToLocal(c.clone()); const dx = LOFT_BED_X - lc.x;
        if (Math.abs(dx) < 1.5) {
          const w0 = m.localToWorld(lc.clone()), w1 = m.localToWorld(lc.clone().setX(LOFT_BED_X));
          bed.parent.updateMatrixWorld(true);
          bed.position.add(bed.parent.worldToLocal(w1).sub(bed.parent.worldToLocal(w0)));
          M.bedShift = dx; M.bedMoved = true;
          const b0 = BILL_COL_LOFT[0]; BILL_COL_LOFT[0] = [b0[0] + dx, b0[1] + dx, b0[2], b0[3]]; billColsFor = null;   // the collision box follows the bed
        } else console.warn('loft_bed_01 not moved: unexpected offset', dx);
      }
    }
    for (const o of M.actors) if (o.parent !== m) m.attach(o);
  }
  const hermitBar = document.createElement('div'); hermitBar.id = 'hermitProgress';
  hermitBar.style.cssText = 'position:fixed;left:10%;right:10%;top:12%;height:10px;border-radius:6px;background:rgba(0,0,0,.5);z-index:17;display:none';
  hermitBar.innerHTML = '<div style="height:100%;width:0;border-radius:6px;background:#f2c14e"></div>';
  document.body.appendChild(hermitBar);
  const hermitReady = () => !!story.hasPaulKey && !!story.georgeMet;   // George sends Shelly west first (story step 17)
  function hermitNext() {
    H.i++;
    if (H.i >= HERMIT_LINES.length) {
      H.done = true; H.started = false; hermitBar.style.display = 'none'; story.hasPeptides = true; story.objectiveId = 'return_peptides_to_george'; ctx.setObjective(OBJ_PEPTIDES); say('shelly_cp_backpack'); toast('PEPTIDES!', 2200);
      if (story.meanwhileDone || M.started) H.locked = false; else { H.locked = true; M.wait = 2.0; }   // story step 19a: the Bill's loft cutaway plays next (after Shelly's pickup line), then back to Shelly
      return;
    }
    const [k, who, text] = HERMIT_LINES[H.i];
    H.busy = voice(k, who, text);
    hermitBar.firstChild.style.width = Math.round((H.i + 1) / HERMIT_LINES.length * 100) + '%';
  }
  function startHermit() {
    H.started = true; H.locked = true; H.i = -1; hermitBar.style.display = 'block';
    if (ctx.hermitSpots) {
      const hs = ctx.hermitSpots();
      const yaw = Math.atan2(hs.alicia[0] - hs.talk[0], hs.alicia[2] - hs.talk[2]);
      hero.place(hs.talk[0], hs.talk[2], yaw); hero.groundY = groundAt(hs.talk[0], hs.talk[2]);
      ctx.setCamYaw(yaw); ctx.camReset();
    }
    hermitNext();
  }
  function hermitCam() {
    if (!H.started || H.done || !ctx.hermitSpots) return null;
    const hs = ctx.hermitSpots();
    const ax = hs.alicia[0], az = hs.alicia[2], ay = groundAt(ax, az);
    const sx = hero.x, sz = hero.z, sy = hero.groundY || groundAt(sx, sz);
    // vector from Alicia to Shelly; stand behind-and-to-the-left of Shelly looking right at Alicia (so Alicia is prominently visible above the bottom subtitle!)
    const vx = sx - ax, vz = sz - az, vl = Math.hypot(vx, vz) || 1;
    const ux = vx / vl, uz = vz / vl, px = -uz, pz = ux;
    const cx = sx + ux * 2.1 + px * 1.15, cz = sz + uz * 2.1 + pz * 1.15;
    const cy = Math.max(sy, groundAt(cx, cz)) + 1.72;
    const lx = ax * 0.78 + sx * 0.22, lz = az * 0.78 + sz * 0.22, ly = ay + 1.48;
    return [cx, cy, cz, lx, ly, lz];
  }
  const hermitNear = () => { const a = ctx.hermitAnchor(); return d2(a[0], a[2]) < 7; };

  // =====================================================================
  // action button
  // =====================================================================
  function actionLabel() {
    if (ctx.mode() !== 'foot') return '';
    if (G.talking) return 'NEXT';
    if (H.started && !H.done) return 'NEXT';
    if (legNear()) return 'TAKE MOOSE LEG';
    if (T.state === 'in') {
      const [lx, lz] = tL(hero.x, hero.z); const gy = hero.groundY - TAJ_OFF.y;
      if (T.locked) return '';
      if (T.portalOpen && tokenCount() >= 5 && Math.hypot(lx - MK.hearth[0], lz - MK.hearth[2]) < 2.2) return 'ENTER PORTAL';
      if (T.portalCold && !T.portalOpen && tokenCount() >= 5 && T.paul && Math.hypot(hero.x - T.paul.position.x, hero.z - T.paul.position.z) < 3.0) return 'TALK TO PAUL';
      if (!T.showered && gy > 1.5 && Math.hypot(lx - MK.shower[0], lz - MK.shower[2]) < 2.0) return 'SHOWER';
      if (T.doorL && gy > -0.3 && gy < 1.5 && Math.hypot(lx - 2.5, lz + 12.3) < 2.6 && lz > -12.6) return T.doorsOpen ? 'CLOSE DOORS' : 'OPEN DOORS';
      if (lz > -2.5 && Math.abs(lx) < 1.6) return 'EXIT';
      return '';
    }
    if (B.state === 'out') {
      const d = billDoor();
      if (d && billOpenable() && !ctx.cutscenePlaying() && d2(d.x, d.z) < 3.2) return 'OPEN DOOR';
      if (T.state === 'outside') { const fd = ctx.tajMarker('front_door_interact'); if (fd && d2(fd.x, fd.z) < 3.2) return 'OPEN DOOR'; }
      if (!H.done && hermitReady() && hermitNear() && !H.started) return 'TALK';
      return '';
    }
    if (climb.on) return '';
    if (B.state === 'loft') {
      const [lx, lz] = bL(hero.x, hero.z);
      if (Math.hypot(lx - LADDER_T[0], lz - LADDER_T[1]) < 1.5 || Math.hypot(lx - LOFT_LAND[0], lz - LOFT_LAND[1]) < 1.3) return 'CLIMB DOWN';
      return '';
    }
    if (B.state === 'inside') {
      const [lx, lz] = bL(hero.x, hero.z);
      if (Math.hypot(lx - LADDER_B[0], lz - LADDER_B[1]) < 1.4) return 'CLIMB UP';
      if (Math.hypot(lx - HATCH[0], lz - HATCH[1]) < 1.8) return B.hatchOpen ? 'GO DOWN' : 'OPEN HATCH';
      if (lz < -2.0 && Math.abs(lx + 1.15) < 1.6) return 'EXIT';
      return '';
    }
    if (B.state === 'basement') {
      const [lx, lz] = bL(hero.x, hero.z);
      if (!B.keyTaken && Math.hypot(lx - KEY_SPOT[0], lz - KEY_SPOT[2]) < 2.0) return "TAKE PAUL'S KEY";
      if (Math.hypot(lx - BASE_ENTRY[0], lz - BASE_ENTRY[2]) < 1.6) return 'CLIMB UP';
      return '';
    }
    return '';
  }
  function action() {
    const l = actionLabel(); if (!l) return false;
    if (l === 'NEXT') { if (G.talking) meetingNext(); else hermitNext(); }
    else if (l === 'TAKE MOOSE LEG') takeLeg();
    else if (l === 'TALK') startHermit();
    else if (l === 'OPEN DOOR') { if (B.state === 'out' && T.state === 'outside' && !(billDoor() && billOpenable() && d2(billDoor().x, billDoor().z) < 3.2)) reenterTaj(); else enterBill(); }
    else if (l === 'EXIT') { if (T.state === 'in') exitTaj(); else exitBill(); }
    else if (l === 'OPEN HATCH') openHatch();
    else if (l === 'GO DOWN') enterBasement();
    else if (l === 'CLIMB UP') { if (B.state === 'inside') startClimb(true); else leaveBasement(); }
    else if (l === 'CLIMB DOWN') startClimb(false);
    else if (l === "TAKE PAUL'S KEY") takePaulKey();
    else if (l === 'SHOWER') shower();
    else if (l === 'ENTER PORTAL') completeLevel();
    else if (l === 'TALK TO PAUL') paulReveal(true);
    else if (l === 'OPEN DOORS' || l === 'CLOSE DOORS') { T.doorsOpen = !T.doorsOpen; sfx.crash(0.08); if (T.doorsOpen && !T.coosSaid) { T.coosSaid = true; T.doorOpenT = 0; setTimeout(() => voice('shelly_m4_coos_reveal', 'Shelly', 'How did Coos get in here?'), 900); } }
    return true;
  }

  // =====================================================================
  // per-frame
  // =====================================================================
  let lastMooseDead = false;
  // Dec 20: Bill's cabin doorway. Once the cabin can be entered, the solid cabin collision box gets a gap at the front door
  // (local x -1.15) and walking in through that gap takes Shelly inside, no button needed.
  const billL = (x, z) => { const c = Math.cos(BILL_ROT), sn = Math.sin(BILL_ROT), dx = x - BILL_POS[0], dz = z - BILL_POS[2]; return [c * dx - sn * dz, sn * dx + c * dz]; };
  const billW = (lx, lz) => { const c = Math.cos(BILL_ROT), sn = Math.sin(BILL_ROT); return [BILL_POS[0] + c * lx + sn * lz, BILL_POS[2] - sn * lx + c * lz]; };
  let billGapDone = false;
  function openBillDoorway() {
    if (billGapDone || !ctx.world || B.state !== 'out' || !billOpenable()) return;
    const main = ctx.world.boxes.find((b) => b.house === 'bill_cabin' && b.hx > 1);
    if (!main) return;
    billGapDone = true;
    const mk = (x0, x1, z0, z1) => { const [wx, wz] = billW((x0 + x1) / 2, (z0 + z1) / 2); const b = makeBox(wx, wz, (x1 - x0) / 2, (z1 - z0) / 2, BILL_ROT, 'house'); b.house = 'bill_cabin'; b.billGap = true; return b; };
    const hx = main.hx, hz = main.hz;
    ctx.world.boxes = ctx.world.boxes.filter((b) => b !== main);
    ctx.world.boxes.push(mk(-hx, -1.95, -hz, hz), mk(-0.35, hx, -hz, hz), mk(-1.95, -0.35, -2.2, hz));
  }
  function stepBillWalkIn() {
    if (!billOpenable() || ctx.cutscenePlaying()) return;
    openBillDoorway();
    if (B.state !== 'out' || B.loading || !billGapDone) return;
    const [lx, lz] = billL(hero.x, hero.z);
    if (Math.abs(lx + 1.15) < 0.8 && lz > -3.05 && lz < -1.6) enterBill();
  }
  // Ed truck parked by Four Hands' cabin (Forge 2 world placement), lazy-loaded when Shelly gets near
  const ED = { obj: null, loading: false, pos: [378.0, 2873.8], rotY: 1.5708, box: null };
  function stepEdTruck() {
    if (ED.obj || ED.loading || Math.hypot(hero.x - ED.pos[0], hero.z - ED.pos[1]) > 80) return;
    ED.loading = true;
    load('four_hands_ed_truck_web.glb').then((g) => {
      const o = g.scene.clone(true); o.traverse((x) => { if (/_LOD[1-9]$/.test(x.name) || /_col$/.test(x.name)) x.visible = false; });
      o.position.set(ED.pos[0], groundAt(ED.pos[0], ED.pos[1]), ED.pos[1]); o.rotation.y = ED.rotY; o.name = 'four_hands_ed_truck';
      scene.add(o); ED.obj = o;
      if (ctx.world) { const b = makeBox(ED.pos[0], ED.pos[1], 1.05, 3.0, ED.rotY, 'car'); b.house = 'ed_truck'; ctx.world.boxes.push(b); ED.box = b; }
    }).catch((e) => { console.warn('ed truck failed', e); ED.loading = false; });
  }
  function step(dt) {
    if (M.wait >= 0 && !M.started) { M.wait -= dt; if (M.wait < 0) { if (ctx.cutscenePlaying()) M.wait = 0.5; else startMeanwhile(); } }
    stepTopic(); stepBeats(dt); stepShowerHint(dt); stepGeorgeSpot(dt); stepBillWalkIn(); stepEdTruck(); stepFriendlyGeorge(dt);
    const md = ctx.mooseDead(); if (md && !lastMooseDead) { lastMooseDead = true; dropMooseLeg(); } if (md) lastMooseDead = true;
    if (leg.breakT > 0) { leg.breakT -= dt; if (leg.breakT <= 0 && !leg.broken) breakLeg(); }
    if (leg.swingT > 0 && leg.obj) { leg.swingT -= dt; leg.obj.rotation.x = (leg.restX || 0) + Math.sin(Math.max(0, leg.swingT) / 0.3 * Math.PI) * 1.2; }
    if (T.paulMix && T.paul && T.paul.visible) T.paulMix.update(dt);
    if (T.doorL || T.doorR) {
      const want = T.doorsOpen ? 1 : 0; T.doorK += Math.sign(want - T.doorK) * Math.min(Math.abs(want - T.doorK), dt / 0.9);
      const e = T.doorK * T.doorK * (3 - 2 * T.doorK), D = Math.PI / 180;
      if (T.doorL) T.doorL.rotation.y = T.doorL0 + 100 * D * e;
      if (T.doorR) T.doorR.rotation.y = T.doorR0 - 100 * D * e;
    }
    if (T.state === 'in') {
      if (tokenCount() < 5) { T.portalOpen = false; if (T.portalFx) T.portalFx.visible = false; if (T.keptGlow) T.keptGlow.visible = false; }
      updateTajObjective(false);
    }
    if (T.portalFx && T.portalFx.visible) { T.portalFx.rotation.z += dt * 0.8; T.portalFx.material.opacity = 0.6 + 0.2 * Math.sin(ctx.simT() * 4); }
    // keep the player inside the rooms
    if (B.state === 'inside') { let [lx, lz] = bL(hero.x, hero.z); lx = Math.max(-3.25, Math.min(3.4, lx)); lz = Math.max(-2.65, Math.min(2.65, lz)); const w = bW(lx, 0, lz); hero.x = w.x; hero.z = w.z; }
    if (B.state === 'basement') { let [lx, lz] = bL(hero.x, hero.z); lx = Math.max(-3.0, Math.min(2.4, lx)); lz = Math.max(-1.5, Math.min(1.4, lz)); const w = bW(lx, 0, lz); hero.x = w.x; hero.z = w.z; }
    if (B.state === 'loft') {   // stay on the loft floor (bill_cabin_loft, z -0.85..0.85) and out of the ladder opening (x 1.30..1.86, z 0.13..0.85)
      let [lx, lz] = bL(hero.x, hero.z); lx = Math.max(-3.15, Math.min(3.15, lx)); lz = Math.max(-0.5, Math.min(0.5, lz));
      if (lx > 1.05 && lx < 2.1 && lz > -0.12) lz = -0.12;
      const w = bW(lx, 0, lz); hero.x = w.x; hero.z = w.z;
    }
    stepClimb(dt);
    if (T.state === 'in') tajClamp();
    if (T.state === 'in' && !T.showered && !T.locked) {   // walking into the upstairs shower stall starts the Paul reveal by itself
      const [lx, lz] = tL(hero.x, hero.z);
      if (hero.groundY - TAJ_OFF.y > 1.5 && Math.hypot(lx - MK.shower[0], lz - MK.shower[2]) < 1.3) shower();
    }
  }
  function floorY() {
    if (climb.on) return climbY();
    if (B.state === 'loft') return bt()[1] + LOFT_Y;
    if (B.state === 'inside') return bt()[1] + 0.6;
    if (B.state === 'basement') return bt()[1] - 2.5;
    if (T.state === 'in') { const [lx, lz] = tL(hero.x, hero.z); T.floorL = tajFloor(lx, lz); return TAJ_OFF.y + T.floorL; }
    return null;
  }
  const inScene = () => B.state === 'inside' || B.state === 'loft' || B.state === 'basement' || T.state === 'in';
  function startClimb(up) {
    if (climb.on || B.loading) return;
    if (up && B.state !== 'inside') return; if (!up && B.state !== 'loft') return;
    climb.on = true; climb.t = 0; climb.up = up;
    setBillCols(null);
    sfx.crash(0.05);
  }
  const smooth = (k) => k * k * (3 - 2 * k);
  function climbPose() {   // [lx, ly, lz] along the ladder: bottom -> ladder top -> loft floor beside the opening
    let k = Math.min(1, climb.t / climb.dur); if (!climb.up) k = 1 - k;
    if (k < 0.75) { const u = smooth(k / 0.75); return [LADDER_B[0], 0.6 + (LOFT_Y - 0.6) * u, LADDER_B[1] + (LADDER_T[1] - LADDER_B[1]) * u]; }
    const u = smooth((k - 0.75) / 0.25); return [LADDER_B[0], LOFT_Y, LADDER_T[1] + (LOFT_LAND[1] - LADDER_T[1]) * u];
  }
  function climbY() { return bt()[1] + climbPose()[1]; }
  function stepClimb(dt) {
    if (!climb.on) return;
    climb.t += dt;
    const [lx, , lz] = climbPose(); const w = bW(lx, 0, lz); hero.x = w.x; hero.z = w.z;
    hero.yaw = bt()[3] + (climb.up ? 0 : Math.PI);
    if (climb.t >= climb.dur) {
      climb.on = false;
      if (climb.up) { B.state = 'loft'; const p = bW(LOFT_LAND[0], 0, LOFT_LAND[1]); hero.place(p.x, p.z, bt()[3] + Math.PI); setBillCols('loft'); }
      else { B.state = 'inside'; const p = bW(LADDER_B[0], 0, LADDER_B[1]); hero.place(p.x, p.z, bt()[3]); setBillCols('ground'); }
      ctx.camReset();
    }
  }
  function onTajChaseEnd() { enterTaj(); }

  // ---------- Polish pass: friendly post-fight George outside the Taj at george_npc_spot ----------
  // After the boss fight the gameplay George (nose-back model) and his dogs are hidden. Once the stairs chase ends, George stands at
  // george_npc_spot as a friendly NPC: back on his no-nose model (his nose came off on the stairs), grounded, facing the Taj entrance,
  // never hostile, no boss bar / boss music.
  const GF = { on: false, spot: null, loading: false, model: null };
  function faceTajEntrance(spot) {
    const fd = ctx.tajMarker && (ctx.tajMarker('front_door_interact') || ctx.tajMarker('chase_end_stairs_bottom'));
    if (fd && Math.hypot(fd.x - spot.x, fd.z - spot.z) > 0.3) return Math.atan2(fd.x - spot.x, fd.z - spot.z);
    return spot.yaw || 0;
  }
  function showFriendlyGeorge() {
    const g = GR.george, spot = GF.spot; if (!g || !spot) return;
    g.x = spot.x; g.z = spot.z; g.hp = g.maxHp || GEORGE_HP; g.o.rotation.set(0, faceTajEntrance(spot), 0);
    g.o.position.set(spot.x, spot.y != null ? spot.y : groundAt(spot.x, spot.z), spot.z);
    g.o.visible = T.state !== 'in';   // he waits outside; hidden while Shelly is inside the Taj interior
    gAnim(g, 'idle');
    for (const d of GR.dogs) if (d) d.o.visible = false;
  }
  async function placeFriendlyGeorge(spot) {
    if (!spot) return false;
    GF.spot = spot; GF.on = true;
    story.georgeBossDone = true;
    GR.fight = false; GR.over = true;
    document.body.classList.remove('fight', 'george');
    resetShotState(); updateGeorgeHud();
    if (!GR.george) {
      if (GF.loading) return true; GF.loading = true;
      try { const gg = await loadM('george_web.glb'); GR.george = mkActor(gg, spot.x, spot.z, spot.yaw || 0); GR.george.kind = 'george'; GR.george.maxHp = GEORGE_HP; GR.model = 'george_web.glb'; GR.nose = false; }
      catch (e) { console.warn('friendly george failed', e); }
      GF.loading = false;
    } else if (GR.nose && GR.model !== 'george_web.glb') {
      try { const gg = await loadM('george_web.glb'); const old = GR.george; const n = mkActor(gg, old.x, old.z, old.o.rotation.y); n.kind = 'george'; n.maxHp = old.maxHp || GEORGE_HP; scene.remove(old.o); GR.george = n; GR.nose = false; GR.model = 'george_web.glb'; }
      catch (e) { console.warn('friendly george model swap failed', e); if (GR.george) GR.george.o.traverse((o) => { if (/^george_nose/.test(o.name)) o.visible = false; }); }
    }
    if (GF.on) showFriendlyGeorge();
    return true;
  }
  function stepFriendlyGeorge(dt) {
    if (!GF.on) return;
    if (!story.georgeBossDone) { GF.on = false; if (GR.george) GR.george.o.visible = false; return; }
    const g = GR.george; if (!g || !GF.spot) return;
    g.mix.update(dt);
    const wantVisible = T.state !== 'in';
    if (g.o.visible !== wantVisible) g.o.visible = wantVisible;
    if (!wantVisible) return;
    g.o.position.y = GF.spot.y != null ? GF.spot.y : groundAt(g.x, g.z);
    const gd = Math.hypot(hero.x - g.x, hero.z - g.z);
    turnTo(g.o, gd < 7 ? Math.atan2(hero.x - g.x, hero.z - g.z) : faceTajEntrance(GF.spot), dt);   // looks at Shelly up close, otherwise at the Taj door
    // Bonus: friendly post-fight George talks when Shelly walks up (george_m4_after_01, then _02, rotating).
    // Cooldown ~20 s plus walk-away re-arm, so standing next to him never repeats.
    GF.afterCool = Math.max(0, (GF.afterCool || 0) - dt);
    if (GF.afterArmed === undefined) GF.afterArmed = true;
    if (gd > 12) GF.afterArmed = true;
    if (gd < 5 && GF.afterArmed && GF.afterCool <= 0 && ctx.mode() === 'foot' && !ctx.cutscenePlaying() && !hero.dead) {
      const sub = document.getElementById('subtitle');
      if (!(sub && sub.classList.contains('show') && sub.dataset.key && !/^george_m4_after/.test(sub.dataset.key))) {
        GF.afterArmed = false; GF.afterCool = 20;
        const key = (GF.afterI || 0) % 2 === 0 ? 'george_m4_after_01' : 'george_m4_after_02'; GF.afterI = (GF.afterI || 0) + 1;
        say(key); (GF.afterLog = GF.afterLog || []).push(key);
      }
    }
  }
  // ---------- Polish pass: restore the Taj interior checkpoint saved after level2_taj_stairs_chase ----------
  async function restoreTajCheckpoint() {
    const cp = story.checkpoint;
    if (cp === 'taj_interior_entry') {
      story.georgeBossDone = true; story.tajChaseDone = true;
      if (!GF.on) { const gs = ctx.tajMarker && ctx.tajMarker('george_npc_spot'); if (gs) placeFriendlyGeorge({ x: gs.x, y: gs.y, z: gs.z, yaw: gs.yaw }); }
      if (ctx.stopMusic) ctx.stopMusic();
      await enterTaj();   // loads Paul's interior on first use, places Shelly at interior_entry, music stays silent, objective = next Taj step
      story.stage = 'tajInterior';
      updateTajObjective(true);
      return true;
    }
    if (cp === 'taj_paul_reveal') {
      if (ctx.stopMusic) ctx.stopMusic();
      if (T.state !== 'in') await enterTaj();
      if (T.state === 'in' && T.showered) {
        const p = tW(-0.95, 0, -9.15); hero.place(p.x, p.z, 3.534); hero.groundY = TAJ_OFF.y; ctx.setCamYaw(3.534); ctx.camReset();
        updateTajObjective(true);
      }
      return true;
    }
    return false;
  }


  // interior cameras: behind Shelly (opposite camYaw), clamped inside the room so walls never block the view
  function cam() {
    const yaw = ctx.camYaw(), gy = hero.groundY || 0;
    const back = [-Math.sin(yaw), -Math.cos(yaw)];
    if (T.state === 'in') {
      const [hx, hz] = tL(hero.x, hero.z); const fl = T.floorL || 0;
      let cx = hx + back[0] * 3.6, cz = hz + back[1] * 3.6;
      if (fl > -0.3 && fl < 1.5) {   // main floor: over-the-shoulder behind Shelly looking into the great room
        cx = hx + back[0] * 2.6; cz = hz + back[1] * 2.6;
        cx = Math.max(-5.8, Math.min(5.8, cx)); cz = Math.max(-12.0, Math.min(-0.3, cz));
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        return [TAJ_OFF.x + cx, gy + 2.0, TAJ_OFF.z + cz, hero.x + fx * 1.8, gy + 1.35, hero.z + fz * 1.8];
      }
      if (fl > 1.5) { cx = Math.max(-1.8, Math.min(6.3, cx)); cz = Math.max(-4.7, Math.min(1.6, cz)); }
      else if (fl < -0.3) { cx = Math.max(-2.4, Math.min(6.4, cx)); cz = Math.max(-9.0, Math.min(0.0, cz)); }
      else { cx = Math.max(-6.3, Math.min(6.3, cx)); cz = Math.max(-12.3, Math.min(1.8, cz)); }
      return [TAJ_OFF.x + cx, gy + 2.6, TAJ_OFF.z + cz, hero.x, gy + 1.2, hero.z];
    }
    const [hx, hz] = bL(hero.x, hero.z);
    if (B.state === 'loft' || (climb.on && climb.up && climb.t > climb.dur * 0.5) || (climb.on && !climb.up && climb.t < climb.dur * 0.5)) {
      // up in the loft: look along the loft from one end, under the ridge
      const ex = hx >= 0 ? -1 : 1; let cx = hx + ex * 2.6; cx = Math.max(-3.2, Math.min(3.2, cx));
      const cz = Math.max(-0.6, Math.min(0.6, hz * 0.5));
      const w = bW(cx, 0, cz);
      return [w.x, bt()[1] + LOFT_Y + 1.35, w.z, hero.x, bt()[1] + LOFT_Y + 1.0, hero.z];
    }
    if (B.state === 'basement') {
      // Smooth-follow along the +Z wall cleanly below the cellar ceiling/hatch beam (y = gy + 1.48), aiming 88% at Shelly
      const cx = Math.max(-2.0, Math.min(1.9, hx * 0.45 + 0.95));
      const cz = 1.38;
      const w = bW(cx, 0, cz);
      const t = bW(0.15, 0, -0.8);
      return [w.x, gy + 1.48, w.z, hero.x * 0.88 + t.x * 0.12, gy + 0.95, hero.z * 0.88 + t.z * 0.12];
    }
    const r = bt()[3]; const c = Math.cos(r), sn = Math.sin(r);
    let bx = c * back[0] - sn * back[1], bz = sn * back[0] + c * back[1];
    let cx = hx + bx * 3.0, cz = hz + bz * 3.0;
    cx = Math.max(-3.3, Math.min(3.45, cx)); cz = Math.max(-2.0, Math.min(2.7, cz));
    if (Math.hypot(cx - hx, cz - hz) < 1.3) cz = Math.min(2.7, hz + 1.8);
    const w = bW(cx, 0, cz);
    // interior v4: the loft floor (underside 2.94) hangs over the middle of the cabin, so keep the ground-floor camera below it
    let cy = gy + 2.6;
    if (cz > -1.1 && cz < 1.1) cy = Math.min(cy, bt()[1] + 2.7);
    return [w.x, cy, w.z, hero.x, gy + 1.1, hero.z];
  }
  return {
    cam, topicDone: () => topic.done, placeFriendlyGeorge, restoreTajCheckpoint, friendlyGeorge: () => ({ on: GF.on, spot: GF.spot, model: GR.model, g: GR.george ? { visible: GR.george.o.visible, pos: GR.george.o.position.toArray().map((v) => +v.toFixed(2)), yaw: +GR.george.o.rotation.y.toFixed(3), ground: +groundAt(GR.george.x, GR.george.z).toFixed(2) } : null, dogs: GR.dogs.map((d) => d.o.visible), fight: GR.fight }),
    step, action, actionLabel, floorY, inScene, isFixedCam: () => B.state === 'basement' || B.state === 'loft', sceneState: () => B.state + '/' + T.state, onTajChaseEnd,
    locked: () => !!(T.locked || H.locked || G.talking || B.loading || climb.on),
    target: georgeTarget, georgeRespawn,
    holdsLeg: () => leg.held,
    swingLeg, punchDogs,
    inDogFight: () => !!GR.fight,
    punchGeorgeBoss, startGeorgeNoseBack, georgeDodge, hermitCam,
    georgeGuard: () => ({ talking: G.talking, i: G.i, cool: +G.cool.toFixed(1), armed: G.armed, tg: [+TG.x.toFixed(2), +TG.z.toFixed(2), +TG.yaw.toFixed(3)], dogs: TG_DOGS.map((d) => [+d.x.toFixed(2), +d.z.toFixed(2)]), mode: ctx.mode(), bstate: B.state, tstate: T.state, g: GR.george ? [GR.george.x, GR.george.z, GR.george.o.position.y] : null }),
    georgeBoss: () => ({ started: GR.started, done: GR.done, fight: GR.fight, over: GR.over, model: GR.model, nose: GR.nose, george: GR.george ? [GR.george.hp, GR.george.maxHp, GR.george.o.visible] : null, dogs: GR.dogs.map((d) => [d.hp, d.o.visible]), shot: { state: GR.shot.state, t: +GR.shot.t.toFixed(2), cool: +GR.shot.cool.toFixed(2), locked: GR.shot.locked, fired: GR.shot.fired, dodged: GR.shot.dodged, hits: GR.shot.hits } }),
    camHint: () => (T.state === 'in' ? 'taj' : B.state !== 'out' ? 'bill' : null),
    debug: {
      topic: () => ({ ...topic }), pick: (id) => pickTopic(id),
      leg: () => ({ dropped: leg.dropped, held: leg.held, uses: leg.uses, broken: leg.broken, pos: leg.obj ? leg.obj.position.toArray().map((v) => +v.toFixed(2)) : null }),
      ed: () => ({ loaded: !!ED.obj, pos: ED.obj ? ED.obj.position.toArray().map((v) => +v.toFixed(2)) : null, ground: +groundAt(ED.pos[0], ED.pos[1]).toFixed(2), box: !!ED.box }),
      billGap: () => billGapDone,
      bill: () => ({ state: B.state, climbing: climb.on, heroL: bL(hero.x, hero.z).map((v) => +v.toFixed(2)), gy: +hero.groundY.toFixed(2), baseY: +bt()[1].toFixed(2), cols: billCols ? billCols.length : 0, label: actionLabel(), hatchOpen: B.hatchOpen, keyTaken: B.keyTaken, interior: !!B.interior, basement: !!B.basement, openable: billOpenable() }),
      taj: () => ({ water: W.on, explored: !!T.explored, coosSaid: !!T.coosSaid, callDone: !!T.callDone, hintDone: !!T.hintDone, local: tL(hero.x, hero.z).map((v) => +v.toFixed(2)), gy: +(hero.groundY - TAJ_OFF.y).toFixed(2), label: actionLabel(), locked: !!T.locked, state: T.state, loaded: !!T.obj, showered: T.showered, fell: T.fell, paulStage: T.paulStage, portalOpen: T.portalOpen, complete: T.complete, doorsOpen: !!T.doorsOpen, doorK: +(T.doorK || 0).toFixed(2), doorDeg: [T.doorL ? +((T.doorL.rotation.y - T.doorL0) * 180 / Math.PI).toFixed(1) : null, T.doorR ? +((T.doorR.rotation.y - T.doorR0) * 180 / Math.PI).toFixed(1) : null], doorCols: T.obj ? ['canyon_door_left_col', 'canyon_door_right_col'].map((n) => { const o = T.obj.getObjectByName(n); return o ? o.visible : 'missing'; }) : null, beats: beatQ.length, heroL: tL(hero.x, hero.z).map((v) => +v.toFixed(2)), floor: +(hero.groundY - TAJ_OFF.y).toFixed(2) }),
      hermit: () => ({ started: H.started, done: H.done, i: H.i, ready: hermitReady() }),
      meanwhile: () => ({ started: M.started, done: M.done, wait: M.wait, skipped: M.result ? !!M.result.skipped : null, endState: M.result ? !!M.result.endState : null, bedMoved: M.bedMoved, bedShift: +M.bedShift.toFixed(3), actors: M.actors.length, actorParents: M.actors.map((o) => o.parent && o.parent.name), meanwhileDone: !!story.meanwhileDone, storyStep: story.storyStep || null, hermitLocked: !!H.locked }),
      startMeanwhile: () => startMeanwhile(),
      meanwhileActors: () => {
        const m = B.interior || adoptedInterior(); if (m) m.updateMatrixWorld(true);
        return M.actors.map((o) => {
          o.updateMatrixWorld(true);
          let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) { vis = false; break; }
          const box = new THREE.Box3().setFromObject(o); const sz = box.getSize(new THREE.Vector3());
          const mn = m ? m.worldToLocal(box.min.clone()) : null, mx = m ? m.worldToLocal(box.max.clone()) : null;
          let meshes = 0, hidden = 0, skinned = 0; o.traverse((c) => { if (c.isMesh) { meshes++; if (!c.visible) hidden++; if (c.isSkinnedMesh) skinned++; } });
          return { name: o.name, parent: o.parent && o.parent.name, visible: o.visible, visInHierarchy: vis, world: o.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), size: sz.toArray().map((v) => +v.toFixed(2)), localMin: mn && mn.toArray().map((v) => +v.toFixed(2)), localMax: mx && mx.toArray().map((v) => +v.toFixed(2)), meshes, hidden, skinned, scale: o.scale.toArray().map((v) => +v.toFixed(2)) };
        });
      },
      bW: (lx, lz) => { const p = bW(lx, 0, lz); return [p.x, p.z]; }, tW: (lx, lz) => [TAJ_OFF.x + lx, TAJ_OFF.z + lz],
      spots: { BILL_ENTRY, HATCH, BASE_ENTRY, KEY_SPOT, MK },
    },
  };
}
