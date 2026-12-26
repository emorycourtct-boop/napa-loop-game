// Pass 2 (replayability): run scorecard + personal bests, chapter select, and the NORMAL / EASY / CHAOS difficulty cycle.
// Loaded by boot.js before the level module. It never touches js/input.js or the touch controls: every overlay it adds is
// display:none (and pointer-events:none) unless it is actually open on a start screen or an end screen.

const RECORDS_KEY = 'napa_loop_records_v1';
const DIFF_KEY = 'napa_loop_difficulty';
const EASY_KEY = 'gta_easy_mode';   // legacy key written by death.js ('1' = EASY)
const ORDER = ['normal', 'easy', 'chaos'];
const RANK_VALUE = { S: 4, A: 3, B: 2, C: 1 };
const GRADES = {
  S: 'UNCOMFORTABLE & DANGEROUS',
  A: 'BUILT HIS OWN FIRE',
  B: "GAS ISN'T KILLING YOU",
  C: 'TOO COMFORTABLE',
};
const CHAPTERS = [
  { level: 1, key: 'level1', name: 'Level 1', sub: 'Napa Loop' },
  { level: 2, key: 'level2', name: 'Level 2', sub: 'Maine' },
  { level: 3, key: 'level3', name: 'Final Level', sub: "It's My Day" },
];
// fast / steady clear-time targets (seconds) used by the grade
const TIME_TARGETS = { level1: [420, 780], level2: [720, 1320], level3: [240, 480] };

const qs = new URLSearchParams(location.search);
const lv = qs.get('level');
const mode = lv === '3' ? 'level3' : lv === '2' ? 'level2' : (qs.get('mode') || 'level1');
const LEVEL_KEY = mode === 'level3' ? 'level3' : mode === 'level2' ? 'level2' : 'level1';
const LEVEL_NUM = LEVEL_KEY === 'level3' ? 3 : LEVEL_KEY === 'level2' ? 2 : 1;
const ENABLED = mode !== 'sandbox';

// ---------------- storage ----------------
function readJSON(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && typeof v === 'object' ? v : fallback; } catch (_) { return fallback; } }
function writeJSON(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (_) {} }
function readRecords() {
  const r = readJSON(RECORDS_KEY, {});
  for (const c of CHAPTERS) if (!r[c.key] || typeof r[c.key] !== 'object') r[c.key] = null;
  return r;
}

// ---------------- difficulty ----------------
let difficulty = 'normal';
try {
  const saved = localStorage.getItem(DIFF_KEY);
  if (ORDER.includes(saved)) difficulty = saved;
  else if (localStorage.getItem(EASY_KEY) === '1') difficulty = 'easy';
} catch (_) {}
const diffListeners = [];
function getDifficulty() { return difficulty; }
function isChaos() { return difficulty === 'chaos'; }
function isEasy() { return difficulty === 'easy'; }
function chaosTune() { return difficulty === 'chaos' ? { speed: 1.3, hp: 1.3, dmg: 1.35, cd: 0.74, hazard: 1.25 } : { speed: 1, hp: 1, dmg: 1, cd: 1, hazard: 1 }; }
function setDifficulty(d) {
  if (!ORDER.includes(d)) return;
  difficulty = d;
  try { localStorage.setItem(DIFF_KEY, d); localStorage.setItem(EASY_KEY, d === 'easy' ? '1' : '0'); } catch (_) {}
  paintDiffBtn();
  for (const f of diffListeners) { try { f(d); } catch (_) {} }
}
function cycleDifficulty() { setDifficulty(ORDER[(ORDER.indexOf(difficulty) + 1) % ORDER.length]); }

// ---------------- run stats ----------------
const run = { timeSec: 0, kos: 0, smashed: 0, carsStolen: 0, deaths: 0, started: false, finished: false, result: null };
let lastTick = performance.now();
let l1SawGate = false, l1GateDone = false;
let seen = { crowdDead: new Set(), clubKO: new Set(), l2Dead: new Set(), dogsDead: new Set(), georgeDead: false, mooseDead: false, elmoDead: false, christine: false, deathsL2: 0, wasDeadL2: false, stolen: new Set(), cart: false };
let baseSmashed = null;

function G() { return window.__game; }
function visible(el) { if (!el) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05; }

function sampleStats() {
  const g = G(); if (!g) return;
  if (LEVEL_KEY === 'level1') {
    const fr = g.freeRoam;
    if (fr && fr.crowd && fr.crowd.list) for (const n of fr.crowd.list) if (n.dead && !seen.crowdDead.has(n)) { seen.crowdDead.add(n); run.kos++; }
    const ce = g.clubEnemies;
    if (ce && ce.list) for (const e of ce.list) if ((e.state === 'ko' || e.koCounted) && !seen.clubKO.has(e)) { seen.clubKO.add(e); run.kos++; }
    if (ce && ce.gary && ce.gary.foot && ce.gary.foot.state === 'ko' && !seen.clubKO.has(ce.gary.foot)) { seen.clubKO.add(ce.gary.foot); run.kos++; }
    const pb = g.partB;
    if (pb && pb.bossDefeated && !seen.christine) { seen.christine = true; run.kos++; }
    let sm = 0;
    if (fr) {
      if (fr.props) sm += fr.props.broken || 0;
      if (fr.cages) sm += fr.cages.broken || 0;
      if (fr.knockables && fr.knockables.stats) { try { sm += fr.knockables.stats().down || 0; } catch (_) {} }
    }
    if (g.pallets) sm += g.pallets.broken || 0;
    if (baseSmashed === null || !run.started) baseSmashed = sm;   // the scripted pallet hit in the opening does not count
    run.smashed = Math.max(run.smashed, sm - baseSmashed);
    if (fr && fr.vehicles) for (const v of fr.vehicles) if (v.stolen && !seen.stolen.has(v)) { seen.stolen.add(v); run.carsStolen++; }
    if (ce && ce.cartStolen && !seen.cart) { seen.cart = true; run.carsStolen++; }
    if (g.life && typeof g.life.deaths === 'number') run.deaths = Math.max(run.deaths, g.life.deaths);
  } else if (LEVEL_KEY === 'level2') {
    if (Array.isArray(g.enemies)) for (const e of g.enemies) if (e.state === 'dead' && !seen.l2Dead.has(e)) { seen.l2Dead.add(e); run.kos++; }
    if (g.mooseDead && !seen.mooseDead) { try { if (g.mooseDead()) { seen.mooseDead = true; run.kos++; } } catch (_) {} }
    if (g.story && g.story.elmoDefeated && !seen.elmoDead) { seen.elmoDead = true; run.kos++; }
    if (g.georgeBoss) { try { const gb = g.georgeBoss(); if (gb) { (gb.dogs || []).forEach((d, i) => { if (d && d[0] <= 0 && !seen.dogsDead.has(i)) { seen.dogsDead.add(i); run.kos++; } }); if (gb.george && gb.george[0] <= 0 && !seen.georgeDead) { seen.georgeDead = true; run.kos++; } } } catch (_) {} }
    if (Array.isArray(g.mailboxes)) run.smashed = Math.max(run.smashed, g.mailboxes.filter((m) => !m.alive).length);
    const dead = !!(g.hero && g.hero.dead) || visible(document.getElementById('wasted'));
    if (dead && !seen.wasDeadL2) run.deaths++;
    seen.wasDeadL2 = dead;
  }
}

// ---------------- timer gating ----------------
function startGateOpen() {
  // true while a start / title screen is still waiting for the player
  const load = document.getElementById('loading');
  if (load && !load.classList.contains('done') && getComputedStyle(load).display !== 'none') return true;
  const tap = document.getElementById('csTap');
  if (tap && tap.classList.contains('show')) return true;
  const ts = document.getElementById('tapStart');
  if (ts && ts.classList.contains('show')) { const ld = document.getElementById('loading'); if (!ld || (!ld.classList.contains('done') && getComputedStyle(ld).display !== 'none')) return true; }
  return false;
}
function paused() {
  if (!run.started || run.finished) return true;
  if (startGateOpen()) return true;   // Level 1's TAP TO START can appear a moment after the level is ready
  if (document.hidden) return true;
  if (modalOpen()) return true;
  if (visible(document.getElementById('deathScreen')) && document.getElementById('deathScreen').classList.contains('show')) return true;
  if (visible(document.getElementById('wasted'))) return true;
  return false;
}

// ---------------- grading ----------------
function gradeRun(levelKey, r) {
  const [fast, steady] = TIME_TARGETS[levelKey] || [600, 1200];
  let score = 1;   // finishing counts
  if (r.deaths === 0) score += 3; else if (r.deaths === 1) score += 1; else if (r.deaths >= 4) score -= 1;
  if (r.timeSec <= fast) score += 2; else if (r.timeSec <= steady) score += 1;
  const action = (r.kos || 0) + (r.smashed || 0);
  if (levelKey !== 'level3') { if (action >= 10) score += 2; else if (action >= 4) score += 1; }
  else if (r.timeSec <= steady) score += 1;
  let rank;
  if ((score >= 7 && r.deaths === 0) || (r.difficulty === 'chaos' && r.deaths <= 1 && score >= 5)) rank = 'S';
  else if (score >= 5) rank = 'A';
  else if (score >= 3) rank = 'B';
  else rank = 'C';
  return { rank, score, label: GRADES[rank] };
}
function fmtTime(s) { if (s === null || s === undefined || !isFinite(s)) return '\u2014'; s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

function saveResult(levelKey) {
  sampleStats();
  const r = { timeSec: Math.round(run.timeSec), kos: run.kos, smashed: run.smashed, carsStolen: run.carsStolen, deaths: run.deaths, difficulty };
  const g = gradeRun(levelKey, r); r.rank = g.rank; r.label = g.label; r.score = g.score;
  const all = readRecords(); const prev = all[levelKey];
  const nb = { time: false, rank: false, first: !prev };
  const rec = prev ? { ...prev } : { bestTime: null, bestRank: null, bestKOs: 0, bestSmashed: 0, cleared: 0, chaosCleared: false };
  if (rec.bestTime === null || rec.bestTime === undefined || r.timeSec < rec.bestTime) { rec.bestTime = r.timeSec; nb.time = true; }
  if (!rec.bestRank || RANK_VALUE[r.rank] > RANK_VALUE[rec.bestRank]) { rec.bestRank = r.rank; nb.rank = true; }
  rec.bestKOs = Math.max(rec.bestKOs || 0, r.kos);
  rec.bestSmashed = Math.max(rec.bestSmashed || 0, r.smashed);
  rec.cleared = (rec.cleared || 0) + 1;
  if (difficulty === 'chaos') rec.chaosCleared = true;
  rec.lastDifficulty = difficulty;
  all[levelKey] = rec;
  writeJSON(RECORDS_KEY, all);
  r.newBest = nb; r.record = rec;
  run.result = r;
  return r;
}

// ---------------- DOM ----------------
const CSS = [
  '#rpChaptersBtn { position: fixed; z-index: 80; left: 50%; transform: translateX(-50%); bottom: max(26px, calc(env(safe-area-inset-bottom) + 18px)); display: none; pointer-events: none; font: 900 15px system-ui, -apple-system, sans-serif; letter-spacing: 2px; color: #fff; background: rgba(0,0,0,.62); border: 2px solid rgba(255,211,106,.9); border-radius: 22px; padding: 10px 22px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }',
  '#rpChaptersBtn.show { display: block; pointer-events: auto; }',
  'body.cs-playing > #rpChaptersBtn.show:not(#csRoot), body.cs-hold > #rpChaptersBtn.show:not(#csRoot), body.cs-playing > #rpModal.show:not(#csRoot), body.cs-hold > #rpModal.show:not(#csRoot) { visibility: visible !important; }',
  '#rpModal { position: fixed; inset: 0; z-index: 95; display: none; pointer-events: none; align-items: center; justify-content: center; background: rgba(4,8,16,.82); touch-action: manipulation; font-family: system-ui, -apple-system, sans-serif; }',
  '#rpModal.show { display: flex; pointer-events: auto; }',
  '#rpModal .rpBox { width: min(90vw, 380px); max-height: 92vh; overflow: auto; background: #12203a; border: 2px solid #ffd36a; border-radius: 18px; padding: 16px 14px 14px; color: #fff; box-shadow: 0 10px 40px rgba(0,0,0,.6); }',
  '#rpModal h2 { margin: 0 0 12px; text-align: center; font-size: 22px; letter-spacing: 3px; color: #ffd36a; }',
  '#rpModal .rpCard { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; margin: 0 0 10px; padding: 12px 12px; border-radius: 14px; border: 2px solid rgba(255,255,255,.22); background: rgba(255,255,255,.07); color: #fff; font: inherit; touch-action: manipulation; }',
  '#rpModal .rpCard.current { border-color: #f0a014; }',
  '#rpModal .rpCard .nm { flex: 1; min-width: 0; }',
  '#rpModal .rpCard .nm b { display: block; font-size: 17px; letter-spacing: .5px; }',
  '#rpModal .rpCard .nm small { display: block; font-size: 13px; opacity: .75; margin-top: 1px; }',
  '#rpModal .rpCard .st { text-align: right; font-size: 12px; line-height: 1.35; opacity: .95; white-space: nowrap; }',
  '#rpModal .rpCard .st b { font-size: 15px; }',
  '#rpModal .rpRank { display: inline-block; min-width: 26px; text-align: center; font-weight: 900; font-size: 18px; padding: 2px 7px; border-radius: 8px; background: #f0a014; color: #111; }',
  '#rpModal .rpRank.none { background: rgba(255,255,255,.18); color: #ddd; font-size: 10px; letter-spacing: .5px; padding: 5px 6px; }',
  '#rpModal .rpRank.S { background: #ffd36a; } #rpModal .rpRank.A { background: #c9e265; } #rpModal .rpRank.B { background: #9fd3ff; } #rpModal .rpRank.C { background: #d9c3b0; }',
  '.rpChaosBadge { display: inline-block; font: 900 10px system-ui, sans-serif; letter-spacing: 1px; color: #fff; background: linear-gradient(#ff5a2a, #c4161c); border-radius: 8px; padding: 2px 6px; margin-left: 4px; vertical-align: middle; }',
  '#rpModal .rpClose { display: block; width: 100%; margin-top: 4px; padding: 11px; border-radius: 12px; border: 0; font: 900 15px system-ui, sans-serif; letter-spacing: 1px; background: rgba(255,255,255,.88); color: #111; touch-action: manipulation; }',
  '.rpScore { margin: 10px auto 8px; width: 100%; box-sizing: border-box; padding: 10px 12px 8px; border-radius: 14px; background: rgba(0,0,0,.42); border: 1.5px solid rgba(255,211,106,.55); color: #fff; font: 600 14px system-ui, -apple-system, sans-serif; text-align: left; }',
  '.rpScore .rpHead { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px; }',
  '.rpScore .rpHead b { font-size: 13px; letter-spacing: 2px; color: #ffd36a; }',
  '.rpScore .rpGrade { display: flex; align-items: center; gap: 10px; margin: 2px 0 8px; }',
  '.rpScore .rpGrade .rk { font: 900 40px/1 system-ui, sans-serif; color: #111; background: #ffd36a; border-radius: 12px; min-width: 52px; text-align: center; padding: 6px 4px; }',
  '.rpScore .rpGrade .lb { font: 900 15px system-ui, sans-serif; letter-spacing: 1px; }',
  '.rpScore .rpGrade .lb small { display: block; font-weight: 600; font-size: 11px; opacity: .7; letter-spacing: .5px; margin-top: 2px; }',
  '.rpScore table { width: 100%; border-collapse: collapse; }',
  '.rpScore td { padding: 3px 0; border-top: 1px solid rgba(255,255,255,.12); }',
  '.rpScore td.v { text-align: right; font-weight: 900; }',
  '.rpScore .nb { display: inline-block; margin-left: 6px; font: 900 10px system-ui, sans-serif; letter-spacing: 1px; color: #111; background: #5be37d; border-radius: 8px; padding: 2px 6px; vertical-align: middle; }',
  '.rpScore .rpBest { margin-top: 6px; font-size: 12px; opacity: .8; }',
  '.rpRow { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 8px; }',
  '.rpRow .rpChapters { font: 800 14px system-ui, sans-serif; letter-spacing: 1px; padding: 10px 14px; border-radius: 12px; border: 2px solid rgba(255,211,106,.9); background: rgba(0,0,0,.45); color: #fff; touch-action: manipulation; }',
  '#l2Complete .rpScore { width: min(88vw, 360px); }',
  '#l3Credits .end .rpScore { width: min(88vw, 360px); margin: 0 auto 4px; }',
  '#l3Credits .end .rpRow { margin-top: 0; }',
  '#l3Credits .end button.rpChapters { background: rgba(0,0,0,.5); color: #fff; border: 2px solid rgba(255,211,106,.9); min-width: 0; font-size: 15px; padding: 10px 18px; }',
  /* end cards: keep the old objective / HUD column from bleeding through the dim overlay */
  'body.rpEndOpen #hudLeft, body.rpEndOpen #objective, body.rpEndOpen #objBtn, body.rpEndOpen #objPanel, body.rpEndOpen #speed, body.rpEndOpen #health, body.rpEndOpen #minimap, body.rpEndOpen #topButtons { visibility: hidden !important; }',
  /* end screens always fit the viewport and scroll inside themselves (portrait and landscape phones) */
  '#levelEnd { overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 10px 0; box-sizing: border-box; }',
  '#levelEnd .box { max-height: calc(100dvh - 20px); overflow-y: auto; box-sizing: border-box; -webkit-overflow-scrolling: touch; }',
  '#l2Complete { overflow-y: auto; -webkit-overflow-scrolling: touch; box-sizing: border-box; padding: 10px 0; justify-content: flex-start !important; }',
  '#l2Complete > * { flex-shrink: 0; }',
  '#l2Complete > :first-child { margin-top: auto; }',
  '#l2Complete > :last-child { margin-bottom: auto; }',
  '#l3Credits .end { max-height: calc(100dvh - 20px); overflow-y: auto; box-sizing: border-box; -webkit-overflow-scrolling: touch; justify-content: flex-start; }',
  '#l3Credits .end > * { flex-shrink: 0; }',
  '#l3Credits .end > :first-child { margin-top: auto; }',
  '#l3Credits .end > :last-child { margin-bottom: auto; }',
  '#l3Credits .end.show ~ .roll, #l3Credits:has(.end.show) .roll { visibility: hidden; }',
  '#l3Select.rpDup { display: none !important; }',
  '@media (max-height: 500px) {',
  '  #levelEnd .box { width: min(96vw, 780px) !important; padding: 6px 12px 8px; display: flex !important; flex-wrap: wrap; justify-content: center; align-items: center; align-content: center; column-gap: 8px; }',
  '  #levelEnd .box > h2, #levelEnd .box > p { flex: 0 0 100%; }',
  '  #levelEnd .box > .rpScore { flex: 1 1 340px; max-width: 460px; }',
  '  #levelEnd .box > h2, #levelEnd .box > p { margin: 2px 0; }',
  '  #levelEnd .box > h2 { font-size: 18px; }',
  '  #levelEnd .box > p { font-size: 13px; }',
  '  #levelEnd .box > .rpScore { margin: 4px 6px; }',
  '  #levelEnd .box > button, #levelEnd .box > a, #levelEnd .box > .rpRow { flex: 0 0 auto; margin: 3px; }',
  '  #levelEnd .box > .rpRow { flex: 0 0 190px; }',
  '  #levelEnd .box > button, #levelEnd .box > a { padding: 8px 12px; font-size: 14px; }',
  '  #l2Complete { flex-direction: row !important; flex-wrap: wrap; align-content: center; justify-content: center !important; column-gap: 16px; row-gap: 2px; padding: 4px 12px; font-size: 22px !important; }',
  '  #l2Complete > :first-child { margin-top: 0; }',
  '  #l2Complete > :last-child { margin-bottom: 0; }',
  '  #l2Complete > div:first-child, #l2Complete > div:nth-child(2) { width: 100%; }',
  '  #l2Complete .rpScore { width: min(46vw, 360px) !important; margin: 4px 0; }',
  '  #l2Complete #l2ToL3 { margin-top: 4px !important; padding: 8px 16px !important; font-size: 16px !important; align-self: center; }',
  '  #l2Complete .rpRow { width: 100%; margin-top: 4px; }',
  '  #l3Credits .end { top: 10px; bottom: 10px; flex-direction: row; flex-wrap: wrap; align-content: center; justify-content: center; column-gap: 14px; gap: 8px 14px; padding: 0 12px; }',
  '  #l3Credits .end > :first-child { margin-top: 0; }',
  '  #l3Credits .end > :last-child { margin-bottom: 0; }',
  '  #l3Credits .end .rpScore { width: min(46vw, 360px) !important; margin: 0; }',
  '  #l3Credits .end button, #l3Credits .end a { min-width: 180px; padding: 10px 18px; font-size: 16px; }',
  '  #l3Credits .end .rpRow { width: auto; margin: 0; }',
  '  .rpScore { padding: 5px 10px 4px; font-size: 12px; }',
  '  .rpScore td { white-space: nowrap; }',
  '  .rpScore .rpGrade { margin: 0 0 4px; }',
  '  .rpScore .rpGrade .rk { font-size: 30px; min-width: 42px; padding: 4px 3px; }',
  '  .rpScore td { padding: 2px 0; }',
  '  .rpScore .rpBest { margin-top: 3px; }',
  '  .rpRow .rpChapters { padding: 8px 12px; }',
  '}',
  '#topButtons #btnEasy.chaos { background: linear-gradient(#ff6a2a, #c4161c); color: #fff; border-color: #ffb08a; }',
].join('\n');

let chaptersBtn = null, modal = null, diffBtn = null;
function modalOpen() { return !!(modal && modal.classList.contains('show')); }

function buildUI() {
  if (document.getElementById('replayCss')) return;
  const st = document.createElement('style'); st.id = 'replayCss'; st.textContent = CSS; document.head.appendChild(st);
  chaptersBtn = document.createElement('button'); chaptersBtn.id = 'rpChaptersBtn'; chaptersBtn.type = 'button'; chaptersBtn.textContent = 'CHAPTERS';
  document.body.appendChild(chaptersBtn);
  modal = document.createElement('div'); modal.id = 'rpModal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-label', 'Chapter select');
  modal.innerHTML = '<div class="rpBox"><h2>CHAPTERS</h2><div class="rpList"></div><button class="rpClose" type="button">CLOSE</button></div>';
  document.body.appendChild(modal);
  const swallow = (e) => { e.stopPropagation(); };
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click']) modal.addEventListener(ev, swallow);
  modal.querySelector('.rpClose').addEventListener('click', (e) => { e.stopPropagation(); closeModal(); });
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  const openFromBtn = (e) => { e.preventDefault(); e.stopPropagation(); openModal(); };
  chaptersBtn.addEventListener('click', openFromBtn);
  chaptersBtn.addEventListener('touchend', openFromBtn);
  chaptersBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  chaptersBtn.addEventListener('touchstart', (e) => e.stopPropagation());
}

function renderCards() {
  const list = modal.querySelector('.rpList'); list.innerHTML = '';
  const recs = readRecords();
  for (const c of CHAPTERS) {
    const rec = recs[c.key];
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rpCard' + (c.level === LEVEL_NUM ? ' current' : ''); b.dataset.level = String(c.level);
    const rank = rec && rec.bestRank ? '<span class="rpRank ' + rec.bestRank + '">' + rec.bestRank + '</span>' : '<span class="rpRank none">UNPLAYED</span>';
    const chaos = rec && rec.chaosCleared ? '<span class="rpChaosBadge">CHAOS</span>' : '';
    b.innerHTML = '<span class="nm"><b>' + c.name + '</b><small>' + c.sub + '</small></span>' +
      '<span class="st">BEST TIME <b>' + (rec ? fmtTime(rec.bestTime) : '\u2014') + '</b><br>BEST RANK ' + rank + chaos + '</span>';
    b.addEventListener('click', (e) => { e.stopPropagation(); location.href = location.pathname + '?level=' + c.level; });
    list.appendChild(b);
  }
}
function openModal() { if (!modal) return; renderCards(); modal.classList.add('show'); updateChaptersBtn(); }
function closeModal() { if (!modal) return; modal.classList.remove('show'); updateChaptersBtn(); }

// difficulty pill
function ensureDiffBtn() {
  if (!ENABLED) return;
  let btn = document.getElementById('btnEasy');
  if (!btn) {
    const tb = document.getElementById('topButtons'); if (!tb) return;
    btn = document.createElement('button'); btn.id = 'btnEasy'; btn.className = 'small'; tb.appendChild(btn);
  }
  if (btn === diffBtn) return;
  diffBtn = btn;
  btn.setAttribute('aria-label', 'Difficulty: NORMAL, EASY or CHAOS');
  // own the click: capture phase + stopImmediatePropagation so death.js's EASY/NORMAL toggle never double-fires
  btn.addEventListener('click', (e) => { e.stopPropagation(); e.stopImmediatePropagation(); cycleDifficulty(); }, true);
  paintDiffBtn();
}
function paintDiffBtn() {
  const btn = diffBtn || document.getElementById('btnEasy'); if (!btn) return;
  btn.textContent = difficulty.toUpperCase();
  btn.classList.toggle('on', difficulty === 'easy');
  btn.classList.toggle('chaos', difficulty === 'chaos');
  btn.dataset.difficulty = difficulty;
}

// ---------------- end screens ----------------
function scorecardHTML(levelKey, r) {
  const nb = r.newBest || {};
  const rows = [
    ['Clear time', fmtTime(r.timeSec) + (nb.time ? '<span class="nb">NEW BEST!</span>' : '')],
  ];
  if (levelKey !== 'level3') rows.push(['Enemies beaten', String(r.kos)], ['Things smashed', String(r.smashed)]);   // Final Level has no fights or smashables
  if (levelKey === 'level1') rows.push(['Cars stolen', String(r.carsStolen)]);
  rows.push(['Deaths', String(r.deaths)]);
  const rec = r.record || {};
  return '<div class="rpHead"><b>RUN SCORECARD</b><span>' + (r.difficulty === 'chaos' ? '<span class="rpChaosBadge" style="font-size:12px;padding:3px 8px">CHAOS</span>' : '<span style="font-size:11px;opacity:.75;letter-spacing:1px">' + r.difficulty.toUpperCase() + '</span>') + '</span></div>' +
    '<div class="rpGrade"><span class="rk">' + r.rank + (nb.rank && !nb.time ? '' : '') + '</span><span class="lb">' + r.label + (nb.rank ? '<span class="nb">NEW BEST!</span>' : '') + '<small>SHELLY GRADE</small></span></div>' +
    '<table>' + rows.map(([k, v]) => '<tr><td>' + k + '</td><td class="v">' + v + '</td></tr>').join('') + '</table>' +
    '<div class="rpBest">Best: ' + fmtTime(rec.bestTime) + ' &middot; Rank ' + (rec.bestRank || '\u2014') + ' &middot; Clears ' + (rec.cleared || 1) + '</div>';
}
function chaptersInlineButton() {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'rpChapters'; b.textContent = 'CHAPTERS';
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openModal(); });
  return b;
}
function finishRun(levelKey, host, anchor) {
  if (run.finished) return run.result;
  run.finished = true;
  const r = saveResult(levelKey);
  if (!host) return r;
  const card = document.createElement('div'); card.className = 'rpScore'; card.id = 'rpScorecard'; card.dataset.level = levelKey;
  card.innerHTML = scorecardHTML(levelKey, r);
  const row = document.createElement('div'); row.className = 'rpRow'; row.appendChild(chaptersInlineButton());
  if (anchor && anchor.parentNode === host) { host.insertBefore(card, anchor); host.insertBefore(row, anchor); }
  else { host.appendChild(card); host.appendChild(row); }
  return r;
}

// hide the HUD objective column while any level-end card is open; restore it when the card goes away
function syncEndHud() {
  const on = endScreenVisible();
  document.body.classList.toggle('rpEndOpen', on);
  if (LEVEL_KEY === 'level3' && on) {
    const sel = document.getElementById('l3Select');
    const end = document.querySelector('#l3Credits .end');
    if (sel && end && end.querySelector('.rpChapters')) sel.classList.add('rpDup');   // CHAPTERS replaces the old LEVEL SELECT
  }
}

function watchEndScreens() {
  if (LEVEL_KEY === 'level1') {
    const el = document.getElementById('levelEnd');
    if (el && el.classList.contains('show') && !run.finished) finishRun('level1', el.querySelector('.box'), el.querySelector('.box button'));
  } else if (LEVEL_KEY === 'level2') {
    const el = document.getElementById('l2Complete');
    if (el && el.style.display === 'flex' && !run.finished) {
      const anchor = document.getElementById('l2ToL3');
      finishRun('level2', el, anchor);
    }
  } else if (LEVEL_KEY === 'level3') {
    const end = document.querySelector('#l3Credits .end');
    if (end && end.classList.contains('show') && !run.finished) finishRun('level3', end, end.firstChild);
  }
}

// keep Level 1's end card on screen so the scorecard can be read (it used to jump to Level 2 by itself after 6 s)
function holdLevel1End() {
  const g = G();
  if (LEVEL_KEY === 'level1' && g && !g.noAutoLevel2) g.noAutoLevel2 = true;
}

// ---------------- chapters button visibility ----------------
function endScreenVisible() {
  if (LEVEL_KEY === 'level1') { const el = document.getElementById('levelEnd'); return !!(el && el.classList.contains('show')); }
  if (LEVEL_KEY === 'level2') { const el = document.getElementById('l2Complete'); return !!(el && el.style.display === 'flex'); }
  const end = document.querySelector('#l3Credits .end'); return !!(end && end.classList.contains('show'));
}
function startScreenVisible() {
  if (endScreenVisible()) return false;
  const tap = document.getElementById('csTap');
  if (tap && tap.classList.contains('show')) return true;
  const ts = document.getElementById('tapStart');
  if (ts && ts.classList.contains('show')) { const load = document.getElementById('loading'); if (!load || (!load.classList.contains('done') && getComputedStyle(load).display !== 'none')) return true; }
  return false;
}
function updateChaptersBtn() {
  if (!chaptersBtn || !ENABLED) return;
  const onEnd = endScreenVisible();
  const show = !modalOpen() && (startScreenVisible() || onEnd);
  chaptersBtn.classList.toggle('show', show && !onEnd);   // end screens carry their own inline CHAPTERS button
  // on end screens the floating button is not needed; inline button is placed in the card
}

// ---------------- main loop ----------------
function tick() {
  const now = performance.now(); const dt = Math.min(1, (now - lastTick) / 1000); lastTick = now;
  if (!ENABLED) return;
  buildUI(); ensureDiffBtn();
  if (!run.started && G() && !startGateOpen()) run.started = true;
  if (LEVEL_KEY === 'level1' && startGateOpen() && !l1GateDone) run.timeSec = 0;
  if (l1SawGate && !startGateOpen()) l1GateDone = true;
  if (startGateOpen()) l1SawGate = true;
  holdLevel1End();
  sampleStats();
  if (!paused()) run.timeSec += dt;
  watchEndScreens();
  syncEndHud();
  updateChaptersBtn();
  if (diffBtn && diffBtn.textContent !== difficulty.toUpperCase()) paintDiffBtn();   // death.js repaints EASY/NORMAL on its own setEasy
}
if (ENABLED) setInterval(tick, 200);

const api = {
  getDifficulty, isChaos, isEasy, setDifficulty, cycleDifficulty, chaosTune,
  onDifficulty: (f) => diffListeners.push(f),
  run, gradeRun, records: readRecords, openChapters: openModal, closeChapters: closeModal,
  finish: (k) => { run.finished = false; return finishRun(k || LEVEL_KEY, null); },
  level: LEVEL_KEY,
  snapshot: () => { sampleStats(); return { ...run, difficulty, paused: paused(), startGate: startGateOpen() }; },
};
window.__replay = api;
window.__difficulty = difficulty;
diffListeners.push(() => { window.__difficulty = difficulty; });
export { getDifficulty, isChaos, isEasy, setDifficulty, chaosTune };
