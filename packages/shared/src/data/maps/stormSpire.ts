/**
 * Stormspire Plateau: the fourth region (46×24), wind-carved highland cliffs crackling with storms.
 * Legend: T highland pine, . alpine stone turf, , flagstone path, = timber bridge, z thunder ridge (Lv 28-35),
 * c cloudcrest meadow (Lv 33-40), w alpine tarn, B highland lodge, H sky spring, S sign, O waystone, R stone pillars,
 * NPCs: I (Storm Outfitter Iva), L (Wind-Sage Lin), D (Cloud Sanctum), Z (Tempestral Sovereign).
 */
import type { MapDef } from './types.js';
import { expandRegion } from './expand.js';

const RAW = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 0
  'T...zzzzz......BB......R.....cccccc...ww...ccT', // 1
  'T...zzzzz......BB....S....,..cccccc...ww...ccT', // 2
  'T.S.zzzzz...,,,,I,,,,,,,,,...cccccc..www...ccT', // 3
  'T......,....,...........,............ww......T', // 4
  'T......,....,..H....L...,.....R......=..Z....T', // 5 (Z=40,5)
  'T..zzz.,....,...........,....cccccc..w,,,,,,,.', // 6 (45,6) -> astral_sanctum
  'T..zzz.,..O.,...........,....cccccc..ww......T', // 7
  'T..zzz.,,,,,,,,,,,,,,,,,=,,,,cccccc..ww..ccc.T', // 8
  'T......,....,...........,............ww..ccc.T', // 9
  'T..BB..,....,.....R.....,....cccccc..ww......T', // 10
  'T..BB..,....,...........,,,,,,,,D,,,,........T', // 11 (D=32,11 Cloud Sanctum)
  '.,,,,,,,....,........................,.......T', // 12 (0,12) -> cinder_crags
  'T......,....,....zzzzzz..............,.......T', // 13
  'T..zzz.,.........zzzzzz.....cccccc...,.......T', // 14
  'T..zzz.,.........zzzzzz.....cccccc...,..ccc..T', // 15
  'T..zzz.,.............................,..ccc..T', // 16
  'T......,....zzzzz.......R............,.......T', // 17
  'T...........zzzzz............cccccc..........T', // 18
  'T..zzzzz.....................cccccc.....R....T', // 19
  'T..zzzzz....www..............................T', // 20
  'T...........www......zzzzz...................T', // 21
  'T....................zzzzz...................T', // 22
  'TTTTTTTTTTTTTTTTTTTT.,.TTTTTTTTTTTTTTTTTTTTTTT', // 23
  'T....................,.......................T', // 24
  'T..rrrrrrrrr........S,....rrrrrrrrr....R.....T', // 25
  'T..rrrrrrrrr..R......,....rrrrrrrrr..........T', // 26
  'T..rrrrrrrrr.........,.t..rrrrrrrrr..........T', // 27
  'T..rrrrrrrrr.........,....rrrrrrrrr..........T', // 28
  'T..rrrrrrrrr.........,..............x........T', // 29
  'T...,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..T', // 30
  'T............................................T', // 31
  'T.......rrrrrrrr..............rrrrrrrrrrr....T', // 32
  'T.......rrrrrrrr.www...BB.....rrrrrrrrrrr..R.T', // 33
  'T.......rrrrrrrr.www...BB.....rrrrrrrrrrr....T', // 34
  'T.......rrrrrrrr.www.......R..rrrrrrrrrrr....T', // 35
  'T.......rrrrrrrr..............rrrrrrrrrrr....T', // 36
  'T............................................T', // 37
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 38
];
const W = Math.max(...RAW.map((r) => r.length));
const tiles = RAW.map((r) => r.padEnd(W, 'T'));

const BASE: MapDef = {
  id: 'storm_spire',
  name: 'Stormspire Plateau',
  desc: 'Highland peaks above the cloudline where Wind and Lightning creatures clash, expanding to Gale Observatory and Snowdrift Basin.',
  minLevel: 28,
  tiles,
  width: W,
  height: tiles.length,
  spawn: { x: 14, y: 8 },
  solid: 'TwBSOILDZRtx',
  zones: {
    z: { id: 'thunder_ridge', name: 'Thunder Ridge', minLevel: 28, maxLevel: 35, rate: 0.14, maxGroup: 3,
      table: [['zapkin', 3], ['mothwisp', 3], ['voltlynx', 3], ['sparkeel', 2], ['skerrow', 2], ['gustling', 2], ['jellume', 2]] },
    c: { id: 'cloudcrest', name: 'Cloudcrest Meadows', minLevel: 33, maxLevel: 40, rate: 0.14, maxGroup: 3,
      table: [['cloudhart', 4], ['puffnip', 3], ['fernfawn', 3], ['voltlynx', 2], ['glimmit', 2], ['zephyrine', 1]] },
    r: { id: 'frostfang', name: 'Frostfang Scree', minLevel: 32, maxLevel: 38, rate: 0.14, maxGroup: 3,
      table: [['frostkit', 5], ['hailhorn', 3], ['voltlynx', 2], ['craghorn', 2], ['cloudhart', 2], ['skerrow', 1], ['zephyrine', 1]] },
  },
  npcs: [
    { id: 'cloud_gate', char: 'D', name: 'Cloud Sanctum', role: 'dungeon', dungeonId: 'cloud_sanctum' },
    { id: 'iva', char: 'I', name: 'Storm Outfitter Iva', role: 'villager', shop: 'iva',
      lines: ['Storm Outfitter Iva: Thin air up here! Stock up on Greater Draughts and Prime Seals before challenging the Sovereign.'] },
    { id: 'lin', char: 'L', name: 'Wind-Sage Lin', role: 'villager',
      lines: ['Wind-Sage Lin: Tempestral Sovereign rules the eastern gale. Beat it to prove you can walk the Astral Gate.'] },
    { id: 'tempestral_boss', char: 'Z', name: 'Tempestral Sovereign', role: 'boss', bossId: 'tempestral_boss' },
    { id: 'yuki', char: 't', name: 'Glacier Guide Yuki', role: 'villager',
      lines: ['Glacier Guide Yuki: The scree shifts every night. Follow the path and you\'ll be fine.', 'Glacier Guide Yuki: That frozen pond never thaws. Nobody knows why.'] },
    { id: 'brisk', char: 'x', name: 'Stormchaser Brisk', role: 'villager',
      lines: ['Stormchaser Brisk: Every bolt that hits this plateau, I\'ve chased. Well, most of them.', 'Stormchaser Brisk: Voltlynx run with the lightning. Catch one and you\'ll never be bored.'] },
  ],
  signs: {
    '2,3': ['Windwatch Camp. West trail descends to Cinder Crags.'],
    '20,25': ['Frostfang Scree. Icy rocks below Windwatch Camp. Watch your footing.'],
    '21,2': ['East: Cloudcrest Meadows, Cloud Sanctum (Lv 32+), and the Astral Gate (Lv 38+).'],
  },
  areas: [
    { name: 'Frostfang Scree', x0: 0, y0: 24, x1: 45, y1: 38 },
    { name: 'Windwatch Camp', x0: 1, y0: 1, x1: 23, y1: 12 },
    { name: 'Thunder Ridge', x0: 0, y0: 13, x1: 24, y1: 23 },
    { name: 'Cloudcrest Meadows', x0: 24, y0: 0, x1: 45, y1: 23 },
  ],
  warps: {
    '0,12': { map: 'cinder_crags', x: 82, y: 8, facing: 'left', label: 'Cinder Crags' },
    '45,6': { map: 'astral_sanctum', x: 1, y: 12, facing: 'right', minLevel: 38, label: 'Astral Sanctum' },
  },
  waystone: { x: 10, y: 7, name: 'Windwatch Camp' },
  theme: 'highland',
};

export const STORMSPIRE: MapDef = expandRegion(BASE, {
  width: 84,
  height: 66,
  border: 'T',
  ground: '.',
  liquid: 'w',
  zoneEast: 'c',
  zoneSouth: 'r',
  eastGateY: 18,
  southGateX: 22,
  buildings: [
    ['3', 59, 46], // Gale Observatory Spire
    ['1', 67, 46], // Skyfarer's Meadhall
    ['4', 73, 14], // Stormbeacon Watchtower
    ['5', 59, 53], // Highland Outfitter Tent
    ['6', 68, 53], // Cloudcrest Royal Vault
    ['7', 53, 24], // Skyfarer Training Dojo
    ['2', 28, 46], // Frostforge Workshop
  ],
  npc: {
    id: 'orin', char: 'i', name: 'Sky-Scholar Orin', role: 'villager', x: 63, y: 49,
    lines: [
      'Sky-Scholar Orin: From Gale Observatory we chart every lightning front rolling toward the Astral Gate.',
      'Sky-Scholar Orin: Zephyrines and Hailhorns nest in the southern Snowdrift Basin — bring sturdy armor!',
    ],
  },
  chests: [[77, 10], [76, 33], [18, 59], [77, 59]],
  shrines: [[64, 15], [22, 55]],
  campfires: [[55, 19], [65, 51], [35, 51]],
  signs: [
    [52, 17, ['Thunderpeak Aerie & Gale Observatory. The Astral Gate lies far east along the northern ridge.']],
    [62, 48, ['Gale Observatory Plaza. Observatory Tower west, Skyfarer\'s Meadhall east.']],
    [23, 44, ['Snowdrift Basin. Icy gusts blow down from the peaks.']],
  ],
  areas: [
    { name: 'Thunderpeak Aerie', x0: 46, y0: 0, x1: 83, y1: 38 },
    { name: 'Gale Observatory', x0: 46, y0: 39, x1: 83, y1: 65 },
    { name: 'Snowdrift Basin', x0: 0, y0: 39, x1: 45, y1: 65 },
  ],
  duel: { name: 'Cloudcrest Ring', x0: 54, y0: 53, x1: 58, y1: 57 },
});
