/**
 * Compact classic MMORPG World Quick-Bar (keys 1-4):
 * [1] Healing Draught, [2] Mana Tonic, [3] Daily Bounties, [4] Town Storage Vault.
 */
import { activeCosmeticIdsFromFlags, activeMountFromFlags, ownedMountsFromFlags } from '@wildbond/shared';
import { api, ApiError } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { itemSvg } from '../art/itemArt';
import { sfx } from '../audio/sfx';
import { h, svg, toast } from '../dom';
import { store } from '../store';
import { bankModal } from './bank';
import { bountyBoardModal } from './bounties';
import { cosmeticsModal } from './cosmetics';
import { mountsModal } from './mounts';
import { drawerOpen, modalOpen } from './panels';

export class QuickBar {
  private el = h('div', { class: 'qbar frame', 'aria-label': 'Quick bar' });

  constructor(stage: HTMLElement) {
    stage.append(this.el);
    store.onChange(() => this.render());
    this.render();
    document.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
      if (modalOpen() || drawerOpen() || store.busy || store.battle) return;
      if (e.key === '1') { e.preventDefault(); void this.useHeal(); }
      else if (e.key === '2') { e.preventDefault(); void this.useEther(); }
      else if (e.key === '3') { e.preventDefault(); sfx.open(); void bountyBoardModal(); }
      else if (e.key === '4') { e.preventDefault(); sfx.open(); void bankModal(); }
      else if (e.key === '5') { e.preventDefault(); sfx.open(); cosmeticsModal(); }
      else if (e.key.toLowerCase() === 'v') { e.preventDefault(); void this.toggleMount(); }
    });
  }

  private async toggleMount() {
    const c = store.char;
    if (!c) return;
    if (!ownedMountsFromFlags(c.flags).length) {
      sfx.open();
      mountsModal();
      return;
    }
    try {
      const r = await api.mountToggle();
      store.setChar(r.character);
      sfx.click();
      toast(r.message);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Cannot mount right now');
    }
  }

  private async useHeal() {
    const c = store.char;
    if (!c) return;
    const itemId = (c.counts.potion ?? 0) > 0 ? 'potion' : (c.counts.hi_potion ?? 0) > 0 ? 'hi_potion' : null;
    if (!itemId) { toast('No Healing Draughts in your bag.'); return; }
    try {
      const hurtPet = c.team.find((p) => p.hp > 0 && p.hp < p.stats.hp);
      const targetPet = c.hp >= c.stats.hp ? hurtPet?.id : undefined;
      const r = await api.useItem(itemId, targetPet);
      store.setChar(r.character);
      sfx.heal();
      toast(r.message);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Cannot heal right now');
    }
  }

  private async useEther() {
    const c = store.char;
    if (!c) return;
    if (!(c.counts.ether ?? 0)) { toast('No Mana Tonics in your bag.'); return; }
    try {
      const r = await api.useItem('ether');
      store.setChar(r.character);
      sfx.heal();
      toast(r.message);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Cannot use Mana Tonic right now');
    }
  }

  private render() {
    const c = store.char;
    if (!c) return;
    const healCount = (c.counts.potion ?? 0) + (c.counts.hi_potion ?? 0);
    const etherCount = c.counts.ether ?? 0;
    const riding = activeMountFromFlags(c.flags, c.mapId);
    const hasMount = ownedMountsFromFlags(c.flags).length > 0;
    const activeCos = activeCosmeticIdsFromFlags(c.flags);
    const hasCos = !!(activeCos.cloak || activeCos.aura || activeCos.dye);

    const slot = (key: string, title: string, art: Node | string, count: number | null, onclick: () => void, cls = '') =>
      h('button', { class: `qb-slot${count === 0 ? ' empty' : ''}${cls ? ` ${cls}` : ''}`, title: key ? `${title} (${key})` : title, 'aria-label': title, onclick },
        key ? h('kbd', {}, key) : null,
        typeof art === 'string' ? h('span', { class: 'qb-em' }, art) : h('span', { class: 'qb-ic' }, art),
        count !== null ? h('small', { class: 'num' }, String(count)) : null);

    this.el.replaceChildren(
      slot('1', 'Use Healing Draught', svg(itemSvg('potion')), healCount, () => void this.useHeal()),
      slot('2', 'Use Mana Tonic', svg(itemSvg('ether')), etherCount, () => void this.useEther()),
      slot('3', 'Daily Bounties', '📋', null, () => { sfx.open(); void bountyBoardModal(); }),
      slot('4', 'Storage Vault', '🏦', null, () => { sfx.open(); void bankModal(); }),
      slot('5', 'Hero Wardrobe', '✨', null, () => { sfx.open(); cosmeticsModal(); }, hasCos ? 'on' : ''),
      slot('V', riding ? `Dismount ${riding.name}` : hasMount ? 'Mount Up' : 'Unlock Mounts', riding ? svg(creatureSvg(riding.speciesId, { size: 28 })) : '🦌', null, () => void this.toggleMount(), riding ? 'on' : ''),
      slot('', 'Mounts Stable', '🏇', null, () => { sfx.open(); mountsModal(); }),
    );
  }
}
