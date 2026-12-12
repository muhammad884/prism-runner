// rooms.js - room data (tiles) + buildRoom(). Tutorial rooms 1-3.
// Mirror angles: 45deg = "\" (default), 135deg = "/" (6 rotate steps of 15deg).
export const T = 40, COLS = 32, ROWS = 18;

export const TUTORIAL = [
  { // ROOM 1. SOLUTION: mirror "\" at tile (8,3), mirror "\" at tile (8,14).
    name: 'FIRST LIGHT',
    hints: [
      'WASD / arrows to move. Left-click near you to place a mirror. Guide the red beam into the crystal.',
      'Wheel or Q/E rotates a mirror. Right-click picks it up. Light the crystal, then walk into the EXIT.',
    ],
    walls: [[12, 0, 2, 9], [20, 6, 2, 6], [24, 10, 1, 4]],
    emitters: [{ c: 2, r: 3, dx: 1, dy: 0, color: 0 }],
    crystals: [{ c: 28, r: 14, color: 0 }],
    prisms: [], barriers: [],
    exit: { c: 29, r: 4 }, start: { c: 4, r: 9 }, mirrors: 3,
  },
  { // ROOM 2. SOLUTION (all mirrors "/" = 135deg):
    // RED: (6,8) and (6,4) -> burns vine. BLUE: (17,6) -> freezes water. GREEN: (29,14) -> crystal.
    name: 'COLOR GATES',
    hints: [
      'Rotate the preview with Q/E or wheel BEFORE placing. RED burns vines. BLUE freezes water.',
      'RED = dashed, BLUE = dotted, GREEN = solid. Clear both barriers, then light the green crystal.',
    ],
    walls: [[14, 1, 2, 3], [14, 6, 2, 11], [22, 1, 2, 5], [22, 8, 2, 9]],
    emitters: [
      { c: 2, r: 8, dx: 1, dy: 0, color: 0 },
      { c: 17, r: 15, dx: 0, dy: -1, color: 1 },
      { c: 29, r: 2, dx: 0, dy: 1, color: 2 },
    ],
    crystals: [{ c: 25, r: 14, color: 2 }],
    prisms: [],
    barriers: [
      { c: 14, r: 4, w: 2, h: 2, kind: 'vine', color: 0 },
      { c: 22, r: 6, w: 2, h: 2, kind: 'water', color: 1 },
    ],
    exit: { c: 25, r: 2 }, start: { c: 4, r: 10 }, mirrors: 5,
  },
  { // ROOM 3. SOLUTION: prism splits white. Red and blue hit their crystals directly.
    // GREEN: mirror "/" at (14,9) and mirror "/" at (14,4) (both 135deg).
    name: 'SPLIT DECISION',
    hints: [
      'White light splits at the prism into RED, GREEN and BLUE. Light all three crystals.',
      'The wall blocks the green beam. Bounce it up and over with two mirrors (rotate them first).',
    ],
    walls: [[18, 7, 2, 5]],
    emitters: [{ c: 2, r: 9, dx: 1, dy: 0, color: 3 }],
    crystals: [
      { c: 22, r: 2, color: 0 }, { c: 22, r: 16, color: 1 }, { c: 28, r: 4, color: 2 },
    ],
    prisms: [{ c: 10, r: 9 }], barriers: [],
    exit: { c: 29, r: 9 }, start: { c: 4, r: 12 }, mirrors: 3,
  },
];

export function buildRoom(def) {
  const solid = new Uint8Array(COLS * ROWS);
  const R = {
    name: def.name, hints: def.hints, mirrorsMax: def.mirrors, solid,
    walls: [], blockers: [], emitters: [], crystals: [], prisms: [],
    exit: null, startX: 0, startY: 0,
  };
  function mark(c, r, w, h) {
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) solid[y * COLS + x] = 1;
  }
  function wall(c, r, w, h) { R.walls.push({ x: c * T, y: r * T, w: w * T, h: h * T }); mark(c, r, w, h); }
  wall(0, 0, COLS, 1); wall(0, ROWS - 1, COLS, 1);
  wall(0, 1, 1, ROWS - 2); wall(COLS - 1, 1, 1, ROWS - 2);
  for (const w of def.walls) wall(w[0], w[1], w[2], w[3]);
  for (const e of def.emitters) {
    R.emitters.push({
      col: e.c, row: e.r, dx: e.dx, dy: e.dy, color: e.color,
      x: (e.c + 0.5) * T + e.dx * 22, y: (e.r + 0.5) * T + e.dy * 22,
    });
    mark(e.c, e.r, 1, 1);
  }
  for (const c of def.crystals) {
    R.crystals.push({
      col: c.c, row: c.r, x: (c.c + 0.5) * T, y: (c.r + 0.5) * T, rad: 15,
      color: c.color, charge: 0, on: false, beamed: false,
    });
    mark(c.c, c.r, 1, 1);
  }
  for (const p of def.prisms) {
    R.prisms.push({ col: p.c, row: p.r, x: (p.c + 0.5) * T, y: (p.r + 0.5) * T, rad: 17 });
    mark(p.c, p.r, 1, 1);
  }
  for (const b of def.barriers) {
    R.blockers.push({
      x: b.c * T, y: b.r * T, w: b.w * T, h: b.h * T,
      solid: true, color: b.color, kind: b.kind, heat: 0, lit: false,
    });
  }
  const door = { x: def.exit.c * T, y: def.exit.r * T, w: T, h: T, solid: true, color: -1, kind: 'door', heat: 0, lit: false };
  R.blockers.push(door);
  R.exit = { x: door.x, y: door.y, door };
  R.startX = (def.start.c + 0.5) * T; R.startY = (def.start.r + 0.5) * T;
  return R;
}
