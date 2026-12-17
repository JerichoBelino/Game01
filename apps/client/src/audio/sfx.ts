/**
 * Procedural Web Audio SFX & shared audio/game settings store (persisted in localStorage).
 * Controls master volume, music volume, SFX volume, mute state, and weather particles.
 */
const MUTE_KEY = 'wb_muted';
const PREF_KEY = 'wb_prefs';

export interface GamePrefs {
  master: number;
  music: number;
  sfx: number;
  weather: boolean;
}

function loadPrefs(): GamePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) ?? 'null') as Partial<GamePrefs> | null;
    return {
      master: typeof raw?.master === 'number' ? Math.max(0, Math.min(1, raw.master)) : 0.85,
      music: typeof raw?.music === 'number' ? Math.max(0, Math.min(1, raw.music)) : 0.45,
      sfx: typeof raw?.sfx === 'number' ? Math.max(0, Math.min(1, raw.sfx)) : 0.8,
      weather: raw?.weather !== false,
    };
  } catch {
    return { master: 0.85, music: 0.45, sfx: 0.8, weather: true };
  }
}

class SfxEngine {
  private ctx: AudioContext | null = null;
  private _muted = localStorage.getItem(MUTE_KEY) === '1';
  private _prefs: GamePrefs = loadPrefs();
  private listeners = new Set<() => void>();

  get muted() { return this._muted; }
  get prefs(): GamePrefs { return { ...this._prefs }; }
  get effectiveMusicGain() { return this._muted ? 0 : this._prefs.master * this._prefs.music; }
  get effectiveSfxGain() { return this._muted ? 0 : this._prefs.master * this._prefs.sfx; }

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() { this.listeners.forEach((f) => f()); }

  setPrefs(patch: Partial<GamePrefs>) {
    this._prefs = { ...this._prefs, ...patch };
    try { localStorage.setItem(PREF_KEY, JSON.stringify(this._prefs)); } catch { /* ignore */ }
    this.emit();
  }

  setMuted(v: boolean) {
    this._muted = v;
    try { localStorage.setItem(MUTE_KEY, v ? '1' : '0'); } catch { /* ignore */ }
    this.emit();
  }

  toggle(): boolean {
    this.setMuted(!this._muted);
    if (!this._muted) this.click();
    return this._muted;
  }

  /** Returns the shared AudioContext (resumed lazily on user gesture). */
  context(): AudioContext | null {
    if (!this.ctx && typeof AudioContext !== 'undefined') this.ctx = new AudioContext();
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private ac(): AudioContext | null {
    if (this.effectiveSfxGain <= 0.001) return null;
    return this.context();
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.08, endFreq?: number, delay = 0) {
    const c = this.ac();
    if (!c) return;
    const vol = gain * this.effectiveSfxGain;
    if (vol <= 0.0002) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  click() { this.tone(540, 0.05, 'triangle', 0.06, 720); }
  open() { this.tone(420, 0.07, 'triangle', 0.05, 620); }
  equip() { this.tone(360, 0.08, 'triangle', 0.07, 540); this.tone(720, 0.1, 'sine', 0.06, 880, 0.05); }
  coin() { this.tone(988, 0.08, 'sine', 0.06, 1318); this.tone(1318, 0.14, 'sine', 0.06, 1568, 0.07); }
  quest() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.07, undefined, i * 0.08)); }
  cast() { this.tone(320, 0.18, 'sine', 0.07, 780); this.tone(640, 0.16, 'triangle', 0.05, 960, 0.05); }
  step(run = false) { this.tone(run ? 175 : 135, 0.04, 'triangle', 0.035, 70); }
  hit(crit = false) {
    this.tone(crit ? 240 : 160, crit ? 0.16 : 0.11, 'sawtooth', crit ? 0.12 : 0.08, 45);
    if (crit) this.tone(660, 0.14, 'triangle', 0.08, 440, 0.02);
  }
  heal() {
    this.tone(440, 0.12, 'sine', 0.07, 554);
    this.tone(659, 0.16, 'sine', 0.07, 880, 0.08);
  }
  sealShake() { this.tone(330, 0.09, 'sine', 0.07, 260); }
  capture(ok: boolean) {
    if (ok) {
      [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.09, undefined, i * 0.09));
    } else {
      this.tone(240, 0.15, 'sawtooth', 0.07, 110);
    }
  }
  fanfare() {
    [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.09, undefined, i * 0.1));
  }
}

export const sfx = new SfxEngine();
