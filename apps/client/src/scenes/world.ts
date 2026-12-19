import { currentGoal, publishGoal } from '../ui/guide';
import { sfx } from '../audio/sfx';
import { music } from '../audio/music';
import Phaser from 'phaser';
import { api, ApiError, type BattleView, type Dir, type MapView } from '../api';
import { bankProp, buildIsoWorld, campfireProp, chestProp, cratesProp, dojoProp, flowerBedProp, forgeHallProp, houseProp, lampProp, noticeboardProp, observatoryProp, palmProp, pavilionProp, shrineProp, signProp, tavernProp, tavernTableProp, tavernWallProp, treeProp, TW, watchtowerProp, waystoneProp, gateProp, biomeTreeProp, ruinPillarProp, warpMarkerProp, type BuildingKind, type IsoWorld, type Prop } from '../art/isoWorld';
import cottageUrl from '../art/props/cottage.webp?url';
import tavernUrl from '../art/props/tavern.webp?url';
import forgeUrl from '../art/props/forge.webp?url';
import observatoryUrl from '../art/props/observatory.webp?url';
import watchtowerUrl from '../art/props/watchtower.webp?url';
import pavilionUrl from '../art/props/pavilion.webp?url';
import bankUrl from '../art/props/bank.webp?url';
import dojoUrl from '../art/props/dojo.webp?url';
import treeUrl from '../art/props/tree.webp?url';
import palmUrl from '../art/props/palm.webp?url';
import lampUrl from '../art/props/lamp.webp?url';
import chestUrl from '../art/props/chest.webp?url';
import shrineUrl from '../art/props/shrine.webp?url';
import waystoneUrl from '../art/props/waystone.webp?url';
import campfireUrl from '../art/props/campfire.webp?url';

const WORLD_PROP_ART = {
  tree: { url: treeUrl, w: 96, h: 112, oy: 0.96 },
  palm: { url: palmUrl, w: 96, h: 112, oy: 0.96 },
  lamp: { url: lampUrl, w: 46, h: 70, oy: 0.96 },
  chest: { url: chestUrl, w: 44, h: 44, oy: 0.93 },
  shrine: { url: shrineUrl, w: 66, h: 96, oy: 0.95 },
  waystone: { url: waystoneUrl, w: 68, h: 98, oy: 0.95 },
  campfire: { url: campfireUrl, w: 48, h: 48, oy: 0.92 },
} as const;
type WorldPropKey = keyof typeof WORLD_PROP_ART;

const BUILDING_ART: Record<BuildingKind, { url: string; scale: number }> = {
  cottage: { url: cottageUrl, scale: 0.58 },
  tavern: { url: tavernUrl, scale: 0.68 },
  forge: { url: forgeUrl, scale: 0.66 },
  observatory: { url: observatoryUrl, scale: 0.72 },
  watchtower: { url: watchtowerUrl, scale: 0.74 },
  pavilion: { url: pavilionUrl, scale: 0.64 },
  bank: { url: bankUrl, scale: 0.68 },
  dojo: { url: dojoUrl, scale: 0.68 },
};
import { h, toast } from '../dom';
import { store } from '../store';
import { drawerOpen, evolutionModal, modalOpen, openDrawer } from '../ui/panels';
import { bankModal } from '../ui/bank';
import { coopModal } from '../ui/coop';
import { GradeFX, installFx, RimFX, WaterFX } from './shaders';
import { CHIBI_ORIGIN_Y, CHIBI_SCALE, chibiTextures, creatureTexture, npcChibi, standingKey } from './tex';
import { ActorAnimator, playLevelUpFx } from './animManager';
import { CharacterAnimator } from './characterAnimator';
import { SmoothIsoCamera, ZoneBorderController } from './cameraZone';
import { HeroCosmeticFx } from './heroCosmetics';
import { isoStepDurationMs } from './movement';
import { NPC_CHIBI, playerChibi } from '../art/chibi';
import { activeCosmeticIdsFromFlags, activeMountFromFlags, BOSS_CORE, canStepGrid, DIR_DELTA, DIR_IDS, dirFromDelta, findPathAStar, mapTileCost, npcQuestMark } from '@wildbond/shared';
import { announceQuests, QuestTracker, questOfferModal, travelModal } from '../ui/quests';
import { forgeModal, shopModal } from '../ui/market';
import { OtherPlayers } from './others';
import { WildRoamers, type RoamerHit } from './roamers';
import { bountyBoardModal, resetBounties } from '../ui/bounties';
import type { Presence } from '../net';
import { dungeonModal, runModal } from '../ui/live';

const DIRS = DIR_DELTA;
const CARDINAL_DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];
const TALKABLE = 'SwBENQKWAOCFPYD1234567$*^bnjosqtxylmukiv';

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
  /** called when the player taps another tamer on the map */
  onSelectPlayer: (p: Presence | null) => void = () => {};
  tracker: QuestTracker;

  constructor(private stage: HTMLElement) {
    stage.append(this.area);
    this.tracker = new QuestTracker(stage);
    const pad = h('div', { class: 'pad', 'aria-label': 'Movement pad' });
    const btns: readonly [Dir, string, string][] = [
      ['up_left', 'ul', '↖'], ['up', 'u', '▲'], ['up_right', 'ur', '↗'],
      ['left', 'l', '◀'], ['right', 'r', '▶'],
      ['down_left', 'dl', '↙'], ['down', 'd', '▼'], ['down_right', 'dr', '↘'],
    ];
    for (const [d, cls, sym] of btns) {
      const b = h('button', { class: cls, 'aria-label': `Move ${d.replace('_', '-')}` }, sym);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.held = d; });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { if (this.held === d) this.held = null; });
      pad.append(b);
    }
    const a = h('button', { class: 'abtn', 'aria-label': 'Talk / interact' }, 'A');
    a.addEventListener('click', () => this.onAction());
    stage.append(pad, a);
  }
  setArea(name: string) {
    if (this.area.textContent === name) return;
    if (!this.area.textContent) {
      this.area.textContent = name;
      return;
    }
    this.area.classList.add('fading');
    window.setTimeout(() => {
      this.area.textContent = name;
      this.area.classList.remove('fading');
    }, 150);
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
  private routeAt: { x: number; y: number } | null = null;
  private routeTalk: { x: number; y: number } | null = null;
  private clickMark?: Phaser.GameObjects.Ellipse;
  private px = 0;
  private py = 0;
  private facing: Dir = 'down';
  private moving = false;
  /** WebGL shaders available */
  private gpu = false;
  private charAnim?: CharacterAnimator;
  private isoCam?: SmoothIsoCamera;
  private zoneCtrl?: ZoneBorderController;
  private gearHalo?: Phaser.GameObjects.Ellipse;
  private heroCosmetics?: HeroCosmeticFx;
  private mountSprite?: Phaser.GameObjects.Image;
  private mountShadow?: Phaser.GameObjects.Ellipse;
  private mountAura?: Phaser.GameObjects.Ellipse;
  private mountSpecies: string | null = null;
  private mountLoading = false;
  private mountPhase = 0;
  private mountMoveBlend = 0;
  private mountLastBob = 0;
  private mountFaceSign: -1 | 1 = 1;
  private mountLastLanding = -1;
  private mountBaseScale = 1;
  private knownLevel = 0;
  private stepActive = false;
  private stepRun = false;
  private stepStreak = 0;
  private stepGoal: { x: number; y: number } | null = null;
  private idleTimer = 0;
  private npcSprites: { anim: ActorAnimator }[] = [];
  private nightLights: { obj: Phaser.GameObjects.Arc | Phaser.GameObjects.Ellipse; dayA: number; nightA: number }[] = [];
  private boards: { x: number; y: number }[] = [];
  private roamers?: WildRoamers;
  private routeRoamer: RoamerHit | null = null;
  private engagingRoamer = false;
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
    this.nightLights = [];
    this.boards = [];
    this.routeRoamer = null;
    this.engagingRoamer = false;
    this.marks = [];
    this.heroCosmetics?.destroy();
    this.heroCosmetics = undefined;
    this.mountSprite = undefined;
    this.mountShadow = undefined;
    this.mountAura = undefined;
    this.mountSpecies = null;
    this.mountLoading = false;
    this.mountPhase = 0;
    this.mountMoveBlend = 0;
    this.mountLastBob = 0;
    this.mountFaceSign = 1;
    this.mountLastLanding = -1;
    this.mountBaseScale = 1;
    this.ensureQuestBubbles();
    const m = this.map();
    this.mapId = m.id;
    // ground: slice into <=2048x2048 chunks so 3x expanded maps stay fast on mobile GPUs (MAX_TEXTURE_SIZE=4096 safe)
    this.iso = buildIsoWorld(m);
    const addChunked = (prefix: string, src: HTMLCanvasElement, depth: number, pipeline?: typeof WaterFX) => {
      for (const k of this.textures.getTextureKeys()) if (k.startsWith(`${prefix}-`)) this.textures.remove(k);
      const MAX = 2048;
      for (let sy = 0, row = 0; sy < src.height; sy += MAX, row++) {
        for (let sx = 0, col = 0; sx < src.width; sx += MAX, col++) {
          const cw = Math.min(MAX, src.width - sx);
          const ch = Math.min(MAX, src.height - sy);
          const chunk = document.createElement('canvas');
          chunk.width = cw;
          chunk.height = ch;
          chunk.getContext('2d')!.drawImage(src, sx, sy, cw, ch, 0, 0, cw, ch);
          const key = `${prefix}-${col}-${row}`;
          this.textures.addCanvas(key, chunk);
          const img = this.add.image(sx, sy, key).setOrigin(0).setDepth(depth);
          if (pipeline) img.setPostPipeline(pipeline);
        }
      }
    };
    addChunked('map', this.iso.ground, -1000);
    this.gpu = installFx(this.game);
    if (this.gpu && this.iso.water) {
      addChunked('water', this.iso.water, -999, WaterFX);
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
    const propUpgrades: { img: Phaser.GameObjects.Image; kind: WorldPropKey; dark?: boolean; flip?: boolean }[] = [];
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        const t = m.tiles[y][x];
        const c = this.iso.center(x, y);
        if (t === 'T') {
          const v = (x * 7 + y * 13) % 3;
          if (m.theme === 'tavern') {
            place(`tav-wall-${v}`, tavernWallProp(v), c.x, c.y + 4);
          } else if (m.theme === 'volcanic' || m.theme === 'highland' || m.theme === 'sanctum') {
            place(`tree-${m.theme}${v % 2}`, biomeTreeProp(m.theme, v), c.x, c.y + 4);
          } else {
            // the Dusk Thicket grows dark trees
            const dark = m.areas.some((a) => a.name === 'Dusk Thicket' && x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1);
            const img = place(`tree-${dark ? 'd' : 'l'}${v}`, treeProp(dark, v), c.x, c.y + 4);
            propUpgrades.push({ img, kind: 'tree', dark, flip: v === 1 });
          }
        }
        else if (t === 'R') place(m.theme === 'tavern' ? 'tav-table' : `ruin-${m.theme}`, m.theme === 'tavern' ? tavernTableProp() : ruinPillarProp(m.theme), c.x, c.y + 4);
        else if (t === 'S') place('sign', signProp(), c.x, c.y + 4);
        else if (t === 'P') {
          const v = (x * 5 + y) % 2;
          const img = place(`palm-${v}`, palmProp(v), c.x, c.y + 4);
          propUpgrades.push({ img, kind: 'palm', flip: v === 1 });
        }
        else if (t === 'D') {
          place(`gate-${m.theme}`, gateProp(m.theme === 'coast'), c.x, c.y + 4);
          const gate = m.npcs.find((n) => n.role === 'dungeon');
          if (gate) this.npcLabels.push({ x: c.x, y: c.y, labels: [this.add.text(c.x, c.y - 100, `⛰ ${gate.name}`, nameStyle('#ffb86a', 12)).setOrigin(0.5, 1).setDepth(200000)] });
        }
        else if (t === 'O') {
          const img = place('waystone', waystoneProp(), c.x, c.y + 4);
          propUpgrades.push({ img, kind: 'waystone' });
          if (m.waystone) this.npcLabels.push({ x: c.x, y: c.y, labels: [this.add.text(c.x, c.y - 96, m.waystone.name, nameStyle('#9fe8ff', 11)).setOrigin(0.5, 1).setDepth(200000)] });
        }
        else if (t === '$') {
          const opened = !!store.char?.flags[`chest_${m.id}_${x}_${y}`];
          const img = place(`chest-${opened ? 'o' : 'c'}`, chestProp(opened), c.x, c.y + 4);
          if (!opened) {
            propUpgrades.push({ img, kind: 'chest' });
            const sparkle = this.add.circle(c.x, c.y - 16, 18, 0xffe478, 0.14).setBlendMode(Phaser.BlendModes.ADD).setDepth(c.y + 5);
            this.tweens.add({ targets: sparkle, scale: { from: 0.85, to: 1.25 }, alpha: { from: 0.1, to: 0.24 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
          }
        }
        else if (t === '*') {
          const img = place(`shrine-${m.theme}`, shrineProp(m.theme), c.x, c.y + 4);
          propUpgrades.push({ img, kind: 'shrine' });
          const aura = this.add.ellipse(c.x, c.y - 42, 42, 42, 0x9ef5d8, 0.16).setBlendMode(Phaser.BlendModes.ADD).setDepth(c.y + 5);
          this.tweens.add({ targets: aura, scale: { from: 0.88, to: 1.18 }, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
          this.nightLights.push({ obj: aura, dayA: 0.12, nightA: 0.34 });
          this.npcLabels.push({ x: c.x, y: c.y, labels: [this.add.text(c.x, c.y - 92, '✦ Blessing Shrine', nameStyle('#9ef5d8', 11)).setOrigin(0.5, 1).setDepth(200000)] });
        }
        else if (t === '^') {
          const img = place('campfire', campfireProp(), c.x, c.y + 4);
          propUpgrades.push({ img, kind: 'campfire' });
          const fireGlow = this.add.ellipse(c.x, c.y - 4, 68, 28, 0xff9a3a, 0.14).setBlendMode(Phaser.BlendModes.ADD).setDepth(c.y - 1);
          this.tweens.add({ targets: fireGlow, scale: { from: 0.92, to: 1.12 }, duration: 680 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
          this.nightLights.push({ obj: fireGlow, dayA: 0.12, nightA: 0.36 });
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
    const buildingSprites: { img: Phaser.GameObjects.Image; kind: BuildingKind; w: number; h: number; flip: boolean; footX: number; footY: number }[] = [];
    for (const hs of this.iso.houses) {
      const foot = this.iso.center(hs.x + hs.w - 0.5, hs.y + hs.h - 0.5); // bottom corner of the footprint
      const v = (hs.x + hs.y) % 2;
      let img: Phaser.GameObjects.Image;
      if (hs.kind === 'cottage') {
        img = place(`house-${hs.w}x${hs.h}-v${v}`, houseProp(hs.w, hs.h, v), foot.x, foot.y, foot.y - 2);
      } else if (hs.kind === 'tavern') {
        img = place('bld-tavern', tavernProp(), foot.x, foot.y + 4, foot.y - 2);
        this.npcLabels.push({ x: foot.x, y: foot.y, labels: [this.add.text(foot.x, foot.y - 142, 'Tavern · Enter & Feast', nameStyle('#ffd87a', 11)).setOrigin(0.5, 1).setDepth(200000)] });
      } else if (hs.kind === 'forge') {
        img = place('bld-forge', forgeHallProp(), foot.x, foot.y + 4, foot.y - 2);
        this.npcLabels.push({ x: foot.x, y: foot.y, labels: [this.add.text(foot.x, foot.y - 138, 'Forge Hall · Craft', nameStyle('#ffad75', 11)).setOrigin(0.5, 1).setDepth(200000)] });
      } else if (hs.kind === 'observatory') {
        img = place(`bld-obs-${m.theme}`, observatoryProp(m.theme), foot.x, foot.y + 4, foot.y - 2);
        this.npcLabels.push({ x: foot.x, y: foot.y, labels: [this.add.text(foot.x, foot.y - 152, 'Observatory · XP & Gems', nameStyle('#c8b2ff', 11)).setOrigin(0.5, 1).setDepth(200000)] });
      } else if (hs.kind === 'watchtower') {
        img = place(`bld-tower-${m.theme}`, watchtowerProp(m.theme), foot.x, foot.y + 4, foot.y - 2);
        this.npcLabels.push({ x: foot.x, y: foot.y, labels: [this.add.text(foot.x, foot.y - 156, m.theme === 'coast' ? 'Lighthouse · Seals' : 'Watchtower · Seals', nameStyle('#9fe8ff', 11)).setOrigin(0.5, 1).setDepth(200000)] });
      } else if (hs.kind === 'pavilion') {
        img = place(`bld-pav-${m.theme}`, pavilionProp(m.theme), foot.x, foot.y + 4, foot.y - 2);
        this.npcLabels.push({ x: foot.x, y: foot.y, labels: [this.add.text(foot.x, foot.y - 132, 'Market · Shop & Crate', nameStyle('#ffe07a', 11)).setOrigin(0.5, 1).setDepth(200000)] });
      } else if (hs.kind === 'bank') {
        img = place('bld-bank', bankProp(), foot.x, foot.y + 4, foot.y - 2);
        this.npcLabels.push({ x: foot.x, y: foot.y, labels: [this.add.text(foot.x, foot.y - 144, 'Royal Bank · Vault', nameStyle('#ffe88a', 11)).setOrigin(0.5, 1).setDepth(200000)] });
      } else {
        img = place('bld-dojo', dojoProp(), foot.x, foot.y + 4, foot.y - 2);
        this.npcLabels.push({ x: foot.x, y: foot.y, labels: [this.add.text(foot.x, foot.y - 144, 'Training Dojo · Team XP', nameStyle('#ff9a8a', 11)).setOrigin(0.5, 1).setDepth(200000)] });
      }
      buildingSprites.push({ img, kind: hs.kind, w: hs.w, h: hs.h, flip: hs.kind === 'cottage' && v === 1, footX: foot.x, footY: foot.y });
      // warm dusk/night lantern pool beside the building entrance
      const hGlow = this.add.ellipse(foot.x, foot.y - 12, 92, 38, 0xffc864, 0.05).setBlendMode(Phaser.BlendModes.ADD).setDepth(foot.y - 1);
      this.nightLights.push({ obj: hGlow, dayA: 0.04, nightA: 0.28 });
    }
    // upgrade all 8 building types to their hand-painted isometric WebP sprites once loaded
    const kindsOnMap = [...new Set(buildingSprites.map((b) => b.kind))];
    for (const kind of kindsOnMap) {
      const texKey = `prop-${kind}`;
      const spec = BUILDING_ART[kind];
      const targets = buildingSprites.filter((b) => b.kind === kind);
      const applyPainted = () => {
        if (!this.sys.isActive() || !this.textures.exists(texKey)) return;
        for (const hs of targets) {
          if (!hs.img.active) continue;
          const dw = Math.round(((hs.w + hs.h) * TW) * spec.scale);
          this.add.ellipse(hs.footX + 4, hs.footY + 2, dw * 0.86, dw * 0.36, 0x000000, 0.28).setDepth(hs.footY - 3);
          hs.img.setTexture(texKey).setOrigin(0.5, 0.96).setDisplaySize(dw, dw).setFlipX(hs.flip).setPosition(hs.footX, hs.footY + 8).setDepth(hs.footY - 2);
        }
      };
      if (this.textures.exists(texKey)) applyPainted();
      else {
        const im = new Image();
        im.onload = () => {
          if (!this.sys.isActive()) return;
          if (!this.textures.exists(texKey)) this.textures.addImage(texKey, im);
          applyPainted();
        };
        im.src = spec.url;
      }
    }
    // town & harbor scenery: glowing streetlamps, cargo crates, flower beds, noticeboards
    for (const d of this.iso.decor) {
      if (d.kind === 'lamp') {
        const img = place('decor-lamp', lampProp(), d.x, d.y, d.depthY);
        propUpgrades.push({ img, kind: 'lamp' });
        const glow = this.add.circle(d.x + 15, d.y - 50, 26, 0xffd27a, 0.14).setBlendMode(Phaser.BlendModes.ADD).setDepth(d.depthY + 1);
        const pool = this.add.ellipse(d.x + 12, d.y - 2, 64, 26, 0xffc864, 0.08).setBlendMode(Phaser.BlendModes.ADD).setDepth(d.depthY - 1);
        this.nightLights.push({ obj: glow, dayA: 0.12, nightA: 0.36 }, { obj: pool, dayA: 0.06, nightA: 0.28 });
        this.tweens.add({ targets: glow, scale: { from: 0.92, to: 1.1 }, duration: 1800 + Math.random() * 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      } else if (d.kind === 'crates') place('decor-crates', cratesProp(), d.x, d.y, d.depthY);
      else if (d.kind === 'flowers') place('decor-flowers', flowerBedProp(), d.x, d.y, d.depthY);
      else if (d.kind === 'board') {
        place('decor-board', noticeboardProp(), d.x, d.y, d.depthY);
        this.boards.push({ x: d.x, y: d.y });
        this.npcLabels.push({ x: d.x, y: d.y, labels: [this.add.text(d.x, d.y - 54, '📋 Bounties', nameStyle('#ffd86a', 11)).setOrigin(0.5, 1).setDepth(200000)] });
      }
    }
    // upgrade trees, palms, lamps, chests, shrines, waystones & campfires to hand-painted WebP art
    const propKinds = [...new Set(propUpgrades.map((p) => p.kind))];
    for (const kind of propKinds) {
      const texKey = `wprop-${kind}`;
      const spec = WORLD_PROP_ART[kind];
      const targets = propUpgrades.filter((p) => p.kind === kind);
      const applyProp = () => {
        if (!this.sys.isActive() || !this.textures.exists(texKey)) return;
        for (const p of targets) {
          if (!p.img.active) continue;
          p.img.setTexture(texKey).setOrigin(0.5, spec.oy).setDisplaySize(spec.w, spec.h);
          if (p.flip) p.img.setFlipX(true);
          if (p.dark) p.img.setTint(0x6e8878);
          if (this.gpu && (kind === 'tree' || kind === 'palm')) p.img.setPipeline('Wind');
        }
      };
      if (this.textures.exists(texKey)) applyProp();
      else {
        const im = new Image();
        im.onload = () => {
          if (!this.sys.isActive()) return;
          if (!this.textures.exists(texKey)) this.textures.addImage(texKey, im);
          applyProp();
        };
        im.src = spec.url;
      }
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
    if (sfx.prefs.weather) this.spawnWeather(m.theme);
    music.play(m.theme);
    this.overlay.onMapReady(this.iso, m);
    await Promise.all(m.npcs.filter((n) => !(n.bossId && BOSS_CORE[n.bossId]) && n.role !== 'dungeon').map(async (n) => {
      const key = await npcChibi(this, n.char);
      const c = this.iso.center(n.x, n.y);
      const img = this.add.image(c.x, c.y + 2, key).setOrigin(0.5, CHIBI_ORIGIN_Y).setScale(CHIBI_SCALE).setDepth(c.y);
      this.npcSprites.push({ anim: new ActorAnimator(this, img, key, CHIBI_SCALE, CHIBI_SCALE, false, (n.x * 1.7 + n.y * 2.3) % 6.28) });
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
    this.knownLevel = c.level;
    await this.makePlayerLook();
    const p0 = this.iso.center(c.x, c.y);
    this.gearHalo = this.add.ellipse(p0.x, p0.y + 1, 36, 15, 0xffd24a, 0).setStrokeStyle(1.8, 0xffe48a, 0).setDepth(p0.y - 2);
    this.tweens.add({ targets: this.gearHalo, scaleX: 1.14, scaleY: 1.14, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.charAnim?.destroy();
    this.charAnim = new CharacterAnimator(this, p0.x, p0.y + 2, this.frameKey(this.facing), {
      backend: 'rive', // uses .riv if present in art/heroes/<heroId>.riv, otherwise 8-frame spritesheet backend
      heroId: c.appearance.hero,
      scale: CHIBI_SCALE,
      framesPerCycle: 8,
      onFootstep: (_foot, running, fx, fy, face) => {
        sfx.step(running);
        this.dust(running, fx, fy, face.signX);
      },
    });
    this.charAnim.setAppearance(this.plPrefix, c.appearance.hero);
    this.charAnim.setFacingDir(this.facing);
    this.player = this.charAnim.sprite;
    this.heroCosmetics = new HeroCosmeticFx(this, this.player);
    this.syncCosmetics();
    this.syncGearAndLevel();
    this.syncMountVisual();
    if (this.gpu) this.player.setPostPipeline(RimFX);
    this.nameTag = this.add.text(0, 0, '', nameStyle('#ffffff')).setOrigin(0.5, 1).setDepth(200001);
    this.titleTag = this.add.text(0, 0, '', nameStyle('#ffd23f', 12)).setOrigin(0.5, 1).setDepth(200001);
    this.refreshTags();
    this.makeGuide();
    this.others = new OtherPlayers(this, this.iso, m.id);
    this.roamers = new WildRoamers(this, this.iso, m);
    this.roamers.setGrace(2000);
    this.isoCam = new SmoothIsoCamera(this.cameras.main);
    this.isoCam.setBounds(0, -120, this.iso.width, this.iso.height + 120);
    this.isoCam.snapTo(this.player.x, this.player.y);
    this.zoneCtrl = new ZoneBorderController((area) => this.overlay.setArea(area), 450, 2);
    this.zoneCtrl.reset(c.area);
    this.cameras.main.setBackgroundColor({ coast: '#2f7fae', volcanic: '#2a1410', highland: '#5a7a90', sanctum: '#120c28', meadow: '#2a4a5e', tavern: '#1c1008' }[m.theme] ?? '#2a4a5e');
    this.dayNight();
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
      }
      this.isoCam?.panBy(p.x - p.prevPosition.x, p.y - p.prevPosition.y);
    });
    const release = (p: Phaser.Input.Pointer) => {
      const h = this.hold;
      this.hold = null;
      if (!h || h.p !== p || h.steering || h.panning) return;
      // after looking around, a tap on your own hero brings the camera smoothly back to them
      if (this.isoCam?.isLooking && this.player?.getBounds().contains(p.worldX, p.worldY)) { this.recenter(); return; }
      this.clickTo(p.worldX, p.worldY);
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);

    if (!this.wired) {
      // scene-level listeners survive restarts, so they are added once
      this.wired = true;
      this.events.on(Phaser.Scenes.Events.WAKE, () => { this.syncFromStore(); this.roamers?.setGrace(3600); resetBounties(); music.play(this.map().theme); this.overlay.onMoved(); });
      const off = store.onChange(() => { if (!this.player) return; void this.makePlayerLook(); this.syncCosmetics(); this.syncGearAndLevel(); this.syncMountVisual(); this.refreshTags(); this.refreshMarks(); this.refreshGuide(); });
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
    this.charAnim?.snapTo(p.x, p.y + 2);
    this.isoCam?.snapTo(p.x, p.y + 2);
    this.zoneCtrl?.reset(c.area);
    this.syncCosmetics();
    this.syncGearAndLevel();
    this.overlay.show(true);
    this.moving = false;
    this.stepActive = false;
    this.stepGoal = null;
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

  /** Biome-specific atmospheric weather: petals/pollen (meadow), sea mist (coast), snow flurries (highland), embers (volcanic), starlight (sanctum). */
  private spawnWeather(theme: string) {
    const W = () => this.scale.width;
    const H = () => this.scale.height;
    const count = theme === 'highland' || theme === 'volcanic' ? 28 : 22;
    for (let i = 0; i < count; i++) {
      const mx = Math.random() * W(), my = Math.random() * H();
      if (theme === 'highland') {
        const flake = this.add.circle(mx, my, 1.4 + Math.random() * 1.8, 0xeef9ff, 0.55).setScrollFactor(0).setDepth(149000);
        const fall = () => {
          if (!flake.active) return;
          this.tweens.add({
            targets: flake, x: flake.x + 55 + Math.random() * 45, y: flake.y + 85 + Math.random() * 55,
            alpha: { from: 0.65, to: 0.15 }, duration: 2400 + Math.random() * 1600, ease: 'Sine.inOut',
            onComplete: () => {
              if (!flake.active) return;
              if (flake.x > W() + 12 || flake.y > H() + 12) flake.setPosition(Math.random() * W() * 0.9 - 30, -8);
              fall();
            },
          });
        };
        this.time.delayedCall(Math.random() * 1400, fall);
      } else if (theme === 'volcanic') {
        const ember = this.add.circle(mx, my, 1.5 + Math.random() * 1.6, i % 2 ? 0xff9a3c : 0xffdf6b, 0.75)
          .setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(149000);
        const rise = () => {
          if (!ember.active) return;
          this.tweens.add({
            targets: ember, x: ember.x + (Math.random() - 0.35) * 65, y: ember.y - 65 - Math.random() * 55,
            alpha: { from: 0.85, to: 0.08 }, duration: 2000 + Math.random() * 1400, ease: 'Quad.out',
            onComplete: () => {
              if (!ember.active) return;
              if (ember.y < -10 || ember.x < -10 || ember.x > W() + 10) ember.setPosition(Math.random() * W(), H() + 8);
              rise();
            },
          });
        };
        this.time.delayedCall(Math.random() * 1200, rise);
      } else if (theme === 'meadow' && i < 8) {
        // gentle fluttering meadow petals
        const col = [0xffd8ec, 0xfff0b0, 0xffe4c4, 0xd8f0b8][i % 4];
        const petal = this.add.ellipse(mx, my, 4.5, 2.5, col, 0.65).setScrollFactor(0).setDepth(149000);
        const glide = () => {
          if (!petal.active) return;
          this.tweens.add({
            targets: petal, x: petal.x + 50 + Math.random() * 50, y: petal.y + 35 + Math.random() * 35,
            angle: petal.angle + (Math.random() > 0.5 ? 140 : -140),
            duration: 3000 + Math.random() * 1800, ease: 'Sine.inOut',
            onComplete: () => {
              if (!petal.active) return;
              if (petal.x > W() + 14 || petal.y > H() + 14) petal.setPosition(Math.random() * W() * 0.8, -8);
              glide();
            },
          });
        };
        this.time.delayedCall(Math.random() * 1600, glide);
      } else {
        const moteCol = { coast: 0xe6f8ff, sanctum: i % 2 ? 0xd8c4ff : 0x8ce8ff, meadow: 0xfff4bc, tavern: 0xffc668 }[theme] ?? 0xfff4bc;
        const mote = this.add.circle(mx, my, 1.4 + Math.random() * 1.4, moteCol, 0.45)
          .setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(149000);
        const drift = () => {
          if (!mote.active) return;
          const dx = theme === 'coast' ? 45 + Math.random() * 45 : (Math.random() - 0.35) * 65;
          const dy = theme === 'sanctum' || theme === 'tavern' ? -28 - Math.random() * 35 : -14 - Math.random() * 24;
          this.tweens.add({
            targets: mote, x: mote.x + dx, y: mote.y + dy,
            alpha: { from: 0.5, to: 0.08 }, duration: 3000 + Math.random() * 2200, ease: 'Sine.inOut',
            onComplete: () => {
              if (!mote.active) return;
              if (mote.x < -12 || mote.x > W() + 12 || mote.y < -12) mote.setPosition(Math.random() * W(), H() + 6);
              drift();
            },
          });
        };
        this.time.delayedCall(Math.random() * 1800, drift);
      }
    }
  }

  /** Soft day/night tint + dynamic lantern & cottage window glow that brightens automatically after dusk. */
  private dayNight() {
    const shade = this.add.rectangle(0, 0, 10, 10, 0x000000, 0).setOrigin(0).setScrollFactor(0).setDepth(150000);
    const forced = (() => { const h = Number(new URLSearchParams(location.search).get('hour')); return Number.isFinite(h) && h >= 0 && h < 24 && location.search.includes('hour=') ? h : null; })();
    const apply = () => {
      if (!shade.active) return;
      shade.setSize(this.scale.width, this.scale.height);
      const hr = forced ?? (new Date().getHours() + new Date().getMinutes() / 60);
      const [color, alpha, nightFactor] = hr < 5 || hr >= 20.5
        ? [0x1a2a5a, 0.14, 1]
        : hr < 7 ? [0xff9a5a, 0.1, 0.45]
          : hr >= 18 ? [0xff7a3a, hr >= 19.5 ? 0.14 : 0.08, hr >= 19.5 ? 0.85 : 0.5]
            : [0x000000, 0, 0];
      shade.setFillStyle(color, alpha);
      for (const l of this.nightLights) {
        if (!l.obj.active) continue;
        l.obj.setAlpha(l.dayA + (l.nightA - l.dayA) * nightFactor);
      }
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

  private frameKey(dir: Dir) { return standingKey(this, this.plPrefix, dir); }

  private syncCosmetics() {
    const c = store.char;
    if (!c || !this.heroCosmetics) return;
    this.heroCosmetics.setCosmetics(activeCosmeticIdsFromFlags(c.flags));
  }

  /** Shows a subtle gear aura under heroes wearing +3/+5 enhanced equipment, and celebrates level-ups with a golden pillar. */
  private syncGearAndLevel() {
    const c = store.char;
    if (!c || !this.player?.active) return;
    if (this.knownLevel > 0 && c.level > this.knownLevel) {
      playLevelUpFx(this, this.player.x, this.player.y, c.level);
      this.charAnim?.playAction('victory', 0.65);
      sfx.fanfare();
    }
    this.knownLevel = c.level;
    const maxEnh = Math.max(0, ...Object.values(c.equipment).map((e) => e?.enhance ?? 0));
    if (this.gearHalo?.active) {
      const col = maxEnh >= 6 ? 0x7ae8ff : 0xffd24a;
      const show = maxEnh >= 3 && !this.heroCosmetics?.hasAura();
      this.gearHalo.setFillStyle(col, show ? 0.16 : 0).setStrokeStyle(1.8, col, show ? 0.65 : 0).setVisible(show);
    }
  }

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
    this.charAnim?.setAppearance(prefix, c.appearance.hero);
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
    const mountLift = this.mountSprite?.active ? 26 : 0;
    this.nameTag.setPosition(this.player.x, this.player.y - 90 - mountLift);
    this.titleTag.setPosition(this.player.x, this.player.y - 106 - mountLift);
    this.gearHalo?.setPosition(this.player.x, this.player.y + 1).setDepth(this.player.depth - 0.3);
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

  update(time: number, deltaMs: number) {
    const dt = Math.min(0.05, deltaMs / 1000);
    this.animatePlayer(dt);
    if (this.player) this.isoCam?.update(this.player.x, this.player.y, dt);
    this.zoneCtrl?.tick();
    this.placeTags();
    this.placeGuide();
    this.others?.place(dt);
    if (this.player) this.overlay.onHeroPos(this.player.x, this.player.y);
    const touched = this.roamers?.update(time, dt, this.px, this.py, this.overlay.talking || !!drawerOpen() || modalOpen() || store.busy || this.engagingRoamer);
    if (touched && !this.moving && !this.blocked()) {
      void this.engageRoamer(touched);
      return;
    }
    if (!this.player || this.blocked()) return;
    this.pumpMove();
  }

  private async engageRoamer(r: RoamerHit) {
    if (this.engagingRoamer || store.busy) return;
    this.engagingRoamer = true;
    this.route = [];
    this.routeTalk = null;
    this.routeRoamer = null;
    this.roamers?.consume(r.id);
    try {
      const res = await api.encounter(r.x, r.y, r.speciesId);
      store.setChar(res.character);
      this.startBattle(res.battle);
    } catch (e) {
      if (e instanceof ApiError && e.status !== 400) toast(e.message);
      this.roamers?.setGrace(2000);
    } finally {
      this.engagingRoamer = false;
    }
  }

  /** Reads 8-directional keyboard or touch D-pad input, sliding along walls when a diagonal is half-blocked. */
  private readHeldDir(): Dir | null {
    const k = this.keys;
    const dx = ((k.RIGHT.isDown || k.D.isDown) ? 1 : 0) - ((k.LEFT.isDown || k.A.isDown) ? 1 : 0);
    const dy = ((k.DOWN.isDown || k.S.isDown) ? 1 : 0) - ((k.UP.isDown || k.W.isDown) ? 1 : 0);
    const raw = (dx || dy) ? dirFromDelta(dx, dy) : this.overlay.held;
    if (!raw) return null;
    if (this.canMove(this.px, this.py, raw)) return raw;
    // Diagonal wall-slide: if one axis of a held diagonal is clear, glide smoothly along the wall
    const [rx, ry] = DIRS[raw];
    if (rx !== 0 && ry !== 0) {
      const hDir = dirFromDelta(rx, 0)!;
      const vDir = dirFromDelta(0, ry)!;
      if (this.canMove(this.px, this.py, hDir)) return hDir;
      if (this.canMove(this.px, this.py, vDir)) return vDir;
    }
    return raw;
  }

  /** Picks the next movement input (8-way keys, held touch/mouse, or A* click-to-walk route) and starts it immediately. */
  private pumpMove() {
    if (!this.player || this.blocked()) return;
    const dir = this.readHeldDir();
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
      if (this.routeRoamer && Math.max(Math.abs(this.routeRoamer.x - this.px), Math.abs(this.routeRoamer.y - this.py)) <= 2) {
        const hit = this.routeRoamer;
        this.routeRoamer = null;
        this.endRoute();
        void this.engageRoamer(hit);
        return;
      }
      if (this.route.length || !this.routeTalk) return;
      const t = this.routeTalk;
      this.routeTalk = null;
      this.endRoute();
      // face whoever we walked up to and talk to them
      const face = dirFromDelta(t.x - this.px, t.y - this.py);
      if (face && Math.max(Math.abs(t.x - this.px), Math.abs(t.y - this.py)) === 1) {
        this.facing = face;
        this.charAnim?.setFacingDir(face);
        setTimeout(() => this.action(), 60);
      }
    });
  }

  /** Drives the articulated CharacterAnimator for the hero and ActorAnimators for nearby villagers every frame. */
  private syncMountVisual() {
    const c = store.char;
    if (!c || !this.sys.isActive()) return;
    const mount = activeMountFromFlags(c.flags, this.map().id);
    if (!mount) {
      this.mountSprite?.destroy();
      this.mountShadow?.destroy();
      this.mountAura?.destroy();
      this.mountSprite = undefined;
      this.mountShadow = undefined;
      this.mountAura = undefined;
      this.mountSpecies = null;
      this.charAnim?.setMounted(false);
      this.placeTags();
      return;
    }
    if (this.mountSpecies === mount.speciesId && this.mountSprite?.active) return;
    this.mountSpecies = mount.speciesId;
    if (this.mountLoading) return;
    this.mountLoading = true;
    const sp = mount.speciesId;
    void creatureTexture(this, sp, true, 200).then((key) => {
      this.mountLoading = false;
      if (!this.sys.isActive() || this.mountSpecies !== sp || !this.player?.active) return;
      this.mountSprite?.destroy();
      this.mountShadow?.destroy();
      this.mountAura?.destroy();
      this.mountShadow = this.add.ellipse(this.player.x, this.player.y + 8, 76, 26, 0x000000, 0.36).setDepth(this.player.depth - 0.9);
      this.mountAura = this.add.ellipse(this.player.x, this.player.y + 8, 84, 30, 0xffe48a, 0.14).setStrokeStyle(1.6, 0xffe9a6, 0.48).setDepth(this.player.depth - 0.85);
      this.mountSprite = this.add.image(this.player.x, this.player.y + 10, key).setOrigin(0.5, 0.86).setDisplaySize(118, 118).setDepth(this.player.depth - 0.5);
      this.mountBaseScale = this.mountSprite.scaleX;
      this.charAnim?.setMounted(true);
      this.placeTags();
    }).catch(() => { this.mountLoading = false; });
  }

  private animatePlayer(dt: number) {
    if (this.mountSprite?.active && this.player?.active && this.charAnim) {
      const targetMove = (this.stepActive || this.charAnim.smoothSpeedPx >= 18) ? 1 : 0;
      this.mountMoveBlend += (targetMove - this.mountMoveBlend) * (1 - Math.exp(-10 * dt));
      const prevCycle = Math.floor(this.mountPhase / (Math.PI * 2));
      this.mountPhase += dt * (2.6 + this.mountMoveBlend * 9.6);
      const curCycle = Math.floor(this.mountPhase / (Math.PI * 2));

      const face = this.charAnim.currentFacing;
      if (face.compass !== 'N' && face.compass !== 'S') this.mountFaceSign = face.signX;

      const wave = Math.sin(this.mountPhase);
      const gallopLift = this.mountMoveBlend * ((wave * 0.5 + 0.5) * 7.5) + (1 - this.mountMoveBlend) * (wave * 1.4);
      const stretch = Math.cos(this.mountPhase) * 0.075 * this.mountMoveBlend;
      const pitch = this.mountFaceSign * Math.cos(this.mountPhase + 0.35) * 5.5 * this.mountMoveBlend;
      const sx = this.mountBaseScale * (1 + stretch);
      const sy = this.mountBaseScale * (1 - stretch * 0.85);

      this.mountLastBob = gallopLift * 0.72;
      this.charAnim.setMountBob(this.mountLastBob, this.mountMoveBlend);
      this.charAnim.update(dt, this.stepRun, this.facing);

      this.mountSprite
        .setPosition(this.player.x + this.mountFaceSign * 5, this.player.y + 10 - gallopLift)
        .setFlipX(this.mountFaceSign > 0)
        .setScale(sx, sy)
        .setAngle(pitch)
        .setDepth(this.player.depth - 0.5);
      const shScale = 1 - (gallopLift / 38);
      this.mountShadow
        ?.setPosition(this.player.x + this.mountFaceSign * 3, this.player.y + 8)
        .setScale(shScale, shScale)
        .setAlpha(0.38 - (gallopLift / 50))
        .setDepth(this.player.depth - 0.9);
      this.mountAura
        ?.setPosition(this.player.x + this.mountFaceSign * 3, this.player.y + 8)
        .setScale(1 + this.mountMoveBlend * 0.06, 1 + this.mountMoveBlend * 0.06)
        .setDepth(this.player.depth - 0.85);

      if (this.mountMoveBlend > 0.35 && curCycle !== prevCycle && curCycle !== this.mountLastLanding) {
        this.mountLastLanding = curCycle;
        sfx.step(true);
        this.dust(true, this.player.x - this.mountFaceSign * 10, this.player.y + 8, this.mountFaceSign);
      }
    } else {
      this.mountLastBob = 0;
      this.charAnim?.update(dt, this.stepRun, this.facing);
    }
    if (this.player?.active) {
      const faceSignX = this.charAnim?.currentFacing.signX ?? 1;
      const facingBack = this.facing === 'up' || this.facing === 'up_left' || this.facing === 'up_right';
      const moveBlend = this.mountSprite?.active ? this.mountMoveBlend : (this.stepActive ? 1 : 0);
      const mountLift = this.mountSprite?.active ? 26 + this.mountLastBob : 0;
      this.heroCosmetics?.update(dt, this.player.x, this.player.y, this.player.depth, faceSignX, facingBack, moveBlend, mountLift, this.player.visible);
    }
    for (const n of this.npcSprites) n.anim.update(dt);
  }

  /** Smoothly glides the camera back onto the hero after manual drag-panning. */
  private recenter() {
    this.isoCam?.recenter();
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
    // walk around people, houses and walls: first step of the A* path to the pointed tile (or beside it)
    const m = this.map();
    if (t.x >= 0 && t.y >= 0 && t.x < m.width && t.y < m.height) {
      const goals = this.adjacentGoals(t.x, t.y);
      const path = goals.length ? this.findPath(goals) : null;
      if (path) return path[0] ?? null;
    }
    // off the map or unreachable: head straight that way in 8 directions, sliding around walls
    const direct = dirFromDelta(dx, dy);
    if (direct && this.canMove(this.px, this.py, direct)) return direct;
    const along: Dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    const other: Dir | null = Math.abs(dx) >= Math.abs(dy) ? (dy ? (dy > 0 ? 'down' : 'up') : null) : (dx ? (dx > 0 ? 'right' : 'left') : null);
    return this.canMove(this.px, this.py, along) || !other || !this.canMove(this.px, this.py, other) ? along : other;
  }

  // ------------------------------------------------------------------ click / tap to walk (weighted 8-way A*)
  private tileAt(wx: number, wy: number) {
    const u = (wx - this.iso.ox) / (TW / 2), v = (wy - this.iso.oy) / (TW / 4);
    return { x: Math.floor((u + v) / 2), y: Math.floor((v - u) / 2) };
  }

  /** Open walkable tiles at `(tx, ty)`, or surrounding a solid NPC/sign/object (cardinal first, then diagonal). */
  private adjacentGoals(tx: number, ty: number) {
    if (!this.solid(tx, ty)) return [{ x: tx, y: ty }];
    const card = CARDINAL_DIRS.map((d) => ({ x: tx + DIRS[d][0], y: ty + DIRS[d][1] })).filter((g) => !this.solid(g.x, g.y));
    if (card.length) return card;
    return DIR_IDS.map((d) => ({ x: tx + DIRS[d][0], y: ty + DIRS[d][1] })).filter((g) => !this.solid(g.x, g.y));
  }

  setSelectedPlayer(id: string | null) {
    this.others?.setSelected(id);
  }

  private clickTo(wx: number, wy: number) {
    if (!this.player || this.overlay.talking || drawerOpen() || modalOpen() || store.busy) return;
    const other = this.others?.pickAt(wx, wy);
    if (other) {
      this.others?.setSelected(other.id);
      this.overlay.onSelectPlayer(other);
      return;
    }
    const board = this.boards.find((b) => Math.abs(wx - b.x) < 34 && wy < b.y + 12 && wy > b.y - 68);
    if (board) {
      sfx.click();
      void bountyBoardModal();
      return;
    }
    const roamer = this.roamers?.pickAt(wx, wy);
    if (roamer) {
      sfx.click();
      if (Math.max(Math.abs(roamer.x - this.px), Math.abs(roamer.y - this.py)) <= 2 && !this.moving) {
        void this.engageRoamer(roamer);
        return;
      }
      const goals = this.adjacentGoals(roamer.x, roamer.y);
      const origin = this.moving && this.stepGoal ? this.stepGoal : { x: this.px, y: this.py };
      const path = goals.length ? this.findPath(goals, origin) : null;
      if (path) {
        this.route = path;
        this.routeAt = { x: origin.x, y: origin.y };
        this.routeTalk = null;
        this.routeRoamer = roamer;
        this.showClick(roamer.x, roamer.y);
        return;
      }
    }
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
    const goals = this.adjacentGoals(t.x, t.y);
    if (!goals.length) return;
    // If already mid-step, compute the new A* route seamlessly from the tile we are landing on!
    const origin = this.moving && this.stepGoal ? this.stepGoal : { x: this.px, y: this.py };
    const path = this.findPath(goals, origin);
    if (!path) return;
    this.route = path;
    this.routeAt = { x: origin.x, y: origin.y };
    this.routeTalk = talk ? t : null;
    this.showClick(t.x, t.y);
    if (!path.length && talk && !this.moving) {
      this.route = [];
      const face = dirFromDelta(t.x - this.px, t.y - this.py);
      if (face && Math.max(Math.abs(t.x - this.px), Math.abs(t.y - this.py)) === 1 && !this.blocked()) {
        this.facing = face;
        this.charAnim?.setFacingDir(face);
        this.action();
      }
      this.routeTalk = null;
    }
  }

  /** Weighted 8-directional A* pathfinder: routes around obstacles without corner-cutting and prefers roads. */
  private findPath(goals: { x: number; y: number }[], from = { x: this.px, y: this.py }): Dir[] | null {
    const m = this.map();
    return findPathAStar({
      width: m.width,
      height: m.height,
      start: from,
      goals,
      solidAt: (x, y) => this.solid(x, y),
      tileCost: (x, y) => mapTileCost(m.tiles, m.zones, x, y),
    });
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
  private canMove(x: number, y: number, dir: Dir) {
    const m = this.map();
    return canStepGrid(m.width, m.height, (tx, ty) => this.solid(tx, ty), x, y, dir);
  }

  private async step(dir: Dir) {
    this.moving = true;
    clearTimeout(this.idleTimer);
    this.facing = dir;
    const [dx, dy] = DIRS[dir];
    const nx = this.px + dx, ny = this.py + dy;
    if (!this.canMove(this.px, this.py, dir)) {
      // just turn; no server call needed to face a wall or blocked diagonal corner
      this.stepActive = false;
      this.stepStreak = 0;
      this.stepGoal = null;
      this.charAnim?.setFacingDir(dir);
      setTimeout(() => (this.moving = false), 90);
      return;
    }
    // natural walk -> run flow: first 2 steps walk calmly, 3rd+ continuous step accelerates smoothly into a run (or hold Shift / long click / mounted)
    const mount = store.char ? activeMountFromFlags(store.char.flags, this.map().id) : null;
    const run = !!mount || this.keys.SHIFT?.isDown || this.route.length >= 3 || this.stepStreak >= 2;
    this.stepStreak++;
    this.stepActive = true;
    this.stepRun = run;
    this.stepGoal = { x: nx, y: ny };
    const stepReq = api.step(dir);
    const to = this.iso.center(nx, ny);
    // Normalize step duration to true 2:1 isometric ground-plane distance and apply active Mount speed bonus!
    const baseDur = isoStepDurationMs(this.player.x, this.player.y, to.x, to.y + 2, run);
    const stepDur = mount ? Math.max(135, Math.round(baseDur / mount.speedMult)) : baseDur;
    const tween = Promise.race([
      new Promise<void>((res) => {
        this.tweens.add({
          targets: this.player, x: to.x, y: to.y + 2, duration: stepDur, ease: 'Linear',
          onComplete: () => {
            this.stepActive = false;
            res();
          },
        });
      }),
      new Promise<void>((res) => setTimeout(() => { this.stepActive = false; res(); }, stepDur + 170)),
    ]);
    // reset run streak if no further step follows straight away
    void tween.then(() => {
      this.idleTimer = window.setTimeout(() => {
        if (!this.moving && this.player.active) {
          this.stepStreak = 0;
        }
      }, 160);
    });
    try {
      const [r] = await Promise.all([stepReq, tween]);
      this.stepGoal = null;
      this.px = r.x;
      this.py = r.y;
      if (r.x !== nx || r.y !== ny) { const p = this.iso.center(r.x, r.y); this.charAnim?.snapTo(p.x, p.y + 2); }
      this.zoneCtrl?.report(r.area);
      this.overlay.onMoved();
      this.refreshGuide();
      announceQuests(r.quests);
      if (r.warp) { await this.changeMap(); return; }
      if (r.refresh || r.quests?.length) void refreshChar();
      if (r.battle) { this.startBattle(r.battle); return; }
      if (r.dungeon && store.char) { runModal(store.char, (b) => this.startBattle(b)); this.moving = false; return; }
      if (r.lines?.length) { this.overlay.say(r.lines, () => (this.moving = false)); this.moving = false; return; }
    } catch (e) {
      this.stepGoal = null;
      await tween;
      await this.recover(e);
      this.moving = false;
      return;
    }
    this.moving = false;
    // immediately chain the next step on the same tick so continuous walking/running has zero frame gap
    this.pumpMove();
  }

  /** Tiny ground dust puff spawned on the two exact boot-contact frames of each walk/run cycle. */
  private dust(run: boolean, fx: number, fy: number, signX: -1 | 1) {
    const kx = -signX * (run ? 9 : 4);
    for (let i = 0; i < (run ? 3 : 2); i++) {
      const d = this.add.ellipse(fx + (Math.random() - 0.5) * 12, fy - 1, run ? 7.5 : 5.5, run ? 3.2 : 2.5, 0xd9c9a0, run ? 0.5 : 0.34).setDepth(fy - 0.5);
      this.tweens.add({
        targets: d, scaleX: run ? 2.5 : 2.0, scaleY: run ? 2.0 : 1.6,
        x: d.x + kx + (Math.random() - 0.5) * 5, y: d.y - (run ? 5 : 3),
        alpha: 0, duration: (run ? 310 : 270) + i * 50, ease: 'Quad.out', onComplete: () => d.destroy(),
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
      if (r.open === 'travel' || r.open === 'evolution') this.charAnim?.playAction('cast', 0.5);
      announceQuests(r.quests);
      this.overlay.say(r.lines, () => {
        const then = () => {
          if (r.battle) this.startBattle(r.battle);
          else if (r.open === 'evolution') evolutionModal();
          else if (r.open === 'shop' && r.shopId) shopModal(r.shopId);
          else if (r.open === 'forge' && r.shopId) forgeModal(r.shopId);
          else if (r.open === 'dungeon' && r.dungeonId) void dungeonModal(r.dungeonId, (b) => this.startBattle(b));
          else if (r.open === 'travel' && r.waystones) travelModal(r.waystones, (to) => void this.travel(to));
          else if (r.open === 'bank') bankModal();
          else if (r.open === 'formation') openDrawer('formation');
          else if (r.open === 'bounties') bountyBoardModal();
          else if (r.open === 'coop') coopModal((b) => this.startBattle(b));
          else if (r.open === 'tavern') this.tavernDoorModal();
        };
        if (r.offer) questOfferModal(r.offer, then); else then();
      });
      this.moving = false;
    }).catch(async (e) => { this.moving = false; await this.recover(e); });
  }

  private tavernDoorModal() {
    document.querySelector('.tavern-door-bg')?.remove();
    const bg = h('div', { class: 'modal-bg tavern-door-bg' },
      h('div', { class: 'modal', style: 'max-width:380px;width:90vw' },
        h('header', { class: 'modal-head' },
          h('h2', {}, 'Grand Tavern & Guildhall'),
          h('button', { class: 'btn sm', onclick: () => bg.remove() }, '✕')),
        h('div', { class: 'modal-body' },
          h('p', {}, 'Step inside the shared Tavern Hall to meet other tamers, visit the Innkeeper, check Daily Bounties, access your Vault, and launch Co-Op Party Raids!'),
          h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px' },
            h('button', { class: 'btn', onclick: () => bg.remove() }, 'Stay Outside'),
            h('button', { class: 'btn primary', onclick: () => { bg.remove(); void this.enterTavern(); } }, 'Step Inside Tavern')))));
    bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
    document.body.append(bg);
  }

  private async enterTavern() {
    this.moving = true;
    try {
      const r = await api.enterTavern();
      store.setChar(r.character);
      this.overlay.show(false);
      this.cameras.main.flash(260, 255, 224, 150);
      setTimeout(() => this.scene.restart(), 280);
    } catch (e) {
      this.moving = false;
      await this.recover(e);
    }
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
