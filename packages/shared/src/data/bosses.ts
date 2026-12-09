export interface BossMember {
  speciesId?: string;
  /** a humanoid enemy (no species) */
  name?: string;
  element?: 'nature' | 'light';
  skills?: string[];
  stats?: { hp: number; atk: number; def: number; spd: number };
  level: number;
}

export interface BossDef {
  id: string;
  name: string;
  intro: string[];
  victory: string[];
  defeat: string[];
  team: BossMember[];
  /** can the player bind the boss creature (when its HP is low) */
  capturable: boolean;
  /** flag set on the character when beaten */
  flag: string;
  requiresFlag?: string;
  repeatable: boolean;
  /** paid on the first win only */
  rewards: { gold: number; gems?: number; items: [string, number][] };
}

export const BOSSES: Record<string, BossDef> = {
  ilex: {
    id: 'ilex',
    name: 'Warden Ilex',
    intro: ['Warden Ilex: This grove answers to me, tamer.', 'Warden Ilex: Show me you know your companions, and I\'ll let you pass deeper.'],
    victory: ['Warden Ilex: You fight as one. Take the Grove Badge.', 'Warden Ilex: The heart of the thicket is open to you now. Something bright sleeps there.'],
    defeat: ['Warden Ilex: Rest, train, and return. The grove will wait.'],
    team: [
      { name: 'Warden Ilex', element: 'nature', level: 12, skills: ['vine_whip', 'bloom_heal', 'howl', 'sand_veil'], stats: { hp: 110, atk: 24, def: 22, spd: 18 } },
      { speciesId: 'bouldrake', level: 11 },
      { speciesId: 'mothwisp', level: 11 },
    ],
    capturable: false,
    flag: 'beat_ilex',
    repeatable: true,
    rewards: { gold: 300, gems: 50, items: [['ilex_badge', 1], ['great_seal', 2], ['potion', 3]] },
  },
  aurelion: {
    id: 'aurelion',
    name: 'Aurelion',
    intro: ['A lion of living sunlight rises from the grass.', 'Its roar shakes the leaves. It will not be bound until it is truly tested.'],
    victory: ['Aurelion fades into motes of light, waiting for a stronger bond.'],
    defeat: ['The light is blinding. You wake up beside the spring.'],
    team: [{ speciesId: 'aurelion', level: 18 }],
    capturable: true,
    flag: 'met_aurelion',
    requiresFlag: 'beat_ilex',
    repeatable: true,
    rewards: { gold: 500, gems: 60, items: [['great_seal', 1]] },
  },
  tidewyrm: {
    id: 'tidewyrm',
    name: 'Tidewyrm',
    intro: ['The tidepool churns. A serpent of green water and gold fins rises from the reef!', 'Jellume and Sparkeel circle it, crackling. The storm has a heart, and this is it.'],
    victory: ['The Tidewyrm sinks back under the reef. The sea goes quiet… for now.'],
    defeat: ['A wave knocks you flat. You wake up by the harbor spring.'],
    team: [{ speciesId: 'tidewyrm', level: 22 }, { speciesId: 'jellume', level: 18 }, { speciesId: 'sparkeel', level: 18 }],
    capturable: true,
    flag: 'beat_tidewyrm',
    requiresFlag: 'tides_calmed',
    repeatable: true,
    rewards: { gold: 800, gems: 80, items: [['great_seal', 2], ['ether', 2]] },
  },
};

/** The creature at the heart of a boss fight (the one that can be bound in phase 2). */
export const BOSS_CORE: Record<string, string> = { aurelion: 'aurelion', tidewyrm: 'tidewyrm' };
