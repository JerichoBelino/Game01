/**
 * Reusable Phaser visual FX controller for Hero Cosmetics:
 *  - Flowing billowing Cloak (depth-sorted behind hero, or draped across back when facing north)
 *  - Weapon & Hero Glow Aura (ground energy ring, radiant weapon spark orb, 5 orbiting motes)
 *  - Luminous Outfit Dye tint multiplier on the hero sprite
 *
 * Used identically by both the local player (`world.ts`) and remote players (`others.ts`).
 */
import Phaser from 'phaser';
import { COSMETICS, type ActiveCosmeticIds, type CosmeticDef } from '@wildbond/shared';

const SPARK_COUNT = 5;

export class HeroCosmeticFx {
  private cloakGfx?: Phaser.GameObjects.Graphics;
  private auraRing?: Phaser.GameObjects.Ellipse;
  private weaponGlow?: Phaser.GameObjects.Arc;
  private sparks: Phaser.GameObjects.Arc[] = [];
  private cloakDef: CosmeticDef | null = null;
  private auraDef: CosmeticDef | null = null;
  private dyeDef: CosmeticDef | null = null;
  private key = '';
  private clock = Math.random() * 10;

  constructor(private scene: Phaser.Scene, private sprite: Phaser.GameObjects.Image) {}

  hasAura(): boolean {
    return !!this.auraDef;
  }

  setCosmetics(ids?: ActiveCosmeticIds | null) {
    const cId = ids?.cloak ?? '';
    const aId = ids?.aura ?? '';
    const dId = ids?.dye ?? '';
    const nextKey = `${cId}|${aId}|${dId}`;
    if (nextKey === this.key) return;
    this.key = nextKey;

    this.cloakDef = cId ? COSMETICS[cId] ?? null : null;
    this.auraDef = aId ? COSMETICS[aId] ?? null : null;
    this.dyeDef = dId ? COSMETICS[dId] ?? null : null;

    // Cloak graphics layer
    if (this.cloakDef && !this.cloakGfx) {
      this.cloakGfx = this.scene.add.graphics();
    } else if (!this.cloakDef && this.cloakGfx) {
      this.cloakGfx.destroy();
      this.cloakGfx = undefined;
    }

    // Aura ring, weapon orb & orbiting spark motes
    this.clearAuraObjs();
    if (this.auraDef) {
      const col = this.auraDef.primary;
      const rim = this.auraDef.glow ?? this.auraDef.trim;
      this.auraRing = this.scene.add.ellipse(this.sprite.x, this.sprite.y + 1, 46, 19, col, 0.14)
        .setStrokeStyle(1.9, rim, 0.72);
      this.weaponGlow = this.scene.add.circle(this.sprite.x, this.sprite.y - 34, 9, rim, 0.55)
        .setBlendMode(Phaser.BlendModes.ADD);
      for (let i = 0; i < SPARK_COUNT; i++) {
        const sparkCol = i % 2 === 0 ? this.auraDef.trim : rim;
        const size = this.auraDef.style === 'celestial' ? 3.2 : 2.6;
        const s = this.scene.add.circle(this.sprite.x, this.sprite.y - 30, size, sparkCol, 0.85)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.sparks.push(s);
      }
    }

    // Outfit dye tint (bright multipliers so painted art remains vivid)
    if (this.sprite.active) {
      if (this.dyeDef?.tint) this.sprite.setTint(this.dyeDef.tint);
      else this.sprite.clearTint();
    }
  }

  private clearAuraObjs() {
    this.auraRing?.destroy();
    this.auraRing = undefined;
    this.weaponGlow?.destroy();
    this.weaponGlow = undefined;
    for (const s of this.sparks) s.destroy();
    this.sparks = [];
  }

  update(
    dt: number,
    x: number,
    y: number,
    depth: number,
    faceSignX: -1 | 1,
    facingBack: boolean,
    moveBlend: number,
    mountLift: number,
    visible = true,
  ) {
    this.clock += dt;

    // ------------------------------------------------------------------ flowing cloak
    if (this.cloakGfx?.active && this.cloakDef) {
      this.cloakGfx.setVisible(visible);
      if (visible) {
        const d = this.cloakDef;
        const g = this.cloakGfx;
        g.clear();

        const sy = y - 50 - mountLift;
        const w1 = Math.sin(this.clock * (4.2 + moveBlend * 6.5)) * (3 + moveBlend * 4);
        const w2 = Math.cos(this.clock * (3.1 + moveBlend * 5.2)) * (2.5 + moveBlend * 3);
        const hemY = sy + 42 + moveBlend * 2;
        const isRoyal = d.style === 'royal';
        const isAstral = d.style === 'astral';
        const isStorm = d.style === 'storm';

        let pts: [number, number][];
        let foldStart: [number, number];
        let foldEnd: [number, number];

        if (facingBack) {
          // Draped symmetrically across the hero's back
          g.setDepth(depth + 0.08);
          const topW = 14;
          const botW = 24 + moveBlend * 4;
          pts = [
            [x - topW, sy],
            [x + topW, sy],
            [x + botW + w1 * 0.65, hemY + w2 * 0.4],
            [x + (isRoyal ? 0 : w1 * 0.4), hemY + (isRoyal ? 7 : 4) - w1 * 0.3],
            [x - botW + w1 * 0.65, hemY - w2 * 0.4],
          ];
          foldStart = [x - 4, sy + 4];
          foldEnd = [x - 8 + w1 * 0.4, hemY - 2];
        } else {
          // Billowing behind the hero's shoulders, trailing opposite facing direction
          g.setDepth(depth - 0.15);
          const trail = -faceSignX * (11 + moveBlend * 16);
          pts = [
            [x - faceSignX * 10, sy + 1],
            [x + faceSignX * 8, sy + 3],
            [x + trail + faceSignX * 10 + w2 * 0.5, hemY - 2 + w1 * 0.3],
            [x + trail - faceSignX * 4 + w1 * 0.8, hemY + (isRoyal ? 7 : 4)],
            [x + trail - faceSignX * 16 + w1 * 0.9, hemY - 3 - w2 * 0.4],
          ];
          foldStart = [x - faceSignX * 3, sy + 4];
          foldEnd = [x + trail * 0.72 + w1 * 0.4, hemY - 4];
        }

        // Shadow outline
        g.fillStyle(0x120a05, 0.52);
        g.beginPath();
        g.moveTo(pts[0][0], pts[0][1] + 2);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1] + 2);
        g.closePath();
        g.fillPath();

        // Main cloak fabric
        g.fillStyle(d.primary, 0.96);
        g.beginPath();
        g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.closePath();
        g.fillPath();

        // Subtle highlight fold
        g.lineStyle(3.2, d.glow ?? d.trim, 0.24);
        g.lineBetween(foldStart[0], foldStart[1], foldEnd[0], foldEnd[1]);

        // Gold/silver trim hem border
        g.lineStyle(2.2, d.trim, 0.95);
        g.beginPath();
        g.moveTo(pts[0][0], pts[0][1]);
        g.lineTo(pts[4][0], pts[4][1]);
        g.lineTo(pts[3][0], pts[3][1]);
        g.lineTo(pts[2][0], pts[2][1]);
        g.strokePath();

        // Animated sparkle studs on Storm / Astral cloaks
        if (isStorm || isAstral) {
          for (let i = 0; i < 3; i++) {
            const tw = 0.35 + 0.65 * Math.abs(Math.sin(this.clock * (2.8 + i) + i * 1.9));
            const frac = 0.35 + i * 0.22;
            const px = Phaser.Math.Linear((pts[0][0] + pts[1][0]) / 2, pts[3][0], frac) + (i - 1) * 7;
            const py = Phaser.Math.Linear(sy, hemY, frac);
            g.fillStyle(isAstral ? 0xfff0b0 : 0xd0f7ff, tw);
            g.fillCircle(px, py, isAstral ? 1.8 : 1.5);
          }
        }
      }
    }

    // ------------------------------------------------------------------ weapon glow & aura
    if (this.auraDef) {
      const style = this.auraDef.style;
      const pulse = 1 + Math.sin(this.clock * 3.4) * 0.1;
      const ringScale = (mountLift > 0 ? 1.38 : 1.0) * pulse;
      if (this.auraRing?.active) {
        this.auraRing
          .setVisible(visible)
          .setPosition(x, y + 1)
          .setScale(ringScale, ringScale)
          .setDepth(depth - 0.25);
      }
      if (this.weaponGlow?.active) {
        const wPulse = 0.85 + Math.sin(this.clock * 5.2) * 0.3;
        const wx = x + faceSignX * (mountLift > 0 ? 16 : 14);
        const wy = y - 34 - mountLift + Math.sin(this.clock * 3.8) * 2.5;
        this.weaponGlow
          .setVisible(visible)
          .setPosition(wx, wy)
          .setScale(wPulse)
          .setAlpha(0.36 + Math.sin(this.clock * 5.2) * 0.16)
          .setDepth(facingBack ? depth - 0.12 : depth + 0.18);
      }

      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i];
        if (!sp.active) continue;
        sp.setVisible(visible);
        if (!visible) continue;

        if (style === 'ember') {
          const cycle = (this.clock * 0.85 + i * 0.2) % 1;
          const ang = this.clock * 2.2 + (i * Math.PI * 2) / SPARK_COUNT;
          const rad = 16 + Math.sin(cycle * Math.PI) * 12;
          sp.setPosition(x + Math.cos(ang) * rad, y - 8 - mountLift - cycle * 66);
          sp.setAlpha(Math.sin(cycle * Math.PI) * 0.92);
          sp.setScale(1.15 - cycle * 0.45);
          sp.setDepth(Math.sin(ang) > 0 ? depth + 0.22 : depth - 0.22);
        } else if (style === 'frost') {
          const ang = this.clock * 2.0 + (i * Math.PI * 2) / SPARK_COUNT;
          const rad = mountLift > 0 ? 32 : 24;
          sp.setPosition(x + Math.cos(ang) * rad, y - 30 - mountLift + Math.sin(ang) * 10);
          sp.setAlpha(0.65 + 0.3 * Math.cos(this.clock * 4 + i));
          sp.setScale(0.95 + 0.25 * Math.sin(this.clock * 3.5 + i));
          sp.setDepth(Math.sin(ang) > 0 ? depth + 0.22 : depth - 0.22);
        } else if (style === 'celestial') {
          const ang = this.clock * 1.85 + (i * Math.PI * 2) / SPARK_COUNT;
          const rad = mountLift > 0 ? 36 : 28;
          const bob = Math.sin(this.clock * 3.2 + i * 1.3) * 8;
          sp.setPosition(x + Math.cos(ang) * rad, y - 40 - mountLift + bob + Math.sin(ang) * 8);
          sp.setAlpha(0.55 + 0.45 * Math.abs(Math.sin(this.clock * 4.5 + i)));
          sp.setScale(0.9 + 0.35 * Math.sin(this.clock * 4 + i));
          sp.setDepth(Math.sin(ang) > 0 ? depth + 0.22 : depth - 0.22);
        } else {
          // sunbeam sparks gently orbiting weapon & torso
          const ang = this.clock * 2.3 + (i * Math.PI * 2) / SPARK_COUNT;
          const rad = mountLift > 0 ? 28 : 22;
          sp.setPosition(x + Math.cos(ang) * rad, y - 32 - mountLift + Math.sin(ang * 1.5) * 12);
          sp.setAlpha(0.6 + 0.35 * Math.sin(this.clock * 4.2 + i));
          sp.setDepth(Math.sin(ang) > 0 ? depth + 0.22 : depth - 0.22);
        }
      }
    }
  }

  destroy() {
    this.cloakGfx?.destroy();
    this.cloakGfx = undefined;
    this.clearAuraObjs();
    if (this.sprite.active) this.sprite.clearTint();
  }
}
