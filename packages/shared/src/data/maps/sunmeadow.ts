/**
 * Sunmeadow: the starting region (expanded 48×24).
 * Legend: T tree, . grass, , path, = bridge, f flowers, g/h tall grass (encounters), G dark thicket grass (encounters),
 * w water, B cottage, H healing spring, S sign, O waystone, R stone ruins,
 * NPCs: E (Sage Rowan), N (Elder Maple), Q (Quartermaster Bram), K (Smith Hale), D (Mossy Hollow), W (Warden Ilex), A (Aurelion).
 */
import type { MapDef } from './types.js';

const RAW = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 0
  'T..f....BB.BB.....gggggg...TTGGGGGG.R..GGGGGGGGT', // 1
  'T.......BB.BB.....gggggg...TGGGGGGG....GGGGGGGGT', // 2
  'T..BB...,,...K....gggggg.S.GGGGGGGG..W.GGGGGGGGT', // 3
  'T..BB.,,,,,,,,,,w=,,,,,,...GGGGGGGG,,,,GGGGGGGGT', // 4
  'T.....,..N.....,w.gggggg...TTGGGGGG,...,,,,,,,,.', // 5 (47,5) -> cinder_crags
  'T..H..,........,w..........TTGGGGGG,...R..GGGGGT', // 6
  'T.....,..E..Q..,ww...f......TGGGGGG,..A...GGGGGT', // 7
  'T.Of..,........,.ww........TTGGGGGG.......GGGGGT', // 8
  'TTTT..,,,,,,,,,,..ww.,,,,,,,,,,,,,,,,,,R..GGGGGT', // 9
  'Tgggg.,........,.,ww.,.....T........TTTTTTTTTTTT', // 10
  'Tgggg.,........,.,ww.,.....T..hhhhhh...........T', // 11
  'Tgggg.S........,..ww.,.....T..hhhhhh.....f.....T', // 12
  'T.....,........,..ww.,........hhhhhh....www....T', // 13
  'T..gggg..TD,,,,=,,ww.,........hhhhhh...wwwww...T', // 14 (D=10,14; 11..14 open)
  'T..gggg..TT....,..ww.,.................wwwww...T', // 15
  'T..gggg........,..ww.,..hhhhh...........www....T', // 16
  'T.....f........,..ww.,..hhhhh.....f............T', // 17
  'T..ggggg.......,.www.,..hhhhh..................T', // 18
  'T..ggggg....f..,.....,.........hhhhh...........T', // 19
  'T..............,,,,,,,.........hhhhh....S......T', // 20
  'T....BB............,,,,,,,,,,,,,,,,,,,,,,,,,,,,.', // 21 (47,21) -> saltwind
  'T....BB......f...........f..........hhhh.......T', // 22
  'TTTTTTTTTTTTTT,,,TTTTTTTTTTTTTTTTTTTTT.,.TTTTTTT', // 23
  'T..............,..............f........,.......T', // 24
  'T.ccccccccccc..,..BB..BB........T..T...,..T..T.T', // 25
  'T.ccccccccccc..,..BB..BB...............,.R.....T', // 26
  'T.ccccwwwcccc..,............f..........,.......T', // 27
  'T.ccccwwwcccc..,................T..T...,..T..T.T', // 28
  'T.ccccccccccc..,...b....n..............,.......T', // 29
  'T..............,.S.....................,.......T', // 30
  'T...,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..T', // 31
  'T..............................................T', // 32
  'T..cccccccccc........f......................R..T', // 33
  'T..cccccwwccc.............BB....T..T......T..T.T', // 34
  'T..cccccwwccc.............BB...................T', // 35
  'T..cccccccccc....f...................f.........T', // 36
  'T...............................T..T......T..T.T', // 37
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 38
];
const W = Math.max(...RAW.map((r) => r.length));
const tiles = RAW.map((r) => r.padEnd(W, 'T'));

export const SUNMEADOW: MapDef = {
  id: 'sunmeadow',
  name: 'Sunmeadow',
  desc: 'Rolling green meadows, a quiet tamer village, the shadowed Dusk Thicket, and the misty hamlet of Willowbrook to the south.',
  minLevel: 1,
  tiles,
  width: W,
  height: tiles.length,
  spawn: { x: 4, y: 7 },
  solid: 'TwBSENQWAOKDRbn',
  zones: {
    g: { id: 'meadow_west', name: 'West Meadow', minLevel: 2, maxLevel: 5, rate: 0.12, maxGroup: 1,
      table: [['mossbun', 4], ['emberat', 3], ['puddlop', 3], ['pebbun', 3], ['gustling', 3], ['zapkin', 2]] },
    h: { id: 'meadow_east', name: 'East Meadow', minLevel: 5, maxLevel: 9, rate: 0.13, maxGroup: 2,
      table: [['zapkin', 3], ['puffnip', 3], ['gritmole', 3], ['kilnback', 2], ['shellnook', 2], ['cindrel', 1], ['brookit', 1], ['sproutle', 1], ['glimmit', 1]] },
    G: { id: 'thicket', name: 'Dusk Thicket', minLevel: 8, maxLevel: 13, rate: 0.14, maxGroup: 3,
      table: [['mothwisp', 3], ['fernfawn', 3], ['shadepup', 3], ['gloomcap', 3], ['gritmole', 2], ['sparkeel', 1], ['halofox', 1]] },
    c: { id: 'mistfen', name: 'Mistfen Marsh', minLevel: 6, maxLevel: 11, rate: 0.14, maxGroup: 2,
      table: [['reedling', 5], ['fogwhisp', 3], ['puddlop', 2], ['sproutle', 1], ['brookit', 1], ['mossbun', 2], ['gloomcap', 2], ['fernfawn', 1]] },
  },
  npcs: [
    { id: 'hollow_gate', char: 'D', name: 'Mossy Hollow', role: 'dungeon', dungeonId: 'hollow' },
    { id: 'rowan', char: 'E', name: 'Sage Rowan', role: 'evolution' },
    { id: 'maple', char: 'N', name: 'Elder Maple', role: 'elder' },
    { id: 'bram', char: 'Q', name: 'Quartermaster Bram', role: 'quartermaster', shop: 'bram' },
    { id: 'hale', char: 'K', name: 'Smith Hale', role: 'smith', shop: 'hale' },
    { id: 'ilex', char: 'W', name: 'Warden Ilex', role: 'boss', bossId: 'ilex' },
    { id: 'aurelion', char: 'A', name: 'Aurelion', role: 'boss', bossId: 'aurelion' },
    { id: 'wren', char: 'b', name: 'Herbalist Wren', role: 'villager',
      lines: ['Herbalist Wren: The marsh mist keeps my herbs fresh. Mind the puddles, they bite back.', 'Herbalist Wren: Water and Nature creatures love the Mistfen. Bring Fire or Wind.'] },
    { id: 'tobin', char: 'n', name: 'Lamplighter Tobin', role: 'villager',
      lines: ['Lamplighter Tobin: Willowbrook keeps its lamps lit all night, so travellers can find the orchard road.', 'Lamplighter Tobin: The old orchard to the east was planted by the first tamers of Sunmeadow.'] },
  ],
  signs: {
    '25,3': ['North meadow. The grass rustles with wild creatures.', 'East: the Dusk Thicket (Warden Ilex & Mountain Pass Lv 18+).', 'South-east: the coast road to Saltwind (Lv 10+).'],
    '6,12': ['Tamer tip: weaken a creature and put it to sleep or stun it before throwing a seal.', 'Rarer creatures are much harder to bind.'],
    '40,20': ['Saltwind Coast lies just ahead through the southern gate (Lv 10+ recommended).', 'South through the hedge: Willowbrook and the Mistfen Marsh.'],
    '17,30': ['Willowbrook. West: Mistfen Marsh. East: the Old Orchard. North: back to Sunmeadow.'],
  },
  areas: [
    { name: 'Mistfen Marsh', x0: 0, y0: 24, x1: 14, y1: 38 },
    { name: 'Willowbrook', x0: 15, y0: 24, x1: 30, y1: 38 },
    { name: 'Old Orchard', x0: 31, y0: 24, x1: 47, y1: 38 },
    { name: 'Dusk Thicket', x0: 27, y0: 1, x1: 47, y1: 10 },
    { name: 'Sunmeadow Village', x0: 1, y0: 1, x1: 15, y1: 10 },
    { name: 'East Meadow', x0: 18, y0: 11, x1: 47, y1: 23 },
    { name: 'West Meadow', x0: 0, y0: 11, x1: 17, y1: 23 },
    { name: 'North Meadow', x0: 16, y0: 1, x1: 26, y1: 10 },
  ],
  warps: {
    '47,21': { map: 'saltwind', x: 1, y: 10, facing: 'right', minLevel: 10, label: 'Saltwind Coast' },
    '47,5': { map: 'cinder_crags', x: 1, y: 12, facing: 'right', minLevel: 18, label: 'Cinder Crags' },
  },
  waystone: { x: 2, y: 8, name: 'Sunmeadow Village' },
  duel: { name: 'Duel Grounds', x0: 8, y0: 10, x1: 13, y1: 13 },
  theme: 'meadow',
};
