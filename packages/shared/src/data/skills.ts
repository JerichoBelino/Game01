import type { SkillElement } from '../elements.js';

export type StatusId =
  | 'burn' | 'poison' | 'bleed' | 'stun' | 'sleep' | 'freeze'
  | 'atk_up' | 'atk_down' | 'def_up' | 'def_down' | 'spd_up' | 'spd_down'
  | 'regen' | 'taunt';

export type SkillTarget = 'enemy' | 'all_enemies' | 'ally' | 'all_allies' | 'self';
export type SkillKind = 'damage' | 'heal' | 'support';

export interface SkillEffect {
  status: StatusId;
  /** 0..1 chance to apply */
  chance: number;
  turns: number;
  /** who receives it: the skill's target(s) or the user */
  on?: 'target' | 'self' | 'all_allies';
}

export interface Skill {
  id: string;
  name: string;
  element: SkillElement;
  kind: SkillKind;
  target: SkillTarget;
  /** damage power (damage skills) or % of max HP healed (heal skills) */
  power: number;
  accuracy: number;
  /** pets: turns before reuse */
  cooldown: number;
  /** characters: MP cost */
  mp: number;
  effects?: SkillEffect[];
  /** shield as % of the user's max HP, given to the target(s) */
  shield?: number;
  hits?: number;
  /** ignore this share of the target's DEF */
  pierce?: number;
  cleanse?: boolean;
  /** damage grows 15% per living ally pet */
  packScale?: boolean;
  /** heals the user for this share of damage dealt */
  drain?: number;
  desc: string;
}

type Def = Omit<Skill, 'id' | 'accuracy' | 'cooldown' | 'mp'> & Partial<Pick<Skill, 'accuracy' | 'cooldown' | 'mp'>>;
const d = (o: Def): Omit<Skill, 'id'> => ({ accuracy: 100, cooldown: 0, mp: 0, ...o });

const RAW: Record<string, Omit<Skill, 'id'>> = {
  // Neutral basics
  strike: d({ name: 'Strike', element: 'neutral', kind: 'damage', target: 'enemy', power: 40, desc: 'A plain attack. Always available.' }),
  tackle: d({ name: 'Tackle', element: 'neutral', kind: 'damage', target: 'enemy', power: 45, accuracy: 95, desc: 'A full-body charge.' }),
  hunker: d({ name: 'Hunker Down', element: 'neutral', kind: 'support', target: 'self', power: 0, cooldown: 3, effects: [{ status: 'def_up', chance: 1, turns: 3 }], desc: 'Raises own DEF for 3 turns.' }),
  rest_up: d({ name: 'Rest Up', element: 'neutral', kind: 'heal', target: 'self', power: 35, cooldown: 4, desc: 'Heals 35% of own max HP.' }),
  howl: d({ name: 'Rally Howl', element: 'neutral', kind: 'support', target: 'all_allies', power: 0, cooldown: 4, effects: [{ status: 'atk_up', chance: 1, turns: 2 }], desc: 'Raises the whole team\'s ATK for 2 turns.' }),

  // Fire
  cinder_flick: d({ name: 'Cinder Flick', element: 'fire', kind: 'damage', target: 'enemy', power: 45, effects: [{ status: 'burn', chance: 0.15, turns: 3 }], desc: 'A spark that may burn.' }),
  ember_spin: d({ name: 'Ember Spin', element: 'fire', kind: 'damage', target: 'enemy', power: 70, accuracy: 95, cooldown: 2, desc: 'A spinning wheel of flame.' }),
  heat_wave: d({ name: 'Heat Wave', element: 'fire', kind: 'damage', target: 'all_enemies', power: 45, accuracy: 90, cooldown: 3, effects: [{ status: 'burn', chance: 0.2, turns: 3 }], desc: 'Scorches every enemy; may burn.' }),
  blaze_rush: d({ name: 'Blaze Rush', element: 'fire', kind: 'damage', target: 'enemy', power: 100, accuracy: 85, cooldown: 3, desc: 'A reckless burning charge.' }),
  kindle: d({ name: 'Kindle', element: 'fire', kind: 'support', target: 'self', power: 0, cooldown: 4, effects: [{ status: 'atk_up', chance: 1, turns: 3 }, { status: 'spd_up', chance: 1, turns: 3 }], desc: 'Stokes inner fire: ATK and SPD up.' }),
  magma_shell: d({ name: 'Magma Shell', element: 'fire', kind: 'support', target: 'self', power: 0, cooldown: 4, shield: 30, desc: 'Coats itself in cooling magma (shield).' }),

  // Water
  splash_shot: d({ name: 'Splash Shot', element: 'water', kind: 'damage', target: 'enemy', power: 45, desc: 'A quick jet of water.' }),
  tide_lash: d({ name: 'Tide Lash', element: 'water', kind: 'damage', target: 'enemy', power: 70, accuracy: 95, cooldown: 2, effects: [{ status: 'spd_down', chance: 0.3, turns: 2 }], desc: 'A heavy wave; may slow.' }),
  brine_spray: d({ name: 'Brine Spray', element: 'water', kind: 'damage', target: 'all_enemies', power: 40, accuracy: 95, cooldown: 2, effects: [{ status: 'def_down', chance: 0.2, turns: 2 }], desc: 'Stinging salt spray; may lower DEF.' }),
  maelstrom: d({ name: 'Maelstrom', element: 'water', kind: 'damage', target: 'all_enemies', power: 75, accuracy: 85, cooldown: 4, effects: [{ status: 'spd_down', chance: 0.4, turns: 2 }], desc: 'A whirlpool swallows the field; may slow.' }),
  jelly_sting: d({ name: 'Jelly Sting', element: 'lightning', kind: 'damage', target: 'enemy', power: 55, cooldown: 2, effects: [{ status: 'stun', chance: 0.2, turns: 1 }, { status: 'poison', chance: 0.3, turns: 3 }], desc: 'Charged tendrils; may stun or poison.' }),
  coral_spike: d({ name: 'Coral Spike', element: 'earth', kind: 'damage', target: 'enemy', power: 65, accuracy: 95, cooldown: 2, effects: [{ status: 'bleed', chance: 0.35, turns: 3 }], desc: 'A jagged coral spear; may cause bleeding.' }),
  riptide: d({ name: 'Riptide', element: 'water', kind: 'damage', target: 'all_enemies', power: 50, accuracy: 90, cooldown: 3, desc: 'Drags every enemy under.' }),
  frost_bite: d({ name: 'Frost Bite', element: 'water', kind: 'damage', target: 'enemy', power: 55, accuracy: 90, cooldown: 3, effects: [{ status: 'freeze', chance: 0.3, turns: 1 }], desc: 'Freezing jaws; may freeze.' }),
  soothing_rain: d({ name: 'Soothing Rain', element: 'water', kind: 'heal', target: 'all_allies', power: 18, cooldown: 4, desc: 'Heals the team for 18% of max HP.' }),
  bubble_guard: d({ name: 'Bubble Guard', element: 'water', kind: 'support', target: 'ally', power: 0, cooldown: 3, shield: 25, desc: 'Wraps an ally in a bubble (shield).' }),

  // Earth
  pebble_toss: d({ name: 'Pebble Toss', element: 'earth', kind: 'damage', target: 'enemy', power: 45, desc: 'Flings a sharp stone.' }),
  rock_slam: d({ name: 'Rock Slam', element: 'earth', kind: 'damage', target: 'enemy', power: 75, accuracy: 90, cooldown: 2, effects: [{ status: 'stun', chance: 0.15, turns: 1 }], desc: 'A crushing blow; may stun.' }),
  quake_stomp: d({ name: 'Quake Stomp', element: 'earth', kind: 'damage', target: 'all_enemies', power: 55, accuracy: 90, cooldown: 3, desc: 'Shakes the ground under every enemy.' }),
  stone_skin: d({ name: 'Stone Skin', element: 'earth', kind: 'support', target: 'self', power: 0, cooldown: 3, effects: [{ status: 'def_up', chance: 1, turns: 3 }], shield: 15, desc: 'DEF up and a small shield.' }),
  sand_veil: d({ name: 'Sand Veil', element: 'earth', kind: 'support', target: 'enemy', power: 0, cooldown: 3, effects: [{ status: 'atk_down', chance: 1, turns: 3 }], desc: 'Blinds a foe: ATK down.' }),

  // Wind
  gust: d({ name: 'Gust', element: 'wind', kind: 'damage', target: 'enemy', power: 45, desc: 'A sharp burst of air.' }),
  razor_wing: d({ name: 'Razor Wing', element: 'wind', kind: 'damage', target: 'enemy', power: 65, cooldown: 2, effects: [{ status: 'bleed', chance: 0.3, turns: 3 }], desc: 'Cutting feathers; may cause bleeding.' }),
  cyclone: d({ name: 'Cyclone', element: 'wind', kind: 'damage', target: 'all_enemies', power: 50, accuracy: 90, cooldown: 3, effects: [{ status: 'spd_down', chance: 0.25, turns: 2 }], desc: 'Batters every enemy.' }),
  tailwind: d({ name: 'Tailwind', element: 'wind', kind: 'support', target: 'all_allies', power: 0, cooldown: 4, effects: [{ status: 'spd_up', chance: 1, turns: 3 }], desc: 'Team SPD up for 3 turns.' }),
  sky_dive: d({ name: 'Sky Dive', element: 'wind', kind: 'damage', target: 'enemy', power: 95, accuracy: 85, cooldown: 3, pierce: 0.3, desc: 'A plunging strike that cuts through defence.' }),

  // Lightning
  static_nip: d({ name: 'Static Nip', element: 'lightning', kind: 'damage', target: 'enemy', power: 45, effects: [{ status: 'stun', chance: 0.1, turns: 1 }], desc: 'A charged bite; may stun.' }),
  arc_bolt: d({ name: 'Arc Bolt', element: 'lightning', kind: 'damage', target: 'enemy', power: 70, accuracy: 95, cooldown: 2, desc: 'A crackling bolt.' }),
  chain_spark: d({ name: 'Chain Spark', element: 'lightning', kind: 'damage', target: 'all_enemies', power: 45, accuracy: 90, cooldown: 3, effects: [{ status: 'stun', chance: 0.1, turns: 1 }], desc: 'Jumps between every enemy.' }),
  thunder_fang: d({ name: 'Thunder Fang', element: 'lightning', kind: 'damage', target: 'enemy', power: 95, accuracy: 85, cooldown: 3, effects: [{ status: 'stun', chance: 0.2, turns: 1 }], desc: 'Electrified fangs; may stun.' }),
  overcharge: d({ name: 'Overcharge', element: 'lightning', kind: 'support', target: 'self', power: 0, cooldown: 4, effects: [{ status: 'spd_up', chance: 1, turns: 3 }, { status: 'atk_up', chance: 1, turns: 2 }], desc: 'SPD and ATK up.' }),

  // Light
  glint: d({ name: 'Glint', element: 'light', kind: 'damage', target: 'enemy', power: 45, desc: 'A flash of light.' }),
  sun_lance: d({ name: 'Sun Lance', element: 'light', kind: 'damage', target: 'enemy', power: 75, accuracy: 95, cooldown: 2, desc: 'A spear of sunlight.' }),
  radiant_roar: d({ name: 'Radiant Roar', element: 'light', kind: 'damage', target: 'all_enemies', power: 60, accuracy: 90, cooldown: 3, effects: [{ status: 'atk_down', chance: 0.3, turns: 2 }], desc: 'A blinding roar at every enemy.' }),
  halo: d({ name: 'Halo', element: 'light', kind: 'heal', target: 'ally', power: 35, cooldown: 2, desc: 'Heals an ally for 35% of max HP.' }),
  sanctuary: d({ name: 'Sanctuary', element: 'light', kind: 'support', target: 'all_allies', power: 0, cooldown: 4, shield: 15, cleanse: true, desc: 'Cleanses and shields the team.' }),

  // Dark
  shadow_claw: d({ name: 'Shadow Claw', element: 'dark', kind: 'damage', target: 'enemy', power: 45, effects: [{ status: 'bleed', chance: 0.15, turns: 3 }], desc: 'Claws from the dark; may cause bleeding.' }),
  night_bite: d({ name: 'Night Bite', element: 'dark', kind: 'damage', target: 'enemy', power: 70, accuracy: 95, cooldown: 2, drain: 0.3, desc: 'Drains 30% of damage dealt as HP.' }),
  dread_wail: d({ name: 'Dread Wail', element: 'dark', kind: 'damage', target: 'all_enemies', power: 45, accuracy: 90, cooldown: 3, effects: [{ status: 'def_down', chance: 0.35, turns: 2 }], desc: 'A wail that weakens every enemy.' }),
  lullaby: d({ name: 'Grim Lullaby', element: 'dark', kind: 'support', target: 'enemy', power: 0, accuracy: 85, cooldown: 4, effects: [{ status: 'sleep', chance: 1, turns: 2 }], desc: 'Puts a foe to sleep.' }),
  hex_mark: d({ name: 'Hex Mark', element: 'dark', kind: 'support', target: 'enemy', power: 0, cooldown: 3, effects: [{ status: 'def_down', chance: 1, turns: 3 }, { status: 'poison', chance: 0.5, turns: 3 }], desc: 'DEF down; may poison.' }),

  // Nature
  seed_pelt: d({ name: 'Seed Pelt', element: 'nature', kind: 'damage', target: 'enemy', power: 45, desc: 'A volley of hard seeds.' }),
  vine_whip: d({ name: 'Vine Whip', element: 'nature', kind: 'damage', target: 'enemy', power: 70, accuracy: 95, cooldown: 2, desc: 'A lashing vine.' }),
  petal_storm: d({ name: 'Petal Storm', element: 'nature', kind: 'damage', target: 'all_enemies', power: 50, accuracy: 90, cooldown: 3, desc: 'Razor petals hit every enemy.' }),
  toxic_spore: d({ name: 'Toxic Spore', element: 'nature', kind: 'support', target: 'enemy', power: 0, accuracy: 90, cooldown: 3, effects: [{ status: 'poison', chance: 1, turns: 4 }], desc: 'Poisons a foe.' }),
  sleep_pollen: d({ name: 'Sleep Pollen', element: 'nature', kind: 'support', target: 'enemy', power: 0, accuracy: 80, cooldown: 4, effects: [{ status: 'sleep', chance: 1, turns: 2 }], desc: 'Puts a foe to sleep.' }),
  bloom_heal: d({ name: 'Bloom', element: 'nature', kind: 'heal', target: 'ally', power: 30, cooldown: 2, effects: [{ status: 'regen', chance: 1, turns: 3 }], desc: 'Heals 30% and grants regeneration.' }),

  // Character class skills (cost MP, no cooldown)
  shield_bash: d({ name: 'Shield Bash', element: 'neutral', kind: 'damage', target: 'enemy', power: 55, mp: 6, effects: [{ status: 'stun', chance: 0.3, turns: 1 }], desc: 'May stun the target.' }),
  taunt_roar: d({ name: 'Taunting Roar', element: 'neutral', kind: 'support', target: 'self', power: 0, mp: 8, effects: [{ status: 'taunt', chance: 1, turns: 2 }, { status: 'def_up', chance: 1, turns: 2 }], desc: 'Forces enemies to attack you; DEF up.' }),
  bulwark: d({ name: 'Bulwark', element: 'neutral', kind: 'support', target: 'all_allies', power: 0, mp: 14, shield: 18, desc: 'Shields the whole team.' }),
  earthsplitter: d({ name: 'Earthsplitter', element: 'earth', kind: 'damage', target: 'all_enemies', power: 60, mp: 18, desc: 'Splits the ground under every enemy.' }),
  mend: d({ name: 'Mend', element: 'light', kind: 'heal', target: 'ally', power: 35, mp: 6, desc: 'Heals an ally for 35% of max HP.' }),
  ward_light: d({ name: 'Ward of Light', element: 'light', kind: 'support', target: 'ally', power: 0, mp: 8, shield: 35, desc: 'A strong shield on one ally.' }),
  purify: d({ name: 'Purify', element: 'light', kind: 'heal', target: 'ally', power: 10, mp: 8, cleanse: true, effects: [{ status: 'regen', chance: 1, turns: 3 }], desc: 'Removes ailments and grants regeneration.' }),
  starfall: d({ name: 'Starfall', element: 'light', kind: 'damage', target: 'all_enemies', power: 60, mp: 18, desc: 'Falling stars strike every enemy.' }),
  twin_slash: d({ name: 'Twin Slash', element: 'neutral', kind: 'damage', target: 'enemy', power: 35, mp: 5, hits: 2, effects: [{ status: 'bleed', chance: 0.25, turns: 3 }], desc: 'Two quick cuts; may cause bleeding.' }),
  focus: d({ name: 'Focus', element: 'neutral', kind: 'support', target: 'self', power: 0, mp: 6, effects: [{ status: 'atk_up', chance: 1, turns: 3 }], desc: 'Own ATK up for 3 turns.' }),
  piercing_blow: d({ name: 'Piercing Blow', element: 'neutral', kind: 'damage', target: 'enemy', power: 80, mp: 10, pierce: 0.5, desc: 'Ignores half the target\'s DEF.' }),
  whirlwind: d({ name: 'Whirlwind', element: 'wind', kind: 'damage', target: 'all_enemies', power: 60, mp: 18, desc: 'A spinning strike at every enemy.' }),
  rally_cry: d({ name: 'Rally Cry', element: 'neutral', kind: 'support', target: 'all_allies', power: 0, mp: 8, effects: [{ status: 'atk_up', chance: 1, turns: 3 }], desc: 'The whole team\'s ATK up.' }),
  bond_pulse: d({ name: 'Bond Pulse', element: 'nature', kind: 'heal', target: 'all_allies', power: 18, mp: 10, desc: 'Heals the team for 18% of max HP.' }),
  lure: d({ name: 'Lure', element: 'neutral', kind: 'support', target: 'enemy', power: 0, mp: 5, effects: [{ status: 'def_down', chance: 1, turns: 3 }, { status: 'spd_down', chance: 1, turns: 3 }], desc: 'DEF and SPD down; easier to bind.' }),
  pack_strike: d({ name: 'Pack Strike', element: 'neutral', kind: 'damage', target: 'enemy', power: 55, mp: 12, packScale: true, desc: '+15% damage for each pet still standing.' }),
};

export const SKILLS: Record<string, Skill> = Object.fromEntries(
  Object.entries(RAW).map(([id, s]) => [id, { id, ...s }]),
);

export function getSkill(id: string): Skill {
  const s = SKILLS[id];
  if (!s) throw new Error(`Unknown skill ${id}`);
  return s;
}

export const STATUS_INFO: Record<StatusId, { name: string; kind: 'ailment' | 'buff' | 'debuff'; desc: string }> = {
  burn: { name: 'Burn', kind: 'ailment', desc: 'Loses 6% max HP each turn; ATK lowered.' },
  poison: { name: 'Poison', kind: 'ailment', desc: 'Loses 8% max HP each turn.' },
  bleed: { name: 'Bleed', kind: 'ailment', desc: 'Loses 5% max HP each turn and takes 10% more damage.' },
  stun: { name: 'Stun', kind: 'ailment', desc: 'Skips its next action.' },
  sleep: { name: 'Sleep', kind: 'ailment', desc: 'Skips actions until hit or it wakes.' },
  freeze: { name: 'Freeze', kind: 'ailment', desc: 'Skips its next action; takes 20% more damage.' },
  atk_up: { name: 'ATK up', kind: 'buff', desc: 'ATK +30%.' },
  def_up: { name: 'DEF up', kind: 'buff', desc: 'DEF +30%.' },
  spd_up: { name: 'SPD up', kind: 'buff', desc: 'SPD +30%.' },
  atk_down: { name: 'ATK down', kind: 'debuff', desc: 'ATK -25%.' },
  def_down: { name: 'DEF down', kind: 'debuff', desc: 'DEF -25%.' },
  spd_down: { name: 'SPD down', kind: 'debuff', desc: 'SPD -25%.' },
  regen: { name: 'Regen', kind: 'buff', desc: 'Heals 8% max HP each turn.' },
  taunt: { name: 'Taunt', kind: 'buff', desc: 'Enemies must target this fighter.' },
};
