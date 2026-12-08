import type { Rarity } from '../rarities.js';

export type ItemCategory =
  | 'weapon' | 'armor' | 'accessory' | 'pet_gear' | 'potion' | 'evolution' | 'capture' | 'summon' | 'material' | 'quest';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  stackable: boolean;
  price: number;
  desc: string;
  /** battle use */
  use?: { heal?: number; mp?: number; captureMult?: number; target: 'ally' | 'enemy' };
  /** equipment stat bonuses */
  stats?: Partial<Record<'hp' | 'mp' | 'atk' | 'def' | 'spd' | 'crit', number>>;
  slot?: 'weapon' | 'armor' | 'accessory';
}

export const ITEMS: Record<string, ItemDef> = {
  bond_seal: { id: 'bond_seal', name: 'Bond Seal', category: 'capture', rarity: 'common', stackable: true, price: 40, desc: 'Binds a weakened wild creature.', use: { captureMult: 1, target: 'enemy' } },
  great_seal: { id: 'great_seal', name: 'Great Seal', category: 'capture', rarity: 'rare', stackable: true, price: 150, desc: 'A stronger seal: 1.6× bind chance.', use: { captureMult: 1.6, target: 'enemy' } },
  potion: { id: 'potion', name: 'Healing Draught', category: 'potion', rarity: 'common', stackable: true, price: 30, desc: 'Restores 40% of an ally\'s max HP.', use: { heal: 0.4, target: 'ally' } },
  ether: { id: 'ether', name: 'Mana Tonic', category: 'potion', rarity: 'uncommon', stackable: true, price: 60, desc: 'Restores 30 MP to your character.', use: { mp: 30, target: 'ally' } },
  ember_core: { id: 'ember_core', name: 'Ember Core', category: 'evolution', rarity: 'rare', stackable: true, price: 400, desc: 'A warm stone used in fire evolutions.' },
  wooden_blade: { id: 'wooden_blade', name: 'Training Blade', category: 'weapon', rarity: 'common', stackable: false, price: 50, desc: 'Every tamer starts somewhere.', slot: 'weapon', stats: { atk: 3 } },
  traveler_coat: { id: 'traveler_coat', name: 'Traveller\'s Coat', category: 'armor', rarity: 'common', stackable: false, price: 50, desc: 'Sturdy cloth for long roads.', slot: 'armor', stats: { def: 3, hp: 10 } },
  ilex_badge: { id: 'ilex_badge', name: 'Grove Badge', category: 'quest', rarity: 'rare', stackable: false, price: 0, desc: 'Proof you bested Warden Ilex.' },
};

export function getItem(id: string): ItemDef {
  const i = ITEMS[id];
  if (!i) throw new Error(`Unknown item ${id}`);
  return i;
}
