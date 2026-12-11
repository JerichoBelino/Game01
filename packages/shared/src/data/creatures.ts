import type { Element } from '../elements.js';
import type { Rarity } from '../rarities.js';

/** Part-based art genome. The client draws every creature from these parts. */
export interface CreatureLook {
  c1: string; // body
  c2: string; // belly / muzzle
  c3?: string; // accent (ears, tail, crest)
  hr: number; // head radius
  bw: number; // body half-width
  bh: number; // body half-height
  ears: 'point' | 'round' | 'leaf' | 'fin' | 'horn' | 'antenna' | 'none';
  tail: 'flame' | 'leaf' | 'fin' | 'bolt' | 'rock' | 'curl' | 'feather' | 'wisp' | 'none';
  crest?: 'flame' | 'horn' | 'petal' | 'spike' | 'plume' | 'halo' | 'crown';
  mark?: 'stripe' | 'spot' | 'tip' | 'star';
  wings?: 'moth' | 'bird' | 'bat';
  beak?: boolean;
  shell?: boolean;
  mane?: boolean;
  aura?: 'light' | 'dark' | 'storm';
  /** serpent body: drawn as a coiled chain instead of a round body with feet */
  coil?: boolean;
  sz?: number;
}

export type PassiveId =
  | 'thick_hide' | 'kindling' | 'tidecall' | 'overgrowth' | 'galeborn' | 'storm_heart' | 'bedrock' | 'lumen' | 'umbral'
  | 'quick_feet' | 'second_wind' | 'static_skin' | 'photosynth' | 'keen_eye' | 'stoneskin' | 'radiance' | 'predator';

export const PASSIVES: Record<PassiveId, { name: string; desc: string; boost?: Element }> = {
  thick_hide: { name: 'Thick Hide', desc: 'Takes 10% less damage.' },
  kindling: { name: 'Kindling', desc: 'Fire skills deal 15% more damage.', boost: 'fire' },
  tidecall: { name: 'Tidecall', desc: 'Water skills deal 15% more damage.', boost: 'water' },
  overgrowth: { name: 'Overgrowth', desc: 'Nature skills deal 15% more damage.', boost: 'nature' },
  galeborn: { name: 'Galeborn', desc: 'Wind skills deal 15% more damage.', boost: 'wind' },
  storm_heart: { name: 'Storm Heart', desc: 'Lightning skills deal 15% more damage.', boost: 'lightning' },
  bedrock: { name: 'Bedrock', desc: 'Earth skills deal 15% more damage.', boost: 'earth' },
  lumen: { name: 'Lumen', desc: 'Light skills deal 15% more damage.', boost: 'light' },
  umbral: { name: 'Umbral', desc: 'Dark skills deal 15% more damage.', boost: 'dark' },
  quick_feet: { name: 'Quick Feet', desc: 'SPD +10%.' },
  second_wind: { name: 'Second Wind', desc: 'Once per battle, heals 25% when HP falls below 30%.' },
  static_skin: { name: 'Static Skin', desc: 'Attackers have a 15% chance to be stunned.' },
  photosynth: { name: 'Photosynthesis', desc: 'Heals 5% of max HP at the end of each round.' },
  keen_eye: { name: 'Keen Eye', desc: 'Critical hit chance +10%.' },
  stoneskin: { name: 'Stoneskin', desc: 'Cannot take critical hits.' },
  radiance: { name: 'Radiance', desc: 'Heals every ally 3% of max HP each round.' },
  predator: { name: 'Predator', desc: '+20% damage to targets below half HP.' },
};

export interface Species {
  id: string;
  name: string;
  element: Element;
  rarity: Rarity;
  /** base hp, atk, def, spd */
  base: { hp: number; atk: number; def: number; spd: number };
  passive: PassiveId;
  /** [skillId, level learned] */
  learnset: [string, number][];
  evolvesTo?: { species: string; level: number };
  stage: 1 | 2 | 3;
  xpYield: number;
  catchable: boolean;
  look: CreatureLook;
  desc: string;
}

type Raw = Omit<Species, 'id' | 'base'> & { base: [number, number, number, number] };
const S: Record<string, Raw> = {
  // ---------- Fire ----------
  cindrel: { name: 'Cindrel', element: 'fire', rarity: 'uncommon', stage: 1, base: [45, 56, 40, 62], passive: 'kindling', xpYield: 55, catchable: true,
    learnset: [['tackle', 1], ['cinder_flick', 1], ['kindle', 6], ['ember_spin', 9], ['heat_wave', 16], ['blaze_rush', 24]],
    evolvesTo: { species: 'pyrrowl', level: 14 },
    look: { c1: '#f26a3d', c2: '#ffe0b8', c3: '#ff9a3a', hr: 22, bw: 24, bh: 18, ears: 'point', tail: 'flame' },
    desc: 'A fox kit whose tail flickers brighter when it is happy.' },
  pyrrowl: { name: 'Pyrrowl', element: 'fire', rarity: 'rare', stage: 2, base: [64, 78, 56, 80], passive: 'kindling', xpYield: 120, catchable: false,
    learnset: [['tackle', 1], ['cinder_flick', 1], ['kindle', 6], ['ember_spin', 9], ['heat_wave', 16], ['blaze_rush', 24]],
    evolvesTo: { species: 'infernox', level: 30 },
    look: { c1: '#e0482c', c2: '#ffd7a0', c3: '#ffb02e', hr: 23, bw: 30, bh: 24, ears: 'point', tail: 'flame', crest: 'flame', mark: 'stripe', sz: 1.1 },
    desc: 'Runs so fast its paw prints smoulder in the grass.' },
  infernox: { name: 'Infernox', element: 'fire', rarity: 'epic', stage: 3, base: [82, 100, 70, 96], passive: 'predator', xpYield: 200, catchable: false,
    learnset: [['tackle', 1], ['cinder_flick', 1], ['kindle', 6], ['ember_spin', 9], ['heat_wave', 16], ['blaze_rush', 24]],
    look: { c1: '#c8321f', c2: '#ffcf8a', c3: '#ffcc33', hr: 23, bw: 34, bh: 27, ears: 'point', tail: 'flame', crest: 'crown', mark: 'stripe', mane: true, sz: 1.2 },
    desc: 'Its mane is a living blaze that never singes its friends.' },
  emberat: { name: 'Emberat', element: 'fire', rarity: 'common', stage: 1, base: [42, 52, 40, 64], passive: 'quick_feet', xpYield: 45, catchable: true,
    learnset: [['tackle', 1], ['cinder_flick', 1], ['static_nip', 5], ['ember_spin', 10]],
    look: { c1: '#b9472f', c2: '#f6b88f', c3: '#7a2a1c', hr: 21, bw: 24, bh: 17, ears: 'round', tail: 'curl' },
    desc: 'Nests in warm chimneys and steals toasted crusts.' },
  kilnback: { name: 'Kilnback', element: 'fire', rarity: 'uncommon', stage: 1, base: [62, 44, 66, 30], passive: 'thick_hide', xpYield: 60, catchable: true,
    learnset: [['tackle', 1], ['cinder_flick', 1], ['magma_shell', 6], ['pebble_toss', 9], ['ember_spin', 13]],
    evolvesTo: { species: 'magmashell', level: 20 },
    look: { c1: '#9c5a3a', c2: '#f3c79b', c3: '#ff7a2a', hr: 19, bw: 30, bh: 18, ears: 'none', tail: 'none', shell: true },
    desc: 'A slow tortoise with a shell like a warm clay oven.' },
  magmashell: { name: 'Magmashell', element: 'fire', rarity: 'rare', stage: 2, base: [86, 64, 92, 34], passive: 'thick_hide', xpYield: 130, catchable: false,
    learnset: [['tackle', 1], ['cinder_flick', 1], ['magma_shell', 6], ['pebble_toss', 9], ['ember_spin', 13], ['quake_stomp', 22], ['blaze_rush', 28]],
    look: { c1: '#7c3a26', c2: '#f0b07a', c3: '#ff5a1a', hr: 20, bw: 36, bh: 23, ears: 'none', tail: 'none', shell: true, crest: 'spike', sz: 1.12 },
    desc: 'Lava glows through cracks in its shell when it is angry.' },

  // ---------- Water ----------
  brookit: { name: 'Brookit', element: 'water', rarity: 'uncommon', stage: 1, base: [52, 46, 54, 50], passive: 'tidecall', xpYield: 55, catchable: true,
    learnset: [['tackle', 1], ['splash_shot', 1], ['bubble_guard', 6], ['tide_lash', 9], ['frost_bite', 16], ['riptide', 24]],
    evolvesTo: { species: 'torrenox', level: 14 },
    look: { c1: '#3d8fe0', c2: '#d6f0ff', c3: '#7cc6ff', hr: 22, bw: 27, bh: 19, ears: 'round', tail: 'fin' },
    desc: 'A playful otter pup that cannot pass a puddle without diving in.' },
  torrenox: { name: 'Torrenox', element: 'water', rarity: 'rare', stage: 2, base: [72, 66, 74, 62], passive: 'tidecall', xpYield: 120, catchable: false,
    learnset: [['tackle', 1], ['splash_shot', 1], ['bubble_guard', 6], ['tide_lash', 9], ['frost_bite', 16], ['riptide', 24]],
    evolvesTo: { species: 'abyssurge', level: 30 },
    look: { c1: '#2a6fc4', c2: '#cdeaff', c3: '#8fd6ff', hr: 23, bw: 33, bh: 25, ears: 'fin', tail: 'fin', crest: 'horn', sz: 1.1 },
    desc: 'Its horn can split a waterfall in two.' },
  abyssurge: { name: 'Abyssurge', element: 'water', rarity: 'epic', stage: 3, base: [96, 86, 92, 72], passive: 'second_wind', xpYield: 200, catchable: false,
    learnset: [['tackle', 1], ['splash_shot', 1], ['bubble_guard', 6], ['tide_lash', 9], ['frost_bite', 16], ['riptide', 24]],
    look: { c1: '#1b4f9a', c2: '#b9e0ff', c3: '#5fd0ff', hr: 23, bw: 37, bh: 28, ears: 'fin', tail: 'fin', crest: 'crown', mark: 'star', sz: 1.2 },
    desc: 'Said to rest at the bottom of the deepest lakes.' },
  puddlop: { name: 'Puddlop', element: 'water', rarity: 'common', stage: 1, base: [58, 44, 48, 46], passive: 'photosynth', xpYield: 45, catchable: true,
    learnset: [['tackle', 1], ['splash_shot', 1], ['rest_up', 5], ['tide_lash', 11]],
    evolvesTo: { species: 'bogroar', level: 18 },
    look: { c1: '#4fc2b2', c2: '#e4fff8', c3: '#2f9a8c', hr: 24, bw: 28, bh: 18, ears: 'none', tail: 'none', mark: 'spot' },
    desc: 'Sings at dawn from the edge of ponds.' },
  bogroar: { name: 'Bogroar', element: 'water', rarity: 'uncommon', stage: 2, base: [84, 62, 66, 48], passive: 'photosynth', xpYield: 100, catchable: false,
    learnset: [['tackle', 1], ['splash_shot', 1], ['rest_up', 5], ['tide_lash', 11], ['toxic_spore', 18], ['riptide', 24]],
    look: { c1: '#3a9a7c', c2: '#d8f5e0', c3: '#6a5a2c', hr: 25, bw: 35, bh: 23, ears: 'none', tail: 'none', mark: 'spot', crest: 'spike', sz: 1.1 },
    desc: 'Its croak can be heard three valleys away.' },
  shellnook: { name: 'Shellnook', element: 'water', rarity: 'uncommon', stage: 1, base: [50, 58, 70, 40], passive: 'stoneskin', xpYield: 60, catchable: true,
    learnset: [['tackle', 1], ['splash_shot', 1], ['hunker', 5], ['frost_bite', 10], ['rock_slam', 15]],
    look: { c1: '#e0705a', c2: '#ffe2d6', c3: '#b04a38', hr: 18, bw: 30, bh: 17, ears: 'antenna', tail: 'none', shell: true },
    desc: 'A hermit crab that swaps shells with travellers for luck.' },

  // ---------- Nature ----------
  sproutle: { name: 'Sproutle', element: 'nature', rarity: 'uncommon', stage: 1, base: [50, 49, 52, 52], passive: 'overgrowth', xpYield: 55, catchable: true,
    learnset: [['tackle', 1], ['seed_pelt', 1], ['bloom_heal', 6], ['vine_whip', 9], ['sleep_pollen', 16], ['petal_storm', 24]],
    evolvesTo: { species: 'thornmane', level: 14 },
    look: { c1: '#6cc05a', c2: '#eaf8cf', c3: '#3f9a3c', hr: 23, bw: 25, bh: 19, ears: 'leaf', tail: 'leaf' },
    desc: 'Sunbathes for hours and smells faintly of mint.' },
  thornmane: { name: 'Thornmane', element: 'nature', rarity: 'rare', stage: 2, base: [70, 70, 70, 66], passive: 'overgrowth', xpYield: 120, catchable: false,
    learnset: [['tackle', 1], ['seed_pelt', 1], ['bloom_heal', 6], ['vine_whip', 9], ['sleep_pollen', 16], ['petal_storm', 24]],
    evolvesTo: { species: 'elderbloom', level: 30 },
    look: { c1: '#4fa344', c2: '#e3f5c4', c3: '#e2557a', hr: 23, bw: 32, bh: 25, ears: 'leaf', tail: 'leaf', crest: 'petal', mark: 'spot', sz: 1.1 },
    desc: 'Flowers open along its back after a good meal.' },
  elderbloom: { name: 'Elderbloom', element: 'nature', rarity: 'epic', stage: 3, base: [94, 82, 90, 76], passive: 'radiance', xpYield: 200, catchable: false,
    learnset: [['tackle', 1], ['seed_pelt', 1], ['bloom_heal', 6], ['vine_whip', 9], ['sleep_pollen', 16], ['petal_storm', 24]],
    look: { c1: '#3b8a3a', c2: '#e6f7c8', c3: '#ff8fb1', hr: 24, bw: 36, bh: 28, ears: 'leaf', tail: 'leaf', crest: 'petal', mane: true, mark: 'spot', sz: 1.2 },
    desc: 'A walking grove. Birds nest in its mane.' },
  fernfawn: { name: 'Fernfawn', element: 'nature', rarity: 'uncommon', stage: 1, base: [54, 62, 50, 68], passive: 'quick_feet', xpYield: 65, catchable: true,
    learnset: [['tackle', 1], ['seed_pelt', 1], ['pebble_toss', 5], ['vine_whip', 9], ['toxic_spore', 13]],
    evolvesTo: { species: 'grovestag', level: 22 },
    look: { c1: '#c9a46a', c2: '#f6e9cd', c3: '#5aa84a', hr: 21, bw: 24, bh: 20, ears: 'leaf', tail: 'none', crest: 'horn', mark: 'spot' },
    desc: 'Shy and quick; its antlers sprout new leaves each spring.' },
  grovestag: { name: 'Grovestag', element: 'nature', rarity: 'rare', stage: 2, base: [76, 84, 68, 82], passive: 'predator', xpYield: 135, catchable: false,
    learnset: [['tackle', 1], ['seed_pelt', 1], ['pebble_toss', 5], ['vine_whip', 9], ['toxic_spore', 13], ['rock_slam', 22], ['petal_storm', 28]],
    look: { c1: '#a8844a', c2: '#f2dfb8', c3: '#3f8f3a', hr: 22, bw: 31, bh: 25, ears: 'leaf', tail: 'none', crest: 'crown', mark: 'spot', sz: 1.12 },
    desc: 'Guardian of forest paths. It bows to polite travellers.' },
  mossbun: { name: 'Mossbun', element: 'nature', rarity: 'common', stage: 1, base: [52, 40, 46, 58], passive: 'photosynth', xpYield: 40, catchable: true,
    learnset: [['tackle', 1], ['seed_pelt', 1], ['sleep_pollen', 6], ['bloom_heal', 10]],
    look: { c1: '#8fbf6a', c2: '#f1f8e0', c3: '#5f8f3a', hr: 22, bw: 23, bh: 17, ears: 'leaf', tail: 'curl' },
    desc: 'A rabbit with soft moss for fur. Naps in sunbeams.' },

  // ---------- Lightning ----------
  zapkin: { name: 'Zapkin', element: 'lightning', rarity: 'common', stage: 1, base: [40, 52, 36, 74], passive: 'static_skin', xpYield: 50, catchable: true,
    learnset: [['tackle', 1], ['static_nip', 1], ['splash_shot', 5], ['arc_bolt', 9], ['overcharge', 13], ['thunder_fang', 20]],
    evolvesTo: { species: 'voltusk', level: 16 },
    look: { c1: '#f6cd3b', c2: '#fff5cc', c3: '#3a3328', hr: 21, bw: 22, bh: 17, ears: 'point', tail: 'bolt', mark: 'tip' },
    desc: 'Its fur crackles. Petting it is a gamble.' },
  voltusk: { name: 'Voltusk', element: 'lightning', rarity: 'uncommon', stage: 2, base: [60, 76, 54, 94], passive: 'storm_heart', xpYield: 115, catchable: false,
    learnset: [['tackle', 1], ['static_nip', 1], ['splash_shot', 5], ['arc_bolt', 9], ['overcharge', 13], ['thunder_fang', 20], ['chain_spark', 24]],
    look: { c1: '#f0b81c', c2: '#fff0b8', c3: '#3a3328', hr: 22, bw: 30, bh: 22, ears: 'point', tail: 'bolt', crest: 'horn', mark: 'stripe', aura: 'storm', sz: 1.12 },
    desc: 'Charges up by running laps around thunderclouds.' },
  mothwisp: { name: 'Mothwisp', element: 'lightning', rarity: 'uncommon', stage: 1, base: [48, 60, 44, 80], passive: 'quick_feet', xpYield: 70, catchable: true,
    learnset: [['tackle', 1], ['static_nip', 1], ['seed_pelt', 5], ['arc_bolt', 9], ['sleep_pollen', 13]],
    evolvesTo: { species: 'stormoth', level: 22 },
    look: { c1: '#efe6ff', c2: '#ffffff', c3: '#b48cf0', hr: 20, bw: 18, bh: 18, ears: 'antenna', tail: 'none', wings: 'moth' },
    desc: 'Drawn to lanterns, and lanterns flicker when it is near.' },
  stormoth: { name: 'Stormoth', element: 'lightning', rarity: 'rare', stage: 2, base: [66, 82, 60, 98], passive: 'storm_heart', xpYield: 140, catchable: false,
    learnset: [['tackle', 1], ['static_nip', 1], ['seed_pelt', 5], ['arc_bolt', 9], ['sleep_pollen', 13], ['chain_spark', 22], ['thunder_fang', 28]],
    look: { c1: '#e3d6ff', c2: '#ffffff', c3: '#7a5ad8', hr: 20, bw: 22, bh: 21, ears: 'antenna', tail: 'none', wings: 'moth', aura: 'storm', mark: 'star', sz: 1.12 },
    desc: 'Its wingbeats sound like distant thunder.' },
  sparkeel: { name: 'Sparkeel', element: 'lightning', rarity: 'rare', stage: 1, base: [58, 74, 50, 86], passive: 'keen_eye', xpYield: 95, catchable: true,
    learnset: [['tackle', 1], ['static_nip', 1], ['splash_shot', 4], ['arc_bolt', 8], ['thunder_fang', 16], ['chain_spark', 22]],
    look: { c1: '#3a4a8a', c2: '#ffe96b', c3: '#ffd23a', hr: 20, bw: 32, bh: 14, ears: 'fin', tail: 'bolt', mark: 'stripe' },
    desc: 'Glides through rivers lighting the stones below.' },

  // ---------- Earth ----------
  pebbun: { name: 'Pebbun', element: 'earth', rarity: 'common', stage: 1, base: [55, 48, 66, 34], passive: 'stoneskin', xpYield: 50, catchable: true,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['rest_up', 5], ['rock_slam', 9], ['stone_skin', 13], ['quake_stomp', 20]],
    evolvesTo: { species: 'bouldrake', level: 16 },
    look: { c1: '#8e8a9c', c2: '#dcd8e3', c3: '#6d6a7a', hr: 22, bw: 28, bh: 21, ears: 'round', tail: 'rock' },
    desc: 'Rolls downhill for fun, then sulks at the bottom.' },
  bouldrake: { name: 'Bouldrake', element: 'earth', rarity: 'uncommon', stage: 2, base: [78, 70, 92, 40], passive: 'bedrock', xpYield: 118, catchable: false,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['rest_up', 5], ['rock_slam', 9], ['stone_skin', 13], ['quake_stomp', 20]],
    evolvesTo: { species: 'terraclast', level: 32 },
    look: { c1: '#77738a', c2: '#cfcad8', c3: '#4f4b5e', hr: 22, bw: 36, bh: 27, ears: 'horn', tail: 'rock', crest: 'spike', sz: 1.12 },
    desc: 'A small mountain that decided to go for a walk.' },
  terraclast: { name: 'Terraclast', element: 'earth', rarity: 'epic', stage: 3, base: [104, 92, 112, 44], passive: 'thick_hide', xpYield: 210, catchable: false,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['rest_up', 5], ['rock_slam', 9], ['stone_skin', 13], ['quake_stomp', 20], ['sand_veil', 32]],
    look: { c1: '#5e5a70', c2: '#c4bfd0', c3: '#e0a640', hr: 22, bw: 40, bh: 30, ears: 'horn', tail: 'rock', crest: 'crown', mark: 'stripe', sz: 1.22 },
    desc: 'Gemstones grow along its spine over centuries.' },
  gritmole: { name: 'Gritmole', element: 'earth', rarity: 'common', stage: 1, base: [58, 64, 58, 44], passive: 'predator', xpYield: 60, catchable: true,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['cinder_flick', 5], ['sand_veil', 8], ['rock_slam', 12]],
    evolvesTo: { species: 'burrowk', level: 20 },
    look: { c1: '#a8743f', c2: '#eacda4', c3: '#5c3a1c', hr: 21, bw: 28, bh: 20, ears: 'round', tail: 'none', mark: 'stripe' },
    desc: 'Digs tunnels that farmers find very annoying.' },
  burrowk: { name: 'Burrowk', element: 'earth', rarity: 'uncommon', stage: 2, base: [80, 86, 76, 50], passive: 'predator', xpYield: 125, catchable: false,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['cinder_flick', 5], ['sand_veil', 8], ['rock_slam', 12], ['quake_stomp', 20], ['night_bite', 26]],
    look: { c1: '#8a5a2c', c2: '#e2bf8e', c3: '#3a2410', hr: 22, bw: 34, bh: 25, ears: 'round', tail: 'none', mark: 'stripe', crest: 'spike', sz: 1.12 },
    desc: 'Its claws can dig through bedrock in a single night.' },

  // ---------- Wind ----------
  gustling: { name: 'Gustling', element: 'wind', rarity: 'common', stage: 1, base: [44, 52, 40, 72], passive: 'galeborn', xpYield: 50, catchable: true,
    learnset: [['tackle', 1], ['gust', 1], ['razor_wing', 7], ['tailwind', 11], ['sky_dive', 18]],
    evolvesTo: { species: 'galehawk', level: 16 },
    look: { c1: '#7fd0c0', c2: '#f2fffb', c3: '#3f9e8c', hr: 20, bw: 20, bh: 17, ears: 'none', tail: 'feather', wings: 'bird', beak: true },
    desc: 'A chick that rides warm updrafts before it can fly.' },
  galehawk: { name: 'Galehawk', element: 'wind', rarity: 'uncommon', stage: 2, base: [62, 76, 56, 96], passive: 'keen_eye', xpYield: 115, catchable: false,
    learnset: [['tackle', 1], ['gust', 1], ['razor_wing', 7], ['tailwind', 11], ['sky_dive', 18], ['cyclone', 24]],
    evolvesTo: { species: 'tempestral', level: 32 },
    look: { c1: '#4fb6a6', c2: '#eafff8', c3: '#2f7c70', hr: 21, bw: 26, bh: 21, ears: 'none', tail: 'feather', wings: 'bird', beak: true, crest: 'plume', sz: 1.1 },
    desc: 'Can spot a seed from the clouds.' },
  tempestral: { name: 'Tempestral', element: 'wind', rarity: 'epic', stage: 3, base: [80, 96, 70, 116], passive: 'galeborn', xpYield: 205, catchable: false,
    learnset: [['tackle', 1], ['gust', 1], ['razor_wing', 7], ['tailwind', 11], ['sky_dive', 18], ['cyclone', 24]],
    look: { c1: '#2f8f9e', c2: '#e2fbff', c3: '#d8f4ff', hr: 22, bw: 30, bh: 24, ears: 'none', tail: 'feather', wings: 'bird', beak: true, crest: 'plume', aura: 'storm', sz: 1.22 },
    desc: 'Storms follow it like loyal hounds.' },
  puffnip: { name: 'Puffnip', element: 'wind', rarity: 'common', stage: 1, base: [56, 40, 54, 50], passive: 'thick_hide', xpYield: 45, catchable: true,
    learnset: [['tackle', 1], ['gust', 1], ['hunker', 5], ['tailwind', 10], ['cyclone', 16]],
    evolvesTo: { species: 'nimbram', level: 18 },
    look: { c1: '#f4f6ff', c2: '#ffffff', c3: '#8a8fb0', hr: 20, bw: 29, bh: 22, ears: 'horn', tail: 'none', mark: 'spot' },
    desc: 'A lamb made of cloud. It drifts off in strong breezes.' },
  nimbram: { name: 'Nimbram', element: 'wind', rarity: 'uncommon', stage: 2, base: [80, 62, 78, 58], passive: 'thick_hide', xpYield: 105, catchable: false,
    learnset: [['tackle', 1], ['gust', 1], ['hunker', 5], ['tailwind', 10], ['cyclone', 16], ['arc_bolt', 22]],
    look: { c1: '#dfe3f5', c2: '#ffffff', c3: '#5a5f86', hr: 21, bw: 35, bh: 26, ears: 'horn', tail: 'none', mark: 'spot', aura: 'storm', sz: 1.12 },
    desc: 'A ram of thunderhead wool; its horns spark in rain.' },

  // ---------- Light ----------
  glimmit: { name: 'Glimmit', element: 'light', rarity: 'rare', stage: 1, base: [46, 50, 48, 66], passive: 'lumen', xpYield: 80, catchable: true,
    learnset: [['tackle', 1], ['glint', 1], ['halo', 6], ['sun_lance', 10], ['sanctuary', 18]],
    evolvesTo: { species: 'lumora', level: 24 },
    look: { c1: '#fff3c4', c2: '#ffffff', c3: '#ffd35a', hr: 21, bw: 18, bh: 16, ears: 'point', tail: 'wisp', wings: 'moth', crest: 'halo' },
    desc: 'A sprite of morning light. It giggles like wind chimes.' },
  lumora: { name: 'Lumora', element: 'light', rarity: 'epic', stage: 2, base: [72, 78, 70, 88], passive: 'radiance', xpYield: 170, catchable: false,
    learnset: [['tackle', 1], ['glint', 1], ['halo', 6], ['sun_lance', 10], ['sanctuary', 18], ['radiant_roar', 28]],
    look: { c1: '#fff0b0', c2: '#ffffff', c3: '#f0b82a', hr: 22, bw: 24, bh: 21, ears: 'point', tail: 'wisp', wings: 'moth', crest: 'halo', aura: 'light', mark: 'star', sz: 1.15 },
    desc: 'Lost travellers follow its glow home.' },
  halofox: { name: 'Halofox', element: 'light', rarity: 'rare', stage: 1, base: [58, 70, 52, 78], passive: 'keen_eye', xpYield: 90, catchable: true,
    learnset: [['tackle', 1], ['glint', 1], ['sun_lance', 8], ['halo', 12], ['radiant_roar', 20]],
    look: { c1: '#fff7e6', c2: '#ffffff', c3: '#f0c040', hr: 21, bw: 25, bh: 18, ears: 'point', tail: 'wisp', crest: 'halo', mark: 'tip' },
    desc: 'Appears at dusk on hilltops, then is gone.' },

  // ---------- Dark ----------
  shadepup: { name: 'Shadepup', element: 'dark', rarity: 'uncommon', stage: 1, base: [50, 58, 44, 64], passive: 'umbral', xpYield: 60, catchable: true,
    learnset: [['tackle', 1], ['shadow_claw', 1], ['hex_mark', 7], ['night_bite', 11], ['dread_wail', 18]],
    evolvesTo: { species: 'duskhound', level: 18 },
    look: { c1: '#4a4466', c2: '#a9a2c8', c3: '#2a2440', hr: 22, bw: 26, bh: 19, ears: 'point', tail: 'wisp', mark: 'tip' },
    desc: 'Follows people home at night, then sleeps on their doorstep.' },
  duskhound: { name: 'Duskhound', element: 'dark', rarity: 'rare', stage: 2, base: [70, 82, 60, 84], passive: 'predator', xpYield: 125, catchable: false,
    learnset: [['tackle', 1], ['shadow_claw', 1], ['hex_mark', 7], ['night_bite', 11], ['dread_wail', 18], ['lullaby', 24]],
    evolvesTo: { species: 'nocturgeist', level: 32 },
    look: { c1: '#3a3354', c2: '#9a92bc', c3: '#d84a6a', hr: 22, bw: 31, bh: 24, ears: 'point', tail: 'wisp', mane: true, mark: 'stripe', sz: 1.1 },
    desc: 'Its eyes glow red when it catches a scent.' },
  nocturgeist: { name: 'Nocturgeist', element: 'dark', rarity: 'epic', stage: 3, base: [86, 102, 72, 98], passive: 'umbral', xpYield: 210, catchable: false,
    learnset: [['tackle', 1], ['shadow_claw', 1], ['hex_mark', 7], ['night_bite', 11], ['dread_wail', 18], ['lullaby', 24]],
    look: { c1: '#2a2440', c2: '#8f86b6', c3: '#e05a7a', hr: 23, bw: 34, bh: 27, ears: 'point', tail: 'wisp', mane: true, wings: 'bat', aura: 'dark', crest: 'horn', sz: 1.2 },
    desc: 'A legend told to keep children in after dark.' },
  gloomcap: { name: 'Gloomcap', element: 'dark', rarity: 'common', stage: 1, base: [60, 46, 56, 36], passive: 'photosynth', xpYield: 50, catchable: true,
    learnset: [['tackle', 1], ['shadow_claw', 1], ['toxic_spore', 5], ['lullaby', 10], ['hex_mark', 15]],
    look: { c1: '#6a4a8a', c2: '#efe4ff', c3: '#c8a8f0', hr: 24, bw: 22, bh: 16, ears: 'none', tail: 'none', crest: 'spike', mark: 'spot' },
    desc: 'A mushroom that glows purple and puts pests to sleep.' },

  // ---------- Saltwind Coast (found only on the coast) ----------
  seapup: { name: 'Seapup', element: 'water', rarity: 'common', stage: 1, base: [56, 50, 50, 52], passive: 'thick_hide', xpYield: 58, catchable: true,
    learnset: [['tackle', 1], ['splash_shot', 1], ['hunker', 6], ['brine_spray', 12], ['frost_bite', 16], ['tide_lash', 22]],
    evolvesTo: { species: 'brinewolf', level: 22 },
    look: { c1: '#8fa6b8', c2: '#eef4f8', c3: '#5a7388', hr: 22, bw: 26, bh: 20, ears: 'round', tail: 'fin', mark: 'spot' },
    desc: 'A round-eyed pup that sunbathes on harbor rocks and barks at gulls.' },
  brinewolf: { name: 'Brinewolf', element: 'water', rarity: 'uncommon', stage: 2, base: [80, 78, 70, 74], passive: 'tidecall', xpYield: 130, catchable: false,
    learnset: [['tackle', 1], ['splash_shot', 1], ['brine_spray', 1], ['frost_bite', 16], ['tide_lash', 22], ['riptide', 28]],
    look: { c1: '#3f6a8a', c2: '#dfeaf2', c3: '#2a4a64', hr: 22, bw: 32, bh: 22, ears: 'point', tail: 'fin', mane: true, mark: 'stripe', sz: 1.1 },
    desc: 'Runs the surf in packs. Its howl can be heard over a storm.' },
  skerrow: { name: 'Skerrow', element: 'wind', rarity: 'common', stage: 1, base: [42, 54, 38, 76], passive: 'quick_feet', xpYield: 52, catchable: true,
    learnset: [['tackle', 1], ['gust', 1], ['brine_spray', 9], ['razor_wing', 13], ['sky_dive', 20]],
    evolvesTo: { species: 'squallbeak', level: 20 },
    look: { c1: '#f2f4f6', c2: '#ffffff', c3: '#f2a33a', hr: 19, bw: 20, bh: 17, ears: 'none', tail: 'feather', wings: 'bird', beak: true, mark: 'tip' },
    desc: 'A cheeky gull that steals snacks right out of tamers\' bags.' },
  squallbeak: { name: 'Squallbeak', element: 'wind', rarity: 'uncommon', stage: 2, base: [62, 80, 54, 100], passive: 'galeborn', xpYield: 120, catchable: false,
    learnset: [['gust', 1], ['razor_wing', 1], ['tailwind', 20], ['sky_dive', 20], ['cyclone', 26]],
    look: { c1: '#d8dee6', c2: '#ffffff', c3: '#3a4a64', hr: 20, bw: 24, bh: 19, ears: 'none', tail: 'feather', wings: 'bird', beak: true, crest: 'plume', aura: 'storm', sz: 1.1 },
    desc: 'Rides the leading edge of every squall, screaming with joy.' },
  jellume: { name: 'Jellume', element: 'lightning', rarity: 'uncommon', stage: 1, base: [52, 60, 46, 62], passive: 'static_skin', xpYield: 70, catchable: true,
    learnset: [['static_nip', 1], ['splash_shot', 1], ['jelly_sting', 10], ['arc_bolt', 15], ['overcharge', 19], ['chain_spark', 24]],
    evolvesTo: { species: 'stormedusa', level: 26 },
    look: { c1: '#c9a6f0', c2: '#f6ecff', c3: '#ffe96b', hr: 24, bw: 18, bh: 14, ears: 'antenna', tail: 'wisp', mark: 'spot' },
    desc: 'Drifts in the tidepools glowing softly. Don\'t step on it.' },
  stormedusa: { name: 'Stormedusa', element: 'lightning', rarity: 'rare', stage: 2, base: [72, 86, 64, 84], passive: 'storm_heart', xpYield: 150, catchable: false,
    learnset: [['static_nip', 1], ['jelly_sting', 1], ['arc_bolt', 1], ['chain_spark', 24], ['thunder_fang', 26], ['soothing_rain', 30]],
    look: { c1: '#8a5ad8', c2: '#efe2ff', c3: '#ffe96b', hr: 26, bw: 22, bh: 16, ears: 'antenna', tail: 'wisp', crest: 'crown', aura: 'storm', sz: 1.15 },
    desc: 'A crowned jellyfish that calls lightning down into the sea.' },
  coralisk: { name: 'Coralisk', element: 'earth', rarity: 'rare', stage: 1, base: [66, 72, 84, 44], passive: 'stoneskin', xpYield: 110, catchable: true,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['stone_skin', 8], ['coral_spike', 13], ['rock_slam', 18], ['quake_stomp', 25]],
    look: { c1: '#f07a6a', c2: '#ffe0d6', c3: '#ffb84a', hr: 19, bw: 30, bh: 18, ears: 'horn', tail: 'rock', crest: 'spike', shell: true },
    desc: 'A lizard that grows a reef on its back. Very proud of it.' },
  tidewyrm: { name: 'Tidewyrm', element: 'water', rarity: 'epic', stage: 1, base: [112, 96, 82, 78], passive: 'tidecall', xpYield: 320, catchable: true,
    learnset: [['tackle', 1], ['tide_lash', 1], ['maelstrom', 1], ['jelly_sting', 1], ['bubble_guard', 1], ['riptide', 30]],
    look: { c1: '#1f6a8a', c2: '#bfeaf0', c3: '#ffd23a', hr: 21, bw: 34, bh: 20, ears: 'fin', tail: 'fin', crest: 'spike', aura: 'storm', coil: true, sz: 1.25 },
    desc: 'A sea serpent that sleeps beneath the Saltwind reef. Storms follow it.' },

  // ---------- Cinder Crags (volcanic / highland natives) ----------
  ashhound: { name: 'Ashhound', element: 'fire', rarity: 'uncommon', stage: 1, base: [60, 74, 52, 76], passive: 'kindling', xpYield: 105, catchable: true,
    learnset: [['tackle', 1], ['cinder_flick', 1], ['ember_spin', 10], ['kindle', 16], ['heat_wave', 22], ['blaze_rush', 28]],
    look: { c1: '#5a3228', c2: '#f2b88a', c3: '#ff6a22', hr: 22, bw: 28, bh: 21, ears: 'point', tail: 'flame', mane: true, mark: 'stripe' },
    desc: 'Runs along basalt ridges; embers trail from its paws.' },
  craghorn: { name: 'Craghorn', element: 'earth', rarity: 'rare', stage: 1, base: [78, 72, 90, 42], passive: 'bedrock', xpYield: 135, catchable: true,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['stone_skin', 10], ['rock_slam', 16], ['quake_stomp', 24], ['coral_spike', 30]],
    look: { c1: '#6e655c', c2: '#d8cbb8', c3: '#e89a3c', hr: 21, bw: 33, bh: 24, ears: 'horn', tail: 'rock', crest: 'horn', shell: true },
    desc: 'Rams boulders for sport; volcanic ore lines its horns.' },
  scorchwing: { name: 'Scorchwing', element: 'wind', rarity: 'uncommon', stage: 1, base: [56, 70, 50, 86], passive: 'galeborn', xpYield: 110, catchable: true,
    learnset: [['gust', 1], ['cinder_flick', 1], ['razor_wing', 12], ['tailwind', 18], ['cyclone', 24], ['sky_dive', 30]],
    look: { c1: '#c85a3a', c2: '#ffe4c4', c3: '#ffaa44', hr: 20, bw: 24, bh: 18, ears: 'none', tail: 'feather', wings: 'bird', beak: true, crest: 'plume' },
    desc: 'Rides thermal updrafts above glowing calderas.' },

  // ---------- Stormspire Plateau (highland natives) ----------
  voltlynx: { name: 'Voltlynx', element: 'lightning', rarity: 'rare', stage: 1, base: [64, 84, 54, 96], passive: 'storm_heart', xpYield: 155, catchable: true,
    learnset: [['static_nip', 1], ['arc_bolt', 1], ['overcharge', 14], ['chain_spark', 22], ['thunder_fang', 28], ['sky_dive', 34]],
    look: { c1: '#d8a62a', c2: '#fff6d6', c3: '#3a4a6e', hr: 22, bw: 29, bh: 21, ears: 'point', tail: 'bolt', crest: 'plume', mark: 'stripe', aura: 'storm' },
    desc: 'Leaps between thunderhead crags faster than the eye can follow.' },
  cloudhart: { name: 'Cloudhart', element: 'wind', rarity: 'rare', stage: 1, base: [74, 72, 68, 86], passive: 'keen_eye', xpYield: 160, catchable: true,
    learnset: [['gust', 1], ['razor_wing', 1], ['tailwind', 14], ['halo', 22], ['cyclone', 28], ['sky_dive', 34]],
    look: { c1: '#e4eef8', c2: '#ffffff', c3: '#6aaad8', hr: 22, bw: 28, bh: 22, ears: 'point', tail: 'feather', crest: 'horn', mark: 'spot', aura: 'light' },
    desc: 'A silver stag that grazes on mist along the highest cliffs.' },
  zephyrine: { name: 'Zephyrine', element: 'light', rarity: 'epic', stage: 1, base: [76, 86, 72, 98], passive: 'lumen', xpYield: 210, catchable: true,
    learnset: [['glint', 1], ['gust', 1], ['sun_lance', 16], ['tailwind', 22], ['sanctuary', 28], ['radiant_roar', 36]],
    look: { c1: '#fff2cc', c2: '#ffffff', c3: '#7ad8e8', hr: 21, bw: 23, bh: 19, ears: 'fin', tail: 'feather', wings: 'bird', crest: 'halo', aura: 'light' },
    desc: 'A sky-spirit seen only when storms break into sunlight.' },

  // ---------- Astral Sanctum (twilight / endgame natives) ----------
  voidmoth: { name: 'Voidmoth', element: 'dark', rarity: 'rare', stage: 1, base: [68, 86, 62, 90], passive: 'umbral', xpYield: 185, catchable: true,
    learnset: [['shadow_claw', 1], ['hex_mark', 1], ['night_bite', 18], ['lullaby', 24], ['dread_wail', 32], ['sanctuary', 40]],
    look: { c1: '#2e2246', c2: '#c8b8f0', c3: '#9a5af0', hr: 21, bw: 20, bh: 19, ears: 'antenna', tail: 'none', wings: 'moth', aura: 'dark', mark: 'star' },
    desc: 'Its wings hold tiny constellations that shimmer in the dark.' },
  starfin: { name: 'Starfin', element: 'water', rarity: 'rare', stage: 1, base: [82, 76, 78, 82], passive: 'tidecall', xpYield: 185, catchable: true,
    learnset: [['splash_shot', 1], ['frost_bite', 1], ['tide_lash', 16], ['soothing_rain', 24], ['riptide', 32], ['maelstrom', 40]],
    look: { c1: '#244a7a', c2: '#d8f0ff', c3: '#ffd86a', hr: 22, bw: 29, bh: 20, ears: 'fin', tail: 'fin', crest: 'halo', mark: 'star', aura: 'light' },
    desc: 'Swims in starlit pools where sky and sea meet.' },
  duskmane: { name: 'Duskmane', element: 'dark', rarity: 'epic', stage: 1, base: [88, 98, 76, 94], passive: 'predator', xpYield: 240, catchable: true,
    learnset: [['shadow_claw', 1], ['night_bite', 1], ['dread_wail', 20], ['hex_mark', 26], ['lullaby', 34], ['radiant_roar', 42]],
    look: { c1: '#2a223a', c2: '#9a8cc8', c3: '#e86a8a', hr: 23, bw: 32, bh: 24, ears: 'point', tail: 'wisp', mane: true, crest: 'horn', aura: 'dark', mark: 'tip' },
    desc: 'A sentinel of the Astral Sanctum whose roar bends shadows.' },

  // ---------- Legendary & Mythical ----------
  // ---------- the southern frontiers ----------
  reedling: { name: 'Reedling', element: 'nature', rarity: 'common', stage: 1, base: [50, 46, 52, 48], passive: 'photosynth', xpYield: 48, catchable: true,
    learnset: [['tackle', 1], ['seed_pelt', 1], ['sleep_pollen', 7], ['vine_whip', 12], ['petal_storm', 18]],
    evolvesTo: { species: 'marshdrake', level: 18 },
    look: { c1: '#5a8a3a', c2: '#d8e8a0', c3: '#8ab84a', hr: 19, bw: 24, bh: 16, ears: 'leaf', tail: 'leaf', crest: 'petal' },
    desc: 'A little newt that hides among the reeds with only its leafy crest showing.' },
  marshdrake: { name: 'Marshdrake', element: 'nature', rarity: 'uncommon', stage: 2, base: [76, 66, 74, 58], passive: 'overgrowth', xpYield: 110, catchable: false,
    learnset: [['tackle', 1], ['seed_pelt', 1], ['sleep_pollen', 7], ['vine_whip', 12], ['petal_storm', 18], ['toxic_spore', 24], ['bloom_heal', 30]],
    look: { c1: '#3f6a2a', c2: '#c8d890', c3: '#6a9a3a', hr: 21, bw: 32, bh: 22, ears: 'leaf', tail: 'leaf', crest: 'spike', mark: 'spot', sz: 1.1 },
    desc: 'Lies in the Mistfen shallows for days, growing moss on its back.' },
  fogwhisp: { name: 'Fogwhisp', element: 'water', rarity: 'uncommon', stage: 1, base: [48, 54, 44, 66], passive: 'quick_feet', xpYield: 62, catchable: true,
    learnset: [['tackle', 1], ['splash_shot', 1], ['lullaby', 6], ['bubble_guard', 10], ['frost_bite', 15], ['soothing_rain', 22]],
    look: { c1: '#a8c8d8', c2: '#eef6fa', c3: '#7aa8c8', hr: 20, bw: 20, bh: 18, ears: 'none', tail: 'wisp', aura: 'light' },
    desc: 'A drifting puff of marsh mist. Travellers follow its glow and get pleasantly lost.' },
  barnaclaw: { name: 'Barnaclaw', element: 'water', rarity: 'uncommon', stage: 1, base: [56, 62, 72, 38], passive: 'stoneskin', xpYield: 75, catchable: true,
    learnset: [['tackle', 1], ['splash_shot', 1], ['stone_skin', 8], ['coral_spike', 13], ['tide_lash', 19]],
    evolvesTo: { species: 'wreckclaw', level: 26 },
    look: { c1: '#4a7a8a', c2: '#e8dcc0', c3: '#c8b080', hr: 18, bw: 28, bh: 16, ears: 'none', tail: 'none', shell: true, mark: 'spot' },
    desc: 'Wears a coat of barnacles it collects from shipwrecks, one by one.' },
  wreckclaw: { name: 'Wreckclaw', element: 'water', rarity: 'rare', stage: 2, base: [80, 86, 98, 42], passive: 'thick_hide', xpYield: 150, catchable: false,
    learnset: [['tackle', 1], ['splash_shot', 1], ['stone_skin', 8], ['coral_spike', 13], ['tide_lash', 19], ['rock_slam', 28], ['maelstrom', 36]],
    look: { c1: '#2f5a6a', c2: '#d8c8a0', c3: '#a88a50', hr: 20, bw: 36, bh: 20, ears: 'horn', tail: 'none', shell: true, crest: 'spike', sz: 1.2 },
    desc: 'Its claws are made from the anchor chains of ships it sank. Allegedly.' },
  kelpmare: { name: 'Kelpmare', element: 'water', rarity: 'rare', stage: 1, base: [66, 72, 60, 84], passive: 'tidecall', xpYield: 120, catchable: true,
    learnset: [['tackle', 1], ['splash_shot', 1], ['riptide', 9], ['tide_lash', 15], ['soothing_rain', 20], ['maelstrom', 30]],
    look: { c1: '#2a7a6a', c2: '#c8f0e0', c3: '#4ab08a', hr: 20, bw: 30, bh: 20, ears: 'fin', tail: 'fin', mane: true },
    desc: 'A sea-horse with a mane of kelp. It gallops across the reef at low tide.' },
  shardling: { name: 'Shardling', element: 'earth', rarity: 'uncommon', stage: 1, base: [58, 60, 78, 36], passive: 'stoneskin', xpYield: 95, catchable: true,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['stone_skin', 8], ['rock_slam', 15], ['quake_stomp', 22]],
    evolvesTo: { species: 'glasshulk', level: 32 },
    look: { c1: '#3e3450', c2: '#7a6a90', c3: '#c8a0ff', hr: 18, bw: 24, bh: 18, ears: 'none', tail: 'rock', crest: 'spike' },
    desc: 'Chips of volcanic glass that clattered together and decided to walk.' },
  glasshulk: { name: 'Glasshulk', element: 'earth', rarity: 'rare', stage: 2, base: [88, 84, 108, 38], passive: 'bedrock', xpYield: 170, catchable: false,
    learnset: [['tackle', 1], ['pebble_toss', 1], ['stone_skin', 8], ['rock_slam', 15], ['quake_stomp', 22], ['earthsplitter', 34], ['bulwark', 40]],
    look: { c1: '#2e2640', c2: '#6a5a84', c3: '#d8b0ff', hr: 20, bw: 36, bh: 26, ears: 'horn', tail: 'rock', crest: 'spike', mark: 'stripe', sz: 1.25 },
    desc: 'An obsidian giant. Sunlight through its body scatters into violet sparks.' },
  ashmoth: { name: 'Ashmoth', element: 'fire', rarity: 'uncommon', stage: 1, base: [52, 70, 48, 82], passive: 'kindling', xpYield: 100, catchable: true,
    learnset: [['tackle', 1], ['cinder_flick', 1], ['gust', 6], ['ember_spin', 12], ['heat_wave', 20], ['sky_dive', 28]],
    look: { c1: '#5a4a44', c2: '#e8b890', c3: '#ff7a2a', hr: 17, bw: 20, bh: 16, ears: 'antenna', tail: 'none', wings: 'moth', mark: 'spot' },
    desc: 'Its wings are dusted with warm ash. It is drawn to lava the way other moths love lamps.' },
  frostkit: { name: 'Frostkit', element: 'water', rarity: 'uncommon', stage: 1, base: [58, 70, 56, 80], passive: 'quick_feet', xpYield: 130, catchable: true,
    learnset: [['tackle', 1], ['frost_bite', 1], ['bubble_guard', 8], ['tide_lash', 16], ['riptide', 24]],
    evolvesTo: { species: 'glacivix', level: 40 },
    look: { c1: '#d8ecf8', c2: '#ffffff', c3: '#7ac8f0', hr: 21, bw: 24, bh: 17, ears: 'point', tail: 'curl', mark: 'tip' },
    desc: 'A snow-white fox kit. Its paw prints freeze into tiny ice flowers.' },
  glacivix: { name: 'Glacivix', element: 'water', rarity: 'rare', stage: 2, base: [78, 92, 72, 98], passive: 'keen_eye', xpYield: 210, catchable: false,
    learnset: [['tackle', 1], ['frost_bite', 1], ['bubble_guard', 8], ['tide_lash', 16], ['riptide', 24], ['maelstrom', 42], ['piercing_blow', 48]],
    look: { c1: '#c8e4f8', c2: '#ffffff', c3: '#4aa8e8', hr: 22, bw: 32, bh: 22, ears: 'point', tail: 'curl', crest: 'crown', mark: 'tip', mane: true, sz: 1.2 },
    desc: 'Where it walks, the air glitters with frost. Climbers call it the Scree Queen.' },
  hailhorn: { name: 'Hailhorn', element: 'wind', rarity: 'rare', stage: 1, base: [80, 78, 82, 70], passive: 'thick_hide', xpYield: 165, catchable: true,
    learnset: [['tackle', 1], ['gust', 1], ['hunker', 10], ['razor_wing', 18], ['whirlwind', 28], ['sky_dive', 36]],
    look: { c1: '#8a9aa8', c2: '#eef2f6', c3: '#5a6a7a', hr: 20, bw: 32, bh: 22, ears: 'horn', tail: 'feather', crest: 'horn', mane: true },
    desc: 'A shaggy mountain ram. Its horns ring like bells when hailstones hit them.' },
  petalwisp: { name: 'Petalwisp', element: 'light', rarity: 'rare', stage: 1, base: [70, 76, 68, 92], passive: 'radiance', xpYield: 200, catchable: true,
    learnset: [['tackle', 1], ['glint', 1], ['mend', 10], ['sun_lance', 24], ['sanctuary', 34], ['starfall', 44]],
    look: { c1: '#f8d8f0', c2: '#fff8fc', c3: '#f0a8d8', hr: 19, bw: 20, bh: 18, ears: 'leaf', tail: 'wisp', crest: 'petal', aura: 'light' },
    desc: 'A spirit that sleeps inside moonpetals. It only wakes when someone is lost.' },
  moonstag: { name: 'Moonstag', element: 'light', rarity: 'epic', stage: 1, base: [86, 94, 78, 96], passive: 'lumen', xpYield: 250, catchable: true,
    learnset: [['tackle', 1], ['glint', 1], ['ward_light', 12], ['sun_lance', 26], ['radiant_roar', 38], ['starfall', 48]],
    look: { c1: '#d8d8f0', c2: '#ffffff', c3: '#a8b8ff', hr: 21, bw: 32, bh: 24, ears: 'horn', tail: 'feather', crest: 'halo', mark: 'star', aura: 'light', sz: 1.2 },
    desc: 'A silver stag that walks the Moonpetal Gardens. Its antlers hold small pieces of the night sky.' },
  aurelion: { name: 'Aurelion', element: 'light', rarity: 'legendary', stage: 1, base: [120, 104, 96, 90], passive: 'radiance', xpYield: 400, catchable: true,
    learnset: [['tackle', 1], ['glint', 1], ['sun_lance', 1], ['halo', 1], ['radiant_roar', 1], ['sanctuary', 30]],
    look: { c1: '#ffe08a', c2: '#fffaf0', c3: '#ffb020', hr: 24, bw: 36, bh: 26, ears: 'round', tail: 'wisp', mane: true, crest: 'crown', aura: 'light', mark: 'star', sz: 1.25 },
    desc: 'A lion of living sunlight said to guard the Dusk Thicket.' },
  umbraxis: { name: 'Umbraxis', element: 'dark', rarity: 'legendary', stage: 1, base: [118, 110, 90, 92], passive: 'umbral', xpYield: 400, catchable: true,
    learnset: [['tackle', 1], ['shadow_claw', 1], ['night_bite', 1], ['dread_wail', 1], ['lullaby', 1], ['hex_mark', 30]],
    look: { c1: '#241c3a', c2: '#7a6aa8', c3: '#9a5af0', hr: 23, bw: 36, bh: 27, ears: 'horn', tail: 'wisp', wings: 'bat', crest: 'horn', aura: 'dark', mark: 'star', sz: 1.25 },
    desc: 'A dragon of the moonless sky, perched atop the Twilight Ruins.' },
  eonwhale: { name: 'Eonwhale', element: 'water', rarity: 'mythical', stage: 1, base: [140, 96, 110, 70], passive: 'second_wind', xpYield: 600, catchable: true,
    learnset: [['tackle', 1], ['splash_shot', 1], ['riptide', 1], ['soothing_rain', 1], ['frost_bite', 1], ['tide_lash', 1]],
    look: { c1: '#2a5aa8', c2: '#d8ecff', c3: '#9ad8ff', hr: 24, bw: 40, bh: 26, ears: 'fin', tail: 'fin', crest: 'halo', aura: 'light', mark: 'star', sz: 1.25 },
    desc: 'A sky-whale that swims through the starlit waters of the Astral Sanctum.' },
};

export const SPECIES: Record<string, Species> = Object.fromEntries(
  Object.entries(S).map(([id, r]) => [id, { ...r, id, base: { hp: r.base[0], atk: r.base[1], def: r.base[2], spd: r.base[3] } }]),
);
export const SPECIES_IDS = Object.keys(SPECIES);
export const STARTERS = ['cindrel', 'brookit', 'sproutle'] as const;

export function getSpecies(id: string): Species {
  const s = SPECIES[id];
  if (!s) throw new Error(`Unknown species ${id}`);
  return s;
}

/** Skills a creature of this species knows at this level (latest N by rarity slots). */
export function skillsAtLevel(speciesId: string, level: number, slots = 4): string[] {
  const sp = getSpecies(speciesId);
  const known: string[] = [];
  for (const [skill, lvl] of sp.learnset) if (lvl <= level && !known.includes(skill)) known.push(skill);
  return known.slice(-slots);
}
