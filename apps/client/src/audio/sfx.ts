/**
 * Lightweight procedural Web Audio synthesizer for game feedback (zero external audio assets).
 * Unlocks lazily on the first user gesture and respects a localStorage-persisted mute flag.
 */
const MUTE_KEY = 'wb_muted';

class SfxEngine {
  private ctx: AudioContext | null = null;
  private _muted = localStorage.getItem(MUTE_KEY) === '1';

  get muted() { return this._muted; }
  toggle(): boolean {
    this._muted = !this._muted;
    localStorage.setItem(MUTE_KEY, this._muted ? '1' : '0');
    if (!this._muted) this.click();
    return this._muted;
  }

  private ac(): AudioContext | null {
    if (this._muted) return null;
    if (!this.ctx && typeof AudioContext !== 'undefined') this.ctx = new AudioContext();
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.08, endFreq?: number, delay = 0) {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  click() { this.tone(540, 0.05, 'triangle', 0.05, 720); }
  step(run = false) { this.tone(run ? 175 : 135, 0.04, 'triangle', 0.03, 70); }
  hit(crit = false) {
    this.tone(crit ? 240 : 160, crit ? 0.16 : 0.11, 'sawtooth', crit ? 0.11 : 0.07, 45);
    if (crit) this.tone(660, 0.14, 'triangle', 0.07, 440, 0.02);
  }
  heal() {
    this.tone(440, 0.12, 'sine', 0.06, 554);
    this.tone(659, 0.16, 'sine', 0.06, 880, 0.08);
  }
  sealShake() { this.tone(330, 0.09, 'sine', 0.06, 260); }
  capture(ok: boolean) {
    if (ok) {
      [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.08, undefined, i * 0.09));
    } else {
      this.tone(240, 0.15, 'sawtooth', 0.06, 110);
    }
  }
  fanfare() {
    [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.08, undefined, i * 0.1));
  }
}

export const sfx = new SfxEngine();
