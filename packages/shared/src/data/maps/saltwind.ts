/**
 * Saltwind Coast: the second region (expanded 48×22), a bustling harbor between dunes and coral tidepools.
 * Legend: T tree, P palm, . grass, , boardwalk, = pier/dock, d sand, k dune grass (encounters), p tidepool shallows (encounters),
 * w sea, B house, H healing spring, S sign, O waystone, R stone ruins,
 * NPCs: C (Harbormaster Coral), F (Fisher Tamsin), D (Tidecaller Grotto), Y (Tidewyrm boss).
 */
import type { MapDef } from './types.js';

const RAW = [
  'TTTTTTTTTTTTTTTTTTTTTTTT,TTTTTTTTTTTwwwwwwwwwwww', // 0 (24,0) -> cinder_crags
  'T....kkkkkk.....BB......,....ddddddwwwwwwwwwwwww', // 1
  'T....kkkkkk.....BB.....S,...dddddddddwwwwwwwwwww', // 2
  'TP...kkkkkk..,,,,,,,,,,,,,,,dddddddddwwwwwwwwwww', // 3
  'T.......f....,......,......H...dddpppdwwwwwwwwww', // 4
  'T..S....,....,......,..........ddppppppwwwwwwwww', // 5
  'T.......,.O..,......,.....C....dpppppppwwwwwwwww', // 6
  'T.......,....,......,..........ddppppppwwwwwwwww', // 7
  'T.......,....,,,,,,,,=======...dddpppppwwwwwwwww', // 8 (wooden pier out toward sea)
  'T.......,...........,...F..=...dddpppppYwwwwwwww', // 9 (Y at 39,9; open p to left)
  ',,,,,,,,,...........,..........dddpppdwwwwwwwwww', // 10 (0,10) -> sunmeadow
  'T............BB.....,......R...dddddddwwwwwwwwww', // 11
  'TP...BB......BB.....,,,,,,,,D..ddddddwwwwwwwwwww', // 12
  'T....BB.............,..........dddddwwwwwwwwwwww', // 13
  'Tdddd..........,,,,,,.....P....ddddwwwwwwwwwwwww', // 14
  'Tdkkkkk..kkkkk.,...kkkkk......dddddwwwwwwwwwwwww', // 15
  'Tdkkkkk..kkkkk.,...kkkkk..P...ddddwwwwwwwwwwwwww', // 16
  'Tddkkkk..kkkkk.,...kkkkk......dddwwwwwwwwwwwwwww', // 17
  'Tddddddddddddddd...ddddd......ddwwwwwwwwwwwwwwww', // 18
  'Tddkkkkk...........kkkkk..dddddwwwwwwwwwwwwwwwww', // 19
  'Tdddddddddddddddddddddddddddwwwwwwwwwwwwwwwwwwww', // 20
  'wwwwwwwwwwww=wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww', // 21
  'wwwwwwwwwwww=wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww', // 22
  'wwwwwwwwwwww=wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww', // 23
  'wwwwwwdddddd,Sdddddddddddddddwwwwwwwwwwwwwwwwwww', // 24
  'wwwwdPdddddd,ddBBddddddddRRddddwwwwwwwwwwwwwwwww', // 25
  'wwwwdddddddd,ddBBdddddddddddPddwwwwwwwwwwwwwwwww', // 26
  'wwwwddrrrrrr,dddddddddjddddddddwwwwwwwwwwwwwwwww', // 27
  'wwwwddrrrrrr,ddddddddddddddddddwwwwwwwwwwwwwwwww', // 28
  'wwwwddrrrrrr,,,,,,,,,,,,,,,ddddwwwwwwwwwwwwwwwww', // 29
  'wwwwddrrrrrrdddddddddddddddddddwwwwwwwwwwwwwwwww', // 30
  'wwwwddrrrrrrddddddddrrrrrrrrrddwwwwwwwwwwwwwwwww', // 31
  'wwwwddddddddddddodddrrrrrrrrrddwwwwwwwwwwwwwwwww', // 32
  'wwwwddddddddddddddddrrrrrrrrrddwwwwwwwwwwwwwwwww', // 33
  'wwwwwddPddddddddddPdrrrrrrrrrddwwwwwwwwwwwwwwwww', // 34
  'wwwwwddddddddddddddddddddddddwwwwwwwwwwwwwwwwwww', // 35
  'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww', // 36
  'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww', // 37
];
const W = Math.max(...RAW.map((r) => r.length));
const tiles = RAW.map((r) => r.padEnd(W, 'w'));

export const SALTWIND: MapDef = {
  id: 'saltwind',
  name: 'Saltwind Coast',
  desc: 'A sun-drenched harbor town between seagrass dunes and electric tidepools, with Coral Isle and its old lighthouse across the southern pier.',
  minLevel: 10,
  tiles,
  width: W,
  height: tiles.length,
  spawn: { x: 20, y: 6 },
  solid: 'TPwBSOCFYDRjo',
  zones: {
    k: { id: 'dunes', name: 'Seagrass Dunes', minLevel: 12, maxLevel: 16, rate: 0.13, maxGroup: 3,
      table: [['seapup', 4], ['skerrow', 4], ['gustling', 2], ['puffnip', 2], ['zapkin', 2], ['gritmole', 1], ['kilnback', 1]] },
    p: { id: 'tidepools', name: 'Tidepools', minLevel: 13, maxLevel: 18, rate: 0.15, maxGroup: 3,
      table: [['jellume', 4], ['shellnook', 3], ['puddlop', 2], ['seapup', 2], ['sparkeel', 2], ['coralisk', 1], ['brookit', 1]] },
    r: { id: 'wreckers_reef', name: "Wreckers' Reef", minLevel: 15, maxLevel: 20, rate: 0.14, maxGroup: 3,
      table: [['barnaclaw', 5], ['kelpmare', 2], ['shellnook', 2], ['seapup', 2], ['skerrow', 2], ['coralisk', 1], ['jellume', 2]] },
  },
  npcs: [
    { id: 'grotto_gate', char: 'D', name: 'Tidecaller Grotto', role: 'dungeon', dungeonId: 'grotto' },
    { id: 'coral', char: 'C', name: 'Harbormaster Coral', role: 'villager',
      lines: ['Harbormaster Coral: Welcome to Saltwind! Ships come and go, storms come and stay.', 'Harbormaster Coral: The tidepools east of the pier are thick with Water creatures. Bring Lightning or Nature.'] },
    { id: 'tamsin', char: 'F', name: 'Fisher Tamsin', role: 'villager', shop: 'tamsin',
      lines: ['Fisher Tamsin: Quiet morning. The dunes hum when the wind picks up — that\'s the Gustlings.', 'Fisher Tamsin: If you hear crackling in the shallows, that\'s a Sparkeel. Mind your fingers.'] },
    { id: 'tidewyrm', char: 'Y', name: 'Tidewyrm', role: 'boss', bossId: 'tidewyrm' },
    { id: 'nell', char: 'j', name: 'Lighthouse Keeper Nell', role: 'villager',
      lines: ['Lighthouse Keeper Nell: Forty years I\'ve kept this light. The reef has wrecked more ships than storms have.', 'Lighthouse Keeper Nell: Something in the shallows keeps shorting my lamp. Sparkeels, I\'d bet.'] },
    { id: 'osk', char: 'o', name: 'Diver Osk', role: 'villager',
      lines: ['Diver Osk: Hold your breath and look under the rocks. The reef is full of shy creatures.', 'Diver Osk: Coralisks sleep in the wrecks. Don\'t wake one without a plan.'] },
  ],
  signs: {
    '3,5': ['Saltwind Coast. West road: back to Sunmeadow.', 'North cliff trail: Cinder Crags (Lv 18+). Tidepools east, dunes south.'],
    '13,24': ['Coral Isle. The lighthouse is east along the boardwalk. Wreckers\' Reef lies all around.'],
    '23,2': ['Saltwind Harbor. Spring water is free for all tamers. North trail leads up into the Cinder Crags.'],
  },
  areas: [
    { name: 'Coral Isle', x0: 0, y0: 22, x1: 47, y1: 37 },
    { name: 'Tidepools', x0: 30, y0: 1, x1: 47, y1: 13 },
    { name: 'Seagrass Dunes', x0: 0, y0: 14, x1: 47, y1: 21 },
    { name: 'Saltwind Harbor', x0: 10, y0: 0, x1: 29, y1: 13 },
    { name: 'West Dunes', x0: 0, y0: 0, x1: 9, y1: 13 },
  ],
  warps: {
    '0,10': { map: 'sunmeadow', x: 46, y: 21, facing: 'left', label: 'Sunmeadow' },
    '24,0': { map: 'cinder_crags', x: 12, y: 22, facing: 'up', minLevel: 18, label: 'Cinder Crags' },
  },
  waystone: { x: 10, y: 6, name: 'Saltwind Harbor' },
  theme: 'coast',
};
