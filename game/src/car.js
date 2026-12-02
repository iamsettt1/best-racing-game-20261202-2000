// car.js — player + AI car physics: accel/brake/steer/drift/off-track/walls.
// One job: move a car one fixed step. No rendering, no decisions.

import { TAU, TUNING, clamp, wrapAngle } from './config.js';
import { nearestS, pointAt } from './track.js';

export function createCar(def, opts = {}) {
  return {
    id: def.id, name: def.name, driver: def.driver,
    color: def.color, dark: def.dark,
    top: def.top, accel: def.accel, grip: def.grip, turn: def.turn,
    x: opts.x ?? 0, y: opts.y ?? 0, heading: opts.heading ?? 0,
    vx: 0, vy: 0,
    s: opts.s ?? 0, sIndex: 0, lateral: 0, offTrack: false,
    lap: 0, gatesPassed: 0, finished: false, finishTime: null,
    lapStart: 0, lapTimes: [], bestLap: null,
    drifting: false, scraping: false, speed: 0,
    isPlayer: !!opts.isPlayer, ai: opts.ai ?? null,
    slipstream: false, smokeTimer: 0,
  };
}

// Place a car on the grid: s behind the line, lateral offset across the track.
export function placeOnGrid(car, track, s, lateral) {
  const p = pointAt(track, s);
  car.x = p.x + p.nx * lateral;
  car.y = p.y + p.ny * lateral;
  car.heading = Math.atan2(p.ty, p.tx);
  car.s = ((s % track.length) + track.length) % track.length;
  car.sIndex = 0;
  car.vx = 0; car.vy = 0; car.speed = 0;
}

// One fixed physics step (dt seconds). input: {throttle 0..1, brake 0..1,
// steer -1..1, drift bool}. Returns nothing; mutates car.
export function stepCar(car, input, dt, track, fx) {
  const fxOut = fx || null;
  const fxh = Math.cos(car.heading), fxv = Math.sin(car.heading);
  // Forward / lateral split of velocity.
  let fSpeed = car.vx * fxh + car.vy * fxv;
  let latX = car.vx - fxh * fSpeed, latY = car.vy - fxv * fSpeed;

  const onTrack = Math.abs(car.lateral) < track.width / 2 - 6;
  car.offTrack = !onTrack;

  // Top speed: car limit, lower off-track, higher in a slipstream.
  let top = car.top * (onTrack ? 1 : TUNING.offTrackTop);
  if (car.slipstream) top *= TUNING.slipstreamBoost;

  // Throttle / brake / reverse.
  if (input.throttle > 0) {
    fSpeed += car.accel * input.throttle * dt;
    if (fSpeed > top) fSpeed = Math.max(top, fSpeed - car.accel * 2 * dt);
  }
  if (input.brake > 0) {
    if (fSpeed > 20) fSpeed -= car.accel * 1.6 * input.brake * dt;
    else fSpeed -= car.accel * 0.5 * input.brake * dt; // reverse, capped
    if (fSpeed < -90) fSpeed = -90;
  }
  if (input.throttle <= 0 && input.brake <= 0) {
    fSpeed -= fSpeed * 0.35 * dt; // coast drag
    if (Math.abs(fSpeed) < 4) fSpeed = 0;
  }
  if (!onTrack) fSpeed *= Math.pow(TUNING.offTrackDrag, dt * 60);

  // Steering: stronger at speed, weaker at a crawl; drift loosens the tail.
  // Turn authority fades at very high speed so the car stays stable, but a
  // slow car can always re-aim (otherwise a wall scrape pins it forever).
  const spd = Math.abs(fSpeed);
  const steerAuthority = clamp(spd / 120, 0.35, 1) * (spd > 0 ? 1 : -1);
  const drift = !!input.drift && spd > 140;
  car.drifting = drift;
  const speedFactor = 1 / (1 + spd / 350);
  const turnRate = car.turn * (drift ? 1.05 : 1) * steerAuthority * speedFactor;
  car.heading += input.steer * turnRate * dt;
  car.heading = wrapAngle(car.heading);

  // Grip: lateral velocity decays each step; drift keeps more of it (slide).
  const gripPerStep = Math.pow(drift ? 0.93 : car.grip, dt * 60);
  latX *= gripPerStep; latY *= gripPerStep;
  // Drifting scrubs a little forward speed and throws smoke.
  if (drift) {
    fSpeed -= fSpeed * 0.25 * dt;
    car.smokeTimer -= dt;
    if (car.smokeTimer <= 0 && fxOut) {
      car.smokeTimer = 0.03;
      fxOut.smoke(car.x - fxh * 16, car.y - fxv * 16);
    }
  }

  car.vx = fxh * fSpeed + latX;
  car.vy = fxv * fSpeed + latY;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track position + walls: keep the car inside the asphalt, scrape sparks.
  const near = nearestS(track, car.x, car.y, car.sIndex);
  car.s = near.s; car.sIndex = near.index; car.lateral = near.lateral;
  const half = track.width / 2 - 12;
  car.scraping = false;
  if (Math.abs(car.lateral) > half) {
    const p = pointAt(track, car.s);
    const over = Math.abs(car.lateral) - half;
    const sign = car.lateral > 0 ? 1 : -1;
    car.x -= p.nx * sign * over;
    car.y -= p.ny * sign * over;
    // Kill the outward velocity component, keep most speed along the wall.
    const nDot = car.vx * p.nx * sign + car.vy * p.ny * sign;
    if (nDot > 0) {
      car.vx -= p.nx * sign * nDot * 1.4;
      car.vy -= p.ny * sign * nDot * 1.4;
      car.vx *= TUNING.wallBounce + 0.47;
      car.vy *= TUNING.wallBounce + 0.47;
    }
    car.scraping = true;
    if (fxOut) fxOut.sparks(car.x + p.nx * sign * 12, car.y + p.ny * sign * 12);
  }

  car.speed = Math.hypot(car.vx, car.vy);
}

// Slipstream check: is `car` tucked behind any rival (same direction, close)?
export function updateSlipstream(car, others, track) {
  car.slipstream = false;
  for (const o of others) {
    if (o === car) continue;
    const ds = ((car.s - o.s) % track.length + track.length) % track.length;
    const gap = ds > track.length / 2 ? ds - track.length : ds; // signed, + = car ahead
    if (gap < 0 && gap > -TUNING.slipstreamRange &&
        Math.abs(car.lateral - o.lateral) < track.width * TUNING.draftWindow) {
      car.slipstream = true;
      return;
    }
  }
}

// Car-to-car separation: push overlapping cars apart so the pack never piles
// into one spot. Positional only (no velocity change), run once per step.
export function separateCars(cars) {
  const minDist = 38;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= minDist || d === 0) continue;
      const push = (minDist - d) / 2;
      const nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
  }
}
