// config.js — Ember Coast Grand Prix: track definition, car roster, tuning.
// One job: every constant the rest of the game reads. No code runs on import.

export const TAU = Math.PI * 2;
export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 150;
export const WORLD = { w: 3600, h: 2400 };

// Coastal cliff circuit, closed loop, driven counter-clockwise in world space
// (y grows downwards, so the loop reads clockwise on screen). Shape, in order:
// long start straight along the south shore, a fast right kink, the cliff
// hairpin at the north-east, then the S-curves through the dunes, and a
// sweeping left back onto the straight. Start/finish sits on the straight.
export const TRACK_POINTS = [
  [700, 1950], [1500, 2000], [2300, 1950], [2850, 1750],
  [3150, 1350], [3100, 950], [2750, 700], [2250, 680],
  [1850, 850], [1550, 620], [1200, 800], [900, 620],
  [550, 750], [380, 1150], [420, 1600], [520, 1850],
];

// Car roster. Three player choices that play differently, plus five rivals.
// top: top speed px/s. accel: px/s^2. grip: lateral-velocity retained per
// frame at 60fps (higher = sticks harder, drifts less). turn: rad/s at full lock.
export const CAR_DEFS = [
  { id: 'falcon', name: 'Falcon', driver: 'You', color: '#ffcf3f', dark: '#c79a12', top: 410, accel: 300, grip: 0.90, turn: 3.1, desc: 'Balanced — steady everywhere' },
  { id: 'comet', name: 'Comet', driver: 'You', color: '#ff4d5e', dark: '#b81f2e', top: 455, accel: 340, grip: 0.82, turn: 2.9, desc: 'Fastest top speed, loose tail' },
  { id: 'badger', name: 'Badger', driver: 'You', color: '#37c978', dark: '#1d7a44', top: 375, accel: 265, grip: 0.95, turn: 3.4, desc: 'Grips hard, slower on straights' },
];

export const RIVAL_DEFS = [
  { id: 'vex', name: 'Vex', driver: 'Vex', color: '#7aa2ff', dark: '#3d5fc0', top: 400, accel: 295, grip: 0.89, turn: 3.05 },
  { id: 'mira', name: 'Mira', driver: 'Mira', color: '#c77dff', dark: '#7d34b8', top: 405, accel: 300, grip: 0.88, turn: 3.0 },
  { id: 'juno', name: 'Juno', driver: 'Juno', color: '#ff8c42', dark: '#b85a14', top: 395, accel: 290, grip: 0.90, turn: 3.1 },
  { id: 'pip', name: 'Pip', driver: 'Pip', color: '#4dd8d0', dark: '#1d8a84', top: 398, accel: 292, grip: 0.89, turn: 3.05 },
  { id: 'sol', name: 'Sol', driver: 'Sol', color: '#f2f2f2', dark: '#9a9a9a', top: 392, accel: 288, grip: 0.90, turn: 3.1 },
];

export const TUNING = {
  // px/s -> km/h shown on the speedo
  kmhFactor: 0.55,
  offTrackDrag: 0.94, // extra velocity retained per frame off the asphalt
  offTrackTop: 0.55, // fraction of top speed allowed on grass/sand
  wallBounce: 0.45, // speed kept after a wall scrape
  slipstreamBoost: 1.08, // top-speed multiplier tucked behind a rival
  slipstreamRange: 110, // px behind a rival to catch the draft
  draftWindow: 0.35, // lateral tolerance (fraction of track width)
  rubberBandNear: 380, // px of progress: inside this, no banding
  rubberBandMax: 0.07, // max target-speed swing from rubber-banding
  countdownStep: 0.75, // seconds per start light
  idleBotAfter: 4, // seconds without input before the bot takes the wheel
  lapGateFractions: [0.25, 0.5, 0.75], // checkpoints that must be passed, in order
};

// Deterministic RNG (mulberry32) so ?shot= modes and replays are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
export function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '--:--.---';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}
