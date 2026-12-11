/**
 * Economy rules: shops, forge recipes, equipment enhancement and the summon altar.
 * Pure data + pure functions; the server applies them inside one transaction with ledger rows.
 * No real money anywhere: gems and summon stones are earned by playing.
 */
import type { Element } from '../elements.js';
import type { Rng } from '../rng.js';
import { ITEMS } from './items.js';

// ------------------------------------------------------------------ shops
export interface ShopDef { id: string; name: string; npc: string; stock: string[] }

export const SHOPS: Record<string, ShopDef> = {
  bram: { id: 'bram', name: 'Village Supplies', npc: 'bram', stock: ['bond_seal', 'great_seal', 'potion', 'ether', 'iron_sword', 'leather_vest'] },
  hale: { id: 'hale', name: 'Hale\'s Forge', npc: 'hale', stock: ['forge_stone', 'iron_sword', 'leather_vest', 'swift_anklet'] },
  tamsin: { id: 'tamsin', name: 'Tamsin\'s Tackle', npc: 'tamsin', stock: ['great_seal', 'hi_potion', 'ether', 'lucky_charm', 'swift_anklet'] },
  vorn: { id: 'vorn', name: 'Vorn\'s Basalt Forge', npc: 'vorn', stock: ['forge_stone', 'great_seal', 'hi_potion', 'ember_blade', 'obsidian_maul'] },
  iva: { id: 'iva', name: 'Stormwatch Outfitter', npc: 'iva', stock: ['great_seal', 'prime_seal', 'hi_potion', 'mega_potion', 'ether', 'gale_cloak'] },
  joren: { id: 'joren', name: 'Sanctum Provisions', npc: 'joren', stock: ['prime_seal', 'mega_potion', 'ether', 'forge_stone', 'ember_core'] },
};

/** Shops buy anything with a price at half value; quest items can't be sold. */
export const sellPrice = (itemId: string) => (ITEMS[itemId]?.category === 'quest' ? 0 : Math.floor((ITEMS[itemId]?.price ?? 0) / 2));
export const MAX_BUY = 99;

// ------------------------------------------------------------------ materials from battles
export const ELEMENT_MATERIAL: Partial<Record<Element, string>> = {
  fire: 'ember_shard', water: 'tide_pearl', nature: 'leaf_fiber', lightning: 'spark_coil',
  earth: 'stone_chip', wind: 'wind_plume', light: 'sun_mote', dark: 'shade_dust',
};
/** Chance per defeated wild creature to drop its element's material (bosses always drop). */
export const MATERIAL_DROP = 0.4;
export const FORGE_STONE_DROP = 0.06;

// ------------------------------------------------------------------ forge: crafting
export interface Recipe { id: string; out: [string, number]; inputs: [string, number][]; gold: number; minLevel: number }

const r = (id: string, out: [string, number], inputs: [string, number][], gold: number, minLevel = 1): Recipe => ({ id, out, inputs, gold, minLevel });
export const RECIPES: Record<string, Recipe> = Object.fromEntries([
  r('great_seal', ['great_seal', 1], [['bond_seal', 2], ['wind_plume', 1]], 40),
  r('hi_potion', ['hi_potion', 1], [['potion', 2], ['leaf_fiber', 2]], 30),
  r('ether', ['ether', 1], [['tide_pearl', 2]], 20),
  r('forge_stone', ['forge_stone', 1], [['stone_chip', 3]], 30),
  r('prime_seal', ['prime_seal', 1], [['great_seal', 2], ['sun_mote', 1], ['shade_dust', 1]], 200, 10),
  r('ember_blade', ['ember_blade', 1], [['iron_sword', 1], ['ember_shard', 5]], 400, 8),
  r('storm_staff', ['storm_staff', 1], [['wooden_blade', 1], ['spark_coil', 5], ['wind_plume', 2]], 500, 10),
  r('pearl_pendant', ['pearl_pendant', 1], [['tide_pearl', 3], ['sun_mote', 2]], 450, 10),
  r('coral_spear', ['coral_spear', 1], [['iron_sword', 1], ['tide_pearl', 4], ['stone_chip', 3]], 600, 12),
  r('tideguard_mail', ['tideguard_mail', 1], [['leather_vest', 1], ['tide_pearl', 5], ['stone_chip', 4]], 700, 12),
  r('mega_potion', ['mega_potion', 1], [['hi_potion', 2], ['sun_mote', 1], ['leaf_fiber', 2]], 120, 18),
  r('obsidian_maul', ['obsidian_maul', 1], [['ember_blade', 1], ['ember_shard', 6], ['stone_chip', 6]], 1100, 20),
  r('gale_cloak', ['gale_cloak', 1], [['leather_vest', 1], ['wind_plume', 6], ['spark_coil', 4]], 1200, 25),
  r('storm_crest', ['storm_crest', 1], [['swift_anklet', 1], ['spark_coil', 6], ['wind_plume', 4]], 1000, 28),
  r('astral_staff', ['astral_staff', 1], [['storm_staff', 1], ['sun_mote', 5], ['shade_dust', 5]], 2000, 36),
  r('starforged_plate', ['starforged_plate', 1], [['tideguard_mail', 1], ['sun_mote', 6], ['shade_dust', 6]], 2200, 40),
].map((x) => [x.id, x]));

// ------------------------------------------------------------------ forge: enhancement (+1 … +10, +10% base stats each)
export const MAX_ENHANCE = 10;
export function enhanceCost(level: number) {
  return { gold: 80 * (level + 1) * (level + 1), stones: 1 + Math.floor(level / 3) };
}
/** Chance to go from `level` to `level + 1`. A failure only costs the materials; the item never breaks or drops a level. */
export function enhanceChance(level: number) {
  return level < 3 ? 1 : Math.max(0.3, 1 - (level - 2) * 0.1);
}

// ------------------------------------------------------------------ summon altar
export type SummonTier = 'common' | 'uncommon' | 'rare' | 'epic';
export const SUMMON = {
  level: 5,
  /** summon stones per pull */
  cost: 1,
  /** gems per summon stone */
  stoneGems: 30,
  /** a guaranteed epic after this many pulls without one */
  pity: 50,
  tiers: [
    { tier: 'common', rate: 0.55, pool: ['emberat', 'puddlop', 'mossbun', 'zapkin', 'pebbun', 'gritmole', 'gustling', 'puffnip', 'gloomcap', 'seapup', 'skerrow'] },
    { tier: 'uncommon', rate: 0.32, pool: ['cindrel', 'brookit', 'sproutle', 'kilnback', 'shellnook', 'fernfawn', 'mothwisp', 'shadepup', 'jellume'] },
    { tier: 'rare', rate: 0.11, pool: ['sparkeel', 'glimmit', 'halofox', 'coralisk', 'torrenox', 'duskhound', 'stormoth'] },
    { tier: 'epic', rate: 0.02, pool: ['lumora', 'nocturgeist', 'tempestral', 'terraclast'] },
  ] as { tier: SummonTier; rate: number; pool: string[] }[],
};

export interface SummonResult { speciesId: string; tier: SummonTier }

/**
 * Rolls `count` summons. Pity counts pulls since the last epic; the 50th pull without one is epic.
 * A 10-pull always contains at least one rare or better.
 */
export function rollSummons(rng: Rng, count: number, pity: number): { results: SummonResult[]; pity: number } {
  const results: SummonResult[] = [];
  const tierOf = (t: SummonTier) => SUMMON.tiers.find((x) => x.tier === t)!;
  for (let i = 0; i < count; i++) {
    pity++;
    let tier = pity >= SUMMON.pity ? 'epic' : rng.weighted(SUMMON.tiers.map((t) => [t.tier, t.rate] as [SummonTier, number]));
    if (count >= 10 && i === count - 1 && !results.some((x) => x.tier === 'rare' || x.tier === 'epic') && tier !== 'epic') tier = 'rare';
    if (tier === 'epic') pity = 0;
    results.push({ speciesId: rng.pick(tierOf(tier).pool), tier });
  }
  return { results, pity };
}
