/**
 * The Challenge Hall: Arena (ranked fights against other tamers' teams), World Boss (the whole server against
 * one giant), Tower (endless floors) and Rankings. One drawer, four tabs.
 */
import { ARENA, BOARDS, CLASSES, ELEMENT_INFO, ITEMS, SPECIES, worldBossWindow, type ClassId } from '@wildbond/shared';
import { api, ApiError, type BattleView, type CharacterView, type ChallengesView, type RankingsView, type Reward, type SocialResult } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { heroFace } from '../art/heroArt';
import { itemSvg } from '../art/itemArt';
import { h, svg, toast } from '../dom';
import { store } from '../store';
import { icon } from './icons';

type Tab = 'arena' | 'boss' | 'tower' | 'ranks';
const TABS: [Tab, string][] = [['arena', 'Arena'], ['boss', 'World Boss'], ['tower', 'Tower'], ['ranks', 'Rankings']];

let data: ChallengesView | undefined;
let loading = false;
let busy = false;
let tab: Tab = (localStorage.getItem('wb_hall_tab') as Tab | null) ?? 'arena';
let board = 'power';
const boards = new Map<string, RankingsView>();
let rerender: () => void = () => {};

export const hallHooks = { fight: (_b: BattleView) => {} };

/** Opening the hall always shows fresh numbers. */
export function resetHall() { data = undefined; boards.clear(); }
/** For the dock badge: the world boss is here, without asking the server. */
export const worldBossHere = () => worldBossWindow().open;

async function load() {
  if (loading) return;
  loading = true;
  try { data = await api.challenges(); } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not open the Challenge Hall'); } finally { loading = false; rerender(); }
}

async function loadBoard(id: string) {
  try { boards.set(id, await api.rankings(id)); } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not load the rankings'); }
  rerender();
}

async function fight(start: () => Promise<{ battle: BattleView; character: CharacterView }>) {
  if (busy) return;
  busy = true;
  try {
    const r = await start();
    store.setChar(r.character);
    resetHall();
    hallHooks.fight(r.battle);
  } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not start the fight'); } finally { busy = false; }
}

async function claim(p: Promise<SocialResult>) {
  try {
    const r = await p;
    store.setChar(r.character);
    if (r.message) toast(r.message);
    resetHall();
    void load();
  } catch (e) { toast(e instanceof ApiError ? e.message : 'Something went wrong'); }
}

// ------------------------------------------------------------------ small pieces

const fmt = (n: number) => n.toLocaleString();

/** "2h 14m", "42m 10s" or "8s" until a moment; kept ticking by the timer below. */
function until(at: number) {
  const s = Math.max(0, Math.round((at - Date.now()) / 1000));
  const d = Math.floor(s / 86400), hr = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${hr}h`;
  if (hr) return `${hr}h ${m}m`;
  if (m) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${s}s`;
}
const countdown = (at: number) => h('span', { class: 'num', 'data-until': String(at) }, until(at));
setInterval(() => {
  for (const el of document.querySelectorAll<HTMLElement>('.hall [data-until]')) {
    const at = Number(el.dataset.until);
    el.textContent = until(at);
    if (at <= Date.now() && !el.dataset.done) { el.dataset.done = '1'; resetHall(); setTimeout(() => void load(), 1500); }
  }
}, 1000);

const localTime = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function rewardRow(r: Reward, extra?: { gold: number; gems: number }) {
  return h('span', { class: 'hl-reward' },
    r.gold ? h('span', { class: 'hl-cur' }, icon('gold'), fmt(r.gold + (extra?.gold ?? 0))) : null,
    r.gems ? h('span', { class: 'hl-cur' }, icon('gems'), fmt(r.gems + (extra?.gems ?? 0))) : null,
    ...r.items.map(([id, n]) => h('span', { class: 'hl-item', title: ITEMS[id]?.name ?? id }, svg(itemSvg(id, 22)), `×${n}`)));
}

/** A tier crest: an original heraldic shield, gem-coloured, with more points as the tiers climb. */
function crest(tierId: string, size = 44) {
  const i = Math.max(0, ARENA.tiers.findIndex((t) => t.id === tierId));
  const t = ARENA.tiers[i];
  const stars = Array.from({ length: Math.min(3, i) }, (_, k) => {
    const x = 32 + (k - (Math.min(3, i) - 1) / 2) * 11;
    return `<path d="M${x} 47l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fff7d6"/>`;
  }).join('');
  const wings = i >= 4 ? `<path d="M14 20C6 18 2 24 3 32c4-3 7-3 11-2zM50 20c8-2 12 4 11 12-4-3-7-3-11-2z" fill="${t.color}" opacity=".75"/>` : '';
  const crown = i >= 5 ? '<path d="M22 6l4 5 6-6 6 6 4-5v8H22z" fill="#ffe08a" stroke="#7a4a10" stroke-width="1.2"/>' : '';
  return svg(`<svg class="hl-crest" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <defs><linearGradient id="cg-${t.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="${t.color}"/><stop offset="1" stop-color="#1a0f08" stop-opacity=".55"/></linearGradient></defs>
    ${wings}<path d="M32 10l18 6v14c0 13-8 21-18 26-10-5-18-13-18-26V16z" fill="${t.color}" stroke="#2a1606" stroke-width="2.4"/>
    <path d="M32 10l18 6v14c0 13-8 21-18 26-10-5-18-13-18-26V16z" fill="url(#cg-${t.id})"/>
    <path d="M32 18l9 3v9c0 8-4 13-9 16-5-3-9-8-9-16v-9z" fill="#2a1606" opacity=".28"/>
    <path d="M32 22l2.4 5 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" fill="#fff7d6" opacity=".92"/>${stars}${crown}
  </svg>`);
}
const tierOf = (id: string) => ARENA.tiers.find((t) => t.id === id) ?? ARENA.tiers[0];

/** A tamer's face: their hero's painted portrait, or a coloured initial. */
function face(hero: string | null, name: string, classId: string) {
  const url = heroFace(hero ?? undefined);
  return url ? h('img', { class: 'hl-face', src: url, alt: '' })
    : h('span', { class: `hl-face initial c-${classId}` }, name.slice(0, 1).toUpperCase());
}

const pips = (left: number, total: number, label: string) =>
  h('span', { class: 'hl-pips', title: `${left} of ${total} ${label} left`, 'aria-label': `${left} of ${total} ${label} left` },
    ...Array.from({ length: total }, (_, i) => h('i', { class: i < left ? 'on' : '' })));

const elementChip = (el: string) => {
  const info = ELEMENT_INFO[el as keyof typeof ELEMENT_INFO];
  return h('span', { class: 'hl-el', style: `--el:${info?.color ?? '#ccc'}` }, info?.name ?? el);
};

// ------------------------------------------------------------------ arena

function arenaTab(d: ChallengesView) {
  const a = d.arena;
  const t = tierOf(a.tier);
  const next = a.nextTier ? tierOf(a.nextTier.id) : null;
  // Bronze starts at 0, but the bar runs from 900 so the first climb is visible
  const low = t.min || Math.min(a.rating, 900);
  const pct = next ? Math.round((100 * (a.rating - low)) / Math.max(1, next.min - low)) : 100;
  return [
    a.claim ? h('div', { class: 'hl-claim' }, crest(a.claim.tier, 38),
      h('div', {}, h('b', {}, `Weekly reward: ${tierOf(a.claim.tier).name}`), rewardRow(a.claim.reward)),
      h('button', { class: 'btn', onclick: () => claim(api.arenaClaim()) }, 'Claim')) : null,
    h('section', { class: 'hl-hero arena', style: `--tier:${t.color}` },
      h('div', { class: 'hl-crest-big' }, crest(t.id, 92)),
      h('div', { class: 'hl-hero-text' },
        h('small', { class: 'hl-kicker' }, 'Ranked Arena'),
        h('h3', {}, t.name),
        h('div', { class: 'hl-stats' },
          h('span', {}, h('b', { class: 'num' }, fmt(a.rating)), h('small', {}, 'rating')),
          h('span', {}, h('b', { class: 'num' }, `#${a.rank}`), h('small', {}, 'rank')),
          h('span', {}, h('b', { class: 'num' }, `${a.wins}–${a.losses}`), h('small', {}, 'won–lost')),
          h('span', {}, h('b', { class: 'num' }, fmt(d.power)), h('small', {}, 'your power'))),
        h('div', { class: 'hl-progress' },
          h('div', { class: 'bar xp' }, h('i', { style: `width:${Math.min(100, Math.max(3, pct))}%` })),
          h('small', {}, next ? `${next.min - a.rating} to ${next.name}` : 'The highest tier!')))),
    h('div', { class: 'hl-row' },
      h('span', { class: 'hl-label' }, 'Fights today ', pips(a.fightsLeft, a.fightsPerDay, 'fights')),
      h('small', { class: 'muted' }, 'Season week ends in ', countdown(a.weekEndsAt))),
    h('div', { class: 'hl-sub' }, h('h4', {}, 'Choose a rival'),
      h('button', { class: 'btn small ghost', onclick: () => claim(api.arenaRivals()) }, '⟳ New rivals')),
    h('div', { class: 'hl-rivals' }, ...a.offers.map((o, i) => {
      const ot = ARENA.tiers.slice().reverse().find((x) => o.rating >= x.min) ?? ARENA.tiers[0];
      const edge = o.power > d.power * 1.15 ? 'tough' : o.power < d.power * 0.85 ? 'easy' : 'even';
      return h('article', { class: `hl-rival ${edge}` },
        h('div', { class: 'hl-rival-face' }, face(o.hero, o.name, o.classId), h('span', { class: 'hl-mini-crest' }, crest(ot.id, 28))),
        h('b', { class: 'hl-rival-name' }, o.name),
        h('small', {}, `Lv ${o.level} ${CLASSES[o.classId as ClassId]?.name ?? ''}`),
        h('div', { class: 'hl-rival-nums' },
          h('span', { title: 'Arena rating' }, h('b', { class: 'num' }, fmt(o.rating))),
          h('span', { title: 'Team power' }, '⚔ ', h('b', { class: 'num' }, fmt(o.power)))),
        h('small', { class: `hl-edge ${edge}` }, edge === 'tough' ? 'Stronger than you' : edge === 'easy' ? 'Weaker than you' : 'An even match'),
        h('button', { class: 'btn', disabled: a.fightsLeft <= 0 || busy, onclick: () => fight(() => api.arenaFight(i)) }, a.fightsLeft <= 0 ? 'No fights left' : 'Challenge'));
    })),
    h('p', { class: 'muted small-print' }, `The computer plays your rival's team. Win for +${a.winGold} gold and rating, lose for +${a.lossGold} gold. Fights last up to ${a.turnLimit} rounds; if time runs out, the defender wins. No items in the arena.`),
    h('h4', { class: 'hl-h4' }, 'Tiers and weekly rewards'),
    h('ol', { class: 'hl-tiers' }, ...ARENA.tiers.map((x) => h('li', { class: x.id === t.id ? 'on' : a.rating >= x.min ? 'past' : '' },
      crest(x.id, 34), h('div', {}, h('b', { style: `color:${x.color}` }, x.name), h('small', {}, x.min ? `${fmt(x.min)}+` : 'Start')), rewardRow(x.reward)))),
    h('p', { class: 'muted small-print' }, 'Your best tier during the week decides the reward, paid from Monday.'),
    a.history.length ? h('h4', { class: 'hl-h4' }, 'Recent fights') : null,
    a.history.length ? h('ul', { class: 'hl-history' }, ...a.history.map((x) => h('li', { class: x.won ? 'won' : 'lost' },
      h('span', { class: 'hl-wl' }, x.won ? 'W' : 'L'),
      h('span', {}, x.defending ? `${x.vs} attacked you` : `You vs ${x.vs}`),
      h('b', { class: 'num' }, `${x.delta > 0 ? '+' : ''}${x.delta}`)))) : null,
  ];
}

// ------------------------------------------------------------------ world boss

function bossTab(d: ChallengesView) {
  const w = d.worldBoss;
  const glow = `#${w.tint.toString(16).padStart(6, '0')}`;
  const pct = w.maxHp ? Math.round((1000 * w.hp) / w.maxHp) / 10 : 100;
  const here = w.open;
  const status = here
    ? h('span', { class: 'hl-live' }, h('i', {}), 'Here now · leaves in ', countdown(w.endsAt))
    : w.defeated && Date.now() < w.endsAt
      ? h('span', { class: 'hl-slain' }, '✦ Slain by the server! Returns in ', countdown(w.nextAt))
      : h('span', { class: 'hl-away' }, 'Rises in ', countdown(w.nextAt));
  const shown = here || (w.defeated && Date.now() < w.endsAt) ? w : { ...w, ...w.next, powers: [] as typeof w.powers, intro: '' };
  return [
    ...w.claims.map((c) => h('div', { class: 'hl-claim' }, h('span', { class: 'hl-claim-rank num' }, `#${c.rank}`),
      h('div', {}, h('b', {}, `${c.name}: ${c.slain ? 'slain!' : 'it got away'}`), rewardRow(c.reward)),
      h('button', { class: 'btn', onclick: () => claim(api.worldBossClaim()) }, 'Claim'))).slice(0, 1),
    h('section', { class: `hl-boss${here ? ' here' : ''}${w.defeated ? ' slain' : ''}`, style: `--glow:${glow}` },
      h('div', { class: 'hl-boss-art' }, svg(creatureSvg(shown.art, { size: 230 }))),
      h('div', { class: 'hl-boss-text' },
        h('small', { class: 'hl-kicker' }, here ? 'World Boss' : 'Next World Boss'),
        h('h3', {}, shown.name), h('em', {}, shown.title),
        h('div', { class: 'hl-boss-meta' }, elementChip(shown.element), h('span', {}, `Lv ${w.level}`)),
        status)),
    here || w.defeated ? h('div', { class: 'hl-boss-hp' },
      h('div', { class: 'bar hp big' }, h('i', { style: `width:${pct}%` })),
      h('div', { class: 'hl-row' }, h('small', { class: 'num' }, `${fmt(w.hp)} / ${fmt(w.maxHp)} HP`), h('small', { class: 'num' }, `${pct}%`))) : null,
    here ? h('p', { class: 'hl-intro' }, w.intro) : null,
    here ? h('ul', { class: 'raid-powers' }, ...w.powers.map((p) => h('li', {}, h('b', {}, `✦ ${p.name}: `), p.text))) : null,
    here ? h('div', { class: 'hl-row hl-fightbar' },
      h('div', {}, h('span', { class: 'hl-label' }, 'Your fights ', pips(w.fightsLeft, w.fightsPerWindow, 'fights')),
        h('small', { class: 'muted' }, w.myDamage ? `You dealt ${fmt(w.myDamage)} damage${w.myRank ? ` · rank #${w.myRank}` : ''}` : 'Every hit counts, even if you lose.')),
      h('button', { class: 'btn big', disabled: w.fightsLeft <= 0 || busy, onclick: () => fight(() => api.worldBossFight()) }, w.fightsLeft <= 0 ? 'No fights left' : 'Fight!')) : null,
    !here ? h('div', { class: 'hl-schedule' }, h('h4', { class: 'hl-h4' }, 'Next appearances (your time)'),
      h('ul', {}, ...w.schedule.map((s) => h('li', {}, h('b', {}, localTime(s.at)), h('span', {}, s.name))))) : null,
    h('h4', { class: 'hl-h4' }, here || w.defeated ? 'Damage ranking' : 'Last appearance'),
    w.board.length
      ? h('ol', { class: 'raid-board' }, ...w.board.map((x, i) => h('li', { class: x.name === store.char?.name ? 'me' : '' },
        h('span', {}, `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} ${x.name}`), h('span', { class: 'num' }, `${fmt(x.damage)} dmg`))))
      : h('p', { class: 'muted' }, here ? 'No one has struck yet. Be the first!' : 'No fights recorded yet.'),
    h('h4', { class: 'hl-h4' }, 'Rewards by rank'),
    h('ul', { class: 'hl-ranks' }, ...w.ranks.map((r) => h('li', {}, h('b', {}, r.label), rewardRow(r.reward)))),
    h('p', { class: 'muted small-print' }, `If the server brings it down in time, everyone who hit it also gets +${fmt(w.slainBonus.gold)} gold and +${w.slainBonus.gems} gems. It rises every 8 hours for 60 minutes; ${w.fightsPerWindow} fights each time, up to ${w.turnLimit} rounds per fight.`),
  ];
}

// ------------------------------------------------------------------ tower

function towerTab(d: ChallengesView) {
  const t = d.tower;
  const n = t.next.floor;
  const floors = Array.from({ length: 7 }, (_, i) => n + 3 - i).filter((x) => x >= 1);
  return [
    h('div', { class: 'hl-tower' },
      h('div', { class: 'hl-spire', 'aria-hidden': 'true' },
        h('div', { class: 'hl-spire-top' }),
        ...floors.map((f) => h('div', { class: `hl-floor${f === n ? ' now' : f < n ? ' done' : ''}${f % t.guardianEvery === 0 ? ' guard' : ''}` },
          h('span', { class: 'num' }, String(f)),
          f < n ? h('i', {}, '✓') : f % t.guardianEvery === 0 ? h('i', {}, f % 10 === 0 ? '🎁' : '♛') : null)),
        h('div', { class: 'hl-spire-base' })),
      h('div', { class: 'hl-tower-main' },
        h('small', { class: 'hl-kicker' }, 'The Endless Tower'),
        h('h3', {}, `Floor ${n}`),
        h('div', { class: 'hl-boss-meta' }, elementChip(t.next.element), h('span', {}, `Lv ${t.next.level}`),
          t.next.guardian ? h('span', { class: 'hl-guard' }, '♛ Guardian floor') : null),
        h('div', { class: 'hl-foes' }, ...t.next.enemies.map((e) => h('div', { class: `hl-foe${e.guardian ? ' guardian' : ''}` },
          h('div', { class: 'hl-foe-art' }, svg(creatureSvg(e.speciesId, { size: e.guardian ? 84 : 64 }))),
          h('b', {}, e.name), h('small', {}, `Lv ${e.level} · ${SPECIES[e.speciesId] ? ELEMENT_INFO[SPECIES[e.speciesId].element].name : ''}`)))),
        h('div', { class: 'hl-row' }, h('span', { class: 'hl-label' }, 'First clear'), rewardRow(t.next.reward)),
        h('button', { class: 'btn big', disabled: busy, onclick: () => fight(() => api.towerFight()) }, `Climb to floor ${n}`),
        h('p', { class: 'muted small-print' }, 'Each floor is harder than the last. Losing costs nothing, so retry as often as you like.'))),
    h('div', { class: 'hl-stats wide' },
      h('span', {}, h('b', { class: 'num' }, String(t.best)), h('small', {}, 'highest floor')),
      h('span', {}, h('b', { class: 'num' }, t.rank ? `#${t.rank}` : '–'), h('small', {}, 'tower rank')),
      h('span', {}, h('b', { class: 'num' }, fmt(d.power)), h('small', {}, 'your power'))),
    h('h4', { class: 'hl-h4' }, 'Milestones ahead'),
    h('ul', { class: 'hl-ranks' }, ...t.milestones.map((m) => h('li', {}, h('b', {}, `Floor ${m.floor}`), rewardRow(m.reward)))),
  ];
}

// ------------------------------------------------------------------ rankings

function ranksTab() {
  const v = boards.get(board);
  if (!v) void loadBoard(board);
  const unit = BOARDS.find((b) => b.id === board)?.unit ?? '';
  const value = (x: number) => (board === 'tower' ? `Floor ${x}` : board === 'level' ? `Lv ${x}` : fmt(x));
  const podium = v ? [v.rows[1], v.rows[0], v.rows[2]] : [];
  return [
    h('div', { class: 'hl-boards', role: 'tablist' }, ...BOARDS.map((b) => h('button', {
      class: `hl-pill${b.id === board ? ' on' : ''}`, role: 'tab', 'aria-selected': String(b.id === board),
      onclick: () => { board = b.id; boards.delete(b.id); rerender(); },
    }, b.name))),
    !v ? h('p', { class: 'muted' }, 'Loading the rankings…')
      : !v.rows.length ? h('p', { class: 'muted' }, 'No one is on this board yet. Be the first!')
        : h('div', { class: 'hl-podium' }, ...podium.map((r, i) => r ? h('div', { class: `hl-step p${r.rank}${r.me ? ' me' : ''}` },
          h('div', { class: 'hl-step-face' }, face(r.hero, r.name, r.classId), h('span', { class: 'hl-medal' }, ['🥈', '🥇', '🥉'][i])),
          h('b', {}, r.name), h('small', { class: 'num' }, value(r.value)), h('div', { class: 'hl-plinth' }, h('span', {}, String(r.rank))))
          : h('div', { class: 'hl-step empty' }))),
    v && v.rows.length > 3 ? h('ol', { class: 'hl-list', start: 4 }, ...v.rows.slice(3).map((r) => h('li', { class: r.me ? 'me' : '' },
      h('span', { class: 'hl-pos num' }, String(r.rank)), face(r.hero, r.name, r.classId),
      h('span', { class: 'hl-who' }, h('b', {}, r.name), h('small', {}, `Lv ${r.level} ${CLASSES[r.classId as ClassId]?.name ?? ''}`)),
      h('b', { class: 'num hl-val' }, value(r.value))))) : null,
    v ? h('div', { class: 'hl-mine' }, h('span', {}, 'Your place'),
      h('b', { class: 'num' }, v.me.rank ? `#${v.me.rank}` : 'Not ranked yet'),
      h('small', { class: 'num' }, `${value(v.me.value)} ${board === 'tower' || board === 'level' ? '' : unit}`)) : null,
  ];
}

// ------------------------------------------------------------------ the drawer

export function hallPanel(_c: CharacterView, redraw: () => void): (HTMLElement | null)[] {
  rerender = redraw;
  if (!data) void load();
  const tabs = h('div', { class: 'hl-tabs', role: 'tablist' }, ...TABS.map(([id, label]) => {
    const dot = id === 'boss' && (worldBossHere() || !!data?.worldBoss.claims.length) || id === 'arena' && !!data?.arena.claim;
    return h('button', {
      class: `hl-tab${tab === id ? ' on' : ''}`, role: 'tab', 'aria-selected': String(tab === id),
      onclick: () => { tab = id; localStorage.setItem('wb_hall_tab', id); redraw(); },
    }, label, dot ? h('i', { class: 'hl-dot' }) : null);
  }));
  const body = !data && tab !== 'ranks' ? [h('p', { class: 'muted' }, 'Opening the Challenge Hall…')]
    : tab === 'arena' ? arenaTab(data!) : tab === 'boss' ? bossTab(data!) : tab === 'tower' ? towerTab(data!) : ranksTab();
  return [h('div', { class: 'hall' }, tabs, h('div', { class: `hl-body hl-tab-${tab}` }, ...body.filter((x): x is HTMLElement => !!x)))];
}
