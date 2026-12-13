// Touch buttons (multi-touch) + keyboard. Read input.left / right / gas / brake each frame.

export class Input {
  constructor() {
    this.touch = { left: new Set(), right: new Set(), gas: new Set(), brake: new Set() };
    this.keys = new Set();
    this.onReset = null;
    this.onFirstInput = null;

    // block scrolling, pinch zoom, double-tap zoom, long-press menus
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    document.addEventListener('touchmove', stop, { passive: false });
    document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });
    document.addEventListener('contextmenu', stop);
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop);
    let lastEnd = 0;
    document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastEnd < 350) stop(e); lastEnd = n; }, { passive: false });

    for (const btn of document.querySelectorAll('.pad')) {
      const set = this.touch[btn.dataset.key];
      const down = (e) => { stop(e); set.add(e.pointerId); btn.classList.add('down'); try { btn.setPointerCapture(e.pointerId); } catch (_) {} this._first(); };
      const up = (e) => { set.delete(e.pointerId); if (set.size === 0) btn.classList.remove('down'); };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    }

    const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake' };
    window.addEventListener('keydown', (e) => {
      if (map[e.code]) { this.keys.add(map[e.code]); e.preventDefault(); this._first(); }
      if (e.code === 'KeyR' && this.onReset) this.onReset();
    });
    window.addEventListener('keyup', (e) => { if (map[e.code]) this.keys.delete(map[e.code]); });
    window.addEventListener('blur', () => { this.keys.clear(); for (const k in this.touch) this.touch[k].clear(); });
  }
  _first() { if (this.onFirstInput) this.onFirstInput(); }
  is(k) { return this.touch[k].size > 0 || this.keys.has(k); }
  get left() { return this.is('left'); }
  get right() { return this.is('right'); }
  get gas() { return this.is('gas'); }
  get brake() { return this.is('brake'); }
  // -1 (right) ... +1 (left): left turns the car toward +x in this world
  get steer() { return (this.left ? 1 : 0) - (this.right ? 1 : 0); }
}
