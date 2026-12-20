// End credits for the Final Level: a scrolling full-screen overlay, music, a highlight reel of real cutscene frames behind it,
// and PLAY AGAIN / LEVEL SELECT at the end. The creator credit is "The Consequence" and nothing else.
export const CREDIT_REEL = Array.from({ length: 16 }, (_, i) => 'img/reel/r' + String(i + 1).padStart(2, '0') + '.jpg');

const CSS = [
  '#l3Credits { position: fixed; inset: 0; z-index: 60; background: #05060a; color: #fff; overflow: hidden; font-family: -apple-system, system-ui, Segoe UI, Roboto, sans-serif; opacity: 0; transition: opacity 1.2s; }',
  '#l3Credits.on { opacity: 1; }',
  '#l3Credits .reel { position: absolute; inset: 0; }',
  '#l3Credits .reel img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 1.4s; transform: scale(1.02); }',
  '#l3Credits .reel img.show { opacity: .75; animation: l3Ken 7s linear forwards; }',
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
].join('\n');

const BLOCKS = [
  ['h1', "IT'S MY DAY"], ['p.soft', 'Mission 4'], ['p.soft', 'THE END'],
  ['h2', 'CREATED BY'], ['p.big', 'The Consequence'],
  ['h2', 'STARRING'], ['p', 'Shelly'], ['p', 'Gavin'], ['p', 'Destiny'], ['p', 'Frank'], ['p', 'Christine'], ['p', 'Four Hands'], ['p', 'Uncle Paul'],
  ['h2', 'THE MAINE TOKENS'], ['p', "Chuck's \"TUMBLEDOWN\" VHS tape"], ['p', "Mary's order pad"], ['p', "Jim's brass hose nozzle"], ['p', "Mort's bon bon"], ['p', "Dom's lucky bingo dauber"],
  ['h2', 'MISSIONS'], ['p', "If You're Comfortable, You're Worthless"], ['p', 'Not On My Watch'], ['p', 'Good Shit'], ['p', "It's My Day"],
  ['h2', 'BUILT WITH'], ['p', 'Three.js'],
  ['p.big', ' '], ['p.big', 'Thank you for playing.'],
];

let styled = false;
export function playCredits({ musicUrl = 'audio/music/level1_intro_loop.mp3', muted = false, onEnd = null, speed = 1, reel = CREDIT_REEL } = {}) {
  if (!styled) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); styled = true; }
  const root = document.createElement('div'); root.id = 'l3Credits';
  const reelEl = document.createElement('div'); reelEl.className = 'reel';
  const imgs = reel.map(() => { const im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; reelEl.appendChild(im); return im; });
  const shade = document.createElement('div'); shade.className = 'shade';
  const roll = document.createElement('div'); roll.className = 'roll';
  for (const [tag, text] of BLOCKS) {
    const [t, cls] = tag.split('.'); const el = document.createElement(t); if (cls) el.className = cls; el.textContent = text; roll.appendChild(el);
  }
  const end = document.createElement('div'); end.className = 'end';
  end.innerHTML = '<button class="again" id="l3Again">PLAY AGAIN</button><button class="alt select" id="l3Select">LEVEL SELECT</button>' +
    '<div class="levels"><a href="?level=1">Level 1</a><a href="?level=2">Level 2</a><a href="?level=3">Level 3: It\'s My Day</a></div>';
  const skip = document.createElement('button'); skip.className = 'skip'; skip.textContent = 'SKIP >';
  root.append(reelEl, shade, roll, end, skip); document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('on'));

  let music = null;
  if (!muted && musicUrl) { music = new Audio(musicUrl); music.loop = true; music.volume = 0.55; music.play().catch(() => {}); }

  // highlight reel: one still every ~4.5 s, loaded just before it is shown
  let ri = -1, reelT = 99;
  const nextStill = () => { ri = (ri + 1) % imgs.length; const im = imgs[ri]; if (!im.src) im.src = reel[ri]; for (const o of imgs) o.classList.remove('show'); void im.offsetWidth; im.classList.add('show'); const pre = imgs[(ri + 1) % imgs.length]; if (!pre.src) pre.src = reel[(ri + 1) % imgs.length]; };

  const H = () => window.innerHeight;
  let y = H() + 20, done = false, last = performance.now(), raf = 0, total = 0;
  const finish = () => {
    if (done) return; done = true; end.classList.add('show'); skip.style.display = 'none';
    y = H() * 0.12 - roll.scrollHeight * 0 ; roll.style.transform = 'translateY(' + (-roll.scrollHeight + H() * 0.38) + 'px)';
    if (onEnd) onEnd();
  };
  skip.addEventListener('click', finish);
  end.querySelector('#l3Again').addEventListener('click', () => { location.href = location.pathname + '?level=3'; });
  end.querySelector('#l3Select').addEventListener('click', () => end.querySelector('.levels').classList.toggle('show'));
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; total += dt;
    if (!done) {
      y -= 38 * speed * dt; roll.style.transform = 'translateY(' + y + 'px)';
      reelT += dt * speed; if (reelT > 4.5) { reelT = 0; nextStill(); }
      if (y < -roll.scrollHeight + H() * 0.38) finish();
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return {
    root, skip: finish, stop() { cancelAnimationFrame(raf); if (music) music.pause(); root.remove(); },
    state: () => ({ done, y: Math.round(y), reelIndex: ri, seconds: +total.toFixed(1), music: !!music && !music.paused, text: roll.textContent }),
  };
}
