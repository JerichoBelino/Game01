/**
 * Town Storage Vault (Bank): store spare gear (keeping enhancement levels) and stacked items
 * safely away from shop sales, forge crafting, and player trades.
 */
import { ITEMS, RARITY_INFO } from '@wildbond/shared';
import { api, ApiError, type BankView, type CharacterView } from '../api';
import { itemSvg } from '../art/itemArt';
import { h, svg, toast } from '../dom';
import { store } from '../store';
import { closeModal, modal } from './panels';

let cachedBank: BankView | null = null;

async function runBank(
  fn: () => Promise<{ message: string; bank: BankView; character: CharacterView }>,
  redraw: () => void,
) {
  try {
    const r = await fn();
    cachedBank = r.bank;
    store.setChar(r.character);
    toast(r.message);
    redraw();
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Vault action failed');
  }
}

export function renderBankBody(bank: BankView, c: CharacterView, redraw: () => void) {
  const vaultList = bank.items.length
    ? h('ul', { class: 'items bank-list' }, ...bank.items.map((row) => {
      const it = ITEMS[row.itemId];
      const rar = it ? RARITY_INFO[it.rarity] : undefined;
      return h('li', { class: 'has-ic' },
        h('span', { class: 'it-ic' }, svg(itemSvg(row.itemId))),
        h('div', {},
          h('b', { style: rar ? `color:${rar.color}` : '' }, `${it?.name ?? row.itemId}${row.enhance ? ` +${row.enhance}` : ''}`),
          row.qty > 1 ? h('span', { class: 'muted num' }, ` ×${row.qty}`) : null,
          h('small', {}, it?.desc ?? '')),
        h('div', { class: 'buyrow' },
          h('button', { class: 'btn small', onclick: () => void runBank(() => api.bankWithdraw(row.bankId, 1), redraw) }, 'Take'),
          row.qty > 1 ? h('button', { class: 'btn small dark', onclick: () => void runBank(() => api.bankWithdraw(row.bankId, row.qty), redraw) }, 'All') : null));
    }))
    : h('p', { class: 'muted' }, 'Your vault is empty. Store extra gear or rare materials from your bag below.');

  const storable = c.inventory.filter((r) => ITEMS[r.itemId]?.category !== 'quest');
  const bagList = storable.length
    ? h('ul', { class: 'items bank-list' }, ...storable.map((row) => {
      const it = ITEMS[row.itemId];
      const rar = it ? RARITY_INFO[it.rarity] : undefined;
      return h('li', { class: 'has-ic' },
        h('span', { class: 'it-ic' }, svg(itemSvg(row.itemId))),
        h('div', {},
          h('b', { style: rar ? `color:${rar.color}` : '' }, `${it?.name ?? row.itemId}${row.enhance ? ` +${row.enhance}` : ''}`),
          row.qty > 1 ? h('span', { class: 'muted num' }, ` ×${row.qty}`) : null,
          h('small', {}, it?.slot ? 'Equipment (keeps enhancement)' : it?.desc ?? '')),
        h('div', { class: 'buyrow' },
          h('button', { class: 'btn small dark', onclick: () => void runBank(() => api.bankDeposit(row.instanceId, 1), redraw) }, 'Store'),
          row.qty > 1 ? h('button', { class: 'btn small dark', onclick: () => void runBank(() => api.bankDeposit(row.instanceId, row.qty), redraw) }, 'All') : null));
    }))
    : h('p', { class: 'muted' }, 'No storable items in your bag.');

  return h('div', { class: 'bank-wrap' },
    h('section', {},
      h('h3', {}, `🏦 Storage Vault (${bank.items.length}/${bank.capacity})`),
      vaultList),
    h('section', {},
      h('h3', {}, `🎒 Your Bag (${storable.length})`),
      bagList));
}

export async function bankModal() {
  try {
    cachedBank = (await api.bank()).bank;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Could not open storage vault');
    return;
  }
  const show = () => {
    const c = store.char;
    if (!c || !cachedBank) return;
    modal('Town Storage Vault', [
      h('p', { class: 'muted', style: 'margin:0' }, 'Items stored here stay safe from shop sales, forge recipes, and trades. Equipment keeps its +enhancement rank.'),
      renderBankBody(cachedBank, c, show),
    ], [['Close', 'ghost', closeModal]]);
  };
  show();
}
