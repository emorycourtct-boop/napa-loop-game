// Spoken lines, keyed by the voice-file name from story/voice-lines.md (same key the cutscene.json "voice" field uses).
// No audio is recorded yet, so every line shows as a subtitle only.
// When a recording arrives: put the file at the "file" path (relative to index.html) and set audio: true.
export const LINES = {
  // ---- Level 2 (story/voice-lines.md) ----
  shelly_m3_tree_exit: { speaker: 'SHELLY', text: "...Maine. Right where I left it.", file: 'audio/voice/level-2/shelly_m3_tree_exit.mp3', audio: 'auto' },
  shelly_m3_ditch_gear: { speaker: 'SHELLY', text: "I'm not walking through Maine in flippers.", file: 'audio/voice/level-2/shelly_m3_ditch_gear.mp3', audio: 'auto' },
  shelly_m4_one_moon: { speaker: 'SHELLY', text: "George, there's one moon. And nobody's coming off it to fuck you.", file: 'audio/voice/level-2/shelly_m4_one_moon.mp3', audio: 'auto' },
  shelly_m4_recap_10b: { speaker: 'SHELLY', text: "Then he shot it off again.", file: 'audio/voice/level-2/shelly_m4_recap_10b.mp3', audio: 'auto' },
  shelly_m4_wheels_on_bus: { speaker: 'SHELLY', text: "...Is that 'The Wheels on the Bus'?", file: 'audio/voice/level-2/shelly_m4_wheels_on_bus.mp3', audio: 'auto' },
  shelly_m4_bus_dive: { speaker: 'SHELLY', text: "How is he driving with just a passport!!??", file: 'audio/voice/level-2/shelly_m4_bus_dive.mp3', audio: 'auto' },
  shelly_m4_take_key: { speaker: 'SHELLY', text: "Tucky boy.", file: 'audio/voice/level-2/shelly_m4_take_key.mp3', audio: 'auto' },
  shelly_m4_supercharger: { speaker: 'SHELLY', text: "A Supercharger. In Bill's basement. ...Bill, you beautiful son of a bitch.", file: 'audio/voice/level-2/shelly_m4_supercharger.mp3', audio: 'auto' },
  shelly_m4_shower: { speaker: 'SHELLY', text: "Oh, that's the good pressure. That's rich-guy pressure.", file: 'audio/voice/level-2/shelly_m4_shower.mp3', audio: 'auto' },

  shelly_cp_my_day: { speaker: 'SHELLY', text: "It's my day.", file: 'audio/voice/shelly/shelly_cp_my_day.mp3', audio: false },
  shelly_cp_gas: { speaker: 'SHELLY', text: "If gas is killing you, you're doing something wrong.", file: 'audio/voice/shelly/shelly_cp_gas.mp3', audio: false },
  shelly_cp_comfortable: { speaker: 'SHELLY', text: "If you're comfortable, you're worthless.", file: 'audio/voice/shelly/shelly_cp_comfortable.mp3', audio: false },
  shelly_cp_backpack: { speaker: 'SHELLY', text: 'Backpack! Backpack!', file: 'audio/voice/shelly/shelly_cp_backpack.mp3', audio: false },
  shelly_m1_walking_home: { speaker: 'SHELLY', text: "Super manifold my balls! Guess I'm walking home.", file: 'audio/voice/level-1/shelly_m1_walking_home.mp3', audio: 'auto' },
  shelly_cp_fuckening: { speaker: 'SHELLY', text: 'Oh the fuckening!! So deep !!', file: 'audio/voice/shelly/shelly_cp_fuckening.mp3', audio: 'auto' },
  shelly_m1_what_was_that: { speaker: 'SHELLY', text: 'What the fuck was that?', file: 'audio/voice/level-1/shelly_m1_what_was_that.mp3', audio: false },
  // Part B: no-gear dive gag
  gavin_m2_nogear_01: { speaker: 'GAVIN', text: "Chat. My dad's drowning. Hold on, the lighting's good.", file: 'audio/voice/level-1/gavin_m2_nogear_01.mp3', audio: false },
  gavin_m2_nogear_02: { speaker: 'GAVIN', text: "Caption: optometrist can't see the bottom.", file: 'audio/voice/level-1/gavin_m2_nogear_02.mp3', audio: false },
  gavin_m2_nogear_03: { speaker: 'GAVIN', text: "Again? Chat's getting bored, Dad.", file: 'audio/voice/level-1/gavin_m2_nogear_03.mp3', audio: false },
  shelly_m2_nogear_tank: { speaker: 'SHELLY', text: "...I need a tank. Clubhouse has tanks. Delete that, Gavin.", file: 'audio/voice/level-1/shelly_m2_nogear_tank.mp3', audio: false },
  gavin_m2_nogear_posted: { speaker: 'GAVIN', text: 'Already posted.', file: 'audio/voice/level-1/gavin_m2_nogear_posted.mp3', audio: false },
  // Part B: egg roll scene (cutscene hook only; subtitles if no player)
  frank_m2_getting_hungry: { speaker: 'FRANK', text: 'Mmmm. Michael. Getting hungry!', file: 'audio/voice/level-1/frank_m2_getting_hungry.mp3', audio: false },
  shelly_m2_youre_eating: { speaker: 'SHELLY', text: "You're literally eating right now.", file: 'audio/voice/level-1/shelly_m2_youre_eating.mp3', audio: false },
  // Part B: squid Christine boss fight
  christine_m2_boss_01: { speaker: 'CHRISTINE', text: "Michael, you're forty-five. Your father had a Lexus at your age. And a mistress. Both paid off.", file: 'audio/voice/level-1/christine_m2_boss_01.mp3', audio: false },
  christine_m2_boss_02: { speaker: 'CHRISTINE', text: 'Look at you in that scuba gear. Like a sausage somebody gave up on.', file: 'audio/voice/level-1/christine_m2_boss_02.mp3', audio: false },
  christine_m2_boss_03: { speaker: 'CHRISTINE', text: 'I told the girls at bridge you died. It was easier.', file: 'audio/voice/level-1/christine_m2_boss_03.mp3', audio: false },
  christine_m2_boss_04: { speaker: 'CHRISTINE', text: 'Did you see that private jet went down? Rich people falling out of the sky. I slept like a baby.', file: 'audio/voice/level-1/christine_m2_boss_04.mp3', audio: false },
  christine_m2_boss_05: { speaker: 'CHRISTINE', text: "Costco optometrist. I tell people you're a doctor. Then I laugh.", file: 'audio/voice/level-1/christine_m2_boss_05.mp3', audio: false },
  christine_m2_boss_06: { speaker: 'CHRISTINE', text: "Gavin's going to turn out just like you. I've started praying against it.", file: 'audio/voice/level-1/christine_m2_boss_06.mp3', audio: false },
  christine_m2_boss_07: { speaker: 'CHRISTINE', text: "Swim faster, Michael. Oh, you can't. You never could.", file: 'audio/voice/level-1/christine_m2_boss_07.mp3', audio: false },
  christine_m2_boss_08: { speaker: 'CHRISTINE', text: 'Come give Mommy a hug.', file: 'audio/voice/level-1/christine_m2_boss_08.mp3', audio: false },
  christine_m2_defeat: { speaker: 'CHRISTINE', text: 'WHO SHIT IN MY PANTS!?', file: 'audio/voice/level-1/christine_m2_defeat.mp3', audio: false },
};

const voiceCache = new Map();
let manifestP = null;
// audio/voice/manifest.json lists the recordings that are really there, so a missing recording never causes a failed request
function voiceManifest() { if (!manifestP) manifestP = fetch('audio/voice/manifest.json').then((r) => r.ok ? r.json() : []).catch(() => []); return manifestP; }
function voiceFile(file) {
  if (!voiceCache.has(file)) voiceCache.set(file, voiceManifest().then((list) => list.includes(file) ? fetch(file).then((r) => {
    const type = r.headers.get('content-type') || '';
    if (!r.ok || /text\/html/.test(type)) return null;   // dev servers answer missing files with 404 (or an HTML page)
    return r.blob().then((b) => URL.createObjectURL(b));
  }).catch(() => null) : null).catch(() => null));
  return voiceCache.get(file);
}

// Show a line as a subtitle (and play its audio when it exists). Returns the seconds it stays on screen.
export function makeSay(el, sfx) {
  let timer = 0, current = null;
  return function say(key, seconds) {
    const L = LINES[key];
    if (!L) { console.warn('No line for', key); return 0; }
    const dur = seconds || Math.max(1.8, L.text.split(' ').length * 0.38 + 0.6);
    el.innerHTML = '<b>' + L.speaker + ':</b> ' + L.text;
    el.dataset.key = key;
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), dur * 1000);
    if (current) { try { current.pause(); } catch (_) {} current = null; }
    if (L.audio === 'auto') {
      // play the recording if it has been added; otherwise the subtitle alone (a missing file is not an error)
      if (!sfx || sfx.on) voiceFile(L.file).then((url) => { if (url && el.dataset.key === key) { current = new Audio(url); current.play().catch(() => {}); } });
    } else if (L.audio && (!sfx || sfx.on)) { current = new Audio(L.file); current.play().catch(() => {}); }
    return dur;
  };
}
