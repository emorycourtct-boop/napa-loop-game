// Final Level (Larino Loop house) walking: a baked wall mask + floor-height layers (web/data/l3/l3_walk.bin, made by the build script).
// Pure functions, no browser calls, so the build checks can run the same code in Node.
export class Walk {
  constructor(meta, buf) {
    this.m = meta; this.nx = meta.nx; this.nz = meta.nz;
    this.wall = new Uint32Array(buf, 0, meta.wallBytes / 4);
    this.floor = new Int16Array(buf, meta.wallBytes, meta.floorBytes / 2);
    this.L = meta.layers; this.r = 0.16; this.step = 0.45; this.drop = 0.6;
  }
  idx(x, z) { const m = this.m, i = Math.floor((x - m.x0) / m.cell), j = Math.floor((z - m.z0) / m.cell); return (i < 0 || j < 0 || i >= this.nx || j >= this.nz) ? -1 : j * this.nx + i; }
  mask(y) { const b = this.m.bin; let lo = Math.floor((y + 0.45) / b), hi = Math.floor((y + 1.5) / b), mk = 0; for (let k = Math.max(0, lo); k <= hi && k < 32; k++) mk |= (1 << k); return mk; }
  wallAt(x, z, mk) { const k = this.idx(x, z); return k < 0 || (this.wall[k] & mk) !== 0; }
  blocked(x, z, y) {
    const mk = this.mask(y), r = this.r;
    if (this.wallAt(x, z, mk)) return true;
    for (let a = 0; a < 8; a++) { const t = a * Math.PI / 4; if (this.wallAt(x + Math.cos(t) * r, z + Math.sin(t) * r, mk)) return true; }
    return false;
  }
  groundAt(x, z, y) {
    const k = this.idx(x, z); if (k < 0) return null; let best = null;
    for (let l = 0; l < this.L; l++) { const v = this.floor[k * this.L + l]; if (v === -32768) continue; const h = v / 100; if (h <= y + this.step && h >= y - this.drop && (best === null || h > best)) best = h; }
    return best;
  }
  // try to move p ({x,y,z}) by (dx,dz); slides along walls. Returns true if it moved.
  move(p, dx, dz) {
    const tryAt = (nx, nz) => { const g = this.groundAt(nx, nz, p.y); if (g === null || this.blocked(nx, nz, g)) return false; p.x = nx; p.z = nz; p.gy = g; return true; };
    if (tryAt(p.x + dx, p.z + dz)) return true;
    let ok = false;
    if (dx !== 0 && tryAt(p.x + dx, p.z)) ok = true;
    if (dz !== 0 && tryAt(p.x, p.z + dz)) ok = true;
    return ok;
  }
}
