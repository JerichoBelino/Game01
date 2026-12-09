import { and, eq, max, or, sql } from 'drizzle-orm';
import { ACHIEVEMENTS, BOSSES, type Metric } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { achievements, characterStats, characters, friendships, guildMembers, itemInstances, playerTrades, questProgress } from '../../db/schema.js';
import { changeCurrency } from '../economy/service.js';

/** Every number an achievement can measure, read fresh from the database. */
export async function snapshot(tx: Tx, characterId: string): Promise<Record<Metric, number>> {
  const [c] = await tx.select().from(characters).where(eq(characters.id, characterId));
  const [st] = await tx.select().from(characterStats).where(eq(characterStats.characterId, characterId));
  const count = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0);
  const n = sql<number>`count(*)::int`;
  const flags = c.flags as Record<string, unknown>;
  return {
    level: c.level,
    battlesWon: st?.battlesWon ?? 0,
    caught: st?.creaturesCaught ?? 0,
    dex: c.dexCaught.length,
    steps: st?.stepsTaken ?? 0,
    bosses: Object.values(BOSSES).filter((b) => flags[b.flag]).length,
    dungeonClears: Number(flags.dungeon_clears ?? 0),
    summons: Number(flags.summons ?? 0),
    friends: await count(tx.select({ n }).from(friendships).where(and(eq(friendships.status, 'accepted'), or(eq(friendships.a, characterId), eq(friendships.b, characterId))))),
    guild: await count(tx.select({ n }).from(guildMembers).where(eq(guildMembers.characterId, characterId))),
    trades: await count(tx.select({ n }).from(playerTrades).where(and(eq(playerTrades.status, 'completed'), or(eq(playerTrades.fromId, characterId), eq(playerTrades.toId, characterId))))),
    quests: await count(tx.select({ n }).from(questProgress).where(and(eq(questProgress.characterId, characterId), eq(questProgress.status, 'completed')))),
    enhance: Number((await tx.select({ m: max(itemInstances.enhance) }).from(itemInstances).where(eq(itemInstances.ownerId, characterId)))[0]?.m ?? 0),
  };
}

/**
 * Records progress and unlocks anything newly reached, paying its gems once.
 * The unique (character, achievement) key plus "unlocked_at IS NULL" makes the payout happen exactly once.
 */
export async function checkAchievements(tx: Tx, characterId: string) {
  const snap = await snapshot(tx, characterId);
  const rows = await tx.select().from(achievements).where(eq(achievements.characterId, characterId)).for('update');
  const have = new Map(rows.map((r) => [r.achievementId, r]));
  const unlocked: { id: string; name: string; gems: number; icon: string }[] = [];
  for (const a of ACHIEVEMENTS) {
    const value = snap[a.metric];
    const row = have.get(a.id);
    if (row?.unlockedAt) continue;
    const progress = Math.min(1, value / a.target);
    const done = value >= a.target;
    if (!row) {
      if (progress <= 0) continue;
      await tx.insert(achievements).values({ characterId, achievementId: a.id, progress, unlockedAt: done ? new Date() : null }).onConflictDoNothing();
    } else if (row.progress !== progress || done) {
      const r = await tx.update(achievements).set({ progress, ...(done ? { unlockedAt: new Date() } : {}) })
        .where(and(eq(achievements.characterId, characterId), eq(achievements.achievementId, a.id), sql`${achievements.unlockedAt} IS NULL`)).returning();
      if (!r.length) continue;
    }
    if (done) {
      if (a.gems) await changeCurrency(tx, characterId, 'gems', a.gems, { kind: 'achievement', refType: 'achievement', refId: a.id });
      unlocked.push({ id: a.id, name: a.name, gems: a.gems, icon: a.icon });
    }
  }
  return unlocked;
}

/** The achievements list for the client: every achievement with my progress. */
export async function achievementView(tx: Tx, characterId: string) {
  const snap = await snapshot(tx, characterId);
  const rows = await tx.select().from(achievements).where(eq(achievements.characterId, characterId));
  const got = new Map(rows.map((r) => [r.achievementId, r]));
  return ACHIEVEMENTS.map((a) => ({
    id: a.id, value: Math.min(snap[a.metric], a.target), target: a.target,
    unlockedAt: got.get(a.id)?.unlockedAt?.toISOString() ?? null,
  }));
}
