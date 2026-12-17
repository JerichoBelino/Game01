/**
 * Astral Sanctum: the fifth and final region (48×24), starlit ruins floating above a twilight sea.
 * Legend: T crystal/ancient tree, . starlit stone, , luminous causeway, = astral bridge, u twilight ruins (Lv 40-48),
 * a starlit shoals (Lv 45-54), w astral sea, B sanctum hall, H lunar spring, S sign, O waystone, R ancient pillar,
 * NPCs: E (Astral Oracle Sera), J (Archivist Joren), D (Eclipsed Rift), U (Umbraxis boss), e (Eonwhale boss).
 */
import type { MapDef } from './types.js';
import { expandRegion } from './expand.js';

const RAW = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 0
  'T...uuuuu......BB......R.....aaaaaa...ww...aaaaT', // 1
  'T...uuuuu......BB....S....,..aaaaaa...ww...aaaaT', // 2
  'T.S.uuuuu...,,,,J,,,,,,,,,...aaaaaa..www...aaaaT', // 3
  'T......,....,...........,............ww........T', // 4
  'T......,....,..H....E...,.....R......=....e....T', // 5 (e=42,5 Eonwhale)
  'T..uuu.,....,...........,....aaaaaa..ww........T', // 6
  'T..uuu.,..O.,...........,....aaaaaa..ww...aaaa.T', // 7
  'T..uuu.,,,,,,,,,,,,,,,,,=,,,,aaaaaa..ww...aaaa.T', // 8
  'T......,....,...........,............ww........T', // 9
  'T..BB..,....,.....R.....,....aaaaaa..www.......T', // 10
  'T..BB..,....,...........,,,,,,,,D,,,,..........T', // 11 (D=32,11 Eclipsed Rift)
  '.,,,,,,,....,........................,.........T', // 12 (0,12) -> storm_spire
  'T......,....,....uuuuuu..............,.........T', // 13
  'T..uuu.,.........uuuuuu.....aaaaaa...,....U....T', // 14 (U=42,14 Umbraxis)
  'T..uuu.,.........uuuuuu.....aaaaaa...,..,......T', // 15
  'T..uuu.,.............................,,,,......T', // 16
  'T......,....uuuuu.......R......................T', // 17
  'T...........uuuuu............aaaaaa............T', // 18
  'T..uuuuu.....................aaaaaa.......R....T', // 19
  'T..uuuuu....www................................T', // 20
  'T...........www......uuuuu..........aaaaaa.....T', // 21
  'T....................uuuuu..........aaaaaa.....T', // 22
  'TTTTTTTTTTTTTTTTTTTTTTTT.,.TTTTTTTTTTTTTTTTTTTTT', // 23
  'T........................,.....................T', // 24
  'T..cccccccccc..........S.,....ccccccccccc......T', // 25
  'T..cccccccccc...R........,....ccccccccccc..R...T', // 26
  'T..cccccccccc.........y..,....ccccccccccc......T', // 27
  'T..cccccccccc............,....ccccccccccc......T', // 28
  'T..cccccccccc............,.....................T', // 29
  'T...,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..T', // 30
  'T.................................l............T', // 31
  'T....cccccccccc.............ccccccccccc........T', // 32
  'T....cccccccccc...BB........ccccccccccc........T', // 33
  'T....cccccccccc...BB........ccccccccccc...R....T', // 34
  'T....cccccccccc.............ccccccccccc........T', // 35
  'T....cccccccccc.......R.....ccccccccccc........T', // 36
  'T..............................................T', // 37
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 38
];
const W = Math.max(...RAW.map((r) => r.length));
const tiles = RAW.map((r) => r.padEnd(W, 'T'));

const BASE: MapDef = {
  id: 'astral_sanctum',
  name: 'Astral Sanctum',
  desc: 'Ancient starlit ruins where Light, Dark, and Mythical creatures gather, expanding into the Celestial Conservatory and Starlight Terrace.',
  minLevel: 38,
  tiles,
  width: W,
  height: tiles.length,
  spawn: { x: 14, y: 8 },
  solid: 'TwBSOEJDUeRyl',
  zones: {
    u: { id: 'twilight_ruins', name: 'Twilight Ruins', minLevel: 40, maxLevel: 48, rate: 0.14, maxGroup: 3,
      table: [['voidmoth', 4], ['shadepup', 3], ['gloomcap', 3], ['glimmit', 2], ['halofox', 2], ['duskmane', 2]] },
    a: { id: 'starlit_shoals', name: 'Starlit Shoals', minLevel: 45, maxLevel: 54, rate: 0.15, maxGroup: 3,
      table: [['starfin', 4], ['voidmoth', 3], ['duskmane', 2], ['zephyrine', 2], ['seapup', 2], ['jellume', 2], ['coralisk', 1]] },
    c: { id: 'moonpetal', name: 'Moonpetal Gardens', minLevel: 48, maxLevel: 55, rate: 0.14, maxGroup: 3,
      table: [['petalwisp', 5], ['moonstag', 2], ['halofox', 2], ['glimmit', 2], ['zephyrine', 1], ['voidmoth', 2], ['duskmane', 1]] },
  },
  npcs: [
    { id: 'rift_gate', char: 'D', name: 'Eclipsed Rift', role: 'dungeon', dungeonId: 'eclipsed_rift' },
    { id: 'sera', char: 'E', name: 'Astral Oracle Sera', role: 'evolution' },
    { id: 'joren', char: 'J', name: 'Archivist Joren', role: 'villager', shop: 'joren',
      lines: ['Archivist Joren: The Sanctum remembers every bond ever forged. Prepare well before confronting Umbraxis or Eonwhale.'] },
    { id: 'umbraxis', char: 'U', name: 'Umbraxis', role: 'boss', bossId: 'umbraxis' },
    { id: 'eonwhale', char: 'e', name: 'Eonwhale', role: 'boss', bossId: 'eonwhale' },
    { id: 'elowen', char: 'y', name: 'Star-Gardener Elowen', role: 'villager',
      lines: ['Star-Gardener Elowen: Moonpetals only open when no one is looking. I\'ve never seen one bloom.', 'Star-Gardener Elowen: Light creatures sleep in the petals. Dark ones hunt them at dusk.'] },
    { id: 'quill', char: 'l', name: 'Comet Seer Quill', role: 'villager',
      lines: ['Comet Seer Quill: A comet passes over the Sanctum every hundred years. I intend to be here for the next one.', 'Comet Seer Quill: The stars say you will do great things. They say that to everyone, but still.'] },
  ],
  signs: {
    '2,3': ['Starfall Landing. West gate returns to Stormspire Plateau.'],
    '23,25': ['Moonpetal Gardens. Tread softly; the flowers are listening.'],
    '21,2': ['East across the astral bridge: Starlit Shoals, Umbraxis (south-east), and Eonwhale (north-east).'],
  },
  areas: [
    { name: 'Moonpetal Gardens', x0: 0, y0: 24, x1: 47, y1: 38 },
    { name: 'Starfall Landing', x0: 1, y0: 1, x1: 23, y1: 12 },
    { name: 'Twilight Ruins', x0: 0, y0: 13, x1: 26, y1: 23 },
    { name: 'Starlit Shoals', x0: 27, y0: 0, x1: 47, y1: 23 },
  ],
  warps: {
    '0,12': { map: 'storm_spire', x: 82, y: 6, facing: 'left', label: 'Stormspire Plateau' },
  },
  waystone: { x: 10, y: 7, name: 'Starfall Landing' },
  theme: 'sanctum',
};

export const ASTRAL_SANCTUM: MapDef = expandRegion(BASE, {
  width: 84,
  height: 66,
  border: 'T',
  ground: '.',
  liquid: 'w',
  zoneEast: 'a',
  zoneSouth: 'c',
  eastGateY: 18,
  southGateX: 24,
  buildings: [
    ['3', 59, 46], // Celestial Observatory
    ['4', 67, 46], // Nebula Beacon Spire
    ['5', 59, 53], // Starlit Pavilion
    ['6', 68, 53], // Astral Treasury Vault
    ['7', 53, 24], // Starlight Training Dojo
    ['1', 73, 14], // Astral Pilgrim Hall
    ['2', 28, 46], // Starforge Cloister
  ],
  npc: {
    id: 'lyris', char: 'v', name: 'Star-Weaver Lyris', role: 'villager', x: 63, y: 49,
    lines: [
      'Star-Weaver Lyris: The Celestial Conservatory preserves constellations older than the meadows below.',
      'Star-Weaver Lyris: Seek out the hidden Astral Chests and Starlight Shrines across the terrace to prepare for Eonwhale.',
    ],
  },
  chests: [[77, 9], [76, 33], [18, 59], [77, 59]],
  shrines: [[64, 15], [24, 55]],
  campfires: [[55, 19], [65, 51], [35, 51]],
  signs: [
    [52, 17, ['Celestial Conservatory. Ancient starlit bridges lead toward the Nebula Spire.']],
    [62, 48, ['Nebula Spire Plaza. Celestial Observatory west, Nebula Beacon east.']],
    [25, 44, ['Starlight Terrace. Moonstags and Petalwisps wander beneath the stars.']],
  ],
  areas: [
    { name: 'Celestial Conservatory', x0: 48, y0: 0, x1: 83, y1: 38 },
    { name: 'Nebula Spire', x0: 48, y0: 39, x1: 83, y1: 65 },
    { name: 'Starlight Terrace', x0: 0, y0: 39, x1: 47, y1: 65 },
  ],
  duel: { name: 'Astral Duel Dais', x0: 54, y0: 53, x1: 58, y1: 57 },
});
