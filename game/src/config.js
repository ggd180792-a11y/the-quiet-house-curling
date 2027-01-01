// Sheet geometry, teams and stage layout for The Quiet House.
// The sheet is a compressed top-down rink: hack on the left, house on the right,
// so the whole story of a shot — guard, curl, brush trail, button — fits one screen.

export const STAGE = { width: 1280, height: 720 };

export const SHEET = {
  left: -0.7,          // world x of the sheet's left edge
  right: 23.7,         // world x of the sheet's right edge
  halfWidth: 3.4,      // world y runs -halfWidth..halfWidth
  hackX: 1.2,          // where every stone is delivered from
  hogX: 15.4,          // far hog line: a stone that stops short of it is removed
  teeX: 20.6,          // centre of the house (the button)
  backX: 22.5,         // back line behind the house
  houseRadius: 1.9,    // outer (12-foot) ring
  rings: [1.9, 1.27, 0.64, 0.17],
};

export const STONE_RADIUS = 0.23;
export const STONES_PER_END = 8;
export const DEFAULT_ENDS = 4;

// Ice physics, in world metres and seconds. Friction is a steady deceleration;
// sweeping warms the ice, so a swept stone keeps more of its speed and curls less.
export const ICE = {
  friction: 1.02,
  sweptFriction: 0.58,
  curlAccel: 0.108,
  sweptCurlFactor: 0.42,
  restitution: 0.94,
  stopSpeed: 0.045,
  minSpeed: 3.4,
  maxSpeed: 10.6,
};

// The ice changes a little every end, the way a real sheet does as the
// evening wears on. Skips read it; the physics, preview and AI all obey it.
export const ICE_CONDITIONS = [
  { id: 'true', label: 'True ice', note: 'honest weight, honest curl', frictionScale: 1, curlScale: 1 },
  { id: 'keen', label: 'Keen ice', note: 'fast and swingy — ease off the weight', frictionScale: 0.92, curlScale: 1.14 },
  { id: 'heavy', label: 'Heavy ice', note: 'slow and straight — give it more', frictionScale: 1.09, curlScale: 0.87 },
];

export const TEAMS = [
  { name: 'EMBER', short: 'Ember', color: '#e2483d', dark: '#8f241c', light: '#ffb3a3' },
  { name: 'FROST', short: 'Frost', color: '#2e7fd9', dark: '#174a82', light: '#a9d4ff' },
];

// Where the sheet sits on the 1280x720 stage, and the scale that follows from it.
export const VIEW = { x: 36, y: 124, width: 1208 };
VIEW.scale = VIEW.width / (SHEET.right - SHEET.left);
VIEW.height = SHEET.halfWidth * 2 * VIEW.scale;
VIEW.cy = VIEW.y + VIEW.height / 2;

export function worldToStage(x, y) {
  return {
    x: VIEW.x + (x - SHEET.left) * VIEW.scale,
    y: VIEW.cy + y * VIEW.scale,
  };
}

export function stageToWorld(px, py) {
  return {
    x: SHEET.left + (px - VIEW.x) / VIEW.scale,
    y: (py - VIEW.cy) / VIEW.scale,
  };
}

// Clickable stage rectangles, shared by the renderer (which draws them) and the
// input handling in main.js (which hit-tests them), so they can never drift apart.
export const UI = {
  playAi: { x: 440, y: 296, w: 400, h: 56 },
  playTwo: { x: 440, y: 362, w: 400, h: 48 },
  endsToggle: { x: 440, y: 420, w: 196, h: 38 },
  difficultyToggle: { x: 644, y: 420, w: 196, h: 38 },
  deliver: { x: 1046, y: 584, w: 188, h: 62 },
  nextEnd: { x: 515, y: 590, w: 250, h: 44 },
  rematch: { x: 515, y: 590, w: 250, h: 44 },
  presets: [
    { id: 'guard', label: '1 GUARD', x: 54, y: 584, w: 118, h: 44 },
    { id: 'draw', label: '2 DRAW', x: 182, y: 584, w: 118, h: 44 },
    { id: 'freeze', label: '3 FREEZE', x: 310, y: 584, w: 128, h: 44 },
    { id: 'takeout', label: '4 TAKEOUT', x: 448, y: 584, w: 138, h: 44 },
  ],
};

export function insideRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}
