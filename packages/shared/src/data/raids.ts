import type { SkillElement } from '../elements.js';

/**
 * Guild raids: a weekly pair of bosses that a whole guild wears down together.
 * Each boss has one shared health pool per guild per week; every member's fights chip away at it.
 */

export interface RaidBossDef {
  name: string;
  element: SkillElement;
  /** the boss's painting (art/painted/<art>.webp), and its glow colour in the raid panel */
  art: string;
  tint: number;
  level: number;
  atk: number;
  def: number;
  spd: number;
  /** what %-based effects (burn, shields) scale with; the real health is the guild pool */
  baseHp: number;
  skills: string[];
}

export interface RaidDef {
  id: string;
  name: string;
  blurb: string;
  /** the unique power, explained to players */
  powers: { name: string; text: string }[];
  intro: string;
  bosses: [RaidBossDef, RaidBossDef];
}

export const RAID = {
  /** fights per member per day (UTC) */
  fightsPerDay: 3,
  /** a raid fight ends after this many rounds; damage done still counts */
  turnLimit: 10,
  /** the bosses' level: this many above the challenger's (their stats below are for level 50) */
  levelsAbove: 4,
  /** each boss's pool = base + perMember × guild members (when the week's raid opens) */
  hpBase: 45_000,
  hpPerMember: 37_500,
  /** paid to every member who dealt damage, once the guild defeats the raid */
  reward: { gold: 2500, gems: 120, items: [['great_seal', 3], ['ether', 2], ['potion', 5]] as [string, number][] },
  /** extra gems for the top three damage dealers */
  topBonus: [100, 60, 30],
  /** gold per point of damage, paid after every fight */
  goldPerDamage: 2 / 75,
} as const;

export const RAIDS: Record<string, RaidDef> = {
  eclipse_twins: {
    id: 'eclipse_twins',
    name: 'The Eclipse Twins',
    blurb: 'Solkar the Dawnfang and Nyxa the Duskmaw, two halves of one eclipse.',
    intro: 'The sky dims. Light and shadow take shape and circle you as one.',
    powers: [
      { name: 'Soul Link', text: 'If one twin falls while the other stands, it rises again 2 rounds later. Both must fall in the same fight.' },
      { name: 'Eclipse', text: 'Every 4th round the twins join together: every ally loses 25% of their health and their attack drops.' },
    ],
    bosses: [
      { name: 'Solkar the Dawnfang', element: 'light', art: 'raid_solkar', tint: 0xfff1b8, level: 50, atk: 97, def: 84, spd: 63, baseHp: 45000, skills: ['sun_lance', 'glint', 'focus'] },
      { name: 'Nyxa the Duskmaw', element: 'dark', art: 'raid_nyxa', tint: 0xc9a2ff, level: 50, atk: 104, def: 74, spd: 70, baseHp: 45000, skills: ['night_bite', 'shadow_claw', 'hex_mark'] },
    ],
  },
  forge_titans: {
    id: 'forge_titans',
    name: 'The Forge Titans',
    blurb: 'Gorrath the Worldforge and Cindra the Ember Queen, keepers of the deep fire.',
    intro: 'The ground splits open. Molten rock rises, and two titans climb out of it.',
    powers: [
      { name: 'Molten Armor', text: 'While Gorrath stands, Cindra gains a thick shield at the end of every round. Bring Gorrath down, or burn through it.' },
      { name: 'Eruption', text: 'Every 3rd round the ground erupts: every ally loses 20% of their health and catches fire.' },
    ],
    bosses: [
      { name: 'Gorrath the Worldforge', element: 'earth', art: 'raid_gorrath', tint: 0xffb98a, level: 50, atk: 87, def: 88, spd: 40, baseHp: 51000, skills: ['rock_slam', 'earthsplitter', 'stone_skin'] },
      { name: 'Cindra the Ember Queen', element: 'fire', art: 'raid_cindra', tint: 0xff9a7a, level: 50, atk: 110, def: 66, spd: 74, baseHp: 42000, skills: ['blaze_rush', 'ember_spin', 'cinder_flick'] },
    ],
  },
  storm_hydra: {
    id: 'storm_hydra',
    name: 'The Storm Hydra',
    blurb: 'Vorthex the Deepmaw, a hydra that will not stay hurt, and Aeris, the storm that rides on its back.',
    intro: 'Rain lashes sideways. A many-headed shape rises from the waves, and lightning answers it.',
    powers: [
      { name: 'Regrowth', text: 'Vorthex heals a little every round. Burn or poison stops it from healing.' },
      { name: 'Thunderstorm', text: 'Every 3rd round Aeris calls the storm: every ally loses 15% of their health and your strongest fighter is stunned.' },
    ],
    bosses: [
      { name: 'Vorthex the Deepmaw', element: 'water', art: 'raid_vorthex', tint: 0x9fe0ff, level: 50, atk: 97, def: 88, spd: 54, baseHp: 48000, skills: ['tide_lash', 'frost_bite', 'splash_shot'] },
      { name: 'Aeris the Stormcaller', element: 'lightning', art: 'raid_aeris', tint: 0xfff28a, level: 50, atk: 107, def: 70, spd: 86, baseHp: 42000, skills: ['thunder_fang', 'arc_bolt', 'static_nip'] },
    ],
  },
};

export const RAID_ROTATION = ['eclipse_twins', 'forge_titans', 'storm_hydra'] as const;

const DAY = 86_400_000;
/** Weeks since the epoch, starting Monday 00:00 UTC (1970-01-01 was a Thursday). */
export const raidWeek = (now = Date.now()) => Math.floor((Math.floor(now / DAY) + 3) / 7);
/** Day number (UTC) used for the daily fight count. */
export const raidDay = (now = Date.now()) => Math.floor(now / DAY);
/** When the given raid week ends (next Monday 00:00 UTC), as a ms timestamp. */
export const raidWeekEnds = (week: number) => ((week + 1) * 7 - 3) * DAY;
export const raidOfWeek = (week: number): RaidDef => RAIDS[RAID_ROTATION[((week % RAID_ROTATION.length) + RAID_ROTATION.length) % RAID_ROTATION.length]];
export const raidPool = (members: number) => RAID.hpBase + RAID.hpPerMember * Math.max(1, members);
