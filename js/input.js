// Touch controls (multi-touch) + keyboard.
// Driving: input.left / right / gas / brake.  On foot: input.move (joystick or keys), input.lookDelta (drag to turn the camera).
//
// Touch screens (iPhone Safari, Android Chrome) are driven by native Touch Events, tracked by touch.identifier, so a left
// thumb on the joystick and a right thumb on SPRINT / ATTACK never steal each other. Mouse / pen keep using Pointer Events.
// Pointer events that come from a touch are ignored here so nothing fires twice.

const isTouchPointer = (e) => e.pointerType === 'touch';
const findTouch = (list, id) => { for (const t of list) if (t.identifier === id) return t; return null; };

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
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop, { passive: false });
    let lastEnd = 0;
    document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastEnd < 350) stop(e); lastEnd = n; }, { passive: false });
    // iOS Safari double-tap "smart zoom" guard on the game controls: cancel the touch start on the joystick, the on-foot
    // buttons, the driving buttons and the game screen. Real UI buttons (sound, reset, objective, SKIP, PLAY / TAP TO START)
    // are not in this list, so their normal tap / click still works.
    const GAME_CONTROLS = '#joyZone, #footPad, #footPad button, #controls .pad, #btnAction, #btnDoor, #game';
    document.addEventListener('touchstart', (e) => {
      const t = e.target;
      if (t && t.closest && t.closest(GAME_CONTROLS)) stop(e);
    }, { passive: false, capture: true });

    // driving buttons (+ ATTACK / DIVE / UP / FIRE, which share the .pad class)
    for (const btn of document.querySelectorAll('.pad')) {
      const set = this.touch[btn.dataset.key];
      if (!set) continue;
      const refresh = () => btn.classList.toggle('down', set.size > 0);
      const down = (e) => { if (isTouchPointer(e)) return; stop(e); set.add('p' + e.pointerId); refresh(); try { btn.setPointerCapture(e.pointerId); } catch (_) {} this._first(); };
      const up = (e) => { if (isTouchPointer(e)) return; set.delete('p' + e.pointerId); refresh(); };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
      btn.addEventListener('touchstart', (e) => {
        stop(e);
        for (const t of e.changedTouches) set.add('t' + t.identifier);
        refresh(); this._first();
      }, { passive: false });
      const touchUp = (e) => { for (const t of e.changedTouches) set.delete('t' + t.identifier); refresh(); };
      btn.addEventListener('touchend', touchUp);
      btn.addEventListener('touchcancel', touchUp);
    }

    // walking joystick: put your thumb anywhere in the left-bottom area
    const zone = document.getElementById('joyZone'), base = document.getElementById('joyBase'), knob = document.getElementById('joyKnob');
    const R = 55;
    let cx = 0, cy = 0;
    // #joyBase is positioned inside #joyZone (which starts part-way down the screen), so use coordinates relative to the zone
    const show = (x, y) => { const r = zone.getBoundingClientRect(); base.style.left = (x - r.left) + 'px'; base.style.top = (y - r.top) + 'px'; base.classList.add('on'); };
    const moveKnob = (dx, dy) => { knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; };
    const joyStart = (id, x, y) => { this.joy.id = id; cx = x; cy = y; show(x, y); moveKnob(0, 0); this.joy.x = 0; this.joy.y = 0; this._first(); };
    const joyMove = (x, y) => {
      let dx = x - cx, dy = y - cy; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      moveKnob(dx, dy);
      this.joy.x = dx / R; this.joy.y = -dy / R;
    };
    const joyEnd = () => { this.joy.id = null; this.joy.x = 0; this.joy.y = 0; base.classList.remove('on'); moveKnob(0, 0); };
    zone.addEventListener('pointerdown', (e) => {
      if (isTouchPointer(e)) return;
      stop(e); if (this.joy.id !== null) return;
      joyStart('p' + e.pointerId, e.clientX, e.clientY);
      try { zone.setPointerCapture(e.pointerId); } catch (_) {}
    });
    zone.addEventListener('pointermove', (e) => { if (isTouchPointer(e) || this.joy.id !== 'p' + e.pointerId) return; joyMove(e.clientX, e.clientY); });
    const joyUp = (e) => { if (isTouchPointer(e) || this.joy.id !== 'p' + e.pointerId) return; joyEnd(); };
    zone.addEventListener('pointerup', joyUp); zone.addEventListener('pointercancel', joyUp); zone.addEventListener('lostpointercapture', joyUp);
    zone.addEventListener('touchstart', (e) => {
      stop(e);
      if (this.joy.id !== null) return;   // already steering with another finger
      const t = e.changedTouches[0];
      if (t) joyStart('t' + t.identifier, t.clientX, t.clientY);
    }, { passive: false });
    zone.addEventListener('touchmove', (e) => {
      stop(e);
      if (this.joy.id === null) return;
      const t = findTouch(e.changedTouches, Number(String(this.joy.id).slice(1)));
      if (t && String(this.joy.id)[0] === 't') joyMove(t.clientX, t.clientY);
    }, { passive: false });
    const joyTouchUp = (e) => {
      if (this.joy.id === null || String(this.joy.id)[0] !== 't') return;
      if (findTouch(e.changedTouches, Number(String(this.joy.id).slice(1)))) joyEnd();
    };
    zone.addEventListener('touchend', joyTouchUp);
    zone.addEventListener('touchcancel', joyTouchUp);

    // drag on the open screen to turn the camera (on foot)
    const canvas = document.getElementById('game');
    canvas.addEventListener('pointerdown', (e) => { if (isTouchPointer(e) || this.lookId !== null) return; this.lookId = 'p' + e.pointerId; this.lookLast = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch (_) {} this._first(); });
    canvas.addEventListener('pointermove', (e) => { if (isTouchPointer(e) || this.lookId !== 'p' + e.pointerId) return; this.lookDx += e.clientX - this.lookLast; this.lookLast = e.clientX; });
    const lookUp = (e) => { if (!isTouchPointer(e) && this.lookId === 'p' + e.pointerId) this.lookId = null; };
    canvas.addEventListener('pointerup', lookUp); canvas.addEventListener('pointercancel', lookUp); canvas.addEventListener('lostpointercapture', lookUp);
    canvas.addEventListener('touchstart', (e) => {
      if (this.lookId !== null) return;
      const t = e.changedTouches[0]; if (!t) return;
      this.lookId = 't' + t.identifier; this.lookLast = t.clientX; this._first();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      if (this.lookId === null || String(this.lookId)[0] !== 't') return;
      const t = findTouch(e.changedTouches, Number(String(this.lookId).slice(1)));
      if (!t) return;
      this.lookDx += t.clientX - this.lookLast; this.lookLast = t.clientX;
    }, { passive: false });
    const lookTouchUp = (e) => { if (this.lookId !== null && String(this.lookId)[0] === 't' && findTouch(e.changedTouches, Number(String(this.lookId).slice(1)))) this.lookId = null; };
    canvas.addEventListener('touchend', lookTouchUp);
    canvas.addEventListener('touchcancel', lookTouchUp);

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
