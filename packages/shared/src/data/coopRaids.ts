/**
 * Co-Op Multiplayer Party Raids:
 * Shared boss instances that a live Party of up to 3 tamers (or a solo adventurer)
 * wears down together. Every party member fights the same shared HP pool and earns
 * +25% bonus Gold & Gems per extra party ally when the boss falls!
 */
import type { Element } from '../elements.js';
import type { Fighter } from '../combat/types.js';

export interface CoopRaidDef {
  id: string;
  name: string;
  minLevel: number;
  bossName: string;
  speciesId: string;
  element: Element;
  blurb: string;
  maxHp: number;
  fightsPerRun: number;
  turnLimit: number;
  skills: string[];
  reward: { gold: number; gems: number; items: [string, number][] };
}

export const COOP_PARTY_BONUS_PER_ALLY = 0.25;

export const COOP_RAIDS: Record<string, CoopRaidDef> = {
  bramble_den: {
    id: 'bramble_den',
    name: 'Brambleheart Den',
    minLevel: 5,
    bossName: 'Elder Brambleback',
    speciesId: 'elderbloom',
    element: 'nature',
    blurb: 'An ancient forest guardian awakened beneath the roots of Sunmeadow. Ideal for starter parties.',
    maxHp: 32_000,
    fightsPerRun: 3,
    turnLimit: 12,
    skills: ['vine_whip', 'petal_storm', 'toxic_spore'],
    reward: { gold: 650, gems: 25, items: [['great_seal', 2], ['forge_stone', 2], ['leaf_fiber', 4]] },
  },
  abyssal_maelstrom: {
    id: 'abyssal_maelstrom',
    name: 'Abyssal Maelstrom',
    minLevel: 18,
    bossName: 'Maelstrom Leviathan',
    speciesId: 'abyssurge',
    element: 'water',
    blurb: 'A swirling sea titan haunting the deep reef trenches beyond Saltwind Coast.',
    maxHp: 95_000,
    fightsPerRun: 3,
    turnLimit: 12,
    skills: ['tide_lash', 'maelstrom', 'riptide'],
    reward: { gold: 1_500, gems: 45, items: [['prime_seal', 2], ['ember_core', 1], ['forge_stone', 3]] },
  },
  starfall_citadel: {
    id: 'starfall_citadel',
    name: 'Starfall Citadel',
    minLevel: 35,
    bossName: 'Astral Sovereign',
    speciesId: 'aurelion',
    element: 'light',
    blurb: 'A radiant celestial sovereign waiting at the pinnacle of the Astral Sanctum.',
    maxHp: 210_000,
    fightsPerRun: 3,
    turnLimit: 12,
    skills: ['sun_lance', 'radiant_roar', 'sanctuary'],
    reward: { gold: 2_800, gems: 80, items: [['prime_seal', 3], ['ember_core', 2], ['forge_stone', 4]] },
  },
};

export const COOP_RAID_LIST: CoopRaidDef[] = Object.values(COOP_RAIDS);

/** Builds the live enemy Fighter for a Co-Op Party Raid battle using the shared HP pool. */
export function coopRaidFighter(def: CoopRaidDef, hp: number, maxHp: number, charLevel: number): Fighter {
  const lv = Math.max(def.minLevel + 2, charLevel + 2);
  const atk = Math.round(14 + lv * 2.1);
  const defStat = Math.round(11 + lv * 1.45);
  const spd = Math.round(12 + lv * 1.15);
  return {
    id: `coop_${def.id}`,
    side: 'enemy',
    kind: 'creature',
    name: def.bossName,
    speciesId: def.speciesId,
    element: def.element,
    level: lv,
    hp: Math.max(1, hp),
    maxHp,
    baseHp: Math.round(maxHp / 4),
    huge: true,
    mp: 999,
    maxMp: 999,
    atk,
    def: defStat,
    spd,
    crit: 8,
    skills: def.skills,
    cooldowns: {},
    statuses: [],
    shield: 0,
    defending: false,
  };
}
