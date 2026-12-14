// Spoken lines, keyed by the voice-file name from story/voice-lines.md (same key the cutscene.json "voice" field uses).
// No audio is recorded yet, so every line shows as a subtitle only.
// When a recording arrives: put the file at the "file" path (relative to index.html) and set audio: true.
export const LINES = {
  shelly_cp_my_day: { speaker: 'SHELLY', text: "It's my day.", file: 'audio/voice/shelly/shelly_cp_my_day.mp3', audio: false },
  shelly_cp_gas: { speaker: 'SHELLY', text: "If gas is killing you, you're doing something wrong.", file: 'audio/voice/shelly/shelly_cp_gas.mp3', audio: false },
  shelly_cp_comfortable: { speaker: 'SHELLY', text: "If you're comfortable, you're worthless.", file: 'audio/voice/shelly/shelly_cp_comfortable.mp3', audio: false },
  shelly_m1_what_was_that: { speaker: 'SHELLY', text: 'What the fuck was that?', file: 'audio/voice/level-1/shelly_m1_what_was_that.mp3', audio: false },
};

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
    if (L.audio && (!sfx || sfx.on)) { current = new Audio(L.file); current.play().catch(() => {}); }
    return dur;
  };
}
