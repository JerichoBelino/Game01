/**
 * The Guild Farm HUD, laid over the farm scene: the farm plaque (level, growth, pantry, tend and
 * donations) and the farm log on the left, your pens on the right, and a card for a clicked creature.
 */
import { ApiError, api, type FarmPen, type FarmView, type SocialResult } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { h, svg, toast } from '../dom';
import { net } from '../net';
import { store } from '../store';
import { closeModal, modal } from './panels';

/** Set by main.ts: walks into the farm scene. */
export const farmHooks = { enter: () => {} };

const fmt = (n: number) => n.toLocaleString('en-US');
const bar = (pct: number, cls: string) => h('div', { class: `fm-bar ${cls}` }, h('i', { style: `width:${Math.max(0, Math.min(100, pct))}%` }));
const ago = (at: number) => {
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
};

export class FarmHud {
  readonly el: HTMLElement;
  view: FarmView | null = null;
  private busy = false;
  private sideOpen = matchMedia('(min-width: 721px)').matches;
  private logOpen = matchMedia('(min-width: 721px)').matches;
  private card: HTMLElement | null = null;
  private timer = 0;
  /** the scene listens: new numbers arrived */
  onView: (v: FarmView) => void = () => {};
  onExit: () => void = () => {};

  constructor(stage: HTMLElement) {
    this.el = h('div', { class: 'farm-hud' });
    stage.append(this.el);
    this.el.append(h('p', { class: 'fm-loading' }, 'Walking out to the farm…'));
    void this.load();
    // stored XP and feed change with time: refresh once a minute
    this.timer = window.setInterval(() => { if (!this.busy) void this.load(); }, 60_000);
  }

  destroy() { clearInterval(this.timer); this.el.remove(); }

  async load() {
    try {
      const v = (await api.farm()).farm;
      if (!v) { toast('Join a guild to use its farm'); this.onExit(); return; }
      this.view = v;
      this.render();
      this.onView(v);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not reach the farm');
    }
  }

  private async act(p: Promise<SocialResult>) {
    if (this.busy) return;
    this.busy = true;
    this.render();
    try {
      const r = await p;
      net.setSocial(r.social);
      store.setChar(r.character);
      if (r.message) toast(r.message);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      this.busy = false;
      this.closeCard();
      await this.load();
    }
  }

  collect() { void this.act(api.farmCollect()); }
  take(id: string) { void this.act(api.farmTake(id)); }

  // ------------------------------------------------------------ layout
  private render() {
    const f = this.view;
    if (!f) return;
    this.el.replaceChildren(h('div', { class: 'fm-left' }, this.plaque(f), this.log(f)), this.side(f),
      h('button', { class: 'btn fm-exit', onclick: () => this.onExit() }, '⟵ Leave farm'),
      h('p', { class: 'fm-hint' }, 'Tap a creature to see it up close'));
    if (this.card) this.el.append(this.card);
  }

  private plaque(f: FarmView) {
    const maxed = f.level >= f.maxLevel;
    const total = f.mine.length + f.others.length;
    const gold = store.char?.wallet.gold ?? 0;
    const lasts = f.feedHours === null ? 'no one is eating' : f.feedHours <= 0 ? 'empty!' : `lasts ~${f.feedHours >= 48 ? `${Math.floor(f.feedHours / 24)} days` : `${f.feedHours}h`}`;
    const feedPct = Math.min(100, (100 * f.feed) / Math.max(48, f.growing * 24));
    return h('div', { class: 'fm-plaque' },
      h('div', { class: 'fm-title' }, h('span', { class: 'fm-title-icon' }, '🌾'), h('div', {}, h('h3', {}, 'Guild Farm'), h('small', {}, f.guildName))),
      h('div', { class: 'fm-line' }, h('b', {}, `Farm Lv ${f.level}`), h('small', {}, maxed ? 'fully grown' : `${fmt(f.xp)} / ${fmt(f.xpNext)} growth`)),
      maxed ? null : bar((100 * f.xp) / f.xpNext, 'grow'),
      h('div', { class: 'fm-line' }, h('b', {}, `Creatures ${total}`), h('small', {}, `${f.ratePct}% of a level per hour`)),
      h('div', { class: 'fm-pantry' }, silo(feedPct),
        h('div', {},
          h('div', { class: `fm-line${f.feed <= 0 && f.growing ? ' warn' : ''}` }, h('b', {}, `Feed ${fmt(f.feed)}`), h('small', {}, lasts)),
          bar(feedPct, 'feed'))),
      h('p', { class: 'fm-rule' }, 'Each creature eats 1 feed an hour. With no feed, no one grows.'),
      h('div', { class: 'fm-buttons' },
        h('button', { class: 'btn', disabled: f.tended || this.busy, onclick: () => this.act(api.farmTend()) }, f.tended ? '✓ Tended' : `🧺 Tend (+${f.tendFeed})`),
        ...f.donations.map((d) => h('button', {
          class: 'btn ghost', disabled: this.busy || gold < d.gold, title: `${fmt(d.gold)} gold buys ${d.feed} feed and grows the farm`,
          onclick: () => this.act(api.farmDonate(d.gold)),
        }, h('span', { class: 'fm-coin' }), fmt(d.gold), h('small', {}, ` +${d.feed}`)))));
  }

  private log(f: FarmView) {
    return h('div', { class: `fm-log${this.logOpen ? '' : ' shut'}` },
      h('button', { class: 'fm-log-head', onclick: () => { this.logOpen = !this.logOpen; this.render(); } }, h('b', {}, 'Farm log'), h('span', {}, this.logOpen ? '▾' : '▸')),
      this.logOpen
        ? (f.log.length
          ? h('ul', {}, ...f.log.slice(0, 8).map((l) => h('li', {}, h('time', {}, ago(l.at)), ' ', l.text)))
          : h('p', { class: 'muted' }, 'Nothing has happened yet.'))
        : null);
  }

  private side(f: FarmView) {
    const stored = f.mine.reduce((s, p) => s + p.stored, 0);
    const next = [3, 6, 9].find((l) => l > f.level);
    const toggle = h('button', { class: 'fm-side-toggle', onclick: () => { this.sideOpen = !this.sideOpen; this.render(); } },
      `Your pens ${f.mine.length}/${f.pens}`, stored ? h('span', { class: 'fm-dot' }) : null);
    if (!this.sideOpen) return h('div', { class: 'fm-side shut' }, toggle);
    return h('div', { class: 'fm-side frame' }, toggle,
      h('p', { class: 'fm-side-sub' }, `You can raise ${f.pens} at farm level ${f.level}${next ? ` · ${farmPensAt(next)} at level ${next}` : ''}`),
      h('ul', { class: 'fm-mine' },
        ...f.mine.map((p) => this.penRow(p)),
        ...Array.from({ length: Math.max(0, f.pens - f.mine.length) }, () => h('li', { class: 'empty' },
          h('button', { class: 'fm-add', onclick: () => this.picker() }, h('span', { class: 'fm-plus' }, '+'), 'Add a creature')))),
      h('div', { class: 'fm-side-foot' },
        h('button', { class: 'btn', disabled: !stored || this.busy, onclick: () => this.collect() }, stored ? `Collect ${fmt(stored)} XP` : 'Collect'),
        f.mine.length ? h('button', { class: 'btn dark', disabled: this.busy, onclick: () => this.callAll() }, 'Call all home') : null));
  }

  private penRow(p: FarmPen) {
    return h('li', { class: p.stored > 0 ? 'ready' : '' },
      h('span', { class: 'fm-mine-art' }, svg(creatureSvg(p.speciesId, { size: 46 }))),
      h('div', { class: 'fm-mine-txt' },
        h('b', {}, `${p.name} `, h('small', {}, `Lv ${p.level}`)),
        bar((100 * p.stored) / Math.max(1, p.storeCap), 'store'),
        h('small', { class: p.capped || p.stored >= p.storeCap ? 'warn' : '' }, penNote(p, this.view!))),
      h('button', { class: 'btn dark fm-mini', disabled: this.busy, onclick: () => this.take(p.id) }, 'Home'));
  }

  private callAll() {
    const f = this.view;
    if (!f?.mine.length) return;
    modal('Call all home?', [h('p', {}, `Your ${f.mine.length === 1 ? 'creature comes' : `${f.mine.length} creatures come`} back to your den with all their stored XP. Putting them back in costs the fee again.`)], [
      ['Cancel', 'ghost', closeModal],
      ['Call home', 'primary', () => { closeModal(); void (async () => { for (const p of f.mine) await this.act(api.farmTake(p.id)); })(); }],
    ]);
  }

  picker() {
    const f = this.view;
    if (!f) return;
    const gold = store.char?.wallet.gold ?? 0;
    const list = f.den.length
      ? h('ul', { class: 'fm-pick' }, ...f.den.map((d) => h('li', {},
        h('span', { class: 'fm-pick-art' }, svg(creatureSvg(d.speciesId, { size: 52 }))),
        h('div', {}, h('b', {}, d.name), h('small', {}, `Lv ${d.level}${d.blocked ? ` · ${d.blocked}` : ''}`)),
        h('button', { class: 'btn', disabled: !!d.blocked || gold < d.fee, onclick: () => { closeModal(); void this.act(api.farmPlace(d.id)); } },
          h('span', { class: 'fm-coin' }), fmt(d.fee)))))
      : h('p', { class: 'muted' }, 'Your den is empty. Move a creature from your team to the den first (Creatures, P).');
    modal('Bring a creature to the farm', [
      h('p', { class: 'muted', style: 'margin:0 0 8px' }, 'Pick a creature from your den. The fee helps the farm grow. It earns XP every hour, even while you are offline, as long as the pantry has feed.'),
      list,
    ], [['Close', 'ghost', closeModal]]);
  }

  // ------------------------------------------------------------ creature card
  /** The card for a creature clicked in the field, near where it stands. */
  showCard(id: string, x: number, y: number) {
    const f = this.view;
    const p = f && [...f.mine, ...f.others].find((q) => q.id === id);
    if (!f || !p) return;
    const mine = f.mine.includes(p);
    this.closeCard();
    this.card = h('div', { class: 'fm-card frame', style: `left:${Math.round(x)}px;top:${Math.round(y)}px` },
      h('button', { class: 'x', 'aria-label': 'Close', onclick: () => this.closeCard() }, '✕'),
      h('div', { class: 'fm-card-head' }, h('span', { class: 'fm-mine-art' }, svg(creatureSvg(p.speciesId, { size: 56 }))),
        h('div', {}, h('b', {}, p.name), h('small', {}, `Lv ${p.level} · ${mine ? 'yours' : p.owner}`))),
      h('div', { class: 'fm-card-row' }, h('small', {}, 'Next level'), bar((100 * p.xp) / Math.max(1, p.xpToNext), 'xp')),
      h('div', { class: 'fm-card-row' }, h('small', {}, 'Stored'), bar((100 * p.stored) / Math.max(1, p.storeCap), 'store')),
      h('p', { class: 'fm-card-note' }, `${p.stored > 0 ? `+${fmt(p.stored)} XP ready · ` : ''}${penNote(p, f)}`),
      h('p', { class: 'fm-card-note muted' }, `Earned ${fmt(p.earned)} XP in the farm so far`),
      mine ? h('div', { class: 'row' },
        h('button', { class: 'btn', disabled: this.busy || p.stored <= 0, onclick: () => this.collect() }, 'Collect'),
        h('button', { class: 'btn dark', disabled: this.busy, onclick: () => this.take(p.id) }, 'Bring home')) : null);
    this.el.append(this.card);
    // keep it on screen
    const r = this.card.getBoundingClientRect(), s = this.el.getBoundingClientRect();
    const left = Math.min(Math.max(8, x - r.width / 2), s.width - r.width - 8);
    const top = Math.min(Math.max(8, y - r.height - 20), s.height - r.height - 8);
    this.card.style.left = `${left}px`;
    this.card.style.top = `${top}px`;
  }
  closeCard() { this.card?.remove(); this.card = null; }
}

/** A little silo filled to how much feed the pantry holds. */
function silo(pct: number) {
  const top = 6, hgt = 30, lvl = top + hgt * (1 - Math.max(0, Math.min(100, pct)) / 100);
  return svg(`<svg class="fm-silo" viewBox="0 0 28 44" aria-hidden="true">
    <defs><clipPath id="fmSiloC"><rect x="4" y="${top}" width="20" height="${hgt}" rx="3"/></clipPath></defs>
    <path d="M2,${top + 1} Q14,-4 26,${top + 1}Z" fill="#5d6770"/>
    <rect x="4" y="${top}" width="20" height="${hgt}" rx="3" fill="#b9c2c9"/>
    <rect x="4" y="${lvl}" width="20" height="${top + hgt - lvl}" fill="#f1c24a" clip-path="url(#fmSiloC)"/>
    <path d="M4,${top + 10}H24M4,${top + 20}H24" stroke="#0004" stroke-width="1.2"/>
    <rect x="2" y="${top + hgt}" width="24" height="5" rx="2" fill="#6b4a2a"/></svg>`);
}

const farmPensAt = (level: number) => (level >= 9 ? 4 : level >= 6 ? 3 : level >= 3 ? 2 : 1);

function penNote(p: FarmPen, f: FarmView) {
  if (p.capped) return p.capReason === 'max' ? 'At its highest level' : 'Caught up to your level';
  if (p.stored >= p.storeCap) return 'Pen is full: collect!';
  if (f.feed <= 0) return 'Hungry: the pantry is empty';
  return `+${fmt(p.perHour)} XP per hour`;
}
