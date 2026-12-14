/** Other tamers on the current map, drawn from the server's presence feed. They never collide with you. */
import Phaser from 'phaser';
import type { IsoWorld } from '../art/isoWorld';
import { playerChibi } from '../art/chibi';
import { net, type Presence } from '../net';
import { CHIBI_ORIGIN_Y, CHIBI_SCALE, chibiTextures, strideKey } from './tex';

interface Sprite { p: Presence; img: Phaser.GameObjects.Image; name: Phaser.GameObjects.Text; title: Phaser.GameObjects.Text; fight: Phaser.GameObjects.Text; prefix: string; phase?: number; visualPhase: number; walking: boolean; blend: number; lean: number; clock: number; idle?: number }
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

  constructor(private scene: Phaser.Scene, private iso: IsoWorld, private mapId: string) {
    const off = net.on('players', () => this.sync());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.dead = true; off(); this.sprites.clear(); });
    this.sync();
  }

  get count() { return this.sprites.size; }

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
    const img = this.scene.add.image(at.x, at.y + 2, `${prefix}-${latest.facing}-0`).setOrigin(0.5, CHIBI_ORIGIN_Y).setScale(CHIBI_SCALE).setDepth(at.y).setAlpha(0);
    this.scene.tweens.add({ targets: img, alpha: 1, duration: 250 });
    const s: Sprite = {
      p: latest, img, prefix, visualPhase: 0, walking: false, blend: 0, lean: 0, clock: Math.random() * 6,
      name: this.scene.add.text(0, 0, '', style('#9fd7ff')).setOrigin(0.5, 1).setDepth(199_000),
      title: this.scene.add.text(0, 0, '', style('#ffd23f', 11)).setOrigin(0.5, 1).setDepth(199_000),
      fight: this.scene.add.text(0, 0, '⚔', { fontSize: '18px' }).setOrigin(0.5, 1).setDepth(199_001),
    };
    this.sprites.set(p.id, s);
    this.labels(s);
  }

  private labels(s: Sprite) {
    s.name.setText(`${s.p.name}  Lv.${s.p.level}`);
    s.title.setText(s.p.guild ? `‹${s.p.guild}›${s.p.title ? `  « ${s.p.title} »` : ''}` : s.p.title ? `« ${s.p.title} »` : '');
    s.fight.setVisible(s.p.battle);
    s.img.setAlpha(s.p.battle ? 0.6 : 1);
  }

  private update(s: Sprite, p: Presence) {
    const prev = s.p;
    s.p = p;
    const prefix = lookPrefix(p);
    if (prefix !== s.prefix) { // changed class or look
      void chibiTextures(this.scene, prefix, playerChibi(p.appearance, p.classId)).then(() => { s.prefix = prefix; if (s.img.active) s.img.setTexture(`${prefix}-${s.p.facing}-0`); });
    }
    this.labels(s);
    if (prev.x === p.x && prev.y === p.y) { s.img.setTexture(`${s.prefix}-${p.facing}-0`); return; }
    const to = this.iso.center(p.x, p.y);
    const far = Math.abs(prev.x - p.x) + Math.abs(prev.y - p.y) > 1;
    this.scene.tweens.killTweensOf(s.img);
    if (far) { s.img.setPosition(to.x, to.y + 2).setDepth(to.y).setTexture(`${s.prefix}-${p.facing}-0`); return; }
    clearTimeout(s.idle);
    const start = s.phase ?? 0;
    s.walking = true;
    this.scene.tweens.add({
      targets: s.img, x: to.x, y: to.y + 2, duration: 185,
      onUpdate: (tw) => {
        s.visualPhase = start + tw.progress;
        s.img.setDepth(s.img.y - 1).setTexture(strideKey(this.scene, s.prefix, p.facing, s.visualPhase));
      },
      onComplete: () => {
        s.phase = start + 1;
        s.visualPhase = s.phase;
        s.walking = false;
        // stand once they stop: the next step usually arrives within a moment
        s.idle = window.setTimeout(() => { if (s.img.active) { s.img.setTexture(`${s.prefix}-${s.p.facing}-0`); s.phase = 0; s.visualPhase = 0; } }, 240);
      },
    });
  }

  private remove(s: Sprite) {
    for (const o of [s.name, s.title, s.fight]) o.destroy();
    this.scene.tweens.add({ targets: s.img, alpha: 0, duration: 200, onComplete: () => s.img.destroy() });
  }

  /** Keeps labels over heads and animates other players' walk squash/sway and idle breathing; call every frame. */
  place(dt = 0.016) {
    for (const s of this.sprites.values()) {
      s.clock += dt;
      const target = s.walking ? 1 : 0;
      s.blend += (target - s.blend) * Math.min(1, dt * (target ? 14 : 8));
      const m = s.blend;
      const breathe = Math.sin(s.clock * 2.4) * 0.015 * (1 - m);
      const phi = s.visualPhase * Math.PI;
      const squash = 0.04 * (Math.abs(Math.sin(phi)) * 2 - 1) * m;
      const sx = (1 - breathe * 0.6) * (1 + squash * 0.75);
      const sy = (1 + breathe) * (1 - squash);
      const dirSign = s.p.facing === 'right' ? 1 : s.p.facing === 'left' ? -1 : 0;
      const targetAng = (Math.sin(phi) * 2.1 + dirSign * 1.1) * m;
      s.lean += (targetAng - s.lean) * Math.min(1, dt * 12);
      s.img.setScale(CHIBI_SCALE * sx, CHIBI_SCALE * sy).setAngle(s.lean);
      s.name.setPosition(s.img.x, s.img.y - 90);
      s.title.setPosition(s.img.x, s.img.y - 106);
      s.fight.setPosition(s.img.x, s.img.y - (s.title.text ? 122 : 106));
    }
  }
}
