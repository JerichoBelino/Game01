/**
 * Modular Articulated Character Animation Controller (`CharacterAnimator`).
 *
 * Replaces static sliding images with real frame/skeletal locomotion:
 *  - **Backend 1 (Primary for Web): Rive 2D Skeletal Rigging (`backend: 'rive'`)**
 *    Loads a `.riv` file (`apps/client/src/art/heroes/<heroId>.riv`), drives a `Locomotion`
 *    State Machine (`isMoving: boolean`, `speed: number`, `dirIndex: number` 0..4), blends
 *    smoothly across Idle/Walk/Run (`0.1s` mix configured in Rive), and blits each frame into
 *    a live Phaser CanvasTexture. Automatically falls back to Spritesheet if no `.riv` exists.
 *  - **Backend 2 (Default / Prototype): 8-Frame Transparent PNG Spritesheet (`backend: 'spritesheet'`)**
 *    Plays 8-frame `idle`, `walk`, and `run` cycles at 10–12 FPS base for the 5 base directions
 *    (`S`, `SE`, `E`, `NE`, `N`) and mirrors horizontally (`flipX = true`) for `SW`, `W`, `NW`.
 *    If external spritesheet PNGs are not yet placed for a hero, seamlessly bakes 8 articulated
 *    stride frames from the hero's existing painted art so you can test immediately.
 *
 * Also handles:
 *  - Velocity-synced playback (`timeScale` proportional to actual px/s so boots never ice-skate)
 *  - Bottom-center `(0.5, 1.0)` boot anchor & per-frame Y-sorting (`depth = footY`)
 *  - Soft pulsing oval contact shadow directly beneath the boots
 *  - Exact 2-foot-contact frame hooks (`onFootstep`) for SFX + dust puffs
 */
import Phaser from 'phaser';
import type { Dir } from '@wildbond/shared';
import {
  facingFromGridDir,
  facingFromVelocity,
  MOVEMENT_CONFIG,
  type BaseFacing5,
  type FacingInfo,
} from './movement';
import { CYCLE, strideFrame, strideLift } from './stride';

export type AnimatorBackendKind = 'rive' | 'spritesheet';
export type LocomotionState = 'idle' | 'walk' | 'run';
export type OneShotAction = 'attack' | 'cast' | 'hit' | 'victory';

export interface CharacterAnimatorConfig {
  /** Which backend to prefer (`'rive'` tries `.riv` first and falls back to `'spritesheet'`). */
  backend?: AnimatorBackendKind;
  /** Optional hero id used to auto-discover `.riv` or external spritesheet PNGs. */
  heroId?: string;
  /** Optional explicit URL to a Rive `.riv` file. */
  riveUrl?: string;
  /** Optional map of 5 base directional PNG spritesheet URLs (`S`, `SE`, `E`, `NE`, `N`). */
  sheetUrls?: Partial<Record<BaseFacing5, string>>;
  /** Frame width/height of external PNG spritesheets (default 160x240, 8 columns x 3 rows: idle/walk/run). */
  frameWidth?: number;
  frameHeight?: number;
  /** Number of frames per locomotion cycle (default 8). */
  framesPerCycle?: number;
  /** Display scale of the hero sprite. */
  scale?: number;
  /** Callback fired on the two foot-contact frames of each walk/run cycle. */
  onFootstep?: (foot: 'left' | 'right', running: boolean, x: number, y: number, facing: FacingInfo) => void;
}

/** Auto-discovered optional `.riv` files placed in `apps/client/src/art/heroes/*.riv`. */
const RIVE_ASSETS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../art/heroes/*.riv', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)
    .map(([p, url]) => [p.slice(p.lastIndexOf('/') + 1, -4), url]),
);

/**
 * Auto-discovered optional 8-frame PNG spritesheets placed in `apps/client/src/art/sheets/<heroId>-<S|SE|E|NE|N>.png`.
 * Expected sheet layout: 8 columns (frames 0..7) x 3 rows (row 0 = idle, row 1 = walk, row 2 = run), transparent PNG.
 */
const SHEET_ASSETS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../art/sheets/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)
    .map(([p, url]) => [p.slice(p.lastIndexOf('/') + 1, -4), url]),
);

const BASE5_INDEX: Record<BaseFacing5, number> = { S: 0, SE: 1, E: 2, NE: 3, N: 4 };

interface AnimBackend {
  readonly kind: AnimatorBackendKind;
  setAppearance(prefix: string, heroId?: string): void;
  apply(state: LocomotionState, facing: FacingInfo, cycleNorm: number, speedNorm: number, dt: number): void;
  destroy(): void;
}

// ------------------------------------------------------------------ Spritesheet Backend (8-frame PNG + auto-baked fallback)

/**
 * Plays 8-frame spritesheets (`idle` / `walk` / `run`) for 5 base directions (`S, SE, E, NE, N`)
 * and mirrors horizontally (`flipX = true`) for `SW, W, NW`.
 *
 * Resolution order for each frame:
 *  1. External PNG spritesheet (`art/sheets/<heroId>-<S|SE|E|NE|N>.png`, 8 cols x 3 rows)
 *  2. Existing 16-frame articulated painted textures (`${prefix}-${bank}-w1..w16 / r1..r16`) sampled cleanly across 8 frames
 *  3. Standing texture (`${prefix}-${bank}-0`)
 */
class SpritesheetBackend implements AnimBackend {
  readonly kind: AnimatorBackendKind = 'spritesheet';
  private prefix = '';
  private heroId = '';
  private loadedSheets = new Map<string, HTMLImageElement>();
  private loadingSheets = new Set<string>();
  private lastKey = '';
  private framesPerCycle: number;
  private frameW: number;
  private frameH: number;

  constructor(
    private scene: Phaser.Scene,
    private sprite: Phaser.GameObjects.Image,
    cfg: CharacterAnimatorConfig,
  ) {
    this.framesPerCycle = cfg.framesPerCycle ?? 8;
    this.frameW = cfg.frameWidth ?? 160;
    this.frameH = cfg.frameHeight ?? 240;
    if (cfg.sheetUrls && cfg.heroId) {
      for (const [dir, url] of Object.entries(cfg.sheetUrls)) {
        if (url) SHEET_ASSETS[`${cfg.heroId}-${dir}`] = url;
      }
    }
  }

  setAppearance(prefix: string, heroId?: string) {
    this.prefix = prefix;
    this.heroId = heroId ?? '';
    this.lastKey = '';
    if (this.heroId) this.preloadExternalSheets(this.heroId);
  }

  private preloadExternalSheets(heroId: string) {
    for (const base of ['S', 'SE', 'E', 'NE', 'N'] as BaseFacing5[]) {
      const sheetId = `${heroId}-${base}`;
      const url = SHEET_ASSETS[sheetId];
      if (!url || this.loadedSheets.has(sheetId) || this.loadingSheets.has(sheetId)) continue;
      this.loadingSheets.add(sheetId);
      const img = new Image();
      img.onload = () => {
        this.loadingSheets.delete(sheetId);
        this.loadedSheets.set(sheetId, img);
        if (this.scene.sys.isActive()) this.registerSheetFrames(sheetId, img);
      };
      img.onerror = () => { this.loadingSheets.delete(sheetId); };
      img.src = url;
    }
  }

  /** Slices an external 8x3 transparent PNG spritesheet into Phaser textures `${sheetId}-${state}-${0..7}`. */
  private registerSheetFrames(sheetId: string, img: HTMLImageElement) {
    const cols = this.framesPerCycle;
    const rows = img.height >= this.frameH * 3 ? 3 : img.height >= this.frameH * 2 ? 2 : 1;
    const fw = Math.floor(img.width / cols);
    const fh = Math.floor(img.height / rows);
    const states: LocomotionState[] = ['idle', 'walk', 'run'];
    for (let r = 0; r < rows; r++) {
      const st = states[r];
      for (let c = 0; c < cols; c++) {
        const key = `sh-${sheetId}-${st}-${c}`;
        if (this.scene.textures.exists(key)) continue;
        const cv = document.createElement('canvas');
        cv.width = fw;
        cv.height = fh;
        cv.getContext('2d')!.drawImage(img, c * fw, r * fh, fw, fh, 0, 0, fw, fh);
        this.scene.textures.addCanvas(key, cv);
      }
    }
  }

  apply(state: LocomotionState, facing: FacingInfo, cycleNorm: number) {
    if (!this.sprite.active) return;
    const frameIdx = Math.floor((((cycleNorm % 1) + 1) % 1) * this.framesPerCycle);

    // 1. External transparent PNG spritesheet (5 base directions + flipX for SW/W/NW)
    if (this.heroId) {
      const sheetId = `${this.heroId}-${facing.base}`;
      const exactKey = `sh-${sheetId}-${state}-${frameIdx}`;
      const fallbackRow = state === 'run' ? `sh-${sheetId}-walk-${frameIdx}` : `sh-${sheetId}-idle-0`;
      if (this.scene.textures.exists(exactKey)) {
        this.setTex(exactKey, facing.flipX);
        return;
      }
      if (this.scene.textures.exists(fallbackRow)) {
        this.setTex(fallbackRow, facing.flipX);
        return;
      }
    }

    // 2. Fallback: existing articulated 2-bone painted rig textures (mapped cleanly to 5 base views + mirror)
    // Back-facing views (N, NE, NW) use the painted back view (`up`), front-facing views (S, SE, E, SW, W) use `right`,
    // and `flipX` cleanly mirrors for SW, W, NW without duplicating textures!
    const isBack = facing.base === 'N' || facing.base === 'NE';
    const bank = isBack ? 'up' : 'right';
    // Sample the 16-frame articulated cycle cleanly at our 8-frame velocity-synced index
    const strideIdx = Math.floor((frameIdx / this.framesPerCycle) * CYCLE) + 1;
    const key = state === 'idle'
      ? `${this.prefix}-${bank}-0`
      : `${this.prefix}-${bank}-${state === 'run' ? 'r' : 'w'}${strideIdx}`;

    if (this.scene.textures.exists(key)) {
      this.setTex(key, facing.flipX);
      return;
    }
    const standFallback = `${this.prefix}-right-0`;
    if (this.scene.textures.exists(standFallback)) {
      this.setTex(standFallback, facing.flipX);
    }
  }

  private setTex(key: string, flipX: boolean) {
    if (key !== this.lastKey) {
      this.sprite.setTexture(key);
      this.lastKey = key;
    }
    this.sprite.setFlipX(flipX);
  }

  destroy() {
    this.loadedSheets.clear();
    this.loadingSheets.clear();
  }
}

// ------------------------------------------------------------------ Rive 2D Skeletal Rigging Backend (Plug-in)

interface RiveRuntimeInput {
  name: string;
  value: boolean | number;
}
interface RiveRuntimeInstance {
  stateMachineInputs(name: string): RiveRuntimeInput[] | null;
  cleanup(): void;
  resizeDrawingSurfaceToCanvas?(): void;
}

/**
 * Rive 2D Skeletal Rigging backend (`@rive-app/canvas`).
 *
 * When a `.riv` file exists for the hero (`apps/client/src/art/heroes/<heroId>.riv` or `cfg.riveUrl`),
 * this backend dynamically loads `@rive-app/canvas` (if installed), binds the `Locomotion` State Machine
 * (`isMoving`, `speed`, `dirIndex`), renders onto an offscreen canvas synced to a Phaser CanvasTexture,
 * and seamlessly delegates to `SpritesheetBackend` until the `.riv` runtime is ready (or if no `.riv` file exists).
 */
class RiveBackend implements AnimBackend {
  readonly kind: AnimatorBackendKind = 'rive';
  private fallback: SpritesheetBackend;
  private ready = false;
  private riveInst: RiveRuntimeInstance | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private texKey = '';
  private isMovingInput: RiveRuntimeInput | null = null;
  private speedInput: RiveRuntimeInput | null = null;
  private dirInput: RiveRuntimeInput | null = null;
  private explicitUrl?: string;

  constructor(
    private scene: Phaser.Scene,
    private sprite: Phaser.GameObjects.Image,
    cfg: CharacterAnimatorConfig,
  ) {
    this.fallback = new SpritesheetBackend(scene, sprite, cfg);
    this.explicitUrl = cfg.riveUrl;
  }

  setAppearance(prefix: string, heroId?: string) {
    this.fallback.setAppearance(prefix, heroId);
    const url = this.explicitUrl ?? (heroId ? RIVE_ASSETS[heroId] : undefined);
    if (!url) return;
    void this.mountRive(url, heroId ?? prefix);
  }

  private async mountRive(url: string, keySuffix: string) {
    this.disposeRive();
    try {
      // Optional peer dependency: install `@rive-app/canvas` when adding `.riv` skeletal rigs.
      const modName = '@rive-app/canvas';
      const riveMod = await (Function('m', 'return import(m)')(modName) as Promise<{
        Rive: new (opts: Record<string, unknown>) => RiveRuntimeInstance;
      }>);
      if (!this.scene.sys.isActive()) return;

      const cv = document.createElement('canvas');
      cv.width = 160;
      cv.height = 240;
      this.canvas = cv;
      this.texKey = `rive-${keySuffix}`;
      if (this.scene.textures.exists(this.texKey)) this.scene.textures.remove(this.texKey);
      this.scene.textures.addCanvas(this.texKey, cv);

      const inst = new riveMod.Rive({
        src: url,
        canvas: cv,
        autoplay: true,
        stateMachines: 'Locomotion',
        onLoad: () => {
          inst.resizeDrawingSurfaceToCanvas?.();
          const inputs = inst.stateMachineInputs('Locomotion') ?? [];
          this.isMovingInput = inputs.find((i) => i.name === 'isMoving') ?? null;
          this.speedInput = inputs.find((i) => i.name === 'speed') ?? null;
          this.dirInput = inputs.find((i) => i.name === 'dirIndex') ?? null;
          this.ready = true;
        },
      });
      this.riveInst = inst;
    } catch {
      // `@rive-app/canvas` not installed or `.riv` failed to load -> seamlessly stay on SpritesheetBackend.
      this.ready = false;
    }
  }

  apply(state: LocomotionState, facing: FacingInfo, cycleNorm: number, speedNorm: number, _dt: number) {
    if (!this.ready || !this.canvas || !this.texKey || !this.scene.textures.exists(this.texKey)) {
      this.fallback.apply(state, facing, cycleNorm);
      return;
    }
    if (this.isMovingInput) this.isMovingInput.value = state !== 'idle';
    if (this.speedInput) this.speedInput.value = speedNorm;
    if (this.dirInput) this.dirInput.value = BASE5_INDEX[facing.base];

    const tex = this.scene.textures.get(this.texKey) as Phaser.Textures.CanvasTexture;
    tex.refresh();
    if (this.sprite.texture.key !== this.texKey) this.sprite.setTexture(this.texKey);
    this.sprite.setFlipX(facing.flipX);
  }

  private disposeRive() {
    this.ready = false;
    this.riveInst?.cleanup();
    this.riveInst = null;
    this.isMovingInput = this.speedInput = this.dirInput = null;
    this.canvas = null;
  }

  destroy() {
    this.disposeRive();
    this.fallback.destroy();
  }
}

// ------------------------------------------------------------------ Main CharacterAnimator Controller

export class CharacterAnimator {
  readonly sprite: Phaser.GameObjects.Image;
  readonly shadow: Phaser.GameObjects.Ellipse;
  private backend: AnimBackend;
  private cfg: Required<Pick<CharacterAnimatorConfig, 'framesPerCycle' | 'scale'>> & CharacterAnimatorConfig;

  /** Current locomotion state (`idle`, `walk`, `run`). */
  state: LocomotionState = 'idle';
  /** Current 8-direction facing + 5-base mirror info. */
  facing: FacingInfo = facingFromGridDir('down');

  private prevX = 0;
  private prevY = 0;
  private smoothSpeed = 0;
  private idleTimer = 0;
  private cycleNorm = 0;
  private lastContactHalf = -1;
  private clock = 0;
  private action: { kind: OneShotAction; t: number; dur: number } | null = null;
  private mounted = false;
  private mountBobPx = 0;
  private mountMoveBlend = 0;

  get currentFacing(): FacingInfo { return this.facing; }
  get smoothSpeedPx(): number { return this.smoothSpeed; }

  setMounted(mounted: boolean) {
    this.mounted = mounted;
    this.shadow.setVisible(!mounted);
    if (!mounted && this.sprite.active) {
      this.mountBobPx = 0;
      this.mountMoveBlend = 0;
      this.sprite.setOrigin(0.5, 1.0);
    }
  }

  setMountBob(bobPx: number, moveBlend = 0) {
    this.mountBobPx = bobPx;
    this.mountMoveBlend = moveBlend;
  }

  constructor(
    private scene: Phaser.Scene,
    x: number,
    y: number,
    initialTexture: string,
    config: CharacterAnimatorConfig = {},
  ) {
    this.cfg = {
      framesPerCycle: config.framesPerCycle ?? 8,
      scale: config.scale ?? 0.56,
      ...config,
    };

    // Soft oval contact shadow anchored right beneath the hero's boots
    this.shadow = scene.add.ellipse(x, y, 40, 14, 0x0d0704, 0.42).setDepth(y - 1);

    // Anchor locked strictly to bottom-center (0.5, 1.0) at the boots!
    this.sprite = scene.add.image(x, y, initialTexture)
      .setOrigin(0.5, 1.0)
      .setScale(this.cfg.scale)
      .setDepth(y);

    this.prevX = x;
    this.prevY = y;

    const kind = config.backend ?? 'rive';
    this.backend = kind === 'rive'
      ? new RiveBackend(scene, this.sprite, this.cfg)
      : new SpritesheetBackend(scene, this.sprite, this.cfg);
  }

  /** Binds the hero's texture prefix and optional heroId (used to locate `.riv` or PNG spritesheets). */
  setAppearance(prefix: string, heroId?: string) {
    this.backend.setAppearance(prefix, heroId);
    this.backend.apply(this.state, this.facing, this.cycleNorm, 0, 0);
  }

  /** Explicitly turns the hero when standing still (e.g. facing an NPC or blocked tile). */
  setFacingDir(dir: Dir) {
    this.facing = facingFromGridDir(dir);
    if (this.state === 'idle') {
      this.backend.apply('idle', this.facing, this.cycleNorm, 0, 0);
    }
  }

  /** Plays a brief one-shot action overlay (`attack`, `cast`, `hit`, `victory`). */
  playAction(kind: OneShotAction, durationSec = 0.45) {
    this.action = { kind, t: 0, dur: Math.max(0.15, durationSec) };
  }

  /** Teleports position tracking cleanly (after map change or server correction) without spawning fake velocity. */
  snapTo(x: number, y: number) {
    this.sprite.setPosition(x, y).setDepth(y);
    this.shadow.setPosition(x, y).setDepth(y - 1);
    this.prevX = x;
    this.prevY = y;
    this.smoothSpeed = 0;
  }

  /**
   * Call once every frame with `dt` (seconds) and whether the movement controller is actively running.
   * Derives true velocity from `(sprite.x, sprite.y)`, scales playback proportionally to ground speed,
   * pulses the contact shadow, updates Y-sorting depth, and fires `onFootstep` on boot-contact frames.
   */
  update(dt: number, wantsRun = false, explicitDir?: Dir) {
    if (!this.sprite.active) return;
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    this.clock += safeDt;

    // 1. Measure real world-space velocity (px/s) on the 2:1 isometric ground plane
    const vx = (this.sprite.x - this.prevX) / safeDt;
    const vy = (this.sprite.y - this.prevY) / safeDt;
    this.prevX = this.sprite.x;
    this.prevY = this.sprite.y;

    const instSpeed = Math.hypot(vx, vy * 2);
    // Smooth speed slightly to prevent single-frame tween step spikes
    const alpha = 1 - Math.exp(-18 * safeDt);
    this.smoothSpeed += (instSpeed - this.smoothSpeed) * alpha;

    // 2. Velocity deadzone + grace buffer prevents direction/idle jitter
    const movingNow = this.smoothSpeed >= MOVEMENT_CONFIG.velocityDeadzonePx;
    if (movingNow) {
      this.idleTimer = MOVEMENT_CONFIG.idleGraceSec;
      const fromVel = facingFromVelocity(vx, vy);
      if (fromVel) this.facing = fromVel;
      else if (explicitDir) this.facing = facingFromGridDir(explicitDir);
      this.state = wantsRun || this.smoothSpeed >= (MOVEMENT_CONFIG.walkSpeedPx + MOVEMENT_CONFIG.runSpeedPx) * 0.5 ? 'run' : 'walk';
    } else if (this.idleTimer > 0) {
      this.idleTimer = Math.max(0, this.idleTimer - safeDt);
      if (this.idleTimer === 0) {
        this.state = 'idle';
        this.lastContactHalf = -1;
      }
    } else {
      this.state = 'idle';
      this.lastContactHalf = -1;
    }

    // 3. Velocity-synced cycle advancement (boots never ice-skate across the ground)
    const refSpeed = this.state === 'run' ? MOVEMENT_CONFIG.runSpeedPx : MOVEMENT_CONFIG.walkSpeedPx;
    const baseFps = this.state === 'idle' ? 4 : this.state === 'run' ? MOVEMENT_CONFIG.runFps : MOVEMENT_CONFIG.walkFps;
    const timeScale = this.state === 'idle'
      ? 1
      : Math.max(MOVEMENT_CONFIG.minTimeScale, Math.min(MOVEMENT_CONFIG.maxTimeScale, this.smoothSpeed / refSpeed));

    const prevCycle = this.cycleNorm;
    this.cycleNorm = (this.cycleNorm + (safeDt * baseFps * timeScale) / this.cfg.framesPerCycle) % 1;

    // 4. Trigger footstep & dust hooks on the 2 exact boot-contact points of each cycle (0.25 = left, 0.75 = right)
    if (this.mounted) {
      this.state = 'idle';
      this.lastContactHalf = -1;
    } else if (this.state !== 'idle') {
      const contactHalf = this.cycleNorm >= 0.25 && this.cycleNorm < 0.75 ? 0 : (this.cycleNorm >= 0.75 || prevCycle > this.cycleNorm ? 1 : -1);
      if (contactHalf !== -1 && contactHalf !== this.lastContactHalf) {
        this.lastContactHalf = contactHalf;
        this.cfg.onFootstep?.(contactHalf === 0 ? 'left' : 'right', this.state === 'run', this.sprite.x, this.sprite.y, this.facing);
      }
    }

    // 5. Apply active backend frame (Rive skeletal rig OR 8-frame spritesheet)
    const speedNorm = this.mounted ? 0 : Math.min(2, this.smoothSpeed / MOVEMENT_CONFIG.walkSpeedPx);
    this.backend.apply(this.state, this.facing, this.cycleNorm, speedNorm, safeDt);

    // 6. Subtle boot-grounded scale (or seated lift when mounted) + one-shot action overlay
    let sx = 1;
    let sy = 1;
    let ang = 0;
    if (this.mounted) {
      ang += this.facing.signX * 3.5 * this.mountMoveBlend;
    }
    if (this.action) {
      this.action.t += safeDt;
      const p = Math.min(1, this.action.t / this.action.dur);
      const wave = Math.sin(p * Math.PI);
      if (this.action.kind === 'cast') { sy = 1 + 0.05 * wave; sx = 1 - 0.03 * wave; }
      else if (this.action.kind === 'victory') { sy = 1 + 0.07 * Math.abs(Math.sin(p * Math.PI * 2)); }
      else if (this.action.kind === 'attack') { ang = this.facing.signX * 7 * wave; }
      else if (this.action.kind === 'hit') { ang = -this.facing.signX * 10 * wave; }
      if (p >= 1) this.action = null;
    }
    this.sprite.setScale(this.cfg.scale * sx, this.cfg.scale * sy).setAngle(ang);
    if (this.mounted) {
      const dispH = Math.max(1, this.sprite.height * this.cfg.scale);
      this.sprite.setOrigin(0.5, 1.0 + (26 + this.mountBobPx) / dispH);
    } else {
      this.sprite.setOrigin(0.5, 1.0);
    }

    // 7. Grounded Y-sorting depth & pulsing oval contact shadow right beneath the boots
    const footY = this.sprite.y;
    this.sprite.setDepth(footY);
    const lift = this.state === 'idle' ? 0 : Math.abs(Math.sin(this.cycleNorm * Math.PI * 2));
    const shScale = 1 - lift * (this.state === 'run' ? 0.18 : 0.11);
    this.shadow
      .setVisible(!this.mounted)
      .setPosition(this.sprite.x, footY - 1)
      .setScale(shScale, shScale)
      .setAlpha(0.44 - lift * 0.12)
      .setDepth(footY - 1);
  }

  destroy() {
    this.backend.destroy();
    this.shadow.destroy();
  }
}

/**
 * Utility for baking an 8-frame articulated spritesheet canvas from a single painted hero image
 * (useful for previewing or exporting a prototype sheet before final hand-drawn frames arrive).
 */
export function buildPrototypeSpritesheet(im: HTMLImageElement, running = false): HTMLCanvasElement {
  const frames = 8;
  const fw = 160, fh = 240;
  const cv = document.createElement('canvas');
  cv.width = fw * frames;
  cv.height = fh;
  const g = cv.getContext('2d')!;
  for (let i = 0; i < frames; i++) {
    const strideIdx = Math.floor((i / frames) * CYCLE) + 1;
    const lift = strideLift(strideIdx, running);
    g.save();
    g.translate(i * fw, 0);
    g.drawImage(strideFrame(im, strideIdx, running), 0, -Math.round(lift * 2));
    g.restore();
  }
  return cv;
}
