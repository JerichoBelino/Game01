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
};

/** flags.dun holds the active run as "dungeonId:nextStage". */
export function parseRun(flag: unknown): { id: string; stage: number } | null {
  if (typeof flag !== 'string') return null;
  const [id, s] = flag.split(':');
  return DUNGEONS[id] ? { id, stage: Number(s) || 0 } : null;
}
