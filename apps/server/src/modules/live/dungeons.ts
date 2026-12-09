import { and, eq, sql } from 'drizzle-orm';
import { DUNGEONS, getItem, parseRun, questDay, type DungeonDef } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters, dungeonProgress } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import type { CharacterRow } from '../characters/service.js';
import { addItem, changeCurrency } from '../economy/service.js';
import { requireNear } from '../economy/market.js';

export function getDungeon(id: string): DungeonDef {
  const d = DUNGEONS[id];
  if (!d) throw new HttpError(404, 'Unknown dungeon');
  return d;
}

/** Progress row with today's entry count (it resets when the UTC day changes). */
export async function progressOf(tx: Tx, characterId: string, dungeonId: string, lock = false) {
  let q = tx.select().from(dungeonProgress).where(and(eq(dungeonProgress.characterId, characterId), eq(dungeonProgress.dungeonId, dungeonId))).$dynamic();
  if (lock) q = q.for('update');
  const [row] = await q;
  const today = questDay();
  const sameDay = row?.lastEntry ? questDay(row.lastEntry) === today : false;
  return { row, bestStage: row?.bestStage ?? 0, entriesToday: sameDay ? row!.entriesToday : 0 };
}

export async function dungeonInfo(tx: Tx, c: CharacterRow, id: string) {
  const d = getDungeon(id);
  const p = await progressOf(tx, c.id, id);
  const run = parseRun(c.flags.dun);
  return {
    id: d.id, name: d.name, desc: d.desc, requiredLevel: d.requiredLevel, dailyLimit: d.dailyLimit,
    entriesLeft: Math.max(0, d.dailyLimit - p.entriesToday), bestStage: p.bestStage, cleared: p.bestStage >= d.stages.length,
    stages: d.stages.map((s) => ({ name: s.name, enemies: s.enemies, rewards: s.rewards })),
    clear: d.clear, firstClear: d.firstClear, run: run?.id === id ? run : null,
  };
}

/** Uses one of today's entries and marks the run as started at stage 0. The caller starts the battle. */
export async function enterDungeon(tx: Tx, c: CharacterRow, id: string) {
  const d = getDungeon(id);
  requireNear(c, d.npc, d.name);
  if (parseRun(c.flags.dun)) throw new HttpError(409, 'You are already inside a dungeon');
  if (c.level < d.requiredLevel) throw new HttpError(409, `${d.name} needs level ${d.requiredLevel}`);
  const p = await progressOf(tx, c.id, id, true);
  if (p.entriesToday >= d.dailyLimit) throw new HttpError(409, `No entries left today (${d.dailyLimit} per day). Come back tomorrow.`);
  const now = new Date();
  await tx.insert(dungeonProgress).values({ characterId: c.id, dungeonId: id, bestStage: 0, entriesToday: 1, lastEntry: now })
    .onConflictDoUpdate({ target: [dungeonProgress.characterId, dungeonProgress.dungeonId], set: { entriesToday: p.entriesToday + 1, lastEntry: now } });
  await setRun(tx, c, `${id}:0`);
}

async function setRun(tx: Tx, c: CharacterRow, run: string | null) {
  const flags = { ...c.flags };
  if (run) flags.dun = run; else delete flags.dun;
  await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
  c.flags = flags;
}

export async function leaveRun(tx: Tx, c: CharacterRow) {
  if (!parseRun(c.flags.dun)) throw new HttpError(409, 'You are not in a dungeon');
  await setRun(tx, c, null);
}

/**
 * Called from finishBattle for dungeon battles. Pays the stage reward, then either moves the run on
 * or, after the last stage, pays the clear (and first-clear) rewards.
 */
export async function dungeonStageDone(tx: Tx, c: CharacterRow, dungeon: { id: string; stage: number }, won: boolean, battleId: string) {
  const d = getDungeon(dungeon.id);
  const p = await progressOf(tx, c.id, d.id, true);
  const cleared = won ? dungeon.stage + 1 : dungeon.stage;
  if (cleared > p.bestStage) await tx.update(dungeonProgress).set({ bestStage: cleared }).where(and(eq(dungeonProgress.characterId, c.id), eq(dungeonProgress.dungeonId, d.id)));
  if (!won) { await setRun(tx, c, null); return { lines: [`You were driven out of ${d.name} on stage ${dungeon.stage + 1}.`], next: null as number | null, rewards: [] as string[] }; }
  const ref = { kind: 'dungeon_reward', refType: 'battle', refId: battleId };
  const stage = d.stages[dungeon.stage];
  const got: string[] = [];
  const pay = async (gold: number, gems: number, items: [string, number][]) => {
    if (gold) { await changeCurrency(tx, c.id, 'gold', gold, ref); got.push(`${gold} gold`); }
    if (gems) { await changeCurrency(tx, c.id, 'gems', gems, ref); got.push(`${gems} gems`); }
    for (const [id, n] of items) { await addItem(tx, c.id, id, n, ref); got.push(`${n} ${getItem(id).name}`); }
  };
  await pay(stage.rewards.gold, 0, stage.rewards.items ?? []);
  const last = dungeon.stage + 1 >= d.stages.length;
  if (!last) {
    await setRun(tx, c, `${d.id}:${dungeon.stage + 1}`);
    return { lines: [`Stage ${dungeon.stage + 1} of ${d.stages.length} cleared: ${stage.name}.`], next: dungeon.stage + 1, rewards: got };
  }
  const first = p.bestStage < d.stages.length;
  await pay(d.clear.gold, d.clear.gems, d.clear.items);
  if (first) await pay(0, d.firstClear.gems, d.firstClear.items);
  const flags: CharacterRow['flags'] = { ...c.flags, dungeon_clears: Number(c.flags.dungeon_clears ?? 0) + 1 };
  delete flags.dun;
  await tx.update(characters).set({ flags, updatedAt: sql`now()` }).where(eq(characters.id, c.id));
  c.flags = flags;
  return { lines: [`${d.name} cleared!${first ? ' A first-clear bonus waits in the treasure chest.' : ''}`], next: null, rewards: got };
}
