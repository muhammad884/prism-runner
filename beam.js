// beam.js - traces all beams through a room. No drawing here.
// Colors: 0 red, 1 blue, 2 green, 3 white (white splits at a prism).
export const MAX_BOUNCES = 12;
export const MAX_BEAMS = 10;
export const WHITE = 3;
const EPS = 1e-4, FAR = 4000, QMAX = 16;
const COS = Math.cos(0.5236), SIN = Math.sin(0.5236); // 30 degrees
const qx = new Float32Array(QMAX), qy = new Float32Array(QMAX);
const qdx = new Float32Array(QMAX), qdy = new Float32Array(QMAX);
const qc = new Uint8Array(QMAX);

export function makeOut() {
  const beams = [];
  for (let i = 0; i < MAX_BEAMS; i++) beams.push({ pts: new Float32Array((MAX_BOUNCES + 2) * 2), n: 0, color: 0 });
  return { beams, count: 0, bounces: 0 };
}

function enq(i, x, y, dx, dy, c) { qx[i] = x; qy[i] = y; qdx[i] = dx; qdy[i] = dy; qc[i] = c; }

function rayRect(px, py, dx, dy, r) {
  let tmin = -Infinity, tmax = Infinity;
  if (Math.abs(dx) < 1e-9) {
    if (px < r.x || px > r.x + r.w) return -1;
  } else {
    let t1 = (r.x - px) / dx, t2 = (r.x + r.w - px) / dx;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  }
  if (Math.abs(dy) < 1e-9) {
    if (py < r.y || py > r.y + r.h) return -1;
  } else {
    let t1 = (r.y - py) / dy, t2 = (r.y + r.h - py) / dy;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  }
  if (tmax < tmin || tmax < EPS) return -1;
  return tmin > EPS ? tmin : -1;
}

function rayCircle(px, py, dx, dy, c) {
  const fx = px - c.x, fy = py - c.y;
  const b = fx * dx + fy * dy;
  const cc = fx * fx + fy * fy - c.rad * c.rad;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t > EPS ? t : -1;
}

// world = { walls, blockers, mirrors, crystals, prisms, mirrorHalf }
// ems = [{x,y,dx,dy,color}]. Marks crystal.beamed / blocker.lit / mirror.beamed.
export function trace(world, ems, out) {
  const walls = world.walls, blk = world.blockers, mirrors = world.mirrors;
  const crystals = world.crystals, prisms = world.prisms, len = world.mirrorHalf * 2;
  let qn = 0;
  out.count = 0; out.bounces = 0;
  for (let e = 0; e < ems.length && qn < QMAX; e++) {
    const em = ems[e];
    enq(qn++, em.x, em.y, em.dx, em.dy, em.color);
  }
  while (qn > 0 && out.count < MAX_BEAMS) {
    qn--;
    let px = qx[qn], py = qy[qn], dx = qdx[qn], dy = qdy[qn];
    const col = qc[qn];
    const b = out.beams[out.count++];
    b.color = col; b.pts[0] = px; b.pts[1] = py;
    let np = 1, last = -1;
    for (let i = 0; i <= MAX_BOUNCES; i++) {
      let best = FAR, kind = 0, bi = -1, nx = 0, ny = 0;
      for (let w = 0; w < walls.length; w++) {
        const t = rayRect(px, py, dx, dy, walls[w]);
        if (t > EPS && t < best) { best = t; kind = 1; bi = w; }
      }
      for (let k = 0; k < blk.length; k++) {
        if (!blk[k].solid) continue;
        const t = rayRect(px, py, dx, dy, blk[k]);
        if (t > EPS && t < best) { best = t; kind = 5; bi = k; }
      }
      for (let m = 0; m < mirrors.length; m++) {
        if (m === last) continue;
        const mm = mirrors[m];
        const ex = Math.cos(mm.ang) * len, ey = Math.sin(mm.ang) * len;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const qx0 = mm.x - ex / 2 - px, qy0 = mm.y - ey / 2 - py;
        const t = (qx0 * ey - qy0 * ex) / den;
        const u = (qx0 * dy - qy0 * dx) / den;
        if (t > EPS && t < best && u >= 0 && u <= 1) {
          best = t; kind = 2; bi = m; nx = -ey / len; ny = ex / len;
        }
      }
      for (let c = 0; c < crystals.length; c++) {
        const t = rayCircle(px, py, dx, dy, crystals[c]);
        if (t > EPS && t < best) { best = t; kind = 3; bi = c; }
      }
      for (let p = 0; p < prisms.length; p++) {
        const t = rayCircle(px, py, dx, dy, prisms[p]);
        if (t > EPS && t < best) { best = t; kind = 4; bi = p; }
      }
      px += dx * best; py += dy * best;
      b.pts[np * 2] = px; b.pts[np * 2 + 1] = py; np++;
      if (kind === 2) {
        mirrors[bi].beamed = true;
        const dot = dx * nx + dy * ny;
        dx -= 2 * dot * nx; dy -= 2 * dot * ny;
        last = bi; out.bounces++;
      } else if (kind === 3) {
        if (crystals[bi].color === col) crystals[bi].beamed = true;
        break;
      } else if (kind === 4) {
        if (col === WHITE && qn + 3 <= QMAX) {
          const pr = prisms[bi], r = pr.rad + 3;
          const ax = dx * COS + dy * SIN, ay = -dx * SIN + dy * COS;  // -30deg
          const cx = dx * COS - dy * SIN, cy = dx * SIN + dy * COS;   // +30deg
          enq(qn++, pr.x + ax * r, pr.y + ay * r, ax, ay, 0);        // red
          enq(qn++, pr.x + dx * r, pr.y + dy * r, dx, dy, 2);        // green (straight)
          enq(qn++, pr.x + cx * r, pr.y + cy * r, cx, cy, 1);        // blue
        }
        break;
      } else {
        if (kind === 5 && blk[bi].color === col) blk[bi].lit = true;
        break;
      }
    }
    b.n = np;
  }
}
