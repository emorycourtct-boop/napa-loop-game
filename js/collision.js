// Simple 2D (top-down) collision helpers. Everything is a rotated rectangle or a circle.
// Rotation convention (same as the 3D scene): local x -> (cos, -sin), local z -> (sin, cos).

export function makeBox(x, z, hx, hz, yaw, kind = 'house', h = 3) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x, z, hx, hz, yaw, ax: c, az: -s, bx: s, bz: c, r: Math.hypot(hx, hz), kind, h };
}

// Car is a rotated rectangle. Returns {nx,nz,depth} (push direction for the car) or null.
export function carVsBox(car, b) {
  const dx = car.x - b.x, dz = car.z - b.z;
  const reach = car.r + b.r;
  if (dx * dx + dz * dz > reach * reach) return null;
  const axes = [[car.ax, car.az], [car.bx, car.bz], [b.ax, b.az], [b.bx, b.bz]];
  let best = Infinity, nx = 0, nz = 0;
  for (const [ux, uz] of axes) {
    const d = dx * ux + dz * uz;
    const rc = car.hx * Math.abs(car.ax * ux + car.az * uz) + car.hz * Math.abs(car.bx * ux + car.bz * uz);
    const rb = b.hx * Math.abs(b.ax * ux + b.az * uz) + b.hz * Math.abs(b.bx * ux + b.bz * uz);
    const overlap = rc + rb - Math.abs(d);
    if (overlap <= 0) return null;
    if (overlap < best) { best = overlap; const sg = d >= 0 ? 1 : -1; nx = ux * sg; nz = uz * sg; }
  }
  return { nx, nz, depth: best };
}

// Car rectangle vs a round post (palm tree trunk).
export function carVsCircle(car, c) {
  const dx = c.x - car.x, dz = c.z - car.z;
  if (dx * dx + dz * dz > (car.r + c.r) * (car.r + c.r)) return null;
  const lx = dx * car.ax + dz * car.az;   // circle center in car space
  const lz = dx * car.bx + dz * car.bz;
  const px = Math.max(-car.hx, Math.min(car.hx, lx));
  const pz = Math.max(-car.hz, Math.min(car.hz, lz));
  const ex = lx - px, ez = lz - pz;
  const dist = Math.hypot(ex, ez);
  if (dist >= c.r) return null;
  let wx, wz, depth;
  if (dist > 1e-5) { // push car away from the circle
    const lnx = -ex / dist, lnz = -ez / dist;
    wx = lnx * car.ax + lnz * car.bx; wz = lnx * car.az + lnz * car.bz; depth = c.r - dist;
  } else { wx = -dx; wz = -dz; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; depth = c.r; }
  return { nx: wx, nz: wz, depth };
}

export function pointInTri(px, pz, a, b, c) {
  const d1 = (px - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (pz - b[1]);
  const d2 = (px - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (pz - c[1]);
  const d3 = (px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (pz - a[1]);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

// A round thing (a person) against any rotated rectangle (house box or the car).
// Returns {nx,nz,depth} = which way to push the circle out, or null.
export function circleVsObb(x, z, r, b) {
  const dx = x - b.x, dz = z - b.z;
  const reach = (b.r || Math.hypot(b.hx, b.hz)) + r;
  if (dx * dx + dz * dz > reach * reach) return null;
  const lx = dx * b.ax + dz * b.az, lz = dx * b.bx + dz * b.bz;
  const px = Math.max(-b.hx, Math.min(b.hx, lx)), pz = Math.max(-b.hz, Math.min(b.hz, lz));
  let ex = lx - px, ez = lz - pz;
  let dist = Math.hypot(ex, ez);
  if (dist >= r) return null;
  let lnx, lnz, depth;
  if (dist > 1e-5) { lnx = ex / dist; lnz = ez / dist; depth = r - dist; }
  else { // center is inside the box: leave by the nearest side
    const ox = b.hx - Math.abs(lx), oz = b.hz - Math.abs(lz);
    if (ox < oz) { lnx = Math.sign(lx) || 1; lnz = 0; depth = ox + r; } else { lnx = 0; lnz = Math.sign(lz) || 1; depth = oz + r; }
  }
  return { nx: lnx * b.ax + lnz * b.bx, nz: lnx * b.az + lnz * b.bz, depth };
}
