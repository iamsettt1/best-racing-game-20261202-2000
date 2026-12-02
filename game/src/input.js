// input.js — keyboard + mouse + idle detection. One job: turn raw events
// into a driving input and UI clicks. The bot takes over after ~4 s idle.

import { TUNING } from './config.js';

export function createInput(canvas, onUi) {
  const keys = new Set();
  const state = {
    keys,
    lastActivity: 0, // seconds of race time since last key/mouse input
    mouse: { x: 0, y: 0 },
    // Callbacks set by main.js: onStart, onRestart, onSelectCar(id).
    onStart: null, onRestart: null, onSelectCar: null,
  };
  const mark = () => { state.lastActivity = 0; };

  const keyFor = (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') return 'up';
    if (k === 'arrowdown' || k === 's') return 'down';
    if (k === 'arrowleft' || k === 'a') return 'left';
    if (k === 'arrowright' || k === 'd') return 'right';
    if (k === ' ') return 'drift';
    if (k === 'enter') return 'enter';
    if (k === 'r') return 'restart';
    return null;
  };

  window.addEventListener('keydown', (e) => {
    const k = keyFor(e);
    if (!k) return;
    e.preventDefault();
    mark();
    if (k === 'enter' && state.onStart) state.onStart();
    else if (k === 'restart' && state.onRestart) state.onRestart();
    else keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    const k = keyFor(e);
    if (k) keys.delete(k);
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    state.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('click', (e) => {
    mark();
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width);
    const y = (e.clientY - r.top) * (canvas.height / r.height);
    if (onUi) onUi(x, y);
  });
  return state;
}

// Driving input for this frame from the held keys.
export function readDrive(input) {
  const k = input.keys;
  return {
    throttle: k.has('up') ? 1 : 0,
    brake: k.has('down') ? 1 : 0,
    steer: (k.has('left') ? -1 : 0) + (k.has('right') ? 1 : 0),
    drift: k.has('drift'),
  };
}

export function anyKeyHeld(input) {
  return input.keys.size > 0;
}

// Idle time accumulates while no key is held; resets on any key/mouse event.
export function idleFor(input, dt) {
  if (anyKeyHeld(input)) input.lastActivity = 0;
  else input.lastActivity += dt;
  return input.lastActivity;
}

export function botShouldDrive(input) {
  return input.lastActivity > TUNING.idleBotAfter;
}
