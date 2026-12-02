// particles.js — drift smoke, wall-scrape sparks, tyre marks, speed streaks.
// One job: own the transient effects. Marks fade slowly; smoke and sparks die fast.

import { mulberry32 } from './config.js';

export function createParticles(seed = 7) {
  const rng = mulberry32(seed);
  return {
    puffs: [], bits: [], marks: [],
    rng,
    smoke(x, y) {
      if (this.puffs.length > 320) this.puffs.shift();
      this.puffs.push({
        x: x + (rng() - 0.5) * 10, y: y + (rng() - 0.5) * 10,
        r: 5 + rng() * 7, life: 1, decay: 1.4 + rng() * 0.8,
        vx: (rng() - 0.5) * 24, vy: (rng() - 0.5) * 24,
      });
    },
    sparks(x, y) {
      if (this.bits.length > 120) this.bits.shift();
      for (let i = 0; i < 2; i++) {
        this.bits.push({
          x, y, life: 1, decay: 3.5 + rng() * 2,
          vx: (rng() - 0.5) * 260, vy: (rng() - 0.5) * 260,
        });
      }
    },
    // A tyre-mark segment from the car's rear axle this step.
    mark(x1, y1, x2, y2) {
      if (this.marks.length > 700) this.marks.shift();
      this.marks.push({ x1, y1, x2, y2, life: 1 });
    },
    step(dt) {
      for (const p of this.puffs) {
        p.life -= p.decay * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.r += 14 * dt;
      }
      this.puffs = this.puffs.filter((p) => p.life > 0);
      for (const p of this.bits) {
        p.life -= p.decay * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      this.bits = this.bits.filter((p) => p.life > 0);
      for (const m of this.marks) m.life -= 0.05 * dt;
      this.marks = this.marks.filter((m) => m.life > 0);
    },
    clear() { this.puffs = []; this.bits = []; this.marks = []; },
  };
}
