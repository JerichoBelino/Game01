import { and, asc, eq, ne, sql } from 'drizzle-orm';
import {
  creatureStats, getSpecies, skillsAtLevel, xpToNext, maxLevelFor, canEvolve, applyXp, feedXp, RARITY_INFO, TEAM_SIZE, DEN_SIZE, MAX_AWAKENING, type Ivs,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters, creatureInstances } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { changeCurrency, removeItem } from '../economy/service.js';

export type CreatureRow = typeof creatureInstances.$inferSelect;

export function creatureView(c: CreatureRow) {
  const sp = getSpecies(c.speciesId);
  const stats = creatureStats(c.speciesId, c.level, c.ivs, c.awakening);
  return {
    id: c.id,
    speciesId: c.speciesId,
    name: c.nickname || sp.name,
    nickname: c.nickname,
    level: c.level,
    xp: c.xp,
    xpToNext: xpToNext(c.level),
    maxLevel: maxLevelFor(c.speciesId),
    awakening: c.awakening,
    hp: Math.min(c.hp, stats.hp),
    stats,
    ivs: c.ivs,
    skills: skillsAtLevel(c.speciesId, c.level, RARITY_INFO[sp.rarity].skillSlots),
    location: c.location,
    teamSlot: c.teamSlot,
    canEvolveTo: canEvolve(c.speciesId, c.level),
    caughtAt: c.caughtAt,
  };
}

export async function listCreatures(tx: Tx, ownerId: string, lock = false) {
  // creatures in a guild farm pen are away: no moving, trading, feeding or releasing them until they come back
  let q = tx.select().from(creatureInstances).where(and(eq(creatureInstances.ownerId, ownerId), ne(creatureInstances.location, 'farm')))
    .orderBy(asc(creatureInstances.location), asc(creatureInstances.teamSlot), asc(creatureInstances.createdAt)).$dynamic();
  if (lock) q = q.for('update');
  return q;
}

export async function teamOf(tx: Tx, ownerId: string, lock = false) {
  return (await listCreatures(tx, ownerId, lock)).filter((c) => c.location === 'team').sort((a, b) => (a.teamSlot ?? 0) - (b.teamSlot ?? 0));
}

export async function addDex(tx: Tx, characterId: string, speciesId: string, caught: boolean) {
  const one = JSON.stringify([speciesId]);
  await tx.update(characters).set({
    dexSeen: sql`CASE WHEN ${characters.dexSeen} @> ${one}::jsonb THEN ${characters.dexSeen} ELSE ${characters.dexSeen} || ${one}::jsonb END`,
    ...(caught ? { dexCaught: sql`CASE WHEN ${characters.dexCaught} @> ${one}::jsonb THEN ${characters.dexCaught} ELSE ${characters.dexCaught} || ${one}::jsonb END` } : {}),
  }).where(eq(characters.id, characterId));
}
export async function markSeen(tx: Tx, characterId: string, speciesIds: string[]) {
  for (const s of new Set(speciesIds)) await addDex(tx, characterId, s, false);
}

/** Gives a creature to a character: into the team if there is room, otherwise the den. */
export async function giveCreature(
  tx: Tx, ownerId: string, c: { speciesId: string; level: number; ivs: Ivs; hp?: number; caughtAt?: string },
) {
  const all = await listCreatures(tx, ownerId, true);
  const team = all.filter((x) => x.location === 'team');
  const den = all.filter((x) => x.location === 'den');
  const maxHp = creatureStats(c.speciesId, c.level, c.ivs).hp;
  let location: 'team' | 'den' = 'team';
  let teamSlot: number | null = null;
  if (team.length < TEAM_SIZE) {
    const used = new Set(team.map((t) => t.teamSlot));
    teamSlot = [0, 1, 2, 3, 4, 5].find((s) => !used.has(s))!;
  } else if (den.length < DEN_SIZE) location = 'den';
  else throw new HttpError(409, 'Your team and den are both full');
  const [row] = await tx.insert(creatureInstances).values({
    ownerId, speciesId: c.speciesId, level: c.level, xp: 0, hp: Math.min(maxHp, c.hp ?? maxHp), ivs: c.ivs,
    location, teamSlot, caughtAt: c.caughtAt,
  }).returning();
  await addDex(tx, ownerId, c.speciesId, true);
  return row;
}

/** Moves a creature between team and den, or to a specific team slot (swapping with whoever is there). */
export async function moveCreature(tx: Tx, ownerId: string, id: string, location: 'team' | 'den', slot?: number) {
  const all = await listCreatures(tx, ownerId, true);
  const me = all.find((c) => c.id === id);
  if (!me) throw new HttpError(404, 'Creature not found');
  const team = all.filter((c) => c.location === 'team');
  if (location === 'den') {
    if (me.location === 'den') return;
    if (team.length <= 1) throw new HttpError(409, 'Keep at least one creature on your team');
    if (all.filter((c) => c.location === 'den').length >= DEN_SIZE) throw new HttpError(409, 'Your den is full');
    await tx.update(creatureInstances).set({ location: 'den', teamSlot: null }).where(eq(creatureInstances.id, id));
    await compactTeam(tx, ownerId);
    return;
  }
  // to team
  if (me.location === 'den' && team.length >= TEAM_SIZE) {
    if (slot === undefined) throw new HttpError(409, 'Your team is full (6). Choose who to swap out.');
    const out = team.find((t) => t.teamSlot === slot);
    if (!out) throw new HttpError(400, 'No creature in that slot');
    await tx.update(creatureInstances).set({ location: 'den', teamSlot: null }).where(eq(creatureInstances.id, out.id));
    await tx.update(creatureInstances).set({ location: 'team', teamSlot: slot }).where(eq(creatureInstances.id, id));
    return;
  }
  const order = team.filter((t) => t.id !== id).sort((a, b) => (a.teamSlot ?? 0) - (b.teamSlot ?? 0)).map((t) => t.id);
  const at = Math.max(0, Math.min(slot ?? order.length, order.length));
  order.splice(at, 0, id);
  await writeOrder(tx, ownerId, order);
}

async function writeOrder(tx: Tx, ownerId: string, ids: string[]) {
  // clear slots first so the partial unique index never sees duplicates mid-update
  await tx.update(creatureInstances).set({ teamSlot: sql`${creatureInstances.teamSlot} + 100` })
    .where(and(eq(creatureInstances.ownerId, ownerId), eq(creatureInstances.location, 'team')));
  for (let i = 0; i < ids.length; i++) {
    await tx.update(creatureInstances).set({ location: 'team', teamSlot: i }).where(eq(creatureInstances.id, ids[i]));
  }
}

async function compactTeam(tx: Tx, ownerId: string) {
  const team = await teamOf(tx, ownerId);
  await writeOrder(tx, ownerId, team.map((t) => t.id));
}

export async function healAllCreatures(tx: Tx, ownerId: string) {
  const all = await listCreatures(tx, ownerId, true);
  for (const c of all) {
    const max = creatureStats(c.speciesId, c.level, c.ivs, c.awakening).hp;
    if (c.hp !== max) await tx.update(creatureInstances).set({ hp: max }).where(eq(creatureInstances.id, c.id));
  }
}

export async function evolveCreature(tx: Tx, ownerId: string, id: string) {
  const [c] = await tx.select().from(creatureInstances).where(and(eq(creatureInstances.id, id), eq(creatureInstances.ownerId, ownerId))).for('update');
  if (!c) throw new HttpError(404, 'Creature not found');
  if (c.location === 'farm') throw new HttpError(409, 'Bring it back from the guild farm first');
  const to = canEvolve(c.speciesId, c.level);
  if (!to) throw new HttpError(409, `${getSpecies(c.speciesId).name} is not ready to evolve`);
  const oldMax = creatureStats(c.speciesId, c.level, c.ivs, c.awakening).hp;
  const newMax = creatureStats(to, c.level, c.ivs, c.awakening).hp;
  const hp = Math.round((c.hp / oldMax) * newMax);
  const [row] = await tx.update(creatureInstances).set({ speciesId: to, hp, updatedAt: sql`now()` }).where(eq(creatureInstances.id, id)).returning();
  await addDex(tx, ownerId, to, true);
  return { from: c.speciesId, to, creature: row };
}

/** Releases a creature back to the wild; grants a small gold gift and prevents releasing the last team member. */
export async function releaseCreature(tx: Tx, ownerId: string, id: string) {
  const all = await listCreatures(tx, ownerId, true);
  const me = all.find((c) => c.id === id);
  if (!me) throw new HttpError(404, 'Creature not found');
  const team = all.filter((c) => c.location === 'team');
  if (me.location === 'team' && team.length <= 1) throw new HttpError(409, 'Keep at least one creature on your team');
  await tx.delete(creatureInstances).where(eq(creatureInstances.id, id));
  if (me.location === 'team') await compactTeam(tx, ownerId);
  const gift = 20 + me.level * 5;
  await changeCurrency(tx, ownerId, 'gold', gift, { kind: 'creature_release', refType: 'creature', refId: id });
  return { name: me.nickname || getSpecies(me.speciesId).name, gold: gift };
}

/** Awakens a creature (+5% all stats per rank, up to +5) using a duplicate species or an Ember Core + gold. */
export async function awakenCreature(tx: Tx, ownerId: string, id: string, sacrificeId?: string) {
  const all = await listCreatures(tx, ownerId, true);
  const c = all.find((x) => x.id === id);
  if (!c) throw new HttpError(404, 'Creature not found');
  if (c.awakening >= MAX_AWAKENING) throw new HttpError(409, `${c.nickname || getSpecies(c.speciesId).name} is already at maximum awakening`);
  const goldCost = 250 * (c.awakening + 1);
  await changeCurrency(tx, ownerId, 'gold', -goldCost, { kind: 'awaken', refType: 'creature', refId: c.id });
  if (sacrificeId) {
    if (sacrificeId === id) throw new HttpError(400, 'Cannot sacrifice the creature itself');
    const sac = all.find((x) => x.id === sacrificeId);
    if (!sac) throw new HttpError(404, 'Companion to merge not found');
    if (sac.speciesId !== c.speciesId) throw new HttpError(400, 'Choose a creature of the same species');
    const team = all.filter((x) => x.location === 'team');
    if (sac.location === 'team' && team.length <= 1) throw new HttpError(409, 'Keep at least one creature on your team');
    await tx.delete(creatureInstances).where(eq(creatureInstances.id, sac.id));
    if (sac.location === 'team') await compactTeam(tx, ownerId);
  } else {
    await removeItem(tx, ownerId, 'ember_core', 1, { kind: 'awaken', refType: 'creature', refId: c.id });
  }
  const next = c.awakening + 1;
  const oldMax = creatureStats(c.speciesId, c.level, c.ivs, c.awakening).hp;
  const newMax = creatureStats(c.speciesId, c.level, c.ivs, next).hp;
  const hp = Math.min(newMax, Math.round((c.hp / oldMax) * newMax));
  const [row] = await tx.update(creatureInstances).set({ awakening: next, hp, updatedAt: sql`now()` }).where(eq(creatureInstances.id, id)).returning();
  return { awakening: next, creature: row, goldCost };
}

/**
 * Feeds a duplicate (same species) into a creature of equal or higher level. The food leaves the roster and
 * its XP, scaled by feedXp, goes to the creature that eats it. Feeding a higher-level creature into a lower one is refused.
 */
export async function feedCreature(tx: Tx, ownerId: string, id: string, foodId: string) {
  if (id === foodId) throw new HttpError(400, 'A creature cannot eat itself');
  const all = await listCreatures(tx, ownerId, true);
  const c = all.find((x) => x.id === id);
  const food = all.find((x) => x.id === foodId);
  if (!c || !food) throw new HttpError(404, 'Creature not found');
  const name = (x: typeof c) => x.nickname || getSpecies(x.speciesId).name;
  if (food.speciesId !== c.speciesId) throw new HttpError(400, `Only another ${getSpecies(c.speciesId).name} can be fed to ${name(c)}`);
  if (food.level > c.level) throw new HttpError(400, `Feed the lower-level creature into the higher one: ${name(food)} is level ${food.level}, ${name(c)} is level ${c.level}`);
  const max = maxLevelFor(c.speciesId);
  if (c.level >= max) throw new HttpError(409, `${name(c)} is already at its maximum level`);
  const team = all.filter((x) => x.location === 'team');
  if (food.location === 'team' && team.length <= 1) throw new HttpError(409, 'Keep at least one creature on your team');
  const gain = feedXp(food.level, food.xp);
  const r = applyXp(c.level, c.xp, gain, max);
  const oldMax = creatureStats(c.speciesId, c.level, c.ivs, c.awakening).hp;
  const newMax = creatureStats(c.speciesId, r.level, c.ivs, c.awakening).hp;
  const hp = Math.min(newMax, Math.round((c.hp / oldMax) * newMax));
  await tx.delete(creatureInstances).where(eq(creatureInstances.id, food.id));
  if (food.location === 'team') await compactTeam(tx, ownerId);
  await tx.update(creatureInstances).set({ level: r.level, xp: r.xp, hp, updatedAt: sql`now()` }).where(eq(creatureInstances.id, c.id));
  const grew = r.gained ? ` and grew to level ${r.level}` : '';
  return { message: `${name(c)} (Lv ${c.level}) ate ${name(food)} (Lv ${food.level}): +${gain} XP${grew}!`, gained: r.gained };
}
