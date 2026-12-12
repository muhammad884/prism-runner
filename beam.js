// beam.js - traces one beam through the room. No drawing here.
export const MAX_BOUNCES = 12;
const EPS = 1e-4;
const FAR = 4000;

export function makeOut() {
  return { pts: new Float32Array((MAX_BOUNCES + 2) * 2), n: 0, bounces: 0 };
}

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
  const cc = fx * fx + fy * fy - c.r * c.r;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t > EPS ? t : -1;
}

// world = { walls, mirrors, crystals, mirrorHalf }
// Marks mirror.beamed / crystal.beamed once per trace (no double hits).
export function trace(world, sx, sy, dx, dy, out) {
  const walls = world.walls, mirrors = world.mirrors, crystals = world.crystals;
  const half = world.mirrorHalf, len = half * 2;
  let px = sx, py = sy, last = -1, np = 0;
  out.pts[np * 2] = px; out.pts[np * 2 + 1] = py; np++;
  out.bounces = 0;
  for (let i = 0; i <= MAX_BOUNCES; i++) {
    let best = FAR, kind = 0, bi = -1, nx = 0, ny = 0;
    for (let w = 0; w < walls.length; w++) {
      const t = rayRect(px, py, dx, dy, walls[w]);
      if (t > EPS && t < best) { best = t; kind = 1; bi = w; }
    }
    for (let m = 0; m < mirrors.length; m++) {
      if (m === last) continue;
      const mm = mirrors[m];
      const ex = Math.cos(mm.ang) * len, ey = Math.sin(mm.ang) * len;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const qx = mm.x - ex / 2 - px, qy = mm.y - ey / 2 - py;
      const t = (qx * ey - qy * ex) / den;
      const u = (qx * dy - qy * dx) / den;
      if (t > EPS && t < best && u >= 0 && u <= 1) {
        best = t; kind = 2; bi = m; nx = -ey / len; ny = ex / len;
      }
    }
    for (let c = 0; c < crystals.length; c++) {
      const t = rayCircle(px, py, dx, dy, crystals[c]);
      if (t > EPS && t < best) { best = t; kind = 3; bi = c; }
    }
    px += dx * best; py += dy * best;
    out.pts[np * 2] = px; out.pts[np * 2 + 1] = py; np++;
    if (kind === 2) {
      mirrors[bi].beamed = true;
      const dot = dx * nx + dy * ny;
      dx -= 2 * dot * nx; dy -= 2 * dot * ny;
      last = bi; out.bounces++;
    } else {
      if (kind === 3) crystals[bi].beamed = true;
      break;
    }
  }
  out.n = np;
}
