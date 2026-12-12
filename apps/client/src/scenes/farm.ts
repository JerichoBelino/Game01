/**
 * The Guild Farm as a place: a sunny pasture with a fenced paddock, barn, silo and troughs, where
 * every creature the guild left in its pens wanders, grazes and naps. The HUD (ui/farm.ts) sits on top.
 */
import Phaser from 'phaser';
import type { FarmPen, FarmView } from '../api';
import { FarmHud } from '../ui/farm';
import { creatureTexture } from './tex';
import farmUrl from '../art/backdrops/farm.webp?url';

/** The painted farm (2000×1125) and where its paddock lies, in the painting's pixels. */
const ART = { w: 2000, h: 1125, pad: { x: 1000, y: 690, rx: 640, ry: 168 } };
let artImg: HTMLImageElement | null = null;
const artReady = new Promise<HTMLImageElement | null>((res) => { const im = new Image(); im.onload = () => { artImg = im; res(im); }; im.onerror = () => res(null); im.src = farmUrl; });

interface Roamer { id: string; box: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; chip: Phaser.GameObjects.Text; mine: boolean; busy: boolean; size: number }

/** Seeded random, so the painted pasture looks the same every visit. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export class FarmScene extends Phaser.Scene {
  private hud!: FarmHud;
  private roamers = new Map<string, Roamer>();
  private pad = { x: 0, y: 0, rx: 0, ry: 0 };
  private bgKey = '';
  private fill = 0;
  private onExit: () => void = () => {};

  constructor() { super('farm'); }

  init(data: { onExit: () => void }) {
    this.onExit = data.onExit;
    this.roamers.clear();
  }

  create() {
    document.body.classList.add('in-farm');
    this.hud = new FarmHud(document.querySelector('.stage') as HTMLElement);
    this.hud.onExit = () => this.leave();
    this.hud.onView = (v) => { void this.sync(v); };
    this.paint();
    if (!artImg) void artReady.then((im) => { if (im && this.sys.isActive()) { this.paint(); for (const r of this.roamers.values()) this.place(r); } });
    this.cameras.main.fadeIn(350, 26, 15, 8);
    const relayout = () => { this.paint(); for (const r of this.roamers.values()) this.place(r); };
    this.scale.on('resize', relayout);
    this.input.keyboard?.on('keydown-ESC', () => (this.hud.view ? this.leave() : undefined));
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: unknown[]) => { if (!over.length) this.hud.closeCard(); });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', relayout);
      this.hud.destroy();
      document.body.classList.remove('in-farm');
    });
  }

  private leave() {
    this.cameras.main.fadeOut(250, 26, 15, 8);
    this.time.delayedCall(260, () => this.onExit());
  }

  // ------------------------------------------------------------ the pasture
  private paint() {
    const W = this.scale.width, H = this.scale.height;
    if (artImg) { this.paintArt(artImg, W, H); return; }
    this.pad = W < 720
      ? { x: W * 0.5, y: H * 0.66, rx: W * 0.42, ry: Math.min(H * 0.17, 170) }
      : { x: W * 0.5, y: H * 0.6, rx: Math.min(W * 0.3, 560), ry: Math.min(H * 0.24, 230) };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d')!;
    g.scale(dpr, dpr);
    const r = rng(7);
    const { x: px, y: py, rx, ry } = this.pad;

    // meadow: warm light at the top, deeper green below, with tufts and flowers
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#9cc85a'); sky.addColorStop(0.45, '#7cb046'); sky.addColorStop(1, '#4f8a32');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < (W * H) / 900; i++) {
      const x = r() * W, y = r() * H, l = 3 + r() * 6;
      g.strokeStyle = r() < 0.5 ? '#5f9a38' : r() < 0.5 ? '#a6d16a' : '#47802c';
      g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - l); g.stroke();
    }
    for (let i = 0; i < (W * H) / 9000; i++) {
      const x = r() * W, y = r() * H;
      g.fillStyle = ['#fff6d8', '#ffd66b', '#f59ab8', '#c9b6ff'][Math.floor(r() * 4)];
      for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.26) * 2.4, y + Math.sin(k * 1.26) * 2.4, 1.7, 0, 7); g.fill(); }
    }
    // a dirt path to the gate
    g.fillStyle = '#c9a36a';
    g.beginPath(); g.moveTo(px - 46, H); g.quadraticCurveTo(px - 30, py + ry + 40, px - 26, py + ry - 6); g.lineTo(px + 26, py + ry - 6); g.quadraticCurveTo(px + 34, py + ry + 40, px + 60, H); g.closePath(); g.fill();

    // treeline along the top
    for (let i = 0; i < W / 46; i++) this.tree(g, i * 46 + r() * 20 - 10, H * 0.06 + r() * 26, 26 + r() * 16, r);

    // barn and silo behind the paddock
    const bx = px - 40, by = py - ry - 26;
    this.barn(g, bx, by);
    this.silo(g, bx - 70, by + 4);
    // hay bales and a water trough
    this.hay(g, px - rx * 0.9, py - ry * 0.2); this.hay(g, px - rx * 0.78, py - ry * 0.05); this.hay(g, px + rx + 40, py + ry * 0.3);
    this.trough(g, px - rx * 0.45, py - ry * 0.62, '#5fb6e6');

    // the paddock: trampled earth with straw
    const earth = g.createRadialGradient(px, py - ry * 0.2, ry * 0.2, px, py, rx);
    earth.addColorStop(0, '#dcc184'); earth.addColorStop(0.7, '#c9a66a'); earth.addColorStop(1, '#a9874f');
    g.fillStyle = earth; g.beginPath(); g.ellipse(px, py, rx, ry, 0, 0, 7); g.fill();
    for (let i = 0; i < rx * ry / 300; i++) {
      const a = r() * 7, d = Math.sqrt(r());
      const x = px + Math.cos(a) * rx * d * 0.96, y = py + Math.sin(a) * ry * d * 0.96;
      if (r() < 0.6) { g.strokeStyle = r() < 0.5 ? '#f0d68e' : '#e5c06a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 10, y + (r() - 0.5) * 3); g.stroke(); }
      else { g.fillStyle = '#9c7b45aa'; g.beginPath(); g.ellipse(x, y, 2 + r() * 3, 1 + r() * 1.5, 0, 0, 7); g.fill(); }
    }
    // the feed trough shows the pantry
    this.trough(g, px + rx * 0.5, py - ry * 0.5, this.fill > 0 ? '#e8c24a' : '#7a5a34');

    // fence round the paddock, with a gate at the front
    const posts: [number, number][] = [];
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
      if (Math.abs(a - Math.PI / 2) < 0.12) continue;
      posts.push([px + Math.cos(a) * (rx + 14), py + Math.sin(a) * (ry + 10)]);
    }
    g.strokeStyle = '#8a5f37'; g.lineWidth = 4; g.lineCap = 'round';
    for (const off of [-14, -6]) {
      for (let i = 0; i < posts.length; i++) {
        const [x1, y1] = posts[i], [x2, y2] = posts[(i + 1) % posts.length];
        if (Math.hypot(x2 - x1, y2 - y1) > rx) continue; // the gate gap
        g.beginPath(); g.moveTo(x1, y1 + off); g.lineTo(x2, y2 + off); g.stroke();
      }
    }
    for (const [x, y] of posts) {
      g.fillStyle = '#6f4a2a'; g.fillRect(x - 3, y - 22, 6, 24);
      g.fillStyle = '#a77a4a'; g.fillRect(x - 3, y - 22, 6, 3);
    }
    // signpost at the gate
    g.fillStyle = '#6f4a2a'; g.fillRect(px + 44, py + ry - 4, 5, 34);
    g.fillStyle = '#d9b277'; g.strokeStyle = '#6b4a2a'; g.lineWidth = 2.5;
    g.beginPath(); g.roundRect(px + 18, py + ry - 18, 58, 22, 4); g.fill(); g.stroke();
    g.fillStyle = '#3d2716'; g.font = '700 12px Cinzel, serif'; g.textAlign = 'center'; g.fillText('FARM', px + 47, py + ry - 3);

    if (this.bgKey) this.textures.remove(this.bgKey);
    this.bgKey = `farm-bg-${Date.now()}`;
    this.textures.addCanvas(this.bgKey, cv);
    this.children.getByName('farm-bg')?.destroy();
    this.add.image(0, 0, this.bgKey).setOrigin(0).setDisplaySize(W, H).setDepth(-1e6).setName('farm-bg');
  }

  /** The painted farm, scaled to cover the screen; the paddock follows the painting. */
  private paintArt(im: HTMLImageElement, W: number, H: number) {
    const k = Math.max(W / ART.w, H / ART.h);
    const ox = (W - ART.w * k) / 2, oy = (H - ART.h * k) / 2;
    this.pad = { x: ox + ART.pad.x * k, y: oy + ART.pad.y * k, rx: ART.pad.rx * k, ry: ART.pad.ry * k };
    const key = 'farm-art';
    if (!this.textures.exists(key)) this.textures.addImage(key, im);
    this.children.getByName('farm-bg')?.destroy();
    this.add.image(ox, oy, key).setOrigin(0).setDisplaySize(ART.w * k, ART.h * k).setDepth(-1e6).setName('farm-bg');
  }

  private tree(g: CanvasRenderingContext2D, x: number, y: number, s: number, r: () => number) {
    g.fillStyle = '#5a3a22'; g.fillRect(x - 3, y, 6, s * 0.7);
    for (const [dx, dy, k, c] of [[0, -s * 0.2, 1, '#3f7a2c'], [-s * 0.35, s * 0.05, 0.75, '#4a8a33'], [s * 0.35, s * 0.08, 0.7, '#4a8a33'], [0, -s * 0.35, 0.6, '#5fa040']] as [number, number, number, string][]) {
      g.fillStyle = c; g.beginPath(); g.arc(x + dx + (r() - 0.5) * 4, y + dy, s * 0.5 * k, 0, 7); g.fill();
    }
  }

  private barn(g: CanvasRenderingContext2D, x: number, y: number) {
    g.fillStyle = '#00000022'; g.beginPath(); g.ellipse(x + 60, y + 2, 80, 12, 0, 0, 7); g.fill();
    g.fillStyle = '#b4472f'; g.fillRect(x, y - 74, 120, 76);
    g.fillStyle = '#93372a'; g.fillRect(x + 120, y - 66, 40, 68);
    g.fillStyle = '#6f2a22'; g.beginPath(); g.moveTo(x - 10, y - 70); g.lineTo(x + 60, y - 122); g.lineTo(x + 130, y - 70); g.closePath(); g.fill();
    g.fillStyle = '#5b2019'; g.beginPath(); g.moveTo(x + 116, y - 74); g.lineTo(x + 166, y - 70); g.lineTo(x + 160, y - 62); g.lineTo(x + 124, y - 66); g.closePath(); g.fill();
    g.strokeStyle = '#f1e2c6'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x - 4, y - 72); g.lineTo(x + 60, y - 116); g.lineTo(x + 124, y - 72); g.stroke();
    g.fillStyle = '#5a2219'; g.fillRect(x + 40, y - 42, 40, 44);
    g.beginPath(); g.moveTo(x + 40, y - 42); g.lineTo(x + 80, y + 2); g.moveTo(x + 80, y - 42); g.lineTo(x + 40, y + 2); g.stroke();
    g.strokeRect(x + 40, y - 42, 40, 44);
    g.fillStyle = '#f8d987'; g.fillRect(x + 50, y - 96, 20, 16); g.strokeRect(x + 50, y - 96, 20, 16);
  }

  private silo(g: CanvasRenderingContext2D, x: number, y: number) {
    const w = 46, h = 110;
    const s = g.createLinearGradient(x, 0, x + w, 0);
    s.addColorStop(0, '#8a939b'); s.addColorStop(0.5, '#dfe5ea'); s.addColorStop(1, '#7f8890');
    g.fillStyle = s; g.beginPath(); g.roundRect(x, y - h, w, h, 6); g.fill();
    const lvl = h * Math.max(0, Math.min(1, this.fill));
    const grain = g.createLinearGradient(0, y - h, 0, y);
    grain.addColorStop(0, '#ffe07a'); grain.addColorStop(1, '#d79a2b');
    g.save(); g.beginPath(); g.roundRect(x, y - h, w, h, 6); g.clip();
    g.globalAlpha = 0.9; g.fillStyle = grain; g.fillRect(x, y - lvl, w, lvl); g.restore();
    g.strokeStyle = '#00000033'; g.lineWidth = 2;
    for (const t of [0.25, 0.5, 0.75]) { g.beginPath(); g.moveTo(x, y - h * t); g.lineTo(x + w, y - h * t); g.stroke(); }
    g.fillStyle = '#7d8790'; g.beginPath(); g.moveTo(x - 4, y - h + 2); g.quadraticCurveTo(x + w / 2, y - h - 30, x + w + 4, y - h + 2); g.closePath(); g.fill();
  }

  private hay(g: CanvasRenderingContext2D, x: number, y: number) {
    g.fillStyle = '#00000026'; g.beginPath(); g.ellipse(x, y + 12, 26, 7, 0, 0, 7); g.fill();
    g.fillStyle = '#e3bf5c'; g.beginPath(); g.roundRect(x - 24, y - 16, 48, 28, 8); g.fill();
    g.strokeStyle = '#b8902f'; g.lineWidth = 2;
    for (let i = -16; i <= 16; i += 8) { g.beginPath(); g.moveTo(x + i, y - 14); g.lineTo(x + i + 3, y + 10); g.stroke(); }
    g.strokeStyle = '#8a5f37'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - 24, y - 2); g.lineTo(x + 24, y - 2); g.stroke();
  }

  private trough(g: CanvasRenderingContext2D, x: number, y: number, fill: string) {
    g.fillStyle = '#00000026'; g.beginPath(); g.ellipse(x, y + 10, 40, 8, 0, 0, 7); g.fill();
    g.fillStyle = '#7a5233'; g.beginPath(); g.roundRect(x - 38, y - 12, 76, 20, 4); g.fill();
    g.fillStyle = fill; g.beginPath(); g.roundRect(x - 33, y - 10, 66, 8, 3); g.fill();
    g.fillStyle = '#5a3a22'; g.fillRect(x - 34, y + 6, 6, 8); g.fillRect(x + 28, y + 6, 6, 8);
  }

  // ------------------------------------------------------------ the creatures
  private async sync(v: FarmView) {
    const fill = Math.max(0, Math.min(1, v.feed / Math.max(48, v.growing * 24)));
    if (Math.abs(fill - this.fill) > 0.01) { this.fill = fill; if (!artImg) this.paint(); }
    const pens: [FarmPen, boolean][] = [...v.mine.map((p) => [p, true] as [FarmPen, boolean]), ...v.others.map((p) => [p, false] as [FarmPen, boolean])];
    const ids = new Set(pens.map(([p]) => p.id));
    for (const [id, r] of this.roamers) if (!ids.has(id)) { r.box.destroy(); this.roamers.delete(id); }
    for (const [p, mine] of pens) {
      const have = this.roamers.get(p.id);
      if (have) { this.dress(have, p); continue; }
      const key = await creatureTexture(this, p.speciesId, false, 192);
      if (!this.sys.isActive() || this.roamers.has(p.id)) continue;
      this.spawn(p, mine, key);
    }
  }

  private spawn(p: FarmPen, mine: boolean, key: string) {
    const size = mine ? 104 : 88;
    const img = this.add.image(0, 0, key).setOrigin(0.5, 0.88).setDisplaySize(size, size);
    const label = this.add.text(0, -size * 0.66, '', {
      fontFamily: 'Nunito', fontSize: mine ? '13px' : '12px', fontStyle: '800', align: 'center',
      color: mine ? '#ffe28a' : '#f6ecd9', stroke: '#140b05', strokeThickness: 4,
    }).setOrigin(0.5, 1);
    const chip = this.add.text(0, -size * 0.66 - 20, '', {
      fontFamily: 'Nunito', fontSize: '12px', fontStyle: '900', color: '#3d2716', backgroundColor: '#ffe07a', padding: { x: 6, y: 2 },
    }).setOrigin(0.5, 1);
    const box = this.add.container(0, 0, [img, label, chip]);
    const r: Roamer = { id: p.id, box, img, label, chip, mine, busy: false, size };
    this.roamers.set(p.id, r);
    img.setInteractive({ useHandCursor: true, pixelPerfect: false });
    img.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      this.hud.showCard(p.id, ptr.x, ptr.y - size * 0.6);
      this.tweens.add({ targets: img, scaleY: img.scaleY * 0.9, scaleX: img.scaleX * 1.08, duration: 90, yoyo: true });
    });
    this.dress(r, p);
    // arrive through the gate the first time, then wander
    const spot = this.randomSpot();
    box.setPosition(spot.x, spot.y).setAlpha(0).setDepth(spot.y);
    this.tweens.add({ targets: box, alpha: 1, duration: 400 });
    this.time.delayedCall(300 + Math.random() * 1500, () => this.wander(r));
  }

  private dress(r: Roamer, p: FarmPen) {
    r.label.setText(`${p.name} Lv ${p.level}${r.mine ? '' : `\n${p.owner}`}`);
    const show = r.mine && p.stored >= p.perHour;
    r.chip.setText(show ? `+${p.stored.toLocaleString('en-US')} XP` : '').setVisible(show);
    r.chip.setY(-r.size * 0.66 - (r.mine ? 20 : 34));
    r.label.setAlpha(this.hud.view && !p.capped && this.hud.view.feed <= 0 ? 0.7 : 1);
  }

  private randomSpot() {
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 0.82;
    let x = this.pad.x + Math.cos(a) * this.pad.rx * d;
    // on wide screens, stay in the open between the side panels
    const W = this.scale.width;
    if (W > 720) x = Phaser.Math.Clamp(x, Math.min(this.pad.x - 60, 330), Math.max(this.pad.x + 60, W - 330));
    else x = Phaser.Math.Clamp(x, 50, W - 50);
    return { x, y: this.pad.y + Math.sin(a) * this.pad.ry * d };
  }

  /** Keeps a creature inside the paddock after the screen changes size. */
  private place(r: Roamer) {
    const { x, y, rx, ry } = this.pad;
    const dx = (r.box.x - x) / rx, dy = (r.box.y - y) / ry;
    if (dx * dx + dy * dy > 0.7) { const s = this.randomSpot(); r.box.setPosition(s.x, s.y).setDepth(s.y); }
  }

  private wander(r: Roamer) {
    if (!this.sys.isActive() || !r.box.active) return;
    const roll = Math.random();
    // sometimes graze, hop for joy or nap a while
    if (roll < 0.22) {
      this.tweens.add({ targets: r.img, angle: { from: 0, to: r.img.flipX ? -8 : 8 }, duration: 380, yoyo: true, repeat: 2, onComplete: () => this.time.delayedCall(800, () => this.wander(r)) });
      return;
    }
    if (roll < 0.32) {
      this.tweens.add({ targets: r.img, y: -18, duration: 220, yoyo: true, repeat: 1, ease: 'Quad.out', onComplete: () => this.time.delayedCall(900, () => this.wander(r)) });
      if (r.mine && r.chip.visible) this.sparkle(r);
      return;
    }
    if (roll < 0.4) {
      const z = this.add.text(r.box.x + 16, r.box.y - r.size * 0.8, 'z', { fontFamily: 'Nunito', fontSize: '16px', fontStyle: '900', color: '#ffffff', stroke: '#140b05', strokeThickness: 3 }).setDepth(r.box.y + 1);
      this.tweens.add({ targets: z, y: z.y - 30, x: z.x + 10, alpha: 0, duration: 2200, onComplete: () => z.destroy() });
      this.time.delayedCall(2600, () => this.wander(r));
      return;
    }
    const to = this.randomSpot();
    const dist = Phaser.Math.Distance.Between(r.box.x, r.box.y, to.x, to.y);
    r.img.setFlipX(to.x < r.box.x);
    const steps = this.tweens.add({ targets: r.img, y: -6, duration: 170, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({
      targets: r.box, x: to.x, y: to.y, duration: Math.max(900, dist * 22), ease: 'Sine.inOut',
      onUpdate: () => r.box.setDepth(r.box.y),
      onComplete: () => { steps.stop(); r.img.setY(0); this.time.delayedCall(1200 + Math.random() * 3200, () => this.wander(r)); },
    });
  }

  /** A little "+XP" puff over your creature that has XP waiting. */
  private sparkle(r: Roamer) {
    const t = this.add.text(r.box.x, r.box.y - r.size * 1.1, '✦', { fontFamily: 'Nunito', fontSize: '18px', color: '#ffe07a', stroke: '#140b05', strokeThickness: 3 }).setOrigin(0.5).setDepth(r.box.y + 2);
    this.tweens.add({ targets: t, y: t.y - 26, alpha: 0, scale: 1.4, duration: 900, onComplete: () => t.destroy() });
  }
}
