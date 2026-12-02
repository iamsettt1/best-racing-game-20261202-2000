// track.js — Ember Coast circuit geometry: centerline sampling, lap/progress math.
// One job: turn TRACK_POINTS into a sampled loop and answer "where am I on it".

import { TAU, TRACK_POINTS, TRACK_WIDTH, clamp } from './config.js';

// Catmull-Rom sample of a closed loop. Returns dense samples with position,
// tangent, normal and cumulative arclength s.
export function buildTrack(points = TRACK_POINTS, width = TRACK_WIDTH, perSegment = 48) {
  const n = points.length;
  const raw = [];
  const catmull = (p0, p1, p2, p3, t) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (
      (2 * p1) + (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  };
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i];
    const p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment;
      raw.push({
        x: catmull(p0[0], p1[0], p2[0], p3[0], t),
        y: catmull(p0[1], p1[1], p2[1], p3[1], t),
      });
    }
  }
  // Tangents, normals, arclength.
  const m = raw.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = raw[i], b = raw[(i + 1) % m];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    a.tx = dx / (d || 1); a.ty = dy / (d || 1);
    a.nx = -a.ty; a.ny = a.tx;
    a.s = length;
    length += d;
  }
  return { samples: raw, length, width, count: m };
}

// Sample at arclength s (wraps around the loop).
export function pointAt(track, s) {
  const { samples, length } = track;
  s = ((s % length) + length) % length;
  const idx = Math.floor((s / length) * samples.length) % samples.length;
  return samples[idx];
}

// Nearest arclength to (x, y), searching a window around a previous index so
// the result is continuous lap after lap. Falls back to a full scan if the
// car is far from its last known spot (e.g. after a reset).
export function nearestS(track, x, y, guessIndex = 0) {
  const { samples, length } = track;
  const m = samples.length;
  const window = 48;
  let best = -1, bestD = Infinity;
  const consider = (i) => {
    const p = samples[((i % m) + m) % m];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = ((i % m) + m) % m; }
  };
  for (let k = -window; k <= window; k++) consider(guessIndex + k);
  if (bestD > track.width * track.width * 4) {
    // Far off the line: full scan, then keep the closest.
    for (let i = 0; i < m; i++) consider(i);
  }
  const p = samples[best];
  // Refine with the lateral offset so s is smooth between samples.
  const along = (x - p.x) * p.tx + (y - p.y) * p.ty;
  let s = p.s + along;
  s = ((s % length) + length) % length;
  return { s, index: best, lateral: (x - p.x) * p.nx + (y - p.y) * p.ny, dist: Math.sqrt(bestD) };
}

// Signed curvature (rad per px) a short distance ahead of s: positive = left.
export function curvatureAt(track, s, ahead = 120) {
  const a = pointAt(track, s);
  const b = pointAt(track, s + ahead);
  const c = pointAt(track, s + ahead * 2);
  const h1 = Math.atan2(b.y - a.y, b.x - a.x);
  const h2 = Math.atan2(c.y - b.y, c.x - b.x);
  let d = h2 - h1;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d / ahead;
}

// Progress value for ranking: completed laps count most, then arclength.
export function progressOf(car) {
  return car.lap * 100000 + car.s;
}

// Checkpoint gates (fractions of lap length) in crossing order.
export function gatePositions(track) {
  return [0.25, 0.5, 0.75].map((f) => f * track.length);
}

export function clampLateral(lateral, width = TRACK_WIDTH) {
  return clamp(lateral, -width / 2 + 14, width / 2 - 14);
}
