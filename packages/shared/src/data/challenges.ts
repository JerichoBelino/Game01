import { ELEMENTS, type Element } from '../elements.js';
import { HP_SCALE } from '../formulas.js';
import { CLASS_IDS, type ClassId } from './classes.js';
import { HERO_IDS } from './heroes.js';
import { SPECIES } from './creatures.js';
import { Rng } from '../rng.js';

/**
 * The Challenge Hall: the ranked Arena, the server-wide World Boss and the endless Tower.
 * Pure rules and numbers; the server applies them, the client only shows them.
 */

type Reward = { gold: number; gems: number; items: [string, number][] };

const DAY = 86_400_000;
const HOUR = 3_600_000;

// ------------------------------------------------------------------ arena

export interface ArenaTier { id: string; name: string; min: number; color: string; reward: Reward }

export const ARENA = {
  /** ranked fights per day (UTC) */
  fightsPerDay: 5,
  startRating: 1000,
  /** how far one fight can move a rating */
  k: 32,
  /** a fight ends after this many rounds; the defender holds and the attacker loses */
  turnLimit: 15,
  /** gold for every fight, win or lose */
  winGold: 220,
  lossGold: 60,
  /** rivals offered at a time */
  offers: 3,
  /** the best tier reached in a week pays this the following week */
  tiers: [
    { id: 'bronze', name: 'Bronze', min: 0, color: '#c98a52', reward: { gold: 1000, gems: 20, items: [['potion', 3]] } },
    { id: 'silver', name: 'Silver', min: 1100, color: '#cfd6e0', reward: { gold: 2000, gems: 40, items: [['potion', 5], ['bond_seal', 3]] } },
    { id: 'gold', name: 'Gold', min: 1250, color: '#f2c45a', reward: { gold: 3500, gems: 70, items: [['great_seal', 2], ['ether', 2]] } },
    { id: 'platinum', name: 'Platinum', min: 1400, color: '#8fe3d6', reward: { gold: 5000, gems: 110, items: [['great_seal', 3], ['ether', 3]] } },
    { id: 'diamond', name: 'Diamond', min: 1600, color: '#9ccaff', reward: { gold: 7500, gems: 160, items: [['prime_seal', 1], ['mega_potion', 3]] } },
    { id: 'champion', name: 'Champion', min: 1800, color: '#ff9ad5', reward: { gold: 10000, gems: 250, items: [['prime_seal', 2], ['mega_potion', 5]] } },
  ] as ArenaTier[],
} as const;

export const arenaTier = (rating: number): ArenaTier => [...ARENA.tiers].reverse().find((t) => rating >= t.min) ?? ARENA.tiers[0];

/** Rating change for the attacker (Elo). A win always gains at least 5, a loss always costs at least 3. */
export function arenaDelta(attacker: number, defender: number, won: boolean): number {
  const expected = 1 / (1 + 10 ** ((defender - attacker) / 400));
  const d = Math.round(ARENA.k * ((won ? 1 : 0) - expected));
  return won ? Math.max(5, d) : Math.min(-3, d);
}

/** Weeks since the epoch, starting Monday 00:00 UTC (the same week as guild raids). */
export const arenaWeek = (now = Date.now()) => Math.floor((Math.floor(now / DAY) + 3) / 7);
export const arenaWeekEnds = (week: number) => ((week + 1) * 7 - 3) * DAY;
export const challengeDay = (now = Date.now()) => Math.floor(now / DAY);

/** A wandering rival tamer, used when there are not enough real players near your rating. */
export interface ArenaBot { name: string; classId: ClassId; level: number; pets: { speciesId: string; level: number }[]; look: { appearance: { skin: string; hair: string; outfit: string; hairStyle: 'short' | 'long' | 'spiky' | 'cap'; hero: string }; classId: ClassId } }

const BOT_FIRST = ['Vesper', 'Toma', 'Ilsa', 'Corwin', 'Maelis', 'Rook', 'Sabine', 'Dax', 'Odette', 'Fenn', 'Lirien', 'Kestrel', 'Ansel', 'Wren', 'Juno', 'Bram'];
const BOT_LAST = ['of the Ashroad', 'Duskmantle', 'Brightwater', 'the Wanderer', 'Stormhollow', 'Fernwick', 'the Bold', 'Saltmarsh', 'Ironbough', 'Quillfeather'];
const SKIN = ['#f6d7b8', '#e8b98f', '#c98f62', '#8d5a3b', '#f3c9a4'];
const HAIR = ['#2a1d14', '#6b3a1e', '#d8a24a', '#e8e0d0', '#7a3fb0', '#2f5fa8', '#b8332e'];
const COAT = ['#7a2e2e', '#2e4f7a', '#3e6b3a', '#5a3a7a', '#7a5a2e', '#2e6b6b'];

/** Builds a rival from a seed, close to your own team: about your level, as many pets as you bring, at about their level. */
export function arenaBot(seed: number, level: number, team?: { pets: number; petLevel: number }): ArenaBot {
  const rng = new Rng(seed);
  const pick = <T,>(l: readonly T[]) => l[rng.int(0, l.length - 1)];
  const lv = Math.max(3, level);
  const pool = Object.values(SPECIES).filter((s) => s.rarity !== 'legendary' && s.rarity !== 'mythical' && !s.id.startsWith('raid_'));
  const n = team ? Math.max(1, Math.min(4, team.pets)) : lv < 8 ? 2 : lv < 18 ? 3 : 4;
  const petLv = team ? team.petLevel : lv;
  const pets = Array.from({ length: n }, () => ({ speciesId: pick(pool).id, level: Math.max(2, petLv + rng.int(-2, 1)) }));
  const classId = pick(CLASS_IDS);
  return {
    name: `${pick(BOT_FIRST)} ${pick(BOT_LAST)}`, classId, level: lv, pets,
    look: { appearance: { skin: pick(SKIN), hair: pick(HAIR), outfit: pick(COAT), hairStyle: pick(['short', 'long', 'spiky', 'cap'] as const), hero: pick(HERO_IDS) }, classId },
  };
}

// ------------------------------------------------------------------ world boss

export interface WorldBossDef {
  id: string;
  name: string;
  title: string;
  element: Element;
  /** painting (art/painted/<art>.webp) and the glow around it */
  art: string;
  tint: number;
  atk: number;
  def: number;
  spd: number;
  /** what %-based effects scale with; the real health is the server-wide pool */
  baseHp: number;
  skills: string[];
  intro: string;
  powers: { name: string; text: string }[];
}

export const WORLD_BOSS = {
  /** the boss rises every 8 hours, at 03:00, 11:00 and 19:00 UTC */
  everyHours: 8,
  offsetHours: 3,
  /** and stays this long, unless it falls first */
  openMinutes: 60,
  /** fights per tamer per appearance */
  fightsPerWindow: 3,
  turnLimit: 10,
  /** the boss stands this many levels above the challenger */
  levelsAbove: 6,
  /** its health: base + perTamer × tamers seen in the last 3 days */
  hpBase: 150_000,
  hpPerTamer: 45_000,
  hpMax: 150_000_000,
  goldPerDamage: 1 / 75,
  /** rewards by damage rank once the boss leaves or falls; `upTo` = last rank in the bracket */
  ranks: [
    { upTo: 1, label: '1st', reward: { gold: 6000, gems: 200, items: [['prime_seal', 1], ['mega_potion', 3]] } },
    { upTo: 3, label: '2nd-3rd', reward: { gold: 4000, gems: 120, items: [['great_seal', 3], ['mega_potion', 2]] } },
    { upTo: 10, label: '4th-10th', reward: { gold: 2500, gems: 70, items: [['great_seal', 2], ['ether', 2]] } },
    { upTo: Infinity, label: 'Everyone else', reward: { gold: 1200, gems: 30, items: [['potion', 3]] } },
  ] as { upTo: number; label: string; reward: Reward }[],
  /** extra for everyone who hit it, when the server brings it down in time */
  slainBonus: { gold: 1500, gems: 50 },
} as const;

export const WORLD_BOSSES: Record<string, WorldBossDef> = {
  pyrothrax: {
    id: 'pyrothrax', name: 'Pyrothrax', title: 'the Cinder Titan', element: 'fire', art: 'wb_pyrothrax', tint: 0xff7a3a,
    atk: 112, def: 78, spd: 66, baseHp: 67500, skills: ['blaze_rush', 'ember_spin', 'cinder_flick'],
    intro: 'The ground glows red. A titan of living cinders tears out of the earth.',
    powers: [
      { name: 'Scorched Earth', text: 'Every 3rd round the ground burns: every ally loses 15% of their health and catches fire.' },
      { name: 'Kindling Rage', text: 'Each time it is set on fire it only grows angrier: burns raise its attack instead of hurting it.' },
    ],
  },
  nethrys: {
    id: 'nethrys', name: 'Nethrys', title: 'the Abyss Leviathan', element: 'water', art: 'wb_nethrys', tint: 0x5ab8ff,
    atk: 102, def: 92, spd: 58, baseHp: 75000, skills: ['tide_lash', 'frost_bite', 'splash_shot'],
    intro: 'The sea pulls back from the shore. Something vast rises from the deep.',
    powers: [
      { name: 'Undertow', text: 'Every round the current drags your fastest fighter down: their speed drops.' },
      { name: 'Tidal Crush', text: 'Every 3rd round a wall of water hits every ally for 18% of their health.' },
    ],
  },
  zephyrax: {
    id: 'zephyrax', name: 'Zephyrax', title: 'the Storm Sovereign', element: 'wind', art: 'wb_zephyrax', tint: 0xb8f0ff,
    atk: 108, def: 70, spd: 96, baseHp: 63750, skills: ['gust', 'cyclone', 'sky_dive'],
    intro: 'The clouds start to spin. A sovereign of the high winds descends.',
    powers: [
      { name: 'Tailwind', text: 'It grows faster as the fight goes on.' },
      { name: 'Cyclone', text: 'Every 4th round a cyclone tears through your team: 22% of their health, and their attack drops.' },
    ],
  },
  gravemaul: {
    id: 'gravemaul', name: 'Gravemaul', title: 'the Stone Colossus', element: 'earth', art: 'wb_gravemaul', tint: 0xd8b07a,
    atk: 96, def: 110, spd: 40, baseHp: 82500, skills: ['rock_slam', 'earthsplitter', 'stone_skin'],
    intro: 'A mountain stands up. Its footsteps shake the whole region.',
    powers: [
      { name: 'Living Rock', text: 'It gains a stone shield at the end of every round. Hit hard to break through.' },
      { name: 'Quake', text: 'Every 3rd round the earth heaves: 12% of every ally\'s health, and one random fighter is stunned.' },
    ],
  },
};

export const WORLD_BOSS_ROTATION = ['pyrothrax', 'nethrys', 'zephyrax', 'gravemaul'] as const;

export interface WorldBossWindow { n: number; bossId: string; startsAt: number; endsAt: number; open: boolean; next: number }

/** The current (or most recent) appearance of the world boss. */
export function worldBossWindow(now = Date.now()): WorldBossWindow {
  const every = WORLD_BOSS.everyHours * HOUR, off = WORLD_BOSS.offsetHours * HOUR;
  const n = Math.floor((now - off) / every);
  const startsAt = n * every + off;
  const endsAt = startsAt + WORLD_BOSS.openMinutes * 60_000;
  return { n, bossId: worldBossOf(n), startsAt, endsAt, open: now < endsAt, next: startsAt + every };
}
export const worldBossOf = (n: number) => WORLD_BOSS_ROTATION[((n % WORLD_BOSS_ROTATION.length) + WORLD_BOSS_ROTATION.length) % WORLD_BOSS_ROTATION.length];
export const worldBossPool = (tamers: number) => Math.min(WORLD_BOSS.hpMax, WORLD_BOSS.hpBase + WORLD_BOSS.hpPerTamer * Math.max(1, tamers));
export const worldBossRankReward = (rank: number) => WORLD_BOSS.ranks.find((r) => rank <= r.upTo)!;

// ------------------------------------------------------------------ tower

export const TOWER = {
  /** every 5th floor a guardian stands with the pack */
  guardianEvery: 5,
  /** past this level the creatures stop levelling and grow stronger instead */
  levelCap: 100,
} as const;

export interface TowerFloor {
  floor: number;
  element: Element;
  guardian: boolean;
  level: number;
  /** creatures beyond the level cap get this stat multiplier */
  boost: number;
  enemies: [string, number][];
}

/** One floor's line-up, always the same for the same floor. */
export function towerFloor(floor: number): TowerFloor {
  const rng = new Rng(0x70e7 ^ (floor * 2654435761));
  const element = ELEMENTS[(floor - 1) % ELEMENTS.length];
  const guardian = floor % TOWER.guardianEvery === 0;
  const raw = Math.round(3 + floor * 1.6);
  const level = Math.min(TOWER.levelCap, raw);
  const boost = 1 + Math.max(0, raw - TOWER.levelCap) * 0.02;
  const fits = (s: (typeof SPECIES)[string]) => s.rarity !== 'legendary' && s.rarity !== 'mythical';
  const themed = Object.values(SPECIES).filter((s) => fits(s) && s.element === element);
  const pool = themed.length >= 2 ? themed : Object.values(SPECIES).filter(fits);
  // stronger (later-stage) creatures show up as you climb
  const stage = floor < 8 ? 1 : floor < 20 ? 2 : 3;
  const ranked = pool.filter((s) => (s.stage ?? 1) <= stage);
  const pick = () => (ranked.length ? ranked : pool)[rng.int(0, (ranked.length ? ranked : pool).length - 1)].id;
  const count = guardian ? 3 : floor < 4 ? 2 : floor < 15 ? 3 : 4;
  const enemies = Array.from({ length: count }, (_, i): [string, number] => [pick(), Math.max(2, level - (i === 0 ? 0 : rng.int(0, 2)))]);
  return { floor, element, guardian, level, boost, enemies };
}

/** Paid the first time a floor is cleared. */
export function towerReward(floor: number): Reward {
  const items: [string, number][] = [];
  if (floor % 10 === 0) items.push(['great_seal', 2], ['ether', 2]);
  if (floor % 25 === 0) items.push(['prime_seal', 1]);
  if (floor % 5 === 0 && floor % 10 !== 0) items.push(['potion', 3]);
  return { gold: 80 + floor * 25, gems: floor % 5 === 0 ? 10 + floor : 0, items };
}

// ------------------------------------------------------------------ rankings

export type BoardId = 'level' | 'power' | 'pets' | 'arena' | 'tower';
export const BOARDS: { id: BoardId; name: string; unit: string }[] = [
  { id: 'power', name: 'Power', unit: 'power' },
  { id: 'level', name: 'Level', unit: 'level' },
  { id: 'pets', name: 'Bondex', unit: 'species bonded' },
  { id: 'arena', name: 'Arena', unit: 'rating' },
  { id: 'tower', name: 'Tower', unit: 'floor' },
];

/** One number for how strong a fighter is; a team's power is the sum over everyone who fights. */
export const fighterPower = (f: { maxHp: number; atk: number; def: number; spd: number; crit?: number; level: number }) =>
  Math.round((f.maxHp / HP_SCALE) * 0.6 + f.atk * 2.2 + f.def * 1.6 + f.spd * 1.2 + (f.crit ?? 0) * 3 + f.level * 4);
