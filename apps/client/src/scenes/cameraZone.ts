/**
 * Frame-Rate-Independent Smooth Isometric Camera + Zone-Border Hysteresis Controller.
 *
 * 1. `SmoothIsoCamera`:
 *    Replaces abrupt camera snapping and frame-rate-dependent lerp with exponential damping
 *    (`1 - Math.exp(-damping * dt)`), gentle velocity look-ahead, clean map-bounds clamping,
 *    and smooth drag-to-look / click-to-recenter support.
 *
 * 2. `ZoneBorderController`:
 *    Prevents rapid zone-banner flickering when walking back and forth near zone boundaries
 *    (e.g. West Meadow <-> North Meadow) by requiring either a short dwell duration (`0.45s`)
 *    or >= 2 tiles of travel inside the new zone before crossfading the area banner.
 */
import Phaser from 'phaser';

export const CAMERA_CONFIG = {
  /** Exponential damping rate (~6.5 gives ~0.10 lerp per frame at 60 FPS, identical across 30-144 Hz). */
  followDamping: 6.5,
  /** Slower glide-back damping after the user manually panned the camera and clicked to recenter. */
  recenterDamping: 4.0,
  /** Subtle camera look-ahead in pixels along the hero's travel direction. */
  lookAheadPx: 18,
  /** Vertical offset above the boots so the hero sits slightly below screen center. */
  offsetY: -22,
} as const;

export class SmoothIsoCamera {
  private manualLook = false;
  private recentering = false;
  private lookX = 0;
  private lookY = 0;
  private prevTargetX = 0;
  private prevTargetY = 0;
  private bounds = { minX: 0, minY: -120, maxX: 1000, maxY: 1000 };

  constructor(private cam: Phaser.Cameras.Scene2D.Camera) {}

  get isLooking() { return this.manualLook; }

  setBounds(minX: number, minY: number, width: number, height: number) {
    this.bounds = { minX, minY, maxX: minX + width, maxY: minY + height };
    this.cam.setBounds(minX, minY, width, height);
  }

  /** Immediately centers on `(x, y)` on map load or teleport (zero initial sweep). */
  snapTo(x: number, y: number) {
    this.manualLook = false;
    this.recentering = false;
    this.lookX = 0;
    this.lookY = 0;
    this.prevTargetX = x;
    this.prevTargetY = y;
    const pos = this.clampedScroll(x, y + CAMERA_CONFIG.offsetY);
    this.cam.scrollX = pos.x;
    this.cam.scrollY = pos.y;
  }

  /** Enters free-look drag mode and pans by screen delta `(dx, dy)`. */
  panBy(dx: number, dy: number) {
    this.manualLook = true;
    this.recentering = false;
    const nextX = this.cam.scrollX - dx / this.cam.zoom;
    const nextY = this.cam.scrollY - dy / this.cam.zoom;
    const maxScrollX = Math.max(this.bounds.minX, this.bounds.maxX - this.cam.width / this.cam.zoom);
    const maxScrollY = Math.max(this.bounds.minY, this.bounds.maxY - this.cam.height / this.cam.zoom);
    this.cam.scrollX = Phaser.Math.Clamp(nextX, this.bounds.minX, maxScrollX);
    this.cam.scrollY = Phaser.Math.Clamp(nextY, this.bounds.minY, maxScrollY);
  }

  /** Smoothly glides back to follow the hero after manual camera panning. */
  recenter() {
    if (!this.manualLook) return;
    this.manualLook = false;
    this.recentering = true;
  }

  /** Frame-rate-independent damped follow update (`dt` in seconds). */
  update(targetX: number, targetY: number, dt: number) {
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    const vx = (targetX - this.prevTargetX) / safeDt;
    const vy = (targetY - this.prevTargetY) / safeDt;
    this.prevTargetX = targetX;
    this.prevTargetY = targetY;

    if (this.manualLook) return;

    const speed = Math.hypot(vx, vy);
    const goalLookX = speed > 20 ? (vx / speed) * CAMERA_CONFIG.lookAheadPx : 0;
    const goalLookY = speed > 20 ? (vy / speed) * (CAMERA_CONFIG.lookAheadPx * 0.5) : 0;
    const lookAlpha = 1 - Math.exp(-4.5 * safeDt);
    this.lookX += (goalLookX - this.lookX) * lookAlpha;
    this.lookY += (goalLookY - this.lookY) * lookAlpha;

    const desired = this.clampedScroll(targetX + this.lookX, targetY + CAMERA_CONFIG.offsetY + this.lookY);
    const damping = this.recentering ? CAMERA_CONFIG.recenterDamping : CAMERA_CONFIG.followDamping;
    const alpha = 1 - Math.exp(-damping * safeDt);

    this.cam.scrollX += (desired.x - this.cam.scrollX) * alpha;
    this.cam.scrollY += (desired.y - this.cam.scrollY) * alpha;

    if (this.recentering && Math.hypot(desired.x - this.cam.scrollX, desired.y - this.cam.scrollY) < 4) {
      this.recentering = false;
    }
  }

  private clampedScroll(worldX: number, worldY: number) {
    const viewW = this.cam.width / this.cam.zoom;
    const viewH = this.cam.height / this.cam.zoom;
    const rawX = worldX - viewW / 2;
    const rawY = worldY - viewH / 2;
    const maxX = Math.max(this.bounds.minX, this.bounds.maxX - viewW);
    const maxY = Math.max(this.bounds.minY, this.bounds.maxY - viewH);
    return {
      x: Phaser.Math.Clamp(rawX, this.bounds.minX, maxX),
      y: Phaser.Math.Clamp(rawY, this.bounds.minY, maxY),
    };
  }
}

// ------------------------------------------------------------------ Zone-Border Hysteresis

export class ZoneBorderController {
  private current = '';
  private pending: { name: string; since: number; steps: number } | null = null;
  private readonly dwellMs: number;
  private readonly minSteps: number;

  constructor(
    private onCommit: (zoneName: string) => void,
    dwellMs = 450,
    minSteps = 2,
  ) {
    this.dwellMs = dwellMs;
    this.minSteps = minSteps;
  }

  /** Sets the initial zone immediately on map load/teleport with no delay. */
  reset(zoneName: string) {
    this.current = zoneName;
    this.pending = null;
    this.onCommit(zoneName);
  }

  /** Reports the zone name for the tile the hero just stepped onto. */
  report(zoneName: string, now = performance.now()) {
    if (!zoneName || zoneName === this.current) {
      this.pending = null;
      return;
    }
    if (this.pending && this.pending.name === zoneName) {
      this.pending.steps++;
      if (this.pending.steps >= this.minSteps || now - this.pending.since >= this.dwellMs) {
        this.commit(zoneName);
      }
      return;
    }
    this.pending = { name: zoneName, since: now, steps: 1 };
  }

  /** Call every frame so standing inside a new zone commits cleanly after `dwellMs`. */
  tick(now = performance.now()) {
    if (this.pending && now - this.pending.since >= this.dwellMs) {
      this.commit(this.pending.name);
    }
  }

  private commit(zoneName: string) {
    this.current = zoneName;
    this.pending = null;
    this.onCommit(zoneName);
  }
}
