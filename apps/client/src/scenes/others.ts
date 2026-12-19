/** Other tamers on the current map, drawn from the server's presence feed. They never collide with you. */
import Phaser from 'phaser';
import { dirFromDelta, isDiagonalDir, MOUNTS, type Dir } from '@wildbond/shared';
import type { IsoWorld } from '../art/isoWorld';
import { playerChibi } from '../art/chibi';
import { net, type Presence } from '../net';
import { ActorAnimator } from './animManager';
import { HeroCosmeticFx } from './heroCosmetics';
import { CHIBI_ORIGIN_Y, CHIBI_SCALE, chibiTextures, creatureTexture, dirScreenSign, standingKey } from './tex';

interface Waypoint { x: number; y: number; dir: Dir }
interface Sprite {
  p: Presence;
  gx: number;
  gy: number;
  img: Phaser.GameObjects.Image;
  anim: ActorAnimator;
  cosmetics: HeroCosmeticFx;
  mountSprite?: Phaser.GameObjects.Image;
  mountShadow?: Phaser.GameObjects.Ellipse;
  mountAura?: Phaser.GameObjects.Ellipse;
  mountSpecies: string | null;
  mountLoading: boolean;
  mountPhase: number;
  mountMoveBlend: number;
  mountFaceSign: -1 | 1;
  mountBaseScale: number;
  name: Phaser.GameObjects.Text;
  title: Phaser.GameObjects.Text;
  fight: Phaser.GameObjects.Text;
  prefix: string;
  phase: number;
  streak: number;
  stepping: boolean;
  queue: Waypoint[];
  idle?: number;
}
const style = (color: string, size = 13): Phaser.Types.GameObjects.Text.TextStyle =>
  ({ fontFamily: 'Nunito', fontSize: `${size}px`, fontStyle: '800', color, stroke: '#140b05', strokeThickness: 4 });

function lookPrefix(p: Presence) {
  const key = JSON.stringify([p.appearance, p.classId]);
  let hsh = 0;
  for (const ch of key) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
  return `op${(hsh >>> 0).toString(36)}`;
}

export class OtherPlayers {
  private sprites = new Map<string, Sprite>();
  private loading = new Set<string>();
  private dead = false;
  private selectedId: string | null = null;
  private selectRing?: Phaser.GameObjects.Ellipse;

  constructor(private scene: Phaser.Scene, private iso: IsoWorld, private mapId: string) {
    this.selectRing = scene.add.ellipse(0, 0, 42, 18, 0x7ae8ff, 0.18).setStrokeStyle(2, 0x9fe8ff, 0.9).setDepth(0).setVisible(false);
    scene.tweens.add({ targets: this.selectRing, scaleX: 1.12, scaleY: 1.12, duration: 750, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const off = net.on('players', () => this.sync());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.dead = true; off(); this.sprites.clear(); });
    this.sync();
  }

  get count() { return this.sprites.size; }

  setSelected(id: string | null) {
    this.selectedId = id;
    if (!id) this.selectRing?.setVisible(false);
  }

  /** Hit-tests a world click against visible remote tamer figures (nearest sprite wins). */
  pickAt(wx: number, wy: number): Presence | null {
    let best: { p: Presence; dist: number } | null = null;
    for (const s of this.sprites.values()) {
      if (!s.img.active) continue;
      const dx = Math.abs(wx - s.img.x);
      if (dx < 30 && wy < s.img.y + 14 && wy > s.img.y - 110) {
        if (!best || dx < best.dist) best = { p: s.p, dist: dx };
      }
    }
    return best?.p ?? null;
  }

  private sync() {
    if (this.dead) return;
    const here = [...net.others.values()].filter((p) => p.mapId === this.mapId);
    const ids = new Set(here.map((p) => p.id));
    for (const [id, s] of this.sprites) if (!ids.has(id)) { this.remove(s); this.sprites.delete(id); }
    for (const p of here) {
      const s = this.sprites.get(p.id);
      if (s) this.update(s, p);
      else void this.add(p);
    }
  }

  private async add(p: Presence) {
    if (this.loading.has(p.id)) return;
    this.loading.add(p.id);
    const prefix = lookPrefix(p);
    await chibiTextures(this.scene, prefix, playerChibi(p.appearance, p.classId));
    this.loading.delete(p.id);
    const latest = net.others.get(p.id);
    if (this.dead || !latest || latest.mapId !== this.mapId || this.sprites.has(p.id)) return;
    const at = this.iso.center(latest.x, latest.y);
    const facing = (latest.facing as Dir) || 'down';
    const img = this.scene.add.image(at.x, at.y + 2, standingKey(this.scene, prefix, facing))
      .setOrigin(0.5, CHIBI_ORIGIN_Y).setScale(CHIBI_SCALE).setDepth(at.y).setAlpha(0);
    this.scene.tweens.add({ targets: img, alpha: 1, duration: 250 });
    const anim = new ActorAnimator(this.scene, img, prefix, CHIBI_SCALE, CHIBI_SCALE, true, Math.random() * 6);
    anim.setFacing(facing);
    const cosmetics = new HeroCosmeticFx(this.scene, img);
    cosmetics.setCosmetics(latest.cosmetics);
    const s: Sprite = {
      p: latest, gx: latest.x, gy: latest.y, img, anim, cosmetics,
      mountSpecies: null, mountLoading: false, mountPhase: Math.random() * 6, mountMoveBlend: 0,
      mountFaceSign: dirScreenSign(facing), mountBaseScale: 1,
      prefix, phase: 0, streak: 0, stepping: false, queue: [],
      name: this.scene.add.text(0, 0, '', style('#9fd7ff')).setOrigin(0.5, 1).setDepth(199_000),
      title: this.scene.add.text(0, 0, '', style('#ffd23f', 11)).setOrigin(0.5, 1).setDepth(199_000),
      fight: this.scene.add.text(0, 0, '⚔', { fontSize: '18px' }).setOrigin(0.5, 1).setDepth(199_001),
    };
    this.sprites.set(p.id, s);
    this.syncRemoteMount(s, latest);
    this.labels(s);
  }

  private labels(s: Sprite) {
    s.name.setText(`${s.p.name}  Lv.${s.p.level}`);
    s.title.setText(s.p.guild ? `‹${s.p.guild}›${s.p.title ? `  « ${s.p.title} »` : ''}` : s.p.title ? `« ${s.p.title} »` : '');
    s.fight.setVisible(s.p.battle);
    s.img.setAlpha(s.p.battle ? 0.6 : 1);
  }

  private update(s: Sprite, p: Presence) {
    s.p = p;
    const facing = (p.facing as Dir) || 'down';
    const prefix = lookPrefix(p);
    if (prefix !== s.prefix) {
      void chibiTextures(this.scene, prefix, playerChibi(p.appearance, p.classId)).then(() => {
        s.prefix = prefix;
        s.anim.setPrefix(prefix);
      });
    }
    this.labels(s);
    s.cosmetics.setCosmetics(p.cosmetics);
    this.syncRemoteMount(s, p);
    const tailX = s.queue.length ? s.queue[s.queue.length - 1].x : s.gx;
    const tailY = s.queue.length ? s.queue[s.queue.length - 1].y : s.gy;
    if (tailX === p.x && tailY === p.y) {
      if (!s.stepping) s.anim.setFacing(facing);
      return;
    }
    const dx = p.x - tailX, dy = p.y - tailY;
    const far = Math.max(Math.abs(dx), Math.abs(dy)) > 2 || s.queue.length >= 5;
    if (far) {
      this.scene.tweens.killTweensOf(s.img);
      s.queue = [];
      s.stepping = false;
      s.streak = 0;
      s.gx = p.x; s.gy = p.y;
      const to = this.iso.center(p.x, p.y);
      s.img.setPosition(to.x, to.y + 2).setDepth(to.y);
      s.anim.setMovement(false, false, facing, 0);
      return;
    }
    const dir = dirFromDelta(dx, dy) ?? facing;
    s.queue.push({ x: p.x, y: p.y, dir });
    if (!s.stepping) this.pumpNext(s);
  }

  /** Smoothly drains a remote player's waypoint queue so rapid network updates interpolate without snapping. */
  private pumpNext(s: Sprite) {
    const wp = s.queue.shift();
    if (!wp || !s.img.active) { s.stepping = false; return; }
    clearTimeout(s.idle);
    s.stepping = true;
    s.gx = wp.x; s.gy = wp.y;
    const to = this.iso.center(wp.x, wp.y);
    const run = s.streak >= 2 || s.queue.length >= 1;
    s.streak++;
    const distScale = isDiagonalDir(wp.dir) ? 1.28 : 1;
    const dur = Math.round((s.queue.length >= 2 ? 120 : run ? 142 : 195) * distScale);
    const start = s.phase;
    this.scene.tweens.add({
      targets: s.img, x: to.x, y: to.y + 2, duration: dur,
      onUpdate: (tw) => {
        const ph = start + tw.progress * distScale;
        s.img.setDepth(s.img.y - 1);
        s.anim.setMovement(true, run, wp.dir, ph);
      },
      onComplete: () => {
        s.phase = start + distScale;
        if (s.queue.length) {
          this.pumpNext(s);
          return;
        }
        s.stepping = false;
        s.idle = window.setTimeout(() => {
          if (s.img.active && !s.stepping) {
            s.phase = 0;
            s.streak = 0;
            s.anim.setMovement(false, false, (s.p.facing as Dir) || wp.dir, 0);
          }
        }, 200);
      },
    });
  }

  private syncRemoteMount(s: Sprite, p: Presence) {
    const def = this.mapId === 'tavern_hall' ? null : (p.mountId ? MOUNTS[p.mountId] ?? null : null);
    if (!def) {
      s.mountSprite?.destroy();
      s.mountShadow?.destroy();
      s.mountAura?.destroy();
      s.mountSprite = undefined;
      s.mountShadow = undefined;
      s.mountAura = undefined;
      s.mountSpecies = null;
      s.img.setOrigin(0.5, CHIBI_ORIGIN_Y);
      return;
    }
    if (s.mountSpecies === def.speciesId && s.mountSprite?.active) return;
    s.mountSpecies = def.speciesId;
    if (s.mountLoading) return;
    s.mountLoading = true;
    const sp = def.speciesId;
    void creatureTexture(this.scene, sp, true, 200).then((key) => {
      s.mountLoading = false;
      if (this.dead || s.mountSpecies !== sp || !s.img.active) return;
      s.mountSprite?.destroy();
      s.mountShadow?.destroy();
      s.mountAura?.destroy();
      s.mountShadow = this.scene.add.ellipse(s.img.x, s.img.y + 8, 76, 26, 0x000000, 0.34).setDepth(s.img.depth - 0.9);
      s.mountAura = this.scene.add.ellipse(s.img.x, s.img.y + 8, 84, 30, 0xffe48a, 0.13).setStrokeStyle(1.6, 0xffe9a6, 0.45).setDepth(s.img.depth - 0.85);
      s.mountSprite = this.scene.add.image(s.img.x, s.img.y + 10, key).setOrigin(0.5, 0.86).setDisplaySize(118, 118).setDepth(s.img.depth - 0.5);
      s.mountBaseScale = s.mountSprite.scaleX;
    }).catch(() => { s.mountLoading = false; });
  }

  private remove(s: Sprite) {
    clearTimeout(s.idle);
    s.cosmetics.destroy();
    s.mountSprite?.destroy();
    s.mountShadow?.destroy();
    s.mountAura?.destroy();
    for (const o of [s.name, s.title, s.fight]) o.destroy();
    this.scene.tweens.add({ targets: s.img, alpha: 0, duration: 200, onComplete: () => s.img.destroy() });
  }

  /** Keeps labels over heads and updates remote players' ActorAnimators, mounts & cosmetics every frame. */
  place(dt = 0.016) {
    let ringTarget: Sprite | undefined;
    for (const s of this.sprites.values()) {
      s.anim.update(dt);
      const facing = s.anim.facing || (s.p.facing as Dir) || 'down';
      const faceSignX = dirScreenSign(facing);
      const facingBack = facing === 'up' || facing === 'up_left' || facing === 'up_right';
      let mountLift = 0;

      if (s.mountSprite?.active) {
        const targetMove = s.stepping ? 1 : 0;
        s.mountMoveBlend += (targetMove - s.mountMoveBlend) * (1 - Math.exp(-10 * dt));
        s.mountPhase += dt * (2.6 + s.mountMoveBlend * 9.6);
        if (facing !== 'up' && facing !== 'down') s.mountFaceSign = faceSignX;

        const wave = Math.sin(s.mountPhase);
        const gallopLift = s.mountMoveBlend * ((wave * 0.5 + 0.5) * 7.5) + (1 - s.mountMoveBlend) * (wave * 1.4);
        const stretch = Math.cos(s.mountPhase) * 0.075 * s.mountMoveBlend;
        const pitch = s.mountFaceSign * Math.cos(s.mountPhase + 0.35) * 5.5 * s.mountMoveBlend;
        const sx = s.mountBaseScale * (1 + stretch);
        const sy = s.mountBaseScale * (1 - stretch * 0.85);
        mountLift = 26 + gallopLift * 0.72;

        const dispH = Math.max(1, s.img.height * CHIBI_SCALE);
        s.img.setOrigin(0.5, CHIBI_ORIGIN_Y + mountLift / dispH);

        const alpha = s.p.battle ? 0.6 : 1;
        s.mountSprite
          .setPosition(s.img.x + s.mountFaceSign * 5, s.img.y + 10 - gallopLift)
          .setFlipX(s.mountFaceSign > 0)
          .setScale(sx, sy)
          .setAngle(pitch)
          .setAlpha(alpha)
          .setDepth(s.img.depth - 0.5);
        const shScale = 1 - (gallopLift / 38);
        s.mountShadow
          ?.setPosition(s.img.x + s.mountFaceSign * 3, s.img.y + 8)
          .setScale(shScale, shScale)
          .setAlpha((0.36 - (gallopLift / 50)) * alpha)
          .setDepth(s.img.depth - 0.9);
        s.mountAura
          ?.setPosition(s.img.x + s.mountFaceSign * 3, s.img.y + 8)
          .setScale(1 + s.mountMoveBlend * 0.06, 1 + s.mountMoveBlend * 0.06)
          .setAlpha(alpha)
          .setDepth(s.img.depth - 0.85);
      } else {
        s.mountMoveBlend = 0;
      }

      const cosMoveBlend = s.mountSprite?.active ? s.mountMoveBlend : (s.stepping ? 1 : 0);
      s.cosmetics.update(dt, s.img.x, s.img.y, s.img.depth, faceSignX, facingBack, cosMoveBlend, mountLift, s.img.visible && !s.p.battle);

      const labelLift = s.mountSprite?.active ? 26 : 0;
      s.name.setPosition(s.img.x, s.img.y - 90 - labelLift);
      s.title.setPosition(s.img.x, s.img.y - 106 - labelLift);
      s.fight.setPosition(s.img.x, s.img.y - (s.title.text ? 122 : 106) - labelLift);
      if (this.selectedId && s.p.id === this.selectedId) ringTarget = s;
    }
    if (this.selectRing?.active) {
      if (ringTarget) {
        this.selectRing.setPosition(ringTarget.img.x, ringTarget.img.y + 1).setDepth(ringTarget.img.depth - 0.5).setVisible(true);
      } else {
        this.selectRing.setVisible(false);
      }
    }
  }
}
