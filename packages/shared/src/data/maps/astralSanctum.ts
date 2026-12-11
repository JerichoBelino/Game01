/**
 * Astral Sanctum: the fifth and final region (48×24), starlit ruins floating above a twilight sea.
 * Legend: T crystal/ancient tree, . starlit stone, , luminous causeway, = astral bridge, u twilight ruins (Lv 40-48),
 * a starlit shoals (Lv 45-54), w astral sea, B sanctum hall, H lunar spring, S sign, O waystone, R ancient pillar,
 * NPCs: E (Astral Oracle Sera), J (Archivist Joren), D (Eclipsed Rift), U (Umbraxis boss), e (Eonwhale boss).
 */
import type { MapDef } from './types.js';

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
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 23
];
const W = Math.max(...RAW.map((r) => r.length));
const tiles = RAW.map((r) => r.padEnd(W, 'T'));

export const ASTRAL_SANCTUM: MapDef = {
  id: 'astral_sanctum',
  name: 'Astral Sanctum',
  desc: 'Ancient starlit ruins where Light, Dark, and Mythical creatures gather.',
  minLevel: 38,
  tiles,
  width: W,
  height: tiles.length,
  spawn: { x: 14, y: 8 },
  solid: 'TwBSOEJDUeR',
  zones: {
    u: { id: 'twilight_ruins', name: 'Twilight Ruins', minLevel: 40, maxLevel: 48, rate: 0.14, maxGroup: 3,
      table: [['voidmoth', 4], ['shadepup', 3], ['gloomcap', 3], ['glimmit', 2], ['halofox', 2], ['duskmane', 2]] },
    a: { id: 'starlit_shoals', name: 'Starlit Shoals', minLevel: 45, maxLevel: 54, rate: 0.15, maxGroup: 3,
      table: [['starfin', 4], ['voidmoth', 3], ['duskmane', 2], ['zephyrine', 2], ['seapup', 2], ['jellume', 2], ['coralisk', 1]] },
  },
  npcs: [
    { id: 'rift_gate', char: 'D', name: 'Eclipsed Rift', role: 'dungeon', dungeonId: 'eclipsed_rift' },
    { id: 'sera', char: 'E', name: 'Astral Oracle Sera', role: 'evolution' },
    { id: 'joren', char: 'J', name: 'Archivist Joren', role: 'villager', shop: 'joren',
      lines: ['Archivist Joren: The Sanctum remembers every bond ever forged. Prepare well before confronting Umbraxis or Eonwhale.'] },
    { id: 'umbraxis', char: 'U', name: 'Umbraxis', role: 'boss', bossId: 'umbraxis' },
    { id: 'eonwhale', char: 'e', name: 'Eonwhale', role: 'boss', bossId: 'eonwhale' },
  ],
  signs: {
    '2,3': ['Starfall Landing. West gate returns to Stormspire Plateau.'],
    '21,2': ['East across the astral bridge: Starlit Shoals, Umbraxis (south-east), and Eonwhale (north-east).'],
  },
  areas: [
    { name: 'Starfall Landing', x0: 1, y0: 1, x1: 23, y1: 12 },
    { name: 'Twilight Ruins', x0: 0, y0: 13, x1: 26, y1: 23 },
    { name: 'Starlit Shoals', x0: 27, y0: 0, x1: 47, y1: 23 },
  ],
  warps: {
    '0,12': { map: 'storm_spire', x: 44, y: 6, facing: 'left', label: 'Stormspire Plateau' },
  },
  waystone: { x: 10, y: 7, name: 'Starfall Landing' },
  theme: 'sanctum',
};
