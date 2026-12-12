/**
 * The guild farm: members leave spare creatures in the guild's pens, where they keep earning XP
 * (online or offline) as long as the guild pantry has feed. Placement fees, donations and daily
 * tending grow the farm, and a bigger farm gives each member more pens and faster growth.
 */
import { xpToNext } from '../formulas.js';

export const GUILD_FARM = {
  maxLevel: 10,
  /** feed one creature eats per hour */
  feedPerHour: 1,
  /** a pen stops filling after this many hours of uncollected XP */
  storeHours: 24,
  /** gold buys feed: this much feed per 100 gold, plus farm growth */
  feedPer100Gold: 12,
  /** farm growth per gold spent (fees and donations) */
  growthPerGold: 0.2,
  /** the free daily tend */
  tendFeed: 12,
  tendGrowth: 15,
  /** donation choices offered in the panel, in gold */
  donations: [100, 500, 2000] as const,
  /** feed a new guild's pantry starts with */
  startFeed: 48,
} as const;

/** Farm growth needed to go from `level` to `level + 1`. */
export function farmXpToNext(level: number): number {
  return 150 * level * level + 150;
}

/** Pens each member gets at a farm level: 1, then 2 at level 3, 3 at level 6, 4 at level 9. */
export function farmPens(level: number): number {
  return level >= 9 ? 4 : level >= 6 ? 3 : level >= 3 ? 2 : 1;
}

/** Share of a level's XP a creature earns per hour: 6% at level 1 up to 15% at level 10. */
export function farmRate(level: number): number {
  return 0.06 + 0.01 * (Math.min(GUILD_FARM.maxLevel, level) - 1);
}

/** XP per hour for a creature of `petLevel` in a farm of `farmLevel`. */
export function farmXpPerHour(farmLevel: number, petLevel: number): number {
  return Math.max(1, Math.ceil(xpToNext(petLevel) * farmRate(farmLevel)));
}

/** Gold it costs to put a creature in a pen; the fee goes to growing the farm. */
export function farmFee(petLevel: number): number {
  return 20 + 4 * petLevel;
}

/** Applies farm growth: returns the new level and the growth carried toward the next one. */
export function growFarm(level: number, xp: number, gain: number) {
  let l = level, x = xp + gain;
  while (l < GUILD_FARM.maxLevel && x >= farmXpToNext(l)) { x -= farmXpToNext(l); l++; }
  if (l >= GUILD_FARM.maxLevel) x = 0;
  return { level: l, xp: x, gained: l - level };
}
