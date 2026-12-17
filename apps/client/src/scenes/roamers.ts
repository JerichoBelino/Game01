/**
 * Visible roaming wild monsters patrolling inside each map's habitat zones.
 * Implements idle -> patrol -> aggro -> leash behavior using painted creature textures.
 * Engaging a roamer calls the server-validated `POST /api/world/encounter` route.
 */
import Phaser from 'phaser';
import { SPECIES } from '@wildbond/shared';
import type { MapView } from '../api';
import type { IsoWorld } from '../art/isoWorld';
import { creatureTexture } from './tex';

export interface RoamerHit {
  id: number;
  x: number;
  y: number;
  speciesId: string;
  name: string;
  level: number;
}

interface Roamer {
  id: number;
  zoneChar: string;
  speciesId: string;
  name: string;
  level: number;
  homeX: number;
  homeY: number;
  gx: number;
  gy: number;
  aggressive: boolean;
  state: 'idle' | 'patrol' | 'aggro' | 'leash';
  nextMoveAt: number;
  moving: boolean;
  phase: number;
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  label: Phaser.GameObjects.Text;
  alert: Phaser.GameObjects.Text;
}

const MAX_ROAMERS = 18;
const LABEL_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'Nunito', fontSize: '11px', fontStyle: '800', color: '#fff3d6', stroke: '#1a0f08', strokeThickness: 3.5,
};
const AGGRO_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'Nunito', fontSize: '11px', fontStyle: '800', color: '#ffb580', stroke: '#1a0f08', strokeThickness: 3.5,
};

export class WildRoamers {
  private list: Roamer[] = [];
  private dead = false;
  private graceUntil = 0;
  private nextId = 1;

  constructor(private scene: Phaser.Scene, private iso: IsoWorld, private map: MapView) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.dead = true; this.clear(); });
    void this.populate();
  }

  /** Prevents immediate re-aggro right after leaving or winning a battle. */
  setGrace(ms = 3600) {
    this.graceUntil = this.scene.time.now + ms;
  }

  private clear() {
    for (const r of this.list) {
      r.img.destroy();
      r.shadow.destroy();
      r.label.destroy();
      r.alert.destroy();
    }
    this.list = [];
  }

  private isZoneTile(x: number, y: number, zoneChar?: string): boolean {
    if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return false;
    const ch = this.map.tiles[y][x];
    if (this.map.solid.includes(ch)) return false;
    if (this.map.warps[`${x},${y}`]) return false;
    return zoneChar ? ch === zoneChar : Boolean(this.map.zones[ch]);
  }

  private async populate() {
    const zoneChars = Object.keys(this.map.zones).filter((z) => (this.map.zones[z].species?.length ?? 0) > 0);
    if (!zoneChars.length) return;
    const buckets = new Map<string, { x: number; y: number }[]>();
    for (const zc of zoneChars) buckets.set(zc, []);
    for (let y = 0; y < this.map.height; y++) {
      const row = this.map.tiles[y];
      for (let x = 0; x < this.map.width; x++) {
        const ch = row[x];
        if (buckets.has(ch) && !this.map.solid.includes(ch) && !this.map.warps[`${x},${y}`]) {
          buckets.get(ch)!.push({ x, y });
        }
      }
    }

    const picks: { x: number; y: number; zoneChar: string; speciesId: string; level: number; aggressive: boolean }[] = [];
    const perZone = Math.max(2, Math.floor(MAX_ROAMERS / zoneChars.length));
    for (const zc of zoneChars) {
      const tiles = buckets.get(zc)!;
      const z = this.map.zones[zc];
      const spList = z.species ?? [];
      if (!tiles.length || !spList.length) continue;
      // deterministic-ish spread across the habitat tiles
      const step = Math.max(1, Math.floor(tiles.length / (perZone + 1)));
      for (let i = 0; i < perZone && picks.length < MAX_ROAMERS; i++) {
        const idx = Math.min(tiles.length - 1, Math.floor((i + 0.5) * step + Math.random() * Math.min(4, step)));
        const t = tiles[idx];
        if (picks.some((p) => Math.abs(p.x - t.x) + Math.abs(p.y - t.y) < 3)) continue;
        const speciesId = spList[(i + Math.floor(Math.random() * spList.length)) % spList.length];
        const level = z.minLevel + Math.floor(Math.random() * Math.max(1, z.maxLevel - z.minLevel + 1));
        picks.push({ x: t.x, y: t.y, zoneChar: zc, speciesId, level, aggressive: level >= z.maxLevel && i % 2 === 1 });
      }
    }

    for (const pk of picks) {
      const key = await creatureTexture(this.scene, pk.speciesId, false, 96);
      if (this.dead || !this.scene.sys.isActive()) return;
      const pos = this.iso.center(pk.x, pk.y);
      const spName = SPECIES[pk.speciesId]?.name ?? pk.speciesId;
      const shadow = this.scene.add.ellipse(pos.x, pos.y + 4, 34, 13, 0x000000, 0.3).setDepth(pos.y - 2);
      const img = this.scene.add.image(pos.x, pos.y + 5, key)
        .setOrigin(0.5, 0.88).setScale(0.62).setDepth(pos.y).setFlipX(Math.random() > 0.5);
      const label = this.scene.add.text(pos.x, pos.y - 52, `${spName} Lv.${pk.level}`, pk.aggressive ? AGGRO_STYLE : LABEL_STYLE)
        .setOrigin(0.5, 1).setDepth(198_500);
      const alert = this.scene.add.text(pos.x, pos.y - 68, '!', {
        fontFamily: 'Cinzel', fontSize: '18px', fontStyle: '900', color: '#ff6a45', stroke: '#1a0f08', strokeThickness: 4,
      }).setOrigin(0.5, 1).setDepth(198_501).setVisible(false);

      this.list.push({
        id: this.nextId++,
        zoneChar: pk.zoneChar,
        speciesId: pk.speciesId,
        name: spName,
        level: pk.level,
        homeX: pk.x,
        homeY: pk.y,
        gx: pk.x,
        gy: pk.y,
        aggressive: pk.aggressive,
        state: 'idle',
        nextMoveAt: this.scene.time.now + 1200 + Math.random() * 2400,
        moving: false,
        phase: Math.random() * Math.PI * 2,
        img,
        shadow,
        label,
        alert,
      });
    }
  }

  /** Hit-tests a world tap against visible roaming wild creatures. */
  pickAt(wx: number, wy: number): RoamerHit | null {
    let best: { r: Roamer; dist: number } | null = null;
    for (const r of this.list) {
      if (!r.img.active || !r.img.visible) continue;
      const dx = Math.abs(wx - r.img.x);
      if (dx < 32 && wy < r.img.y + 14 && wy > r.img.y - 66) {
        if (!best || dx < best.dist) best = { r, dist: dx };
      }
    }
    return best ? { id: best.r.id, x: best.r.gx, y: best.r.gy, speciesId: best.r.speciesId, name: best.r.name, level: best.r.level } : null;
  }

  /** Hides an engaged roamer and respawns it back at its habitat home after 12 seconds. */
  consume(id: number) {
    const r = this.list.find((x) => x.id === id);
    if (!r) return;
    r.img.setVisible(false);
    r.shadow.setVisible(false);
    r.label.setVisible(false);
    r.alert.setVisible(false);
    this.scene.time.delayedCall(12_000, () => {
      if (this.dead || !r.img.active) return;
      r.gx = r.homeX;
      r.gy = r.homeY;
      const p = this.iso.center(r.gx, r.gy);
      r.img.setPosition(p.x, p.y + 5).setDepth(p.y).setVisible(true);
      r.shadow.setPosition(p.x, p.y + 4).setDepth(p.y - 2).setVisible(true);
      r.label.setPosition(p.x, p.y - 52).setVisible(true);
      r.alert.setVisible(false);
      r.state = 'idle';
      r.moving = false;
      r.nextMoveAt = this.scene.time.now + 1800;
    });
  }

  /** Updates idle breathing, patrol/aggro/leash AI, and returns a roamer if the hero walked right onto it. */
  update(now: number, dt: number, heroX: number, heroY: number, busy: boolean): RoamerHit | null {
    let touched: RoamerHit | null = null;
    const canEngage = !busy && now >= this.graceUntil;

    for (const r of this.list) {
      if (!r.img.active || !r.img.visible) continue;
      r.phase += dt * (r.state === 'aggro' ? 5.2 : 2.6);
      const bob = Math.sin(r.phase) * 0.032;
      if (!r.moving) {
        r.img.setScale(0.62 * (1 - bob * 0.6), 0.62 * (1 + bob));
      }
      r.shadow.setPosition(r.img.x, r.img.y - 1).setDepth(r.img.depth - 2);
      r.label.setPosition(r.img.x, r.img.y - 55);
      r.alert.setPosition(r.img.x, r.img.y - 71);

      const distHero = Math.max(Math.abs(r.gx - heroX), Math.abs(r.gy - heroY));
      if (canEngage && distHero === 0 && !touched) {
        touched = { id: r.id, x: r.gx, y: r.gy, speciesId: r.speciesId, name: r.name, level: r.level };
        continue;
      }

      if (r.moving || now < r.nextMoveAt) continue;

      const distHome = Math.max(Math.abs(r.gx - r.homeX), Math.abs(r.gy - r.homeY));
      let nextX = r.gx, nextY = r.gy;

      if (r.aggressive && canEngage && distHero <= 2 && distHome <= 4) {
        r.state = 'aggro';
        r.alert.setVisible(true);
        const sx = Math.sign(heroX - r.gx), sy = Math.sign(heroY - r.gy);
        if (sx && this.isZoneTile(r.gx + sx, r.gy)) nextX += sx;
        else if (sy && this.isZoneTile(r.gx, r.gy + sy)) nextY += sy;
      } else if (distHome > 4) {
        r.state = 'leash';
        r.alert.setVisible(false);
        const sx = Math.sign(r.homeX - r.gx), sy = Math.sign(r.homeY - r.gy);
        if (sx && this.isZoneTile(r.gx + sx, r.gy, r.zoneChar)) nextX += sx;
        else if (sy && this.isZoneTile(r.gx, r.gy + sy, r.zoneChar)) nextY += sy;
      } else {
        r.state = 'patrol';
        r.alert.setVisible(false);
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
        const tx = r.gx + dx, ty = r.gy + dy;
        if (Math.max(Math.abs(tx - r.homeX), Math.abs(ty - r.homeY)) <= 4 && this.isZoneTile(tx, ty, r.zoneChar)) {
          nextX = tx; nextY = ty;
        }
      }

      if (nextX === r.gx && nextY === r.gy) {
        r.state = 'idle';
        r.nextMoveAt = now + 1500 + Math.random() * 2000;
        continue;
      }

      const to = this.iso.center(nextX, nextY);
      const fromX = r.img.x;
      if (to.x !== fromX) r.img.setFlipX(to.x > fromX);
      r.gx = nextX;
      r.gy = nextY;
      r.moving = true;
      const dur = r.state === 'aggro' ? 320 : 460;
      const startY = r.img.y;
      const targetY = to.y + 5;
      this.scene.tweens.add({
        targets: r.img,
        x: to.x,
        duration: dur,
        ease: 'Sine.inOut',
        onUpdate: (tw) => {
          if (!r.img.active) return;
          const p = tw.progress;
          const hop = Math.sin(p * Math.PI) * 10;
          const groundY = startY + (targetY - startY) * p;
          r.img.setY(groundY - hop).setDepth(groundY);
        },
        onComplete: () => {
          if (!r.img.active) return;
          r.img.setY(targetY).setDepth(targetY);
          r.moving = false;
          r.nextMoveAt = now + (r.state === 'aggro' ? 700 : 1800 + Math.random() * 2200);
        },
      });
    }
    return touched;
  }
}
