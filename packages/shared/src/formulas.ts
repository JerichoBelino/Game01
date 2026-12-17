import { CLASSES, type ClassId, type ClassStats } from './data/classes.js';
import { getSpecies } from './data/creatures.js';
import { RARITY_INFO, type Rarity } from './rarities.js';
import type { Rng } from './rng.js';

export interface Ivs { hp: number; atk: number; def: number; spd: number }
export interface CreatureStats { hp: number; atk: number; def: number; spd: number; crit: number }

export const TEAM_SIZE = 6;
/** pets that fight beside the tamer; there is no bench, so a fainted pet is not replaced */
export const ACTIVE_PETS = 4;
export const DEN_SIZE = 60;
export const MAX_CHAR_LEVEL = 60;
export const MAX_AWAKENING = 5;
/** Unified HP & combat damage scale so Level 1 heroes & pets start at 1,000+ HP while MP, XP and turn counts stay identical. */
export const HP_SCALE = 75;

export function rollIvs(rng: Rng): Ivs {
  return { hp: rng.int(0, 15), atk: rng.int(0, 15), def: rng.int(0, 15), spd: rng.int(0, 15) };
}

export function creatureStats(speciesId: string, level: number, ivs: Ivs, awakening = 0): CreatureStats {
  const sp = getSpecies(speciesId);
  const m = RARITY_INFO[sp.rarity].statMult * (1 + awakening * 0.05);
  const stat = (b: number, iv: number) => Math.floor(((b * 2 + iv) * level) / 100 * m) + 5;
  const quick = sp.passive === 'quick_feet' ? 1.1 : 1;
  return {
    hp: (Math.floor(((sp.base.hp * 2 + ivs.hp) * level) / 100 * m) + level + 12) * HP_SCALE,
    atk: stat(sp.base.atk, ivs.atk),
    def: stat(sp.base.def, ivs.def),
    spd: Math.floor(stat(sp.base.spd, ivs.spd) * quick),
    crit: 5 + (sp.passive === 'keen_eye' ? 10 : 0),
  };
}

export function characterStats(classId: ClassId, level: number, bonus: Partial<ClassStats> = {}): ClassStats {
  const c = CLASSES[classId];
  const g = (k: keyof ClassStats) => Math.floor(c.base[k] + c.growth[k] * (level - 1) + (bonus[k] ?? 0));
  const hp = Math.floor((c.base.hp + c.growth.hp * (level - 1)) * HP_SCALE + (bonus.hp ?? 0));
  return { hp, mp: g('mp'), atk: g('atk'), def: g('def'), spd: g('spd'), crit: g('crit'), res: g('res') };
}

/** XP needed to go from `level` to `level + 1`. */
export function xpToNext(level: number): number {
  return Math.floor(6 * level * level + 24);
}

/** Apply XP and return the new level/xp and how many levels were gained. */
export function applyXp(level: number, xp: number, gain: number, maxLevel: number) {
  let l = level;
  let x = xp + gain;
  while (l < maxLevel && x >= xpToNext(l)) {
    x -= xpToNext(l);
    l++;
  }
  if (l >= maxLevel) x = 0;
  return { level: l, xp: x, gained: l - level };
}

/** XP it takes to grow a creature from level 1 to `level` (plus what it has toward the next level). */
export function totalXp(level: number, xp = 0): number {
  let t = xp;
  for (let l = 1; l < level; l++) t += xpToNext(l);
  return t;
}

/**
 * Feeding a duplicate: the higher-level creature absorbs 40% of the XP the food earned, plus a small base.
 * A level-5 food gives under one level to a level-5 creature; a level-30 food gives a level-30 creature about 3 levels.
 */
export function feedXp(foodLevel: number, foodXp = 0): number {
  return Math.floor(0.4 * totalXp(foodLevel, foodXp)) + 20;
}

export function xpYield(speciesId: string, level: number, boss: boolean): number {
  return Math.floor((getSpecies(speciesId).xpYield * level) / 4 * (boss ? 1.5 : 1));
}

export function goldYield(speciesId: string, level: number, rng: Rng): number {
  const r: Rarity = getSpecies(speciesId).rarity;
  return level * 4 + RARITY_INFO[r].goldBonus + rng.int(0, level * 2);
}

export interface CaptureInput {
  speciesId: string;
  level: number;
  hp: number;
  maxHp: number;
  disabled: boolean; // asleep, stunned or frozen
  sealMult: number;
  classBonus: number;
}

export function captureChance(c: CaptureInput): number {
  const sp = getSpecies(c.speciesId);
  if (!sp.catchable) return 0;
  const hpFactor = 1 - 0.75 * (c.hp / c.maxHp);
  const lvlFactor = Math.max(0.35, 1 - c.level / 80);
  const p = RARITY_INFO[sp.rarity].captureMod * hpFactor * lvlFactor * c.sealMult * c.classBonus * (c.disabled ? 1.35 : 1);
  return Math.min(0.95, Math.max(0.02, p));
}

export function canEvolve(speciesId: string, level: number): string | null {
  const e = getSpecies(speciesId).evolvesTo;
  return e && level >= e.level ? e.species : null;
}

export function maxLevelFor(speciesId: string): number {
  return RARITY_INFO[getSpecies(speciesId).rarity].maxLevel;
}
