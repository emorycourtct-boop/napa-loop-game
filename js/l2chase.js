import * as THREE from 'three';

// Four Hands Guitar Hero-style chase (missions.md Mission 2 step 6).
// Dec 20 overhaul (Lenny): the mini-game IS the whole chase scene. Shelly runs on rails by himself (no player steering);
// the note track is timed in seconds (not by distance). After each of the 4 drops the track pauses and hides, and a
// cutaway beat cutscene plays (an MP4 if wired, otherwise a lit 3D cutaway). After beat 4 -> out-of-breath -> sunrise.
// A missed note = caught -> catch cutscene -> the mini-game restarts from drop 1 (never back to manual running).

// ---------------------------------------------------------------------------
// Cutaway cutscene hook table (one slot per drop, beats 0..3).
// Cutscene Director: drop the approved clip at the path below (relative to web/) and set "video: true" for that beat.
// Until then the game plays the built-in 3D cutaway (no file request, so no 404s).
// Spec for the clips: H.264 MP4 + AAC audio, portrait 1080x1920 (or 720x1280), 30 fps, 4-8 s, starts on a keyframe.
// The clip's own audio plays; game dialogue for that beat is NOT played on top when a clip is used.
// ---------------------------------------------------------------------------
export const CHASE_BEAT_CUTSCENES = [
  { beat: 0, cutscene: 'level2_chase_beat_1', video: false, src: 'cutscenes/l2_chase_beat1.mp4', title: 'DROP 1: FOUR HANDS DODGES', lines: ['fourhands_m4_chase_sales'], action: 'dodge', minS: 4.0 },
  { beat: 1, cutscene: 'level2_chase_beat_2', video: false, src: 'cutscenes/l2_chase_beat2.mp4', title: 'DROP 2: FOUR HANDS TRIPS', lines: ['shelly_m4_chase_consequence', 'fourhands_m4_chase_cockzilla'], action: 'trip', minS: 4.0 },
  { beat: 2, cutscene: 'level2_chase_beat_3', video: false, src: 'cutscenes/l2_chase_beat3.mp4', title: "DROP 3: NOT MY JIGS!", lines: ['fourhands_m4_chase_jigs'], action: 'jigs', minS: 4.0 },
  { beat: 3, cutscene: 'level2_chase_beat_4', video: false, src: 'cutscenes/l2_chase_beat4.mp4', title: 'DROP 4: FOUR HANDS WIPEOUT', lines: ['fourhands_m4_chase_pretty'], action: 'wipeout', minS: 3.0 },
];

export function createChaseGame(ctx) {
  const { scene, loader, BASE, hero, say, groundAt } = ctx;
  const NOTE_GAP = 2.4;        // seconds of running before the next note starts falling
  const NOTE_FALL = 2.6;       // seconds for a note to fall from the top to the tap zone
  const LATE = 0.75;           // seconds after reaching the zone before it counts as missed
  const LETTERS = ['A', 'B', 'C', 'D'];
  const G = { on: false, next: 0, note: null, noteT: 0, gapT: 0, caught: false, caughtT: 0, fhState: 'run', fhT: 0, tries: 0, hits: [],
    box: null, boxT: -1, jigs: null, log: [], cut: null, paused: false, finished: false };

  // ---------- styles (scoped ids; does not touch css/style.css) ----------
  const st = document.createElement('style');
  st.textContent = 'body.ghcut #hud > *:not(#subtitle), body.ghcut #minimap, body.ghcut #l2Arrow { visibility: hidden; }\nbody.ghchase #joyZone, body.ghchase #btnSprint, body.ghchase #btnAttack, body.ghchase #btnAction { display: none !important; }';
  document.head.appendChild(st);

  // ---------- UI: rhythm highway ----------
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

  // ---------- UI: cutaway title + skip (3D cutaway only; MP4 has its own) ----------
  const title = document.createElement('div'); title.id = 'chaseBeatTitle';
  title.style.cssText = 'position:fixed;left:50%;bottom:calc(max(18px, env(safe-area-inset-bottom)) + 26px);transform:translateX(-50%);z-index:16;display:none;padding:8px 16px;border-radius:12px;background:rgba(0,0,0,.62);font:900 19px system-ui;color:#ffe14d;text-shadow:0 2px 4px #000;white-space:nowrap;pointer-events:none;letter-spacing:.5px';
  document.body.appendChild(title);
  const skip = document.createElement('button'); skip.id = 'chaseBeatSkip'; skip.textContent = 'SKIP ▶';
  skip.style.cssText = 'position:fixed;right:max(14px, env(safe-area-inset-right));top:calc(max(14px, env(safe-area-inset-top)) + 64px);z-index:17;display:none;padding:10px 16px;border-radius:12px;border:2px solid rgba(255,255,255,.8);background:rgba(0,0,0,.6);font:900 15px system-ui;color:#fff;touch-action:none';
  skip.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); endCutaway(true); });
  document.body.appendChild(skip);

  // ---------- UI: MP4 player ----------
  const vidWrap = document.createElement('div'); vidWrap.id = 'chaseBeatVideo';
  vidWrap.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;background:#000';
  const vid = document.createElement('video'); vid.playsInline = true; vid.setAttribute('playsinline', ''); vid.preload = 'auto';
  vid.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#000';
  const vskip = document.createElement('button'); vskip.id = 'chaseBeatVideoSkip'; vskip.textContent = 'SKIP ▶';
  vskip.style.cssText = 'position:absolute;right:max(14px, env(safe-area-inset-right));top:max(14px, env(safe-area-inset-top));padding:10px 16px;border-radius:12px;border:2px solid rgba(255,255,255,.8);background:rgba(0,0,0,.6);font:900 15px system-ui;color:#fff';
  vidWrap.append(vid, vskip); document.body.appendChild(vidWrap);

  function showUI(v) { ui.style.display = v ? 'block' : 'none'; tap.style.display = v ? 'block' : 'none'; if (!v) noteEl.style.display = 'none'; }

  // ---------- tackle box (lazy) ----------
  let boxP = null;
  function loadBox() { if (!boxP) boxP = loader.loadAsync(BASE + 'tackle_box_web.glb').catch((e) => { console.warn('tackle box failed', e); return null; }); return boxP; }
  async function tipBox(aheadM, side) {
    const g = await loadBox(); if (!g || !G.cut) return;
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
    G.box.rotation.z = k * Math.PI / 2 * 0.9;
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
    if (G.fhState === 'dodge') {
      const k = Math.sin(Math.min(1, G.fhT / 1.0) * Math.PI); f.group.rotation.z = k * 0.45;
      if (G.fhT > 1.0) { f.group.rotation.z = 0; G.fhState = 'run'; }
    } else if (G.fhState === 'trip') {
      const k = G.fhT < 0.35 ? G.fhT / 0.35 : G.fhT < 1.3 ? 1 : Math.max(0, 1 - (G.fhT - 1.3) / 0.5);
      f.group.rotation.x = k * Math.PI / 2 * 0.95;
      if (G.fhT > 1.8) { f.group.rotation.x = 0; G.fhState = 'run'; }
    } else if (G.fhState === 'wipeout') {
      const k = Math.min(1, G.fhT / 0.5); f.group.rotation.x = -k * Math.PI / 2;
    }
  }

  // ---------- dialogue queue ----------
  let lineQ = [], lineT = 0, lineWall = 0;
  function queueLines(list) { lineQ = list.slice(); lineT = 0; }
  function stepLines(dt) {
    const now = performance.now(); if (lineWall) dt = Math.min(0.5, (now - lineWall) / 1000); lineWall = now;
    lineT -= dt; if (!lineQ.length || lineT > 0) return;
    const k = lineQ.shift(); G.log.push(k); lineT = (say(k) || 2) + 0.25;
  }
  const linesDone = () => !lineQ.length && lineT <= 0.2;

  // ---------- flow ----------
  function start() {
    G.on = true; G.next = 0; G.note = null; G.gapT = 0; G.caught = false; G.fhState = 'run'; G.hits = []; G.tries++; G.paused = false; G.finished = false;
    if (FH().group) { FH().group.rotation.x = 0; FH().group.rotation.z = 0; }
    if (G.box) { G.box.removeFromParent(); G.box = null; G.boxT = -1; }
    loadBox(); showUI(true); document.body.classList.add('ghchase');
  }

  // ---------- cutaway beat cutscenes ----------
  function playBeatCutscene(beatIndex, onDone) {
    const slot = CHASE_BEAT_CUTSCENES[beatIndex];
    G.cut = { i: beatIndex, slot, t: 0, onDone, video: false, wall: performance.now() };
    G.paused = true; G.note = null; showUI(false); flash.style.display = 'none';
    document.body.classList.add('ghcut');
    ctx.cutaway && ctx.cutaway(true, beatIndex);
    if (slot.cutscene && ctx.playBeatScene) {   // Dec 20: the approved in-engine GLB cutaway beats (Cutscene Director v1)
      G.cut.scene = true;
      ctx.playBeatScene(slot.cutscene, beatIndex, () => endCutaway(false), () => { if (G.cut) { G.cut.scene = false; start3D(slot); } });
      return;
    }
    if (slot.video) { playVideo(slot); return; }
    start3D(slot);
  }
  function start3D(slot) {
    title.textContent = slot.title; title.style.display = 'block'; skip.style.display = 'block';
    fhReact(slot.action === 'jigs' ? 'trip' : slot.action);
    if (slot.action === 'jigs') { if (G.box) { G.box.removeFromParent(); G.box = null; } tipBox(2.5, 0.9); }
    queueLines(slot.lines);
  }
  function playVideo(slot) {
    G.cut.video = true;
    ctx.gameAudio && ctx.gameAudio(false);
    const done = () => { vid.onended = vid.onerror = null; vskip.onpointerdown = null; try { vid.pause(); } catch (e) {} vidWrap.style.display = 'none'; vid.removeAttribute('src'); ctx.gameAudio && ctx.gameAudio(true); endCutaway(false); };
    vid.onended = done; vskip.onpointerdown = (e) => { e.preventDefault(); done(); };
    vid.onerror = () => { console.warn('chase beat video failed, using 3D cutaway', slot.src); vid.onended = vid.onerror = null; vidWrap.style.display = 'none'; ctx.gameAudio && ctx.gameAudio(true); G.cut.video = false; start3D(slot); };
    vid.src = slot.src; vidWrap.style.display = 'block';
    const p = vid.play(); if (p && p.catch) p.catch(() => {});
  }
  function endCutaway(skipped) {
    const c = G.cut; if (!c) return;
    G.cut = null; lineQ = []; lineT = 0;
    title.style.display = 'none'; skip.style.display = 'none'; document.body.classList.remove('ghcut');
    if (G.box && c.i === 2) { G.box.removeFromParent(); G.box = null; G.boxT = -1; }
    ctx.cutaway && ctx.cutaway(false, c.i);
    c.onDone && c.onDone(skipped);
  }
  // public hook so a clip can be wired at runtime: window.__game.chaseBeatVideo(beatIndex, true/false)
  function setBeatVideo(i, on) { if (CHASE_BEAT_CUTSCENES[i]) CHASE_BEAT_CUTSCENES[i].video = !!on; }

  function afterBeat(i) {
    playBeatCutscene(i, () => {
      if (i === 3) { G.on = false; G.finished = true; showUI(false); document.body.classList.remove('ghchase'); ctx.finishChase(); return; }
      G.paused = false; G.next = i + 1; G.gapT = 0; showUI(true);
    });
  }
  function hitTap() {
    if (!G.on || G.caught || G.paused) return false;
    if (G.note == null) return false;
    if (G.noteT < NOTE_FALL * 0.55 || G.noteT > NOTE_FALL + LATE) return false;   // too early: ignore
    const i = G.note; G.note = null; noteEl.style.display = 'none'; G.hits.push(i + 1);
    showFlash('NICE!', '#ffe14d'); ctx.sfx && ctx.sfx.hit && ctx.sfx.hit(0.4);
    afterBeat(i);
    return true;
  }
  function miss() {
    if (G.caught) return;
    G.caught = true; G.caughtT = 0; G.note = null; noteEl.style.display = 'none'; showUI(false);
    G.fhState = 'caught';
    showFlash('CAUGHT!', '#ff5a4a');
    const id = ctx.caughtCutsceneId && ctx.caughtCutsceneId();
    const d = id ? 0 : say('fourhands_m4_chase_caught');
    G.caughtWait = Math.max(2.2, d + 0.4);
    if (id) ctx.playCaughtCutscene(id, () => reset());
    G.useCutscene = !!id;
  }
  function reset() {   // missed drop: restart the mini-game cleanly from drop 1
    G.caught = false; G.useCutscene = false;
    if (G.cut) endCutaway(true);
    ctx.restartChase();
    start();
  }
  function step(dt) {
    stepBox(dt); stepFH(dt);
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) flash.style.display = 'none'; }
    if (G.cut) {
      const c = G.cut; c.t += dt;
      if (!c.video && !c.scene) {
        stepLines(dt);
        const wall = (performance.now() - c.wall) / 1000;
        if (linesDone() && c.t >= c.slot.minS && wall >= c.slot.minS) endCutaway(false);
      }
      return;
    }
    if (G.caught) {
      G.caughtT += dt;
      if (!G.useCutscene && G.caughtT > G.caughtWait) reset();
      return;
    }
    if (!G.on || !ctx.chaseActive()) { if (!G.on) showUI(false); return; }
    showUI(true);
    if (G.next >= 4) return;
    if (G.note == null) {
      G.gapT += dt;
      if (G.gapT >= NOTE_GAP) { G.note = G.next; G.noteT = 0; noteEl.textContent = LETTERS[G.note]; }
      return;
    }
    G.noteT += dt;
    if (G.noteT > NOTE_FALL + LATE) { miss(); return; }
    const k = G.noteT / NOTE_FALL;
    const H = ui.clientHeight || 400;
    const yZone = H - 8 - 58;
    const y = Math.min(H - 56, k * yZone);
    noteEl.style.display = 'flex'; noteEl.style.top = y + 'px';
    const inWindow = G.noteT >= NOTE_FALL * 0.55 && G.noteT <= NOTE_FALL + LATE;
    zone.style.borderColor = inWindow ? '#7dff6a' : '#ffe14d';
    noteEl.style.background = inWindow ? '#2faa3a' : '#e0413a';
  }
  const running = () => G.on && !G.caught && !G.paused;          // Shelly auto-runs only while the note track plays
  return {
    start, step, hitTap, running, caught: () => G.caught, inCutaway: () => !!G.cut, setBeatVideo,
    blocksEnd: () => true,                                         // the chase ends only through beat 4's cutaway -> finishChase
    linesBusy: () => !!G.cut,
    fhBusy: () => G.fhState === 'trip' || G.fhState === 'wipeout' || G.fhState === 'caught',
    stop() { G.on = false; showUI(false); document.body.classList.remove('ghchase'); },
    debug: () => ({ on: G.on, next: G.next, note: G.note, noteT: +G.noteT.toFixed(2), caught: G.caught, hits: G.hits.slice(), tries: G.tries, fhState: G.fhState,
      cutaway: G.cut ? { beat: G.cut.i, t: +G.cut.t.toFixed(2), video: G.cut.video } : null, paused: G.paused, finished: G.finished,
      laneShown: ui.style.display !== 'none', tapShown: tap.style.display !== 'none', controlsHidden: document.body.classList.contains('ghchase'),
      box: !!G.box, jigsVisible: !!(G.jigs && G.jigs.visible), log: G.log.slice(), hero: ctx.heroPos ? ctx.heroPos() : null }),
  };
}
