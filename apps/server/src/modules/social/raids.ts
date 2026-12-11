/** Guild raids: a weekly pair of bosses whose health pools a whole guild wears down together. */
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import {
  createBattle, raidDay, raidFighters, raidOfWeek, raidPool, raidWeek, raidWeekEnds, randomSeed, RAID, RAIDS,
  type BattleState,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { battles, characters, guildMembers, guildRaidHits, guildRaids, guilds } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { addItem, changeCurrency } from '../economy/service.js';
import type { CharacterRow } from '../characters/service.js';
import { allyFighters, type Outcome } from '../battles/service.js';
import { guildOf } from './service.js';

type RaidRow = typeof guildRaids.$inferSelect;

/** This week's raid for the guild, opened (sized to the guild) on first use. */
async function weekRaid(tx: Tx, guildId: string, week = raidWeek()): Promise<RaidRow> {
  const [r] = await tx.select().from(guildRaids).where(and(eq(guildRaids.guildId, guildId), eq(guildRaids.week, week))).for('update');
  if (r) return r;
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(guildMembers).where(eq(guildMembers.guildId, guildId));
  const pool = raidPool(n);
  await tx.insert(guildRaids).values({ guildId, week, raidId: raidOfWeek(week).id, hp: [pool, pool], maxHp: [pool, pool] }).onConflictDoNothing();
  const [made] = await tx.select().from(guildRaids).where(and(eq(guildRaids.guildId, guildId), eq(guildRaids.week, week))).for('update');
  return made;
}

async function hitRow(tx: Tx, guildId: string, week: number, characterId: string) {
  const [h] = await tx.select().from(guildRaidHits)
    .where(and(eq(guildRaidHits.guildId, guildId), eq(guildRaidHits.week, week), eq(guildRaidHits.characterId, characterId))).for('update');
  return h ?? null;
}

const fightsLeftToday = (h: { day: number; dayFights: number } | null) => RAID.fightsPerDay - (h && h.day === raidDay() ? h.dayFights : 0);

/** Can this member claim the reward for that week's raid? */
const claimable = (r: RaidRow | undefined, h: { damage: number; claimed: boolean } | null) => !!r?.defeatedAt && !!h && h.damage > 0 && !h.claimed;

export async function raidView(tx: Tx, c: CharacterRow) {
  const g = await guildOf(tx, c.id);
  if (!g) return null;
  const week = raidWeek();
  const r = await weekRaid(tx, g.guildId, week);
  const def = RAIDS[r.raidId];
  const me = await hitRow(tx, g.guildId, week, c.id);
  const board = await tx.select({ name: characters.name, damage: guildRaidHits.damage, fights: guildRaidHits.fights })
    .from(guildRaidHits).innerJoin(characters, eq(characters.id, guildRaidHits.characterId))
    .where(and(eq(guildRaidHits.guildId, g.guildId), eq(guildRaidHits.week, week), gt(guildRaidHits.damage, 0)))
    .orderBy(desc(guildRaidHits.damage)).limit(30);
  // a reward from last week's raid can still be claimed after the week rolls over
  const [last] = await tx.select().from(guildRaids).where(and(eq(guildRaids.guildId, g.guildId), eq(guildRaids.week, week - 1)));
  const lastHit = last ? await hitRow(tx, g.guildId, week - 1, c.id) : null;
  const [gl] = await tx.select({ level: guilds.level }).from(guilds).where(eq(guilds.id, g.guildId));
  return {
    id: def.id, name: def.name, blurb: def.blurb, powers: def.powers,
    bosses: def.bosses.map((b, i) => ({ name: b.name, element: b.element, art: b.art, tint: b.tint, hp: r.hp[i], maxHp: r.maxHp[i] })),
    level: Math.max(8, c.level + RAID.levelsAbove),
    endsAt: raidWeekEnds(week),
    defeated: !!r.defeatedAt,
    fightsLeft: Math.max(0, fightsLeftToday(me)),
    fightsPerDay: RAID.fightsPerDay,
    turnLimit: RAID.turnLimit,
    myDamage: me?.damage ?? 0,
    canClaim: claimable(r, me) || claimable(last, lastHit),
    claimed: !!me?.claimed,
    board,
    reward: RAID.reward,
    topBonus: RAID.topBonus,
    guildLevel: gl?.level ?? 1,
  };
}

/** Uses one of today's fights and starts a raid battle against the guild's current boss health. */
export async function startRaidBattle(tx: Tx, c: CharacterRow) {
  const g = await guildOf(tx, c.id);
  if (!g) throw new HttpError(409, 'Join a guild to take part in raids');
  const week = raidWeek();
  const r = await weekRaid(tx, g.guildId, week);
  if (r.defeatedAt) throw new HttpError(409, 'Your guild already defeated this week\'s raid. A new one opens on Monday.');
  const h = await hitRow(tx, g.guildId, week, c.id);
  if (fightsLeftToday(h) <= 0) throw new HttpError(409, `You have used all ${RAID.fightsPerDay} raid fights for today. More tomorrow!`);
  const today = raidDay();
  if (h) {
    await tx.update(guildRaidHits).set({ fights: h.fights + 1, day: today, dayFights: h.day === today ? h.dayFights + 1 : 1, updatedAt: sql`now()` })
      .where(and(eq(guildRaidHits.guildId, g.guildId), eq(guildRaidHits.week, week), eq(guildRaidHits.characterId, c.id)));
  } else {
    await tx.insert(guildRaidHits).values({ guildId: g.guildId, week, characterId: c.id, fights: 1, day: today, dayFights: 1 });
  }
  const { ch, pets, active } = await allyFighters(tx, c);
  const seed = randomSeed();
  const state = createBattle({ kind: 'raid', raid: r.raidId, character: ch, pets, active, enemies: raidFighters(r.raidId, r.hp, r.maxHp, c.level), seed });
  state.raid!.guild = g.guildId;
  state.raid!.week = week;
  const [row] = await tx.insert(battles).values({ characterId: c.id, kind: 'raid', state, seed, turn: 1 }).returning();
  return row;
}

/** Ends a raid fight: whatever the result, the damage dealt comes off the guild's pools and pays gold. */
export async function settleRaid(tx: Tx, characterId: string, state: BattleState, battleId: string): Promise<Outcome> {
  const info = state.raid!;
  const def = RAIDS[info.id];
  const end = state.enemies.map((e) => e.hp);
  // Soul Link: a twin left fallen while the other stands rises again with half the health it had when you arrived
  if (info.id === 'eclipse_twins' && end.filter((x) => x <= 0).length === 1) {
    const i = end.findIndex((x) => x <= 0);
    end[i] = Math.max(1, Math.round(info.start[i] * 0.5));
  }
  const dealt = info.start.map((s, i) => Math.max(0, s - end[i]));
  const lines: string[] = [];
  let total = 0;
  let defeated = false;
  const [r] = info.guild ? await tx.select().from(guildRaids).where(and(eq(guildRaids.guildId, info.guild), eq(guildRaids.week, info.week!))).for('update') : [];
  if (r && !r.defeatedAt) {
    const hp = r.hp.map((x, i) => Math.max(0, x - dealt[i]));
    if (info.id === 'eclipse_twins' && hp.filter((x) => x <= 0).length === 1) {
      const i = hp.findIndex((x) => x <= 0);
      hp[i] = Math.max(1, Math.round(r.hp[i] * 0.5));
    }
    total = r.hp.reduce((t, x, i) => t + Math.max(0, x - hp[i]), 0);
    defeated = hp.every((x) => x <= 0);
    await tx.update(guildRaids).set({ hp, ...(defeated ? { defeatedAt: sql`now()` } : {}), updatedAt: sql`now()` })
      .where(and(eq(guildRaids.guildId, r.guildId), eq(guildRaids.week, r.week)));
    if (defeated) await tx.update(guilds).set({ level: sql`${guilds.level} + 1`, updatedAt: sql`now()` }).where(eq(guilds.id, r.guildId));
    await tx.update(guildRaidHits).set({ damage: sql`${guildRaidHits.damage} + ${total}`, updatedAt: sql`now()` })
      .where(and(eq(guildRaidHits.guildId, r.guildId), eq(guildRaidHits.week, r.week), eq(guildRaidHits.characterId, characterId)));
  }
  const gold = Math.round(total * RAID.goldPerDamage);
  if (gold > 0) await changeCurrency(tx, characterId, 'gold', gold, { kind: 'raid_fight', refType: 'battle', refId: battleId });
  if (defeated) lines.push(`${def.name} ${def.name.startsWith('The ') && def.name.endsWith('s') ? 'are' : 'is'} defeated! Your guild grows stronger.`, 'Everyone who fought can claim the raid reward in the Guild tab.');
  else if (state.status === 'lost') lines.push('Your team was overwhelmed, but every hit counts toward the guild\'s raid.');
  if (r?.defeatedAt) lines.push('Another member finished the raid first. Claim your reward in the Guild tab!');
  lines.push(`You dealt ${total} damage to ${def.name}${gold ? ` and earned ${gold} gold` : ''}.`);
  return {
    status: state.status, lines,
    rewards: { charXp: 0, petXp: {}, gold, items: [], levelUps: [], evolveReady: [], caught: [] },
    raid: { damage: total, defeated, dealt },
  };
}

/** Pays the raid reward (this week's, or last week's if it was left unclaimed). */
export async function claimRaid(tx: Tx, c: CharacterRow) {
  const g = await guildOf(tx, c.id);
  if (!g) throw new HttpError(409, 'You are not in a guild');
  for (const week of [raidWeek(), raidWeek() - 1]) {
    const [r] = await tx.select().from(guildRaids).where(and(eq(guildRaids.guildId, g.guildId), eq(guildRaids.week, week)));
    const h = r ? await hitRow(tx, g.guildId, week, c.id) : null;
    if (!claimable(r, h)) continue;
    const ranks = await tx.select({ id: guildRaidHits.characterId }).from(guildRaidHits)
      .where(and(eq(guildRaidHits.guildId, g.guildId), eq(guildRaidHits.week, week), gt(guildRaidHits.damage, 0))).orderBy(desc(guildRaidHits.damage));
    const rank = ranks.findIndex((x) => x.id === c.id);
    const bonus = RAID.topBonus[rank] ?? 0;
    const ref = { kind: 'raid_reward', refType: 'guild', refId: g.guildId };
    await changeCurrency(tx, c.id, 'gold', RAID.reward.gold, ref);
    await changeCurrency(tx, c.id, 'gems', RAID.reward.gems + bonus, ref);
    for (const [itemId, qty] of RAID.reward.items) await addItem(tx, c.id, itemId, qty, ref);
    await tx.update(guildRaidHits).set({ claimed: true, updatedAt: sql`now()` })
      .where(and(eq(guildRaidHits.guildId, g.guildId), eq(guildRaidHits.week, week), eq(guildRaidHits.characterId, c.id)));
    return `Raid reward claimed: ${RAID.reward.gold} gold, ${RAID.reward.gems + bonus} gems${bonus ? ` (including a top-${rank + 1} bonus)` : ''} and supplies!`;
  }
  throw new HttpError(409, 'There is no raid reward for you to claim');
}
