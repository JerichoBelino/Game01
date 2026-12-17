/**
 * Daily Bounty Board: 3 rotating daily contracts accessible from any Town Noticeboard prop
 * or from the top of the Quests (J) drawer.
 */
import { ITEMS } from '@wildbond/shared';
import { api, ApiError, type BountyBoardView } from '../api';
import { h, toast } from '../dom';
import { store } from '../store';
import { closeModal, modal } from './panels';

let cached: BountyBoardView | null = null;
let loading: Promise<void> | null = null;

export function resetBounties() { cached = null; }

async function loadBounties(onDone?: () => void) {
  loading ??= api.bounties()
    .then((r) => { cached = r.board; onDone?.(); })
    .catch(() => {})
    .finally(() => { loading = null; });
  return loading;
}

function renderBountyCards(board: BountyBoardView, onUpdated: () => void) {
  return h('div', { class: 'bounty-list' }, ...board.bounties.map((b) => {
    const pct = Math.min(100, Math.round((b.have / Math.max(1, b.need)) * 100));
    const itemText = b.rewards.items.map(([id, n]) => `${n}× ${ITEMS[id]?.name ?? id}`).join(', ');
    return h('article', { class: `bounty-card${b.ready ? ' ready' : ''}${b.claimed ? ' claimed' : ''}` },
      h('div', { class: 'bounty-head' },
        h('b', {}, b.title),
        h('span', { class: 'bounty-prog num' }, b.claimed ? 'Claimed ✔' : `${b.have} / ${b.need}`)),
      h('small', { class: 'muted' }, b.desc),
      h('div', { class: 'bar xp bounty-bar' }, h('i', { style: `width:${pct}%` })),
      h('div', { class: 'bounty-foot' },
        h('small', { class: 'bounty-rew' }, `🪙 ${b.rewards.gold} · 💎 ${b.rewards.gems} · ${b.rewards.xp} XP${itemText ? ` · ${itemText}` : ''}`),
        b.claimed
          ? h('span', { class: 'muted' }, 'Done')
          : h('button', {
            class: 'btn small',
            disabled: !b.ready,
            onclick: async () => {
              try {
                const r = await api.claimBounty(b.index);
                cached = r.board;
                store.setChar(r.character);
                toast(r.message);
                onUpdated();
              } catch (e) {
                toast(e instanceof ApiError ? e.message : 'Could not claim bounty');
              }
            },
          }, b.ready ? 'Claim' : 'In Progress')));
  }));
}

/** Section rendered inside the Quests (J) drawer. */
export function bountySection(redraw: () => void) {
  if (!cached) {
    void loadBounties(redraw);
    return h('section', { class: 'sect' },
      h('h3', {}, '📋 Daily Bounties'),
      h('p', { class: 'muted' }, 'Loading today\'s noticeboard contracts…'));
  }
  return h('section', { class: 'sect' },
    h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;gap:8px' },
      h('h3', {}, '📋 Daily Bounties'),
      h('small', { class: 'muted' }, `Resets daily · ${cached.day}`)),
    renderBountyCards(cached, redraw));
}

/** Modal opened when clicking a Town Noticeboard prop on the world map. */
export async function bountyBoardModal() {
  try {
    cached = (await api.bounties()).board;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Could not read the noticeboard');
    return;
  }
  const show = () => {
    if (!cached) return;
    modal('Town Bounty Noticeboard', [
      h('p', { class: 'muted', style: 'margin:0' }, `Three fresh tamer contracts are posted every day (${cached.day}). Complete them in the wild, dungeons, or Tower and claim your rewards here or in Quests (J).`),
      renderBountyCards(cached, show),
    ], [['Close', 'ghost', closeModal]]);
  };
  show();
}
