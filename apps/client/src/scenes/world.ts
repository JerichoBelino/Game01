import Phaser from 'phaser';
import { api, ApiError, type BattleView, type Dir } from '../api';
import { seedTiles, TILE_PAINTERS } from '../art/tiles';
import { h, toast } from '../dom';
import { store } from '../store';
import { drawerOpen, evolutionModal, modalOpen } from '../ui/panels';
import { creatureTexture, npcTexture, playerTextures } from './tex';

export const TILE = 48;
const DIRS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const NPC_GROUND: Record<string, string> = { W: 'G', A: 'G' };
const TALKABLE = 'SwBENQWA';

/** Shared HTML overlays for the world (dialog box, area tag, touch pad). */
export class WorldOverlay {
  area = h('div', { class: 'area-tag', 'aria-live': 'polite' });
  dialog: HTMLElement | null = null;
  private lines: string[] = [];
  private done: (() => void) | null = null;
  held: Dir | null = null;
  onAction: () => void = () => {};

  constructor(private stage: HTMLElement) {
    stage.append(this.area);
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
  }
}

export class WorldScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Image;
  private px = 0;
  private py = 0;
  private facing: Dir = 'down';
  private moving = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private overlay!: WorldOverlay;
  private lookKey = '';

  constructor() { super('world'); }

  init(data: { overlay: WorldOverlay }) { this.overlay = data.overlay; }

  async create() {
    const m = store.data.map;
    // ground: paint the whole map once into a single canvas texture
    seedTiles(7);
    const cv = document.createElement('canvas');
    cv.width = m.width * TILE;
    cv.height = m.height * TILE;
    const g = cv.getContext('2d')!;
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        let t = m.tiles[y][x];
        if (t === 'B') t = m.tiles[y - 1]?.[x] === 'B' ? 'Bwall' : 'Broof';
        else if (!TILE_PAINTERS[t]) t = NPC_GROUND[t] ?? '.';
        g.save();
        g.translate(x * TILE, y * TILE);
        TILE_PAINTERS[t](g, TILE);
        g.restore();
      }
    }
    if (this.textures.exists('map')) this.textures.remove('map');
    this.textures.addCanvas('map', cv);
    this.add.image(0, 0, 'map').setOrigin(0);

    for (const n of m.npcs) {
      if (n.char === 'A') {
        const key = await creatureTexture(this, 'aurelion', true, 96);
        this.add.image(n.x * TILE + TILE / 2, n.y * TILE + TILE, key).setOrigin(0.5, 0.92).setDisplaySize(TILE * 1.6, TILE * 1.6).setDepth(n.y);
        this.add.text(n.x * TILE + TILE / 2, n.y * TILE - TILE * 0.7, '!', { fontFamily: 'Cinzel', fontSize: '20px', color: '#f5d98c', stroke: '#2a1a10', strokeThickness: 4 }).setOrigin(0.5).setDepth(50);
      } else {
        this.add.image(n.x * TILE, n.y * TILE, npcTexture(this, n.char)).setOrigin(0).setDepth(n.y);
      }
    }

    this.makePlayerLook();
    const c = store.char!;
    this.px = c.x;
    this.py = c.y;
    this.facing = c.facing ?? 'down';
    this.player = this.add.image(this.px * TILE, this.py * TILE, `pl-${this.facing}`).setOrigin(0).setDepth(this.py + 0.5);
    this.cameras.main.setBounds(0, 0, m.width * TILE, m.height * TILE);
    this.cameras.main.startFollow(this.player, true, 0.2, 0.2, -TILE / 2, -TILE / 2);
    this.cameras.main.setBackgroundColor('#1a0f08');
    this.overlay.setArea(c.area);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,SPACE,ENTER,E') as Record<string, Phaser.Input.Keyboard.Key>;
    kb.removeCapture('W,A,S,D,E,SPACE,ENTER');
    const act = () => this.action();
    this.keys.SPACE.on('down', act);
    this.keys.ENTER.on('down', act);
    this.keys.E.on('down', act);
    this.overlay.onAction = act;

    this.events.on(Phaser.Scenes.Events.WAKE, () => this.syncFromStore());
    const off = store.onChange(() => this.makePlayerLook());
    this.events.once(Phaser.Scenes.Events.DESTROY, off);
  }

  /** Re-place the player from the server state (after a battle, a loss teleports you home). */
  private syncFromStore() {
    const c = store.char;
    if (!c || !this.player) return;
    this.px = c.x;
    this.py = c.y;
    this.player.setPosition(c.x * TILE, c.y * TILE).setDepth(c.y + 0.5);
    this.overlay.setArea(c.area);
    this.overlay.show(true);
    this.moving = false;
  }

  private makePlayerLook() {
    const a = store.char?.appearance;
    if (!a) return;
    const key = JSON.stringify(a);
    if (key === this.lookKey) return;
    this.lookKey = key;
    playerTextures(this, a);
    this.player?.setTexture(`pl-${this.facing}`);
  }

  private blocked() {
    return this.moving || this.overlay.talking || !!drawerOpen() || modalOpen() || store.busy || !this.scene.isActive();
  }

  update() {
    if (!this.player || this.blocked()) return;
    const k = this.keys;
    const dir: Dir | null = (k.UP.isDown || k.W.isDown) ? 'up' : (k.DOWN.isDown || k.S.isDown) ? 'down'
      : (k.LEFT.isDown || k.A.isDown) ? 'left' : (k.RIGHT.isDown || k.D.isDown) ? 'right' : this.overlay.held;
    if (dir) void this.step(dir);
  }

  private solid(x: number, y: number) {
    const m = store.data.map;
    const t = m.tiles[y]?.[x];
    return t === undefined || m.solid.includes(t);
  }

  private async step(dir: Dir) {
    this.moving = true;
    this.facing = dir;
    this.player.setTexture(`pl-${dir}`);
    const [dx, dy] = DIRS[dir];
    const nx = this.px + dx, ny = this.py + dy;
    if (this.solid(nx, ny)) {
      // just turn; no server call needed to face a wall
      setTimeout(() => (this.moving = false), 90);
      return;
    }
    const tween = Promise.race([
      new Promise<void>((res) => this.tweens.add({ targets: this.player, x: nx * TILE, y: ny * TILE, duration: 150, onComplete: () => res() })),
      new Promise<void>((res) => setTimeout(res, 300)),
    ]);
    this.player.setDepth(ny + 0.5);
    try {
      const [r] = await Promise.all([api.step(dir), tween]);
      this.px = r.x;
      this.py = r.y;
      if (r.x !== nx || r.y !== ny) this.player.setPosition(r.x * TILE, r.y * TILE);
      this.overlay.setArea(r.area);
      if (r.refresh) void refreshChar();
      if (r.battle) { this.startBattle(r.battle); return; }
      if (r.lines?.length) { this.overlay.say(r.lines, () => (this.moving = false)); this.moving = false; return; }
    } catch (e) {
      await tween;
      await this.recover(e);
    }
    this.moving = false;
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
    const t = store.data.map.tiles[y]?.[x];
    if (!t || !TALKABLE.includes(t)) return;
    this.moving = true;
    api.interact(x, y).then((r) => {
      if (r.refresh) void refreshChar();
      this.overlay.say(r.lines, () => {
        if (r.battle) this.startBattle(r.battle);
        else if (r.open === 'evolution') evolutionModal();
      });
      this.moving = false;
    }).catch(async (e) => { this.moving = false; await this.recover(e); });
  }

  startBattle(b: BattleView) {
    this.moving = true;
    store.battle = b;
    this.overlay.show(false);
    this.cameras.main.flash(250, 255, 246, 200);
    setTimeout(() => {
      this.scene.sleep();
      this.scene.run('battle', { battle: b });
    }, 260);
  }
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
