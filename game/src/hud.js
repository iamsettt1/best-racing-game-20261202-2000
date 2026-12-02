// hud.js — every overlay: top bar, speedo, position tower, minimap, start
// lights, title screen, results screen. One job: draw the interface, never
// the world. All panels sit off the road.

import { CAR_DEFS, TOTAL_LAPS, fmtTime } from './config.js';

// ---- in-race HUD ----
// full=false draws only the top bar (results screen already shows the table).
export function drawHUD(ctx, state, view, full = true) {
  const { player, cars, race } = state;
  const w = view.w, h = view.h;

  // Top bar.
  ctx.fillStyle = 'rgba(12,14,20,0.82)';
  ctx.fillRect(0, 0, w, 54);
  ctx.fillStyle = '#ffcf3f';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER COAST GRAND PRIX', 16, 34);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`LAP ${Math.min(player.lap + 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, w / 2 - 110, 34);
  ctx.fillStyle = player.position === 1 ? '#7dff8a' : '#fff';
  ctx.fillText(`P${player.position}`, w / 2 + 10, 34);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'right';
  ctx.fillText(fmtTime(race.raceTime), w - 16, 34);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#c8ccd4';
  ctx.fillText(`BEST ${fmtTime(player.bestLap)}`, w - 16, 50);
  ctx.textAlign = 'left';
  if (!full) return;

  // Position tower, bottom-left, ordered by live position.
  const order = [...cars].sort((a, b) => a.position - b.position);
  ctx.font = 'bold 15px sans-serif';
  order.forEach((car, i) => {
    const y = h - 24 - (order.length - 1 - i) * 24;
    ctx.fillStyle = 'rgba(12,14,20,0.75)';
    ctx.fillRect(12, y - 16, 150, 21);
    ctx.fillStyle = car.color;
    ctx.fillRect(12, y - 16, 5, 21);
    ctx.fillStyle = car.isPlayer ? '#ffcf3f' : '#fff';
    ctx.fillText(`${i + 1}  ${car.isPlayer ? 'YOU · ' : ''}${car.name}`, 26, y);
  });

  // Minimap, top-right under the top bar.
  drawMinimap(ctx, state, w - 190, 66, 168, 118);

  // Speedo, bottom-right.
  const kmh = Math.round(player.speed * 0.55);
  ctx.fillStyle = 'rgba(12,14,20,0.82)';
  ctx.beginPath(); ctx.arc(w - 84, h - 84, 62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w - 84, h - 84, 62, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(kmh / 260, 1));
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(kmh), w - 84, h - 76);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#c8ccd4';
  ctx.fillText('km/h', w - 84, h - 56);
  if (player.slipstream) {
    ctx.fillStyle = '#7dff8a';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('DRAFT +', w - 84, h - 38);
  }
  if (player.offTrack) {
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('OFF TRACK', w - 84, h - 150);
  }
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, state, x, y, w, h) {
  const { track, cars, player } = state;
  ctx.fillStyle = 'rgba(12,14,20,0.75)';
  ctx.fillRect(x, y, w, h);
  const sx = w / 3600, sy = h / 2400;
  ctx.strokeStyle = '#8a8f9a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const px = x + p.x * sx, py = y + p.y * sy;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.isPlayer ? '#ffcf3f' : car.color;
    ctx.beginPath();
    ctx.arc(x + car.x * sx, y + car.y * sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  void player;
}

// ---- start lights (3-2-1-GO) ----
// Centred by default; the title shot parks them top-right via race.lightsAt.
export function drawLights(ctx, state, view) {
  const { countdown } = state.race;
  if (countdown == null) return;
  const at = state.race.lightsAt || { x: view.w / 2, y: 120 };
  const cx = at.x, cy = at.y;
  ctx.fillStyle = 'rgba(12,14,20,0.85)';
  ctx.beginPath(); ctx.arc(cx, cy, 74, 0, Math.PI * 2); ctx.fill();
  const lit = countdown.phase; // 3,2,1,0=GO
  for (let i = 0; i < 3; i++) {
    const x = cx - 44 + i * 44;
    const on = lit >= 3 - i && lit > 0;
    ctx.fillStyle = on ? '#ff2e2e' : '#4a2020';
    ctx.beginPath(); ctx.arc(x, cy, 17, 0, Math.PI * 2); ctx.fill();
  }
  if (lit === 0) {
    ctx.fillStyle = '#7dff8a';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', cx, cy + 130);
    ctx.textAlign = 'left';
  }
}

// ---- title screen ----
export function drawTitle(ctx, state, view) {
  const w = view.w, h = view.h;
  ctx.fillStyle = 'rgba(8,10,16,0.62)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText('EMBER COAST', w / 2, 120);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('GRAND PRIX', w / 2, 164);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#d8dce4';
  ctx.fillText('3 laps · 6 cars · one cliff hairpin · no brakes on the straight', w / 2, 196);

  // Car select cards.
  const cards = CAR_DEFS;
  const cw = 210, gap = 26;
  const x0 = w / 2 - (cards.length * cw + (cards.length - 1) * gap) / 2;
  cards.forEach((def, i) => {
    const x = x0 + i * (cw + gap), y = 240;
    const sel = state.selectedCar === def.id;
    ctx.fillStyle = sel ? 'rgba(255,207,63,0.22)' : 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = sel ? '#ffcf3f' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = sel ? 3 : 1;
    ctx.beginPath(); ctx.rect(x, y, cw, 170); ctx.fill(); ctx.stroke();
    // Car silhouette.
    ctx.save();
    ctx.translate(x + cw / 2, y + 52);
    ctx.fillStyle = def.dark;
    ctx.beginPath(); ctx.roundRect(-52, -16, 104, 32, 9); ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.roundRect(-48, -14, 96, 28, 8); ctx.fill();
    ctx.fillStyle = '#1b2a3a';
    ctx.beginPath(); ctx.roundRect(-10, -10, 26, 20, 5); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(def.name.toUpperCase(), x + cw / 2, y + 118);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#c8ccd4';
    ctx.fillText(def.desc, x + cw / 2, y + 140);
    ctx.fillText(`Top ${Math.round(def.top * 0.55)} km/h`, x + cw / 2, y + 160);
    state.ui.carCards.push({ x, y, w: cw, h: 170, id: def.id });
  });

  // START button.
  const bx = w / 2 - 130, by = 430, bw = 260, bh = 58;
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 10); ctx.fill();
  ctx.fillStyle = '#14161a';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(state.race.autoStart ? 'STARTING…' : 'START RACE', w / 2, by + 38);
  state.ui.startButton = { x: bx, y: by, w: bw, h: bh };

  ctx.fillStyle = '#d8dce4';
  ctx.font = '15px sans-serif';
  ctx.fillText('Arrows / WASD to drive · Space to drift · R to restart · Enter to start', w / 2, 540);
  ctx.fillText('The race starts itself — and an idle bot takes the wheel if you do not.', w / 2, 566);
  ctx.textAlign = 'left';
}

// ---- results screen ----
export function drawResults(ctx, state, view) {
  const w = view.w, h = view.h;
  const { results } = state.race;
  ctx.fillStyle = 'rgba(8,10,16,0.78)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('RACE COMPLETE', w / 2, 110);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  const you = results.find((r) => r.isPlayer);
  ctx.fillText(`You finished P${you.position} — ${fmtTime(you.totalTime)} · Best lap ${fmtTime(you.bestLap)}`, w / 2, 148);

  const x0 = w / 2 - 300, y0 = 190, rowH = 40;
  ctx.font = 'bold 17px sans-serif';
  results.forEach((r, i) => {
    const y = y0 + i * rowH;
    ctx.fillStyle = r.isPlayer ? 'rgba(255,207,63,0.20)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x0, y, 600, rowH - 6);
    ctx.fillStyle = r.color;
    ctx.fillRect(x0, y, 6, rowH - 6);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(`P${r.position}`, x0 + 18, y + 26);
    ctx.fillText(`${r.isPlayer ? 'YOU · ' : ''}${r.name}`, x0 + 70, y + 26);
    ctx.textAlign = 'right';
    ctx.fillText(r.finished ? fmtTime(r.totalTime) : `+${r.gap}`, x0 + 590, y + 26);
    ctx.textAlign = 'left';
  });
  void view;
  // Restart button.
  const bx = w / 2 - 130, by = y0 + results.length * rowH + 30, bw = 260, bh = 54;
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 10); ctx.fill();
  ctx.fillStyle = '#14161a';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE AGAIN (R)', w / 2, by + 36);
  ctx.textAlign = 'left';
  state.ui.restartButton = { x: bx, y: by, w: bw, h: bh };
}
