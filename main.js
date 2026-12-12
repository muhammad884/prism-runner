// main.js - Day 2 part 1: 3 tutorial rooms, 3 colors, crystals, barriers, exit, prism.
import { trace, makeOut } from './beam.js';
import { TUTORIAL, buildRoom, T, COLS, ROWS } from './rooms.js';

const W = 1280, H = 720;
const STEP = Math.PI / 12, REACH = 320, HALF = 19, SPEED = 220, HEAT = 0.7;
const NODASH = [], RDASH = [6, 8];
const DASHES = [[14, 10], [0.1, 9], NODASH, NODASH]; // red dashed, blue dotted, green solid
const PATW = [3, 4.5, 1.6, 1.6];
const CORE = ['#ff7a5a', '#6ab8ff', '#7dffb0', '#ffffff'];
const GLOW = ['#ff2a1a', '#2a6bff', '#22d46a', '#fff3c0'];
const DARK = ['#4a1810', '#102a58', '#0f4426'];
const SYM = ['\u25B2', '\u25CF', '\u25A0']; // triangle, circle, square
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const bgC = document.createElement('canvas');
const vigC = document.createElement('canvas');

// ---------- state
const S = {
  px: 0, py: 0, mirrors: [], curAng: Math.PI / 4, cleared: false, clearT: 0, roomIdx: 0,
  paused: false, time: 0, shake: 0, lowQ: false, debug: false, touch: false, pick: false,
  mx: 640, my: 360, k: 1, fps: 60, toast: '', toastT: 0, wheel: 0,
};
let R = null;
const world = { walls: [], blockers: [], mirrors: S.mirrors, crystals: [], prisms: [], mirrorHalf: HALF };
const out = makeOut();
const keys = Object.create(null);

function norm(a) { a %= Math.PI; return a < 0 ? a + Math.PI : a; }
function toast(s) { S.toast = s; S.toastT = 2.2; }
function loadRoom(i) {
  S.roomIdx = i;
  R = buildRoom(TUTORIAL[i]);
  world.walls = R.walls; world.blockers = R.blockers; world.crystals = R.crystals; world.prisms = R.prisms;
  S.mirrors.length = 0;
  S.px = R.startX; S.py = R.startY;
  S.cleared = false; S.clearT = 0; S.pick = false; S.toastT = 0; S.curAng = Math.PI / 4;
  out.count = 0;
  buildCaches();
}
function nextRoom() {
  if (!S.cleared || S.clearT < 0.6) return;
  loadRoom((S.roomIdx + 1) % TUTORIAL.length);
}

// ---------- particles (pooled)
const MAXP = 400;
const P = {
  x: new Float32Array(MAXP), y: new Float32Array(MAXP), vx: new Float32Array(MAXP),
  vy: new Float32Array(MAXP), life: new Float32Array(MAXP), max: new Float32Array(MAXP),
  size: new Float32Array(MAXP), ci: new Uint8Array(MAXP),
};
let pNext = 0, sparkAcc = 0;
function spawn(x, y, vx, vy, life, size, ci) {
  const i = pNext; pNext = (pNext + 1) % MAXP;
  P.x[i] = x; P.y[i] = y; P.vx[i] = vx; P.vy[i] = vy;
  P.life[i] = life; P.max[i] = life; P.size[i] = size; P.ci[i] = ci;
}
function burst(x, y, n, ci) {
  n = Math.floor(n * (S.lowQ ? 0.4 : 1));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.2832, sp = 60 + Math.random() * 220;
    spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.4 + Math.random() * 0.5, 6 + Math.random() * 8, ci);
  }
}
function makeSprite(r, g, b) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g2 = c.getContext('2d');
  const gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(' + r + ',' + g + ',' + b + ',0.85)');
  gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
  return c;
}
// index = color: 0 red, 1 blue, 2 green, 3 white
const sprites = [makeSprite(255, 80, 50), makeSprite(70, 150, 255), makeSprite(60, 230, 130), makeSprite(255, 240, 200)];

// ---------- helpers
function mirrorAt(c, r) {
  for (let i = 0; i < S.mirrors.length; i++) if (S.mirrors[i].c === c && S.mirrors[i].r === r) return S.mirrors[i];
  return null;
}
function inReach(x, y) { const dx = x - S.px, dy = y - S.py; return dx * dx + dy * dy <= REACH * REACH; }
function blocked(x, y) {
  const c = Math.floor(x / T), r = Math.floor(y / T);
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS || R.solid[r * COLS + c] === 1) return true;
  const bl = R.blockers;
  for (let i = 0; i < bl.length; i++) {
    const b = bl[i];
    if (b.solid && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return true;
  }
  return false;
}
function collides(x, y) { const h = 9; return blocked(x - h, y - h) || blocked(x + h, y - h) || blocked(x - h, y + h) || blocked(x + h, y + h); }
function removeMirror(m) {
  const i = S.mirrors.indexOf(m);
  if (i >= 0) S.mirrors.splice(i, 1);
  burst(m.x, m.y, 8, 3);
}

// ---------- actions
function leftClick() {
  const c = Math.floor(S.mx / T), r = Math.floor(S.my / T);
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return;
  const m = mirrorAt(c, r);
  if (m) {
    if (!inReach(m.x, m.y)) { toast('Too far - walk closer'); return; }
    if (S.pick) { removeMirror(m); S.pick = false; } else { m.ang = norm(m.ang + STEP); }
    return;
  }
  const cx = (c + 0.5) * T, cy = (r + 0.5) * T;
  if (blocked(cx, cy)) return;
  if (!inReach(cx, cy)) { toast('Too far - walk closer'); return; }
  if (S.mirrors.length >= R.mirrorsMax) { toast('No mirrors left - pick one up'); return; }
  S.mirrors.push({ c, r, x: cx, y: cy, ang: S.curAng, beamed: false });
  burst(cx, cy, 10, 3);
}
function rightClick() {
  const m = mirrorAt(Math.floor(S.mx / T), Math.floor(S.my / T));
  if (m && inReach(m.x, m.y)) removeMirror(m);
}
function rotateAt(dir) {
  const m = mirrorAt(Math.floor(S.mx / T), Math.floor(S.my / T));
  if (m && inReach(m.x, m.y)) m.ang = norm(m.ang + dir * STEP);
  else S.curAng = norm(S.curAng + dir * STEP);
}
function setPaused(v) {
  S.paused = v;
  if (v) for (const k in keys) keys[k] = false;
}

// ---------- input
const BTN = [
  { id: 'U', code: 'KeyW', x: 110, y: 510, w: 70, h: 70, label: '^' },
  { id: 'L', code: 'KeyA', x: 40, y: 580, w: 70, h: 70, label: '<' },
  { id: 'D', code: 'KeyS', x: 110, y: 580, w: 70, h: 70, label: 'v' },
  { id: 'R', code: 'KeyD', x: 180, y: 580, w: 70, h: 70, label: '>' },
  { id: 'ROT', x: 1040, y: 580, w: 90, h: 70, label: 'ROT' },
  { id: 'PICK', x: 1140, y: 580, w: 90, h: 70, label: 'PICK' },
  { id: 'RST', x: 1140, y: 500, w: 90, h: 60, label: 'RST' },
];
const held = new Map();
function btnAt(x, y) {
  for (let i = 0; i < BTN.length; i++) {
    const b = BTN[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}
function logical(e) {
  const r = canvas.getBoundingClientRect();
  S.mx = (e.clientX - r.left) / r.width * W;
  S.my = (e.clientY - r.top) / r.height * H;
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault(); logical(e);
  if (e.pointerType === 'touch') S.touch = true;
  if (S.paused) { setPaused(false); return; }
  if (S.cleared && S.clearT >= 0.6) { nextRoom(); return; }
  if (e.pointerType === 'touch') {
    const b = btnAt(S.mx, S.my);
    if (b) {
      if (b.code) { keys[b.code] = true; held.set(e.pointerId, b.code); }
      else if (b.id === 'ROT') S.curAng = norm(S.curAng + STEP);
      else if (b.id === 'PICK') S.pick = !S.pick;
      else if (b.id === 'RST') loadRoom(S.roomIdx);
      return;
    }
  }
  if (e.button === 2) rightClick(); else leftClick();
});
window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') logical(e); });
function release(e) {
  const code = held.get(e.pointerId);
  if (code) { keys[code] = false; held.delete(e.pointerId); }
}
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  S.wheel += e.deltaY;
  while (S.wheel >= 50) { S.wheel -= 50; rotateAt(1); }
  while (S.wheel <= -50) { S.wheel += 50; rotateAt(-1); }
}, { passive: false });
window.addEventListener('keydown', (e) => {
  if (e.code === 'F3' || e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyQ') rotateAt(-1);
  else if (e.code === 'KeyE') rotateAt(1);
  else if (e.code === 'KeyR') loadRoom(S.roomIdx);
  else if (e.code === 'Space' || e.code === 'Enter') nextRoom();
  else if (e.code.indexOf('Digit') === 0) {
    const n = +e.code.slice(5);
    if (n >= 1 && n <= TUTORIAL.length) loadRoom(n - 1);
  }
  else if (e.code === 'F3') S.debug = !S.debug;
  else if (e.code === 'KeyL') { S.lowQ = !S.lowQ; toast(S.lowQ ? 'Low quality ON' : 'Low quality OFF'); }
  else if (e.code === 'KeyP' || e.code === 'Escape') setPaused(!S.paused);
  else if (e.code === 'KeyF') {
    try {
      const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch (err) { /* fullscreen not supported */ }
  }});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => setPaused(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

// ---------- update
function update(dt) {
  S.time += dt;
  if (S.cleared) S.clearT += dt;
  let ax = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0);
  let ay = ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - ((keys.KeyW || keys.ArrowUp) ? 1 : 0);
  if (ax && ay) { ax *= 0.7071; ay *= 0.7071; }
  const nx = S.px + ax * SPEED * dt, ny = S.py + ay * SPEED * dt;
  if (!collides(nx, S.py)) S.px = nx;
  if (!collides(S.px, ny)) S.py = ny;

  const cr = R.crystals, bl = R.blockers;
  for (let i = 0; i < S.mirrors.length; i++) S.mirrors[i].beamed = false;
  for (let i = 0; i < cr.length; i++) cr[i].beamed = false;
  for (let i = 0; i < bl.length; i++) bl[i].lit = false;
  trace(world, R.emitters, out);

  let allOn = true;
  for (let i = 0; i < cr.length; i++) {
    const c = cr[i];
    if (c.on) continue;
    if (c.beamed) c.charge = Math.min(1, c.charge + dt / 0.9);
    else c.charge = Math.max(0, c.charge - dt / 0.6);
    if (c.charge >= 1) { c.on = true; burst(c.x, c.y, 50, c.color); S.shake = 8; }
    else allOn = false;
  }
  for (let i = 0; i < bl.length; i++) {
    const b = bl[i];
    if (b.kind === 'door') {
      if (b.solid && allOn) burst(b.x + T / 2, b.y + T / 2, 40, 2);
      b.solid = !allOn;
    } else if (b.solid) {
      if (b.lit) b.heat += dt; else b.heat = Math.max(0, b.heat - dt * 1.5);
      if (b.heat >= HEAT) {
        b.solid = false; S.shake = 6;
        burst(b.x + b.w / 2, b.y + b.h / 2, 45, b.color);
      }
    }
  }
  const ex = R.exit;
  if (!S.cleared && !ex.door.solid && S.px >= ex.x && S.px < ex.x + T && S.py >= ex.y && S.py < ex.y + T) {
    S.cleared = true; S.clearT = 0; burst(S.px, S.py, 60, 3); S.shake = 10;
  }

  const q = S.lowQ ? 0.4 : 1;
  sparkAcc += dt * 45 * q;
  while (sparkAcc >= 1) {
    sparkAcc -= 1;
    for (let k = 0; k < out.count; k++) {
      const b = out.beams[k];
      const X = b.pts[(b.n - 1) * 2], Y = b.pts[(b.n - 1) * 2 + 1];
      const a = Math.random() * 6.2832, sp = 40 + Math.random() * 120;
      spawn(X, Y, Math.cos(a) * sp, Math.sin(a) * sp, 0.35, 5 + Math.random() * 5, b.color);
    }
  }
  for (let i = 0; i < MAXP; i++) {
    if (P.life[i] > 0) {
      P.life[i] -= dt; P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt;
      P.vx[i] *= 0.96; P.vy[i] *= 0.96;
    }
  }
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 30);
  if (S.toastT > 0) S.toastT -= dt;
}

// ---------- static layers
function buildCaches() {
  if (!R) return;
  const k = S.k;
  bgC.width = canvas.width; bgC.height = canvas.height;
  const g = bgC.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
  const gr = g.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, 800);
  gr.addColorStop(0, '#101a33'); gr.addColorStop(1, '#04060f');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120,160,255,0.06)'; g.lineWidth = 1; g.beginPath();
  for (let c = 0; c <= COLS; c++) { g.moveTo(c * T, 0); g.lineTo(c * T, H); }
  for (let r = 0; r <= ROWS; r++) { g.moveTo(0, r * T); g.lineTo(W, r * T); }
  g.stroke();
  for (let i = 0; i < R.walls.length; i++) {
    const w = R.walls[i];
    g.fillStyle = '#161d36'; g.fillRect(w.x, w.y, w.w, w.h);
    g.fillStyle = 'rgba(90,120,255,0.08)'; g.fillRect(w.x + 4, w.y + 4, w.w - 8, w.h - 8);
    g.strokeStyle = 'rgba(110,150,255,0.55)'; g.lineWidth = 2; g.strokeRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
  }
  vigC.width = canvas.width; vigC.height = canvas.height;
  const v = vigC.getContext('2d'); v.setTransform(k, 0, 0, k, 0, 0);
  const vg = v.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 820);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.65)');
  v.fillStyle = vg; v.fillRect(0, 0, W, H);
}
function resize() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  const cssW = Math.max(1, Math.floor(W * s)), cssH = Math.max(1, Math.floor(H * s));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
  canvas.width = Math.floor(cssW * dpr); canvas.height = Math.floor(cssH * dpr);
  S.k = canvas.width / W;
  buildCaches();
}
window.addEventListener('resize', resize);

// ---------- drawing
function reset2d() { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.setLineDash(NODASH); }
function txt(s, x, y, size, color, align) {
  ctx.font = '600 ' + size + 'px system-ui, "Segoe UI", Roboto, Arial, sans-serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillText(s, x + 1.5, y + 1.5);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function drawEmitters() {
  for (let i = 0; i < R.emitters.length; i++) {
    const e = R.emitters[i], c = e.color;
    reset2d();
    const cx = (e.col + 0.5) * T, cy = (e.row + 0.5) * T, x = e.col * T + 4, y = e.row * T + 4;
    ctx.fillStyle = '#232842'; ctx.fillRect(x, y, T - 8, T - 8);
    ctx.strokeStyle = CORE[c]; ctx.lineWidth = 2; ctx.strokeRect(x, y, T - 8, T - 8);
    ctx.fillStyle = CORE[c]; ctx.beginPath(); ctx.arc(cx + e.dx * 14, cy + e.dy * 14, 6, 0, 6.2832); ctx.fill();
    if (!S.lowQ) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(S.time * 6);
      ctx.drawImage(sprites[c], cx + e.dx * 14 - 30, cy + e.dy * 14 - 30, 60, 60);
    }
    reset2d();
  }
}
function drawPrisms() {
  for (let i = 0; i < R.prisms.length; i++) {
    const p = R.prisms[i];
    reset2d();
    if (!S.lowQ) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4 + 0.2 * Math.sin(S.time * 3);
      ctx.drawImage(sprites[3], p.x - 36, p.y - 36, 72, 72); reset2d();
    }
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 19); ctx.lineTo(p.x + 17, p.y + 13); ctx.lineTo(p.x - 17, p.y + 13); ctx.closePath();
    ctx.fillStyle = 'rgba(200,225,255,0.22)'; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    reset2d();
  }
}
function drawExit(b) {
  const cx = b.x + T / 2, cy = b.y + T / 2, open = !b.solid;
  reset2d();
  if (open) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(S.time * 5);
    ctx.drawImage(sprites[2], cx - 44, cy - 44, 88, 88); reset2d();
  }
  ctx.fillStyle = open ? 'rgba(125,255,176,0.25)' : '#2a2f4d'; ctx.fillRect(b.x + 3, b.y + 3, T - 6, T - 6);
  ctx.strokeStyle = open ? '#7dffb0' : '#8a93c0'; ctx.lineWidth = 2; ctx.strokeRect(b.x + 3, b.y + 3, T - 6, T - 6);
  if (!open) {
    ctx.beginPath(); ctx.moveTo(b.x + 10, b.y + 10); ctx.lineTo(b.x + T - 10, b.y + T - 10);
    ctx.moveTo(b.x + T - 10, b.y + 10); ctx.lineTo(b.x + 10, b.y + T - 10); ctx.stroke();
  }
  txt('EXIT', cx, b.y - 8, 12, open ? '#7dffb0' : '#8a93c0', 'center');
}
function drawBlockers() {
  const bl = R.blockers;
  for (let i = 0; i < bl.length; i++) {
    const b = bl[i];
    if (b.kind === 'door') { drawExit(b); continue; }
    reset2d();
    if (!b.solid) {
      if (b.kind === 'water') { ctx.fillStyle = 'rgba(160,220,255,0.2)'; ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4); }
      continue;
    }
    const p = b.heat / HEAT;
    ctx.fillStyle = b.kind === 'water' ? '#0f2f66' : '#12351b';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
    ctx.lineWidth = 2; ctx.strokeStyle = b.kind === 'water' ? '#4aa0ff' : '#3fae55';
    ctx.beginPath();
    if (b.kind === 'water') {
      for (let y = b.y + 10; y < b.y + b.h; y += 14) { ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); }
    } else {
      for (let d = -b.h; d < b.w; d += 14) { ctx.moveTo(b.x + d, b.y); ctx.lineTo(b.x + d + b.h, b.y + b.h); }
    }
    ctx.stroke(); ctx.restore();
    if (p > 0) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 * Math.min(1, p);
      ctx.fillStyle = CORE[b.color]; ctx.fillRect(b.x, b.y, b.w, b.h); reset2d();
    }
    ctx.strokeStyle = CORE[b.color]; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    txt(SYM[b.color], b.x + b.w / 2, b.y + b.h / 2, 20, CORE[b.color], 'center');
  }
}
function drawCrystals() {
  for (let i = 0; i < R.crystals.length; i++) {
    const cr = R.crystals[i], x = cr.x, y = cr.y, r = 17, c = cr.color;
    const p = cr.on ? 1 : cr.charge;
    reset2d();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + 0.75 * p;
    const gs = 50 + 70 * p; ctx.drawImage(sprites[c], x - gs / 2, y - gs / 2, gs, gs);
    reset2d();
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.8, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.8, y); ctx.closePath();
    ctx.fillStyle = DARK[c]; ctx.fill();
    ctx.globalAlpha = 0.3 + 0.7 * p; ctx.fillStyle = CORE[c]; ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = CORE[c]; ctx.lineWidth = 2; ctx.stroke();
    if (!cr.on && p > 0) {
      ctx.beginPath(); ctx.arc(x, y, 26, -1.5708, -1.5708 + 6.2832 * p);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
    }
    txt(SYM[c], x, y + 1, 14, cr.on ? '#ffffff' : '#0a0e1c', 'center');
    reset2d();
  }
}
function drawMirror(x, y, ang, alpha, col) {
  const cx = Math.cos(ang) * HALF, cy = Math.sin(ang) * HALF;
  ctx.globalAlpha = alpha; ctx.lineCap = 'round';
  ctx.strokeStyle = col; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x - cx, y - cy); ctx.lineTo(x + cx, y + cy); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.globalAlpha = 1;
}
function drawMirrors() {
  reset2d();
  for (let i = 0; i < S.mirrors.length; i++) {
    const m = S.mirrors[i];
    if (!S.lowQ) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25;
      ctx.drawImage(sprites[3], m.x - 26, m.y - 26, 52, 52); reset2d();
    }
    drawMirror(m.x, m.y, m.ang, 1, '#8fd0ff');
  }
}
function strokeBeam(b, w, a, col) {
  ctx.lineWidth = w; ctx.globalAlpha = a; ctx.strokeStyle = col;
  ctx.beginPath(); ctx.moveTo(b.pts[0], b.pts[1]);
  for (let i = 1; i < b.n; i++) ctx.lineTo(b.pts[i * 2], b.pts[i * 2 + 1]);
  ctx.stroke();
}
function drawBeams() {
  reset2d();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let k = 0; k < out.count; k++) {
    const b = out.beams[k], c = b.color;
    if (!S.lowQ) { strokeBeam(b, 22, 0.07, GLOW[c]); strokeBeam(b, 11, 0.16, GLOW[c]); }
    strokeBeam(b, 4, 0.55, CORE[c]);
    ctx.setLineDash(DASHES[c]); ctx.lineDashOffset = -S.time * 120; // pattern layer
    strokeBeam(b, PATW[c], 0.95, '#ffffff');
    ctx.setLineDash(NODASH);
    ctx.globalAlpha = 0.8;
    for (let i = 1; i < b.n - 1; i++) ctx.drawImage(sprites[c], b.pts[i * 2] - 14, b.pts[i * 2 + 1] - 14, 28, 28);
  }
  reset2d();
}
function drawParticles() {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < MAXP; i++) {
    const l = P.life[i];
    if (l > 0) {
      const a = l / P.max[i], s = P.size[i] * (0.5 + a);
      ctx.globalAlpha = a;
      ctx.drawImage(sprites[P.ci[i]], P.x[i] - s, P.y[i] - s, s * 2, s * 2);
    }
  }
  reset2d();
}
function drawPlayer() {
  reset2d();
  if (!S.paused) {
    ctx.strokeStyle = 'rgba(150,190,255,0.14)'; ctx.lineWidth = 1.5; ctx.setLineDash(RDASH);
    ctx.beginPath(); ctx.arc(S.px, S.py, REACH, 0, 6.2832); ctx.stroke(); ctx.setLineDash(NODASH);
  }
  if (!S.lowQ) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35;
    ctx.drawImage(sprites[3], S.px - 24, S.py - 24, 48, 48); reset2d();
  }
  ctx.fillStyle = '#e8f3ff'; ctx.beginPath(); ctx.arc(S.px, S.py, 9, 0, 6.2832); ctx.fill();
  if (!S.touch) {
    const dx = S.mx - S.px, dy = S.my - S.py, d = Math.sqrt(dx * dx + dy * dy) || 1;
    ctx.strokeStyle = '#e8f3ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(S.px + dx / d * 9, S.py + dy / d * 9); ctx.lineTo(S.px + dx / d * 19, S.py + dy / d * 19); ctx.stroke();
  }
}
function drawPreview() {
  if (S.paused || S.cleared) return;
  const c = Math.floor(S.mx / T), r = Math.floor(S.my / T);
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS || mirrorAt(c, r)) return;
  const cx = (c + 0.5) * T, cy = (r + 0.5) * T;
  const ok = !blocked(cx, cy) && inReach(cx, cy) && S.mirrors.length < R.mirrorsMax;
  reset2d();
  ctx.strokeStyle = ok ? 'rgba(125,255,176,0.5)' : 'rgba(255,106,106,0.5)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(c * T + 2, r * T + 2, T - 4, T - 4);
  if (ok) drawMirror(cx, cy, S.curAng, 0.55, '#7dffb0');
}
function allCrystalsOn() {
  for (let i = 0; i < R.crystals.length; i++) if (!R.crystals[i].on) return false;
  return true;
}
function drawHud() {
  reset2d();
  txt('PRISM RUNNER', 20, 58, 20, '#cfe0ff');
  txt('ROOM ' + (S.roomIdx + 1) + '/' + TUTORIAL.length + ' - ' + R.name, 20, 82, 14, '#8aa4d8');
  txt('Mirrors: ' + (R.mirrorsMax - S.mirrors.length) + ' / ' + R.mirrorsMax, 20, 104, 16, '#9fd8ff');
  if (!S.touch) txt('R restart  P pause  F fullscreen  L low quality  1-3 rooms', W - 20, 58, 13, '#6f86b8', 'right');
  let hint;
  if (S.cleared) hint = '';
  else if (allCrystalsOn()) hint = 'The EXIT is open - walk into it!';
  else if (S.touch) hint = 'Tap = place / rotate mirror. PICK then tap = remove. ROT = rotate preview. RST = restart room.';
  else hint = R.hints[S.mirrors.length === 0 ? 0 : 1];
  if (hint) txt(hint, W / 2, 700, 15, '#b9cdf5', 'center');
  if (S.pick) txt('PICK MODE: tap a mirror to remove it', W / 2, 130, 18, '#ffd37a', 'center');
  if (S.toastT > 0) txt(S.toast, W / 2, 640, 20, '#ffd37a', 'center');
  if (S.cleared) {
    const s = 56 + Math.sin(S.time * 4) * 3, last = S.roomIdx === TUTORIAL.length - 1;
    txt(last ? 'TUTORIAL COMPLETE' : 'ROOM CLEARED', W / 2, 300, s, '#ffffff', 'center');
    txt(last ? 'Space / click to replay. The real run comes soon.' : 'Space / click for the next room', W / 2, 360, 20, '#b9cdf5', 'center');
  }
  if (S.touch) {
    for (let i = 0; i < BTN.length; i++) {
      const b = BTN[i];
      ctx.globalAlpha = 0.28; ctx.fillStyle = (b.id === 'PICK' && S.pick) ? '#ffd37a' : '#8fb4ff';
      ctx.fillRect(b.x, b.y, b.w, b.h); ctx.globalAlpha = 1;
      txt(b.label, b.x + b.w / 2, b.y + b.h / 2, 22, '#ffffff', 'center');
    }
  }
  if (S.paused) {
    ctx.globalAlpha = 0.6; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    txt('PAUSED', W / 2, 330, 64, '#ffffff', 'center');
    txt('Click / tap or press P to resume', W / 2, 390, 22, '#b9cdf5', 'center');
  }
  if (S.debug) {
    txt('FPS ' + Math.round(S.fps) + '  canvas ' + canvas.width + 'x' + canvas.height, 20, 150, 14, '#7dffb0');
    txt('beams ' + out.count + '  bounces ' + out.bounces + '  mirrors ' + S.mirrors.length, 20, 168, 14, '#7dffb0');
    txt('room ' + (S.roomIdx + 1) + '  seed n/a (Day 3)  lowQ ' + S.lowQ, 20, 186, 14, '#7dffb0');
  }
}
function render() {
  const k = S.k;
  ctx.setTransform(1, 0, 0, 1, 0, 0); reset2d();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  let ox = 0, oy = 0;
  if (S.shake > 0.2) { ox = (Math.random() * 2 - 1) * S.shake * k; oy = (Math.random() * 2 - 1) * S.shake * k; }
  ctx.drawImage(bgC, ox, oy);
  ctx.setTransform(k, 0, 0, k, ox, oy);
  drawEmitters(); drawPrisms(); drawBlockers(); drawCrystals(); drawMirrors();
  drawBeams(); drawParticles(); drawPlayer(); drawPreview();
  ctx.setTransform(1, 0, 0, 1, 0, 0); reset2d();
  ctx.drawImage(vigC, 0, 0);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  drawHud();
}

// ---------- main loop
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (!(dt > 0)) dt = 0.016;
  if (dt > 0.05) dt = 0.05;
  S.fps = S.fps * 0.92 + (1 / dt) * 0.08;
  if (!S.paused) update(dt);
  render();
}
resize();
loadRoom(0);
window.__booted = true;
requestAnimationFrame(frame);
