/**
 * 8-Directional 2:1 Isometric Movement & Facing Controller.
 *
 * - Normalizes travel speed across the 2:1 isometric ground plane so cardinal and diagonal
 *   steps cover ground at a uniform pixel-per-second pace (no sluggish or overly fast diagonals).
 * - Computes 8-way compass facing from screen velocity via `Math.atan2(vy, vx)`.
 * - Maps all 8 compass directions to 5 base directional art sets (`S`, `SE`, `E`, `NE`, `N`)
 *   and sets `flipX = true` for `SW`, `W`, and `NW`.
 * - Applies a velocity deadzone + brief settle buffer to prevent idle/facing jitter.
 */
import type { Dir } from '@wildbond/shared';

/** All 8 screen-space compass directions on a 2:1 isometric ground plane. */
export type Compass8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

/** Only 5 base directional art sets are required; SW/W/NW mirror SE/E/NE horizontally. */
export type BaseFacing5 = 'S' | 'SE' | 'E' | 'NE' | 'N';

export interface FacingInfo {
  compass: Compass8;
  base: BaseFacing5;
  flipX: boolean;
  /** Screen horizontal sign (-1 facing left, +1 facing right). */
  signX: -1 | 1;
}

/** Tunable locomotion constants (edit here to adjust movement feel globally). */
export const MOVEMENT_CONFIG = {
  /** Base walk speed in isometric world pixels per second. */
  walkSpeedPx: 175,
  /** Base run speed in isometric world pixels per second. */
  runSpeedPx: 255,
  /** Minimum world velocity (px/s) below which velocity is treated as idle (prevents jitter). */
  velocityDeadzonePx: 14,
  /** Grace time (seconds) before dropping from Moving -> Idle between chained tile steps. */
  idleGraceSec: 0.11,
  /** Base spritesheet playback FPS at reference walk speed. */
  walkFps: 10,
  /** Base spritesheet playback FPS at reference run speed. */
  runFps: 12,
  /** Minimum & maximum playback timeScale clamp to prevent frozen or frantic legs. */
  minTimeScale: 0.55,
  maxTimeScale: 1.85,
} as const;

const COMPASS_TO_BASE: Record<Compass8, { base: BaseFacing5; flipX: boolean; signX: -1 | 1 }> = {
  S:  { base: 'S',  flipX: false, signX: 1 },
  SE: { base: 'SE', flipX: false, signX: 1 },
  E:  { base: 'E',  flipX: false, signX: 1 },
  NE: { base: 'NE', flipX: false, signX: 1 },
  N:  { base: 'N',  flipX: false, signX: 1 },
  NW: { base: 'NE', flipX: true,  signX: -1 },
  W:  { base: 'E',  flipX: true,  signX: -1 },
  SW: { base: 'SE', flipX: true,  signX: -1 },
};

/**
 * Maps a Wildbond grid `Dir` to its true 2:1 isometric screen compass direction.
 * On this isometric projection (`screenX = (gx - gy) * TW/2`, `screenY = (gx + gy) * TW/4`):
 *  - `up` (0, -1) -> screen NE
 *  - `up_right` (+1, -1) -> screen E
 *  - `right` (+1, 0) -> screen SE
 *  - `down_right` (+1, +1) -> screen S
 *  - `down` (0, +1) -> screen SW
 *  - `down_left` (-1, +1) -> screen W
 *  - `left` (-1, 0) -> screen NW
 *  - `up_left` (-1, -1) -> screen N
 */
export function compassFromGridDir(dir: Dir): Compass8 {
  switch (dir) {
    case 'up':         return 'NE';
    case 'up_right':   return 'E';
    case 'right':      return 'SE';
    case 'down_right': return 'S';
    case 'down':       return 'SW';
    case 'down_left':  return 'W';
    case 'left':       return 'NW';
    case 'up_left':    return 'N';
  }
}

/**
 * Computes clean 8-directional facing from screen-space velocity `(vx, vy)` via `Math.atan2(vy, vx)`.
 * Returns `null` if velocity is inside the deadzone so tiny adjustments never jitter facing.
 */
export function facingFromVelocity(vx: number, vy: number, deadzone = MOVEMENT_CONFIG.velocityDeadzonePx): FacingInfo | null {
  const speed = Math.hypot(vx, vy);
  if (speed < deadzone) return null;
  // Normalize angle to [0, 360) where 0° = East (+X), 90° = South (+Y), 180° = West (-X), 270° = North (-Y)
  const deg = ((Math.atan2(vy, vx) * 180) / Math.PI + 360) % 360;
  const sector = Math.round(deg / 45) % 8;
  const order: Compass8[] = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  return facingInfo(order[sector]);
}

export function facingInfo(compass: Compass8): FacingInfo {
  const m = COMPASS_TO_BASE[compass];
  return { compass, base: m.base, flipX: m.flipX, signX: m.signX };
}

export function facingFromGridDir(dir: Dir): FacingInfo {
  return facingInfo(compassFromGridDir(dir));
}

/**
 * Computes the exact duration (ms) for a step between two isometric screen points so movement
 * maintains a consistent ground-plane speed regardless of cardinal vs. 2:1 diagonal orientation.
 */
export function isoStepDurationMs(fromX: number, fromY: number, toX: number, toY: number, running: boolean): number {
  const dx = toX - fromX;
  const dy = toY - fromY;
  // Scale Y by 2 to measure true 2:1 isometric ground-plane distance
  const groundDist = Math.hypot(dx, dy * 2);
  const speed = running ? MOVEMENT_CONFIG.runSpeedPx : MOVEMENT_CONFIG.walkSpeedPx;
  return Math.max(95, Math.round((groundDist / speed) * 1000));
}

/**
 * Normalizes raw 2D directional input onto a 2:1 isometric ground plane so diagonal travel
 * never moves √2× faster than orthogonal travel.
 */
export function normalizeIsoVelocity(ix: number, iy: number, speed: number): { vx: number; vy: number } {
  if (!ix && !iy) return { vx: 0, vy: 0 };
  const len = Math.hypot(ix, iy);
  const nx = ix / len;
  const ny = iy / len;
  // Project unit circle onto 2:1 isometric diamond plane
  return { vx: nx * speed, vy: ny * speed * 0.5 };
}
