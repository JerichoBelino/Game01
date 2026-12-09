import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { getItem, ITEMS, TEAM_SIZE, DEN_SIZE, type TradeBundle } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { battles, characters, creatureInstances, currencies, friendships, guildMembers, guilds, playerTrades } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import type { CharacterRow } from '../characters/service.js';
import { addDex, listCreatures } from '../creatures/service.js';
import { addItem, changeCurrency, inventoryCounts } from '../economy/service.js';
import { takeItems } from '../economy/market.js';

export const MAX_FRIENDS = 100;
export const MAX_OPEN_TRADES = 5;
export const GUILD = { cost: 1000, minLevel: 10, maxMembers: 30 };

export async function byName(tx: Tx, name: string) {
  const [c] = await tx.select().from(characters).where(sql`lower(${characters.name}) = lower(${name.trim()})`);
  if (!c) throw new HttpError(404, `No tamer named ${name.trim()}`);
  return c;
}

// ------------------------------------------------------------------ friends
export async function friendRequest(tx: Tx, me: CharacterRow, name: string): Promise<{ message: string; other: string }> {
  const o = await byName(tx, name);
  if (o.id === me.id) throw new HttpError(400, 'You can\'t befriend yourself');
  const rows = await tx.select().from(friendships)
    .where(or(and(eq(friendships.a, me.id), eq(friendships.b, o.id)), and(eq(friendships.a, o.id), eq(friendships.b, me.id)))).for('update');
  const row = rows[0];
  if (row?.status === 'accepted') throw new HttpError(409, `${o.name} is already your friend`);
  if (row && row.a === me.id) throw new HttpError(409, `You already asked ${o.name}`);
  if (row) { // they asked first: this accepts
    await tx.update(friendships).set({ status: 'accepted', updatedAt: sql`now()` }).where(and(eq(friendships.a, o.id), eq(friendships.b, me.id)));
    return { message: `You and ${o.name} are now friends!`, other: o.id };
  }
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(friendships).where(or(eq(friendships.a, me.id), eq(friendships.b, me.id)));
  if (n >= MAX_FRIENDS) throw new HttpError(409, `Your friend list is full (${MAX_FRIENDS})`);
  await tx.insert(friendships).values({ a: me.id, b: o.id, status: 'pending' });
  return { message: `Friend request sent to ${o.name}`, other: o.id };
}

export async function friendAccept(tx: Tx, me: CharacterRow, otherId: string) {
  const r = await tx.update(friendships).set({ status: 'accepted', updatedAt: sql`now()` })
    .where(and(eq(friendships.a, otherId), eq(friendships.b, me.id), eq(friendships.status, 'pending'))).returning();
  if (!r.length) throw new HttpError(404, 'No such friend request');
}

/** Removes a friend, cancels my request, or declines theirs. */
export async function friendRemove(tx: Tx, me: CharacterRow, otherId: string) {
  const r = await tx.delete(friendships)
    .where(or(and(eq(friendships.a, me.id), eq(friendships.b, otherId)), and(eq(friendships.a, otherId), eq(friendships.b, me.id)))).returning();
  if (!r.length) throw new HttpError(404, 'Not on your list');
}

export async function friendIds(tx: Tx, me: string) {
  const rows = await tx.select().from(friendships).where(and(eq(friendships.status, 'accepted'), or(eq(friendships.a, me), eq(friendships.b, me))));
  return rows.map((r) => (r.a === me ? r.b : r.a));
}

// ------------------------------------------------------------------ guilds
export async function guildOf(tx: Tx, characterId: string) {
  const [m] = await tx.select({ guildId: guildMembers.guildId, rank: guildMembers.rank, name: guilds.name })
    .from(guildMembers).innerJoin(guilds, eq(guilds.id, guildMembers.guildId)).where(eq(guildMembers.characterId, characterId));
  return m ?? null;
}

export async function createGuild(tx: Tx, c: CharacterRow, name: string) {
  if (c.level < GUILD.minLevel) throw new HttpError(409, `Founding a guild needs level ${GUILD.minLevel}`);
  if (await guildOf(tx, c.id)) throw new HttpError(409, 'Leave your guild first');
  const clean = name.trim().replace(/\s+/g, ' ');
  const [taken] = await tx.select({ id: guilds.id }).from(guilds).where(sql`lower(${guilds.name}) = lower(${clean})`);
  if (taken) throw new HttpError(409, 'That guild name is taken');
  await changeCurrency(tx, c.id, 'gold', -GUILD.cost, { kind: 'guild_found', refType: 'guild', refId: clean });
  const [g] = await tx.insert(guilds).values({ name: clean, leaderId: c.id }).returning();
  await tx.insert(guildMembers).values({ guildId: g.id, characterId: c.id, rank: 'leader' });
  return g;
}

export async function joinGuild(tx: Tx, c: CharacterRow, name: string) {
  if (await guildOf(tx, c.id)) throw new HttpError(409, 'Leave your guild first');
  const [g] = await tx.select().from(guilds).where(sql`lower(${guilds.name}) = lower(${name.trim()})`).for('update');
  if (!g) throw new HttpError(404, 'No guild by that name');
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(guildMembers).where(eq(guildMembers.guildId, g.id));
  if (n >= GUILD.maxMembers) throw new HttpError(409, 'That guild is full');
  await tx.insert(guildMembers).values({ guildId: g.id, characterId: c.id, rank: 'member' });
  return g;
}

/** Leaves the guild. A leaving leader hands the guild to the longest-serving member; the last one out closes it. */
export async function leaveGuild(tx: Tx, c: CharacterRow) {
  const m = await guildOf(tx, c.id);
  if (!m) throw new HttpError(409, 'You are not in a guild');
  const [g] = await tx.select().from(guilds).where(eq(guilds.id, m.guildId)).for('update');
  await tx.delete(guildMembers).where(eq(guildMembers.characterId, c.id));
  const rest = await tx.select().from(guildMembers).where(eq(guildMembers.guildId, g.id)).orderBy(asc(guildMembers.joinedAt));
  if (!rest.length) { await tx.delete(guilds).where(eq(guilds.id, g.id)); return { closed: true, guild: g, newLeader: null as string | null, members: [] as string[] }; }
  let newLeader: string | null = null;
  if (g.leaderId === c.id) {
    newLeader = rest[0].characterId;
    await tx.update(guildMembers).set({ rank: 'leader' }).where(eq(guildMembers.characterId, newLeader));
    await tx.update(guilds).set({ leaderId: newLeader, updatedAt: sql`now()` }).where(eq(guilds.id, g.id));
  }
  return { closed: false, guild: g, newLeader, members: rest.map((r) => r.characterId) };
}

export async function kickMember(tx: Tx, c: CharacterRow, targetId: string) {
  const m = await guildOf(tx, c.id);
  if (!m || m.rank !== 'leader') throw new HttpError(403, 'Only the guild leader can do that');
  if (targetId === c.id) throw new HttpError(400, 'Use Leave instead');
  const r = await tx.delete(guildMembers).where(and(eq(guildMembers.guildId, m.guildId), eq(guildMembers.characterId, targetId))).returning();
  if (!r.length) throw new HttpError(404, 'Not in your guild');
  return m;
}

export async function guildMemberIds(tx: Tx, guildId: string) {
  return (await tx.select({ id: guildMembers.characterId }).from(guildMembers).where(eq(guildMembers.guildId, guildId))).map((r) => r.id);
}

// ------------------------------------------------------------------ trades
const hasStuff = (b: Partial<TradeBundle>) => !!(b.gold || b.items?.length || b.creatures?.length);

function checkItems(items: [string, number][]) {
  const seen = new Set<string>();
  for (const [id] of items) {
    const it = ITEMS[id];
    if (!it) throw new HttpError(400, `Unknown item ${id}`);
    if (it.category === 'quest') throw new HttpError(400, `${it.name} can't be traded`);
    if (seen.has(id)) throw new HttpError(400, 'List each item once');
    seen.add(id);
  }
}

/** Checks that a character could hand over a bundle right now (gold, unworn items, own creatures, keeps a team). */
async function canGive(tx: Tx, who: CharacterRow, b: Partial<TradeBundle>, lock = false) {
  const label = who.name;
  if (b.gold) {
    let q = tx.select({ amount: currencies.amount }).from(currencies).where(and(eq(currencies.characterId, who.id), eq(currencies.kind, 'gold'))).$dynamic();
    if (lock) q = q.for('update');
    const [w] = await q;
    if (Number(w?.amount ?? 0) < b.gold) throw new HttpError(409, `${label} doesn't have ${b.gold} gold`);
  }
  if (b.items?.length) {
    const counts = await inventoryCounts(tx, who.id, lock);
    for (const [id, n] of b.items) if ((counts[id] ?? 0) < n) throw new HttpError(409, `${label} doesn't have ${n} ${getItem(id).name}`);
  }
  if (b.creatures?.length) {
    const mine = await listCreatures(tx, who.id, lock);
    const ids = new Set(mine.map((m) => m.id));
    if (new Set(b.creatures).size !== b.creatures.length) throw new HttpError(400, 'List each creature once');
    for (const id of b.creatures) if (!ids.has(id)) throw new HttpError(409, `${label} no longer has that creature`);
    const teamLeft = mine.filter((m) => m.location === 'team' && !b.creatures!.includes(m.id)).length;
    if (teamLeft < 1) throw new HttpError(409, `${label} must keep at least one creature on the team`);
  }
}

export async function createTrade(tx: Tx, me: CharacterRow, to: string, offer: TradeBundle, request: Omit<TradeBundle, 'creatures'>) {
  const o = await byName(tx, to);
  if (o.id === me.id) throw new HttpError(400, 'You can\'t trade with yourself');
  if (!hasStuff(offer) && !hasStuff(request)) throw new HttpError(400, 'A trade needs something in it');
  checkItems(offer.items);
  checkItems(request.items);
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(playerTrades).where(and(eq(playerTrades.fromId, me.id), eq(playerTrades.status, 'pending')));
  if (n >= MAX_OPEN_TRADES) throw new HttpError(409, `You already have ${MAX_OPEN_TRADES} open trades`);
  await canGive(tx, me, offer);
  const [t] = await tx.insert(playerTrades).values({ fromId: me.id, toId: o.id, offer, request: { ...request, creatures: [] }, status: 'pending' }).returning();
  return { trade: t, other: o };
}

/** Accepting runs the whole swap in this transaction, re-checking both sides with their rows locked. */
export async function acceptTrade(tx: Tx, me: CharacterRow, tradeId: string) {
  const [t] = await tx.select().from(playerTrades).where(and(eq(playerTrades.id, tradeId), eq(playerTrades.toId, me.id))).for('update');
  if (!t) throw new HttpError(404, 'Trade not found');
  if (t.status !== 'pending') throw new HttpError(409, `That trade was already ${t.status}`);
  // lock both characters in id order so two crossing trades can't deadlock
  const ids = [t.fromId, t.toId].sort();
  const rows = await tx.select().from(characters).where(inArray(characters.id, ids)).orderBy(asc(characters.id)).for('update');
  const from = rows.find((r) => r.id === t.fromId)!, to = rows.find((r) => r.id === t.toId)!;
  const busy = await tx.select({ c: battles.characterId }).from(battles).where(and(inArray(battles.characterId, ids), eq(battles.status, 'active')));
  if (busy.length) throw new HttpError(409, 'One of you is in a battle; try again after it');
  const offer = t.offer as TradeBundle, request = t.request as TradeBundle;
  await canGive(tx, from, offer, true);
  await canGive(tx, to, request, true);
  const ref = { kind: 'trade', refType: 'trade', refId: t.id };
  const give = async (a: CharacterRow, b: CharacterRow, bundle: TradeBundle) => {
    if (bundle.gold) { await changeCurrency(tx, a.id, 'gold', -bundle.gold, ref); await changeCurrency(tx, b.id, 'gold', bundle.gold, ref); }
    for (const [id, n] of bundle.items) { await takeItems(tx, a.id, id, n, ref); await addItem(tx, b.id, id, n, ref); }
    if (bundle.creatures?.length) {
      const theirs = await listCreatures(tx, b.id, true);
      let team = theirs.filter((x) => x.location === 'team').length, den = theirs.length - team;
      const used = new Set(theirs.filter((x) => x.location === 'team').map((x) => x.teamSlot));
      for (const cid of bundle.creatures) {
        const [cr] = await tx.select().from(creatureInstances).where(eq(creatureInstances.id, cid));
        let location: 'team' | 'den' = 'den', teamSlot: number | null = null;
        if (team < TEAM_SIZE) { location = 'team'; teamSlot = [0, 1, 2, 3, 4, 5].find((s) => !used.has(s))!; used.add(teamSlot); team++; }
        else if (den < DEN_SIZE) den++;
        else throw new HttpError(409, `${b.name}'s team and den are full`);
        await tx.update(creatureInstances).set({ ownerId: b.id, location, teamSlot, updatedAt: sql`now()` }).where(eq(creatureInstances.id, cid));
        await addDex(tx, b.id, cr.speciesId, true);
      }
    }
  };
  await give(from, to, offer);
  await give(to, from, request);
  await tx.update(playerTrades).set({ status: 'completed', updatedAt: sql`now()` }).where(eq(playerTrades.id, t.id));
  return { trade: t, from, to };
}

export async function closeTrade(tx: Tx, me: CharacterRow, tradeId: string) {
  const [t] = await tx.select().from(playerTrades).where(and(eq(playerTrades.id, tradeId), or(eq(playerTrades.fromId, me.id), eq(playerTrades.toId, me.id)))).for('update');
  if (!t) throw new HttpError(404, 'Trade not found');
  if (t.status !== 'pending') throw new HttpError(409, `That trade was already ${t.status}`);
  const status = t.fromId === me.id ? 'cancelled' : 'declined';
  await tx.update(playerTrades).set({ status, updatedAt: sql`now()` }).where(eq(playerTrades.id, t.id));
  return { trade: t, status, other: t.fromId === me.id ? t.toId : t.fromId };
}

// ------------------------------------------------------------------ the social panel
export async function socialView(tx: Tx, me: string, isOnline: (id: string) => boolean) {
  const fr = await tx.select().from(friendships).where(or(eq(friendships.a, me), eq(friendships.b, me)));
  const otherIds = fr.map((r) => (r.a === me ? r.b : r.a));
  const g = await guildOf(tx, me);
  const memberRows = g ? await tx.select({ id: guildMembers.characterId, rank: guildMembers.rank }).from(guildMembers).where(eq(guildMembers.guildId, g.guildId)).orderBy(asc(guildMembers.joinedAt)) : [];
  const trades = await tx.select().from(playerTrades).where(or(eq(playerTrades.fromId, me), eq(playerTrades.toId, me))).orderBy(desc(playerTrades.updatedAt)).limit(20);
  const ids = [...new Set([...otherIds, ...memberRows.map((m) => m.id), ...trades.flatMap((t) => [t.fromId, t.toId])])];
  const people = ids.length ? await tx.select({ id: characters.id, name: characters.name, level: characters.level, classId: characters.classId, mapId: characters.mapId }).from(characters).where(inArray(characters.id, ids)) : [];
  const who = new Map(people.map((p) => [p.id, p]));
  const person = (id: string) => ({ ...(who.get(id) ?? { id, name: '?', level: 0, classId: '', mapId: '' }), online: isOnline(id) });
  // creature names inside pending trades, so the panel can show what is on offer
  const creatureIds = trades.filter((t) => t.status === 'pending').flatMap((t) => (t.offer as TradeBundle).creatures ?? []);
  const crs = creatureIds.length ? await tx.select({ id: creatureInstances.id, speciesId: creatureInstances.speciesId, level: creatureInstances.level, nickname: creatureInstances.nickname }).from(creatureInstances).where(inArray(creatureInstances.id, creatureIds)) : [];
  return {
    friends: fr.map((r) => ({ ...person(r.a === me ? r.b : r.a), status: r.status === 'accepted' ? 'friend' : r.a === me ? 'outgoing' : 'incoming' })),
    guild: g ? { id: g.guildId, name: g.name, rank: g.rank, members: memberRows.map((m) => ({ ...person(m.id), rank: m.rank })) } : null,
    trades: trades.filter((t) => t.status === 'pending' || Date.now() - t.updatedAt.getTime() < 864e5).map((t) => ({
      id: t.id, status: t.status, mine: t.fromId === me, from: person(t.fromId), to: person(t.toId),
      offer: t.offer as TradeBundle, request: t.request as TradeBundle, at: t.updatedAt.toISOString(),
    })),
    creatures: Object.fromEntries(crs.map((c) => [c.id, c])),
  };
}
