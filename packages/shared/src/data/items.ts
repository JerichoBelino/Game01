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
  ember_core: { id: 'ember_core', name: 'Ember Core', category: 'evolution', rarity: 'rare', stackable: true, price: 400, desc: 'A resonant core used to awaken creatures at Sage Rowan or regional shrines.' },
  mega_potion: { id: 'mega_potion', name: 'Elixir Draught', category: 'potion', rarity: 'rare', stackable: true, price: 220, desc: 'Fully restores an ally\'s HP.', use: { heal: 1, target: 'ally' } },
  wooden_blade: { id: 'wooden_blade', name: 'Training Blade', category: 'weapon', rarity: 'common', stackable: false, price: 50, desc: 'Every tamer starts somewhere.', slot: 'weapon', stats: { atk: 3 } },
  traveler_coat: { id: 'traveler_coat', name: 'Traveller\'s Coat', category: 'armor', rarity: 'common', stackable: false, price: 50, desc: 'Sturdy cloth for long roads.', slot: 'armor', stats: { def: 3, hp: 750 } },
  hi_potion: { id: 'hi_potion', name: 'Greater Draught', category: 'potion', rarity: 'uncommon', stackable: true, price: 90, desc: 'Restores 75% of an ally\'s max HP.', use: { heal: 0.75, target: 'ally' } },
  prime_seal: { id: 'prime_seal', name: 'Prime Seal', category: 'capture', rarity: 'epic', stackable: true, price: 400, desc: 'A forge-made seal: 2.4× bind chance.', use: { captureMult: 2.4, target: 'enemy' } },
  // materials: dropped by wild creatures of the matching element, used at the forge
  ember_shard: { id: 'ember_shard', name: 'Ember Shard', category: 'material', rarity: 'common', stackable: true, price: 14, desc: 'Still warm. Dropped by Fire creatures.' },
  tide_pearl: { id: 'tide_pearl', name: 'Tide Pearl', category: 'material', rarity: 'common', stackable: true, price: 14, desc: 'A small sea-blue pearl. Dropped by Water creatures.' },
  leaf_fiber: { id: 'leaf_fiber', name: 'Leaf Fiber', category: 'material', rarity: 'common', stackable: true, price: 14, desc: 'Tough green threads. Dropped by Nature creatures.' },
  spark_coil: { id: 'spark_coil', name: 'Spark Coil', category: 'material', rarity: 'common', stackable: true, price: 14, desc: 'It tingles. Dropped by Lightning creatures.' },
  stone_chip: { id: 'stone_chip', name: 'Stone Chip', category: 'material', rarity: 'common', stackable: true, price: 14, desc: 'Dense and heavy. Dropped by Earth creatures.' },
  wind_plume: { id: 'wind_plume', name: 'Wind Plume', category: 'material', rarity: 'common', stackable: true, price: 14, desc: 'Lighter than air. Dropped by Wind creatures.' },
  sun_mote: { id: 'sun_mote', name: 'Sun Mote', category: 'material', rarity: 'uncommon', stackable: true, price: 30, desc: 'A speck of trapped light. Dropped by Light creatures.' },
  shade_dust: { id: 'shade_dust', name: 'Shade Dust', category: 'material', rarity: 'uncommon', stackable: true, price: 30, desc: 'Cold, dark powder. Dropped by Dark creatures.' },
  forge_stone: { id: 'forge_stone', name: 'Forge Stone', category: 'material', rarity: 'uncommon', stackable: true, price: 60, desc: 'Used to enhance equipment at the forge.' },
  // equipment
  iron_sword: { id: 'iron_sword', name: 'Iron Sword', category: 'weapon', rarity: 'uncommon', stackable: false, price: 300, desc: 'A dependable blade.', slot: 'weapon', stats: { atk: 8 } },
  ember_blade: { id: 'ember_blade', name: 'Ember Blade', category: 'weapon', rarity: 'rare', stackable: false, price: 700, desc: 'Forged with ember shards; warm to the touch.', slot: 'weapon', stats: { atk: 12, spd: 2 } },
  storm_staff: { id: 'storm_staff', name: 'Storm Staff', category: 'weapon', rarity: 'rare', stackable: false, price: 650, desc: 'Crackles when raised. Favoured by mystics.', slot: 'weapon', stats: { atk: 9, mp: 25 } },
  coral_spear: { id: 'coral_spear', name: 'Coral Spear', category: 'weapon', rarity: 'epic', stackable: false, price: 1100, desc: 'A reef-grown spear with a wicked edge.', slot: 'weapon', stats: { atk: 15, crit: 3 } },
  obsidian_maul: { id: 'obsidian_maul', name: 'Obsidian Maul', category: 'weapon', rarity: 'epic', stackable: false, price: 1800, desc: 'Volcanic glass bound in iron. Heavy and devastating.', slot: 'weapon', stats: { atk: 22, hp: 2250 } },
  astral_staff: { id: 'astral_staff', name: 'Astral Staff', category: 'weapon', rarity: 'legendary', stackable: false, price: 3200, desc: 'Starlit crystal humming with ancient power.', slot: 'weapon', stats: { atk: 28, mp: 45, crit: 5 } },
  leather_vest: { id: 'leather_vest', name: 'Leather Vest', category: 'armor', rarity: 'uncommon', stackable: false, price: 280, desc: 'Light and tough.', slot: 'armor', stats: { def: 7, hp: 1875 } },
  tideguard_mail: { id: 'tideguard_mail', name: 'Tideguard Mail', category: 'armor', rarity: 'epic', stackable: false, price: 1200, desc: 'Scales of pearl over linked rings.', slot: 'armor', stats: { def: 13, hp: 3750 } },
  gale_cloak: { id: 'gale_cloak', name: 'Gale Cloak', category: 'armor', rarity: 'epic', stackable: false, price: 1900, desc: 'Woven highland wool that rides the wind.', slot: 'armor', stats: { def: 17, hp: 4875, spd: 5 } },
  starforged_plate: { id: 'starforged_plate', name: 'Starforged Plate', category: 'armor', rarity: 'legendary', stackable: false, price: 3400, desc: 'Dark astral steel edged with sunlight.', slot: 'armor', stats: { def: 26, hp: 8250 } },
  swift_anklet: { id: 'swift_anklet', name: 'Swift Anklet', category: 'accessory', rarity: 'uncommon', stackable: false, price: 350, desc: 'Light feet, quick turns.', slot: 'accessory', stats: { spd: 6 } },
  lucky_charm: { id: 'lucky_charm', name: 'Lucky Charm', category: 'accessory', rarity: 'uncommon', stackable: false, price: 400, desc: 'A four-leaf clover in glass.', slot: 'accessory', stats: { crit: 4 } },
  pearl_pendant: { id: 'pearl_pendant', name: 'Pearl Pendant', category: 'accessory', rarity: 'rare', stackable: false, price: 750, desc: 'Calm as still water.', slot: 'accessory', stats: { hp: 1875, mp: 20 } },
  storm_crest: { id: 'storm_crest', name: 'Storm Crest', category: 'accessory', rarity: 'epic', stackable: false, price: 1600, desc: 'A crackling highland talisman.', slot: 'accessory', stats: { atk: 6, spd: 9, crit: 5 } },
  eclipse_signet: { id: 'eclipse_signet', name: 'Eclipse Signet', category: 'accessory', rarity: 'legendary', stackable: false, price: 2800, desc: 'A ring uniting twilight and dawn.', slot: 'accessory', stats: { atk: 10, def: 10, hp: 3750, mp: 30, crit: 6 } },
  ilex_badge: { id: 'ilex_badge', name: 'Grove Badge', category: 'quest', rarity: 'rare', stackable: false, price: 0, desc: 'Proof you bested Warden Ilex.' },
};

export function getItem(id: string): ItemDef {
  const i = ITEMS[id];
  if (!i) throw new Error(`Unknown item ${id}`);
  return i;
}
