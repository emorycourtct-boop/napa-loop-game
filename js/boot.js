import './polish.js';   // polish pass: tone mapping, voice ducking, hit flash, interior fades
import './replay.js';   // Pass 2: run scorecard, chapter select, NORMAL/EASY/CHAOS
// Picks what to run: Level 1 (default) or the free-roam sandbox (?mode=sandbox).
const qs = new URLSearchParams(location.search);
const lv = qs.get('level');
const mode = lv === '3' ? 'level3' : lv === '2' ? 'level2' : (qs.get('mode') || 'level1');
document.body.dataset.mode = mode;
if (mode === 'sandbox') import('./main.js');
else if (mode === 'level3') import('./level3.js');   // Final Level: Mission 4 "It's My Day" at the Larino Loop house + End Credits (index.html?level=3)
else if (mode === 'level2') import('./level2.js');   // Level 2 (index.html?level=2, or the hand-off at the end of Level 1)
else import('./level1.js');

// Remember the very first touch/keypress anywhere (even on the loading screen) so Level 1 music can start right away.
window.__firstGesture = false;
const markGesture = () => { window.__firstGesture = true; };
for (const ev of ['pointerdown', 'touchstart', 'touchend', 'keydown', 'mousedown']) window.addEventListener(ev, markGesture, { passive: true, capture: true });
