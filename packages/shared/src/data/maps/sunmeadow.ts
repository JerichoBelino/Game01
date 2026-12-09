/**
 * Sunmeadow: the starting region.
 * Legend: T tree, . grass, , path, f flowers, g/h tall grass (encounters), G dark thicket grass (encounters),
 * w water, B cottage, H healing spring, S sign, O waystone, and NPC letters E (Evolution Master), N (Elder),
 * Q (Quartermaster), K (Smith Hale, forge), D (Mossy Hollow dungeon), W (Warden Ilex, boss), A (Aurelion, legendary boss).
 */
import type { MapDef } from './types.js';

const RAW = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'T..f....BB....gggggg......TTGGGGGGGT',
  'T.......BB....gggggg......TGGGGGGGGT',
  'T..BB...,,...Kgggggg..S...GGGGGWGGGT',
  'T..BB.,,,,,,,,,,,,,,,,,,,,GGGGGGGGGT',
  'T.....,..N.....,......ww..TTGGGGGGGT',
  'T..H..,........,.....wwww..TTGGGGGTT',
  'T.....,..E..Q..,.....wwww...TGGAGGGT',
  'T.Of..,........,......ww.....GGGGGGT',
  'TTTT..,,,,,,,,,,,,,,,,,,,,,,,,GGGGGT',
  'Tgggg.,..........,.........TTTTTTTTT',
  'Tgggg.,..TD......,..hhhhhh.........T',
  'Tgggg.S..TT......,..hhhhhh....ww...T',
  'T.....,..........,..hhhhhh...wwww..T',
  'T..gggg..........,..........wwww...T',
  'T..gggg...f......,,,,,,,,,,,,,,,,,,,',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
];
const W = Math.max(...RAW.map((r) => r.length));
const tiles = RAW.map((r) => r.padEnd(W, 'T'));

export const SUNMEADOW: MapDef = {
  id: 'sunmeadow',
  name: 'Sunmeadow',
  tiles,
  width: W,
  height: tiles.length,
  spawn: { x: 4, y: 7 },
  solid: 'TwBSENQWAOKD',
  zones: {
    g: { id: 'meadow_west', name: 'West Meadow', minLevel: 2, maxLevel: 5, rate: 0.12, maxGroup: 1,
      table: [['mossbun', 4], ['emberat', 3], ['puddlop', 3], ['pebbun', 3], ['gustling', 3], ['zapkin', 2]] },
    h: { id: 'meadow_east', name: 'East Meadow', minLevel: 4, maxLevel: 8, rate: 0.13, maxGroup: 2,
      table: [['zapkin', 3], ['puffnip', 3], ['gritmole', 3], ['kilnback', 2], ['shellnook', 2], ['cindrel', 1], ['brookit', 1], ['sproutle', 1], ['glimmit', 1]] },
    G: { id: 'thicket', name: 'Dusk Thicket', minLevel: 8, maxLevel: 13, rate: 0.14, maxGroup: 3,
      table: [['mothwisp', 3], ['fernfawn', 3], ['shadepup', 3], ['gloomcap', 3], ['gritmole', 2], ['sparkeel', 1], ['halofox', 1]] },
  },
  npcs: [
    { id: 'hollow_gate', char: 'D', name: 'Mossy Hollow', role: 'dungeon', dungeonId: 'hollow' },
    { id: 'rowan', char: 'E', name: 'Sage Rowan', role: 'evolution' },
    { id: 'maple', char: 'N', name: 'Elder Maple', role: 'elder' },
    { id: 'bram', char: 'Q', name: 'Quartermaster Bram', role: 'quartermaster', shop: 'bram' },
    { id: 'hale', char: 'K', name: 'Smith Hale', role: 'smith', shop: 'hale' },
    { id: 'ilex', char: 'W', name: 'Warden Ilex', role: 'boss', bossId: 'ilex' },
    { id: 'aurelion', char: 'A', name: 'Aurelion', role: 'boss', bossId: 'aurelion' },
  ],
  signs: {
    '22,3': ['North meadow. The grass rustles with wild creatures.', 'East: the Dusk Thicket. Warden Ilex keeps watch there.', 'South-east: the coast road to Saltwind (Lv 10+).'],
    '6,12': ['Tamer tip: weaken a creature and put it to sleep or stun it before throwing a seal.', 'Rarer creatures are much harder to bind.'],
  },
  areas: [
    { name: 'Dusk Thicket', x0: 26, y0: 1, x1: 35, y1: 9 },
    { name: 'Sunmeadow Village', x0: 1, y0: 1, x1: 13, y1: 9 },
    { name: 'East Meadow', x0: 17, y0: 10, x1: 35, y1: 15 },
    { name: 'West Meadow', x0: 0, y0: 10, x1: 16, y1: 15 },
    { name: 'North Meadow', x0: 13, y0: 1, x1: 25, y1: 9 },
  ],
  warps: { '35,15': { map: 'saltwind', x: 1, y: 6, facing: 'right', minLevel: 10 } },
  waystone: { x: 2, y: 8, name: 'Sunmeadow Village' },
  theme: 'meadow',
};
