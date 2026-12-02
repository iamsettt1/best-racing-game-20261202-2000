// render.js — canvas drawing: the coastal circuit, the cars, the particles.
// One job: paint the world. HUD, title and results live in hud.js.

import { TRACK_WIDTH, WORLD, mulberry32 } from './config.js';

// ---- static layer: painted once to an offscreen canvas (grass, track, kerbs,
// tyre walls, grandstands, start line). The game then blits a window of it.
export function createStaticLayer(track) {
  const cv = document.createElement('canvas');
  cv.width = WORLD.w; cv.height = WORLD.h;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(20261202);

  // Sand and scrub: warm coastal ground with speckled texture.
  ctx.fillStyle = '#c9a86a';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 9000; i++) {
    const x = rng() * WORLD.w, y = rng() * WORLD.h;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(120,90,40,0.10)' : 'rgba(255,235,190,0.10)';
    ctx.fillRect(x, y, 2 + rng() * 4, 2 + rng() * 4);
  }
  // Grass infield and outfield patches.
  ctx.fillStyle = '#7fae62';
  for (let i = 0; i < 26; i++) {
    const x = rng() * WORLD.w, y = rng() * WORLD.h, r = 120 + rng() * 320;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Sea along the south shore, below the start straight.
  ctx.fillStyle = '#3f8fb5';
  ctx.fillRect(0, 2180, WORLD.w, WORLD.h - 2180);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect(rng() * WORLD.w, 2190 + rng() * 180, 40 + rng() * 90, 2);
  }
  ctx.fillStyle = '#e8d9a8';
  ctx.fillRect(0, 2140, WORLD.w, 40); // beach

  const samples = track.samples;
  const edge = (side) => samples.map((p) => [p.x + p.nx * side, p.y + p.ny * side]);
  const strokePath = (pts, width, color, dash) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const center = samples.map((p) => [p.x, p.y]);

  // Asphalt.
  strokePath(center, TRACK_WIDTH + 10, '#2c2f36');
  strokePath(center, TRACK_WIDTH, '#41454f');
  strokePath(center, TRACK_WIDTH - 22, '#484d59');
  // Kerbs: white base, red dashes on both edges.
  for (const side of [-1, 1]) {
    const pts = edge(side * (TRACK_WIDTH / 2 - 2));
    strokePath(pts, 10, '#f2f2f2');
    strokePath(pts, 10, '#d23b3b', [26, 26]);
  }
  // Centre dashes.
  strokePath(center, 3, 'rgba(240,240,240,0.55)', [34, 46]);

  // "EMBER COAST" painted on the start straight.
  const s0 = track.samples[Math.floor(track.count * 0.06)];
  ctx.save();
  ctx.translate(s0.x, s0.y + 30);
  ctx.rotate(Math.atan2(s0.ty, s0.tx));
  ctx.font = 'bold 44px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER COAST', 0, 0);
  ctx.restore();

  // Chequered start/finish line at s = 0.
  const p0 = track.samples[0];
  const ang = Math.atan2(p0.ty, p0.tx);
  ctx.save();
  ctx.translate(p0.x, p0.y);
  ctx.rotate(ang);
  const rows = 2, cols = 10, cw = TRACK_WIDTH / cols, ch = 9;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-TRACK_WIDTH / 2 + c * cw, -ch + r * ch, cw, ch);
    }
  }
  ctx.restore();

  // Tyre walls outside the hairpin (north-east, s ~ 0.24–0.36 of the lap).
  for (let f = 0.235; f <= 0.365; f += 0.012) {
    const i = Math.floor(f * track.count) % track.count;
    const p = samples[i];
    for (let k = 0; k < 3; k++) {
      const ox = p.x + p.nx * (TRACK_WIDTH / 2 + 22 + k * 16);
      const oy = p.y + p.ny * (TRACK_WIDTH / 2 + 22 + k * 16);
      ctx.fillStyle = k % 2 === 0 ? '#22252b' : '#e8e8e8';
      ctx.beginPath(); ctx.arc(ox, oy, 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Grandstands along the start straight (south side) and at the hairpin.
  const stand = (x, y, w, h, color) => {
    ctx.fillStyle = '#5a5148';
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i < Math.floor(w * h / 260); i++) {
      ctx.fillStyle = ['#ff5d5d', '#ffd23f', '#5da9ff', '#f2f2f2', '#7dff8a'][Math.floor(rng() * 5)];
      ctx.fillRect(x + 6 + rng() * (w - 12), y + 6 + rng() * (h - 12), 5, 5);
    }
  };
  stand(1000, 2080, 700, 46, '#8a6f4d');
  stand(1800, 2080, 560, 46, '#7a5f45');
  stand(2950, 560, 220, 40, '#8a6f4d');
  return cv;
}

// ---- per-frame world drawing ----
export function drawWorld(ctx, view, state) {
  const { track, cars, player, particles } = state;
  const cw = view.w, ch = view.h;
  const zoom = view.zoom || 1;
  const camX = player.x + Math.cos(player.heading) * 46;
  const camY = player.y + Math.sin(player.heading) * 46;

  ctx.save();
  ctx.translate(cw / 2, ch / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  ctx.drawImage(view.staticLayer, 0, 0);

  // Tyre marks (fade slowly).
  ctx.lineCap = 'round';
  for (const m of particles.marks) {
    ctx.strokeStyle = `rgba(20,20,24,${0.35 * m.life})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(m.x1, m.y1); ctx.lineTo(m.x2, m.y2); ctx.stroke();
  }
  // Cars, rivals first so the player draws on top.
  for (const car of cars) if (car !== player) drawCar(ctx, car, false);
  drawCar(ctx, player, true);
  // Smoke.
  for (const p of particles.puffs) {
    ctx.fillStyle = `rgba(220,220,220,${0.45 * p.life})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  // Sparks.
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 2;
  for (const p of particles.bits) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Speed lines at high speed, in screen space.
  const kmh = player.speed * 0.55;
  if (kmh > 165 && state.phase === 'race') {
    const n = Math.floor((kmh - 165) / 14);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    const rng = mulberry32((Math.floor(performance.now() / 90) * 7919) >>> 0);
    for (let i = 0; i < n; i++) {
      const edge = rng() > 0.5 ? 0 : 1;
      const x = edge ? cw - 20 - rng() * 60 : 20 + rng() * 60;
      const y = rng() * ch;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (edge ? 40 : -40), y + 8); ctx.stroke();
    }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(2, 4, 22, 12, car.heading, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(car.heading);
  if (isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
  }
  // Body: nose to the right.
  ctx.fillStyle = car.dark;
  roundRect(ctx, -19, -11, 38, 22, 6); ctx.fill();
  ctx.fillStyle = car.color;
  roundRect(ctx, -18, -10, 36, 20, 5); ctx.fill();
  // Nose + rear wing.
  ctx.fillStyle = car.dark;
  ctx.beginPath(); ctx.moveTo(18, -9); ctx.lineTo(26, 0); ctx.lineTo(18, 9); ctx.closePath(); ctx.fill();
  ctx.fillRect(-24, -12, 5, 24);
  // Cockpit + windshield.
  ctx.fillStyle = '#1b2a3a';
  roundRect(ctx, -4, -7, 12, 14, 4); ctx.fill();
  ctx.fillStyle = 'rgba(180,220,255,0.85)';
  roundRect(ctx, 4, -6, 5, 12, 2); ctx.fill();
  // Headlights.
  ctx.fillStyle = '#fff8c0';
  ctx.fillRect(22, -7, 3, 4); ctx.fillRect(22, 3, 3, 4);
  // Wheels.
  ctx.fillStyle = '#14161a';
  ctx.fillRect(-13, -13, 9, 4); ctx.fillRect(-13, 9, 9, 4);
  ctx.fillRect(8, -13, 9, 4); ctx.fillRect(8, 9, 9, 4);
  ctx.restore();

  // Name tag above the car; alternate the height so bunched cars' tags
  // do not sit exactly on top of each other.
  ctx.save();
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const label = isPlayer ? 'YOU' : car.name;
  const tagDy = (car.id.charCodeAt(0) % 2 === 0) ? -42 : -58;
  const w = ctx.measureText(label).width + 10;
  ctx.fillRect(car.x - w / 2, car.y + tagDy, w, 17);
  ctx.fillStyle = '#fff';
  ctx.fillText(label, car.x, car.y + tagDy + 13);
  ctx.restore();
}
