import * as THREE from 'three';

// Four Hands Guitar Hero-style chase (missions.md Mission 2 step 6, FINAL Dec 19 2026).
// Shelly runs on rails; 4 letter drops fall down a lane to a tap zone. Tap on time = hit, otherwise Four Hands catches him.
export function createChaseGame(ctx) {
  const { scene, loader, BASE, hero, say, groundAt } = ctx;
  const DROPS = [30, 60, 90, 120];          // metres along the chase route (chase ends at 150 m)
  const LEAD = 22;                          // a drop appears this many metres before its point
  const LATE = 7;                                                   // missed once Shelly is this far past the point
  const LETTERS = ['A', 'B', 'C', 'D'];
  const G = { on: false, next: 0, note: null, caught: false, caughtT: 0, fhState: 'run', fhT: 0, tries: 0, hits: [], box: null, boxT: -1, jigs: null, log: [] };

  // ---------- UI ----------
  const ui = document.createElement('div'); ui.id = 'chaseLane';
  ui.style.cssText = 'position:fixed;right:10px;top:24%;bottom:23%;width:74px;z-index:12;display:none;border-radius:16px;background:linear-gradient(rgba(0,0,0,.55),rgba(0,0,0,.25));border:2px solid rgba(255,255,255,.25);overflow:hidden;pointer-events:none';
  const zone = document.createElement('div');
  zone.style.cssText = 'position:absolute;left:6px;right:6px;bottom:8px;height:58px;border-radius:12px;border:3px solid #ffe14d;background:rgba(255,225,77,.18);box-shadow:0 0 14px rgba(255,225,77,.6)';
  ui.appendChild(zone);
  const noteEl = document.createElement('div');
  noteEl.style.cssText = 'position:absolute;left:9px;width:56px;height:56px;border-radius:50%;display:none;align-items:center;justify-content:center;font:900 28px system-ui;color:#fff;background:#e0413a;border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.5)';
  ui.appendChild(noteEl);
  document.body.appendChild(ui);
  const tap = document.createElement('button'); tap.id = 'chaseTap'; tap.textContent = 'TAP';
  tap.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);width:150px;height:150px;border-radius:50%;z-index:13;display:none;font:900 34px system-ui;color:#fff;background:radial-gradient(#ff7a3d,#d62828);border:5px solid #fff;box-shadow:0 6px 18px rgba(0,0,0,.5);touch-action:none';
  tap.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); hitTap(); });
  document.body.appendChild(tap);
  const flash = document.createElement('div'); flash.id = 'chaseFlash';
  flash.style.cssText = 'position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:14;display:none;font:900 40px system-ui;color:#ffe14d;text-shadow:0 3px 6px #000;pointer-events:none';
  document.body.appendChild(flash);
  let flashT = 0;
  const showFlash = (t, c) => { flash.textContent = t; flash.style.color = c; flash.style.display = 'block'; flashT = 0.8; };

  function showUI(v) { ui.style.display = v ? 'block' : 'none'; tap.style.display = v ? 'block' : 'none'; if (!v) noteEl.style.display = 'none'; }

  // ---------- tackle box (lazy) ----------
  let boxP = null;
  function loadBox() { if (!boxP) boxP = loader.loadAsync(BASE + 'tackle_box_web.glb').catch((e) => { console.warn('tackle box failed', e); return null; }); return boxP; }
  async function tipBox(aheadM, side) {
    const g = await loadBox(); if (!g) return;
    if (G.box) { G.box.removeFromParent(); }
    const o = g.scene.clone(true); G.box = o;
    const [x, z, yaw] = ctx.pointAhead(aheadM, side);
    o.position.set(x, groundAt(x, z), z); o.rotation.set(0, yaw, 0); o.scale.setScalar(2.2);
    scene.add(o);
    G.lid = o.getObjectByName('lid_hinge'); G.tray = o.getObjectByName('tray_cantilever'); G.jigs = o.getObjectByName('spilled_jigs');
    if (G.jigs) { G.jigs.visible = false; G.jigHome = G.jigs.children.map((j) => j.position.clone()); }
    G.boxT = 0;
  }
  function stepBox(dt) {
    if (!G.box || G.boxT < 0) return;
    G.boxT += dt; const t = G.boxT;
    const k = Math.min(1, t / 0.45);
    G.box.rotation.z = k * Math.PI / 2 * 0.9;            // tips over on its side
    if (t > 0.3) {
      const o = Math.min(1, (t - 0.3) / 0.4);
      if (G.lid) G.lid.rotation.x = -110 * Math.PI / 180 * o;
      if (G.tray) G.tray.rotation.x = -60 * Math.PI / 180 * o;
    }
    if (t > 0.45 && G.jigs) {
      G.jigs.visible = true;
      const o = Math.min(1, (t - 0.45) / 0.6);
      G.jigs.children.forEach((j, i) => { const h = G.jigHome[i]; j.position.set(h.x * o, h.y + Math.sin(o * Math.PI) * 0.25, h.z * o); j.rotation.y = o * (i * 1.7); });
    }
  }

  // ---------- Four Hands reactions ----------
  const FH = () => ctx.fourHands;
  function fhReact(kind) { G.fhState = kind; G.fhT = 0; }
  function stepFH(dt) {
    const f = FH(); if (!f.group) return;
    if (G.fhState === 'run' || G.fhState === 'caught') { if (G.fhState === 'run') f.group.rotation.x = 0; return; }
    G.fhT += dt;
    if (G.fhState === 'dodge') {   // sidestep
      const k = Math.sin(Math.min(1, G.fhT / 1.0) * Math.PI); f.group.rotation.z = k * 0.45;
      if (G.fhT > 1.0) { f.group.rotation.z = 0; G.fhState = 'run'; }
    } else if (G.fhState === 'trip') {
      const k = G.fhT < 0.35 ? G.fhT / 0.35 : G.fhT < 1.3 ? 1 : Math.max(0, 1 - (G.fhT - 1.3) / 0.5);
      f.group.rotation.x = k * Math.PI / 2 * 0.95;
      if (G.fhT > 1.8) { f.group.rotation.x = 0; G.fhState = 'run'; }
    } else if (G.fhState === 'wipeout') {
      const k = Math.min(1, G.fhT / 0.5); f.group.rotation.x = -k * Math.PI / 2;   // flat on his back
    }
  }

  // ---------- flow ----------
  function start() {
    G.on = true; G.next = 0; G.caught = false; G.fhState = 'run'; G.hits = []; G.tries++;
    if (FH().group) { FH().group.rotation.x = 0; FH().group.rotation.z = 0; }
    if (G.box) { G.box.removeFromParent(); G.box = null; G.boxT = -1; }
    loadBox(); showUI(true);
  }
  let lineQ = [], lineT = 0;
  function queueLines(list) { if (lineT > 0.3 || lineQ.length) lineQ.push(...list); else { lineQ = list.slice(); lineT = 0; } }   // keep lines still waiting
  let lineWall = 0;
  function stepLines(dt) {   // real seconds, so slow phone frames don't stretch the gaps between lines
    const now = performance.now(); if (lineWall) dt = Math.min(0.5, (now - lineWall) / 1000); lineWall = now;
    lineT -= dt; if (!lineQ.length || lineT > 0) return;
    const k = lineQ.shift(); G.log.push(k); lineT = say(k) + 0.25;
  }
  function hitTap() {
    if (!G.on || G.caught) return false;
    const prog = ctx.progress();
    if (G.note == null) { return false; }
    const at = DROPS[G.note];
    if (prog < at - LEAD * 0.45 || prog > at + LATE) { return false; }   // too early: ignore
    const i = G.note; G.note = null; noteEl.style.display = 'none'; G.next = i + 1; G.hits.push(i + 1);
    showFlash('NICE!', '#ffe14d'); ctx.sfx && ctx.sfx.hit && ctx.sfx.hit(0.4);
    if (i === 0) { fhReact('dodge'); queueLines(['fourhands_m4_chase_sales']); }
    else if (i === 1) { fhReact('trip'); queueLines(['shelly_m4_chase_consequence', 'fourhands_m4_chase_cockzilla']); }
    else if (i === 2) { fhReact('trip'); tipBox(2.5, 0.4); queueLines(['fourhands_m4_chase_jigs']); }
    else if (i === 3) {
      fhReact('wipeout'); G.on = false; showUI(false);
      const d = say('fourhands_m4_chase_pretty');
      G.prettyT = performance.now(); G.pendingEnd = true;   // wait for the pretty line, then the out-of-breath scene
    }
    return true;
  }
  function miss() {
    if (G.caught) return;
    G.caught = true; G.caughtT = 0; G.note = null; noteEl.style.display = 'none'; showUI(false);
    G.fhState = 'caught';
    showFlash('CAUGHT!', '#ff5a4a');
    const id = ctx.caughtCutsceneId && ctx.caughtCutsceneId();
    // with the catch cutscene the scene itself plays the caught line (no double play)
    const d = id ? 0 : say('fourhands_m4_chase_caught');
    G.caughtWait = Math.max(2.2, d + 0.4);
    // hook: a catch/death cutscene can plug in here later (window.__game.chaseCaughtCutscene = 'cutscene_id')
    if (id) ctx.playCaughtCutscene(id, () => reset());
    G.useCutscene = !!id;
  }
  function reset() {
    G.caught = false; G.useCutscene = false;
    ctx.restartChase();
    start();
  }
  function step(dt) {
    stepBox(dt); stepFH(dt); stepLines(dt);
    if (G.pendingEnd && !lineQ.length && lineT <= 0.2) { G.pendingEnd = false; ctx.finishChase(); }
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) flash.style.display = 'none'; }
    if (G.caught) {
      G.caughtT += dt;
      if (!G.useCutscene && G.caughtT > G.caughtWait) reset();
      return;
    }
    if (!G.on || !ctx.chaseActive()) { if (!G.on) showUI(false); return; }
    showUI(true);
    const prog = ctx.progress();
    if (G.next < DROPS.length) {
      const at = DROPS[G.next];
      if (G.note == null && prog >= at - LEAD) { G.note = G.next; noteEl.textContent = LETTERS[G.note]; }
      if (G.note != null) {
        if (prog > at + LATE) { miss(); return; }
        // lane: note falls from the top to the tap zone (bottom) and reaches it at the drop point
        const k = (prog - (at - LEAD)) / LEAD;           // 0 at appear, 1 at the point, >1 late
        const H = ui.clientHeight || 400;
        const yZone = H - 8 - 58;
        const y = Math.min(H - 56, k * yZone);
        noteEl.style.display = 'flex'; noteEl.style.top = y + 'px';
        const inWindow = prog >= at - LEAD * 0.45 && prog <= at + LATE;
        zone.style.borderColor = inWindow ? '#7dff6a' : '#ffe14d';
        noteEl.style.background = inWindow ? '#2faa3a' : '#e0413a';
      }
    }
  }
  const running = () => G.on && !G.caught;
  return {
    start, step, hitTap, running, caught: () => G.caught,
    blocksEnd: () => (G.on && G.next < DROPS.length) || G.pendingEnd,   // the chase cannot end before drop 4 and its lines are done
    linesBusy: () => lineQ.length > 0 || lineT > 0.3,
    fhBusy: () => G.fhState === 'trip' || G.fhState === 'wipeout' || G.fhState === 'caught',
    stop() { G.on = false; showUI(false); },
    debug: () => ({ on: G.on, next: G.next, note: G.note, caught: G.caught, hits: G.hits.slice(), tries: G.tries, fhState: G.fhState, box: !!G.box, boxT: +G.boxT.toFixed(2), jigsVisible: !!(G.jigs && G.jigs.visible), lidX: G.lid ? +G.lid.rotation.x.toFixed(2) : null, progress: +ctx.progress().toFixed(1), log: G.log.slice(), boxPos: G.box ? G.box.position.toArray().map(v=>+v.toFixed(1)) : null, hero: ctx.heroPos ? ctx.heroPos() : null, drops: DROPS }),
  };
}
