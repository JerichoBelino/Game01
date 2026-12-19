/**
 * Hero Wardrobe modal: unlock and equip flowing Cloaks, Weapon & Hero Glows (Auras), and Outfit Dyes.
 * Syncs live across Socket.IO so other tamers in town and the Grand Tavern see your look immediately.
 */
import { RARITY_INFO, type CosmeticSlot, type Rarity } from '@wildbond/shared';
import { api, ApiError, type CosmeticItemView, type CosmeticsStateView } from '../api';
import { sfx } from '../audio/sfx';
import { clear, h, svg, toast } from '../dom';
import { store } from '../store';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

const SLOT_TABS: { slot: CosmeticSlot; label: string; icon: string }[] = [
  { slot: 'cloak', label: 'Cloaks', icon: '🧥' },
  { slot: 'aura', label: 'Weapon Glows', icon: '✨' },
  { slot: 'dye', label: 'Outfit Dyes', icon: '🎨' },
];

function previewSvg(item: CosmeticItemView): string {
  const p = hex(item.primary);
  const t = hex(item.trim);
  const g = hex(item.glow ?? item.trim);
  if (item.slot === 'cloak') {
    const sparkle = item.style === 'astral' || item.style === 'storm'
      ? `<circle cx="24" cy="28" r="1.6" fill="#fff4c4"/><circle cx="32" cy="36" r="1.4" fill="${g}"/><circle cx="28" cy="20" r="1.2" fill="#ffffff"/>`
      : '';
    return `<svg viewBox="0 0 56 56" width="48" height="48" aria-hidden="true">
      <defs><linearGradient id="cl_${item.id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p}"/><stop offset="100%" stop-color="#140b05" stop-opacity="0.55"/>
      </linearGradient></defs>
      <path d="M18 10 Q28 6 38 10 L46 46 Q28 52 10 46 Z" fill="${p}" stroke="${t}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M18 10 Q28 6 38 10 L43 44 Q28 49 13 44 Z" fill="url(#cl_${item.id})" opacity="0.55"/>
      <path d="M23 11 Q28 16 33 11" fill="none" stroke="${t}" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="22" cy="12" r="2.2" fill="${t}"/><circle cx="34" cy="12" r="2.2" fill="${t}"/>
      ${sparkle}
    </svg>`;
  }
  if (item.slot === 'aura') {
    return `<svg viewBox="0 0 56 56" width="48" height="48" aria-hidden="true">
      <ellipse cx="28" cy="40" rx="20" ry="7" fill="${p}" fill-opacity="0.28" stroke="${g}" stroke-width="2"/>
      <circle cx="28" cy="26" r="12" fill="${p}" fill-opacity="0.32"/>
      <path d="M28 10 L31 24 L42 26 L31 29 L28 42 L25 29 L14 26 L25 24 Z" fill="${t}" stroke="${g}" stroke-width="1.2"/>
      <circle cx="14" cy="18" r="2.4" fill="${g}"/>
      <circle cx="42" cy="16" r="2.1" fill="${t}"/>
      <circle cx="40" cy="34" r="1.8" fill="${g}"/>
    </svg>`;
  }
  // Dye crystal phial
  return `<svg viewBox="0 0 56 56" width="48" height="48" aria-hidden="true">
    <rect x="23" y="8" width="10" height="7" rx="2" fill="#8b6232" stroke="#f5d98c" stroke-width="1.4"/>
    <path d="M22 15 H34 L36 22 L43 38 Q44 47 28 47 Q12 47 13 38 L20 22 Z" fill="#231712" stroke="${t}" stroke-width="2"/>
    <path d="M18 30 H38 L41 38 Q42 44 28 44 Q14 44 15 38 Z" fill="${p}"/>
    <ellipse cx="28" cy="30" rx="10" ry="2.6" fill="${t}" fill-opacity="0.85"/>
    <path d="M21 33 Q19 39 22 41" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

export function cosmeticsModal(initialTab: CosmeticSlot = 'cloak') {
  document.querySelector('.cosmetics-modal-bg')?.remove();
  let tab: CosmeticSlot = initialTab;
  let lastState: CosmeticsStateView | null = null;

  const body = h('div', { class: 'modal-body' }, h('p', { class: 'muted' }, 'Opening your Wardrobe...'));
  const bg = h('div', { class: 'modal-bg cosmetics-modal-bg' },
    h('div', { class: 'modal frame', style: 'max-width:580px;width:94vw' },
      h('header', { class: 'modal-head', style: 'display:flex;justify-content:space-between;align-items:center' },
        h('h2', {}, 'Hero Wardrobe'),
        h('button', { class: 'btn small dark', onclick: () => bg.remove() }, '✕')),
      body));
  bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
  document.body.append(bg);

  const equipSlot = async (slot: CosmeticSlot, id: string | null, btn?: HTMLButtonElement) => {
    if (btn) btn.disabled = true;
    try {
      const r = await api.cosmeticEquip(slot, id);
      store.setChar(r.character);
      sfx.equip();
      toast(r.message);
      render(r.cosmetics);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not update cosmetic');
      if (btn) btn.disabled = false;
    }
  };

  const render = (st: CosmeticsStateView) => {
    lastState = st;
    clear(body);

    const byId = new Map(st.items.map((x) => [x.id, x]));
    const activeStrip = h('div', { class: 'wardrobe-active' },
      ...SLOT_TABS.map(({ slot, label, icon }) => {
        const cur = st.active[slot] ? byId.get(st.active[slot]!) : null;
        return h('div', { class: `wardrobe-chip${cur ? ' on' : ''}` },
          h('span', {}, `${icon} ${label}: `),
          h('b', { style: cur ? `color:${hex(cur.trim)}` : '' }, cur ? cur.name : 'None'),
          cur ? h('button', {
            class: 'wc-x',
            title: `Remove ${cur.name}`,
            'aria-label': `Remove ${cur.name}`,
            onclick: () => void equipSlot(slot, null),
          }, '✕') : null);
      }));

    const tabs = h('div', { class: 'wardrobe-tabs', role: 'tablist' },
      ...SLOT_TABS.map(({ slot, label, icon }) =>
        h('button', {
          class: `btn small${tab === slot ? '' : ' dark'}`,
          role: 'tab',
          'aria-selected': String(tab === slot),
          onclick: () => { tab = slot; sfx.click(); if (lastState) render(lastState); },
        }, `${icon} ${label}`)));

    const list = h('div', { class: 'wardrobe-list' });
    const filtered = st.items.filter((i) => i.slot === tab);
    const gold = store.char?.wallet.gold ?? 0;
    const gems = store.char?.wallet.gems ?? 0;

    for (const item of filtered) {
      const rar = RARITY_INFO[item.rarity as Rarity] ?? RARITY_INFO.common;
      const costText = item.costGold ? `🪙 ${item.costGold.toLocaleString()} Gold` : item.costGems ? `💎 ${item.costGems} Gems` : '';
      let btn: HTMLButtonElement;
      if (item.owned) {
        btn = h('button', {
          class: `btn small${item.equipped ? ' dark' : ''}`,
          onclick: () => void equipSlot(item.slot, item.equipped ? null : item.id, btn),
        }, item.equipped ? 'Remove' : 'Equip') as HTMLButtonElement;
      } else {
        const canAfford = item.costGold ? gold >= item.costGold : item.costGems ? gems >= item.costGems : true;
        btn = h('button', {
          class: 'btn small',
          disabled: item.locked || !canAfford,
          onclick: async () => {
            btn.disabled = true;
            try {
              const r = await api.cosmeticUnlock(item.id);
              store.setChar(r.character);
              sfx.coin();
              toast(r.message);
              render(r.cosmetics);
            } catch (e) {
              toast(e instanceof ApiError ? e.message : 'Could not unlock cosmetic');
              btn.disabled = false;
            }
          },
        }, item.locked ? `Lv ${item.minLevel}+` : `Unlock · ${costText}`) as HTMLButtonElement;
      }

      list.append(
        h('div', { class: `wardrobe-row${item.equipped ? ' on' : ''}` },
          h('div', { class: 'wardrobe-ic', style: `border-color:${hex(item.trim)}` }, svg(previewSvg(item))),
          h('div', { style: 'flex:1;min-width:0' },
            h('div', { style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap' },
              h('b', { style: 'font-family:Cinzel,serif;font-size:14.5px;color:var(--gold2)' }, item.name),
              h('span', { class: 'chip', style: `--c:${rar.color};font-size:10.5px` }, rar.name),
              item.equipped ? h('span', { class: 'chip', style: '--c:#2c7a4b;font-size:10.5px' }, 'Worn') : item.owned ? h('span', { class: 'chip', style: '--c:#5c4524;font-size:10.5px' }, 'Owned') : null),
            h('p', { class: 'muted', style: 'margin:2px 0 0;font-size:12.5px;line-height:1.3' }, item.blurb),
            !item.owned && item.minLevel > 1 ? h('small', { class: 'muted' }, `Requires Lv ${item.minLevel}`) : null),
          btn));
    }

    body.append(
      h('p', { class: 'muted', style: 'margin:0 0 8px;font-size:13.5px' },
        'Unlock flowing Cloaks, Weapon Glows, and Outfit Dyes. Other players in town and the Grand Tavern see your style live!'),
      activeStrip,
      tabs,
      list,
    );
  };

  void api.cosmetics().then(({ cosmetics }) => render(cosmetics)).catch((e) => {
    clear(body);
    body.append(h('p', { class: 'muted' }, e instanceof ApiError ? e.message : 'Could not load Wardrobe.'));
  });
}
