/**
 * Cinder Crags: the third region (48×24), volcanic ridges and basalt outposts.
 * Legend: T pine/charred tree, . basalt ground, , stone road, = wooden bridge, r ridge grass (Lv 18-24),
 * v caldera turf (Lv 23-30), m magma fissure, B outpost lodge, H hot spring, S sign, O waystone, R ruins,
 * NPCs: E (Shrine Keeper Odra), V (Forge-Master Vorn), M (Ridge Scout Mara), D (Ashen Vault), X (Terraclast Alpha).
 */
import type { MapDef } from './types.js';
import { expandRegion } from './expand.js';

const RAW = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 0
  'T....rrrrr.......22....S......vvvvvv...mm..vvvvT', // 1
  'T....rrrrr.......22....,...,..vvvvvv...mm..vvvvT', // 2
  'T..S.rrrrr...,,,V,,,,,,...R...vvvvvv..mmm..vvvvT', // 3
  'T.......,....,........,.......vvv.....mm.......T', // 4
  'T.......,....,..H..E..,...........R..=mm=......T', // 5 (bridge over magma)
  'T..rrrr.,....,........,....vvvvv......mm....vvvT', // 6
  'T..rrrr.,..O.,...M....,....vvvvv......mm..X.vvvT', // 7 (X=42,7)
  'T..rrrr.,,,,,,,,,,,,,,=,,,,vvvvv......mm=,,,,,,.', // 8 (47,8) -> storm_spire
  'T.......,,....,.......,...............mm.......T', // 9
  'T....11..,....,.......,...vvvvvv.....mmm..vvv..T', // 10
  'T....11..,....,..R....,...vvvvvv.....mm...vvv..T', // 11
  '.,,,,,,,,,............,...vvvvvv...............T', // 12 (0,12) -> sunmeadow
  'T........,............,...........R....D.......T', // 13 (D=39,13 Ashen Vault)
  'T..rrrrr.,....rrrrr...,....vvvvv....,,,,.......T', // 14
  'T..rrrrr.,....rrrrr...,....vvvvv....,..........T', // 15
  'T..rrrrr.,....rrrrr...,,,,,,,,,,,,,,,...vvvvv..T', // 16
  'T........,.....................................T', // 17
  'T........,....rrrrr........mm....vvvvvv........T', // 18
  'T...rrrr.,....rrrrr........mm....vvvvvv...R....T', // 19
  'T...rrrr.,....rrrrr........mm..................T', // 20
  'T........,.....................................T', // 21
  'T........,,,,S.................................T', // 22 (12,22 landing from saltwind)
  'TTTTTTTTTTTT,TTTTTTTTTTTTTTTTT,,,TTTTTTTTTTTTTTT', // 23 (12,23) -> saltwind
  'T..............................,S..............T', // 24
  'T...........R...........mm.....,...............T', // 25
  'T..zzzzzzzz.............mm.....,....zzzzzzzzz..T', // 26
  'T..zzzzzzzz.............mm.....,.q..zzzzzzzzz..T', // 27
  'T..zzzzzzzz........R....mm.....,....zzzzzzzzz..T', // 28
  'T..zzzzzzzz....................,....zzzzzzzzz..T', // 29
  'T..zzzzzzzz....................,...............T', // 30
  'T.....,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..T', // 31
  'T..............................................T', // 32
  'T.............zzzzzzzzz.....BB..s...BB.........T', // 33
  'T.............zzzzzzzzz.....BB......BB.........T', // 34
  'T....R........zzzzzzzzz..................R.....T', // 35
  'T.............zzzzzzzzz...R....................T', // 36
  'T..............................................T', // 37
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 38
];
const W = Math.max(...RAW.map((r) => r.length));
const tiles = RAW.map((r) => r.padEnd(W, 'T'));

const BASE: MapDef = {
  id: 'cinder_crags',
  name: 'Cinder Crags',
  desc: 'Basalt cliffs and smouldering calderas forged by Earth and Fire creatures, expanding across the Brimstone Terrace and Ironclad Foundry.',
  minLevel: 18,
  tiles,
  width: W,
  height: tiles.length,
  spawn: { x: 14, y: 8 },
  solid: 'TmBSOEVMDXRsq',
  zones: {
    r: { id: 'crag_ridge', name: 'Shattered Ridge', minLevel: 18, maxLevel: 24, rate: 0.13, maxGroup: 3,
      table: [['pebbun', 3], ['gritmole', 3], ['craghorn', 3], ['gustling', 2], ['puffnip', 2], ['coralisk', 2], ['scorchwing', 2]] },
    v: { id: 'ember_caldera', name: 'Ember Caldera', minLevel: 23, maxLevel: 30, rate: 0.14, maxGroup: 3,
      table: [['ashhound', 4], ['kilnback', 3], ['scorchwing', 3], ['cindrel', 2], ['emberat', 2], ['craghorn', 2], ['halofox', 1]] },
    z: { id: 'obsidian_steppe', name: 'Obsidian Steppe', minLevel: 22, maxLevel: 28, rate: 0.14, maxGroup: 3,
      table: [['shardling', 5], ['ashmoth', 4], ['ashhound', 2], ['craghorn', 2], ['gritmole', 1], ['kilnback', 1], ['scorchwing', 1]] },
  },
  npcs: [
    { id: 'ashen_gate', char: 'D', name: 'Ashen Vault', role: 'dungeon', dungeonId: 'ashen_vault' },
    { id: 'odra', char: 'E', name: 'Shrine Keeper Odra', role: 'evolution' },
    { id: 'vorn', char: 'V', name: 'Forge-Master Vorn', role: 'smith', shop: 'vorn' },
    { id: 'mara', char: 'M', name: 'Ridge Scout Mara', role: 'villager',
      lines: ['Ridge Scout Mara: Watch your boots out on the caldera — the magma cracks stay hot all year.', 'Ridge Scout Mara: Beyond the eastern magma bridge lies the climb up to Stormspire Plateau.'] },
    { id: 'terraclast_alpha', char: 'X', name: 'Terraclast Alpha', role: 'boss', bossId: 'terraclast_alpha' },
    { id: 'garrick', char: 's', name: 'Miner Garrick', role: 'villager',
      lines: ['Miner Garrick: Obsidian\'s worth its weight in gold, if the Craghorns let you dig it.', 'Miner Garrick: The camp\'s small, but the stew is hot. Volcanic heat does the cooking.'] },
    { id: 'sol', char: 'q', name: 'Ember Monk Sol', role: 'villager',
      lines: ['Ember Monk Sol: Fire teaches patience. It waits, and then it does not.', 'Ember Monk Sol: Sit by the magma a while. Listen to it breathe.'] },
  ],
  signs: {
    '3,3': ['Basalt Outpost. West trail: back to Sunmeadow. South road: down to Saltwind Coast.'],
    '23,1': ['Ember Caldera ahead. East bridge leads to Terraclast Alpha and Stormspire Plateau (Lv 28+).'],
    '13,22': ['South Cliff Descent: leads down to Saltwind Coast.'],
    '32,24': ['Obsidian Steppe. The miners\' camp is just south. Mind the magma channel to the west.'],
  },
  areas: [
    { name: 'Obsidian Steppe', x0: 0, y0: 24, x1: 47, y1: 38 },
    { name: 'Basalt Outpost', x0: 1, y0: 1, x1: 24, y1: 12 },
    { name: 'Shattered Ridge', x0: 0, y0: 13, x1: 24, y1: 23 },
    { name: 'Ember Caldera', x0: 25, y0: 0, x1: 47, y1: 23 },
  ],
  warps: {
    '0,12': { map: 'sunmeadow', x: 82, y: 5, facing: 'left', label: 'Sunmeadow' },
    '12,23': { map: 'saltwind', x: 24, y: 1, facing: 'down', label: 'Saltwind Coast' },
    '47,8': { map: 'storm_spire', x: 1, y: 12, facing: 'right', minLevel: 28, label: 'Stormspire Plateau' },
  },
  waystone: { x: 11, y: 7, name: 'Basalt Outpost' },
  theme: 'volcanic',
};

export const CINDER_CRAGS: MapDef = expandRegion(BASE, {
  width: 84,
  height: 66,
  border: 'T',
  ground: '.',
  liquid: 'm',
  zoneEast: 'v',
  zoneSouth: 'z',
  eastGateY: 16,
  southGateX: 24,
  buildings: [
    ['2', 59, 46], // Ironclad Grand Foundry
    ['1', 67, 46], // Cinderhearth Lodge
    ['4', 73, 14], // Basalt Watchtower
    ['5', 59, 53], // Ore Trading Pavilion
    ['6', 68, 53], // Obsidian Treasury Bank
    ['7', 53, 24], // Caldera Training Dojo
    ['3', 28, 46], // Pyromancer's Spire
  ],
  npc: {
    id: 'kaelen', char: 'k', name: 'Pyromancer Kaelen', role: 'villager', x: 63, y: 49,
    lines: [
      'Pyromancer Kaelen: The Ironclad Foundry draws heat straight from the Brimstone Terrace.',
      'Pyromancer Kaelen: Deeper in the ash fields you\'ll find ancient Ember Shrines and treasure caches left by old smiths.',
    ],
  },
  chests: [[77, 11], [76, 33], [18, 59], [77, 59]],
  shrines: [[64, 15], [24, 55]],
  campfires: [[55, 17], [65, 51], [35, 51]],
  signs: [
    [52, 15, ['Brimstone Terrace. Follow the basalt highway east for Stormspire Plateau or south for the Ironclad Foundry.']],
    [62, 48, ['Ironclad Foundry. Grand Forge west, Cinderhearth Lodge east.']],
    [25, 44, ['Magma Crossing & Deep Obsidian Wastes.']],
  ],
  areas: [
    { name: 'Brimstone Terrace', x0: 48, y0: 0, x1: 83, y1: 38 },
    { name: 'Ironclad Foundry', x0: 48, y0: 39, x1: 83, y1: 65 },
    { name: 'Magma Crossing', x0: 0, y0: 39, x1: 47, y1: 65 },
  ],
  duel: { name: 'Caldera Arena', x0: 54, y0: 53, x1: 58, y1: 57 },
});
