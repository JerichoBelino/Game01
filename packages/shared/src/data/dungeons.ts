/**
 * Dungeons: a run of fixed battles back to back. HP carries over between stages,
 * you can't flee or bind creatures, and each dungeon has a daily entry limit (UTC day).
 */
export interface DungeonStage { name: string; enemies: [string, number][]; rewards: { gold: number; items?: [string, number][] } }
export interface DungeonDef {
  id: string; name: string; mapId: string; gate: string; npc: string; theme: 'meadow' | 'coast';
  requiredLevel: number; dailyLimit: number; desc: string;
  stages: DungeonStage[];
  /** paid on every full clear */
  clear: { gold: number; gems: number; items: [string, number][] };
  /** extra, the first time only */
  firstClear: { gems: number; items: [string, number][] };
}

export const DUNGEONS: Record<string, DungeonDef> = {
  hollow: {
    id: 'hollow', name: 'Mossy Hollow', mapId: 'sunmeadow', gate: 'D', npc: 'hollow_gate', theme: 'meadow',
    requiredLevel: 6, dailyLimit: 3,
    desc: 'A sunken grove under the old oaks. Its creatures have grown bold in the dark.',
    stages: [
      { name: 'Root Tunnels', enemies: [['mossbun', 8], ['gritmole', 8]], rewards: { gold: 40 } },
      { name: 'Fungus Hall', enemies: [['gloomcap', 9], ['gloomcap', 9], ['mothwisp', 9]], rewards: { gold: 60, items: [['potion', 1]] } },
      { name: 'Thorn Gallery', enemies: [['fernfawn', 10], ['sproutle', 10], ['burrowk', 10]], rewards: { gold: 80, items: [['leaf_fiber', 2]] } },
      { name: 'Heart of the Hollow', enemies: [['thornmane', 13], ['grovestag', 12]], rewards: { gold: 120 } },
    ],
    clear: { gold: 150, gems: 15, items: [['forge_stone', 1], ['great_seal', 1]] },
    firstClear: { gems: 40, items: [['ember_core', 1]] },
  },
  grotto: {
    id: 'grotto', name: 'Tidecaller Grotto', mapId: 'saltwind', gate: 'D', npc: 'grotto_gate', theme: 'coast',
    requiredLevel: 14, dailyLimit: 3,
    desc: 'Sea caves that flood at high tide. Something big sleeps at the bottom.',
    stages: [
      { name: 'Wet Steps', enemies: [['seapup', 15], ['skerrow', 15], ['shellnook', 15]], rewards: { gold: 90 } },
      { name: 'Jelly Pools', enemies: [['jellume', 16], ['jellume', 16], ['sparkeel', 16]], rewards: { gold: 110, items: [['tide_pearl', 2]] } },
      { name: 'Coral Maze', enemies: [['coralisk', 17], ['bogroar', 17], ['brinewolf', 17]], rewards: { gold: 140, items: [['hi_potion', 1]] } },
      { name: 'Storm Shelf', enemies: [['stormedusa', 18], ['squallbeak', 18], ['torrenox', 18]], rewards: { gold: 170, items: [['spark_coil', 2]] } },
      { name: 'The Drowned Throne', enemies: [['abyssurge', 21], ['brinewolf', 18], ['stormedusa', 18]], rewards: { gold: 240 } },
    ],
    clear: { gold: 300, gems: 25, items: [['forge_stone', 2], ['prime_seal', 1]] },
    firstClear: { gems: 60, items: [['tideguard_mail', 1]] },
  },
  ashen_vault: {
    id: 'ashen_vault', name: 'Ashen Vault', mapId: 'cinder_crags', gate: 'D', npc: 'ashen_gate', theme: 'meadow',
    requiredLevel: 22, dailyLimit: 3,
    desc: 'An ancient basalt vault warmed by magma veins below the Cinder Crags.',
    stages: [
      { name: 'Scorched Antechamber', enemies: [['ashhound', 23], ['craghorn', 23]], rewards: { gold: 140 } },
      { name: 'Obsidian Gallery', enemies: [['scorchwing', 24], ['kilnback', 24], ['burrowk', 24]], rewards: { gold: 170, items: [['ember_shard', 3]] } },
      { name: 'Magma Conduit', enemies: [['magmashell', 25], ['ashhound', 25], ['bouldrake', 25]], rewards: { gold: 210, items: [['hi_potion', 2]] } },
      { name: 'Cinder Crucible', enemies: [['pyrrowl', 27], ['craghorn', 27], ['scorchwing', 27]], rewards: { gold: 260, items: [['ember_core', 1]] } },
      { name: 'Heart of Basalt', enemies: [['terraclast', 30], ['magmashell', 28], ['infernox', 28]], rewards: { gold: 350 } },
    ],
    clear: { gold: 450, gems: 35, items: [['forge_stone', 3], ['ember_core', 1], ['prime_seal', 1]] },
    firstClear: { gems: 80, items: [['obsidian_maul', 1]] },
  },
  cloud_sanctum: {
    id: 'cloud_sanctum', name: 'Cloud Sanctum', mapId: 'storm_spire', gate: 'D', npc: 'cloud_gate', theme: 'coast',
    requiredLevel: 32, dailyLimit: 3,
    desc: 'A wind-carved temple perched at the edge of Stormspire Plateau.',
    stages: [
      { name: 'Gale Steps', enemies: [['voltlynx', 33], ['galehawk', 33]], rewards: { gold: 210 } },
      { name: 'Static Nave', enemies: [['stormoth', 34], ['voltusk', 34], ['squallbeak', 34]], rewards: { gold: 250, items: [['spark_coil', 3]] } },
      { name: 'Silver Arcade', enemies: [['cloudhart', 35], ['nimbram', 35], ['grovestag', 35]], rewards: { gold: 300, items: [['hi_potion', 2]] } },
      { name: 'Sky Altar', enemies: [['zephyrine', 37], ['stormedusa', 37], ['voltlynx', 37]], rewards: { gold: 360, items: [['ember_core', 1]] } },
      { name: 'Crown of Winds', enemies: [['tempestral', 40], ['lumora', 38], ['voltlynx', 38]], rewards: { gold: 480 } },
    ],
    clear: { gold: 650, gems: 45, items: [['forge_stone', 4], ['prime_seal', 2]] },
    firstClear: { gems: 100, items: [['storm_crest', 1]] },
  },
  eclipsed_rift: {
    id: 'eclipsed_rift', name: 'Eclipsed Rift', mapId: 'astral_sanctum', gate: 'D', npc: 'rift_gate', theme: 'coast',
    requiredLevel: 44, dailyLimit: 3,
    desc: 'A fractured starlit chasm where Light and Dark echoes test seasoned tamers.',
    stages: [
      { name: 'Moonless Gate', enemies: [['voidmoth', 45], ['duskhound', 45]], rewards: { gold: 320 } },
      { name: 'Starlit Bridge', enemies: [['starfin', 46], ['voidmoth', 46], ['brinewolf', 46]], rewards: { gold: 380, items: [['shade_dust', 3]] } },
      { name: 'Twilight Hall', enemies: [['duskmane', 47], ['lumora', 47], ['stormedusa', 47]], rewards: { gold: 440, items: [['mega_potion', 2]] } },
      { name: 'Mirror of Tides', enemies: [['abyssurge', 49], ['starfin', 49], ['zephyrine', 49]], rewards: { gold: 520, items: [['ember_core', 2]] } },
      { name: 'Astral Threshold', enemies: [['nocturgeist', 51], ['elderbloom', 51], ['terraclast', 51]], rewards: { gold: 620 } },
      { name: 'Heart of Eclipse', enemies: [['duskmane', 54], ['nocturgeist', 52], ['lumora', 52]], rewards: { gold: 800 } },
    ],
    clear: { gold: 950, gems: 65, items: [['forge_stone', 5], ['ember_core', 2], ['prime_seal', 2]] },
    firstClear: { gems: 150, items: [['starforged_plate', 1]] },
  },
};

/** flags.dun holds the active run as "dungeonId:nextStage". */
export function parseRun(flag: unknown): { id: string; stage: number } | null {
  if (typeof flag !== 'string') return null;
  const [id, s] = flag.split(':');
  return DUNGEONS[id] ? { id, stage: Number(s) || 0 } : null;
}
