/**
 * The Guild Farm window: the farm scene (level, growth and the pantry silo), the daily tend and
 * donations, your pens with their stored XP, the rest of the guild's pens and the top keepers.
 */
import { ApiError, api, type CharacterView, type FarmPen, type FarmView, type SocialResult } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { h, svg, toast } from '../dom';
import { net } from '../net';
import { store } from '../store';
import { closeModal, modal, openDrawer } from './panels';

let data: FarmView | null | undefined;
let loading = false;
let busy = false;
let rerender: () => void = () => {};

/** Opening the farm always shows fresh numbers. */
export function resetFarm() { data = undefined; }

async function load() {
  if (loading) return;
  loading = true;
  try { data = (await api.farm()).farm; } catch { data = null; } finally { loading = false; rerender(); }
}

async function act(p: Promise<SocialResult>) {
  if (busy) return;
  busy = true;
  try {
    const r = await p;
    net.setSocial(r.social);
    store.setChar(r.character);
    if (r.message) toast(r.message);
    data = undefined;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Something went wrong');
  } finally { busy = false; void load(); }
}

const fmt = (n: number) => n.toLocaleString('en-US');
const bar = (pct: number, cls: string) => h('div', { class: `fm-bar ${cls}` }, h('i', { style: `width:${Math.max(0, Math.min(100, pct))}%` }));

/** The farm painted in SVG: hills, a barn, a fence, and the pantry silo filled to how much feed is left. */
function scene(f: FarmView) {
  const need = Math.max(48, f.growing * 24);
  const fill = Math.max(0, Math.min(1, f.feed / need));
  const siloTop = 46, siloH = 92, level = siloTop + siloH * (1 - fill);
  const crops = Array.from({ length: 7 }, (_, i) => `<path d="M${282 + i * 24},156 q6,-${14 + (i % 3) * 4} 12,0" fill="none" stroke="#7fbf4a" stroke-width="5" stroke-linecap="round"/>`).join('');
  const posts = Array.from({ length: 7 }, (_, i) => `<rect x="${290 + i * 24}" y="146" width="6" height="26" rx="2" fill="#7a5233"/>`).join('');
  return svg(`<svg class="fm-scene" viewBox="0 0 560 190" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="fmSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf8a"/><stop offset=".55" stop-color="#f3a56a"/><stop offset="1" stop-color="#b8735a"/></linearGradient>
      <linearGradient id="fmHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fa04a"/><stop offset="1" stop-color="#3f6b2c"/></linearGradient>
      <linearGradient id="fmSilo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9aa4ad"/><stop offset=".5" stop-color="#d7dde2"/><stop offset="1" stop-color="#8a939b"/></linearGradient>
      <linearGradient id="fmGrain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe07a"/><stop offset="1" stop-color="#d79a2b"/></linearGradient>
      <clipPath id="fmSiloClip"><rect x="468" y="${siloTop}" width="44" height="${siloH}" rx="6"/></clipPath>
    </defs>
    <rect width="560" height="190" fill="url(#fmSky)"/>
    <circle cx="300" cy="44" r="22" fill="#fff4c9" opacity=".85"/>
    <path d="M0,120 C80,88 170,96 250,116 C330,136 420,90 560,104 L560,190 L0,190Z" fill="#8bb25a" opacity=".55"/>
    <path d="M0,140 C110,116 220,124 320,138 C420,152 480,128 560,132 L560,190 L0,190Z" fill="url(#fmHill)"/>
    <g transform="translate(150 0)">
      <rect x="196" y="92" width="96" height="62" fill="#a8432f"/>
      <path d="M186,96 L244,56 L302,96Z" fill="#6f2a22"/>
      <path d="M192,96 L244,62 L296,96" fill="none" stroke="#f1e2c6" stroke-width="4"/>
      <rect x="230" y="114" width="28" height="40" fill="#5a2219"/>
      <path d="M230,114 L258,154 M258,114 L230,154" stroke="#f1e2c6" stroke-width="3"/>
      <rect x="235" y="74" width="18" height="14" fill="#f8d987" stroke="#f1e2c6" stroke-width="2"/>
    </g>
    <g>
      <rect x="468" y="${siloTop}" width="44" height="${siloH}" rx="6" fill="url(#fmSilo)"/>
      <rect x="468" y="${level}" width="44" height="${siloTop + siloH - level}" fill="url(#fmGrain)" clip-path="url(#fmSiloClip)" opacity=".92"/>
      <path d="M464,${siloTop + 2} Q490,${siloTop - 26} 516,${siloTop + 2}Z" fill="#7d8790"/>
      ${[0.25, 0.5, 0.75].map((t) => `<line x1="468" x2="512" y1="${siloTop + siloH * t}" y2="${siloTop + siloH * t}" stroke="#00000033" stroke-width="2"/>`).join('')}
      <rect x="464" y="${siloTop + siloH}" width="52" height="10" rx="3" fill="#6b4a2a"/>
    </g>
    ${crops}
    <rect x="286" y="152" width="150" height="6" rx="2" fill="#9a6b42"/><rect x="286" y="163" width="150" height="5" rx="2" fill="#9a6b42"/>
    ${posts}
  </svg>`);
}

function hero(f: FarmView) {
  const maxed = f.level >= f.maxLevel;
  return h('div', { class: 'fm-hero' }, scene(f),
    h('div', { class: 'fm-hero-text' },
      h('small', {}, f.guildName),
      h('h3', {}, 'Guild Farm'),
      h('div', { class: 'fm-grow' },
        h('span', {}, maxed ? `Level ${f.level} · fully grown` : `Level ${f.level} · ${fmt(f.xp)} / ${fmt(f.xpNext)} growth`),
        maxed ? null : bar((100 * f.xp) / f.xpNext, 'grow'))));
}

function stats(f: FarmView, used: number) {
  const lasts = f.feedHours === null ? 'no one eating' : f.feedHours <= 0 ? 'empty!' : `lasts ~${f.feedHours >= 48 ? `${Math.floor(f.feedHours / 24)} days` : `${f.feedHours}h`}`;
  return h('div', { class: 'fm-stats' },
    h('span', { class: f.feed <= 0 && f.growing ? 'warn' : '' }, h('b', {}, `🌾 ${fmt(f.feed)}`), h('small', {}, `Feed · ${lasts}`)),
    h('span', {}, h('b', {}, `${f.ratePct}%`), h('small', {}, 'of a level per hour')),
    h('span', {}, h('b', {}, `${used} / ${f.pens}`), h('small', {}, f.nextPens?.level ? `pens · +1 at Lv ${f.nextPens.level}` : 'your pens')),
    h('span', {}, h('b', {}, `${f.growing}`), h('small', {}, 'creatures growing')));
}

function actions(f: FarmView) {
  const gold = store.char?.wallet.gold ?? 0;
  return h('div', { class: 'fm-actions' },
    h('button', { class: 'btn fm-tend', disabled: f.tended || busy, onclick: () => act(api.farmTend()) },
      f.tended ? '✓ Tended today' : `🧺 Tend the farm (free · +${f.tendFeed} feed)`),
    h('div', { class: 'fm-donate' }, h('small', {}, 'Stock the pantry:'),
      ...f.donations.map((d) => h('button', {
        class: 'btn ghost', disabled: busy || gold < d.gold, title: `${fmt(d.gold)} gold buys ${d.feed} feed and grows the farm`,
        onclick: () => act(api.farmDonate(d.gold)),
      }, h('span', { class: 'fm-coin' }), fmt(d.gold), h('small', {}, ` → ${d.feed} feed`)))));
}

function penStatus(p: FarmPen, f: FarmView) {
  if (p.capped) return h('em', { class: 'fm-note' }, p.capReason === 'max' ? 'At its highest level' : 'Caught up to your level');
  if (p.stored >= p.storeCap) return h('em', { class: 'fm-note warn' }, 'Pen is full: collect!');
  if (f.feed <= 0) return h('em', { class: 'fm-note warn' }, 'Hungry: the pantry is empty');
  return h('em', { class: 'fm-note' }, `+${fmt(p.perHour)} XP per hour`);
}

function myPen(p: FarmPen, f: FarmView) {
  const ready = p.stored > 0;
  return h('div', { class: `fm-pen${ready ? ' ready' : ''}` },
    h('div', { class: 'fm-pen-art' }, svg(creatureSvg(p.speciesId, { size: 118 }))),
    h('div', { class: 'fm-pen-name' }, h('b', {}, p.name), h('small', {}, `Lv ${p.level}`)),
    h('div', { class: 'fm-pen-row' }, h('small', {}, 'Level'), bar((100 * p.xp) / Math.max(1, p.xpToNext), 'xp')),
    h('div', { class: 'fm-pen-row' }, h('small', {}, 'Stored'), bar((100 * p.stored) / Math.max(1, p.storeCap), 'store')),
    h('div', { class: 'fm-ready' }, ready ? `+${fmt(p.stored)} XP ready` : 'Nothing stored yet'),
    penStatus(p, f),
    h('button', { class: 'btn dark fm-home', disabled: busy, onclick: () => act(api.farmTake(p.id)) }, 'Bring home'));
}

function picker(f: FarmView) {
  const gold = store.char?.wallet.gold ?? 0;
  const list = f.den.length
    ? h('ul', { class: 'fm-pick' }, ...f.den.map((d) => h('li', {},
      h('span', { class: 'fm-pick-art' }, svg(creatureSvg(d.speciesId, { size: 52 }))),
      h('div', {}, h('b', {}, d.name), h('small', {}, `Lv ${d.level}${d.blocked ? ` · ${d.blocked}` : ''}`)),
      h('button', {
        class: 'btn', disabled: !!d.blocked || gold < d.fee,
        onclick: () => { closeModal(); void act(api.farmPlace(d.id)); },
      }, h('span', { class: 'fm-coin' }), fmt(d.fee)))))
    : h('p', { class: 'muted' }, 'Your den is empty. Creatures on your team must be moved to the den before they can go to the farm.');
  modal('Choose a creature', [
    h('p', { class: 'muted', style: 'margin:0 0 8px' }, 'Pick a creature from your den. The fee helps the farm grow. It earns XP every hour, even while you are offline, as long as the pantry has feed.'),
    list,
  ], [['Close', 'ghost', closeModal]]);
}

function emptyPen(f: FarmView) {
  return h('button', { class: 'fm-pen empty', onclick: () => picker(f) }, h('span', { class: 'fm-plus' }, '+'), h('b', {}, 'Empty pen'), h('small', {}, 'Place a creature'));
}
function lockedPen(level: number) {
  return h('div', { class: 'fm-pen locked' }, h('span', { class: 'fm-lock' }, '🔒'), h('b', {}, 'Locked pen'), h('small', {}, `Opens at farm level ${level}`));
}

function pens(f: FarmView) {
  const stored = f.mine.reduce((s, p) => s + p.stored, 0);
  const locks = [3, 6, 9].filter((l) => l > f.level).slice(0, 1);
  return [
    h('div', { class: 'fm-head' }, h('h4', {}, 'Your pens'),
      h('button', { class: 'btn', disabled: !stored || busy, onclick: () => act(api.farmCollect()) }, stored ? `Collect ${fmt(stored)} XP` : 'Collect')),
    h('div', { class: 'fm-pens' },
      ...f.mine.map((p) => myPen(p, f)),
      ...Array.from({ length: Math.max(0, f.pens - f.mine.length) }, () => emptyPen(f)),
      ...locks.map(lockedPen)),
  ];
}

function guildPens(f: FarmView) {
  if (!f.others.length) return null;
  return h('div', { class: 'fm-section' }, h('h4', {}, 'Around the farm'),
    h('div', { class: 'fm-others' }, ...f.others.map((p) => h('div', { class: 'fm-other', title: `${p.name} · Lv ${p.level} · ${p.owner}` },
      svg(creatureSvg(p.speciesId, { size: 64 })), h('b', {}, p.name), h('small', {}, `Lv ${p.level} · ${p.owner}`)))));
}

function keepers(f: FarmView) {
  return h('div', { class: 'fm-section fm-two' },
    h('div', {}, h('h4', {}, 'Top keepers'),
      f.keepers.length
        ? h('ol', { class: 'fm-keepers' }, ...f.keepers.map((k) => h('li', { class: k.name === store.char?.name ? 'me' : '' }, h('span', {}, k.name), h('b', {}, `${fmt(k.given)} gold`))))
        : h('p', { class: 'muted' }, 'No one has stocked the farm yet. Be the first!')),
    h('div', {}, h('h4', {}, 'How the farm works'),
      h('ul', { class: 'fm-how' },
        h('li', {}, 'Creatures in your pens earn XP every hour, online or offline.'),
        h('li', {}, 'Each one eats 1 feed an hour from the guild pantry. No feed, no growth.'),
        h('li', {}, `A pen holds ${24} hours of XP. Collect it before it fills up.`),
        h('li', {}, 'Farm creatures can\'t grow past your own level.'),
        h('li', {}, 'Fees, donations and tending grow the farm: more pens and faster growth.'))));
}

export function farmPanel(_c: CharacterView, redraw: () => void): (HTMLElement | null)[] {
  rerender = redraw;
  const back = h('button', { class: 'btn ghost fm-back', onclick: () => openDrawer('social') }, '← Guild');
  if (data === undefined) { void load(); return [back, h('p', { class: 'muted' }, 'Walking out to the farm…')]; }
  if (!data) return [back, h('p', { class: 'muted' }, 'Join a guild to use its farm.')];
  const f = data;
  return [h('div', { class: 'farm' }, back, hero(f), stats(f, f.mine.length), actions(f), ...pens(f), guildPens(f), keepers(f))];
}
