/** Shops, Smith Hale's forge and the summon altar. All prices and odds come from shared rules; the server re-checks everything. */
import {
  ITEMS, RARITY_INFO, RECIPES, SHOPS, SPECIES, SUMMON, enhanceChance, enhanceCost, sellPrice, MAX_ENHANCE, type ItemDef,
} from '@wildbond/shared';
import { api, ApiError, type CharacterView } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { itemSvg } from '../art/itemArt';
import { chip, h, svg, toast } from '../dom';
import { store } from '../store';
import { closeModal, modal } from './panels';
import { bankModal } from './bank';

const statLine = (s?: ItemDef['stats'], mult = 1) => s ? Object.entries(s).map(([k, v]) => `+${+((v as number) * mult).toFixed(1)} ${k.toUpperCase()}`).join(' · ') : '';
const rarity = (it: ItemDef) => chip(RARITY_INFO[it.rarity].name, RARITY_INFO[it.rarity].color);
const purse = (c: CharacterView) => h('p', { class: 'purse' },
  h('span', {}, `🪙 ${c.wallet.gold ?? 0} gold`), h('span', {}, `💎 ${c.wallet.gems ?? 0} gems`), h('span', {}, `🔮 ${c.wallet.summon_stones ?? 0} stones`));
const tabs = <T extends string>(cur: T, all: [T, string][], go: (t: T) => void) =>
  h('div', { class: 'tabs', role: 'tablist', style: `grid-template-columns:repeat(${all.length},1fr)` },
    ...all.map(([id, label]) => h('button', { role: 'tab', 'aria-selected': String(cur === id), onclick: () => go(id) }, label)));

/** Runs an action, stores the fresh character, toasts the message and redraws the open screen. */
async function act<R extends { character: CharacterView; message?: string }>(p: Promise<R>, redraw: () => void, after?: (r: R) => void) {
  try {
    const r = await p;
    store.setChar(r.character);
    if (r.message) toast(r.message);
    after?.(r);
    redraw();
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Something went wrong');
  }
}

// ------------------------------------------------------------------ shops
function buyList(shopId: string, c: CharacterView, redraw: () => void) {
  return h('ul', { class: 'items' }, ...SHOPS[shopId].stock.map((id) => {
    const it = ITEMS[id];
    const gold = c.wallet.gold ?? 0;
    const qtys = it.stackable ? [1, 5] : [1];
    return h('li', { class: 'has-ic' }, h('span', { class: 'it-ic' }, svg(itemSvg(id))),
      h('div', {}, h('b', {}, it.name), ' ', rarity(it), ' ', h('span', { class: 'muted num' }, `owned ${c.counts[id] ?? 0}`),
        h('small', {}, it.desc + (it.stats ? ` (${statLine(it.stats)})` : ''))),
      h('div', { class: 'buyrow' }, h('span', { class: 'price num' }, `🪙 ${it.price}`),
        ...qtys.map((n) => h('button', { class: 'btn small', disabled: gold < it.price * n, onclick: () => act(api.buy(shopId, id, n), redraw) }, n === 1 ? 'Buy' : `×${n}`))));
  }));
}

function sellList(shopId: string, c: CharacterView, redraw: () => void) {
  // equipped gear is not in the bag list, so it can't be offered
  const counts = new Map<string, number>();
  for (const r of c.inventory) counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + r.qty);
  const rows = [...counts].filter(([id]) => sellPrice(id) > 0);
  if (!rows.length) return h('p', { class: 'muted' }, 'Nothing to sell.');
  return h('ul', { class: 'items' }, ...rows.map(([id, n]) => h('li', { class: 'has-ic' }, h('span', { class: 'it-ic' }, svg(itemSvg(id))),
    h('div', {}, h('b', {}, ITEMS[id].name), ' ', h('span', { class: 'muted num' }, `×${n}`), h('small', {}, `${sellPrice(id)} gold each`)),
    h('div', { class: 'buyrow' },
      h('button', { class: 'btn small dark', onclick: () => act(api.sell(shopId, id, 1), redraw) }, 'Sell 1'),
      n > 1 ? h('button', { class: 'btn small dark', onclick: () => act(api.sell(shopId, id, Math.min(n, 99)), redraw) }, `All (${sellPrice(id) * Math.min(n, 99)})`) : null))));
}

export function shopModal(shopId: string, tab: 'buy' | 'sell' = 'buy') {
  const c = store.char!;
  const redraw = () => shopModal(shopId, tab);
  modal(SHOPS[shopId].name, [
    purse(c),
    tabs(tab, [['buy', 'Buy'], ['sell', 'Sell']], (t) => shopModal(shopId, t)),
    tab === 'buy' ? buyList(shopId, c, redraw) : sellList(shopId, c, redraw),
  ], [['🏦 Storage Vault', 'dark', () => { void bankModal(); }], ['Leave', 'ghost', closeModal]]);
}

// ------------------------------------------------------------------ forge
type ForgeTab = 'craft' | 'enhance' | 'buy';

function craftList(c: CharacterView, redraw: () => void) {
  return h('ul', { class: 'items' }, ...Object.values(RECIPES).map((r) => {
    const out = ITEMS[r.out[0]];
    const locked = c.level < r.minLevel;
    const enough = r.inputs.every(([id, n]) => (c.counts[id] ?? 0) >= n) && (c.wallet.gold ?? 0) >= r.gold;
    return h('li', { class: locked ? 'locked' : '' },
      h('div', {}, h('b', {}, `${out.name}${r.out[1] > 1 ? ` ×${r.out[1]}` : ''}`), ' ', rarity(out),
        h('small', {}, out.stats ? statLine(out.stats) : out.desc),
        h('small', { class: 'needs' }, ...r.inputs.map(([id, n]) => {
          const have = c.counts[id] ?? 0;
          return h('span', { class: have >= n ? 'ok' : 'short' }, `${ITEMS[id].name} ${have}/${n}`);
        }), h('span', { class: (c.wallet.gold ?? 0) >= r.gold ? 'ok' : 'short' }, `🪙 ${r.gold}`))),
      locked ? h('span', { class: 'muted' }, `Lv ${r.minLevel}`)
        : h('button', { class: 'btn small', disabled: !enough, onclick: () => act(api.craft(r.id), redraw) }, 'Forge'));
  }));
}

function enhanceList(c: CharacterView, redraw: () => void) {
  const gear = [
    ...Object.entries(c.equipment).map(([slot, e]) => ({ ...e!, worn: slot })),
    ...c.inventory.filter((r) => ITEMS[r.itemId]?.slot).map((r) => ({ ...r, worn: '' })),
  ];
  if (!gear.length) return h('p', { class: 'muted' }, 'You have no equipment to enhance.');
  const stones = c.counts.forge_stone ?? 0;
  return h('div', {},
    h('p', { class: 'muted', style: 'margin:0 0 8px' }, `Each level adds +10% to the item's base stats. A failed attempt uses the materials but never breaks the item. You have ${stones} Forge Stone${stones === 1 ? '' : 's'}.`),
    h('ul', { class: 'items' }, ...gear.map((g) => {
      const it = ITEMS[g.itemId];
      const lv = g.enhance ?? 0;
      const max = lv >= MAX_ENHANCE;
      const cost = enhanceCost(lv);
      const can = !max && stones >= cost.stones && (c.wallet.gold ?? 0) >= cost.gold;
      return h('li', { class: 'has-ic' }, h('span', { class: 'it-ic' }, svg(itemSvg(g.itemId))),
        h('div', {}, h('b', {}, `${it.name}${lv ? ` +${lv}` : ''}`), g.worn ? h('span', { class: 'muted' }, ` (worn)`) : null,
          h('small', {}, statLine(it.stats, 1 + lv * 0.1) + (max ? '' : `  →  ${statLine(it.stats, 1 + (lv + 1) * 0.1)}`)),
          max ? h('small', {}, 'Fully enhanced.') : h('small', { class: 'needs' },
            h('span', { class: stones >= cost.stones ? 'ok' : 'short' }, `Forge Stone ×${cost.stones}`),
            h('span', { class: (c.wallet.gold ?? 0) >= cost.gold ? 'ok' : 'short' }, `🪙 ${cost.gold}`),
            h('span', {}, `${Math.round(enhanceChance(lv) * 100)}% success`))),
        max ? '' : h('button', { class: 'btn small', disabled: !can, onclick: () => act(api.enhance(g.instanceId), redraw) }, `+${lv + 1}`));
    })));
}

export function forgeModal(shopId: string, tab: ForgeTab = 'craft') {
  const c = store.char!;
  const redraw = () => forgeModal(shopId, tab);
  modal('Hale\'s Forge', [
    purse(c),
    tabs(tab, [['craft', 'Craft'], ['enhance', 'Enhance'], ['buy', 'Buy']], (t) => forgeModal(shopId, t)),
    tab === 'craft' ? craftList(c, redraw) : tab === 'enhance' ? enhanceList(c, redraw) : buyList(shopId, c, redraw),
  ], [['Leave', 'ghost', closeModal]]);
}

// ------------------------------------------------------------------ summon altar (drawer)
const TIER_COLOR = (t: string) => RARITY_INFO[t as keyof typeof RARITY_INFO]?.color ?? '#888';

export function summonPanel(c: CharacterView, redraw: () => void) {
  const stones = c.wallet.summon_stones ?? 0, gems = c.wallet.gems ?? 0;
  const pity = Number(c.flags.summon_pity ?? 0);
  const room = 6 + 60 - c.team.length - c.den.length;
  const pull = (n: 1 | 10) => act(api.summon(n), redraw, (r) => revealModal(r.results));
  return [
    h('section', { class: 'sect altar' },
      h('p', { class: 'muted', style: 'margin:0' }, 'Offer summon stones at the altar and a creature answers the call. Gems are earned from quests and bosses; there is nothing to buy with real money.'),
      purse(c),
      h('div', { class: 'altar-row' },
        h('button', { class: 'btn', disabled: stones < 1 || room < 1, onclick: () => pull(1) }, 'Summon ×1', h('small', {}, ' 1 stone')),
        h('button', { class: 'btn', disabled: stones < 10 || room < 10, onclick: () => pull(10) }, 'Summon ×10', h('small', {}, ' 10 stones'))),
      h('div', { class: 'altar-row' },
        h('button', { class: 'btn small dark', disabled: gems < SUMMON.stoneGems, onclick: () => act(api.buyStones(1), redraw) }, `Buy 1 stone · 💎${SUMMON.stoneGems}`),
        h('button', { class: 'btn small dark', disabled: gems < SUMMON.stoneGems * 10, onclick: () => act(api.buyStones(10), redraw) }, `Buy 10 · 💎${SUMMON.stoneGems * 10}`)),
      room < 10 ? h('p', { class: 'muted', style: 'margin:0' }, `Room for ${Math.max(0, room)} more creature${room === 1 ? '' : 's'} in your team and den.`) : null),
    h('section', { class: 'sect' },
      h('h3', {}, 'Odds'),
      h('ul', { class: 'odds' }, ...SUMMON.tiers.map((t) => h('li', {}, chip(RARITY_INFO[t.tier].name, TIER_COLOR(t.tier)), h('b', { class: 'num' }, `${(t.rate * 100).toFixed(0)}%`),
        h('small', { class: 'muted' }, t.pool.map((id) => SPECIES[id].name).join(', '))))),
      h('p', { class: 'muted', style: 'margin:6px 0 0' }, `An Epic is guaranteed within ${SUMMON.pity} summons (${SUMMON.pity - pity} to go). Every ×10 holds at least one Rare. Summoned creatures arrive at level ${SUMMON.level}.`)),
  ];
}

function revealModal(results: { speciesId: string; tier: string; name: string; location: string }[]) {
  const best = results.some((r) => r.tier === 'epic') ? 'epic' : results.some((r) => r.tier === 'rare') ? 'rare' : '';
  modal(results.length > 1 ? 'The altar answers!' : 'A creature answers!', [
    h('div', { class: `reveal${results.length === 1 ? ' one' : ''}` }, ...results.map((r, i) => h('div', { class: `card tier-${r.tier}`, style: `--c:${TIER_COLOR(r.tier)};animation-delay:${i * 90}ms` },
      svg(creatureSvg(r.speciesId)), h('b', {}, r.name), h('small', {}, r.location === 'team' ? 'joined your team' : 'sent to the den')))),
    best ? h('p', { style: 'margin:0;text-align:center;font-weight:800;color:var(--gold2)' }, best === 'epic' ? '✦ An Epic creature! ✦' : 'A Rare creature joins you!') : null,
  ], [['Wonderful', 'primary', closeModal]]);
}
