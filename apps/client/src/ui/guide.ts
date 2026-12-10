/**
 * Quest guidance: works out where the tracked quest wants you to go next and what to do there.
 * The world scene draws an arrow toward `spot`; the tracker shows `todo` and `where`.
 */
import { MAPS, SPECIES } from '@wildbond/shared';
import type { CharacterView, MapView, QuestLogEntry } from '../api';
import { store } from '../store';

export interface Goal {
  quest: string;
  /** what to do, e.g. "Talk to Elder Maple" */
  todo: string;
  /** where, e.g. "Sunmeadow Village" or "Head east to Saltwind Coast" */
  where: string;
  /** tile on the current map to walk toward (an NPC, a patch of grass, or the exit to another map) */
  spot: { x: number; y: number; label: string; npc: boolean } | null;
}

const order = (q: QuestLogEntry) => (q.ready ? 0 : 1) * 10 + ({ main: 0, side: 1, daily: 2 })[q.kind];

/** The quest the guide follows: ready-to-hand-in first, then main story, side, daily. */
export function trackedQuest(c: CharacterView): QuestLogEntry | null {
  return c.quests.filter((q) => q.status === 'active').sort((a, b) => order(a) - order(b))[0] ?? null;
}

function findNpc(pred: (n: MapView['npcs'][number]) => boolean) {
  for (const m of Object.values(store.data.maps)) {
    const n = m.npcs.find(pred);
    if (n) return { map: m.id, x: n.x, y: n.y, name: n.name };
  }
  return null;
}

/** Encounter zones (by tile letter) that can hold what an objective asks for. */
function matchingZones(mapId: string, species?: string[], element?: string) {
  const def = MAPS[mapId];
  if (!def) return [];
  return Object.entries(def.zones)
    .filter(([, z]) => {
      const ids = z.table.map(([id]) => id);
      if (species?.length) return ids.some((id) => species.includes(id));
      if (element) return ids.some((id) => SPECIES[id]?.element === element);
      return true;
    })
    .map(([ch, z]) => ({ ch, z }));
}

/** Pick the zone best suited to the player's level: the toughest one they are ready for, else the gentlest. */
function bestZone(zones: ReturnType<typeof matchingZones>, level: number) {
  const ready = zones.filter((e) => e.z.minLevel <= level + 1).sort((a, b) => b.z.minLevel - a.z.minLevel);
  return ready[0] ?? zones.sort((a, b) => a.z.minLevel - b.z.minLevel)[0] ?? null;
}

function nearestTile(m: MapView, ch: string, from: { x: number; y: number }) {
  let best: { x: number; y: number } | null = null, bd = Infinity;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
    if (m.tiles[y][x] !== ch) continue;
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}

/** Rough compass words for a tile offset, in screen terms (the map is drawn as a diamond). */
export function compass(dx: number, dy: number) {
  const sx = dx - dy, sy = (dx + dy) * 0.5; // iso: +x goes down-right, +y goes down-left; tiles are half as tall as wide
  const ang = Math.atan2(sy, sx);
  const dirs = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  return dirs[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
}

export function currentGoal(c: CharacterView): Goal | null {
  const q = trackedQuest(c);
  if (!q) return null;
  const here = store.data.maps[c.mapId];
  const def = store.data.quests[q.id];
  let todo = '', targetMap = c.mapId, target: { x: number; y: number; label: string; npc: boolean } | null = null, where = '';

  const npcGoal = (n: ReturnType<typeof findNpc>, verb: string) => {
    if (!n) { todo = verb; return; }
    todo = `${verb} ${n.name}`;
    targetMap = n.map;
    target = { x: n.x, y: n.y, label: n.name, npc: true };
  };

  if (q.ready) {
    npcGoal(findNpc((n) => n.id === def?.turnIn), 'Return to');
    todo = `${todo} to hand in`;
  } else {
    const i = q.objectives.findIndex((o) => o.have < o.need);
    const o = def?.objectives[i];
    const left = i >= 0 ? q.objectives[i].need - q.objectives[i].have : 0;
    if (!o) return null;
    if (o.kind === 'talk') npcGoal(findNpc((n) => n.id === o.npc), 'Talk to');
    else if (o.kind === 'boss') npcGoal(findNpc((n) => n.bossId === o.boss), 'Challenge');
    else if (o.kind === 'reach') {
      todo = `Travel to ${store.data.maps[o.map]?.name ?? o.map}`;
      targetMap = o.map;
      if (o.map === c.mapId) where = 'You are here: it should complete in a moment';
    } else {
      const species = 'species' in o ? o.species : undefined, element = 'element' in o ? o.element : undefined;
      // prefer the map the objective names, then where you are, then anywhere that has a match
      const candidates = [o.map, c.mapId, ...Object.keys(store.data.maps)].filter((m): m is string => !!m);
      for (const mid of o.map ? [o.map] : candidates) {
        const z = bestZone(matchingZones(mid, species, element), c.level);
        if (!z) continue;
        targetMap = mid;
        const m = store.data.maps[mid];
        const t = m && nearestTile(m, z.ch, mid === c.mapId ? c : m.spawn);
        if (t) target = { ...t, label: z.z.name, npc: false };
        where = z.z.name;
        break;
      }
      const what = o.kind === 'catch' ? 'Catch' : 'Defeat';
      const kind = species?.length ? species.map((s) => SPECIES[s]?.name ?? s).join(' / ')
        : element ? `${element[0].toUpperCase()}${element.slice(1)} creatures` : 'wild creatures';
      todo = `${what} ${left} ${left === 1 ? kind.replace(/creatures$/, 'creature') : kind} in the tall grass`;
    }
  }

  // the goal is on another map: point at the exit that leads there
  if (targetMap !== c.mapId) {
    const mapName = store.data.maps[targetMap]?.name ?? targetMap;
    const exit = here && Object.entries(here.warps).find(([, w]) => w.map === targetMap);
    if (exit) {
      const [ex, ey] = exit[0].split(',').map(Number);
      const lock = exit[1].minLevel && c.level < exit[1].minLevel ? ` (needs level ${exit[1].minLevel})` : '';
      return { quest: q.title, todo, where: `Head ${compass(ex - c.x, ey - c.y)} to ${mapName}${lock}`, spot: { x: ex, y: ey, label: mapName, npc: false } };
    }
    return { quest: q.title, todo, where: `Use a waystone to reach ${mapName}`, spot: here?.waystone ? { ...here.waystone, label: 'Waystone', npc: true } : null };
  }
  const tgt = target as { x: number; y: number; label: string; npc: boolean } | null;
  if (tgt) {
    const d = Math.abs(tgt.x - c.x) + Math.abs(tgt.y - c.y);
    where = d <= 1 ? 'Right here' : `${where || tgt.label}, to the ${compass(tgt.x - c.x, tgt.y - c.y)}`;
  }
  return { quest: q.title, todo, where, spot: tgt };
}

// ------------------------------------------------------------------ live goal, shared by the world scene and the tracker
let latest: Goal | null = null;
const subs = new Set<(g: Goal | null) => void>();
export function publishGoal(g: Goal | null) { latest = g; subs.forEach((f) => f(g)); }
export function onGoal(f: (g: Goal | null) => void) { subs.add(f); f(latest); return () => subs.delete(f); }
