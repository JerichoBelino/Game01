/** The 7-day login reward calendar: a pop-up on the first visit of each day, and a dock button to look at it any time. */
import { DAILY_REWARDS, dailyResets, dailyState, ITEMS, type DailyReward } from '@wildbond/shared';
import { api, ApiError } from '../api';
import { itemSvg } from '../art/itemArt';
import { sfx } from '../audio/sfx';
import { h, svg, toast } from '../dom';
import { icon } from './icons';
import { store } from '../store';
import { closeModal, modal } from './panels';

const label = (r: DailyReward) => [
  r.gold ? `${r.gold} Gold` : '',
  r.gems ? `${r.gems} Gems` : '',
  ...(r.items ?? []).map(([id, n]) => `${n}× ${ITEMS[id]?.name ?? id}`),
].filter(Boolean).join(' + ');

function picture(r: DailyReward) {
  const it = r.items?.[0];
  const box = h('div', { class: 'dl-pic' });
  if (it) box.append(svg(itemSvg(it[0], 44)));
  else box.append(icon(r.gems ? 'gems' : 'gold'));
  return box;
}

const hoursLeft = () => {
  const m = Math.max(1, Math.round((dailyResets() - Date.now()) / 60_000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
};

export function dailyReady() {
  return !!store.char && dailyState(store.char.flags).ready;
}

export function openDaily() {
  const c = store.char;
  if (!c) return;
  const s = dailyState(c.flags);
  let busy = false;
  const grid = h('div', { class: 'dl-grid' }, ...DAILY_REWARDS.map((r, i) => {
    const done = i < s.day || (!s.ready && i === s.day);
    const today = s.ready && i === s.day;
    return h('div', { class: `dl-day${done ? ' done' : ''}${today ? ' today' : ''}${i === 6 ? ' big' : ''}` },
      h('b', {}, `Day ${i + 1}`), picture(r), h('small', {}, label(r)), done ? h('span', { class: 'dl-check', 'aria-label': 'collected' }, '✓') : '');
  }));
  const note = h('p', { class: 'muted', style: 'margin:0' }, s.ready
    ? 'Log in each day to collect the next reward. Missing a day only pauses the calendar; after Day 7 it starts again.'
    : `You collected today's reward. The next one unlocks in ${hoursLeft()}.`);
  const claim = async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await api.dailyClaim();
      store.setChar(r.character);
      sfx.fanfare();
      closeModal();
      if (r.message) toast(r.message);
    } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not collect the reward'); busy = false; }
  };
  modal(s.week > 0 ? `Daily Rewards · Week ${s.week + 1}` : 'Daily Rewards', [grid, note],
    s.ready ? [['Later', 'ghost', closeModal], [`Collect Day ${s.day + 1}`, 'primary', () => void claim()]] : [['Close', 'primary', closeModal]]);
}
