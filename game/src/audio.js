// audio.js — tiny WebAudio synth: engine hum, countdown beeps, finish chime.
// One job: sound, and never breaking the game when audio is unavailable.
// Audio only starts after a user gesture; headless runs stay silent.

export function createAudio() {
  const sys = {
    ctx: null, engine: null, engineGain: null, enabled: false,
    ensure() {
      if (this.ctx) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.engine = this.ctx.createOscillator();
        this.engine.type = 'sawtooth';
        this.engine.frequency.value = 60;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass'; filter.frequency.value = 420;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engine.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
        this.engine.start();
        this.enabled = true;
        return true;
      } catch {
        return false;
      }
    },
    // Engine hum follows speed (0..1).
    engineLevel(frac, dt) {
      if (!this.enabled || !this.ctx) return;
      try {
        const t = this.ctx.currentTime;
        this.engine.frequency.setTargetAtTime(55 + frac * 165, t, 0.08);
        this.engineGain.gain.setTargetAtTime(0.02 + frac * 0.05, t, 0.08);
      } catch { /* sound is decoration; ignore failures */ }
      void dt;
    },
    beep(freq = 880, dur = 0.12) {
      if (!this.ensure()) return;
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(); osc.stop(this.ctx.currentTime + dur);
      } catch { /* ignore */ }
    },
    chime() {
      this.beep(660, 0.14);
      setTimeout(() => this.beep(880, 0.16), 140);
      setTimeout(() => this.beep(1320, 0.3), 300);
    },
  };
  // First gesture unlocks audio.
  const unlock = () => sys.ensure();
  window.addEventListener('keydown', unlock, { once: true });
  window.addEventListener('click', unlock, { once: true });
  return sys;
}
