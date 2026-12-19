/**
 * Polyphonic Web Audio fantasy background music engine (zero external audio files).
 * Composes original looping pastoral/adventure/battle themes per region and smoothly adapts to
 * volume changes, muting, and browser autoplay policies.
 */
import { sfx } from './sfx';

export type MusicTrack = 'meadow' | 'coast' | 'highland' | 'volcanic' | 'sanctum' | 'tavern' | 'battle' | 'farm';

interface TrackScore {
  bpm: number;
  leadType: OscillatorType;
  bassType: OscillatorType;
  /** MIDI note numbers (0 = rest), 16 eighth-note steps per loop */
  melody: number[];
  arp: number[];
  bass: number[];
}

const SCORES: Record<MusicTrack, TrackScore> = {
  meadow: {
    bpm: 96,
    leadType: 'triangle',
    bassType: 'sine',
    melody: [62, 0, 66, 69, 74, 0, 73, 69, 71, 0, 69, 66, 64, 0, 66, 0],
    arp: [50, 57, 62, 57, 45, 52, 57, 52, 47, 54, 59, 54, 43, 50, 55, 50],
    bass: [38, 0, 0, 0, 45, 0, 0, 0, 47, 0, 0, 0, 43, 0, 45, 0],
  },
  coast: {
    bpm: 102,
    leadType: 'sine',
    bassType: 'triangle',
    melody: [64, 0, 67, 71, 74, 0, 71, 69, 67, 0, 64, 62, 64, 0, 0, 0],
    arp: [52, 59, 64, 59, 50, 57, 62, 57, 48, 55, 60, 55, 50, 57, 62, 57],
    bass: [40, 0, 0, 0, 38, 0, 0, 0, 36, 0, 0, 0, 38, 0, 0, 0],
  },
  highland: {
    bpm: 108,
    leadType: 'triangle',
    bassType: 'sine',
    melody: [67, 0, 71, 74, 79, 0, 78, 74, 76, 0, 74, 71, 69, 0, 71, 0],
    arp: [55, 62, 67, 62, 52, 59, 64, 59, 48, 55, 60, 55, 50, 57, 62, 57],
    bass: [43, 0, 0, 0, 40, 0, 0, 0, 36, 0, 0, 0, 38, 0, 0, 0],
  },
  volcanic: {
    bpm: 112,
    leadType: 'sawtooth',
    bassType: 'triangle',
    melody: [62, 0, 65, 64, 69, 0, 68, 65, 64, 0, 62, 61, 62, 0, 0, 0],
    arp: [50, 53, 57, 53, 48, 52, 55, 52, 46, 50, 53, 50, 45, 49, 52, 49],
    bass: [38, 0, 38, 0, 36, 0, 36, 0, 34, 0, 34, 0, 33, 0, 33, 0],
  },
  sanctum: {
    bpm: 84,
    leadType: 'sine',
    bassType: 'sine',
    melody: [69, 0, 72, 76, 79, 0, 81, 76, 74, 0, 72, 69, 71, 0, 0, 0],
    arp: [57, 64, 69, 64, 53, 60, 65, 60, 55, 62, 67, 62, 52, 59, 64, 59],
    bass: [45, 0, 0, 0, 41, 0, 0, 0, 43, 0, 0, 0, 40, 0, 0, 0],
  },
  tavern: {
    bpm: 108,
    leadType: 'triangle',
    bassType: 'sine',
    melody: [62, 66, 69, 0, 74, 71, 69, 66, 67, 0, 69, 71, 66, 64, 62, 0],
    arp: [50, 57, 62, 57, 50, 57, 62, 57, 43, 50, 55, 50, 45, 52, 57, 52],
    bass: [38, 0, 45, 0, 38, 0, 45, 0, 43, 0, 43, 0, 45, 0, 38, 0],
  },
  farm: {
    bpm: 88,
    leadType: 'sine',
    bassType: 'sine',
    melody: [65, 0, 69, 72, 74, 0, 72, 69, 67, 0, 65, 62, 65, 0, 0, 0],
    arp: [53, 57, 60, 57, 50, 53, 57, 53, 46, 50, 53, 50, 48, 52, 55, 52],
    bass: [41, 0, 0, 0, 38, 0, 0, 0, 34, 0, 0, 0, 36, 0, 0, 0],
  },
  battle: {
    bpm: 136,
    leadType: 'triangle',
    bassType: 'sawtooth',
    melody: [64, 67, 71, 0, 74, 71, 69, 67, 71, 0, 76, 74, 71, 69, 67, 0],
    arp: [52, 59, 55, 59, 50, 57, 54, 57, 48, 55, 52, 55, 50, 57, 54, 57],
    bass: [40, 40, 0, 40, 38, 38, 0, 38, 36, 36, 0, 36, 38, 38, 43, 42],
  },
};

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class MusicEngine {
  private track: MusicTrack = 'meadow';
  private timer: number | null = null;
  private stepIdx = 0;
  private bus: GainNode | null = null;
  private unlocked = false;

  constructor() {
    sfx.onChange(() => this.syncGain());
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      this.startLoop();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  play(track: MusicTrack) {
    if (this.track === track && this.timer !== null) return;
    this.track = track;
    this.stepIdx = 0;
    if (this.unlocked) {
      this.stopLoop();
      this.startLoop();
    }
  }

  private ensureBus(ctx: AudioContext): GainNode {
    if (!this.bus) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1850;
      const g = ctx.createGain();
      g.gain.value = sfx.effectiveMusicGain * 0.24;
      g.connect(lp).connect(ctx.destination);
      this.bus = g;
    }
    return this.bus;
  }

  private syncGain() {
    const ctx = sfx.context();
    if (!ctx || !this.bus) return;
    const target = sfx.effectiveMusicGain * 0.24;
    this.bus.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  }

  private startLoop() {
    if (this.timer !== null) return;
    const tick = () => {
      this.playStep();
      const score = SCORES[this.track];
      const stepMs = Math.round((60_000 / score.bpm) / 2);
      this.timer = window.setTimeout(tick, stepMs);
    };
    tick();
  }

  private stopLoop() {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private note(ctx: AudioContext, bus: GainNode, midi: number, dur: number, type: OscillatorType, amp: number) {
    if (!midi) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midiHz(midi), now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(bus);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  private playStep() {
    if (document.hidden || sfx.effectiveMusicGain <= 0.001) return;
    const ctx = sfx.context();
    if (!ctx || ctx.state !== 'running') return;
    const bus = this.ensureBus(ctx);
    this.syncGain();
    const score = SCORES[this.track];
    const i = this.stepIdx % 16;
    this.stepIdx++;
    const stepSec = (60 / score.bpm) / 2;
    this.note(ctx, bus, score.melody[i], stepSec * 1.55, score.leadType, score.leadType === 'sawtooth' ? 0.16 : 0.34);
    this.note(ctx, bus, score.arp[i], stepSec * 1.2, 'sine', 0.18);
    this.note(ctx, bus, score.bass[i], stepSec * 2.1, score.bassType, score.bassType === 'sawtooth' ? 0.14 : 0.26);
  }
}

export const music = new MusicEngine();
