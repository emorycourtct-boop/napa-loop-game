// Dec 20: portrait phone HUD. The Final Level token counter (#l3Tokens) and compass arrow (#l3Arrow, made by level3.js) join the top-left HUD stack
// so it sits below the objective box instead of overlapping it. In landscape #hudLeft is display:contents, so nothing moves.
(() => {
  const left = document.getElementById('hudLeft');
  if (!left) return;
  // tokens first, then the compass below them
  const adopt = () => {
    for (const id of ['l3Tokens', 'l3Arrow']) { const a = document.getElementById(id); if (a && a.parentNode !== left) left.appendChild(a); }
  };
  adopt();
  new MutationObserver(adopt).observe(document.body, { childList: true });
})();
