// Shared death screen + checkpoints + easy mode. Any level can use it:
//   const life = createLife({ onRespawn(checkpoint) {...} });
//   life.setCheckpoint({ id, ...anything });  life.die('tentacle');  life.easy
// Death lines are keyed by the voice-file names in audio/voice/death/ (story/voice-lines.md).
// Subtitles only for now (voices are on hold). One random line, never the same twice in a row.

export const DEATH_LINES = {
  death_christine_01: { speaker: 'CHRISTINE', text: 'Dead again. Like his career.' },
  death_christine_02: { speaker: 'CHRISTINE', text: "I told the girls at the club he was in Maine. It was easier than saying Costco." },
  death_christine_03: { speaker: 'CHRISTINE', text: "Gavin would've survived that. And Gavin doesn't do anything." },
  death_christine_04: { speaker: 'CHRISTINE', text: "Get up, Michael. You're getting blood on the only nice thing you own. Which is leased." },
  death_christine_05: { speaker: 'CHRISTINE', text: "Your father's first wife died better than that." },
  death_christine_06: { speaker: 'CHRISTINE', text: 'Oh. Is that today?' },
  death_frank_01: { speaker: 'FRANK', text: 'I drive old people from hotels now, Michael. Part-time. For the stories.' },
  death_frank_02: { speaker: 'FRANK', text: "Hotel to the airport. Airport to the hotel. Seventy years old and I'm the youngest guy in the van." },
  death_frank_03: { speaker: 'FRANK', text: "They gave me a lanyard, Christine. I've never been prouder." },
  death_frank_04: { speaker: 'FRANK', text: 'Lady tipped me a butterscotch today. Unwrapped. From her purse. I ate it.' },
  death_frank_05: { speaker: 'FRANK', text: "'You will drive old people from hotels.' ...Already do, pal." },
  death_frank_06: { speaker: 'FRANK', text: 'Getting hungry!' },
};

const CSS = [
  '#deathScreen { position: fixed; inset: 0; z-index: 60; display: none; align-items: center; justify-content: center; background: rgba(20,0,0,.72); touch-action: manipulation; }',
  '#deathScreen.show { display: flex; }',
  '#deathScreen .box { width: min(88vw, 460px); background: #1a0d12; border: 2px solid #8a1f2d; border-radius: 16px; padding: 18px 20px; text-align: center; color: #fff; }',
  '#deathScreen h2 { margin: 0 0 10px; font-size: 34px; letter-spacing: 3px; color: #ff4a4a; }',
  '#deathScreen .who { font-size: 12px; opacity: .7; margin-bottom: 4px; letter-spacing: 1px; }',
  '#deathScreen .clip { font-size: 17px; line-height: 1.35; min-height: 48px; }',
  '#deathScreen .line { font-size: 12px; opacity: .55; margin-top: 6px; }',
  '#deathScreen button { margin-top: 14px; font: inherit; font-weight: 800; font-size: 17px; padding: 12px 22px; border-radius: 12px; border: 0; background: #f0a014; color: #111; }',
  '#deathScreen .wait { margin-top: 14px; font-size: 14px; opacity: .6; }',
  '#deathScreen .cartons { display: block; width: 150px; height: auto; margin: 0 auto 4px; }',
  '#btnEasy { font-weight: 800; font-size: 12px; }',
  '#btnEasy.on { background: #5be37d; color: #062; }',
].join('\n');

export function createLife({ onRespawn, storageKey = 'gta_easy_mode' } = {}) {
  if (!document.getElementById('deathCss')) { const st = document.createElement('style'); st.id = 'deathCss'; st.textContent = CSS; document.head.appendChild(st); }
  let el = document.getElementById('deathScreen');
  if (!el) {
    el = document.createElement('div'); el.id = 'deathScreen';
    el.innerHTML = '<div class="box"><img class="cartons" src="models/l1/takeout_cartons_death.png" alt="Takeout cartons"><h2>WASTED</h2><div class="who"></div><div class="clip"></div><div class="line"></div><button id="btnRespawn">Tap to respawn</button><div class="wait">...</div></div>';
    document.body.appendChild(el);
  }
  let easy = false;
  try { easy = localStorage.getItem(storageKey) === '1'; } catch (_) {}
  let btn = document.getElementById('btnEasy');
  if (!btn) {
    btn = document.createElement('button'); btn.id = 'btnEasy'; btn.className = 'small'; btn.setAttribute('aria-label', 'Easy mode on/off');
    (document.getElementById('topButtons') || document.body).appendChild(btn);
  }
  const paint = () => { btn.textContent = easy ? 'EASY' : 'NORMAL'; btn.classList.toggle('on', easy); };
  paint();
  const life = {
    checkpoint: null, dead: false, deaths: 0, lastKey: null, history: [],
    get easy() { return easy; },
    setEasy(v) { easy = !!v; try { localStorage.setItem(storageKey, easy ? '1' : '0'); } catch (_) {} paint(); },
    damageScale() { return easy ? 0.5 : 1; },
    setCheckpoint(cp) { life.checkpoint = cp; life.history.push(cp.id); },
    pickLine() {
      const keys = Object.keys(DEATH_LINES).filter((k) => k !== life.lastKey);
      const k = keys[Math.floor(Math.random() * keys.length)]; life.lastKey = k; return k;
    },
    die(cause = '') {
      if (life.dead) return;
      life.dead = true; life.deaths++;
      const key = life.pickLine(), L = DEATH_LINES[key];
      el.querySelector('.who').textContent = L.speaker === 'CHRISTINE' ? 'Christine, talking about him' : 'Frank, at the kitchen table';
      el.querySelector('.clip').innerHTML = '<b>' + L.speaker + ':</b> ' + L.text;
      el.querySelector('.line').textContent = key + (cause ? '  (' + cause + ')' : '');
      el.dataset.key = key;
      el.classList.add('show');
      const b = el.querySelector('#btnRespawn'), w = el.querySelector('.wait');
      b.style.display = 'none'; w.style.display = 'block';
      life.canRespawn = false;
      clearTimeout(life.t);
      life.t = setTimeout(() => { life.canRespawn = true; b.style.display = 'inline-block'; w.style.display = 'none'; }, 3000);
    },
    respawn() {
      if (!life.dead || !life.canRespawn) return false;
      life.dead = false; el.classList.remove('show');
      if (onRespawn) onRespawn(life.checkpoint);
      return true;
    },
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); life.setEasy(!easy); });
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); life.respawn(); });
  return life;
}
