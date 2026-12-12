/**
 * The guild farm. Creatures in its pens earn XP every hour (online or offline) while the shared
 * pantry has feed; the XP is stored in the pen until its owner collects it. Time is settled lazily:
 * every farm action first "ticks" the whole guild's farm up to now.
 */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import {
  applyXp, canEvolve, challengeDay, creatureStats, farmFee, farmPens, farmRate, farmXpPerHour, farmXpToNext, getSpecies, growFarm,
  GUILD_FARM, maxLevelFor, xpToNext,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters, creatureInstances, guildFarmKeepers, guildFarmPens, guildFarms, guildMembers } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { changeCurrency } from '../economy/service.js';
import type { CharacterRow } from '../characters/service.js';
import { guildOf } from './service.js';

const HOUR = 3_600_000;
type FarmRow = typeof guildFarms.$inferSelect;
type Pen = typeof guildFarmPens.$inferSelect;
type Inst = typeof creatureInstances.$inferSelect;

/** The highest level a farm creature can reach: its species cap, and never above its tamer. */
const capFor = (inst: Inst, ownerLevel: number) => Math.min(maxLevelFor(inst.speciesId), ownerLevel);
/** XP a pen can hold before it stops filling. */
const storeCap = (farmLevel: number, inst: Inst) => farmXpPerHour(farmLevel, inst.level) * GUILD_FARM.storeHours;

async function memberGuild(tx: Tx, c: CharacterRow) {
  const m = await guildOf(tx, c.id);
  if (!m) throw new HttpError(409, 'Join a guild to use its farm');
  return m;
}

/** Locks the guild's farm (making it on first use) and settles feeding and growth up to now. */
async function tick(tx: Tx, guildId: string, now = Date.now()): Promise<FarmRow> {
  await tx.insert(guildFarms).values({ guildId, feed: GUILD_FARM.startFeed }).onConflictDoNothing();
  const [farm] = await tx.select().from(guildFarms).where(eq(guildFarms.guildId, guildId)).for('update');
  const hours = Math.max(0, (now - farm.lastTick.getTime()) / HOUR);
  if (hours <= 0) return farm;
  const pens = await tx.select({ pen: guildFarmPens, inst: creatureInstances, ownerLevel: characters.level })
    .from(guildFarmPens).innerJoin(creatureInstances, eq(creatureInstances.id, guildFarmPens.instanceId))
    .innerJoin(characters, eq(characters.id, guildFarmPens.characterId))
    .where(eq(guildFarmPens.guildId, guildId)).for('update', { of: guildFarmPens });
  // creatures still growing: below their cap with room left in the pen
  const growing = pens.filter((p) => p.inst.level < capFor(p.inst, p.ownerLevel) && p.pen.stored < storeCap(farm.level, p.inst));
  const need = growing.length * hours * GUILD_FARM.feedPerHour;
  const share = need > 0 ? Math.min(1, farm.feed / need) : 1;
  let eaten = 0;
  for (const p of growing) {
    const rate = farmXpPerHour(farm.level, p.inst.level);
    const h = Math.min(hours * share, (storeCap(farm.level, p.inst) - p.pen.stored) / rate);
    if (h <= 0) continue;
    eaten += h * GUILD_FARM.feedPerHour;
    await tx.update(guildFarmPens).set({ stored: p.pen.stored + h * rate }).where(eq(guildFarmPens.instanceId, p.pen.instanceId));
  }
  const [row] = await tx.update(guildFarms).set({ feed: Math.max(0, farm.feed - eaten), lastTick: new Date(now), updatedAt: sql`now()` })
    .where(eq(guildFarms.guildId, guildId)).returning();
  return row;
}

/** Adds a line to the farm log (the newest 20 are kept). */
async function note(tx: Tx, guildId: string, text: string) {
  const entry = JSON.stringify([{ at: Date.now(), text }]);
  await tx.update(guildFarms).set({ log: sql`(${entry}::jsonb || ${guildFarms.log}) - 20` }).where(eq(guildFarms.guildId, guildId));
}

async function keeper(tx: Tx, c: CharacterRow, guildId: string) {
  await tx.insert(guildFarmKeepers).values({ characterId: c.id, guildId }).onConflictDoNothing();
  const [k] = await tx.select().from(guildFarmKeepers).where(eq(guildFarmKeepers.characterId, c.id)).for('update');
  // what you gave counts for the guild you gave it to
  if (k.guildId !== guildId) {
    const [r] = await tx.update(guildFarmKeepers).set({ guildId, given: 0 }).where(eq(guildFarmKeepers.characterId, c.id)).returning();
    return r;
  }
  return k;
}

/** Adds growth to the farm; returns a line when it levels up. */
async function grow(tx: Tx, farm: FarmRow, gain: number) {
  const g = growFarm(farm.level, farm.xp, Math.round(gain));
  await tx.update(guildFarms).set({ level: g.level, xp: g.xp }).where(eq(guildFarms.guildId, farm.guildId));
  farm.level = g.level; farm.xp = g.xp;
  return g.gained ? ` The farm grew to level ${g.level}!` : '';
}

/** Moves a pen's stored XP into its creature. Returns the level-up line, if any. */
async function collectPen(tx: Tx, pen: Pen, inst: Inst, ownerLevel: number) {
  const gain = Math.floor(pen.stored);
  if (gain <= 0) return { gain: 0, line: '' };
  const cap = capFor(inst, ownerLevel);
  const before = inst.level;
  const r = inst.level >= cap ? { level: inst.level, xp: inst.xp, gained: 0 } : applyXp(inst.level, inst.xp, gain, cap);
  let hp = inst.hp;
  if (r.gained) {
    const a = creatureStats(inst.speciesId, before, inst.ivs, inst.awakening).hp, b = creatureStats(inst.speciesId, r.level, inst.ivs, inst.awakening).hp;
    hp = Math.min(b, inst.hp + (b - a));
  }
  await tx.update(creatureInstances).set({ level: r.level, xp: r.xp, hp, updatedAt: sql`now()` }).where(eq(creatureInstances.id, inst.id));
  await tx.update(guildFarmPens).set({ stored: pen.stored - gain, earned: pen.earned + gain }).where(eq(guildFarmPens.instanceId, pen.instanceId));
  inst.level = r.level; inst.xp = r.xp;
  const name = inst.nickname || getSpecies(inst.speciesId).name;
  let line = r.gained ? `${name} reached level ${r.level}!` : '';
  if (r.gained && canEvolve(inst.speciesId, r.level) && !canEvolve(inst.speciesId, before)) line += ` ${name} is ready to evolve.`;
  return { gain, line };
}

async function myPens(tx: Tx, characterId: string) {
  return tx.select({ pen: guildFarmPens, inst: creatureInstances }).from(guildFarmPens)
    .innerJoin(creatureInstances, eq(creatureInstances.id, guildFarmPens.instanceId))
    .where(eq(guildFarmPens.characterId, characterId)).orderBy(asc(guildFarmPens.placedAt)).for('update', { of: guildFarmPens });
}

// ------------------------------------------------------------------ actions

export async function farmPlace(tx: Tx, c: CharacterRow, instanceId: string) {
  const m = await memberGuild(tx, c);
  const farm = await tick(tx, m.guildId);
  const [inst] = await tx.select().from(creatureInstances).where(and(eq(creatureInstances.id, instanceId), eq(creatureInstances.ownerId, c.id))).for('update');
  if (!inst) throw new HttpError(404, 'Creature not found');
  if (inst.location === 'farm') throw new HttpError(409, 'That creature is already in the farm');
  if (inst.location !== 'den') throw new HttpError(409, 'Only creatures in your den can go to the farm. Move it to the den first.');
  if (inst.level >= capFor(inst, c.level)) throw new HttpError(409, inst.level >= maxLevelFor(inst.speciesId) ? 'That creature is already at its highest level' : 'A farm creature cannot grow past your own level');
  const mine = await myPens(tx, c.id);
  if (mine.length >= farmPens(farm.level)) throw new HttpError(409, `Your pens are full (${farmPens(farm.level)} at farm level ${farm.level})`);
  const fee = farmFee(inst.level);
  await changeCurrency(tx, c.id, 'gold', -fee, { kind: 'farm_fee', refType: 'creature', refId: inst.id });
  await tx.update(creatureInstances).set({ location: 'farm', teamSlot: null, updatedAt: sql`now()` }).where(eq(creatureInstances.id, inst.id));
  await tx.insert(guildFarmPens).values({ instanceId: inst.id, guildId: m.guildId, characterId: c.id });
  const k = await keeper(tx, c, m.guildId);
  await tx.update(guildFarmKeepers).set({ given: k.given + fee }).where(eq(guildFarmKeepers.characterId, c.id));
  const up = await grow(tx, farm, fee * GUILD_FARM.growthPerGold);
  const name = inst.nickname || getSpecies(inst.speciesId).name;
  await note(tx, m.guildId, `${c.name} brought ${name} (Lv ${inst.level}) to the farm.${up}`);
  return `${name} settled into the farm (${fee} gold).${up}`;
}

/** Collects the stored XP of all your pens. */
export async function farmCollect(tx: Tx, c: CharacterRow) {
  const m = await memberGuild(tx, c);
  await tick(tx, m.guildId);
  let total = 0;
  const lines: string[] = [];
  for (const p of await myPens(tx, c.id)) {
    const r = await collectPen(tx, p.pen, p.inst, c.level);
    total += r.gain;
    if (r.line) lines.push(r.line);
  }
  if (!total) throw new HttpError(409, 'Nothing to collect yet');
  await note(tx, m.guildId, `${c.name} collected ${total.toLocaleString('en-US')} XP.${lines.length ? ' ' + lines.join(' ') : ''}`);
  return [`Collected ${total.toLocaleString('en-US')} XP from the farm.`, ...lines].join(' ');
}

/** Collects one pen and brings its creature back to the den. */
export async function farmTake(tx: Tx, c: CharacterRow, instanceId: string) {
  const m = await guildOf(tx, c.id);
  if (m) await tick(tx, m.guildId);
  const p = (await myPens(tx, c.id)).find((x) => x.inst.id === instanceId);
  if (!p) throw new HttpError(404, 'That creature is not in your pens');
  const r = await collectPen(tx, p.pen, p.inst, c.level);
  await tx.delete(guildFarmPens).where(eq(guildFarmPens.instanceId, instanceId));
  await tx.update(creatureInstances).set({ location: 'den', teamSlot: null, updatedAt: sql`now()` }).where(eq(creatureInstances.id, instanceId));
  const name = p.inst.nickname || getSpecies(p.inst.speciesId).name;
  if (m) await note(tx, m.guildId, `${c.name} took ${name} home.`);
  return [`${name} came back to your den${r.gain ? ` with ${r.gain.toLocaleString('en-US')} XP` : ''}.`, r.line].filter(Boolean).join(' ');
}

/** Gold for the pantry: buys feed and grows the farm. */
export async function farmDonate(tx: Tx, c: CharacterRow, gold: number) {
  if (!(GUILD_FARM.donations as readonly number[]).includes(gold)) throw new HttpError(400, 'Pick one of the donation amounts');
  const m = await memberGuild(tx, c);
  const farm = await tick(tx, m.guildId);
  await changeCurrency(tx, c.id, 'gold', -gold, { kind: 'farm_donation', refType: 'guild', refId: m.guildId });
  const feed = (gold / 100) * GUILD_FARM.feedPer100Gold;
  await tx.update(guildFarms).set({ feed: farm.feed + feed }).where(eq(guildFarms.guildId, m.guildId));
  const k = await keeper(tx, c, m.guildId);
  await tx.update(guildFarmKeepers).set({ given: k.given + gold }).where(eq(guildFarmKeepers.characterId, c.id));
  const up = await grow(tx, farm, gold * GUILD_FARM.growthPerGold);
  await note(tx, m.guildId, `${c.name} donated ${gold.toLocaleString('en-US')} gold: +${feed} feed.${up}`);
  return `You stocked the pantry with ${feed} feed.${up}`;
}

/** The free daily tend: a little feed and growth. */
export async function farmTend(tx: Tx, c: CharacterRow) {
  const m = await memberGuild(tx, c);
  const farm = await tick(tx, m.guildId);
  const k = await keeper(tx, c, m.guildId);
  const day = challengeDay();
  if (k.tendDay === day) throw new HttpError(409, 'You already tended the farm today');
  await tx.update(guildFarmKeepers).set({ tendDay: day }).where(eq(guildFarmKeepers.characterId, c.id));
  await tx.update(guildFarms).set({ feed: farm.feed + GUILD_FARM.tendFeed }).where(eq(guildFarms.guildId, m.guildId));
  const up = await grow(tx, farm, GUILD_FARM.tendGrowth);
  await note(tx, m.guildId, `${c.name} tended the farm: +${GUILD_FARM.tendFeed} feed.${up}`);
  return `You tended the farm: +${GUILD_FARM.tendFeed} feed.${up}`;
}

/** Brings all of a tamer's farm creatures home (on leaving or being removed from a guild). */
export async function farmReturnAll(tx: Tx, characterId: string, guildId: string) {
  await tick(tx, guildId);
  const [c] = await tx.select({ level: characters.level }).from(characters).where(eq(characters.id, characterId));
  for (const p of await myPens(tx, characterId)) {
    await collectPen(tx, p.pen, p.inst, c?.level ?? p.inst.level);
    await tx.delete(guildFarmPens).where(eq(guildFarmPens.instanceId, p.inst.id));
    await tx.update(creatureInstances).set({ location: 'den', teamSlot: null, updatedAt: sql`now()` }).where(eq(creatureInstances.id, p.inst.id));
  }
}

// ------------------------------------------------------------------ view

export async function farmView(tx: Tx, c: CharacterRow) {
  const m = await guildOf(tx, c.id);
  if (!m) return null;
  const farm = await tick(tx, m.guildId);
  const pens = await tx.select({ pen: guildFarmPens, inst: creatureInstances, owner: characters.name, ownerLevel: characters.level })
    .from(guildFarmPens).innerJoin(creatureInstances, eq(creatureInstances.id, guildFarmPens.instanceId))
    .innerJoin(characters, eq(characters.id, guildFarmPens.characterId))
    .where(eq(guildFarmPens.guildId, m.guildId)).orderBy(asc(guildFarmPens.placedAt));
  const growing = pens.filter((p) => p.inst.level < capFor(p.inst, p.ownerLevel) && p.pen.stored < storeCap(farm.level, p.inst)).length;
  const keepers = await tx.select({ name: characters.name, given: guildFarmKeepers.given }).from(guildFarmKeepers)
    .innerJoin(characters, eq(characters.id, guildFarmKeepers.characterId))
    .innerJoin(guildMembers, and(eq(guildMembers.characterId, guildFarmKeepers.characterId), eq(guildMembers.guildId, m.guildId)))
    .where(and(eq(guildFarmKeepers.guildId, m.guildId), sql`${guildFarmKeepers.given} > 0`)).orderBy(desc(guildFarmKeepers.given)).limit(5);
  const [k] = await tx.select().from(guildFarmKeepers).where(eq(guildFarmKeepers.characterId, c.id));
  const den = await tx.select().from(creatureInstances)
    .where(and(eq(creatureInstances.ownerId, c.id), eq(creatureInstances.location, 'den'))).orderBy(desc(creatureInstances.level));
  const pen = (p: typeof pens[number]) => {
    const cap = capFor(p.inst, p.ownerLevel);
    return {
      id: p.inst.id, speciesId: p.inst.speciesId, name: p.inst.nickname || getSpecies(p.inst.speciesId).name,
      level: p.inst.level, xp: p.inst.xp, xpToNext: xpToNext(p.inst.level), owner: p.owner,
      stored: Math.floor(p.pen.stored), storeCap: storeCap(farm.level, p.inst), perHour: farmXpPerHour(farm.level, p.inst.level),
      earned: p.pen.earned, capped: p.inst.level >= cap, capReason: p.inst.level >= maxLevelFor(p.inst.speciesId) ? 'max' : 'tamer',
    };
  };
  return {
    guildName: m.name,
    level: farm.level, xp: farm.xp, xpNext: farmXpToNext(farm.level), maxLevel: GUILD_FARM.maxLevel,
    pens: farmPens(farm.level), nextPens: farm.level < GUILD_FARM.maxLevel ? { level: [3, 6, 9].find((l) => l > farm.level) ?? null, pens: farmPens(farm.level) + 1 } : null,
    ratePct: Math.round(farmRate(farm.level) * 100),
    feed: Math.floor(farm.feed), growing, feedHours: growing ? Math.floor(farm.feed / (growing * GUILD_FARM.feedPerHour)) : null,
    tended: k?.tendDay === challengeDay(), tendFeed: GUILD_FARM.tendFeed,
    donations: GUILD_FARM.donations.map((gold) => ({ gold, feed: (gold / 100) * GUILD_FARM.feedPer100Gold })),
    mine: pens.filter((p) => p.pen.characterId === c.id).map(pen),
    others: pens.filter((p) => p.pen.characterId !== c.id).map(pen),
    keepers,
    log: (await tx.select({ log: guildFarms.log }).from(guildFarms).where(eq(guildFarms.guildId, m.guildId)))[0]?.log ?? [],
    den: den.map((d) => ({
      id: d.id, speciesId: d.speciesId, name: d.nickname || getSpecies(d.speciesId).name, level: d.level, fee: farmFee(d.level),
      blocked: d.level >= capFor(d, c.level) ? (d.level >= maxLevelFor(d.speciesId) ? 'At its highest level' : 'At your level') : null,
    })),
  };
}
export type FarmView = NonNullable<Awaited<ReturnType<typeof farmView>>>;
