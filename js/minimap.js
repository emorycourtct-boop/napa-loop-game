// GTA-style mini map: the static layer (ground, lakes, pools, roads, houses) is drawn once to an offscreen canvas.
// Every update it is blitted rotated + moved so the player stays in the middle and "up" is where the camera looks; then the dots go on top.

const HOSTILE = new Set(['dog', 'monster', 'bear']);
const SMALL = new Set(['raccoon', 'squirrel', 'bird', 'crow', 'gull', 'hawk']);

function u0(m) { return m.dpr * 1.5; }
export class Minimap {
  constructor(world, canvas) {
    this.world = world; this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.big = false; this.size = 0; this.acc = 1; this.lastYaw = 99;
    this.B = world.bounds;
    this.res = 2.0;   // static map pixels per meter
    this._buildStatic();
    canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.big = !this.big; this.size = 0; this.acc = 1; });
  }

  _buildStatic() {
    const B = this.B, R = this.res;
    const c = document.createElement('canvas');
    c.width = Math.ceil((B.maxX - B.minX) * R); c.height = Math.ceil((B.maxZ - B.minZ) * R);
    const g = c.getContext('2d');
    const X = (x) => (x - B.minX) * R, Z = (z) => (z - B.minZ) * R;
    g.fillStyle = '#5f8a45'; g.fillRect(0, 0, c.width, c.height);
    const tris = (list, color) => { g.fillStyle = color; g.beginPath(); for (const t of list) { g.moveTo(X(t[0][0]), Z(t[0][1])); g.lineTo(X(t[1][0]), Z(t[1][1])); g.lineTo(X(t[2][0]), Z(t[2][1])); g.closePath(); } g.fill(); };
    tris((this.world.lakeTris || []).map((t) => [t.a, t.b, t.c]), '#2f8fd6');
    tris(this.world.roads || [], '#3a3d42');
    const rect = (b, fill, stroke) => {
      g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(b.yaw);
      g.fillStyle = fill; g.fillRect(-b.hx * R, -b.hz * R, b.hx * 2 * R, b.hz * 2 * R);
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.2; g.strokeRect(-b.hx * R, -b.hz * R, b.hx * 2 * R, b.hz * 2 * R); }
      g.restore();
    };
    for (const b of this.world.boxes) {
      if (b.kind === 'house') rect(b, '#e9dfc8', '#8a7d63');
      else if (b.kind === 'clubhouse') rect(b, '#d8c9a8', '#8a7d63');
    }
    for (const p of this.world.pools || []) {
      g.save(); g.translate(X(p.x), Z(p.z)); g.rotate(p.yaw);
      g.fillStyle = '#5fd0ff'; g.fillRect(-p.hx * R, -p.hz * R, p.hx * 2 * R, p.hz * 2 * R); g.restore();
    }
    this.static = c;
  }

  _resize() {
    const vw = window.innerWidth, vh = window.innerHeight, portrait = vh > vw;
    const css = this.big ? Math.min(vw, vh) * 0.84 : Math.max(84, Math.min(132, Math.min(vw, vh) * (portrait ? 0.26 : 0.3)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.style.width = this.canvas.style.height = css + 'px';
    this.canvas.width = Math.round(css * dpr); this.canvas.height = Math.round(css * dpr);
    this.size = css; this.dpr = dpr;
    this.range = this.big ? 190 : 62;   // meters across the map
  }

  // data: { x, z, yaw, camYaw, cars:[{x,z}], gear:[{x,z}], npcs:[{x,z,type,dead,body}], birds:[{x,z}] }
  draw(dt, d) {
    if (!this.size || this._vw !== window.innerWidth) { this._vw = window.innerWidth; this._resize(); }
    this.acc += dt;
    if (this.acc < 0.05 && Math.abs(d.camYaw - this.lastYaw) < 0.002) return;   // ~20 updates a second is plenty
    this.acc = 0; this.lastYaw = d.camYaw;
    const ctx = this.ctx, S = this.canvas.width, half = S / 2, k = S / this.range;   // device px per meter
    const R = this.res;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    if (this.big) { const r = S * 0.06; if (ctx.roundRect) ctx.roundRect(0, 0, S, S, r); else ctx.rect(0, 0, S, S); } else ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#5f8a45'; ctx.fillRect(0, 0, S, S);
    // static layer: screen right = camera right, screen up = camera forward
    const th = d.camYaw, cs = Math.cos(th), sn = Math.sin(th), f = k / R;
    const a = -cs * f, b = -sn * f, c2 = sn * f, d2 = -cs * f;
    const px = (d.x - this.B.minX) * R, pz = (d.z - this.B.minZ) * R;
    ctx.setTransform(a, b, c2, d2, half - (a * px + c2 * pz), half - (b * px + d2 * pz));
    ctx.drawImage(this.static, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const P = (x, z) => { const dx = x - d.x, dz = z - d.z; return [half + k * (-cs * dx + sn * dz), half + k * (-sn * dx - cs * dz)]; };
    const dot = (x, z, r, fill, stroke) => { const [sx, sy] = P(x, z); ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.lineWidth = 1.2 * this.dpr; ctx.strokeStyle = stroke; ctx.stroke(); } };
    const u = this.dpr * (this.big ? 1.5 : 1);
    for (const c of d.cars) dot(c.x, c.z, 3.2 * u, '#ffd23f', '#5a4300');
    for (const s of d.gear) {
      if (s.kind === 'home') {   // parents' house: a small house icon, kept at the edge of the map when it is far away
        let [hx, hy] = P(s.x, s.z);
        const lim = this.big ? half - 14 * u0(this) : half - 9 * this.dpr;
        const ox = hx - half, oy = hy - half, od = Math.hypot(ox, oy);
        if (od > lim) { hx = half + ox / od * lim; hy = half + oy / od * lim; }
        const q = (this.big ? 7 : 5.5) * this.dpr;
        ctx.save(); ctx.translate(hx, hy);
        ctx.beginPath(); ctx.moveTo(-q, 0); ctx.lineTo(0, -q); ctx.lineTo(q, 0); ctx.lineTo(q, q * 0.9); ctx.lineTo(-q, q * 0.9); ctx.closePath();
        ctx.fillStyle = '#ff4fa3'; ctx.fill(); ctx.lineWidth = 1.4 * this.dpr; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.restore();
        continue;
      }
      let [sx, sy] = P(s.x, s.z);
      const lim = this.big ? half - 14 * u0(this) : half - 9 * this.dpr;
      const ox = sx - half, oy = sy - half, od = Math.hypot(ox, oy);
      ctx.save();
      if (od > lim) {
        sx = half + ox / od * lim; sy = half + oy / od * lim;
        ctx.translate(sx, sy); ctx.rotate(Math.atan2(oy, ox));
        const q = (this.big ? 7 : 5.5) * this.dpr;
        ctx.beginPath(); ctx.moveTo(q, 0); ctx.lineTo(-q * 0.7, -q * 0.75); ctx.lineTo(-q * 0.3, 0); ctx.lineTo(-q * 0.7, q * 0.75); ctx.closePath();
        ctx.fillStyle = '#35e0ff'; ctx.fill(); ctx.lineWidth = 1.4 * this.dpr; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      } else {
        ctx.translate(sx, sy); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#35e0ff'; ctx.strokeStyle = '#063a48'; ctx.lineWidth = 1.2 * this.dpr; ctx.fillRect(-3 * u, -3 * u, 6 * u, 6 * u); ctx.strokeRect(-3 * u, -3 * u, 6 * u, 6 * u);
      }
      ctx.restore();
    }
    for (const n of d.npcs) {
      if (n.body) {
        const [sx, sy] = P(n.x, n.z), r = 3.2 * u; ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 2 * u;
        ctx.beginPath(); ctx.moveTo(sx - r, sy - r); ctx.lineTo(sx + r, sy + r); ctx.moveTo(sx + r, sy - r); ctx.lineTo(sx - r, sy + r); ctx.stroke(); continue;
      }
      if (n.dead) continue;
      if (HOSTILE.has(n.type)) dot(n.x, n.z, (n.type === 'monster' ? 4.6 : 3.4) * u, '#ff3b3b', '#5a0000');
      else if (n.type === 'neighbor') dot(n.x, n.z, 2.8 * u, '#ffffff', '#333');
      else dot(n.x, n.z, 2.2 * u, '#d8b070', '#4a3320');
    }
    if (this.big) for (const p of d.pickups || []) {   // weapon / health pickups: only in the enlarged view
      const [sx, sy] = P(p.x, p.z), r = 2.4 * u;
      ctx.fillStyle = p.health ? '#5cff7a' : '#ffe066'; ctx.strokeStyle = '#333'; ctx.lineWidth = 1 * this.dpr;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2); ctx.strokeRect(sx - r, sy - r, r * 2, r * 2);
    }
    for (const q of d.birds || []) {   // small flying triangles
      const [sx, sy] = P(q.x, q.z), r = 2.6 * u;
      ctx.beginPath(); ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r, sy + r * 0.7); ctx.lineTo(sx - r, sy + r * 0.7); ctx.closePath();
      ctx.fillStyle = '#b9f2ff'; ctx.fill(); ctx.lineWidth = 1 * this.dpr; ctx.strokeStyle = '#1b4a5a'; ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    if (this.big) { const r = S * 0.06; if (ctx.roundRect) ctx.roundRect(2, 2, S - 4, S - 4, r); else ctx.rect(2, 2, S - 4, S - 4); } else ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.lineWidth = 3 * this.dpr; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
    // player arrow, always in the middle, points where the player faces
    const rel = d.yaw - d.camYaw;
    ctx.save(); ctx.translate(half, half); ctx.rotate(-rel);
    ctx.beginPath(); ctx.moveTo(0, -8 * u); ctx.lineTo(5.5 * u, 6 * u); ctx.lineTo(0, 3 * u); ctx.lineTo(-5.5 * u, 6 * u); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 1.6 * this.dpr; ctx.strokeStyle = '#111'; ctx.stroke();
    ctx.restore();
  }
}
