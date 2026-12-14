// Picks what to run: Level 1 (default) or the free-roam sandbox (?mode=sandbox).
const mode = new URLSearchParams(location.search).get('mode') || 'level1';
document.body.dataset.mode = mode;
if (mode === 'sandbox') import('./main.js');
else import('./level1.js');
