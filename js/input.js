// Touch controls (multi-touch) + keyboard.
// Driving: input.left / right / gas / brake.  On foot: input.move (joystick or keys), input.lookDelta (drag to turn the camera).

export class Input {
  constructor() {
    this.touch = { left: new Set(), right: new Set(), gas: new Set(), brake: new Set(), attack: new Set(), dive: new Set(), up: new Set(), fire: new Set() };
    this.codes = new Set(); this.mode = 'foot';
    this.onPick = null;
    this.keys = new Set();
    this.joy = { x: 0, y: 0, id: null };
    this.lookDx = 0; this.lookId = null; this.lookLast = 0;
    this.onReset = null; this.onAction = null; this.onFirstInput = null;

    // block scrolling, pinch zoom, double-tap zoom, long-press menus
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    document.addEventListener('touchmove', stop, { passive: false });
    document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });
    document.addEventListener('contextmenu', stop);
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop);
    let lastEnd = 0;
    document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastEnd < 350) stop(e); lastEnd = n; }, { passive: false });

    // driving buttons
    for (const btn of document.querySelectorAll('.pad')) {
      const set = this.touch[btn.dataset.key];
      const down = (e) => { stop(e); set.add(e.pointerId); btn.classList.add('down'); try { btn.setPointerCapture(e.pointerId); } catch (_) {} this._first(); };
      const up = (e) => { set.delete(e.pointerId); if (set.size === 0) btn.classList.remove('down'); };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    }

    // walking joystick: put your thumb anywhere in the left-bottom area
    const zone = document.getElementById('joyZone'), base = document.getElementById('joyBase'), knob = document.getElementById('joyKnob');
    const R = 55;
    let cx = 0, cy = 0;
    const show = (x, y) => { base.style.left = x + 'px'; base.style.top = y + 'px'; base.classList.add('on'); };
    const moveKnob = (dx, dy) => { knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; };
    zone.addEventListener('pointerdown', (e) => {
      stop(e); if (this.joy.id !== null) return;
      this.joy.id = e.pointerId; cx = e.clientX; cy = e.clientY; show(cx, cy); moveKnob(0, 0);
      try { zone.setPointerCapture(e.pointerId); } catch (_) {}
      this._first();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joy.id) return;
      let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      moveKnob(dx, dy);
      this.joy.x = dx / R; this.joy.y = -dy / R;
    });
    const joyUp = (e) => { if (e.pointerId !== this.joy.id) return; this.joy.id = null; this.joy.x = 0; this.joy.y = 0; base.classList.remove('on'); moveKnob(0, 0); };
    zone.addEventListener('pointerup', joyUp); zone.addEventListener('pointercancel', joyUp); zone.addEventListener('lostpointercapture', joyUp);

    // drag on the open screen to turn the camera (on foot)
    const canvas = document.getElementById('game');
    canvas.addEventListener('pointerdown', (e) => { if (this.lookId !== null) return; this.lookId = e.pointerId; this.lookLast = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch (_) {} this._first(); });
    canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== this.lookId) return; this.lookDx += e.clientX - this.lookLast; this.lookLast = e.clientX; });
    const lookUp = (e) => { if (e.pointerId === this.lookId) this.lookId = null; };
    canvas.addEventListener('pointerup', lookUp); canvas.addEventListener('pointercancel', lookUp); canvas.addEventListener('lostpointercapture', lookUp);

    const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', KeyC: 'dive', KeyX: 'up', KeyK: 'fire' };
    window.addEventListener('keydown', (e) => {
      if (map[e.code]) { this.keys.add(map[e.code]); e.preventDefault(); this._first(); }
      if (e.code === 'Space' || e.code === 'KeyJ') { this.codes.add(e.code); e.preventDefault(); this._first(); }
      if (e.code === 'KeyG' && !e.repeat && this.onPick) { this._first(); this.onPick(); }
      if (e.code === 'KeyR' && !e.repeat && this.onReset) this.onReset();
      if ((e.code === 'KeyF' || e.code === 'KeyE') && !e.repeat && this.onAction) { this._first(); this.onAction(); }
    });
    window.addEventListener('keyup', (e) => { if (map[e.code]) this.keys.delete(map[e.code]); this.codes.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); for (const k in this.touch) this.touch[k].clear(); this.joy.x = this.joy.y = 0; });
  }
  _first() { if (this.onFirstInput) this.onFirstInput(); }
  is(k) { return this.touch[k].size > 0 || this.keys.has(k); }
  get fire() { return this.is('fire'); }
  get dive() { return this.is('dive'); }
  get up() { return this.is('up') || (this.mode === 'foot' && this.codes.has('Space')); }
  get left() { return this.is('left'); }
  get right() { return this.is('right'); }
  get gas() { return this.is('gas'); }
  get brake() { return this.is('brake') || (this.mode === 'car' && this.codes.has('Space')); }
  get attack() { return this.touch.attack.size > 0 || this.codes.has('KeyJ') || (this.mode === 'foot' && this.codes.has('Space')); }
  // -1 (right) ... +1 (left): left turns the car toward +x in this world
  get steer() { return (this.left ? 1 : 0) - (this.right ? 1 : 0); }
  // walking: x = right, y = forward, length 0..1
  get move() {
    let x = this.joy.x, y = this.joy.y;
    if (this.keys.has('left')) x -= 1; if (this.keys.has('right')) x += 1;
    if (this.keys.has('gas')) y += 1; if (this.keys.has('brake')) y -= 1;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y, len: Math.min(1, l) };
  }
  takeLook() { const d = this.lookDx; this.lookDx = 0; return d; }
  clearDriving() { for (const k in this.touch) this.touch[k].clear(); document.querySelectorAll('.pad.down').forEach((b) => b.classList.remove('down')); }
}

// Input that presses nothing (for a parked car)
export const NO_INPUT = { left: false, right: false, gas: false, brake: false, steer: 0 };
