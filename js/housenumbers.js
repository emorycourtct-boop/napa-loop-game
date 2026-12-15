import * as THREE from 'three';

// Real Napa Loop house numbers on a post at the street end of each driveway, facing the road.
// Numbers come from the house collider data (address field), which matches the Forge placements.
// 20104 Napa Loop (Shelly's parents' house) gets a bigger, brighter sign so it is easy to read from the road.
export function buildHouseNumbers(scene, world) {
  const houses = world.boxes.filter((b) => b.kind === 'house' && b.address);
  const roads = world.roads || [];
  const nearestRoad = (x, z) => {
    let best = null, bd = 1e9;
    for (const t of roads) for (const p of t) {
      const d = (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best ? { x: best[0], z: best[1], d: Math.sqrt(bd) } : { x: 36.99 + 0.2704 * z, z, d: 0 };
  };
  const postMat = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
  const out = [];
  for (const h of houses) {
    const num = String(h.address).split(' ')[0];
    const parents = num === '20104';
    // direction from the house straight across to the road (perpendicular to the road), so the sign faces the road
    const rdx = 0.2704, rdz = 1, rl = Math.hypot(rdx, rdz);
    let dx = rdz / rl, dz = -rdx / rl;
    const rx = 36.99 + 0.2704 * h.z;
    if ((rx - h.x) * dx < 0) { dx = -dx; dz = -dz; }
    const L = Math.abs(rx - h.x) / Math.abs(dx);
    // distance from the house centre to its wall along the road direction
    const ext = Math.min(h.hx / (Math.abs(dx * h.ax + dz * h.az) || 1e-3), h.hz / (Math.abs(dx * h.bx + dz * h.bz) || 1e-3));
    const dist = Math.max(ext + 1.5, L - 5.2);
    const x = h.x + dx * dist, z = h.z + dz * dist;
    const W = parents ? 3.4 : 1.7, H = parents ? 1.5 : 0.75, postH = parents ? 3.2 : 1.9;
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = parents ? 226 : 226;
    const g = cv.getContext('2d');
    g.fillStyle = parents ? '#fff36a' : '#f4f1e6'; g.fillRect(0, 0, cv.width, cv.height);
    g.lineWidth = parents ? 26 : 18; g.strokeStyle = parents ? '#b3161b' : '#1d2a3a'; g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, cv.width - g.lineWidth, cv.height - g.lineWidth);
    g.fillStyle = parents ? '#111' : '#14213a'; g.font = '900 170px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(num, cv.width / 2, cv.height / 2 + 8);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    const grp = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(parents ? 0.16 : 0.1, postH, parents ? 0.16 : 0.1), postMat);
    post.position.y = postH / 2; grp.add(post);
    sign.position.set(0, postH - H / 2 + 0.05, 0.1); grp.add(sign);
    if (parents) {   // a second sign on the back of the post is not needed (double sided); add a small "NAPA LOOP" strip
      const cv2 = document.createElement('canvas'); cv2.width = 512; cv2.height = 96; const g2 = cv2.getContext('2d');
      g2.fillStyle = '#b3161b'; g2.fillRect(0, 0, 512, 96); g2.fillStyle = '#fff'; g2.font = '900 62px Arial, sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('NAPA LOOP DR', 256, 50);
      const t2 = new THREE.CanvasTexture(cv2); t2.colorSpace = THREE.SRGBColorSpace;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.42), new THREE.MeshBasicMaterial({ map: t2, side: THREE.DoubleSide }));
      strip.position.set(0, postH - H - 0.2, 0.1); grp.add(strip);
    }
    grp.position.set(x, 0, z);
    grp.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;   // face along the street, so drivers see the numbers head-on (the sign is wide across the view)
    scene.add(grp);
    out.push({ num, x: +x.toFixed(2), z: +z.toFixed(2), parents });
  }
  return out;
}
