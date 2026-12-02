// shots.js — deterministic ?shot= modes for screenshots. One job: pose the
// race into a complete, legible frame (title, mid-race, finish, drift).
// Uses only the game's own state + a fixed seed; no network, no edits.

import { TOTAL_LAPS } from './config.js';

// controls: { buildRace, beginRace, settle, finishRace, placeAt } — supplied
// by main.js so this file never imports the game loop (no import cycle).
export function applyShot(state, mode, controls) {
  const { track } = state;
  const L = track.length;
  if (mode === 'start') {
    // Title screen over the grid, start lights mid-countdown.
    controls.buildRace();
    state.phase = 'title';
    state.race.titleTimer = 9999; // hold the title for the shot
    state.race.countdown = { phase: 2, t: 0.4, lit: true };
    state.race.autoStart = false;
    state.race.lightsAt = { x: 1130, y: 118 };
    return;
  }
  if (mode === 'play') {
    // Mid-race, lap 2, the pack bunched through the hairpin.
    controls.buildRace();
    const hairpin = 0.30 * L;
    const offsets = [0, -95, 115, -210, 225, -330];
    state.cars.forEach((car, i) => {
      controls.placeAt(car, hairpin + offsets[i], i % 2 === 0 ? -38 : 38, 240 + (i % 3) * 20);
      car.lap = 1;
      car.gatesPassed = 3;
    });
    state.player.lap = 1;
    state.player.gatesPassed = 3;
    controls.beginRace();
    state.race.shotDrive = 'bot';
    state.race.raceTime = 61.84;
    state.player.lapStart = 31.2;
    state.player.bestLap = 29.412;
    state.player.lapTimes = [30.640];
    controls.settle(1.4, 'bot');
    return;
  }
  if (mode === 'end') {
    // Finished: results screen, cars parked just past the line.
    controls.buildRace();
    state.cars.forEach((car, i) => {
      controls.placeAt(car, 60 + i * 55, i % 2 === 0 ? -26 : 26, 0);
      car.lap = TOTAL_LAPS;
      car.finished = true;
      car.finishTime = car.isPlayer ? 90.13 : 88.4 + (i - 1) * 1.9;
    });
    state.player.lap = TOTAL_LAPS;
    state.player.finished = true;
    state.player.finishTime = 90.13;
    state.player.bestLap = 29.104;
    state.player.lapTimes = [30.640, 29.104, 30.386];
    state.race.raceTime = 94.62;
    controls.finishRace();
    return;
  }
  if (mode === 'drift') {
    // Player car drifting through the S-curves, smoke + speed lines.
    // Rivals are placed well clear so the player has clean air to slide.
    controls.buildRace();
    const sCurve = 0.55 * L;
    const offsets = [0, -700, 650, -1000, 900, 1250];
    state.cars.forEach((car, i) => {
      controls.placeAt(car, sCurve + offsets[i], i % 2 === 0 ? -20 : 20, i === 0 ? 200 : 300);
      car.lap = 1;
      car.gatesPassed = 2;
    });
    state.player.lap = 1;
    state.player.bestLap = 29.412;
    state.view.zoom = 1.25;
    controls.beginRace();
    state.race.shotDrive = 'drift';
    state.race.raceTime = 47.3;
    state.player.lapStart = 18.1;
    controls.settle(1.2, 'drift');
    return;
  }
}

export function shotList() {
  return [
    { name: '1-start.jpg', query: '?shot=start&seed=1' },
    { name: '2-play.jpg', query: '?shot=play&seed=1' },
    { name: '3-end.jpg', query: '?shot=end&seed=1' },
    { name: '4-drift.jpg', query: '?shot=drift&seed=1' },
  ];
}
