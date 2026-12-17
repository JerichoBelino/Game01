/**
 * The Guild Farm as a place: a sunny pasture with a fenced paddock, barn, silo and troughs, where
 * every creature the guild left in its pens wanders, grazes and naps. The HUD (ui/farm.ts) sits on top.
 */
import Phaser from 'phaser';
import type { FarmPen, FarmView } from '../api';
import { FarmHud } from '../ui/farm';
import { music } from '../audio/music';
import { creatureTexture } from './tex';
import farmUrl from '../art/backdrops/farm.webp?url';

/** The painted farm (2000×1125) and where its paddock lies, in the painting's pixels. */
const ART = { w: 2000, h: 1125, pad: { x: 1000, y: 690, rx: 640, ry: 168 } };
let artImg: HTMLImageElement | null = null;
const artReady = new Promise<HTMLImageElement | null>((res) => { const im = new Image(); im.onload = () => { artImg = im; res(im); }; im.onerror = () => res(null); im.src = farmUrl; });

interface Roamer {
  id: string; box: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; chip: Phaser.GameObjects.Text;
  mine: boolean; busy: boolean; size: number; base: number;
  /** movement: velocity, target, facing (1 right, -1 left) and the turn-squash progress */
  vx: number; vy: number; tx: number; ty: number; face: 1 | -1; flipT: number;
  /** what it is doing, for how long, and what to do on arrival */
  state: Behaviour; t: number; until: number; then?: Behaviour;
  /** step cycle, walking pace, how lazy it is, who it went to see, when the next "z" floats up */
  phase: number; pace: number; lazy: number; friend: Roamer | null; nextZ: number;
}

/** Seeded random, so the painted pasture looks the same every visit. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export class FarmScene extends Phaser.Scene {
  private hud!: FarmHud;
  private roamers = new Map<string, Roamer>();
  private pad = { x: 0, y: 0, rx: 0, ry: 0 };
  /** where creatures eat, drink and come in */
  private spots = { feed: { x: 0, y: 0 }, water: { x: 0, y: 0 }, gate: { x: 0, y: 0 } };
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
    music.play('farm');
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
    this.spots = { feed: { x: px + rx * 0.5, y: py - ry * 0.5 + 30 }, water: { x: px - rx * 0.45, y: py - ry * 0.62 + 30 }, gate: { x: px, y: py + ry } };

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
    const at = (x: number, y: number) => ({ x: ox + x * k, y: oy + y * k });
    this.spots = { feed: at(1420, 610), water: at(1245, 595), gate: at(830, 890) };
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
  //
  // Each creature is steered every frame rather than tweened between points: it speeds up and slows
  // down, curves toward where it is going, keeps a little space from the others and turns back from
  // the fence. Between walks it does something: looks around, grazes, sits, naps, hops, or wanders
  // over to the troughs or to another creature. Its body is animated from the same loop (a stepping
  // bob and sway while walking, breathing while still), and things further back look a bit smaller.

  private async sync(v: FarmView) {
    const fill = Math.max(0, Math.min(1, v.feed / Math.max(48, v.growing * 24)));
    if (Math.abs(fill - this.fill) > 0.01) { this.fill = fill; if (!artImg) this.paint(); }
    const first = this.roamers.size === 0 && !this.seeded;
    this.seeded = true;
    const pens: [FarmPen, boolean][] = [...v.mine.map((p) => [p, true] as [FarmPen, boolean]), ...v.others.map((p) => [p, false] as [FarmPen, boolean])];
    const ids = new Set(pens.map(([p]) => p.id));
    for (const [id, r] of this.roamers) if (!ids.has(id)) { this.tweens.add({ targets: r.box, alpha: 0, duration: 300, onComplete: () => r.box.destroy() }); this.roamers.delete(id); }
    for (const [p, mine] of pens) {
      const have = this.roamers.get(p.id);
      if (have) { this.dress(have, p); continue; }
      const key = await creatureTexture(this, p.speciesId, false, 192);
      if (!this.sys.isActive() || this.roamers.has(p.id)) continue;
      this.spawn(p, mine, key, !first);
    }
  }

  private seeded = false;

  private spawn(p: FarmPen, mine: boolean, key: string, viaGate: boolean) {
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
    // a personality: some are brisk, some amble; some are restless, some lazy
    const pace = 0.8 + Math.random() * 0.45;
    const r: Roamer = {
      id: p.id, box, img, label, chip, mine, busy: false, size, base: img.scaleX,
      vx: 0, vy: 0, tx: 0, ty: 0, face: Math.random() < 0.5 ? -1 : 1, flipT: 1,
      state: 'idle', t: 0, until: 0.5 + Math.random() * 2, phase: Math.random() * 6, pace, lazy: Math.random(), friend: null, nextZ: 0,
    };
    this.roamers.set(p.id, r);
    img.setInteractive({ useHandCursor: true });
    img.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      this.hud.showCard(p.id, ptr.x, ptr.y - size * 0.6);
      // it notices you: stops and hops
      this.behave(r, 'hop', 0.7);
    });
    this.dress(r, p);
    if (viaGate) {
      // new arrivals come in through the gate
      box.setPosition(this.spots.gate.x, this.spots.gate.y + 30);
      const s = this.randomSpot(this.pad.x, this.pad.y, this.pad.rx * 0.5);
      this.walkTo(r, s.x, s.y);
    } else {
      const s = this.randomSpot();
      box.setPosition(s.x, s.y);
    }
    box.setAlpha(0).setDepth(box.y);
    this.tweens.add({ targets: box, alpha: 1, duration: 500 });
  }

  private dress(r: Roamer, p: FarmPen) {
    r.label.setText(`${p.name} Lv ${p.level}${r.mine ? '' : `\n${p.owner}`}`);
    const show = r.mine && p.stored >= p.perHour;
    r.chip.setText(show ? `+${p.stored.toLocaleString('en-US')} XP` : '').setVisible(show);
    r.chip.setY(-r.size * 0.66 - (r.mine ? 20 : 34));
  }

  private get hungry() { return !!this.hud?.view && this.hud.view.feed <= 0; }

  /** A point inside the paddock (or within `radius` of a point), clear of the side panels on wide screens. */
  private randomSpot(cx = this.pad.x, cy = this.pad.y, radius = 0) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random());
      const x = radius ? cx + Math.cos(a) * radius * d : this.pad.x + Math.cos(a) * this.pad.rx * 0.82 * d;
      const y = radius ? cy + Math.sin(a) * radius * d * (this.pad.ry / this.pad.rx) * 1.6 : this.pad.y + Math.sin(a) * this.pad.ry * 0.82 * d;
      if (this.inside(x, y, 0.82) && this.open(x)) return { x, y };
    }
    return { x: this.pad.x, y: this.pad.y };
  }
  /** How far out from the paddock centre a point is: 1 is the fence. */
  private norm(x: number, y: number) { const dx = (x - this.pad.x) / this.pad.rx, dy = (y - this.pad.y) / this.pad.ry; return Math.sqrt(dx * dx + dy * dy); }
  private inside(x: number, y: number, k: number) { return this.norm(x, y) <= k; }
  /** On wide screens, the side panels cover the paddock's ends; on phones, stay on screen. */
  private open(x: number) {
    const W = this.scale.width;
    if (W > 720) return x > Math.min(this.pad.x - 60, 330) && x < Math.max(this.pad.x + 60, W - 330);
    return x > 50 && x < W - 50;
  }

  /** Keeps a creature inside the paddock after the screen changes size. */
  private place(r: Roamer) {
    if (this.norm(r.box.x, r.box.y) > 0.9 || !this.open(r.box.x)) { const s = this.randomSpot(); r.box.setPosition(s.x, s.y).setDepth(s.y); r.vx = r.vy = 0; this.behave(r, 'idle', 1); }
  }

  private walkTo(r: Roamer, x: number, y: number, then: Behaviour = 'auto') {
    r.tx = x; r.ty = y; r.then = then;
    r.state = 'walk'; r.t = 0; r.until = 30;
  }
  private behave(r: Roamer, s: Behaviour, secs: number) {
    r.state = s; r.t = 0; r.until = secs; r.vx *= 0.3; r.vy *= 0.3;
  }

  /** What a creature does after it arrives somewhere. */
  private decide(r: Roamer) {
    const hungry = this.hungry;
    const roll = Math.random();
    const lazy = r.lazy * (hungry ? 1.6 : 1);
    if (roll < 0.28) return this.behave(r, 'idle', 1.5 + Math.random() * 3);
    if (roll < 0.42) return this.behave(r, 'look', 2 + Math.random() * 2.5);
    if (roll < 0.62 && !hungry) return this.behave(r, 'graze', 3 + Math.random() * 4);
    if (roll < 0.62 + 0.12 * lazy) return this.behave(r, 'sit', 5 + Math.random() * 6);
    if (roll < 0.66 + 0.08 * lazy) return this.behave(r, 'sleep', 9 + Math.random() * 10);
    if (roll < 0.72 && !hungry) return this.behave(r, 'hop', 0.75);
    return this.behave(r, 'idle', 1 + Math.random() * 2);
  }

  /** Where to go next: a short ramble most of the time, sometimes the troughs or a friend. */
  private nextWalk(r: Roamer) {
    const roll = Math.random();
    if (roll < 0.14 && !this.hungry) {
      const t = Math.random() < 0.6 ? this.spots.feed : this.spots.water;
      // only if the trough is in view (on narrow screens a panel may cover it)
      if (this.open(t.x)) return this.walkTo(r, t.x + (Math.random() - 0.5) * 40, t.y + 14 + Math.random() * 10, 'eat');
    }
    if (roll < 0.26 && this.roamers.size > 1) {
      const others = [...this.roamers.values()].filter((o) => o !== r);
      const o = others[Math.floor(Math.random() * others.length)];
      const side = r.box.x < o.box.x ? -1 : 1;
      const x = o.box.x + side * (o.size * 0.55 + r.size * 0.35), y = o.box.y + (Math.random() - 0.5) * 16;
      if (this.inside(x, y, 0.85) && this.open(x)) { r.friend = o; return this.walkTo(r, x, y, 'greet'); }
    }
    // mostly a short ramble from where it stands
    const s = roll < 0.85 ? this.randomSpot(r.box.x, r.box.y, 70 + Math.random() * 140) : this.randomSpot();
    this.walkTo(r, s.x, s.y);
  }

  update(_time: number, deltaMs: number) {
    const dt = Math.min(0.05, deltaMs / 1000);
    const scale = Math.max(0.6, this.pad.rx / 420); // walking speed follows how big the paddock is on screen
    const list = [...this.roamers.values()];
    for (const r of list) {
      if (!r.box.active) continue;
      r.t += dt;
      const hungry = this.hungry;
      if (r.state === 'walk') this.steer(r, dt, scale, list, hungry);
      else {
        // still: drift to a stop, but get nudged aside if someone is standing on top of it
        r.vx *= 0.85; r.vy *= 0.85;
        const p = this.separation(r, list, 0.6);
        r.box.x += (r.vx + p.x * 22) * dt; r.box.y += (r.vy + p.y * 12) * dt;
        if (r.state === 'look' && r.t > 0.6 && Math.random() < dt * 0.9) this.turn(r, -r.face as 1 | -1);
        if (r.state === 'greet' && r.friend?.box.active) this.turn(r, r.friend.box.x > r.box.x ? 1 : -1);
        if (r.state === 'sleep' && r.t > r.nextZ) { r.nextZ = r.t + 1.6; this.zzz(r); }
        if (r.t >= r.until) {
          if (r.state === 'greet' && r.friend?.box.active && r.friend.state !== 'walk' && Math.random() < 0.5) this.behave(r.friend, 'hop', 0.75);
          r.friend = null;
          // restless ones move again sooner
          if (Math.random() < 0.75 - r.lazy * 0.25 || r.state === 'sleep' || r.state === 'sit') this.nextWalk(r); else this.decide(r);
        }
      }
      this.animate(r, dt);
      // perspective: further back looks smaller
      const back = Phaser.Math.Clamp((r.box.y - (this.pad.y - this.pad.ry)) / (this.pad.ry * 2), 0, 1);
      r.box.setScale(0.86 + back * 0.2).setDepth(r.box.y);
    }
  }

  private steer(r: Roamer, dt: number, scale: number, list: Roamer[], hungry: boolean) {
    const dx = r.tx - r.box.x, dy = r.ty - r.box.y;
    const dist = Math.hypot(dx, dy);
    const max = 46 * r.pace * scale * (hungry ? 0.7 : 1);
    // slow down on arrival, set off gently
    const want = Math.min(max, dist * 1.4) * Math.min(1, 0.35 + r.t * 1.5);
    let ax = dist > 0.1 ? (dx / dist) * want : 0, ay = dist > 0.1 ? (dy / dist) * want : 0;
    // a lazy curve: drift a little to one side of the straight line, fading as it gets close
    const wob = Math.sin(r.t * 0.9 + r.phase) * 0.35 * Math.min(1, dist / 80);
    [ax, ay] = [ax - ay * wob, ay + ax * wob];
    const sep = this.separation(r, list, 1);
    ax += sep.x * max * 0.9; ay += sep.y * max * 0.6;
    // turn back from the fence and the panels
    const n = this.norm(r.box.x, r.box.y);
    if (n > 0.86) { ax += ((this.pad.x - r.box.x) / this.pad.rx) * max * 2 * (n - 0.86) * 8; ay += ((this.pad.y - r.box.y) / this.pad.ry) * max * 2 * (n - 0.86) * 8; }
    // steering: velocity eases toward the wish, so starts, stops and turns are smooth
    const k = Math.min(1, dt * 3.2);
    r.vx += (ax - r.vx) * k; r.vy += (ay * 0.75 - r.vy) * k; // walking "into" the picture is slower
    r.box.x += r.vx * dt; r.box.y += r.vy * dt;
    if (Math.abs(r.vx) > 6) this.turn(r, r.vx > 0 ? 1 : -1);
    if ((dist < 5 && Math.hypot(r.vx, r.vy) < 12) || r.t > r.until) {
      const then = r.then ?? 'auto';
      if (then === 'eat') { this.turn(r, r.tx < this.pad.x ? -1 : 1); this.behave(r, 'graze', 4 + Math.random() * 4); }
      else if (then === 'greet') this.behave(r, 'greet', 2 + Math.random() * 2);
      else this.decide(r);
    }
  }

  /** A push away from creatures that are too close (0 when nobody is near). */
  private separation(r: Roamer, list: Roamer[], strength: number) {
    let x = 0, y = 0;
    for (const o of list) {
      if (o === r || !o.box.active) continue;
      const dx = r.box.x - o.box.x, dy = (r.box.y - o.box.y) * 1.8;
      const d = Math.hypot(dx, dy), room = (r.size + o.size) * 0.38;
      if (d > 0.01 && d < room) { const f = ((room - d) / room) * strength; x += (dx / d) * f; y += (dy / d) * f; }
    }
    return { x, y };
  }

  /** Turning round: a quick squash through the middle instead of a snap. */
  private turn(r: Roamer, face: 1 | -1) {
    if (face === r.face || r.flipT < 1) return;
    r.face = face; r.flipT = 0;
  }

  /** The body, drawn from the state each frame: stepping, swaying, breathing, grazing, sitting. */
  private animate(r: Roamer, dt: number) {
    const b = r.base, img = r.img;
    let sx = 1, sy = 1, y = 0, ang = 0;
    if (r.state === 'walk') {
      const sp = Math.hypot(r.vx, r.vy);
      const s = Math.min(1, sp / 40);
      r.phase += dt * (5 + sp * 0.12);
      const step = Math.abs(Math.sin(r.phase));
      y = -step * 6 * s;
      ang = Math.sin(r.phase) * 3 * s + r.face * 2 * s; // sway, and lean into the walk
      sy = 1 - (1 - step) * 0.05 * s; sx = 1 + (1 - step) * 0.04 * s;
    } else {
      const t = r.t;
      const breathe = Math.sin(t * 2.4 + r.phase) * 0.018;
      sy = 1 + breathe; sx = 1 - breathe * 0.6;
      if (r.state === 'graze') { const dip = Math.min(1, t * 2) * (1 - Math.max(0, t - r.until + 0.5) * 2); ang = r.face * (7 + Math.sin(t * 7) * 2.5) * dip; y = 2 * dip; }
      if (r.state === 'sit' || r.state === 'sleep') { const s = Math.min(1, t * 1.6); const slow = r.state === 'sleep' ? Math.sin(t * 1.3) * 0.025 : 0; sy = 1 - 0.1 * s + slow + breathe * 0.4; sx = 1 + 0.06 * s; y = 2 * s; }
      if (r.state === 'hop') { const h = Math.abs(Math.sin((t / 0.375) * Math.PI)); y = -h * 16; sy = 1 + h * 0.08; sx = 1 - h * 0.05; }
      if (r.state === 'greet') ang = Math.sin(t * 5) * 2;
    }
    // the turn squash
    if (r.flipT < 1) {
      r.flipT = Math.min(1, r.flipT + dt * 6);
      sx *= Math.max(0.15, Math.abs(Math.cos(r.flipT * Math.PI)));
      if (r.flipT >= 0.5) img.setFlipX(r.face < 0);
    } else img.setFlipX(r.face < 0);
    img.setScale(b * sx, b * sy).setY(y).setAngle(ang);
  }

  private zzz(r: Roamer) {
    const z = this.add.text(r.box.x + 14 * r.face, r.box.y - r.size * 0.55, 'z', { fontFamily: 'Nunito', fontSize: '15px', fontStyle: '900', color: '#ffffff', stroke: '#140b05', strokeThickness: 3 }).setDepth(r.box.y + 1);
    this.tweens.add({ targets: z, y: z.y - 28, x: z.x + 10 * r.face, alpha: 0, scale: 1.4, duration: 2200, onComplete: () => z.destroy() });
  }
}

type Behaviour = 'walk' | 'idle' | 'look' | 'graze' | 'sit' | 'sleep' | 'hop' | 'greet' | 'eat' | 'auto';
