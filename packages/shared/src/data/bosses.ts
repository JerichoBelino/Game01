import type { Element } from '../elements.js';

export interface BossMember {
  speciesId?: string;
  /** a humanoid enemy (no species) */
  name?: string;
  element?: Element;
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
      { name: 'Warden Ilex', element: 'nature', level: 12, skills: ['vine_whip', 'bloom_heal', 'howl', 'sand_veil'], stats: { hp: 8250, atk: 24, def: 22, spd: 18 } },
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
  terraclast_alpha: {
    id: 'terraclast_alpha',
    name: 'Terraclast Alpha',
    intro: ['The basalt ridge trembles as a gem-crowned colossus rises from the ash!', 'Magmashell and Scorchwing flank the alpha titan.'],
    victory: ['Terraclast Alpha sinks back into the ridge, leaving glowing ore behind.'],
    defeat: ['The ground gives way beneath you. You wake beside the Basalt Outpost spring.'],
    team: [{ speciesId: 'terraclast', level: 28 }, { speciesId: 'magmashell', level: 25 }, { speciesId: 'scorchwing', level: 25 }],
    capturable: false,
    flag: 'beat_terraclast',
    repeatable: true,
    rewards: { gold: 1200, gems: 90, items: [['ember_core', 1], ['forge_stone', 3], ['prime_seal', 1]] },
  },
  tempestral_boss: {
    id: 'tempestral_boss',
    name: 'Tempestral Sovereign',
    intro: ['Thunder cracks across Stormspire Plateau as a storm-wreathed hawk descends!', 'Voltlynx and Cloudhart gather at its wings.'],
    victory: ['The gale parts, revealing the radiant path toward the Astral Gate.'],
    defeat: ['A wall of wind sends you tumbling back to Windwatch Camp.'],
    team: [{ speciesId: 'tempestral', level: 38 }, { speciesId: 'voltlynx', level: 35 }, { speciesId: 'cloudhart', level: 35 }],
    capturable: false,
    flag: 'beat_tempestral',
    requiresFlag: 'beat_terraclast',
    repeatable: true,
    rewards: { gold: 1800, gems: 120, items: [['prime_seal', 2], ['mega_potion', 3], ['forge_stone', 3]] },
  },
  umbraxis: {
    id: 'umbraxis',
    name: 'Umbraxis',
    intro: ['Starlight dims as a dragon of the moonless sky unfurls its bat-like wings!', 'Show Umbraxis your strength—and once weakened, it may accept a bond.'],
    victory: ['Umbraxis folds its shadowy wings and fades into the twilight mist.'],
    defeat: ['Darkness swallows the ruins. You awaken beside Starfall Landing\'s lunar spring.'],
    team: [{ speciesId: 'umbraxis', level: 46 }, { speciesId: 'duskmane', level: 43 }, { speciesId: 'voidmoth', level: 43 }],
    capturable: true,
    flag: 'beat_umbraxis',
    requiresFlag: 'beat_tempestral',
    repeatable: true,
    rewards: { gold: 2600, gems: 160, items: [['prime_seal', 3], ['ember_core', 2]] },
  },
  eonwhale: {
    id: 'eonwhale',
    name: 'Eonwhale',
    intro: ['The starlit waters ripple upward as a celestial sky-whale glides through the air!', 'Only a tamer who has faced the night dragon can hope to earn its bond.'],
    victory: ['Eonwhale sings a resonant chord across the sky before diving back into the stars.'],
    defeat: ['A wave of starlight sweeps you gently back to Starfall Landing.'],
    team: [{ speciesId: 'eonwhale', level: 55 }, { speciesId: 'starfin', level: 50 }, { speciesId: 'zephyrine', level: 50 }],
    capturable: true,
    flag: 'beat_eonwhale',
    requiresFlag: 'beat_umbraxis',
    repeatable: true,
    rewards: { gold: 4000, gems: 250, items: [['prime_seal', 4], ['mega_potion', 4], ['forge_stone', 5]] },
  },
};

/** The creature at the heart of a boss fight (the one that can be bound in phase 2). */
export const BOSS_CORE: Record<string, string> = { aurelion: 'aurelion', tidewyrm: 'tidewyrm', umbraxis: 'umbraxis', eonwhale: 'eonwhale' };
