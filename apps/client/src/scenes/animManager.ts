/**
 * Reusable Character, Creature, Remote-Player & NPC Animation Manager.
 *
 * Drives smooth, flicker-free 8-directional state transitions across:
 *  - `idle`: subtle organic breathing
 *  - `walk`: 16-frame 2-leg walk stride, elastic footfall bounce, shoulder sway
 *  - `run`: 16-frame 2-leg sprint stride, deeper bounce, athletic forward lean
 *  - `attack`: forward strike dash pose + crisp stretch recovery
 *  - `cast`: arcane upward levitation pulse + shimmer
 *  - `hit`: knockback recoil tilt + impact squash recovery
 *  - `victory`: celebratory double-hop bounce
 *  - `defeat`: slumped defeated posture
 *
 * Also provides classic MMORPG world effects (`playLevelUpFx`, `GearAura`).
 */
import Phaser from 'phaser';
import type { Dir } from '@wildbond/shared';
import { CHIBI_SCALE, dirScreenSign, standingKey, strideKey } from './tex';

export type AnimState = 'idle' | 'walk' | 'run' | 'attack' | 'cast' | 'hit' | 'victory' | 'defeat';

export class ActorAnimator {
  state: AnimState = 'idle';
  facing: Dir = 'down';
  private screenSign: -1 | 1 = -1;
  private moveBlend = 0;
  private runBlend = 0;
  private turnSquash = 1;
  private leanAngle = 0;
  private clock = 0;
  private visualPhase = 0;
  private actionState: 'attack' | 'cast' | 'hit' | 'victory' | null = null;
  private actionT = 0;
  private actionDur = 0.4;
  private defeated = false;
  private lastTex = '';

  constructor(
    private scene: Phaser.Scene,
    public sprite: Phaser.GameObjects.Image,
    public prefix: string,
    public baseScaleX = CHIBI_SCALE,
    public baseScaleY = CHIBI_SCALE,
    /** Set false for creatures/NPCs that only have a single texture (procedural body motion only). */
    private directional = true,
    phaseOffset = 0,
  ) {
    this.clock = phaseOffset;
    this.screenSign = dirScreenSign(this.facing);
  }

  setPrefix(prefix: string) {
    if (this.prefix === prefix) return;
    this.prefix = prefix;
    this.lastTex = '';
    this.applyTexture(standingKey(this.scene, this.prefix, this.facing));
  }

  setBaseScale(sx: number, sy = sx) {
    this.baseScaleX = sx;
    this.baseScaleY = sy;
  }

  setFacing(dir: Dir) {
    const nextSign = dirScreenSign(dir);
    if (nextSign !== this.screenSign && this.turnSquash >= 0.35) {
      this.turnSquash = 0;
    }
    this.screenSign = nextSign;
    this.facing = dir;
    if (this.directional && this.state === 'idle' && !this.actionState) {
      this.applyTexture(standingKey(this.scene, this.prefix, dir));
    }
  }

  /** Updates continuous movement state (`idle`, `walk`, or `run`) and current footfall phase. */
  setMovement(moving: boolean, run: boolean, dir: Dir, phase = this.visualPhase) {
    if (this.defeated) return;
    this.setFacing(dir);
    this.visualPhase = phase;
    this.state = moving ? (run ? 'run' : 'walk') : 'idle';
    if (this.directional && !this.actionState) {
      const key = moving
        ? strideKey(this.scene, this.prefix, dir, phase, run)
        : standingKey(this.scene, this.prefix, dir);
      this.applyTexture(key);
    }
  }

  /** Plays a one-shot action animation (`attack`, `cast`, `hit`, `victory`) without interrupting ongoing state cleanly. */
  playAction(kind: 'attack' | 'cast' | 'hit' | 'victory', durationSec = 0.42) {
    if (this.defeated && kind !== 'victory') return;
    if (kind === 'victory') this.defeated = false;
    this.actionState = kind;
    this.actionT = 0;
    this.actionDur = Math.max(0.15, durationSec);
    if (this.directional && kind === 'attack') {
      const dash = strideKey(this.scene, this.prefix, this.facing, 0.5, true);
      this.applyTexture(dash);
    }
  }

  setDefeated(down: boolean) {
    this.defeated = down;
    if (down) {
      this.state = 'defeat';
      this.actionState = null;
    } else if (this.state === 'defeat') {
      this.state = 'idle';
    }
  }

  private applyTexture(key: string) {
    if (!this.directional || !this.sprite?.active || key === this.lastTex) return;
    if (this.scene.textures.exists(key)) {
      this.sprite.setTexture(key);
      this.lastTex = key;
    }
  }

  /** Call once per frame (`dt` in seconds) to update smooth elastic scale, sway, lean, and action poses. */
  update(dt: number) {
    if (!this.sprite?.active) return;
    this.clock += dt;

    if (this.defeated) {
      this.sprite.setScale(this.baseScaleX * 1.06, this.baseScaleY * 0.82).setAngle(this.screenSign * -12);
      return;
    }

    const moving = this.state === 'walk' || this.state === 'run';
    const running = this.state === 'run';
    this.moveBlend += ((moving ? 1 : 0) - this.moveBlend) * Math.min(1, dt * (moving ? 14 : 8));
    this.runBlend += ((running ? 1 : 0) - this.runBlend) * Math.min(1, dt * 8);

    const m = this.moveBlend;
    const r = this.runBlend;
    const idle = 1 - m;

    // 1. Organic idle breathing
    const breathe = Math.sin(this.clock * 2.5) * 0.016 * idle;
    let sx = 1 - breathe * 0.55;
    let sy = 1 + breathe;

    // 2. Walk / run squash-and-stretch synced to footfalls
    const phi = this.visualPhase * Math.PI;
    const contact = Math.abs(Math.sin(phi));
    const squash = (0.042 + 0.038 * r) * (contact * 2 - 1) * m;
    sy *= 1 - squash;
    sx *= 1 + squash * 0.75;

    // 3. Smooth horizontal turn squash when flipping screen left <-> right
    if (this.turnSquash < 1) {
      this.turnSquash = Math.min(1, this.turnSquash + dt * 9.5);
      sx *= 0.46 + 0.54 * Math.abs(Math.cos(this.turnSquash * Math.PI));
    }

    // 4. Rhythmic shoulder sway + directional sprint lean
    const sway = Math.sin(phi) * (2.1 + 2.0 * r) * m;
    let targetAng = sway + this.screenSign * (1.2 + 3.1 * r) * m;

    // 5. One-shot combat / interaction overlays (attack, cast, hit, victory)
    if (this.actionState) {
      this.actionT += dt;
      const p = Math.min(1, this.actionT / this.actionDur);
      const wave = Math.sin(p * Math.PI);
      if (this.actionState === 'attack') {
        sx *= 1 + 0.08 * wave;
        sy *= 1 - 0.04 * wave;
        targetAng += this.screenSign * 9 * wave;
      } else if (this.actionState === 'cast') {
        const pulse = Math.sin(p * Math.PI * 2) * 0.04;
        sy *= 1 + 0.07 * wave + pulse;
        sx *= 1 - 0.04 * wave - pulse * 0.5;
      } else if (this.actionState === 'hit') {
        const recoil = Math.sin(p * Math.PI) * (1 - p * 0.4);
        sx *= 1 + 0.09 * recoil;
        sy *= 1 - 0.08 * recoil;
        targetAng -= this.screenSign * 14 * recoil;
      } else if (this.actionState === 'victory') {
        const hop = Math.abs(Math.sin(p * Math.PI * 2));
        sy *= 1 + 0.09 * hop;
        sx *= 1 - 0.05 * hop;
        targetAng += Math.sin(p * Math.PI * 4) * 4;
      }
      if (p >= 1) {
        this.actionState = null;
        if (this.directional && !moving) {
          this.applyTexture(standingKey(this.scene, this.prefix, this.facing));
        }
      }
    }

    this.leanAngle += (targetAng - this.leanAngle) * Math.min(1, dt * 15);
    this.sprite.setScale(this.baseScaleX * sx, this.baseScaleY * sy).setAngle(this.leanAngle);
  }
}

/**
 * Classic MMORPG golden pillar of light, expanding shock ring, rising sparkles, and
 * `LEVEL UP!` banner played on your hero whenever their character level increases.
 */
export function playLevelUpFx(scene: Phaser.Scene, x: number, y: number, newLevel: number) {
  if (!scene.sys.isActive()) return;
  const depth = y + 5;

  // Expanding golden ground ring
  const ring = scene.add.ellipse(x, y, 28, 13).setStrokeStyle(3.5, 0xffe484, 0.95).setFillStyle(0xffd24a, 0.22).setDepth(depth - 3);
  scene.tweens.add({
    targets: ring, scaleX: 3.1, scaleY: 2.8, alpha: 0, duration: 820, ease: 'Cubic.out',
    onComplete: () => ring.destroy(),
  });

  // Vertical golden light beam
  const beam = scene.add.rectangle(x, y - 64, 34, 140, 0xffe999, 0.48)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(depth);
  scene.tweens.add({
    targets: beam, scaleX: { from: 0.35, to: 1.45 }, scaleY: { from: 0.7, to: 1.25 }, alpha: 0,
    duration: 900, ease: 'Quad.out', onComplete: () => beam.destroy(),
  });

  // Rising golden star motes
  for (let i = 0; i < 14; i++) {
    const ox = (Math.random() - 0.5) * 44;
    const oy = (Math.random() - 0.5) * 16;
    const sp = scene.add.circle(x + ox, y + oy - 6, 2 + Math.random() * 2.2, i % 2 ? 0xfff5c0 : 0xffc83a, 0.95)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(depth + 1);
    scene.tweens.add({
      targets: sp, y: sp.y - 65 - Math.random() * 55, x: sp.x + ox * 0.35, alpha: 0, scale: 0.3,
      delay: i * 28, duration: 760 + Math.random() * 340, ease: 'Sine.out',
      onComplete: () => sp.destroy(),
    });
  }

  // Floating carved Cinzel banner
  const txt = scene.add.text(x, y - 102, `✦ LEVEL ${newLevel}! ✦`, {
    fontFamily: 'Cinzel', fontSize: '19px', fontStyle: '900', color: '#fff2b2',
    stroke: '#3a1d04', strokeThickness: 5,
  }).setOrigin(0.5, 1).setDepth(200010).setScale(0.5);
  scene.tweens.add({
    targets: txt, scale: 1.08, duration: 180, ease: 'Back.out',
    onComplete: () => scene.tweens.add({ targets: txt, scale: 1, duration: 100 }),
  });
  scene.tweens.add({
    targets: txt, y: txt.y - 38, alpha: 0, delay: 950, duration: 800, ease: 'Cubic.in',
    onComplete: () => txt.destroy(),
  });
}
