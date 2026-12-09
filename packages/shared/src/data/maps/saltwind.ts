/**
 * Saltwind Coast: the second region, a harbor town between dunes and tidepools.
 * Legend: T tree, P palm, . grass, , boardwalk, d sand, k dune grass (encounters), p tidepool shallows (encounters),
 * w sea, B house, H healing spring, S sign, O waystone, C Harbormaster Coral, F Fisher Tamsin, Y Tidewyrm (boss).
 */
import type { MapDef } from './types.js';

const RAW = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTwwwwwww',
  'T....kkkkkk.....BB.......ddddddwwwww',
  'T....kkkkkk.....BB....S..dddddddwwww',
  'TP...kkkkkk..,,,,,,,,,,,,,ddddddwwww',
  'T.......,....,.......H....dddpppdwww',
  'T..S....,....,.......,....ddppppppww',
  ',,,,,,,,,..O.,,,,,,,,,..C.dppppppYww',
  'T............,.......,.....ddppppdww',
  'TP...BB......,...F...,......dddddwww',
  'T....BB......,.......,,,,,,,,Ddddwww',
  'Tdddd........,..............dddddwww',
  'Tdkkkkk..kkkk,kkkk.....kkkkkddddwwww',
  'Tdkkkkk..kkkk,kkkk..P..kkkkkdddwwwww',
  'Tddkkkk..kkkk,kkkk.....kkkkkddwwwwww',
  'Tddddddddddddddddddddddddddddwwwwwww',
  'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
];

export const SALTWIND: MapDef = {
  id: 'saltwind',
  name: 'Saltwind Coast',
  tiles: RAW,
  width: RAW[0].length,
  height: RAW.length,
  spawn: { x: 21, y: 5 },
  solid: 'TPwBSOCFYD',
  zones: {
    k: { id: 'dunes', name: 'Seagrass Dunes', minLevel: 12, maxLevel: 16, rate: 0.13, maxGroup: 3,
      table: [['seapup', 4], ['skerrow', 4], ['gustling', 2], ['puffnip', 2], ['zapkin', 2], ['gritmole', 1], ['kilnback', 1]] },
    p: { id: 'tidepools', name: 'Tidepools', minLevel: 13, maxLevel: 17, rate: 0.15, maxGroup: 3,
      table: [['jellume', 4], ['shellnook', 3], ['puddlop', 2], ['seapup', 2], ['sparkeel', 2], ['coralisk', 1], ['brookit', 1]] },
  },
  npcs: [
    { id: 'grotto_gate', char: 'D', name: 'Tidecaller Grotto', role: 'dungeon', dungeonId: 'grotto' },
    { id: 'coral', char: 'C', name: 'Harbormaster Coral', role: 'villager',
      lines: ['Harbormaster Coral: Welcome to Saltwind! Ships come and go, storms come and stay.', 'Harbormaster Coral: The tidepools east of the pier are thick with Water creatures. Bring Lightning or Nature.'] },
    { id: 'tamsin', char: 'F', name: 'Fisher Tamsin', role: 'villager', shop: 'tamsin',
      lines: ['Fisher Tamsin: Quiet morning. The dunes hum when the wind picks up — that\'s the Gustlings.', 'Fisher Tamsin: If you hear crackling in the shallows, that\'s a Sparkeel. Mind your fingers.'] },
    { id: 'tidewyrm', char: 'Y', name: 'Tidewyrm', role: 'boss', bossId: 'tidewyrm' },
  ],
  signs: {
    '3,5': ['Saltwind Coast. West road: back to Sunmeadow.', 'Tidepools to the east, dunes to the south.'],
    '22,2': ['Saltwind Harbor. Spring water is free for all tamers.'],
  },
  areas: [
    { name: 'Tidepools', x0: 26, y0: 1, x1: 35, y1: 10 },
    { name: 'Seagrass Dunes', x0: 0, y0: 11, x1: 35, y1: 15 },
    { name: 'Saltwind Harbor', x0: 9, y0: 0, x1: 25, y1: 10 },
    { name: 'West Dunes', x0: 0, y0: 0, x1: 8, y1: 10 },
  ],
  warps: { '0,6': { map: 'sunmeadow', x: 34, y: 15, facing: 'left' } },
  waystone: { x: 11, y: 6, name: 'Saltwind Harbor' },
  theme: 'coast',
};
