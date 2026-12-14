import { currentGoal, publishGoal } from '../ui/guide';
import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import { api, ApiError, type BattleView, type Dir, type MapView } from '../api';
import { buildIsoWorld, cratesProp, flowerBedProp, houseProp, lampProp, noticeboardProp, palmProp, signProp, treeProp, TW, waystoneProp, gateProp, biomeTreeProp, ruinPillarProp, warpMarkerProp, type IsoWorld, type Prop } from '../art/isoWorld';
import { h, toast } from '../dom';
import { store } from '../store';
import { drawerOpen, evolutionModal, modalOpen } from '../ui/panels';
import { GradeFX, installFx, RimFX, WaterFX } from './shaders';
import { CHIBI_ORIGIN_Y, CHIBI_SCALE, chibiTextures, creatureTexture, isFootfall, npcChibi, strideKey } from './tex';
import { NPC_CHIBI, playerChibi } from '../art/chibi';
import { BOSS_CORE, npcQuestMark } from '@wildbond/shared';
import { announceQuests, QuestTracker, questOfferModal, travelModal } from '../ui/quests';
import { forgeModal, shopModal } from '../ui/market';
import { OtherPlayers } from './others';
import { dungeonModal, runModal } from '../ui/live';

const DIRS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const TALKABLE = 'SwBENQKWAOCFPYD';

/** Shared HTML overlays for the world (dialog box, area tag, touch pad). */
export class WorldOverlay {
  area = h('div', { class: 'area-tag', 'aria-live': 'polite' });
  dialog: HTMLElement | null = null;
  private lines: string[] = [];
  private done: (() => void) | null = null;
  held: Dir | null = null;
  onAction: () => void = () => {};
  /** called after every step and map load (the duel panel and live minimap listen) */
  onMoved: () => void = () => {};
  /** called when a map finishes painting so the live isometric minimap can mirror it */
  onMapReady: (iso: IsoWorld, map: MapView) => void = () => {};
  /** called every frame with the hero's smooth world coordinates for the live minimap dot */
  onHeroPos: (wx: number, wy: number) => void = () => {};
  tracker: QuestTracker;

  constructor(private stage: HTMLElement) {
    stage.append(this.area);
    this.tracker = new QuestTracker(stage);
    const pad = h('div', { class: 'pad', 'aria-label': 'Movement pad' });
    for (const [d, cls, sym] of [['up', 'u', '▲'], ['left', 'l', '◀'], ['right', 'r', '▶'], ['down', 'd', '▼']] as const) {
      const b = h('button', { class: cls, 'aria-label': `Move ${d}` }, sym);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.held = d; });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { if (this.held === d) this.held = null; });
      pad.append(b);
    }
    const a = h('button', { class: 'abtn', 'aria-label': 'Talk / interact' }, 'A');
    a.addEventListener('click', () => this.onAction());
    stage.append(pad, a);
  }
  setArea(name: string) {
    if (this.area.textContent !== name) this.area.textContent = name;
  }
  get talking() { return !!this.dialog; }
  say(lines: string[], done?: () => void) {
    if (!lines.length) { done?.(); return; }
    this.lines = [...lines];
    this.done = done ?? null;
    this.next();
  }
  next() {
    const line = this.lines.shift();
    if (line === undefined) {
      this.dialog?.remove();
      this.dialog = null;
      const d = this.done;
      this.done = null;
      d?.();
      return;
    }
    const m = /^([A-Z][\w ]{1,24}): (.*)$/.exec(line);
    const el = h('div', { class: 'dialog frame', role: 'dialog', 'aria-live': 'polite', onclick: () => this.next() },
      m ? h('span', { class: 'speaker' }, m[1]) : null, m ? m[2] : line);
    if (this.dialog) this.dialog.replaceWith(el); else this.stage.append(el);
    this.dialog = el;
  }
  show(v: boolean) {
    for (const el of this.stage.querySelectorAll<HTMLElement>('.area-tag, .pad, .abtn')) el.style.visibility = v ? '' : 'hidden';
    this.tracker.show(v);
  }
}

export class WorldScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Image;
  private guideArrow?: Phaser.GameObjects.Image;
  private guideMark?: Phaser.GameObjects.Image;
  private guideRing?: Phaser.GameObjects.Ellipse;
  private guideAt: { x: number; y: number } | null = null;
  /** click-to-walk: the steps still to take, where we expect to be, and what to talk to on arrival */
  private route: Dir[] = [];
  /** the pointer being held on the map, and whether it has turned into steering */
  private hold: { p: Phaser.Input.Pointer; at: number; x: number; y: number; steering: boolean; panning: boolean; walking: boolean } | null = null;
  /** true while the camera has been dragged away from the player; the next step glides it back */
  private looking = false;
  private routeAt: { x: number; y: number } | null = null;
  private routeTalk: { x: number; y: number } | null = null;
  private clickMark?: Phaser.GameObjects.Ellipse;
  private px = 0;
  private py = 0;
  private facing: Dir = 'down';
  private moving = false;
  /** WebGL shaders available */
  private gpu = false;
  /** footfalls taken so far: drives the walk cycle so consecutive steps flow into each other */
  private stridePhase = 0;
  private visualPhase = 0;
  private animBlend = 0;
  private runBlend = 0;
  private turnSquash = 1;
  private leanAngle = 0;
  private idleClock = 0;
  private stepActive = false;
  private stepRun = false;
  private stepStreak = 0;
  private waitingNet = false;
  private idleTimer = 0;
  private npcSprites: { img: Phaser.GameObjects.Image; phase: number }[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private overlay!: WorldOverlay;
  private lookKey = '';

  constructor() { super('world'); }

  init(data: { overlay: WorldOverlay }) { this.overlay = data.overlay; }

  private iso!: IsoWorld;
  private others?: OtherPlayers;

  async create() {
    // (re)start: forget objects from the previous map until they are rebuilt below
    this.player = undefined as unknown as Phaser.GameObjects.Image;
    this.nameTag = this.titleTag = undefined;
    this.moving = true;
    this.npcLabels = [];
    this.npcSprites = [];
    this.marks = [];
    this.ensureQuestBubbles();
    const m = this.map();
    this.mapId = m.id;
    // ground: the whole isometric island painted once into one canvas texture
    this.iso = buildIsoWorld(m);
    if (this.textures.exists('map')) this.textures.remove('map');
    this.textures.addCanvas('map', this.iso.ground);
    this.add.image(0, 0, 'map').setOrigin(0).setDepth(-1000);
    this.gpu = installFx(this.game);
    if (this.gpu && this.iso.water) {
      // moving light on the water, drawn by the water shader from a depth mask of the same shape
      if (this.textures.exists('water')) this.textures.remove('water');
      this.textures.addCanvas('water', this.iso.water);
      this.add.image(0, 0, 'water').setOrigin(0).setDepth(-999).setPostPipeline(WaterFX);
    } else {
      // no WebGL: little streaks of light that fade in and out instead
      for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
        if (!'wp'.includes(m.tiles[y][x]) || Math.random() > 0.5) continue;
        const c = this.iso.center(x, y);
        const gl = this.add.ellipse(c.x + (Math.random() - 0.5) * TW * 0.5, c.y + (Math.random() - 0.5) * TW * 0.2, 6 + Math.random() * 8, 1.6, 0xeaffff, 0)
          .setDepth(-999).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: gl, alpha: { from: 0, to: 0.7 }, x: gl.x + 4, duration: 900 + Math.random() * 900, yoyo: true, repeat: -1, delay: Math.random() * 2500, hold: 200, repeatDelay: Math.random() * 1800 });
      }
    }
    if (this.gpu) { this.cameras.main.resetPostPipeline(); this.cameras.main.setPostPipeline(GradeFX); }

    // props stand on their tiles and sort by screen y, so the player walks behind and in front of them
    const place = (key: string, prop: Prop, x: number, y: number, depthY?: number) => {
      if (!this.textures.exists(key)) this.textures.addCanvas(key, prop.canvas);
      const img = this.add.image(x, y, key).setOrigin(prop.ax / prop.canvas.width, prop.ay / prop.canvas.height).setDepth(depthY ?? y);
      // trees and palms sway in the wind (vertex shader, batched)
      if (this.gpu && /^(tree|palm)-/.test(key)) img.setPipeline('Wind');
      return img;
    };
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        const t = m.tiles[y][x];
        const c = this.iso.center(x, y);
        if (t === 'T') {
          const v = (x * 7 + y * 13) % 3;
          if (m.theme === 'volcanic' || m.theme === 'highland' || m.theme === 'sanctum') {
            place(`tree-${m.theme}${v % 2}`, biomeTreeProp(m.theme, v), c.x, c.y + 4);
          } else {
            // the Dusk Thicket grows dark trees
            const dark = m.areas.some((a) => a.name === 'Dusk Thicket' && x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1);
            place(`tree-${dark ? 'd' : 'l'}${v}`, treeProp(dark, v), c.x, c.y + 4);
          }
        }
        else if (t === 'R') place(`ruin-${m.theme}`, ruinPillarProp(m.theme), c.x, c.y + 4); else if (t === 'S') place('sign', signProp(), c.x, c.y + 4);
        else if (t === 'P') { const v = (x * 5 + y) % 2; place(`palm-${v}`, palmProp(v), c.x, c.y + 4); }
        else if (t === 'D') {
          place(`gate-${m.theme}`, gateProp(m.theme === 'coast'), c.x, c.y + 4);
          const gate = m.npcs.find((n) => n.role === 'dungeon');
          if (gate) this.npcLabels.push({ x: c.x, y: c.y, labels: [this.add.text(c.x, c.y - 100, `⛰ ${gate.name}`, nameStyle('#ffb86a', 12)).setOrigin(0.5, 1).setDepth(200000)] });
        }
        else if (t === 'O') {
          place('waystone', waystoneProp(), c.x, c.y + 4);
          if (m.waystone) this.npcLabels.push({ x: c.x, y: c.y, labels: [this.add.text(c.x, c.y - 96, m.waystone.name, nameStyle('#9fe8ff', 11)).setOrigin(0.5, 1).setDepth(200000)] });
        }
      }
    }
    // duel grounds: a marked square on the ground with a banner
    if (m.duel) {
      const d = m.duel;
      const top = this.iso.center(d.x0, d.y0), right = this.iso.center(d.x1, d.y0), bottom = this.iso.center(d.x1, d.y1), left = this.iso.center(d.x0, d.y1);
      const pts = [top.x, top.y - TW / 4, right.x + TW / 2, right.y, bottom.x, bottom.y + TW / 4, left.x - TW / 2, left.y];
      const g = this.add.graphics().setDepth(-998);
      const poly = [0, 2, 4, 6].map((i) => new Phaser.Geom.Point(pts[i], pts[i + 1]));
      g.fillStyle(0xc0392b, 0.16).fillPoints(poly, true);
      g.lineStyle(3, 0xffc94a, 0.85).strokePoints(poly, true);
      const mid = this.iso.center((d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2);
      this.npcLabels.push({ x: mid.x, y: mid.y, labels: [this.add.text(mid.x, mid.y - 30, `⚔ ${d.name}`, nameStyle('#ffc94a', 14)).setOrigin(0.5, 1).setDepth(200000)] });
    }
    // region exits: a glowing marker with where the road goes (red while your level is too low)
    for (const [k, wp] of Object.entries(m.warps)) {
      const [wx, wy] = k.split(',').map(Number);
      const c = this.iso.center(wx, wy);
      const locked = !!wp.minLevel && (store.char?.level ?? 1) < wp.minLevel;
      place(`warp-${locked ? 'l' : 'o'}`, warpMarkerProp(locked), c.x, c.y + 4);
      const name = wp.label ?? store.data.maps[wp.map]?.name ?? wp.map;
      const text = `→ ${name}${wp.minLevel ? ` (Lv ${wp.minLevel}+)` : ''}`;
      this.npcLabels.push({ x: c.x, y: c.y, labels: [this.add.text(c.x, c.y - 56, text, nameStyle(locked ? '#ff9a7a' : '#9fe8ff', 11)).setOrigin(0.5, 1).setDepth(200000)] });
    }
    for (const hs of this.iso.houses) {
      const foot = this.iso.center(hs.x + hs.w - 0.5, hs.y + hs.h - 0.5); // bottom corner of the footprint
      const v = (hs.x + hs.y) % 2;
      place(`house-${hs.w}x${hs.h}-v${v}`, houseProp(hs.w, hs.h, v), foot.x, foot.y, foot.y - 2);
    }
    // town & harbor scenery: glowing streetlamps, cargo crates, flower beds, noticeboards
    for (const d of this.iso.decor) {
      if (d.kind === 'lamp') {
        place('decor-lamp', lampProp(), d.x, d.y, d.depthY);
        const glow = this.add.circle(d.x + 15, d.y - 50, 22, 0xffd27a, 0.14).setBlendMode(Phaser.BlendModes.ADD).setDepth(d.depthY + 1);
        this.tweens.add({ targets: glow, alpha: { from: 0.09, to: 0.2 }, scale: { from: 0.92, to: 1.08 }, duration: 1800 + Math.random() * 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      } else if (d.kind === 'crates') place('decor-crates', cratesProp(), d.x, d.y, d.depthY);
      else if (d.kind === 'flowers') place('decor-flowers', flowerBedProp(), d.x, d.y, d.depthY);
      else if (d.kind === 'board') place('decor-board', noticeboardProp(), d.x, d.y, d.depthY);
    }
    // gentle rising chimney smoke wisps on cottages
    for (const ch of this.iso.chimneys) {
      for (let i = 0; i < 3; i++) {
        const puff = this.add.circle(ch.x, ch.y, 4.5, 0xf2eee6, 0).setDepth(190000);
        const rise = () => {
          if (!puff.active) return;
          puff.setPosition(ch.x + (Math.random() - 0.5) * 3, ch.y).setScale(0.6).setAlpha(0.32);
          this.tweens.add({
            targets: puff, x: ch.x + 14 + Math.random() * 10, y: ch.y - 34 - Math.random() * 14,
            scale: 2.1, alpha: 0, duration: 2800 + Math.random() * 900, ease: 'Sine.out',
            onComplete: () => rise(),
          });
        };
        this.time.delayedCall(i * 950 + Math.random() * 400, rise);
      }
    }
    // sunlit floating pollen / sea-breeze motes drifting over the world
    const moteCol = { coast: 0xe6f8ff, volcanic: 0xff9848, highland: 0xd0f4ff, sanctum: 0xd8c4ff, meadow: 0xfff4bc }[m.theme] ?? 0xfff4bc;
    for (let i = 0; i < 18; i++) {
      const mx = Math.random() * this.scale.width, my = Math.random() * this.scale.height;
      const mote = this.add.circle(mx, my, 1.4 + Math.random() * 1.4, moteCol, 0.42).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(149000);
      const drift = () => {
        if (!mote.active) return;
        this.tweens.add({
          targets: mote, x: mote.x + (Math.random() - 0.3) * 70, y: mote.y - 18 - Math.random() * 30,
          alpha: { from: 0.45, to: 0.08 }, duration: 3200 + Math.random() * 2400, ease: 'Sine.inOut',
          onComplete: () => {
            if (!mote.active) return;
            if (mote.x < -10 || mote.x > this.scale.width + 10 || mote.y < -10) mote.setPosition(Math.random() * this.scale.width, this.scale.height + 6);
            drift();
          },
        });
      };
      this.time.delayedCall(Math.random() * 1800, drift);
    }
    this.overlay.onMapReady(this.iso, m);
    await Promise.all(m.npcs.filter((n) => !(n.bossId && BOSS_CORE[n.bossId]) && n.role !== 'dungeon').map(async (n) => {
      const key = await npcChibi(this, n.char);
      const c = this.iso.center(n.x, n.y);
      const img = this.add.image(c.x, c.y + 2, key).setOrigin(0.5, CHIBI_ORIGIN_Y).setScale(CHIBI_SCALE).setDepth(c.y);
      this.npcSprites.push({ img, phase: (n.x * 1.7 + n.y * 2.3) % 6.28 });
      const info = NPC_CHIBI[n.char];
      const labels = [this.add.text(c.x, c.y - 88, n.name, nameStyle('#e6f5b8')).setOrigin(0.5, 1).setDepth(200000)];
      if (info) labels.push(this.add.text(c.x, c.y - 104, `« ${info.title} »`, nameStyle('#ffd86a', 11)).setOrigin(0.5, 1).setDepth(200000));
      this.npcLabels.push({ x: c.x, y: c.y, labels });
      const mark = this.add.image(c.x, c.y - (info ? 124 : 108), 'quest-bubble-offer').setOrigin(0.5, 1).setDepth(200002).setVisible(false);
      this.tweens.add({ targets: mark, y: mark.y - 5, duration: 680, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.marks.push({ id: n.id, img: mark });
    }));
    this.refreshMarks();

    const c = store.char!;
    this.px = c.x;
    this.py = c.y;
    this.facing = c.facing ?? 'down';
    await this.makePlayerLook();
    const p0 = this.iso.center(c.x, c.y);
    this.player = this.add.image(p0.x, p0.y + 2, this.frameKey(this.facing, 0)).setOrigin(0.5, CHIBI_ORIGIN_Y).setScale(CHIBI_SCALE).setDepth(p0.y + 1);
    if (this.gpu) this.player.setPostPipeline(RimFX);
    this.nameTag = this.add.text(0, 0, '', nameStyle('#ffffff')).setOrigin(0.5, 1).setDepth(200001);
    this.titleTag = this.add.text(0, 0, '', nameStyle('#ffd23f', 12)).setOrigin(0.5, 1).setDepth(200001);
    this.refreshTags();
    this.makeGuide();
    this.others = new OtherPlayers(this, this.iso, m.id);
    this.cameras.main.setBounds(0, -120, this.iso.width, this.iso.height + 120);
    this.cameras.main.startFollow(this.player, false, 0.16, 0.16, 0, 20);
    this.cameras.main.setBackgroundColor({ coast: '#2f7fae', volcanic: '#2a1410', highland: '#5a7a90', sanctum: '#120c28', meadow: '#2a4a5e' }[m.theme] ?? '#2a4a5e');
    this.dayNight();
    this.overlay.setArea(c.area);
    this.overlay.show(true);
    this.overlay.onMoved();
    this.cameras.main.fadeIn(200, 0, 0, 0);

    const kb = this.input.keyboard!;
    kb.removeAllKeys(true);
    this.keys = kb.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,SPACE,ENTER,E,SHIFT') as Record<string, Phaser.Input.Keyboard.Key>;
    kb.removeCapture('W,A,S,D,E,SPACE,ENTER');
    const act = () => this.action();
    this.keys.SPACE.on('down', act);
    this.keys.ENTER.on('down', act);
    this.keys.E.on('down', act);
    this.overlay.onAction = act;
    this.moving = false;
    this.route = [];
    // tap: walk to the spot. Drag: move the camera to look around. Press and hold still: keep walking toward the pointer.
    this.input.off('pointerdown');
    this.input.off('pointermove');
    this.looking = false;
    this.input.off('pointerup');
    this.input.off('pointerupoutside');
    this.hold = null;
    // dev only: lets the browser console inspect the scene
    if (import.meta.env.DEV) (window as unknown as { __world?: WorldScene }).__world = this;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.hold = { p, at: this.time.now, x: p.x, y: p.y, steering: false, panning: false, walking: this.route.length > 0 || this.moving }; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const h = this.hold;
      if (!h || h.p !== p || !p.isDown || h.steering) return;
      if (!h.panning) {
        if (Math.hypot(p.x - h.x, p.y - h.y) < 10) return;
        h.panning = true;
        this.looking = true;
        this.cameras.main.stopFollow();
      }
      const cam = this.cameras.main;
      cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
      cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
    });
    const release = (p: Phaser.Input.Pointer) => {
      const h = this.hold;
      this.hold = null;
      if (!h || h.p !== p || h.steering || h.panning) return;
      // after looking around, a tap on your own hero brings the camera back to them
      if (this.looking && this.player?.getBounds().contains(p.worldX, p.worldY)) { this.recenter(); return; }
      this.clickTo(p.worldX, p.worldY);
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);

    if (!this.wired) {
      // scene-level listeners survive restarts, so they are added once
      this.wired = true;
      this.events.on(Phaser.Scenes.Events.WAKE, () => { this.syncFromStore(); this.overlay.onMoved(); });
      const off = store.onChange(() => { if (!this.player) return; void this.makePlayerLook(); this.refreshTags(); this.refreshMarks(); this.refreshGuide(); });
      this.events.once(Phaser.Scenes.Events.DESTROY, off);
    }

    // boss creatures waiting on the map (async art load last, so nothing above waits on it)
    for (const a of m.npcs.filter((n) => n.bossId && BOSS_CORE[n.bossId])) {
      const key = await creatureTexture(this, BOSS_CORE[a.bossId!], true, 128);
      if (!this.sys.isActive()) return;
      const ac = this.iso.center(a.x, a.y);
      const img = this.add.image(ac.x, ac.y + 4, key).setOrigin(0.5, 0.9).setDisplaySize(TW * 1.5, TW * 1.5).setDepth(ac.y);
      if (store.char?.flags[`caught_${a.bossId}`]) img.setAlpha(0.25);
      if (a.char === 'Y') this.tweens.add({ targets: img, y: img.y - 4, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.add.text(ac.x, ac.y - TW * 1.3, '!', { fontFamily: 'Cinzel', fontSize: '22px', color: '#f5d98c', stroke: '#2a1a10', strokeThickness: 4 }).setOrigin(0.5).setDepth(100000);
    }
  }

  /** Re-place the player from the server state (after a battle, a loss teleports you home). */
  private syncFromStore() {
    const c = store.char;
    if (!c || !this.player) return;
    if (c.mapId !== this.mapId) { this.scene.restart(); return; }
    this.px = c.x;
    this.py = c.y;
    const p = this.iso.center(c.x, c.y);
    this.player.setPosition(p.x, p.y + 2).setDepth(p.y + 1);
    this.overlay.setArea(c.area);
    this.overlay.show(true);
    this.moving = false;
    this.stepActive = false;
    this.waitingNet = false;
  }

  private plPrefix = 'pl';
  private wired = false;
  private mapId = '';
  private marks: { id: string; img: Phaser.GameObjects.Image }[] = [];
  private map(): MapView { return store.data.maps[store.char!.mapId]; }

  /** Parchment-and-gold speech bubbles for quest offers (!) and turn-ins (?). */
  private ensureQuestBubbles() {
    for (const [key, sym, fill, accent] of [
      ['quest-bubble-offer', '!', '#f7ebd0', '#c87e14'],
      ['quest-bubble-turnin', '?', '#e6f7ff', '#1a88b8'],
    ] as const) {
      if (this.textures.exists(key)) continue;
      const cv = document.createElement('canvas');
      cv.width = 40; cv.height = 44;
      const g = cv.getContext('2d')!;
      // drop shadow
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.beginPath(); g.ellipse(20, 40, 11, 3.5, 0, 0, Math.PI * 2); g.fill();
      // rounded speech bubble with gold trim + bottom pointer
      g.fillStyle = fill;
      g.strokeStyle = '#9a6b24';
      g.lineWidth = 2.4;
      g.beginPath();
      g.roundRect(4, 3, 32, 28, 9);
      g.fill(); g.stroke();
      g.beginPath();
      g.moveTo(15, 30); g.lineTo(20, 38); g.lineTo(25, 30); g.closePath();
      g.fill(); g.stroke();
      g.fillStyle = fill; g.fillRect(14, 27, 12, 4);
      // inner parchment glow + crisp symbol
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1;
      g.beginPath(); g.roundRect(6.5, 5.5, 27, 23, 7); g.stroke();
      g.fillStyle = accent;
      g.font = '900 20px Cinzel, Georgia, serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(sym, 20, 18);
      this.textures.addCanvas(key, cv);
    }
  }

  /** Parchment quest bubble over NPCs with a quest to offer (!) or ready to hand in (?). */
  private refreshMarks() {
    const c = store.char;
    if (!c) return;
    for (const mk of this.marks) {
      if (!mk.img.active) continue;
      const m = npcQuestMark(mk.id, c.level, c.questStates);
      if (!m) { mk.img.setVisible(false); continue; }
      mk.img.setTexture(m === '?' ? 'quest-bubble-turnin' : 'quest-bubble-offer').setVisible(true);
    }
  }

  /** A soft tint that follows the player's local clock: warm at dawn and dusk, deep blue at night. */
  private dayNight() {
    const shade = this.add.rectangle(0, 0, 10, 10, 0x000000, 0).setOrigin(0).setScrollFactor(0).setDepth(150000);
    const apply = () => {
      if (!shade.active) return;
      shade.setSize(this.scale.width, this.scale.height);
      const hr = new Date().getHours() + new Date().getMinutes() / 60;
      const [color, alpha] = hr < 5 || hr >= 20.5 ? [0x1a2a5a, 0.12] : hr < 7 ? [0xff9a5a, 0.1] : hr >= 18 ? [0xff7a3a, hr >= 19.5 ? 0.14 : 0.08] : [0x000000, 0];
      shade.setFillStyle(color, alpha);
    };
    apply();
    this.scale.on('resize', apply);
    const t = window.setInterval(apply, 60_000);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { clearInterval(t); this.scale.off('resize', apply); });
  }

  /** Server moved us to another map: reload the scene around the new map. */
  private async changeMap() {
    await refreshChar();
    this.overlay.show(false);
    this.cameras.main.fadeOut(200, 0, 0, 0);
    setTimeout(() => this.scene.restart(), 220);
  }
  private npcLabels: { x: number; y: number; labels: Phaser.GameObjects.Text[] }[] = [];
  private nameTag?: Phaser.GameObjects.Text;
  private titleTag?: Phaser.GameObjects.Text;

  private frameKey(dir: Dir, frame: number) { return `${this.plPrefix}-${dir}-${frame}`; }

  /** Builds the player's chibi frames from their appearance and class (rebuilt if either changes). */
  private async makePlayerLook() {
    const c = store.char;
    if (!c) return;
    const key = JSON.stringify([c.appearance, c.classId]);
    if (key === this.lookKey) return;
    this.lookKey = key;
    let hsh = 0;
    for (const ch of key) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
    const prefix = `pl${(hsh >>> 0).toString(36)}`;
    await chibiTextures(this, prefix, playerChibi(c.appearance, c.classId));
    this.plPrefix = prefix;
    this.player?.setTexture(this.frameKey(this.facing, 0));
  }

  private refreshTags() {
    const c = store.char;
    if (!c || !this.nameTag || !this.titleTag) return;
    this.nameTag.setText(`${c.name}  Lv.${c.level}`);
    this.titleTag.setText(c.title ? `« ${c.title} »` : '');
    this.placeTags();
  }
  private placeTags() {
    if (!this.player || !this.nameTag || !this.titleTag) return;
    this.nameTag.setPosition(this.player.x, this.player.y - 90);
    this.titleTag.setPosition(this.player.x, this.player.y - 106);
    // Fade NPC labels the player is standing over, so the two sets don't pile up.
    for (const n of this.npcLabels) {
      const near = Math.abs(n.x - this.player.x) < 110 && Math.abs(n.y - this.player.y) < 40;
      for (const t of n.labels) t.setAlpha(near ? 0.18 : 1);
    }
  }

  // ------------------------------------------------------------------ quest guide: gold arrow at your feet + marker over the goal
  private makeGuide() {
    if (!this.textures.exists('guide-arrow')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0x2a1606, 1).fillTriangle(4, 4, 44, 18, 4, 32).fillStyle(0x2a1606, 1).fillRect(0, 12, 16, 12);
      g.fillStyle(0xffd86a, 1).fillTriangle(8, 8, 38, 18, 8, 28);
      g.fillStyle(0xfff3c0, 1).fillTriangle(10, 11, 30, 17, 10, 17);
      g.generateTexture('guide-arrow', 48, 36);
      g.clear();
      g.fillStyle(0x2a1606, 1).fillRect(10, 0, 16, 20).fillTriangle(0, 18, 36, 18, 18, 42);
      g.fillStyle(0xffd86a, 1).fillRect(13, 3, 10, 18).fillTriangle(5, 21, 31, 21, 18, 37);
      g.fillStyle(0xfff3c0, 1).fillRect(14, 4, 4, 15);
      g.generateTexture('guide-mark', 36, 44);
      g.destroy();
    }
    this.guideRing = this.add.ellipse(0, 0, TW * 0.9, TW * 0.45).setStrokeStyle(3, 0xffd86a, 0.9).setFillStyle(0xffd86a, 0.12).setDepth(5).setVisible(false);
    this.tweens.add({ targets: this.guideRing, scale: 1.25, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.guideMark = this.add.image(0, 0, 'guide-mark').setOrigin(0.5, 1).setDepth(200003).setVisible(false);
    this.guideArrow = this.add.image(0, 0, 'guide-arrow').setOrigin(0.3, 0.5).setDepth(150001).setAlpha(0.95).setVisible(false);
    this.refreshGuide();
  }

  private refreshGuide() {
    const c = store.char;
    if (!c || !this.guideMark || !this.iso) return;
    const goal = currentGoal({ ...c, x: this.px, y: this.py });
    publishGoal(goal);
    const spot = goal?.spot;
    const here = spot && Math.abs(spot.x - this.px) + Math.abs(spot.y - this.py) <= 1 && !spot.npc;
    if (!spot || here) { this.guideAt = null; this.guideMark.setVisible(false); this.guideRing?.setVisible(false); return; }
    const p = this.iso.center(spot.x, spot.y);
    this.guideAt = { x: p.x, y: p.y };
    const top = p.y - (spot.npc ? 140 : 46);
    this.tweens.killTweensOf(this.guideMark);
    this.guideMark.setPosition(p.x, top).setVisible(true);
    this.tweens.add({ targets: this.guideMark, y: top - 10, duration: 550, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.guideRing?.setPosition(p.x, p.y + 2).setVisible(true);
  }

  private placeGuide() {
    const a = this.guideArrow;
    if (!a || !this.player) return;
    const t = this.guideAt;
    const dx = t ? t.x - this.player.x : 0, dy = t ? t.y - this.player.y : 0;
    if (!t || Math.hypot(dx, dy) < TW * 0.9) { a.setVisible(false); return; }
    // orbit the feet on a flat ellipse, pointing at the goal
    const ang = Math.atan2(dy, dx);
    const bob = Math.sin(this.time.now / 180) * 3;
    a.setVisible(true).setRotation(ang).setPosition(this.player.x + Math.cos(ang) * (30 + bob), this.player.y - 6 + Math.sin(ang) * (16 + bob * 0.5));
  }

  private blocked() {
    return this.moving || this.overlay.talking || !!drawerOpen() || modalOpen() || store.busy || !this.scene.isActive();
  }

  update(_time: number, deltaMs: number) {
    const dt = Math.min(0.05, deltaMs / 1000);
    this.animatePlayer(dt);
    this.placeTags();
    this.placeGuide();
    this.others?.place(dt);
    if (this.player) this.overlay.onHeroPos(this.player.x, this.player.y);
    if (!this.player || this.blocked()) return;
    this.pumpMove();
  }

  /** Picks the next movement input (keys, held touch/mouse, or click-to-walk route) and starts it immediately. */
  private pumpMove() {
    if (!this.player || this.blocked()) return;
    const k = this.keys;
    const dir: Dir | null = (k.UP.isDown || k.W.isDown) ? 'up' : (k.DOWN.isDown || k.S.isDown) ? 'down'
      : (k.LEFT.isDown || k.A.isDown) ? 'left' : (k.RIGHT.isDown || k.D.isDown) ? 'right' : this.overlay.held;
    if (dir) { this.route = []; this.routeTalk = null; void this.step(dir); return; }
    const steer = this.steerDir();
    if (steer) { this.route = []; this.routeTalk = null; void this.step(steer); return; }
    if (!this.route.length) return;
    // a battle, warp or server correction moved us somewhere unexpected: drop the rest of the route
    if (!this.routeAt || this.routeAt.x !== this.px || this.routeAt.y !== this.py) { this.endRoute(); return; }
    const next = this.route.shift()!;
    const [ddx, ddy] = DIRS[next];
    this.routeAt = { x: this.px + ddx, y: this.py + ddy };
    void this.step(next).then(() => {
      if (this.route.length || !this.routeTalk) return;
      const t = this.routeTalk;
      this.routeTalk = null;
      this.endRoute();
      // face whoever we walked up to and talk to them
      const face = (Object.entries(DIRS) as [Dir, [number, number]][]).find(([, [ax, ay]]) => this.px + ax === t.x && this.py + ay === t.y)?.[0];
      if (face) { this.facing = face; this.player.setTexture(this.frameKey(face, 0)); setTimeout(() => this.action(), 60); }
    });
  }

  /** Per-frame elastic body motion: squash-and-stretch on steps, rhythmic sway, run lean, turn squash, and idle breathing. */
  private animatePlayer(dt: number) {
    if (!this.player?.active) return;
    this.idleClock += dt;
    // if a network step takes slightly longer than the tween, keep the stride flowing softly instead of freezing
    if (this.waitingNet) {
      this.visualPhase += dt * (this.stepRun ? 2.6 : 1.7);
      this.player.setTexture(strideKey(this, this.plPrefix, this.facing, this.visualPhase, this.stepRun));
    }
    const targetMove = this.stepActive || this.waitingNet ? 1 : 0;
    const targetRun = targetMove && this.stepRun ? 1 : 0;
    this.animBlend += (targetMove - this.animBlend) * Math.min(1, dt * (targetMove ? 14 : 8));
    this.runBlend += (targetRun - this.runBlend) * Math.min(1, dt * 8);

    const m = this.animBlend;
    const r = this.runBlend;
    const idle = 1 - m;

    // gentle breathing while standing still
    const breathe = Math.sin(this.idleClock * 2.5) * 0.016 * idle;
    let sx = 1 - breathe * 0.6;
    let sy = 1 + breathe;

    // squash on footfall, stretch when passing through mid-stride
    const phi = this.visualPhase * Math.PI;
    const contact = Math.abs(Math.sin(phi));
    const squash = (0.042 + 0.038 * r) * (contact * 2 - 1) * m;
    sy *= 1 - squash;
    sx *= 1 + squash * 0.75;

    // quick horizontal squash when turning left <-> right
    if (this.turnSquash < 1) {
      this.turnSquash = Math.min(1, this.turnSquash + dt * 9);
      sx *= 0.45 + 0.55 * Math.abs(Math.cos(this.turnSquash * Math.PI));
    }

    // rhythmic sway + directional lean into the walk/run
    const sway = Math.sin(phi) * (2.2 + 2.0 * r) * m;
    const dirSign = this.facing === 'right' ? 1 : this.facing === 'left' ? -1 : 0;
    const targetAng = sway + dirSign * (1.2 + 3.0 * r) * m;
    this.leanAngle += (targetAng - this.leanAngle) * Math.min(1, dt * 14);

    this.player.setScale(CHIBI_SCALE * sx, CHIBI_SCALE * sy).setAngle(this.leanAngle);
    // subtle idle breathing on nearby town NPCs so villagers feel alive
    for (const n of this.npcSprites) {
      if (!n.img.active) continue;
      const nb = Math.sin(this.idleClock * 2.1 + n.phase) * 0.014;
      n.img.setScale(CHIBI_SCALE * (1 - nb * 0.5), CHIBI_SCALE * (1 + nb));
    }
  }

  /** After a drag, the camera stays where it was left (even while walking) until you click your own hero. */
  private recenter() {
    if (!this.looking || !this.player) return;
    this.looking = false;
    const cam = this.cameras.main;
    cam.startFollow(this.player, false, 0.08, 0.08, 0, 20); // a slow glide back...
    this.time.delayedCall(800, () => { if (!this.looking) cam.setLerp(0.16, 0.16); }); // ...then the usual follow
  }

  /** Held pointer: after a short hold or a drag, walk one tile at a time toward wherever it points. */
  private steerDir(): Dir | null {
    const h = this.hold;
    if (!h) return null;
    if (!h.p.isDown || this.overlay.talking || drawerOpen() || modalOpen() || store.busy) { if (!h.p.isDown) this.hold = null; return null; }
    if (h.panning || h.walking) return null;
    if (!h.steering) {
      if (this.time.now - h.at < 300) return null;
      h.steering = true;
      this.endRoute();
    }
    // the camera follows us, so turn the screen point into a world point every frame
    const w = this.cameras.main.getWorldPoint(h.p.x, h.p.y);
    const t = this.tileAt(w.x, w.y);
    const dx = t.x - this.px, dy = t.y - this.py;
    if (!dx && !dy) return null;
    // walk around people, houses and walls: first step of the shortest path to the pointed tile (or beside it)
    const m = this.map();
    if (t.x >= 0 && t.y >= 0 && t.x < m.width && t.y < m.height) {
      const goals = this.solid(t.x, t.y)
        ? Object.values(DIRS).map(([ax, ay]) => ({ x: t.x + ax, y: t.y + ay })).filter((g) => !this.solid(g.x, g.y))
        : [t];
      const path = goals.length ? this.findPath(goals) : null;
      if (path) return path[0] ?? null;
    }
    // off the map or unreachable: head straight that way
    const along: Dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    const other: Dir | null = Math.abs(dx) >= Math.abs(dy) ? (dy ? (dy > 0 ? 'down' : 'up') : null) : (dx ? (dx > 0 ? 'right' : 'left') : null);
    // slide around a wall when the straight way is blocked
    const open = (d: Dir) => { const [ax, ay] = DIRS[d]; return !this.solid(this.px + ax, this.py + ay); };
    return open(along) || !other || !open(other) ? along : other;
  }

  // ------------------------------------------------------------------ click / tap to walk
  private tileAt(wx: number, wy: number) {
    const u = (wx - this.iso.ox) / (TW / 2), v = (wy - this.iso.oy) / (TW / 4);
    return { x: Math.floor((u + v) / 2), y: Math.floor((v - u) / 2) };
  }

  private clickTo(wx: number, wy: number) {
    if (!this.player || this.overlay.talking || drawerOpen() || modalOpen() || store.busy) return;
    const m = this.map();
    // a click anywhere on a villager's figure (not just their feet) means them; the nearest one wins
    const hit = m.npcs
      .map((n) => ({ n, c: this.iso.center(n.x, n.y) }))
      .filter(({ c }) => Math.abs(wx - c.x) < TW * 0.42 && wy < c.y + TW * 0.25 && wy > c.y - TW * 1.7)
      .sort((a, b) => Math.abs(wx - a.c.x) - Math.abs(wx - b.c.x))[0];
    const t = hit ? { x: hit.n.x, y: hit.n.y } : this.tileAt(wx, wy);
    if (t.x < 0 || t.y < 0 || t.x >= m.width || t.y >= m.height) return;
    const ch = m.tiles[t.y][t.x];
    const talk = TALKABLE.includes(ch);
    // walk onto the tile, or for an NPC / sign / wall, to the nearest open tile beside it
    const goals = this.solid(t.x, t.y)
      ? (Object.values(DIRS)).map(([ax, ay]) => ({ x: t.x + ax, y: t.y + ay })).filter((g) => !this.solid(g.x, g.y))
      : [t];
    if (!goals.length) return;
    const path = this.findPath(goals);
    if (!path) return;
    this.route = path;
    this.routeAt = { x: this.px, y: this.py };
    this.routeTalk = talk ? t : null;
    this.showClick(t.x, t.y);
    if (!path.length && talk) { this.route = []; const face = (Object.entries(DIRS) as [Dir, [number, number]][]).find(([, [ax, ay]]) => this.px + ax === t.x && this.py + ay === t.y)?.[0];
      if (face && !this.blocked()) { this.facing = face; this.player.setTexture(this.frameKey(face, 0)); this.action(); } this.routeTalk = null; }
  }

  /** Breadth-first search over walkable tiles from where we stand to the nearest goal. */
  private findPath(goals: { x: number; y: number }[]): Dir[] | null {
    const m = this.map();
    const key = (x: number, y: number) => y * m.width + x;
    const want = new Set(goals.map((g) => key(g.x, g.y)));
    const from = new Map<number, [number, Dir]>();
    const start = key(this.px, this.py);
    if (want.has(start)) return [];
    const queue = [[this.px, this.py]];
    from.set(start, [-1, 'down']);
    while (queue.length) {
      const [x, y] = queue.shift()!;
      for (const [d, [ax, ay]] of Object.entries(DIRS) as [Dir, [number, number]][]) {
        const nx = x + ax, ny = y + ay, k = key(nx, ny);
        if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height || from.has(k) || this.solid(nx, ny)) continue;
        from.set(k, [key(x, y), d]);
        if (want.has(k)) {
          const out: Dir[] = [];
          for (let c = k; c !== start; c = from.get(c)![0]) out.unshift(from.get(c)![1]);
          return out;
        }
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  private showClick(x: number, y: number) {
    const c = this.iso.center(x, y);
    this.clickMark?.destroy();
    const r = this.add.ellipse(c.x, c.y, TW * 0.7, TW * 0.35).setStrokeStyle(2.5, 0xfff0b0, 0.95).setFillStyle(0xfff0b0, 0.15).setDepth(6);
    this.clickMark = r;
    this.tweens.add({ targets: r, scale: 0.4, alpha: 0, duration: 550, ease: 'Quad.in', onComplete: () => r.destroy() });
  }

  private endRoute() { this.route = []; this.routeAt = null; }

  private solid(x: number, y: number) {
    const m = this.map();
    const t = m.tiles[y]?.[x];
    return t === undefined || m.solid.includes(t);
  }

  private async step(dir: Dir) {
    this.moving = true;
    clearTimeout(this.idleTimer);
    const prevFacing = this.facing;
    const turned = dir !== prevFacing;
    if ((prevFacing === 'left' && dir === 'right') || (prevFacing === 'right' && dir === 'left')) this.turnSquash = 0;
    this.facing = dir;
    const [dx, dy] = DIRS[dir];
    const nx = this.px + dx, ny = this.py + dy;
    if (this.solid(nx, ny)) {
      // just turn; no server call needed to face a wall
      this.stepActive = false;
      this.stepStreak = 0;
      this.waitingNet = false;
      this.player.setTexture(this.frameKey(dir, 0));
      setTimeout(() => (this.moving = false), 90);
      return;
    }
    // natural walk -> run flow: first 2 steps walk calmly, 3rd+ continuous step accelerates smoothly into a run (or hold Shift / long click)
    const run = this.keys.SHIFT?.isDown || this.route.length >= 4 || this.stepStreak >= 2;
    this.stepStreak++;
    this.stepActive = true;
    this.stepRun = run;
    this.waitingNet = false;
    if (turned) this.player.setTexture(strideKey(this, this.plPrefix, dir, this.stridePhase, run));
    const start = this.stridePhase;
    let last = start;
    let netDone = false;
    const stepReq = api.step(dir).finally(() => { netDone = true; this.waitingNet = false; });
    const tween = Promise.race([
      new Promise<void>((res) => {
        const to = this.iso.center(nx, ny);
        this.tweens.add({
          targets: this.player, x: to.x, y: to.y + 2, duration: run ? 142 : 200,
          onUpdate: (tw) => {
            const ph = start + tw.progress;
            this.visualPhase = ph;
            if (isFootfall(last, ph)) { this.dust(run, dir); sfx.step(run); }
            last = ph;
            this.player.setDepth(this.player.y - 1).setTexture(strideKey(this, this.plPrefix, dir, ph, run));
          },
          onComplete: () => {
            this.stridePhase = start + 1;
            this.visualPhase = this.stridePhase;
            this.stepActive = false;
            if (!netDone) this.waitingNet = true;
            res();
          },
        });
      }),
      new Promise<void>((res) => setTimeout(() => { this.stepActive = false; res(); }, 340)),
    ]);
    // settle into the standing pose only if no further step follows straight away
    void tween.then(() => {
      this.idleTimer = window.setTimeout(() => {
        if (!this.moving && this.player.active) {
          this.player.setTexture(this.frameKey(this.facing, 0));
          this.stridePhase = 0;
          this.visualPhase = 0;
          this.stepStreak = 0;
        }
      }, 150);
    });
    try {
      const [r] = await Promise.all([stepReq, tween]);
      this.waitingNet = false;
      this.px = r.x;
      this.py = r.y;
      if (r.x !== nx || r.y !== ny) { const p = this.iso.center(r.x, r.y); this.player.setPosition(p.x, p.y + 2).setDepth(p.y + 1); }
      this.overlay.setArea(r.area);
      this.overlay.onMoved();
      this.refreshGuide();
      announceQuests(r.quests);
      if (r.warp) { await this.changeMap(); return; }
      if (r.refresh || r.quests?.length) void refreshChar();
      if (r.battle) { this.startBattle(r.battle); return; }
      if (r.dungeon && store.char) { runModal(store.char, (b) => this.startBattle(b)); this.moving = false; return; }
      if (r.lines?.length) { this.overlay.say(r.lines, () => (this.moving = false)); this.moving = false; return; }
    } catch (e) {
      this.waitingNet = false;
      await tween;
      await this.recover(e);
      this.moving = false;
      return;
    }
    this.moving = false;
    // immediately chain the next step on the same tick so continuous walking/running has zero frame gap
    this.pumpMove();
  }

  /** A small puff of dust where a foot lands (footsteps get small feedback only, no shake). */
  private dust(run: boolean, dir: Dir) {
    const p = this.player;
    const [dx, dy] = DIRS[dir];
    // kick dust slightly opposite the isometric travel direction
    const kx = -(dx - dy) * (run ? 10 : 5);
    const ky = -(dx + dy) * (run ? 4 : 2);
    for (let i = 0; i < (run ? 4 : 2); i++) {
      const d = this.add.ellipse(p.x + (Math.random() - 0.5) * 14, p.y - 1, run ? 8 : 6, run ? 3.5 : 2.8, 0xd9c9a0, run ? 0.55 : 0.35).setDepth(p.depth - 0.5);
      this.tweens.add({
        targets: d, scaleX: run ? 2.8 : 2.2, scaleY: run ? 2.2 : 1.8,
        x: d.x + kx + (Math.random() - 0.5) * 6, y: d.y - (run ? 6 : 4) + ky,
        alpha: 0, duration: (run ? 340 : 300) + i * 55, ease: 'Quad.out', onComplete: () => d.destroy(),
      });
    }
  }

  /** On any error, trust the server: re-read position, or join the battle we are already in. */
  private async recover(e: unknown) {
    if (e instanceof ApiError && e.code === 'in_battle') {
      const { battle } = await api.activeBattle();
      if (battle) { this.startBattle(battle); return; }
    }
    if (e instanceof ApiError && e.status !== 429) toast(e.message);
    const c = await refreshChar();
    if (c) this.syncFromStore();
  }

  private action() {
    if (this.overlay.talking) { this.overlay.next(); return; }
    if (this.blocked()) return;
    const [dx, dy] = DIRS[this.facing];
    const x = this.px + dx, y = this.py + dy;
    const t = this.map().tiles[y]?.[x];
    if (!t || !TALKABLE.includes(t)) return;
    this.moving = true;
    api.interact(x, y).then((r) => {
      if (r.refresh || r.quests?.length) void refreshChar();
      announceQuests(r.quests);
      this.overlay.say(r.lines, () => {
        const then = () => {
          if (r.battle) this.startBattle(r.battle);
          else if (r.open === 'evolution') evolutionModal();
          else if (r.open === 'shop' && r.shopId) shopModal(r.shopId);
          else if (r.open === 'forge' && r.shopId) forgeModal(r.shopId);
          else if (r.open === 'dungeon' && r.dungeonId) void dungeonModal(r.dungeonId, (b) => this.startBattle(b));
          else if (r.open === 'travel' && r.waystones) travelModal(r.waystones, (to) => void this.travel(to));
        };
        if (r.offer) questOfferModal(r.offer, then); else then();
      });
      this.moving = false;
    }).catch(async (e) => { this.moving = false; await this.recover(e); });
  }

  private async travel(to: string) {
    this.moving = true;
    try {
      const r = await api.travel(to);
      store.setChar(r.character);
      announceQuests(r.quests);
      this.overlay.show(false);
      this.cameras.main.flash(300, 200, 240, 255);
      setTimeout(() => this.scene.restart(), 320);
    } catch (e) {
      this.moving = false;
      await this.recover(e);
    }
  }

  /** Walks into the guild farm: the world sleeps until you leave it. */
  enterFarm() {
    if (this.moving || store.battle) return;
    this.moving = true;
    this.overlay.show(false);
    this.overlay.onMoved();
    this.cameras.main.fadeOut(250, 26, 15, 8);
    setTimeout(() => {
      this.scene.sleep();
      this.scene.run('farm', {
        onExit: () => {
          this.scene.stop('farm');
          this.scene.wake();
          this.cameras.main.fadeIn(300, 26, 15, 8);
        },
      });
    }, 260);
  }

  startBattle(b: BattleView) {
    this.moving = true;
    store.battle = b;
    this.overlay.show(false);
    this.overlay.onMoved();
    this.cameras.main.flash(250, 255, 246, 200);
    setTimeout(() => {
      this.scene.sleep();
      this.scene.run('battle', { battle: b });
    }, 260);
  }
}

function nameStyle(color: string, size = 13): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: 'Nunito', fontSize: `${size}px`, fontStyle: '800', color, stroke: '#140b05', strokeThickness: 4 };
}

export async function refreshChar() {
  try {
    const { character } = await api.character();
    store.setChar(character);
    return character;
  } catch {
    return null;
  }
}
