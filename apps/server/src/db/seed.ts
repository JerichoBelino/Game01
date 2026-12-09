import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { SPECIES, ITEMS, MAPS, BOSSES, QUESTS, DUNGEONS, findChar } from '@wildbond/shared';
import { makeDb, type Db } from './client.js';
import * as t from './schema.js';

/** Upserts all static game data from @wildbond/shared. Safe to run repeatedly. */
export async function seed(db: Db) {
  await db.transaction(async (tx) => {
    for (const m of Object.values(MAPS)) {
      await tx.insert(t.maps).values({ id: m.id, name: m.name, width: m.width, height: m.height, tiles: m.tiles })
        .onConflictDoUpdate({ target: t.maps.id, set: { name: m.name, width: m.width, height: m.height, tiles: m.tiles, updatedAt: sql`now()` } });
      await tx.delete(t.mapLocations).where(sql`${t.mapLocations.mapId} = ${m.id}`);
      const locs: (typeof t.mapLocations.$inferInsert)[] = [{ mapId: m.id, kind: 'spawn', key: 'spawn', x: m.spawn.x, y: m.spawn.y }];
      for (const [ch, z] of Object.entries(m.zones)) locs.push({ mapId: m.id, kind: 'encounter_zone', key: z.id, data: { tile: ch, ...z } });
      for (const [k, lines] of Object.entries(m.signs)) {
        const [x, y] = k.split(',').map(Number);
        locs.push({ mapId: m.id, kind: 'sign', key: k, x, y, data: { lines } });
      }
      const spring = findChar(m, 'H');
      if (spring) locs.push({ mapId: m.id, kind: 'heal', key: 'spring', x: spring.x, y: spring.y });
      for (const n of m.npcs.filter((n) => n.bossId)) {
        const p = findChar(m, n.char)!;
        locs.push({ mapId: m.id, kind: 'boss', key: n.bossId!, x: p.x, y: p.y, data: BOSSES[n.bossId!] as unknown as object });
      }
      await tx.insert(t.mapLocations).values(locs);
      for (const n of m.npcs) {
        const p = findChar(m, n.char)!;
        await tx.insert(t.npcs).values({ id: n.id, mapId: m.id, name: n.name, role: n.role, x: p.x, y: p.y, data: { bossId: n.bossId } })
          .onConflictDoUpdate({ target: t.npcs.id, set: { name: n.name, role: n.role, x: p.x, y: p.y } });
      }
    }
    for (const s of Object.values(SPECIES)) {
      const row = {
        id: s.id, name: s.name, element: s.element, rarity: s.rarity, stage: s.stage,
        baseHp: s.base.hp, baseAtk: s.base.atk, baseDef: s.base.def, baseSpd: s.base.spd,
        passive: s.passive, xpYield: s.xpYield, catchable: s.catchable, artKey: s.look, description: s.desc,
      };
      await tx.insert(t.creatures).values(row).onConflictDoUpdate({ target: t.creatures.id, set: { ...row, updatedAt: sql`now()` } });
    }
    await tx.delete(t.creatureSkills);
    await tx.delete(t.creatureEvolutions);
    for (const s of Object.values(SPECIES)) {
      const seen = new Set<string>();
      for (const [skillId, unlockLevel] of s.learnset) {
        if (seen.has(skillId)) continue;
        seen.add(skillId);
        await tx.insert(t.creatureSkills).values({ speciesId: s.id, skillId, unlockLevel });
      }
      if (s.evolvesTo) await tx.insert(t.creatureEvolutions).values({ fromSpecies: s.id, toSpecies: s.evolvesTo.species, minLevel: s.evolvesTo.level });
    }
    for (const q of Object.values(QUESTS)) {
      const row = { id: q.id, kind: q.kind, title: q.title, description: q.summary, requiredLevel: q.minLevel, npcId: q.giver, objectives: q.objectives, rewards: q.rewards };
      await tx.insert(t.quests).values(row).onConflictDoUpdate({ target: t.quests.id, set: { ...row, updatedAt: sql`now()` } });
    }
    for (const d of Object.values(DUNGEONS)) {
      const row = { id: d.id, name: d.name, requiredLevel: d.requiredLevel, dailyLimit: d.dailyLimit, stages: d.stages };
      await tx.insert(t.dungeons).values(row).onConflictDoUpdate({ target: t.dungeons.id, set: { ...row, updatedAt: sql`now()` } });
    }
    for (const i of Object.values(ITEMS)) {
      const row = { id: i.id, name: i.name, category: i.category, rarity: i.rarity, stackable: i.stackable, price: i.price, description: i.desc, data: { use: i.use, stats: i.stats, slot: i.slot } };
      await tx.insert(t.items).values(row).onConflictDoUpdate({ target: t.items.id, set: { ...row, updatedAt: sql`now()` } });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const db = makeDb(process.env.DATABASE_URL!);
  await seed(db);
  console.log(`Seeded ${Object.keys(SPECIES).length} species, ${Object.keys(ITEMS).length} items, ${Object.keys(MAPS).length} map(s), ${Object.keys(QUESTS).length} quests`);
  await db.$client.end();
}
