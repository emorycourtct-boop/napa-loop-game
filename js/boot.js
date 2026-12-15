// Picks what to run: Level 1 (default) or the free-roam sandbox (?mode=sandbox).
const mode = new URLSearchParams(location.search).get('mode') || 'level1';
document.body.dataset.mode = mode;
if (mode === 'sandbox') import('./main.js');
else import('./level1.js');

// Remember the very first touch/keypress anywhere (even on the loading screen) so Level 1 music can start right away.
window.__firstGesture = false;
const markGesture = () => { window.__firstGesture = true; };
for (const ev of ['pointerdown', 'touchstart', 'touchend', 'keydown', 'mousedown']) window.addEventListener(ev, markGesture, { passive: true, capture: true });
