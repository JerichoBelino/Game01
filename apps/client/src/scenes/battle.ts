import Phaser from 'phaser';
import { ARENA, ELEMENT_INFO, ITEMS, RAID, SKILLS, WORLD_BOSS, arenaTier, SPECIES, STATUS_INFO, captureChance, elementMultiplier, isDisabled, type Action, type BattleEvent, type Fighter, type Skill } from '@wildbond/shared';
import { api, ApiError, type BattleView, type DuelRoundView, type Outcome } from '../api';
import { net } from '../net';
import { clear, h, svg, toast } from '../dom';
import { itemSvg } from '../art/itemArt';
import { creatureSvg } from '../art/creatureArt';
import { store } from '../store';
import { closeModal, modal, openDrawer } from '../ui/panels';
import { refreshChar } from './world';
import { CHIBI_ORIGIN_Y, chibiTextures, creatureTexture, npcChibi } from './tex';
import { ActorAnimator } from './animManager';
import { playerChibi } from '../art/chibi';
import { leaveDungeon, nextStage } from '../ui/live';
import { loadBackdrop, paintArena, GRID_D, makeIso, type ArenaTheme, type Iso } from './arena';
import { auraFx, ensureFxTextures, healFx, impactFx, puffFx } from './fx';
import { installFx, ShockFX } from './shaders';
import { sfx } from '../audio/sfx';
import { music } from '../audio/music';

interface View {
  f: Fighter;
  box: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  anim: ActorAnimator;
  hp: Phaser.GameObjects.Graphics;
  hpText: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  status: Phaser.GameObjects.Text;
  size: number;
}

const STATUS_COLORS: Record<string, string> = { burn: '#ff8a4a', poison: '#b77cff', bleed: '#ff5a6a', stun: '#d68aff', sleep: '#9ecbff', freeze: '#a8f0ff', regen: '#6fd18a', taunt: '#f5d98c' };
const alive = (f: Fighter) => f.hp > 0;
const SKILL_BY_NAME = new Map(Object.values(SKILLS).map((s) => [s.name, s]));
const hex = (c: string) => Number.parseInt(c.slice(1), 16);

export class BattleScene extends Phaser.Scene {
  private b!: BattleView;
  private views = new Map<string, View>();
  private names = new Map<string, string>();
  private ui!: CommandBar;
  private turnTag!: HTMLElement;
  private bg!: Phaser.GameObjects.Image;
  private motes: Phaser.GameObjects.Arc[] = [];
  private resolving = false;
  private iso!: Iso;
  private cur: { actor: string; skill?: Skill } | null = null;
  // impact feel (see feel()): decaying trauma drives the shake; only the newest hit-stop restores time
  private trauma = 0;
  private shakeT = 0;
  private stopId = 0;
  private shock: ShockFX | null = null;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** duels: rounds already shown (the same round can arrive by socket and by reply), and the idle-rival timer */
  private duelSeen = new Set<string>();
  private nudgeTimer = 0;

  constructor() { super('battle'); }

  init(data: { battle: BattleView }) {
    this.b = data.battle;
    this.views.clear();
  }

  async create() {
    const stage = this.game.canvas.parentElement!;
    ensureFxTextures(this);
    this.bg = this.add.image(0, 0, '__DEFAULT').setOrigin(0).setDepth(-10);
    // dev only: lets the browser console poke the scene (e.g. __battle.feel('large', 500, 300))
    if (import.meta.env.DEV) (window as unknown as { __battle?: BattleScene }).__battle = this;
    this.trauma = 0;
    this.shock = null;
    if (installFx(this.game) && !this.calm) {
      this.cameras.main.setPostPipeline(ShockFX);
      this.shock = this.cameras.main.getPostPipeline(ShockFX) as ShockFX;
    }
    this.turnTag = h('div', { class: 'turn-tag' });
    stage.append(this.turnTag);
    this.ui = new CommandBar(stage, this);
    document.body.classList.add('in-battle');
    music.play('battle');
    this.duelSeen.clear();
    const offs = this.b.duel ? [
      net.on('duel:round', (d) => void this.duelRound(d as DuelRoundView)),
      net.on('duel:wait', (d) => {
        const v = (d as DuelRoundView).battle;
        if (v.turn !== this.b.turn || this.resolving) return;
        if (v.duel?.waiting) { this.b = v; this.duelWaiting(); }
        else if (!this.b.duel?.waiting) toast(`${v.duel?.opponent ?? 'Your rival'} is ready. Choose within 60 seconds.`);
      }),
    ] : [];
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { offs.forEach((f) => f()); clearTimeout(this.nudgeTimer); document.body.classList.remove('in-battle'); this.events.off('cmd-resize'); this.ui.destroy(); this.turnTag.remove(); this.scale.off('resize', this.layout, this); });
    this.scale.on('resize', this.layout, this);
    this.events.on('cmd-resize', () => {
      // re-fit only if the panel grew well past the room kept for it; never for a smaller panel
      if (this.ui.height > this.hudReserve + 24 && this.views.size) { this.reserveFor(this.ui.height); this.rebuild(); }
    });
    await this.prepareTextures(this.b);
    this.ui.render(this.b);
    this.rebuild();
    if (this.b.status !== 'active') this.finish(undefined);
    else if (this.b.duel?.waiting) this.duelWaiting();
  }

  private async prepareTextures(b: BattleView) {
    const c = store.char!;
    await chibiTextures(this, this.heroPrefix(), playerChibi(c.appearance, c.classId), ['right'], [0, 1]);
    const look = b.duel?.look ?? b.arena?.look;
    if (look) await chibiTextures(this, this.rivalPrefix(), playerChibi(look.appearance, look.classId), ['left'], [0, 1]);
    else if (b.enemies.some((f) => !f.speciesId)) await npcChibi(this, 'W', 'left');
    const all = [...b.allies, ...b.bench, ...b.enemies];
    await Promise.all([...all.filter((f) => f.speciesId).map((f) => creatureTexture(this, f.speciesId!, f.side === 'enemy')), loadBackdrop(this.theme(b))]);
  }

  private textureFor(f: Fighter) {
    if (f.speciesId) return `cr-${f.speciesId}-${f.side === 'enemy' ? 'l' : 'r'}`;
    if (f.side === 'ally') return `${this.heroPrefix()}-right-0`;
    return this.b.duel?.look ?? this.b.arena?.look ? `${this.rivalPrefix()}-left-0` : 'npc-W-left-0';
  }

  private rivalPrefix() {
    let h = 0;
    for (const ch of JSON.stringify(this.b.duel?.look ?? this.b.arena?.look ?? {})) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return `rival${(h >>> 0).toString(36)}`;
  }

  private heroPrefix() {
    const c = store.char!;
    let h = 0;
    for (const ch of JSON.stringify([c.appearance, c.classId])) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return `hero${(h >>> 0).toString(36)}`;
  }

  /**
   * Room kept for the move panel under the field. It is a steady reserve, not the panel's live
   * height: the panel changes size as you go from moves to skills to targets, and following it made
   * the whole field zoom in and out while you chose. It only ever grows (a taller panel on a phone).
   */
  private hudReserve = 0;
  private reserveFor(h: number) {
    const floor = Math.min(240, this.scale.height * 0.32);
    this.hudReserve = Math.max(this.hudReserve, floor, h);
  }
  get fieldH() { this.reserveFor(this.ui.height); return Math.max(200, this.scale.height - this.hudReserve - 20); }

  /** Grid spot on the isometric floor: your side upper-left, enemies lower-right, facing each other. */
  private slot(f: Fighter, i: number, n: number) {
    const D = GRID_D;
    if (f.side === 'ally') {
      // formation grid: column 0 = back line, 2 = front line (nearest the enemy)
      if (f.pos !== undefined) {
        const col = f.pos % 3;
        const row = Math.floor(f.pos / 3);
        return this.iso.at(0.5 + col * 1.45 + (row === 1 ? 0.25 : 0), D * [0.12, 0.5, 0.88][row]);
      }
      if (f.kind === 'character') return this.iso.at(1.1, D * 0.5);
      const pets = this.b.allies.length - 1;
      const rows = pets === 1 ? [0.5] : pets === 2 ? [0.25, 0.75] : [0.14, 0.5, 0.86];
      return this.iso.at(2.7 + (i % 2 ? 0 : 0.3), D * rows[i - 1]);
    }
    const spots: [number, number][][] = [
      [[7.9, 0.5]],
      [[7.6, 0.25], [7.8, 0.78]],
      [[7.3, 0.14], [8.8, 0.5], [7.3, 0.88]],
      [[7.2, 0.1], [8.8, 0.36], [7.2, 0.64], [8.8, 0.9]],
    ];
    // two huge raid bosses need more room between them
    const [gx, gy] = f.huge && n === 2 ? ([[6.9, 0.1], [9.0, 0.62]] as [number, number][])[i] : spots[Math.min(4, n) - 1][i];
    return this.iso.at(gx, D * gy);
  }

  private rebuild() {
    for (const v of this.views.values()) v.box.destroy();
    this.views.clear();
    this.iso = makeIso(this.scale.width, this.fieldH);
    for (const f of [...this.b.allies, ...this.b.bench, ...this.b.enemies]) this.names.set(f.id, f.name);
    const size = Phaser.Math.Clamp(this.iso.tw * 1.75, 72, 220);
    const text = (fs: number, color = '#ffffff') => ({ fontFamily: 'Nunito', fontSize: `${fs}px`, fontStyle: '800', color, stroke: '#140b05', strokeThickness: 4, align: 'center' });
    const make = (f: Fighter, i: number, n: number) => {
      const p = this.slot(f, i, n);
      const big = ['aurelion', 'umbraxis', 'eonwhale', 'tidewyrm'].includes(f.speciesId ?? '');
      const person = !f.speciesId;
      const s = person ? size * 1.2 : size * (f.huge ? 1.5 : big ? 1.3 : 1);
      const shadow = this.add.ellipse(0, 0, s * 0.62, s * 0.2, 0x000000, 0.45);
      const sprite = this.add.image(0, 0, this.textureFor(f)).setDisplaySize(person ? s * 0.667 : s, s).setOrigin(0.5, person ? CHIBI_ORIGIN_Y : 0.88);
      const label = this.add.text(0, s * 0.1 + 2, '', { fontFamily: 'Cinzel', fontSize: '12px', fontStyle: '700', color: f.side === 'ally' ? '#f3ead2' : '#ffd9a0', stroke: '#000000', strokeThickness: 3, align: 'center' }).setOrigin(0.5, 0);
      const hp = this.add.graphics();
      const hpText = this.add.text(0, 0, '', { fontFamily: 'Nunito', fontSize: '10px', fontStyle: '800', color: '#ffffff', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 0.5);
      const status = this.add.text(0, 0, '', text(13, '#d68aff')).setOrigin(0.5, 1);
      const box = this.add.container(p.x, p.y, [shadow, sprite, label, hp, hpText, status]).setDepth(p.y);
      sprite.setInteractive({ useHandCursor: true, pixelPerfect: false }).on('pointerdown', () => this.ui.pickTarget(f.id));
      const pref = person ? (f.side === 'ally' ? this.heroPrefix() : this.rivalPrefix()) : '';
      const anim = new ActorAnimator(this, sprite, pref, sprite.scaleX, sprite.scaleY, person && !!pref, i * 0.9);
      anim.setFacing(f.side === 'ally' ? 'right' : 'down_left');
      if (!alive(f)) anim.setDefeated(true);
      const v: View = { f, box, sprite, anim, hp, hpText, label, status, size: s };
      this.views.set(f.id, v);
      this.paint(v);
      if (f.tint) sprite.setTint(f.tint);
      if (!alive(f)) sprite.setAlpha(0.3).setTint(0x555555);
    };
    this.b.allies.forEach((f, i) => make(f, i, this.b.allies.length));
    this.b.enemies.forEach((f, i) => make(f, i, this.b.enemies.length));
    this.drawBg();
    const k = this.b.kind;
    this.turnTag.textContent = k === 'raid'
      ? `Raid · Turn ${this.b.turn}/${RAID.turnLimit}${this.b.phase > 1 ? ' · Enraged' : ''}`
      : k === 'worldboss' ? `World Boss · Turn ${this.b.turn}/${WORLD_BOSS.turnLimit}${this.b.phase > 1 ? ' · Enraged' : ''}`
        : k === 'arena' ? `Arena vs ${this.b.arena?.name ?? 'rival'} · Turn ${this.b.turn}/${ARENA.turnLimit}`
          : k === 'tower' ? `Tower · Floor ${this.b.tower?.floor ?? '?'} · Turn ${this.b.turn}`
            : `Turn ${this.b.turn}${k === 'boss' && this.b.phase > 1 ? ' · Phase 2' : ''}`;
  }

  private layout() {
    if (!this.views.size) return;
    this.hudReserve = 0; // a new window size: measure the room for the panel afresh
    this.rebuild();
  }

  private theme(b: BattleView = this.b): ArenaTheme {
    const thicket = (b.kind === 'boss' && b.bossId !== 'tidewyrm') || store.char?.area === 'Dusk Thicket';
    const mapTheme = store.data.maps[store.char?.mapId ?? '']?.theme ?? 'meadow';
    if (thicket && (mapTheme === 'meadow' || mapTheme === 'coast')) return 'thicket';
    if (mapTheme === 'tavern') return 'meadow';
    return mapTheme;
  }

  private drawBg() {
    const W = this.scale.width, H = this.scale.height;
    const canvas = paintArena(this.iso, W, H, this.theme());
    if (this.textures.exists('arena-bg')) this.textures.remove('arena-bg');
    this.textures.addCanvas('arena-bg', canvas);
    this.bg.setTexture('arena-bg').setDisplaySize(W, H);
    this.ambient(W);
  }

  /** Drifting life above the field: pollen in the meadow, sea spray on the coast, fireflies in the thicket. */
  private ambient(W: number) {
    for (const m of this.motes) { this.tweens.killTweensOf(m); m.destroy(); }
    this.motes = [];
    const theme = this.theme();
    const [color, glow, n] = ({
      coast: [0xe8f8ff, 0.5, 26], thicket: [0xd8ff8a, 0.95, 22], volcanic: [0xff8a3a, 0.95, 30],
      highland: [0xb8f0ff, 0.8, 24], sanctum: [0xd8c4ff, 0.95, 32], meadow: [0xfff2b0, 0.7, 30],
    } as Record<ArenaTheme, [number, number, number]>)[theme];
    const H = this.fieldH;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * W, y = 40 + Math.random() * (H - 40);
      const r = theme === 'thicket' ? 1.6 + Math.random() * 1.6 : 1 + Math.random() * 1.8;
      const m = this.add.circle(x, y, r, color, glow).setDepth(9000).setBlendMode(Phaser.BlendModes.ADD);
      this.motes.push(m);
      const drift = () => {
        const dx = theme === 'coast' ? 40 + Math.random() * 60 : (Math.random() - 0.5) * 70;
        const dy = theme === 'thicket' ? (Math.random() - 0.5) * 50 : -20 - Math.random() * 40;
        this.tweens.add({ targets: m, x: m.x + dx, y: m.y + dy, alpha: { from: glow, to: Math.random() * 0.3 }, duration: 2600 + Math.random() * 3000, ease: 'Sine.inOut',
          onComplete: () => { if (m.x > W + 10 || m.y < 20) { m.setPosition(Math.random() * W, H - Math.random() * 60); } drift(); } });
      };
      drift();
    }
  }

  /** Nameplate: framed HP bar (number inside) over the head, statuses above it, name and level at the feet. */
  private paint(v: View) {
    const f = v.f;
    const w = Phaser.Math.Clamp(v.size * 0.5, 54, 92);
    v.label.setText(`${f.name}  Lv.${f.level}`);
    const g = v.hp.clear();
    const y = (f.speciesId ? -v.size * 0.86 : -v.size * 0.84) - (f.speciesId ? 4 : 14);
    const pct = Math.max(0, f.hp / f.maxHp);
    const mp = f.kind === 'character' && f.side === 'ally' && f.maxMp > 0;
    const bh = 10;
    g.fillStyle(0x000000, 0.75).fillRect(-w / 2 - 2, y - 2, w + 4, (mp ? bh + 6 : bh) + 4);
    g.lineStyle(1, 0x8a6a3a, 0.9).strokeRect(-w / 2 - 2, y - 2, w + 4, (mp ? bh + 6 : bh) + 4);
    g.fillStyle(0x2a0a06, 1).fillRect(-w / 2, y, w, bh);
    const col = f.side === 'enemy' ? [0xe0402a, 0x8a1408] : pct < 0.3 ? [0xe0402a, 0x8a1408] : [0x5ad05a, 0x1d6a1d];
    g.fillGradientStyle(col[0], col[0], col[1], col[1], 1).fillRect(-w / 2, y, w * pct, bh);
    g.fillStyle(0xffffff, 0.22).fillRect(-w / 2, y, w * pct, 2);
    if (f.shield > 0) g.fillStyle(0x9fe6ff, 0.9).fillRect(-w / 2, y - 3, Math.min(w, (w * f.shield) / f.maxHp), 2);
    if (mp) {
      g.fillStyle(0x0a1022, 1).fillRect(-w / 2, y + bh + 1, w, 4);
      g.fillGradientStyle(0x6ab8ff, 0x6ab8ff, 0x1f4fa0, 0x1f4fa0, 1).fillRect(-w / 2, y + bh + 1, w * (f.mp / f.maxMp), 4);
    }
    v.hpText.setText(`${f.hp}`).setY(y + bh / 2 + 1).setOrigin(0.5, 0.5);
    const down = !alive(f);
    g.setVisible(!down);
    v.hpText.setVisible(!down);
    v.status.setVisible(!down);
    const st = f.statuses.map((s) => STATUS_INFO[s.id]?.name ?? s.id);
    const first = f.statuses[0]?.id;
    v.status.setText(st.join(' ')).setColor(first ? STATUS_COLORS[first] ?? '#f5d98c' : '#f5d98c').setY(y - 5);
  }

  /** Big pop-up number with a gradient fill, like a hit counter. */
  private float(id: string, text: string, color: string, big = false) {
    const v = this.views.get(id);
    if (!v) return;
    const fs = big ? 44 : 30;
    const t = this.add.text(v.box.x + Phaser.Math.Between(-14, 14), v.box.y - v.size * 0.95, text, {
      fontFamily: 'Cinzel', fontSize: `${fs}px`, fontStyle: '700', color, stroke: '#2a0e04', strokeThickness: big ? 7 : 6,
    }).setOrigin(0.5).setDepth(6000).setScale(0.4);
    if (/^[0-9]/.test(text)) {
      const grad = t.context.createLinearGradient(0, 0, 0, t.height);
      grad.addColorStop(0, big ? '#ffffff' : '#fff3b0');
      grad.addColorStop(0.5, big ? '#ffd23f' : '#ffb02e');
      grad.addColorStop(1, big ? '#ff3a2a' : '#e8561e');
      t.setFill(grad);
    }
    this.tweens.add({ targets: t, scale: 1.15, duration: 120, ease: 'Back.easeOut', yoyo: false, onComplete: () => this.tweens.add({ targets: t, scale: 1, duration: 80 }) });
    this.tweens.add({ targets: t, y: t.y - 54, alpha: 0, delay: 380, duration: 760, ease: 'Cubic.easeIn' });
    setTimeout(() => t.destroy(), 1300);
  }

  /** Real-time pacing (not the frame clock), so a throttled background tab still plays rounds. */
  /**
   * Hit feedback in three tiers (game-feel): small = a light shake; medium = shake, a 50 ms freeze and a
   * small ripple; large = a big shake, a 110 ms freeze, a strong ripple with a colour split and a zoom punch.
   * Shake and freeze run in real time so neither can stick.
   */
  private feel(tier: 'small' | 'medium' | 'large', x: number, y: number) {
    const k = this.calm ? 0.3 : 1;
    this.trauma = Math.min(1, this.trauma + { small: 0.18, medium: 0.4, large: 0.8 }[tier] * k);
    if (tier === 'small') return;
    this.shock?.fire(x, y, tier === 'large' ? 1 : 0.55, tier === 'large' ? 1 : 0);
    const id = ++this.stopId;
    this.tweens.timeScale = 0.05;
    setTimeout(() => { if (id === this.stopId && this.sys.isActive()) this.tweens.timeScale = 1; }, tier === 'large' ? 110 : 50);
    if (tier === 'large' && !this.calm) {
      const cam = this.cameras.main;
      cam.zoomTo(1.06, 70, 'Quad.easeOut', true);
      setTimeout(() => { if (this.sys.isActive()) cam.zoomTo(1, 260, 'Back.easeOut', true); }, 130);
    }
  }

  update(_time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    for (const v of this.views.values()) v.anim.update(dt);
    this.shock?.advance(delta);
    const cam = this.cameras.main;
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - delta / 1000 * 1.6);
      this.shakeT += delta / 1000 * 30;
      const s = this.trauma * this.trauma;
      // summed sines: smooth, never a per-frame random buzz
      cam.setScroll(14 * s * Math.sin(this.shakeT * 1.7), 9 * s * Math.sin(this.shakeT * 2.3));
      cam.setRotation(0.012 * s * Math.sin(this.shakeT * 1.1));
    } else if (cam.scrollX || cam.scrollY) { cam.setScroll(0, 0); cam.setRotation(0); }
  }

  /** The actor glows in the skill's element colour as it lets the skill go (Phaser's glow shader). */
  private glow(v: View, color: number) {
    const fx = v.sprite.preFX?.addGlow(color, 0, 0, false, 0.1, 10);
    if (!fx) return;
    this.tweens.add({ targets: fx, outerStrength: 5, duration: 160, yoyo: true, hold: 120, ease: 'Sine.easeOut', onComplete: () => v.sprite.preFX?.remove(fx) });
  }

  /** Battle speed (1× or 2×, remembered on this device) shortens every pause and awaited animation. */
  private wait(ms: number) { return new Promise<void>((r) => setTimeout(r, ms / battleSpeed())); }
  /** Await a tween, but never longer than its duration plus a margin. */
  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig, ms: number) {
    const sp = battleSpeed();
    const c = typeof cfg.duration === 'number' ? { ...cfg, duration: cfg.duration / sp } : cfg;
    return Promise.race([new Promise<void>((r) => this.tweens.add({ ...c, onComplete: () => r() })), this.wait(ms + 150)]);
  }

  /** Plays the server's events one by one, then snaps to the new state. */
  private async play(events: BattleEvent[]) {
    for (const e of events) {
      if (!this.scene.isActive()) return;
      switch (e.t) {
        case 'act': {
          const v = this.views.get(e.actor);
          const skill = SKILL_BY_NAME.get(e.skill);
          this.cur = { actor: e.actor, skill };
          this.ui.log(`${e.name} used ${e.skill}.`, true);
          if (v) {
            // lunge along the iso diagonal toward the other team; ActorAnimator plays attack dash or arcane cast
            const isCast = !!skill && skill.kind !== 'damage';
            v.anim.playAction(isCast ? 'cast' : 'attack', isCast ? 0.48 : 0.34);
            if (!isCast) {
              const dx = v.f.side === 'ally' ? 30 : -30, dy = v.f.side === 'ally' ? 15 : -15;
              this.tweens.add({ targets: v.box, x: v.box.x + dx, y: v.box.y + dy, duration: 130, yoyo: true, ease: 'Quad.easeOut' });
            }
            if (skill) this.glow(v, skill.element === 'neutral' ? 0xfff1c0 : hex(ELEMENT_INFO[skill.element].color));
            if (skill && skill.kind !== 'damage') auraFx(this, v.box.x, v.box.y, v.size, hex(ELEMENT_INFO[skill.element].color));
            else if (skill && skill.element !== 'neutral') auraFx(this, v.box.x, v.box.y, v.size * 0.6, hex(ELEMENT_INFO[skill.element].color));
          }
          await this.wait(skill && skill.kind === 'damage' ? 260 : 330);
          break;
        }
        case 'dmg': {
          const v = this.views.get(e.target);
          if (v) {
            const el = this.cur?.skill?.element ?? 'neutral';
            impactFx(this, el, v.box.x, v.box.y - v.size * 0.4, v.size);
            v.f.hp = e.hp; v.f.shield = e.shield;
            this.paint(v);
            v.anim.playAction('hit', 0.28);
            // flash the element's colour, then white, then back
            const flash = el === 'neutral' ? 0xffffff : hex(ELEMENT_INFO[el as keyof typeof ELEMENT_INFO]?.color ?? '#ffffff');
            v.sprite.setTintFill(flash);
            setTimeout(() => v.sprite.active && v.sprite.setTintFill(0xffffff), 50);
            setTimeout(() => v.sprite.active && (v.f.tint ? v.sprite.setTint(v.f.tint) : v.sprite.clearTint()), 110);
            this.tweens.add({ targets: v.sprite, x: { from: v.f.side === 'enemy' ? 14 : -14, to: 0 }, duration: 220, ease: 'Back.easeOut' });
            sfx.hit(!!e.crit);
            const hx = v.box.x, hy = v.box.y - v.size * 0.4;
            this.feel(e.crit ? 'large' : e.amount >= v.f.maxHp * 0.3 || e.mult >= 1.4 ? 'medium' : 'small', hx, hy);
          }
          const tag = e.mult >= 1.4 ? ' Strong!' : e.mult > 0 && e.mult <= 0.7 ? ' Resisted' : '';
          this.float(e.target, `${e.amount}${e.crit ? '!' : ''}`, e.crit ? '#ffe066' : '#ffffff', e.crit);
          this.ui.log(`${this.names.get(e.target)} took ${e.amount}${e.crit ? ' (critical)' : ''}.${tag}`);
          await this.wait(260);
          break;
        }
        case 'heal': {
          const v = this.views.get(e.target);
          if (v) {
            // a fallen raid twin rising again through the Soul Link
            if (v.sprite.alpha < 1 && e.hp > 0) { this.tweens.killTweensOf(v.sprite); v.sprite.setAlpha(1).setY(0); v.anim.setDefeated(false); if (v.f.tint) v.sprite.setTint(v.f.tint); else v.sprite.clearTint(); }
            v.f.hp = e.hp; this.paint(v); healFx(this, v.box.x, v.box.y, v.size); sfx.heal();
          }
          this.float(e.target, `+${e.amount}`, '#6fd18a');
          this.ui.log(`${this.names.get(e.target)} recovered ${e.amount} HP.`);
          await this.wait(220);
          break;
        }
        case 'mp': {
          const v = this.views.get(e.target);
          if (v) { v.f.mp = e.mp; this.paint(v); }
          this.float(e.target, `+${e.amount} MP`, '#4aa3ff');
          await this.wait(180);
          break;
        }
        case 'miss':
          this.float(e.target, 'Miss', '#c9b493');
          this.ui.log(`It missed ${this.names.get(e.target)}.`);
          await this.wait(200);
          break;
        case 'status': {
          const v = this.views.get(e.target);
          const name = STATUS_INFO[e.status]?.name ?? e.status;
          if (v) {
            if (e.on) { if (!v.f.statuses.some((s) => s.id === e.status)) v.f.statuses.push({ id: e.status, turns: 1 }); }
            else v.f.statuses = v.f.statuses.filter((s) => s.id !== e.status);
            this.paint(v);
          }
          if (e.on) this.float(e.target, name, STATUS_COLORS[e.status] ?? '#f5d98c');
          this.ui.log(e.on ? `${this.names.get(e.target)} is affected by ${name}.` : `${this.names.get(e.target)}'s ${name} wore off.`);
          await this.wait(e.on ? 200 : 60);
          break;
        }
        case 'shield': {
          const v = this.views.get(e.target);
          if (v) { v.f.shield += e.amount; this.paint(v); auraFx(this, v.box.x, v.box.y, v.size, 0x9fe6ff); }
          this.float(e.target, `Shield ${e.amount}`, '#9fe6ff');
          this.ui.log(`${this.names.get(e.target)} is shielded.`);
          await this.wait(180);
          break;
        }
        case 'cleanse':
          this.float(e.target, 'Cleansed', '#fff6c8');
          await this.wait(160);
          break;
        case 'skip':
          this.float(e.actor, STATUS_INFO[e.reason]?.name ?? 'Can\'t move', STATUS_COLORS[e.reason] ?? '#c9b493');
          this.ui.log(`${this.names.get(e.actor)} can't move (${STATUS_INFO[e.reason]?.name ?? e.reason}).`);
          await this.wait(220);
          break;
        case 'tick': {
          const v = this.views.get(e.target);
          if (v) { v.f.hp = e.hp; this.paint(v); puffFx(this, v.box.x, v.box.y - v.size * 0.4, hex(STATUS_COLORS[e.status] ?? '#ffffff')); }
          const harm = e.status !== 'regen';
          this.float(e.target, `${harm ? '-' : '+'}${e.amount}`, STATUS_COLORS[e.status] ?? '#fff');
          this.ui.log(`${this.names.get(e.target)} ${harm ? 'suffers' : 'regains'} ${e.amount} from ${STATUS_INFO[e.status]?.name ?? e.status}.`);
          await this.wait(180);
          break;
        }
        case 'faint': {
          const v = this.views.get(e.target);
          if (v) {
            v.anim.setDefeated(true);
            this.tweens.add({ targets: v.sprite, alpha: 0.3, y: 8, duration: 350, onComplete: () => v.sprite.setTint(0x555555) });
            this.feel('medium', v.box.x, v.box.y - v.size * 0.3);
          }
          this.ui.log(`${this.names.get(e.target)} fainted!`, true);
          await this.wait(380);
          break;
        }
        case 'capture':
          await this.captureAnim(e);
          break;
        case 'flee':
          this.ui.log(this.b.kind === 'raid' || this.b.kind === 'worldboss' ? 'You pull your team back.' : this.b.kind === 'arena' ? 'You give up the fight.' : this.b.kind === 'tower' ? 'You step back down the stairs.' : e.success ? 'You got away safely.' : 'Couldn\'t get away!', true);
          await this.wait(300);
          break;
        case 'swap':
          this.ui.log(`${this.names.get(e.out)} switched out for ${this.names.get(e.in)}.`);
          await this.wait(200);
          break;
        case 'text':
          this.ui.log(e.text, true);
          await this.wait(450);
          break;
        case 'end':
          break;
      }
    }
  }

  private async captureAnim(e: Extract<BattleEvent, { t: 'capture' }>) {
    const v = this.views.get(e.target);
    if (!v) return;
    const from = this.views.get('c')?.box ?? { x: 100, y: this.fieldH * 0.6 };
    const seal = this.add.circle(from.x, from.y - 40, 13, 0xe2b85c).setStrokeStyle(3, 0x6b3d10).setDepth(1000);
    await this.tween({ targets: seal, x: v.box.x, y: v.box.y - v.size * 0.3, duration: 420, ease: 'Sine.easeOut' }, 420);
    this.tweens.add({ targets: v.sprite, scale: v.sprite.scale * 0.2, alpha: 0, duration: 260 });
    await this.wait(300);
    for (let i = 0; i < e.shakes; i++) {
      sfx.sealShake();
      await this.tween({ targets: seal, angle: { from: -25, to: 25 }, duration: 180, yoyo: true }, 360);
      await this.wait(160);
    }
    sfx.capture(e.success);
    if (e.success) {
      seal.setFillStyle(0xf5d98c);
      this.float(e.target, 'Bonded!', '#f5d98c', true);
      this.ui.log(`${this.names.get(e.target)} was bonded! (${e.chance}% chance)`, true);
      await this.wait(600);
    } else {
      seal.destroy();
      v.sprite.setAlpha(1).setDisplaySize(v.size, v.size);
      this.float(e.target, 'Broke free', '#c9b493');
      this.ui.log(`${this.names.get(e.target)} broke free. (${e.chance}% chance)`);
      await this.wait(300);
    }
    seal.destroy();
  }

  async submit(actions: Action[]) {
    if (this.resolving) return;
    if (this.b.duel) { await this.duelSubmit(actions); return; }
    this.resolving = true;
    this.ui.lock(true);
    try {
      const r = await api.act(this.b.id, this.b.turn, actions);
      await this.play(r.events);
      const changedTeam = r.battle.allies.map((a) => a.id).join() !== this.b.allies.map((a) => a.id).join();
      this.b = r.battle;
      if (changedTeam) await this.prepareTextures(this.b);
      if (r.battle.status !== 'active') { this.rebuild(); this.finish(r.outcome); }
      else { this.ui.render(this.b); this.rebuild(); }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // out of sync (another tab, a double click): reload the true battle state
        toast(e.message);
        const { battle } = await api.activeBattle();
        if (battle) { this.b = battle; this.rebuild(); this.ui.render(this.b); }
        else this.leave();
      } else {
        toast(e instanceof ApiError ? e.message : 'Connection problem, try again');
        this.ui.render(this.b);
      }
    } finally {
      this.resolving = false;
      this.ui.lock(false);
    }
  }

  // ------------------------------------------------------------------ duels
  private async duelSubmit(actions: Action[]) {
    this.ui.lock(true);
    try {
      const r = await api.duelAct(this.b.id, this.b.turn, actions);
      if (r.events) await this.duelRound(r);
      else { this.b = r.battle; this.duelWaiting(); }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Connection problem, try again');
      const { battle } = await api.activeBattle().catch(() => ({ battle: null }));
      if (battle) { this.b = battle; this.rebuild(); battle.duel?.waiting ? this.duelWaiting() : this.ui.render(this.b); }
      else this.leave();
    } finally {
      this.ui.lock(false);
    }
  }

  /** "Waiting for your rival", and once their minute is up, ask the server to move for them. */
  private duelWaiting() {
    const d = this.b.duel!;
    this.ui.waiting(`Waiting for ${d.opponent} to choose…`, d.deadline, () => this.duelForfeit());
    clearTimeout(this.nudgeTimer);
    if (d.deadline) this.nudgeTimer = window.setTimeout(() => { void api.duelNudge(this.b.id).catch(() => {}); }, Math.max(0, d.deadline - Date.now()) + 1500);
  }

  /** Plays one duel round (from the reply or the socket, whichever comes first). */
  private async duelRound(r: DuelRoundView) {
    const key = `${r.battle.turn}:${r.battle.status}`;
    if (this.duelSeen.has(key) || !r.events) return;
    this.duelSeen.add(key);
    clearTimeout(this.nudgeTimer);
    while (this.resolving) await this.wait(50);
    this.resolving = true;
    this.ui.lock(true);
    try {
      await this.play(r.events);
      this.b = r.battle;
      this.rebuild();
      if (this.b.status !== 'active') this.finishDuel();
      else this.ui.render(this.b);
    } finally {
      this.resolving = false;
      this.ui.lock(false);
    }
  }

  duelForfeit() {
    modal('Give up the duel?', [h('p', {}, `${this.b.duel!.opponent} wins if you give up.`)], [
      ['Keep fighting', 'ghost', closeModal],
      ['Give up', 'primary', async () => {
        closeModal();
        try { await this.duelRound(await api.duelForfeit(this.b.id)); } catch (e) { toast(e instanceof ApiError ? e.message : 'Connection problem'); }
      }],
    ]);
  }

  private finishDuel() {
    this.ui.hide();
    const won = this.b.status === 'won';
    if (won) {
      sfx.fanfare();
      for (const v of this.views.values()) if (v.f.side === 'ally' && alive(v.f)) v.anim.playAction('victory', 0.8);
    }
    const rival = this.b.duel!.opponent;
    modal(won ? 'Duel won!' : 'Duel lost', [
      h('p', { style: 'margin:0' }, won ? `You beat ${rival}!` : `${rival} wins this one.`),
      h('p', { class: 'muted', style: 'margin:0' }, 'Duels are just for fun: no gold or XP changes hands, and everyone is back to full strength.'),
    ], [['Continue', 'primary', () => { closeModal(); this.leave(); }]]);
  }

  private finish(outcome: Outcome | undefined) {
    if (this.b.duel) { this.finishDuel(); return; }
    this.ui.hide();
    const status = outcome?.status ?? this.b.status;
    const raid = outcome?.raid;
    const arena = outcome?.arena;
    const tower = outcome?.tower;
    const k = this.b.kind;
    const title = k === 'raid'
      ? (raid?.defeated ? 'Raid cleared!' : status === 'lost' ? 'Defeated…' : 'Raid fight over')
      : k === 'worldboss' ? (raid?.defeated ? 'World boss slain!' : status === 'lost' ? 'Overwhelmed…' : 'Fight over')
        : k === 'arena' ? (arena?.won ? 'Arena victory!' : 'Arena defeat')
          : k === 'tower' ? (tower?.cleared ? `Floor ${tower.floor} cleared!` : status === 'fled' ? 'Left the tower' : 'Defeated…')
            : { won: 'Victory!', captured: 'Bonded!', lost: 'Defeated…', fled: 'Escaped', active: '' }[status];
    if (status === 'won' || status === 'captured') {
      sfx.fanfare();
      for (const v of this.views.values()) if (v.f.side === 'ally' && alive(v.f)) v.anim.playAction('victory', 0.8);
    }
    const r = outcome?.rewards;
    const list = h('ul', { class: 'reward-list' });
    if (raid) list.append(h('li', { style: 'color:var(--gold2)' }, `⚔ ${raid.damage.toLocaleString()} damage to ${k === 'worldboss' ? 'the world boss' : 'the raid bosses'}`));
    if (arena) {
      const t = arenaTier(arena.rating);
      list.append(h('li', { style: `color:${t.color};font-weight:800` }, `${t.name} · rating ${arena.rating} (${arena.delta > 0 ? '+' : ''}${arena.delta})`));
    }
    if (tower?.reward) {
      const tr = tower.reward;
      list.append(h('li', { style: 'color:var(--gold2)' }, `🏯 First clear: +${tr.gold} gold${tr.gems ? `, +${tr.gems} gems` : ''}${tr.items.map(([id, n]) => `, +${n} ${ITEMS[id]?.name ?? id}`).join('')}`));
    }
    if (r) {
      if (r.charXp) list.append(h('li', {}, `+${r.charXp} XP for ${store.char!.name}`));
      const petXp = Object.values(r.petXp ?? {});
      if (petXp.length) list.append(h('li', {}, `+${Math.max(...petXp)} XP for your creatures`));
      if (r.gold) list.append(h('li', {}, `+${r.gold} gold`));
      if (r.bossGems) list.append(h('li', {}, `+${r.bossGems} gems`));
      for (const [id, n] of [...(r.items ?? []), ...(r.bossItems ?? [])]) list.append(h('li', {}, `+${n} ${ITEMS[id]?.name ?? id}`));
      for (const l of r.levelUps ?? []) list.append(h('li', { style: 'color:var(--gold2)' }, `${l.name} reached level ${l.level}!`));
      for (const c of r.caught ?? []) list.append(h('li', { style: 'color:var(--gold2)' }, `${SPECIES[c.speciesId].name} joined your ${c.location === 'team' ? 'team' : 'den'}!`));
      for (const n of r.evolveReady ?? []) list.append(h('li', {}, `✦ ${n} is ready to evolve. Visit Sage Rowan.`));
    }
    const lines = (outcome?.lines ?? []).map((l) => h('p', { style: 'margin:0' }, l));
    for (const q of outcome?.quests ?? []) lines.push(h('p', { style: `margin:0;font-weight:800;color:${q.ready ? '#7fe0ff' : '#f2c25c'}` }, `📜 ${q.text}`));
    const dun = outcome?.dungeon;
    for (const g of dun?.rewards ?? []) list.append(h('li', { style: 'color:var(--gold2)' }, `⛰ +${g}`));
    const buttons: Parameters<typeof modal>[2] = dun && dun.next !== null
      ? [['Leave dungeon', 'ghost', () => { closeModal(); void this.leave().then(() => leaveDungeon()); }],
        [`Stage ${dun.next + 1} of ${dun.total}`, 'primary', () => { closeModal(); void this.leave().then(() => nextStage((b) => (this.scene.get('world') as unknown as { startBattle(b: BattleView): void }).startBattle(b))); }]]
      : k === 'tower' && tower?.cleared
        ? [['Challenge Hall', 'ghost', () => { closeModal(); void this.leave().finally(() => openDrawer('hall')); }],
          [`Climb to floor ${tower.floor + 1}`, 'primary', () => { closeModal(); void this.leave().then(async () => {
            try { const r = await api.towerFight(); store.setChar(r.character); (this.scene.get('world') as unknown as { startBattle(b: BattleView): void }).startBattle(r.battle); } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not climb on'); }
          }); }]]
        : k === 'arena' || k === 'worldboss' || k === 'tower'
          ? [['Continue', 'ghost', () => { closeModal(); this.leave(); }], ['Challenge Hall', 'primary', () => { closeModal(); void this.leave().finally(() => openDrawer('hall')); }]]
          : [['Continue', 'primary', () => { closeModal(); this.leave(); }]];
    modal(title || 'Battle over', [...lines, list.childElementCount ? list : null], buttons);
  }

  async leave() {
    store.battle = null;
    await refreshChar();
    this.scene.stop();
    this.scene.wake('world');
  }
}

// ======================================================================= command bar (HTML)
interface Pending { kind: Action['kind']; skillId?: string; itemId?: string; need: 'enemy' | 'creature' | 'ally' | 'bench' | null }

const SPEED_KEY = 'wb_battle_speed';
export const battleSpeed = () => (localStorage.getItem(SPEED_KEY) === '2' ? 2 : 1);

/** '▲ Strong' / '▼ Weak' for a skill element against a target, or '' when neutral. */
function matchup(element: string, target: Fighter) {
  const m = elementMultiplier(element as Parameters<typeof elementMultiplier>[0], target.element as Parameters<typeof elementMultiplier>[1]);
  return m > 1 ? ' · ▲ Strong' : m < 1 ? ' · ▼ Weak' : '';
}

/** Small battle glyphs (24×24, currentColor). Original artwork. */
const GLYPHS: Record<string, string> = {
  attack: '<path d="M19.5 2.5 22 5l-11 11-2.5-2.5z"/><path d="M7.5 13.5 11 17l-1.6 1.6-1.2-.9-3.4 3.4-2-2 3.4-3.4-.9-1.2z"/>',
  skills: '<path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z"/><path d="M19 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" opacity=".8"/>',
  defend: '<path d="M12 2 20 5v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z"/><path fill="#1a0f08" d="M12 5.2 17 7v4c0 3.4-2.1 6.4-5 7.7z" opacity=".35"/>',
  items: '<path d="M9.5 2.5h5v2h-5z"/><path d="M10 4.5h4v3.4c3 1.1 5 3.8 5 6.9 0 4-3.2 6.7-7 6.7s-7-2.7-7-6.7c0-3.1 2-5.8 5-6.9z"/>',
  seals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2" fill="none" stroke="#1a0f08" stroke-width="1.8" opacity=".5"/><circle cx="12" cy="12" r="1.8" fill="#1a0f08" opacity=".5"/>',
  flee: '<circle cx="14.5" cy="4" r="2.2"/><path d="M11 7.5l4 1.2 2.6 3.3-1.6 1.2-2-2.4-1.3 3.6 2.6 2.6V22h-2v-4.2l-2.8-2.4-1.3 3.3-4.4 1.2-.5-1.9 3.4-1 2.3-6.6-1.6.6-1.5 2.9-1.8-.9 2-3.9z"/>',
  swap: '<path d="M4 8h12.2l-2.6-2.6L15 4l5 5-5 5-1.4-1.4 2.6-2.6H4zM20 16H7.8l2.6 2.6L9 20l-5-5 5-5 1.4 1.4L7.8 14H20z"/>',
  slash: '<path d="M4 20 18.5 5.5l1 1L5 21zM8 20.5 20.5 8l.9 1L9 21.4zM3 16 15.5 3.6l.9 1L4 17z"/>',
  burst: '<path d="M12 1.5l1.8 6 5.6-3-3 5.6 6 1.9-6 1.8 3 5.6-5.6-3-1.8 6-1.9-6-5.6 3 3-5.6-6-1.8 6-1.9-3-5.6 5.6 3z"/>',
  heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  roar: '<path d="M3 9h4l5-4.5v15L7 15H3z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  buff: '<path d="M12 3l7 7h-4.5v5h-5v-5H5z"/><path d="M7 18h10v3H7z"/>',
};
const glyph = (name: string) => svg(`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${GLYPHS[name] ?? GLYPHS.skills}</svg>`);
/** Picks a glyph that says what a skill does: a slash, a burst for hits-all, a cross for heals, a shield, a roar or an up-arrow. */
function skillGlyph(s: Skill) {
  if (s.kind === 'heal') return 'heal';
  if (s.kind === 'damage') return s.target.startsWith('all') ? 'burst' : 'slash';
  if (/taunt|roar|howl|cry/i.test(s.name + s.desc)) return 'roar';
  if (/shield|guard|bulwark|wall|armor|skin/i.test(s.name + s.desc)) return 'defend';
  return 'buff';
}

class CommandBar {
  private el: HTMLElement;
  private main: HTMLElement;
  private logEl: HTMLElement;
  private b!: BattleView;
  private actors: Fighter[] = [];
  private chosen: Action[] = [];
  private pending: Pending | null = null;
  private locked = false;
  private keyHandler = (e: KeyboardEvent) => this.onKey(e);

  constructor(stage: HTMLElement, private scene: BattleScene) {
    this.main = h('div');
    this.logEl = h('div', { class: 'log', 'aria-live': 'polite', 'aria-label': 'Battle log' });
    this.el = h('section', { class: 'cmd frame', 'aria-label': 'Battle commands' }, this.main, this.logEl);
    stage.append(this.el);
    document.addEventListener('keydown', this.keyHandler);
  }
  destroy() { this.el.remove(); document.removeEventListener('keydown', this.keyHandler); }
  get height() { return this.el.offsetHeight || 220; }
  hide() { this.el.style.visibility = 'hidden'; }
  lock(v: boolean) {
    this.locked = v;
    this.main.querySelectorAll('button').forEach((b) => b.toggleAttribute('disabled', v || b.dataset.off === '1'));
  }
  log(text: string, hi = false) {
    this.logEl.append(h('p', { class: hi ? 'hi' : '' }, text));
    while (this.logEl.childElementCount > 80) this.logEl.firstElementChild!.remove();
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  /** Duels: our moves are in; show who we wait for, a countdown, and a way out. */
  waiting(text: string, deadline: number | null, forfeit: () => void) {
    clear(this.main);
    this.el.style.visibility = '';
    const left = h('small', { class: 'muted' });
    const tick = () => {
      if (!left.isConnected) return;
      const s = deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0;
      left.textContent = deadline ? (s ? `If they don't answer in ${s}s, their team moves on its own.` : 'Their time is up: moving for them…') : '';
      setTimeout(tick, 500);
    };
    this.main.append(h('div', { class: 'cmd-head' }, h('h3', {}, text), left),
      h('div', { class: 'cmd-row' }, h('button', { class: 'cmd-main danger', onclick: forfeit }, 'Give up')));
    tick();
    this.scene.events.emit('cmd-resize');
  }

  render(b: BattleView) {
    this.b = b;
    this.actors = b.allies.filter(alive);
    this.chosen = [];
    this.pending = null;
    this.el.style.visibility = '';
    this.draw();
  }

  private get actor() { return this.actors[this.chosen.length]; }
  /** Which list the middle row shows: the actor's skills, the potions or the seals. */
  private tab: 'skills' | 'items' | 'seals' = 'skills';
  private logOpen = false;

  private draw() {
    clear(this.main);
    const a = this.actor;
    if (!a) return;
    if (!this.pending && (this.tab !== 'skills' && (a.kind !== 'character' || (this.tab === 'seals' && !this.b.capturable)))) this.tab = 'skills';
    // header: whose move and their HP/MP on the left; back, speed, log and the round's actors on the right
    const chips = h('div', { class: 'cmd-chips' },
      this.chosen.length || this.pending ? h('button', { class: 'pill', onclick: () => this.back(), title: 'Undo (Esc)' }, '← Back') : null,
      h('button', { class: 'pill', title: 'Battle speed', 'aria-label': `Battle speed ${battleSpeed()}×`, onclick: () => { localStorage.setItem(SPEED_KEY, battleSpeed() === 2 ? '1' : '2'); this.draw(); } }, `${battleSpeed()}×`),
      h('button', { class: 'pill', 'aria-pressed': String(this.logOpen), title: 'Battle log', onclick: () => { this.logOpen = !this.logOpen; this.logEl.classList.toggle('open', this.logOpen); this.draw(); } }, 'Log'),
      ...this.actors.map((x, i) => h('span', { class: `pill actor${i === this.chosen.length ? ' cur' : ''}${i < this.chosen.length ? ' done' : ''}`, title: i < this.chosen.length ? this.describe(this.chosen[i]) : undefined },
        i < this.chosen.length ? '✓ ' : '', x.name)));
    const head = h('div', { class: 'cmd-head' },
      h('h3', {}, this.pending ? this.prompt() : `${a.name}'s move`),
      h('small', {}, a.kind === 'character' ? `HP ${a.hp}/${a.maxHp} · MP ${a.mp}/${a.maxMp}` : `HP ${a.hp}/${a.maxHp}`), chips);
    const row = h('div', { class: 'cmd-row' }, ...(this.pending ? this.targetButtons() : this.tabButtons(a)));
    this.main.append(head, row, ...(this.pending ? [] : [this.mainButtons(a)]));
    this.scene.events.emit('cmd-resize');
  }

  private prompt() {
    const p = this.pending!;
    return p.need === 'bench' ? 'Swap in which creature?' : p.need === 'ally' ? 'On whom?' : p.need === 'creature' ? 'Bind which creature?' : 'Choose a target';
  }

  private describe(x: Action) {
    const t = x.target ? ` → ${this.b.enemies.concat(this.b.allies).find((f) => f.id === x.target)?.name ?? ''}` : '';
    if (x.kind === 'skill') return SKILLS[x.skillId!].name + t;
    if (x.kind === 'item' || x.kind === 'capture') return ITEMS[x.itemId!].name + t;
    if (x.kind === 'swap') return `swap ${this.b.bench.find((f) => f.id === x.swapWith)?.name ?? ''}`;
    return x.kind + t;
  }

  /** A chip in the middle row: a small picture, a name and its cost. Numbers 1–9 press these. */
  private chip(pic: Node, label: string, cost: string, color: string, onClick: () => void, off = false, title?: string) {
    return h('button', { class: 'act', style: `--c:${color}`, 'data-off': off ? '1' : '0', disabled: off || this.locked, title, onclick: onClick },
      h('span', { class: 'act-pic' }, pic), h('b', {}, label), cost ? h('small', {}, cost) : null);
  }

  /** Rough catch chance for a seal on a creature (the server rolls the real one). */
  private catchPct(sealId: string, f: Fighter) {
    if (!f.speciesId) return 0;
    const me = this.b.allies.find((x) => x.kind === 'character');
    return Math.round(100 * captureChance({ speciesId: f.speciesId, level: f.level, hp: f.hp, maxHp: f.maxHp, disabled: isDisabled(f),
      sealMult: ITEMS[sealId].use?.captureMult ?? 1, classBonus: me?.captureBonus ?? 1 }));
  }

  private queuedItems(id: string) { return this.chosen.filter((c) => c.itemId === id).length; }

  private tabButtons(a: Fighter): HTMLElement[] {
    const counts = store.char?.counts ?? {};
    if (this.tab === 'items') {
      const ids = ['potion', 'hi_potion', 'mega_potion', 'ether'].filter((id) => (counts[id] ?? 0) > 0);
      if (!ids.length) return [h('p', { class: 'cmd-empty' }, 'No potions in your bag. Shops in every town sell them.')];
      return ids.map((id) => {
        const left = counts[id] - this.queuedItems(id);
        return this.chip(svg(itemSvg(id, 26)), ITEMS[id].name, `×${left}`, '#2f8a6a', () => this.choose({ kind: 'item', itemId: id, need: 'ally' }), left <= 0, ITEMS[id].desc);
      });
    }
    if (this.tab === 'seals') {
      const ids = ['bond_seal', 'great_seal', 'prime_seal'].filter((id) => (counts[id] ?? 0) > 0);
      if (!ids.length) return [h('p', { class: 'cmd-empty' }, 'No seals left. Quartermaster Bram in Sunmeadow sells Bond Seals for 40 gold.')];
      const wild = this.b.enemies.filter((e) => alive(e) && e.kind === 'creature');
      return ids.map((id) => {
        const left = counts[id] - this.queuedItems(id);
        return this.chip(svg(itemSvg(id, 26)), ITEMS[id].name, `×${left}${wild.length === 1 ? ` · ~${this.catchPct(id, wild[0])}%` : ''}`, '#c9923a',
          () => this.choose({ kind: 'capture', itemId: id, need: 'creature' }), left <= 0, 'Weaken it first for a better chance');
      });
    }
    const out: HTMLElement[] = [];
    const foes = this.b.enemies.filter(alive);
    for (const id of a.skills) {
      const s = SKILLS[id];
      if (!s || id === 'strike') continue;
      const cd = a.cooldowns[id] ?? 0;
      const noMp = a.kind === 'character' && a.mp < s.mp;
      const cost = cd > 0 ? `${cd} turn${cd > 1 ? 's' : ''}` : a.kind === 'character' ? (s.mp ? `${s.mp}MP` : '') : s.cooldown ? `CD ${s.cooldown}` : '';
      const hint = s.kind === 'damage' && foes.length === 1 ? matchup(s.element, foes[0]).replace(' · ', ' ') : '';
      const title = `${s.name} · ${s.kind === 'damage' ? `Power ${s.power}${s.hits ? ` ×${s.hits}` : ''}` : s.kind === 'heal' ? `Heals ${s.power}%` : 'Support'}${s.target.startsWith('all') ? ' · hits all' : ''}${hint ? ` · ${hint}` : ''}\n${s.desc}`;
      const need = s.target === 'enemy' ? 'enemy' : s.target === 'ally' ? 'ally' : null;
      out.push(this.chip(glyph(skillGlyph(s)), s.name, cost, ELEMENT_INFO[s.element].color, () => this.choose({ kind: 'skill', skillId: id, need }), cd > 0 || noMp, title));
    }
    if (!out.length) out.push(h('p', { class: 'cmd-empty' }, `${a.name} has no special skills yet. They learn more as they level up.`));
    return out;
  }

  /** The bottom row: Attack, Skills, Defend, Items, Seals and a way out (Flee, Retreat, Give up, or Swap for creatures). */
  private mainButtons(a: Fighter) {
    const btn = (g: string, label: string, onClick: () => void, opts: { off?: boolean; menu?: boolean; on?: boolean; title?: string; danger?: boolean } = {}) =>
      h('button', { class: `cmd-main${opts.on ? ' on' : ''}${opts.danger ? ' danger' : ''}`, 'data-off': opts.off ? '1' : '0', disabled: !!opts.off || this.locked,
        'aria-pressed': opts.menu ? String(!!opts.on) : undefined, title: opts.title, onclick: onClick },
        glyph(g), h('span', {}, label), opts.menu ? h('i', { class: 'caret' }, '▾') : null);
    const setTab = (t: typeof this.tab) => { this.tab = t; this.draw(); };
    const counts = store.char?.counts ?? {};
    const out: HTMLElement[] = [
      btn('attack', 'Attack', () => this.choose({ kind: 'attack', need: 'enemy' }), { title: 'A basic hit' }),
      btn('skills', 'Skills', () => setTab('skills'), { menu: true, on: this.tab === 'skills' }),
      btn('defend', 'Defend', () => this.choose({ kind: 'defend', need: null }), { title: 'Halve the damage you take this turn' }),
    ];
    if (a.kind === 'character') {
      const potions = ['potion', 'hi_potion', 'mega_potion', 'ether'].reduce((n, id) => n + (counts[id] ?? 0), 0);
      if (this.b.kind !== 'pvp' && this.b.kind !== 'arena') out.push(btn('items', 'Items', () => setTab('items'), { menu: true, on: this.tab === 'items', title: `${potions} potions` }));
      if (this.b.capturable) out.push(btn('seals', 'Seals', () => setTab('seals'), { menu: true, on: this.tab === 'seals' }));
      if (this.b.kind === 'wild') out.push(btn('flee', 'Flee', () => this.choose({ kind: 'flee', need: null }), { danger: true, title: 'Run away' }));
      if (this.b.kind === 'arena') out.push(btn('flee', 'Give up', () => this.choose({ kind: 'flee', need: null }), { danger: true, title: 'Give up · counts as a loss' }));
      if (this.b.kind === 'tower') out.push(btn('flee', 'Leave', () => this.choose({ kind: 'flee', need: null }), { danger: true, title: 'Step back down · costs nothing' }));
      if (this.b.kind === 'raid' || this.b.kind === 'worldboss') out.push(btn('flee', 'Retreat', () => this.choose({ kind: 'flee', need: null }), { danger: true, title: 'End the fight · your damage still counts' }));
      if (this.b.kind === 'pvp') out.push(btn('flee', 'Give up', () => this.scene.duelForfeit(), { danger: true, title: 'Forfeit the duel' }));
    } else if (this.b.bench.length) {
      const taken = new Set(this.chosen.map((c) => c.swapWith));
      const free = this.b.bench.filter((f) => alive(f) && !taken.has(f.id));
      out.push(btn('swap', 'Swap', () => this.choose({ kind: 'swap', need: 'bench' }), { off: !free.length, title: free.length ? `${free.length} on the bench` : 'No one ready on the bench' }));
    }
    return h('div', { class: 'cmd-mains', style: `--n:${out.length}` }, ...out);
  }

  private targetsFor(p: Pending): Fighter[] {
    if (p.need === 'enemy') return this.b.enemies.filter(alive);
    if (p.need === 'creature') return this.b.enemies.filter((e) => alive(e) && e.kind === 'creature');
    if (p.need === 'ally') return this.b.allies.filter(alive);
    if (p.need === 'bench') { const taken = new Set(this.chosen.map((c) => c.swapWith)); return this.b.bench.filter((f) => alive(f) && !taken.has(f.id)); }
    return [];
  }

  private targetButtons() {
    return this.targetsFor(this.pending!).map((f) => {
      const pct = Math.round((f.hp / f.maxHp) * 100);
      const p = this.pending!;
      const s = p.skillId ? SKILLS[p.skillId] : undefined;
      const extra = p.kind === 'capture' && p.itemId ? ` · ~${this.catchPct(p.itemId, f)}% catch`
        : s && s.kind === 'damage' && f.side === 'enemy' ? matchup(s.element, f) : '';
      const pic = f.speciesId ? svg(creatureSvg(f.speciesId, { size: 30 })) : glyph('attack');
      return this.chip(pic, f.name, `Lv ${f.level} · ${pct}%${extra}`, ELEMENT_INFO[f.element].color, () => this.pickTarget(f.id), false, f.element !== 'neutral' ? ELEMENT_INFO[f.element].name : undefined);
    });
  }

  private choose(p: Pending) {
    if (this.locked) return;
    if (!p.need) { this.push({ actor: this.actor.id, kind: p.kind, skillId: p.skillId }); return; }
    const t = this.targetsFor(p);
    if (t.length === 1 && p.need !== 'ally') { this.pending = p; this.pickTarget(t[0].id); return; }
    this.pending = p;
    this.draw();
  }

  pickTarget(id: string) {
    const p = this.pending;
    if (!p || this.locked) return;
    if (!this.targetsFor(p).some((f) => f.id === id)) return;
    const a: Action = { actor: this.actor.id, kind: p.kind };
    if (p.skillId) a.skillId = p.skillId;
    if (p.itemId) a.itemId = p.itemId;
    if (p.need === 'bench') a.swapWith = id; else a.target = id;
    this.pending = null;
    this.push(a);
  }

  private push(a: Action) {
    this.chosen.push(a);
    if (a.kind === 'flee') {
      // retreat ends the round for everyone; the rest just defend
      for (const x of this.actors.slice(this.chosen.length)) this.chosen.push({ actor: x.id, kind: 'defend' });
    }
    if (this.chosen.length >= this.actors.length) {
      const actions = this.chosen;
      clear(this.main);
      this.main.append(h('div', { class: 'cmd-head' }, h('h3', {}, 'Resolving…')));
      void this.scene.submit(actions);
      return;
    }
    this.draw();
  }

  private back() {
    if (this.pending) this.pending = null;
    else this.chosen.pop();
    this.draw();
  }

  private onKey(e: KeyboardEvent) {
    if (this.locked || this.el.style.visibility === 'hidden' || document.querySelector('.modal-bg')) return;
    if (e.key === 'Escape' || e.key === 'Backspace') { if (this.chosen.length || this.pending) { e.preventDefault(); this.back(); } return; }
    const n = Number(e.key);
    if (n >= 1 && n <= 9) {
      const btn = this.main.querySelectorAll<HTMLButtonElement>('.act')[n - 1];
      if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
    }
  }
}

