// main.js — Ember Coast Grand Prix: game loop, race state machine, window.__race.
// One job: own the state and run the race. Rendering lives in render.js/hud.js,
// physics in car.js, decisions in ai.js, shots in shots.js.

import { CAR_DEFS, RIVAL_DEFS, TOTAL_LAPS, TUNING, mulberry32 } from './config.js';
import { buildTrack, gatePositions } from './track.js';
import { createCar, placeOnGrid, separateCars, stepCar, updateSlipstream } from './car.js';
import { driveBot, driveLine, rivalOffset } from './ai.js';
import { createParticles } from './particles.js';
import { createStaticLayer, drawWorld } from './render.js';
import { drawHUD, drawLights, drawResults, drawTitle } from './hud.js';
import { botShouldDrive, createInput, idleFor, readDrive } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 1280;
canvas.height = 720;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shotMode = params.get('shot');
const rng = mulberry32(seed * 2654435761);

const track = buildTrack();
const gates = gatePositions(track);
const particles = createParticles(seed);
const audio = createAudio();

const state = {
  track, cars: [], player: null, particles,
  selectedCar: 'falcon',
  phase: 'title', // title | countdown | race | results
  race: {
    raceTime: 0, titleTimer: 0, autoStart: true,
    countdown: null, // { phase: 3|2|1|0, t }
    results: null, resultsDelay: 0, goShown: 0,
  },
  view: { w: 1280, h: 720, zoom: 1, staticLayer: null },
  ui: { carCards: [], startButton: null, restartButton: null },
  shot: shotMode,
};
state.view.staticLayer = createStaticLayer(track);

// ---- race setup ----
function buildRace() {
  const def = CAR_DEFS.find((d) => d.id === state.selectedCar) || CAR_DEFS[0];
  const cars = [];
  const player = createCar(def, { isPlayer: true });
  cars.push(player);
  RIVAL_DEFS.forEach((rd, i) => {
    cars.push(createCar(rd, { ai: { offset: rivalOffset(i, rng) } }));
  });
  // Grid: player at the back (P6), rivals ahead in two columns.
  cars.forEach((car, i) => {
    const slot = car.isPlayer ? 5 : i - 1; // player last
    placeOnGrid(car, track, -24 - slot * 52, slot % 2 === 0 ? -30 : 30);
    car.lap = 0; car.gatesPassed = 0; car.finished = false;
    car.finishTime = null; car.lapTimes = []; car.bestLap = null;
    car.lapStart = 0; car.prevX = car.x; car.prevY = car.y;
  });
  state.cars = cars;
  state.player = player;
  state.race.raceTime = 0;
  state.race.results = null;
  state.race.resultsDelay = 0;
  state.race.titleTimer = 0;
  state.race.countdown = null;
  state.race.shotDrive = null;
  particles.clear();
  updatePositions();
}

function startCountdown() {
  state.phase = 'countdown';
  state.race.countdown = { phase: 3, t: 0 };
  audio.beep(440, 0.12);
}

function beginRace() {
  state.phase = 'race';
  state.race.raceTime = 0;
  state.race.countdown = { phase: 0, t: 0 };
  state.race.goShown = 1.2;
  for (const car of state.cars) car.lapStart = 0;
  audio.beep(880, 0.25);
}

function restartRace() {
  buildRace();
  startCountdown();
}

// ---- lap + results ----
function checkLap(car, prevS) {
  const L = track.length;
  const crossed = (g) => prevS < g && car.s >= g;
  if (car.gatesPassed < 3 && crossed(gates[car.gatesPassed])) car.gatesPassed++;
  // Finish line: s wrapped from near L back to near 0.
  if (prevS > L * 0.9 && car.s < L * 0.1) {
    if (car.gatesPassed === 3) {
      car.lap++;
      car.gatesPassed = 0;
      const lapTime = state.race.raceTime - car.lapStart;
      car.lapStart = state.race.raceTime;
      if (car.lap <= TOTAL_LAPS) {
        car.lapTimes.push(lapTime);
        if (car.bestLap == null || lapTime < car.bestLap) car.bestLap = lapTime;
      }
      if (car.lap >= TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = state.race.raceTime;
      }
    } else {
      car.gatesPassed = 0;
    }
  }
}

function updatePositions() {
  const ranked = [...state.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return (b.lap * 100000 + b.s) - (a.lap * 100000 + a.s);
  });
  ranked.forEach((car, i) => { car.position = i + 1; });
}

function finishRace() {
  updatePositions();
  const ranked = [...state.cars].sort((a, b) => a.position - b.position);
  const winnerTime = ranked[0].finishTime ?? state.race.raceTime;
  state.race.results = ranked.map((car) => ({
    name: car.name, color: car.color, isPlayer: car.isPlayer,
    position: car.position, finished: car.finished,
    totalTime: car.finished ? car.finishTime : null,
    bestLap: car.bestLap,
    gap: car.finished
      ? `+${(car.finishTime - winnerTime).toFixed(3)}`
      : `LAP ${car.lap + 1}/${TOTAL_LAPS}`,
  }));
  state.phase = 'results';
  audio.chime();
}

// ---- per-frame race step ----
function stepRace(dt, playerMode) {
  const fx = {
    smoke: (x, y) => particles.smoke(x, y),
    sparks: (x, y) => particles.sparks(x, y),
  };
  for (const car of state.cars) {
    const prevS = car.s;
    let input;
    if (car.isPlayer) {
      if (playerMode === 'drift') {
        const line = driveLine(car, track, dt, { offset: 0 });
        input = { ...line, drift: true }; // keep the line's own throttle/brake; just hold the slide
      } else if (playerMode === 'bot' || botShouldDrive(inputState)) {
        input = driveBot(car, track);
      } else {
        input = readDrive(inputState);
      }
    } else {
      input = driveLine(car, track, dt, {
        offset: car.ai.offset,
        playerS: state.player.s,
      });
    }
    stepCar(car, input, dt, track, fx);
    updateSlipstream(car, state.cars, track);
    // Tyre marks while drifting or sliding hard.
    if (car.drifting) {
      const bx = car.x - Math.cos(car.heading) * 14;
      const by = car.y - Math.sin(car.heading) * 14;
      particles.mark(car.prevX, car.prevY, bx, by);
    }
    car.prevX = car.x - Math.cos(car.heading) * 14;
    car.prevY = car.y - Math.sin(car.heading) * 14;
    checkLap(car, prevS);
  }
  separateCars(state.cars);
  updatePositions();
  particles.step(dt);
  audio.engineLevel(Math.min(state.player.speed / 420, 1), dt);
}

// ---- main step ----
function step(dt) {
  const race = state.race;
  if (state.phase === 'title') {
    race.titleTimer += dt;
    if (race.autoStart && race.titleTimer > 2.2) startCountdown();
    return;
  }
  if (state.phase === 'countdown') {
    const c = race.countdown;
    c.t += dt;
    const phase = 3 - Math.floor(c.t / TUNING.countdownStep);
    if (phase !== c.phase) {
      c.phase = Math.max(phase, 0);
      if (c.phase > 0) audio.beep(440, 0.12);
    }
    if (c.t >= TUNING.countdownStep * 3) beginRace();
    return;
  }
  if (state.phase === 'race') {
    race.raceTime += dt;
    if (race.goShown > 0) race.goShown -= dt;
    idleFor(inputState, dt);
    stepRace(dt, race.shotDrive || 'human');
    if (state.player.finished) {
      race.resultsDelay += dt;
      if (race.resultsDelay > 1.2) finishRace();
    }
    return;
  }
  // results: parked cars, nothing to simulate.
}

// ---- render ----
function render() {
  state.ui.carCards = [];
  state.ui.startButton = null;
  state.ui.restartButton = null;
  drawWorld(ctx, state.view, state);
  if (state.phase === 'race' || state.phase === 'countdown') drawHUD(ctx, state, state.view, true);
  if (state.phase === 'countdown' || (state.phase === 'title' && state.race.countdown)) {
    drawLights(ctx, state, state.view);
  }
  if (state.phase === 'title') drawTitle(ctx, state, state.view);
  if (state.phase === 'results') {
    drawHUD(ctx, state, state.view, false);
    drawResults(ctx, state, state.view);
  }
  if (state.phase === 'race' && state.race.goShown > 0) {
    ctx.fillStyle = '#7dff8a';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', state.view.w / 2, 250);
    ctx.textAlign = 'left';
  }
}

// ---- window.__race: the harness-readable state ----
function publishRace() {
  const p = state.player;
  window.__race = {
    phase: state.phase,
    lap: Math.min(p.lap + 1, TOTAL_LAPS),
    totalLaps: TOTAL_LAPS,
    speedKmh: Math.round(p.speed * 0.55),
    position: p.position,
    raceTime: +state.race.raceTime.toFixed(3),
    bestLap: p.bestLap,
    lapTimes: p.lapTimes,
    results: state.race.results,
    cars: state.cars.map((c) => ({
      name: c.name, position: c.position, lap: c.lap + 1,
      speedKmh: Math.round(c.speed * 0.55), finished: c.finished,
      s: Math.round(c.s), offTrack: c.offTrack,
      lateral: Math.round(c.lateral), scraping: c.scraping, drifting: c.drifting,
    })),
  };
}

// ---- input wiring ----
const inputState = createInput(canvas, (x, y) => {
  const hit = (r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  if (state.phase === 'title') {
    for (const card of state.ui.carCards) {
      if (hit(card)) { state.selectedCar = card.id; buildRace(); return; }
    }
    if (hit(state.ui.startButton)) startCountdown();
  } else if (state.phase === 'results') {
    if (hit(state.ui.restartButton)) restartRace();
  }
});
inputState.onStart = () => {
  if (state.phase === 'title') startCountdown();
  else if (state.phase === 'results') restartRace();
};
inputState.onRestart = () => {
  if (state.phase !== 'title') restartRace();
};

// ---- shot controls (used by shots.js; also handy for headless play-tests) ----
const controls = {
  buildRace,
  beginRace,
  finishRace,
  placeAt(car, s, lateral, speed) {
    placeOnGrid(car, track, s, lateral);
    car.vx = Math.cos(car.heading) * speed;
    car.vy = Math.sin(car.heading) * speed;
    car.speed = speed;
    car.prevX = car.x; car.prevY = car.y;
  },
  settle(seconds, mode) {
    const dt = 1 / 60;
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) {
      state.race.raceTime += dt;
      stepRace(dt, mode);
    }
  },
};

// ---- boot ----
buildRace();
if (shotMode) {
  applyShot(state, shotMode, controls);
  state.race.autoStart = false;
}

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  acc += dt;
  // Fixed 1/60 steps so physics is deterministic per unit of game time.
  while (acc >= 1 / 60) {
    step(1 / 60);
    acc -= 1 / 60;
  }
  render();
  publishRace();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
