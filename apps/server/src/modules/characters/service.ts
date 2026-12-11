import { activeEvents } from '../live/events.js';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  characterStats, classSkillsAt, CLASSES, HEROES, getItem, isSolid, rollIvs, Rng, randomSeed, SUNMEADOW, getMap, areaName, xpToNext, MAX_CHAR_LEVEL,
  type ClassId, type ClassStats, type Appearance,
} from '@wildbond/shared';
import type { Db, Tx } from '../../db/client.js';
import {
  battles, characterEquipment, characterStats as statsT, characters, creatureStorage, itemInstances,
} from '../../db/schema.js';
import { questLog, questStates } from '../quests/service.js';
import { HttpError } from '../../middleware/errors.js';
import { addItem, changeCurrency, inventoryCounts, wallet } from '../economy/service.js';
import { creatureView, giveCreature, listCreatures } from '../creatures/service.js';
import { activeBattleGuard } from '../world/guards.js';

export type CharacterRow = typeof characters.$inferSelect;

export async function lockCharacter(tx: Tx, id: string): Promise<CharacterRow> {
  const [c] = await tx.select().from(characters).where(eq(characters.id, id)).for('update');
  if (!c) throw new HttpError(404, 'Character not found');
  return c;
}

export async function equipmentBonus(tx: Tx, characterId: string): Promise<Partial<ClassStats>> {
  const rows = await tx.select({ itemId: itemInstances.itemId, enhance: itemInstances.enhance })
    .from(characterEquipment).innerJoin(itemInstances, eq(itemInstances.id, characterEquipment.itemInstanceId))
    .where(eq(characterEquipment.characterId, characterId));
  const bonus: Partial<ClassStats> = {};
  for (const r of rows) {
    for (const [k, v] of Object.entries(getItem(r.itemId).stats ?? {})) {
      const key = k as keyof ClassStats;
      bonus[key] = (bonus[key] ?? 0) + (v as number) * (1 + r.enhance * 0.1);
    }
  }
  return bonus;
}

export async function fullStats(tx: Tx, c: CharacterRow) {
  return characterStats(c.classId as ClassId, c.level, await equipmentBonus(tx, c.id));
}

export async function createCharacter(
  db: Db, userId: string, input: { name: string; classId: string; starter: string; appearance: Appearance },
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: characters.id }).from(characters).where(eq(characters.userId, userId));
    if (existing) throw new HttpError(409, 'You already have a character');
    const [taken] = await tx.select({ id: characters.id }).from(characters).where(sql`lower(${characters.name}) = lower(${input.name})`);
    if (taken) throw new HttpError(409, 'That name is taken');
    const [c] = await tx.insert(characters).values({
      userId, name: input.name, classId: input.classId, mapId: SUNMEADOW.id, x: SUNMEADOW.spawn.x, y: SUNMEADOW.spawn.y,
      appearance: input.appearance, flags: {},
    }).returning();
    const stats = characterStats(input.classId as ClassId, 1);
    await tx.insert(statsT).values({ characterId: c.id, hp: stats.hp, mp: stats.mp });
    await tx.insert(creatureStorage).values({ characterId: c.id });
    const rng = new Rng(randomSeed());
    await giveCreature(tx, c.id, { speciesId: input.starter, level: 5, ivs: rollIvs(rng), caughtAt: 'Starter' });
    const ref = { kind: 'starter_kit', refType: 'character', refId: c.id };
    await changeCurrency(tx, c.id, 'gold', 100, ref);
    await addItem(tx, c.id, 'bond_seal', 5, ref);
    await addItem(tx, c.id, 'potion', 3, ref);
    await addItem(tx, c.id, 'wooden_blade', 1, ref);
    await addItem(tx, c.id, 'traveler_coat', 1, ref);
    // start with the starter gear worn, and full HP/MP including its bonuses
    const gear = await tx.select({ id: itemInstances.id, itemId: itemInstances.itemId }).from(itemInstances)
      .where(and(eq(itemInstances.ownerId, c.id), inArray(itemInstances.itemId, ['wooden_blade', 'traveler_coat'])));
    for (const g of gear) await tx.insert(characterEquipment).values({ characterId: c.id, slot: getItem(g.itemId).slot!, itemInstanceId: g.id });
    const full = await fullStats(tx, c);
    await tx.update(statsT).set({ hp: full.hp, mp: full.mp }).where(eq(statsT.characterId, c.id));
    return c;
  });
}

/** Everything the client needs to draw the game around the character. */
export async function characterState(db: Db, characterId: string) {
  return db.transaction(async (tx) => {
    const [c] = await tx.select().from(characters).where(eq(characters.id, characterId));
    const map = getMap(c.mapId);
    if (c.x < 0 || c.y < 0 || c.x >= map.width || c.y >= map.height || isSolid(map, c.x, c.y)) {
      c.x = map.spawn.x;
      c.y = map.spawn.y;
      await tx.update(characters).set({ x: c.x, y: c.y }).where(eq(characters.id, c.id));
    }
    const [st] = await tx.select().from(statsT).where(eq(statsT.characterId, characterId));
    const stats = await fullStats(tx, c);
    const creatures = (await listCreatures(tx, characterId)).map(creatureView);
    const [active] = await tx.select({ id: battles.id }).from(battles).where(and(eq(battles.characterId, characterId), eq(battles.status, 'active')));
    const equipRows = await tx.select({ slot: characterEquipment.slot, itemId: itemInstances.itemId, instanceId: itemInstances.id, enhance: itemInstances.enhance })
      .from(characterEquipment).innerJoin(itemInstances, eq(itemInstances.id, characterEquipment.itemInstanceId))
      .where(eq(characterEquipment.characterId, characterId));
    const equippedIds = new Set(equipRows.map((e) => e.instanceId));
    const qs = await questStates(tx, characterId);
    const invRows = await tx.select({ id: itemInstances.id, itemId: itemInstances.itemId, qty: itemInstances.qty, enhance: itemInstances.enhance })
      .from(itemInstances).where(eq(itemInstances.ownerId, characterId));
    return {
      id: c.id,
      name: c.name,
      classId: c.classId,
      className: CLASSES[c.classId as ClassId].name,
      level: c.level,
      xp: c.xp,
      xpToNext: c.level >= MAX_CHAR_LEVEL ? 0 : xpToNext(c.level),
      appearance: c.appearance,
      title: c.title,
      mapId: c.mapId,
      x: c.x,
      y: c.y,
      facing: c.facing,
      area: areaName(getMap(c.mapId), c.x, c.y),
      mapName: getMap(c.mapId).name,
      hp: Math.min(st.hp, stats.hp),
      mp: Math.min(st.mp, stats.mp),
      stats,
      skills: classSkillsAt(c.classId as ClassId, c.level),
      record: { won: st.battlesWon, lost: st.battlesLost, caught: st.creaturesCaught, steps: st.stepsTaken },
      flags: c.flags,
      dex: { seen: c.dexSeen, caught: c.dexCaught },
      wallet: await wallet(tx, characterId),
      inventory: invRows.filter((r) => !equippedIds.has(r.id)).map((r) => ({ instanceId: r.id, itemId: r.itemId, qty: r.qty, enhance: r.enhance })),
      equipment: Object.fromEntries(equipRows.map((e) => [e.slot, { instanceId: e.instanceId, itemId: e.itemId, enhance: e.enhance }])),
      counts: await inventoryCounts(tx, characterId),
      team: creatures.filter((x) => x.location === 'team'),
      den: creatures.filter((x) => x.location === 'den'),
      activeBattleId: active?.id ?? null,
      questStates: qs,
      quests: questLog(qs),
      events: await activeEvents(tx),
    };
  });
}

export async function healCharacter(tx: Tx, c: CharacterRow) {
  const s = await fullStats(tx, c);
  await tx.update(statsT).set({ hp: s.hp, mp: s.mp, updatedAt: sql`now()` }).where(eq(statsT.characterId, c.id));
}

export async function equipItem(db: Db, characterId: string, instanceId: string) {
  return db.transaction(async (tx) => {
    await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    const [inst] = await tx.select().from(itemInstances).where(and(eq(itemInstances.id, instanceId), eq(itemInstances.ownerId, characterId)));
    if (!inst) throw new HttpError(404, 'Item not found');
    const def = getItem(inst.itemId);
    if (!def.slot) throw new HttpError(400, `${def.name} cannot be equipped`);
    await tx.insert(characterEquipment).values({ characterId, slot: def.slot, itemInstanceId: inst.id })
      .onConflictDoUpdate({ target: [characterEquipment.characterId, characterEquipment.slot], set: { itemInstanceId: inst.id } });
  });
}

export async function unequipSlot(db: Db, characterId: string, slot: 'weapon' | 'armor' | 'accessory') {
  await db.transaction(async (tx) => {
    await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    await tx.delete(characterEquipment).where(and(eq(characterEquipment.characterId, characterId), eq(characterEquipment.slot, slot)));
  });
}

/** Pick a playable hero of the character's own class, once: a character that has a hero keeps it. */
export async function chooseHero(db: Db, characterId: string, heroId: string) {
  const hero = HEROES[heroId];
  if (!hero) throw new HttpError(400, 'Unknown hero');
  await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, characterId);
    if ((c.appearance as Appearance).hero) throw new HttpError(409, 'Your hero is already chosen');
    if (hero.classId !== c.classId) throw new HttpError(400, `${hero.name} is not a ${CLASSES[c.classId as ClassId].name}`);
    const appearance: Appearance = { ...hero.look, hero: hero.id };
    await tx.update(characters).set({ appearance, updatedAt: new Date() }).where(eq(characters.id, characterId));
  });
}
