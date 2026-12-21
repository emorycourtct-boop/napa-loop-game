// End credits for the Final Level: a scrolling full-screen overlay, music, a highlight reel of real game frames behind it that changes with the lyrics,
// and PLAY AGAIN / LEVEL SELECT at the end. The creator credit is "The Consequence" and nothing else.
// Highlight-reel schedule, synced to audio/music/end_credits.mp3 (120.14 s, lyric cue times verified +-0.2 s).
// Each row: [start second, still, lyric cue number, lyric snippet]. A still stays up until the next row starts.
export const REEL_DIR = 'img/reel/';
export const MUSIC_DURATION = 120.14;
export const CREDITS_END = 114.5;   // the rolling text finishes here (after the "CLOSE THE FUCKIN' DOOR!" line), then PLAY AGAIN / LEVEL SELECT
export const CREDIT_CUES = [
  [0.0, 'r01_tesla_dusk', 1, '(intro)'],
  [7.4, 'r02_tesla_gate', 2, 'His Tesla died right at the gate'],
  [9.6, 'r01_tesla_dusk', 3, "Now everybody's gonna pay"],
  [11.4, 'r03_retirees_cart', 4, 'He beat up retirees, stole a ride'],
  [13.4, 'r04_scuba_gear', 5, 'Grabbed scuba gear and stepped inside'],
  [15.3, 'r05_egg_roll', 6, "Past dad's wet egg roll, duck-sauce rain"],
  [17.1, 'r06_pool_dive', 7, 'He dove the deep end bound for Maine'],
  [18.9, 'r07_squid_momma', 8, "Squid-momma's bicep jiggles shook the tiles"],
  [21.5, 'r08_christine_drain', 9, 'WHO SHIT IN MY PANTS?!'],
  [25.2, 'r09_hero_morning', 10, "IT'S HIS DAY! (Oh yeah!)"],
  [27.8, 'r10_dark_woods', 11, 'Through the dark woods, lighting the way!'],
  [29.9, 'r02_tesla_gate', 12, 'From a dead-Tesla rage...'],
  [31.5, 'r11_new_home', 12, '...to a brand-new home'],
  [33.1, 'r12_florida_throne', 13, "Shelly's standing tall on his Florida throne!"],
  [36.3, 'r09_hero_morning', 14, "IT'S HIS DAY!"],
  [38.4, 'r10_dark_woods', 15, "Nothing's gonna stop him, get out of his way!"],
  [42.4, 'r09_hero_morning', 16, "Yeah, it's Shelly's fuckin' day!"],
  [44.5, 'r13_dishwasher_moose', 17, 'He boxed a dishwasher moose in the pines'],
  [46.6, 'r14_moose_leg', 18, 'Ripped off its leg, left the wreckage behind'],
  [48.4, 'r15_flashlight_peptides', 19, 'Sparked a peptides war just to swipe a light'],
  [50.3, 'r16_cockzilla_chase', 20, 'Outran Cockzilla through the Maine-woods night'],
  [52.1, 'r17_spilled_jigs', 21, "Spilled Four Hands' jigs when the tackle box dropped"],
  [54.0, 'r18_maine_sunrise', 22, "Hit sunrise screaming, 'Time travelin', son!'"],
  [55.8, 'r19_beef_elmo', 23, 'Fed ground-beef Elmo an ice-cream cone'],
  [57.7, 'r20_dagwood_bite', 24, 'Took a Dagwood bite...'],
  [59.1, 'r21_dildo_by_elmo', 24, '...left a dildo by his bones!'],
  [60.5, 'r12_florida_throne', 25, '(instrumental break)'],
  [62.2, 'r09_hero_morning', 26, "IT'S HIS DAY! (Oh yeah!)"],
  [64.8, 'r10_dark_woods', 27, 'Through the dark woods, lighting the way!'],
  [66.6, 'r02_tesla_gate', 28, 'From a dead-Tesla rage...'],
  [68.3, 'r11_new_home', 28, '...to a brand-new home'],
  [70.0, 'r12_florida_throne', 29, "Shelly's standing tall on his Florida throne!"],
  [73.4, 'r09_hero_morning', 30, "IT'S HIS DAY!"],
  [75.2, 'r22_george_nose', 31, "He fixed George's nose, blew it right back off"],
  [78.8, 'r23_mort_hand', 32, "Dodged Mort's unwashed hand and his piss-drinking scoff"],
  [82.5, 'r24_jim_porch_burning', 33, "Burned Jim's cedar porch straight down to the dirt"],
  [85.8, 'r25_coos_canyon', 34, 'Five neighbor tokens, Coos Canyon berserk!'],
  [88.8, 'r26_loft_stairs_fall', 35, "Fell down the loft stairs right at Paul's feet"],
  [93.3, 'r27_paul_good_shit', 36, "Paul nodded slow: 'Good shit, take a seat!'"],
  [95.9, 'r09_hero_morning', 37, "IT'S HIS DAY!"],
  [97.1, 'r28_fireplace_portal', 38, 'Through the fireplace into his place!'],
  [100.5, 'r29_destiny_bedroom', 39, "Destiny's waiting: 'Three six nine, damn you fine!'"],
  [103.7, 'r30_shelly_destiny_bed', 40, 'Quantum entangling that pussy tonight!'],
  [105.7, 'r31_door_kicked_open', 41, 'Then Four Hands kicks the bedroom door wide'],
  [107.8, 'r32_balloon_fill_this', 42, "Waving a white balloon: 'Fill this, mate!'"],
  [110.0, 'r09_hero_morning', 43, "IT'S HIS DAY!"],
  [111.0, 'r33_close_the_door', 44, "'CLOSE THE FUCKIN' DOOR!'"],
  [112.3, 'r34_four_hands_chair', 45, '(outro)'],
];
export const CREDIT_REEL = Array.from(new Set(CREDIT_CUES.map((c) => REEL_DIR + c[1] + '.jpg')));

const CSS = [
  '#l3Credits { position: fixed; inset: 0; z-index: 60; background: #05060a; color: #fff; overflow: hidden; font-family: -apple-system, system-ui, Segoe UI, Roboto, sans-serif; opacity: 0; transition: opacity 1.2s; }',
  '#l3Credits.on { opacity: 1; }',
  '#l3Credits .reel { position: absolute; inset: 0; }',
  '#l3Credits .reel img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity .35s linear; transform: scale(1.02); }',
  '#l3Credits .reel img.on { animation: l3Ken var(--d, 8s) linear forwards; }',
  '#l3Credits .reel img.show { opacity: .78; }',
  '@keyframes l3Ken { from { transform: scale(1.02) translate(0,0); } to { transform: scale(1.12) translate(-1.5%, -1.5%); } }',
  '#l3Credits .shade { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(0,0,0,.35) 0%, rgba(0,0,0,.62) 100%); }',
  '#l3Credits .roll { position: absolute; left: 0; right: 0; top: 0; text-align: center; padding: 0 22px; will-change: transform; text-shadow: 0 2px 10px #000, 0 0 3px #000; }',
  '#l3Credits h1 { font-size: 40px; letter-spacing: 3px; margin: 0 0 6px; color: #ffd36a; }',
  '#l3Credits h2 { font-size: 15px; letter-spacing: 4px; margin: 54px 0 12px; color: #ffd36a; font-weight: 800; }',
  '#l3Credits p { font-size: 20px; margin: 6px 0; font-weight: 600; }',
  '#l3Credits p.big { font-size: 34px; font-weight: 900; letter-spacing: 2px; }',
  '#l3Credits p.soft { opacity: .8; font-size: 16px; }',
  '#l3Credits .end { position: absolute; left: 0; right: 0; bottom: max(40px, env(safe-area-inset-bottom)); display: none; flex-direction: column; align-items: center; gap: 12px; }',
  '#l3Credits .end.show { display: flex; }',
  '#l3Credits .end button, #l3Credits .end a { font: inherit; font-weight: 900; font-size: 18px; letter-spacing: 1px; color: #111; background: #f0a014; border-radius: 14px; border: 0; padding: 14px 28px; min-width: 220px; text-align: center; text-decoration: none; touch-action: manipulation; }',
  '#l3Credits .end button.alt { background: rgba(255,255,255,.88); }',
  '#l3Credits .levels { display: none; flex-direction: column; gap: 10px; }',
  '#l3Credits .levels.show { display: flex; }',
  '#l3Credits .skip { position: absolute; top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); font: inherit; font-weight: 800; font-size: 13px; color: #fff; background: rgba(0,0,0,.5); border: 2px solid rgba(255,255,255,.6); border-radius: 12px; padding: 8px 14px; }',
  '#l3Credits .mute { position: absolute; top: max(12px, env(safe-area-inset-top)); left: max(12px, env(safe-area-inset-left)); font: inherit; font-size: 18px; line-height: 1; color: #fff; background: rgba(0,0,0,.5); border: 2px solid rgba(255,255,255,.6); border-radius: 12px; padding: 7px 12px; }',
].join('\n');

const BLOCKS = [
  ['h1', "IT'S MY DAY"], ['p.soft', 'Chapter 4'], ['p.soft', 'THE END'],
  ['h2', 'CREATED BY'], ['p.big', 'The Consequence'],
  ['h2', 'STARRING'], ['p', 'Shelly'], ['p', 'Gavin'], ['p', 'Chastity'], ['p', 'Frank'], ['p', 'Christine'], ['p', 'Four Hands'], ['p', 'Uncle Paul'],
  ['h2', 'THE MAINE TOKENS'], ['p', "Chuck's \"TUMBLEDOWN\" VHS tape"], ['p', "Mary's order pad"], ['p', "Jim's brass hose nozzle"], ['p', "Mort's bon bon"], ['p', "Dom's lucky bingo dauber"],
  ['h2', 'CHAPTERS'], ['p', "If You're Comfortable, You're Worthless"], ['p', 'Not On My Watch'], ['p', 'Good Shit'], ['p', "It's My Day"],
  ['h2', 'BUILT WITH'], ['p', 'Three.js'],
  ['p.big', ' '], ['p.big', 'Thank you for playing.'],
];

let styled = false;
export function playCredits({ musicUrl = null, muted = false, onEnd = null, onMuteToggle = null, speed = 1, cues = CREDIT_CUES } = {}) {
  if (!styled) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); styled = true; }
  const root = document.createElement('div'); root.id = 'l3Credits';
  const reelEl = document.createElement('div'); reelEl.className = 'reel';
  const shade = document.createElement('div'); shade.className = 'shade';
  const roll = document.createElement('div'); roll.className = 'roll';
  for (const [tag, text] of BLOCKS) {
    const [t, cls] = tag.split('.'); const el = document.createElement(t); if (cls) el.className = cls; el.textContent = text; roll.appendChild(el);
  }
  const end = document.createElement('div'); end.className = 'end';
  end.innerHTML = '<button class="again" id="l3Again">PLAY AGAIN</button><button class="alt select" id="l3Select">LEVEL SELECT</button>' +
    '<div class="levels"><a href="?level=1">Level 1</a><a href="?level=2">Level 2</a><a href="?level=3">Level 3: It\'s My Day</a></div>';
  const skip = document.createElement('button'); skip.className = 'skip'; skip.textContent = 'SKIP >';
  const muteBtn = document.createElement('button'); muteBtn.className = 'mute'; muteBtn.setAttribute('aria-label', 'Sound on/off'); muteBtn.style.display = musicUrl ? '' : 'none';
  root.append(reelEl, shade, roll, end, skip, muteBtn); document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('on'));

  // ---- music: only loaded when the credits open (never on page load), and only while the sound is on ----
  const VOL = 0.55;
  let music = null, isMuted = !!muted, wantPlay = false, fadeTimer = 0, gestureArmed = false, stopped = false;
  const paintMute = () => { muteBtn.textContent = isMuted ? '\u{1F507}' : '\u{1F50A}'; };
  const clearFade = () => { if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = 0; } };
  const fadeIn = () => {
    clearFade(); if (!music) return; music.volume = 0; const t0 = performance.now();
    fadeTimer = setInterval(() => { if (!music) return clearFade(); const k = Math.min(1, (performance.now() - t0) / 1500); music.volume = VOL * k; if (k >= 1) clearFade(); }, 60);
  };
  const onGesture = () => { if (!wantPlay || isMuted || stopped) return; tryPlay(); };
  const armGesture = () => { if (gestureArmed) return; gestureArmed = true; for (const ev of ['pointerdown', 'touchstart', 'click']) root.addEventListener(ev, onGesture, true); };
  const disarmGesture = () => { if (!gestureArmed) return; gestureArmed = false; for (const ev of ['pointerdown', 'touchstart', 'click']) root.removeEventListener(ev, onGesture, true); };
  function tryPlay() {
    if (!musicUrl || isMuted || stopped) return;
    if (!music) { music = new Audio(); music.loop = true; music.preload = 'auto'; music.src = musicUrl; music.volume = 0; }
    music.muted = false; wantPlay = true;
    let pr; try { pr = music.play(); } catch (e) { pr = null; }
    if (pr && pr.then) pr.then(() => { disarmGesture(); if (music && music.volume < VOL && !fadeTimer) fadeIn(); }).catch(() => { armGesture(); });   // blocked by autoplay rules: retry on the next tap inside the credits
  }
  function setMuted(m) {
    isMuted = !!m; paintMute();
    if (isMuted) { if (music) { music.muted = true; music.pause(); } clearFade(); }
    else if (!stopped) { if (music) { music.muted = false; if (!fadeTimer) music.volume = VOL; } tryPlay(); }
  }
  muteBtn.addEventListener('click', () => { if (onMuteToggle) onMuteToggle(!isMuted); else setMuted(!isMuted); });
  const onVis = () => { if (document.hidden) { if (music) music.pause(); } else if (wantPlay && !isMuted && !stopped) tryPlay(); };
  document.addEventListener('visibilitychange', onVis);
  paintMute();
  if (!isMuted) tryPlay();
  const stopMusic = () => {
    stopped = true; wantPlay = false; clearFade(); disarmGesture(); document.removeEventListener('visibilitychange', onVis);
    if (music) { try { music.pause(); music.currentTime = 0; } catch (e) {} }
  };
  addEventListener('pagehide', stopMusic);

  // ---- highlight reel: one still per lyric cue. Stills are created (and fetched) only when the credits are open, 3 cues ahead ----
  const imgEls = new Map();
  const imgFor = (name) => {
    let im = imgEls.get(name);
    if (!im) { im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.src = REEL_DIR + name + '.jpg'; reelEl.appendChild(im); imgEls.set(name, im); }
    return im;
  };
  const warmAhead = (i) => { for (let k = 1; k <= 3; k++) imgFor(cues[(i + k) % cues.length][1]); };
  let cueI = -1, curImg = null;
  const cueLog = [];
  function showCue(i, tm) {
    const c = cues[i]; const im = imgFor(c[1]); cueI = i;
    cueLog.push([c[2], i, +tm.toFixed(2)]); if (cueLog.length > 400) cueLog.shift();
    if (im !== curImg) {
      const prev = curImg; curImg = im;
      if (prev) { prev.classList.remove('show'); setTimeout(() => { if (!prev.classList.contains('show')) prev.classList.remove('on'); }, 500); }
      const nextT = i + 1 < cues.length ? cues[i + 1][0] : MUSIC_DURATION;
      im.style.setProperty('--d', (Math.max(2, nextT - c[0]) + 1.2).toFixed(1) + 's');
      im.classList.remove('on'); void im.offsetWidth; im.classList.add('on'); im.classList.add('show');
    }
    warmAhead(i);
  }
  const cueAt = (tm) => { let lo = 0, hi = cues.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cues[mid][0] <= tm) lo = mid; else hi = mid - 1; } return lo; };
  for (let k = 0; k < 3; k++) imgFor(cues[k][1]);   // first stills start loading as soon as the credits open

  // ---- one clock for everything: the song's own time while it plays (lyric-exact), a steady timer otherwise (muted, or before sound unlocks) ----
  const H = () => window.innerHeight;
  let wall = 0, loops = 0, lastCT = 0, tClock = 0, tm = 0, clockSrc = 'wall';
  const audioLive = () => speed === 1 && !!music && !music.paused && !music.muted && !isMuted && music.readyState >= 2 && music.currentTime > 0;
  function advanceClock(dt) {
    if (audioLive()) {
      const ct = music.currentTime; if (ct < lastCT - 20) loops++; lastCT = ct;
      tClock = loops * MUSIC_DURATION + ct; tm = ct; wall = tClock; clockSrc = 'audio';
    } else { wall += dt * speed; tClock = wall; tm = wall % MUSIC_DURATION; clockSrc = 'wall'; }
  }
  let y = H() + 20, done = false, last = performance.now(), raf = 0, total = 0;
  const finish = () => {
    if (done) return; done = true; end.classList.add('show'); skip.style.display = 'none';
    y = -roll.scrollHeight + H() * 0.38; roll.style.transform = 'translateY(' + y + 'px)';
    if (onEnd) onEnd();
  };
  function tick(dt) {
    advanceClock(dt);
    const ci = cueAt(tm); if (ci !== cueI) showCue(ci, tm);
    if (!done) {
      const p = Math.min(1, tClock / CREDITS_END), y0 = H() + 20, y1 = -roll.scrollHeight + H() * 0.38;
      y = y0 + (y1 - y0) * p; roll.style.transform = 'translateY(' + y + 'px)';
      if (p >= 1) finish();
    }
  }
  function seek(t) {   // test / debug hook: jump the shared clock (also moves the song when it is playing)
    wall = t; loops = Math.floor(t / MUSIC_DURATION);
    if (music && !music.paused && !isMuted) { try { music.currentTime = t % MUSIC_DURATION; lastCT = music.currentTime; } catch (e) {} }
    tClock = t; tm = t % MUSIC_DURATION; tick(0);
  }
  skip.addEventListener('click', finish);
  end.querySelector('#l3Again').addEventListener('click', () => { stopMusic(); location.href = location.pathname + '?level=3'; });
  for (const a of end.querySelectorAll('.levels a')) a.addEventListener('click', stopMusic);
  end.querySelector('#l3Select').addEventListener('click', () => end.querySelector('.levels').classList.toggle('show'));
  const loop = (now) => {
    const dt = Math.min(1, Math.max(0, (now - last) / 1000)); last = now; total += dt;   // real elapsed time (slow frames must not slow the reel clock)
    tick(dt);
    raf = requestAnimationFrame(loop);
  };
  tick(0);
  raf = requestAnimationFrame(loop);
  return {
    root, skip: finish, setMuted, stop() { cancelAnimationFrame(raf); stopMusic(); root.remove(); },
    seek, cueLog,
    state: () => ({ done, y: Math.round(y), cue: cues[Math.max(0, cueI)][2], cueIndex: cueI, still: cues[Math.max(0, cueI)][1], clock: +tClock.toFixed(2), cueTime: +tm.toFixed(2), clockSource: clockSrc, loaded: [...imgEls.keys()].length, seconds: +total.toFixed(1), music: !!music && !music.paused && !music.muted, musicInfo: music ? { src: music.src.split('/').slice(-2).join('/'), paused: music.paused, currentTime: +music.currentTime.toFixed(2), loop: music.loop, muted: music.muted, volume: +music.volume.toFixed(2) } : null, pendingGesture: gestureArmed, text: roll.textContent }),
  };
}
