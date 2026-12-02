// ai.js — rival racing lines, rubber-banding, and the idle bot that drives
// the player car when nobody touches the controls. One job: decide inputs.

import { TUNING, clamp, wrapAngle } from './config.js';
import { curvatureAt, pointAt } from './track.js';

// Look at the track ahead, pick a target speed from the corner, and steer
// toward a point up the road. `offset` is a per-driver lateral line choice.
export function driveLine(car, track, dt, opts = {}) {
  const speed = car.speed;
  const look = 60 + speed * 0.3;
  const ahead = pointAt(track, car.s + look);
  const offset = opts.offset ?? 0;
  const tx = ahead.x + ahead.nx * offset;
  const ty = ahead.y + ahead.ny * offset;
  const wantHeading = Math.atan2(ty - car.y, tx - car.x);
  const dh = wrapAngle(wantHeading - car.heading);
  const steer = clamp(dh * 1.8, -1, 1);

  // Target speed from curvature ahead: slow for the hairpin, flat out on
  // the straight. Curvature is sampled where the car will be, not where it is.
  const curv = Math.abs(curvatureAt(track, car.s + look * 0.9, 120));
  let target = clamp(360 - curv * 60000, 180, car.top);

  // Rubber-banding: rivals near the player stay near the player. No
  // teleporting, just a gentle target-speed swing.
  if (opts.playerS != null) {
    let gap = car.s - opts.playerS;
    const half = track.length / 2;
    if (gap > half) gap -= track.length;
    if (gap < -half) gap += track.length;
    if (gap > TUNING.rubberBandNear) target *= 1 - TUNING.rubberBandMax * 0.6;
    else if (gap < -TUNING.rubberBandNear) target *= 1 + TUNING.rubberBandMax;
  }

  // Brake before a corner that needs it, drift the hairpin if it is tight.
  const throttle = speed < target ? 1 : 0;
  const brake = speed > target + 25 ? 1 : 0;
  const drift = curv > 0.0016 && speed > 210 && Math.abs(dh) < 0.6;
  return { throttle, brake, steer, drift };
}

// The bot that drives the player car when idle: same racing line, no banding.
export function driveBot(car, track) {
  return driveLine(car, track, 0, { offset: 0 });
}

// Each rival keeps a steady lateral line so the pack spreads across the road.
export function rivalOffset(index, rng) {
  const lanes = [-42, -20, 0, 20, 42];
  return lanes[index % lanes.length] + (rng ? (rng() - 0.5) * 14 : 0);
}
