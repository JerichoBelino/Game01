import { eq, sql } from 'drizzle-orm';
import { areaName, BOSSES, isSolid, randomSeed, Rng, SUNMEADOW, tileAt, getSpecies } from '@wildbond/shared';
import type { Db } from '../../db/client.js';
import { characterStats as statsT, characters } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { addItem, inventoryCounts } from '../economy/service.js';
import { healAllCreatures, teamOf } from '../creatures/service.js';
import { healCharacter, lockCharacter } from '../characters/service.js';
import { battleView, startBossBattle, startWildBattle } from '../battles/service.js';
import { activeBattleGuard } from './guards.js';

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
export type Dir = keyof typeof DIRS;

/** Minimum time between steps, per character (server-side speed check). */
const MIN_STEP_MS = 90;
const lastStep = new Map<string, number>();

export function mapView() {
  const m = SUNMEADOW;
  return {
    id: m.id, name: m.name, width: m.width, height: m.height, tiles: m.tiles, spawn: m.spawn, solid: m.solid,
    npcs: m.npcs.map((n) => ({ ...n, ...findTile(n.char) })),
    zones: Object.fromEntries(Object.entries(m.zones).map(([k, z]) => [k, { name: z.name, minLevel: z.minLevel, maxLevel: z.maxLevel }])),
    areas: m.areas,
  };
}
function findTile(ch: string) {
  for (let y = 0; y < SUNMEADOW.height; y++) {
    const x = SUNMEADOW.tiles[y].indexOf(ch);
    if (x >= 0) return { x, y };
  }
  return { x: -1, y: -1 };
}

export async function step(db: Db, characterId: string, dir: Dir, testing = false) {
  const now = Date.now();
  if (!testing && now - (lastStep.get(characterId) ?? 0) < MIN_STEP_MS) throw new HttpError(429, 'Slow down', 'too_fast');
  lastStep.set(characterId, now);
  return db.transaction(async (tx) => {
    const c = await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    const [dx, dy] = DIRS[dir];
    const nx = c.x + dx, ny = c.y + dy;
    if (isSolid(SUNMEADOW, nx, ny)) {
      await tx.update(characters).set({ facing: dir }).where(eq(characters.id, c.id));
      return { x: c.x, y: c.y, facing: dir, moved: false, area: areaName(SUNMEADOW, c.x, c.y) };
    }
    const tile = tileAt(SUNMEADOW, nx, ny);
    const steps = c.stepsSinceEncounter + 1;
    await tx.update(characters).set({ x: nx, y: ny, facing: dir, stepsSinceEncounter: steps }).where(eq(characters.id, c.id));
    await tx.update(statsT).set({ stepsTaken: sql`${statsT.stepsTaken} + 1` }).where(eq(statsT.characterId, c.id));
    const base = { x: nx, y: ny, facing: dir, moved: true, area: areaName(SUNMEADOW, nx, ny) };

    if (tile === 'H') {
      await healAllCreatures(tx, c.id);
      await healCharacter(tx, c);
      return { ...base, lines: ['The spring\'s cool water restores you and your whole team.'], refresh: true };
    }
    const zone = SUNMEADOW.zones[tile];
    if (zone && steps >= 3) {
      const rng = new Rng(randomSeed());
      if (rng.chance(zone.rate)) {
        const b = await startWildBattle(tx, { ...c, x: nx, y: ny }, zone, rng);
        if (b) {
          await tx.update(characters).set({ stepsSinceEncounter: 0 }).where(eq(characters.id, c.id));
          return { ...base, battle: battleView(b) };
        }
      }
    }
    return base;
  });
}

export async function interact(db: Db, characterId: string, x: number, y: number) {
  return db.transaction(async (tx) => {
    const c = await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    if (Math.abs(c.x - x) + Math.abs(c.y - y) !== 1) throw new HttpError(400, 'Too far away');
    const t = tileAt(SUNMEADOW, x, y);
    const npc = SUNMEADOW.npcs.find((n) => n.char === t);
    if (t === 'S') return { lines: SUNMEADOW.signs[`${x},${y}`] ?? ['The sign is too weathered to read.'] };
    if (t === 'w') return { lines: ['The water is clear and cold. Something small darts away.'] };
    if (t === 'B') return { lines: ['A cosy cottage. Smells like fresh bread.'] };
    if (!npc) return { lines: [] };

    if (npc.role === 'evolution') {
      const team = await teamOf(tx, c.id);
      const ready = team.filter((p) => {
        const e = getSpecies(p.speciesId).evolvesTo;
        return e && p.level >= e.level;
      });
      return {
        npc: npc.name,
        lines: ready.length
          ? [`Sage Rowan: I sense change in ${ready.map((r) => r.nickname || getSpecies(r.speciesId).name).join(' and ')}. Shall we begin?`]
          : ['Sage Rowan: Creatures grow into new shapes when their bond and strength are ready.', 'Sage Rowan: Bring them to me once they reach the right level.'],
        open: 'evolution' as const,
      };
    }
    if (npc.role === 'quartermaster') {
      const inv = await inventoryCounts(tx, c.id, true);
      const seals = Math.max(0, 5 - (inv.bond_seal ?? 0));
      const potions = Math.max(0, 3 - (inv.potion ?? 0));
      const ref = { kind: 'npc_grant', refType: 'npc', refId: npc.id };
      if (seals) await addItem(tx, c.id, 'bond_seal', seals, ref);
      if (potions) await addItem(tx, c.id, 'potion', potions, ref);
      return {
        npc: npc.name,
        lines: seals || potions
          ? [`Quartermaster Bram: Running low? Here${seals ? `, ${seals} Bond Seal${seals > 1 ? 's' : ''}` : ''}${potions ? `${seals ? ' and' : ','} ${potions} Healing Draught${potions > 1 ? 's' : ''}` : ''}.`, 'Quartermaster Bram: Village supplies keep you at 5 seals and 3 draughts. The shop opens soon.']
          : ['Quartermaster Bram: You\'re well stocked. Off you go!'],
        refresh: !!(seals || potions),
      };
    }
    if (npc.role === 'elder') {
      const f = c.flags;
      const lines = f.caught_aurelion
        ? ['Elder Maple: Aurelion walks beside you… I never thought I\'d see the day.', 'Elder Maple: Other lands lie beyond these hills. The roads will open soon.']
        : f.beat_ilex
          ? ['Elder Maple: Ilex\'s badge! Then the heart of the Dusk Thicket is open to you.', 'Elder Maple: A lion of light sleeps there. Weaken it, then try to bind it.']
          : c.level < 6
            ? ['Elder Maple: Welcome to Sunmeadow, young tamer.', 'Elder Maple: Train in the meadows first. The tall grass to the west is gentle; the east is wilder.', 'Elder Maple: Your character fights beside your pets. Pick an action for each of them every turn.']
            : ['Elder Maple: You\'ve grown strong. Warden Ilex waits in the Dusk Thicket to the north-east.', 'Elder Maple: Bring a mix of elements. Ilex\'s grove is full of Earth and Lightning.'];
      return { npc: npc.name, lines };
    }
    // bosses
    const boss = BOSSES[npc.bossId!];
    if (boss.requiresFlag && !c.flags[boss.requiresFlag]) {
      return { npc: npc.name, lines: ['A wall of blinding light blocks the way. Perhaps the Warden knows how to pass.'] };
    }
    if (npc.bossId === 'aurelion' && c.flags.caught_aurelion) return { npc: npc.name, lines: ['Only warm sunlight remains here now.'] };
    const team = await teamOf(tx, c.id);
    if (!team.some((p) => p.hp > 0)) return { npc: npc.name, lines: ['Your team is too tired to fight. Rest at the spring first.'] };
    const b = await startBossBattle(tx, c, boss.id);
    return { npc: npc.name, lines: c.flags[boss.flag] && boss.id === 'ilex' ? ['Warden Ilex: A rematch? Gladly.'] : boss.intro, battle: battleView(b) };
  });
}
