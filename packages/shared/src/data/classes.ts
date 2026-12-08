export type ClassId = 'vanguard' | 'mystic' | 'striker' | 'beastcaller';

export interface ClassStats { hp: number; mp: number; atk: number; def: number; spd: number; crit: number; res: number }

export interface CharacterClass {
  id: ClassId;
  name: string;
  role: string;
  desc: string;
  base: ClassStats;
  growth: ClassStats;
  /** [skillId, level] */
  skills: [string, number][];
  /** multiplier on bond-seal capture chance */
  captureBonus: number;
  color: string;
}

export const CLASSES: Record<ClassId, CharacterClass> = {
  vanguard: {
    id: 'vanguard', name: 'Vanguard', role: 'Defender', color: '#3a7bd5',
    desc: 'Stands in front of the team, shields allies and draws enemy attacks.',
    base: { hp: 48, mp: 20, atk: 9, def: 12, spd: 8, crit: 5, res: 30 },
    growth: { hp: 4, mp: 2, atk: 1.1, def: 1.5, spd: 1, crit: 0, res: 1 },
    skills: [['shield_bash', 1], ['taunt_roar', 3], ['bulwark', 6], ['earthsplitter', 10]],
    captureBonus: 1,
  },
  mystic: {
    id: 'mystic', name: 'Mystic', role: 'Healer', color: '#d4a72c',
    desc: 'Heals, cleanses and shields. Keeps a team alive through long fights.',
    base: { hp: 38, mp: 40, atk: 8, def: 8, spd: 10, crit: 5, res: 40 },
    growth: { hp: 2.8, mp: 4, atk: 1, def: 1, spd: 1.2, crit: 0, res: 1.5 },
    skills: [['mend', 1], ['ward_light', 3], ['purify', 6], ['starfall', 10]],
    captureBonus: 1,
  },
  striker: {
    id: 'striker', name: 'Striker', role: 'Damage', color: '#d8452c',
    desc: 'Fast blade work and armour-piercing blows that finish foes quickly.',
    base: { hp: 40, mp: 26, atk: 12, def: 8, spd: 12, crit: 12, res: 20 },
    growth: { hp: 3.2, mp: 2.5, atk: 1.4, def: 1, spd: 1.4, crit: 0.3, res: 1 },
    skills: [['twin_slash', 1], ['focus', 3], ['piercing_blow', 6], ['whirlwind', 10]],
    captureBonus: 1,
  },
  beastcaller: {
    id: 'beastcaller', name: 'Beastcaller', role: 'Tamer', color: '#3f9c3c',
    desc: 'Empowers pets and binds wild creatures more easily (+25% seal chance).',
    base: { hp: 40, mp: 32, atk: 9, def: 9, spd: 10, crit: 6, res: 30 },
    growth: { hp: 3.2, mp: 3, atk: 1.1, def: 1.1, spd: 1.2, crit: 0, res: 1 },
    skills: [['rally_cry', 1], ['lure', 3], ['bond_pulse', 6], ['pack_strike', 10]],
    captureBonus: 1.25,
  },
};
export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

export function classSkillsAt(classId: ClassId, level: number): string[] {
  return CLASSES[classId].skills.filter(([, l]) => l <= level).map(([s]) => s);
}
