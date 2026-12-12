/**
 * The Challenge Hall: the ranked Arena (fight other tamers' teams, run by the computer), the server-wide
 * World Boss (everyone wears down one health pool; rewards by damage rank) and the endless Tower.
 */
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import {
  ARENA, BOARDS, TOWER, WORLD_BOSS, WORLD_BOSSES, arenaBot, arenaBotFighters, arenaDelta, arenaTier, arenaWeek, arenaWeekEnds,
  challengeDay, createBattle, fighterPower, randomSeed, towerFighters, towerFloor, towerReward, worldBossFighter, worldBossPool,
  worldBossRankReward, worldBossWindow, Rng, SPECIES, type BattleState, type BoardId, type Fighter,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { battles, characters, ladder, worldBossHits, worldBosses } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { addItem, changeCurrency } from '../economy/service.js';
import { lockCharacter, type CharacterRow } from '../characters/service.js';
import { allyFighters, type Outcome } from '../battles/service.js';

type LadderRow = typeof ladder.$inferSelect;
type Reward = { gold: number; gems: number; items: [string, number][] };

export interface ArenaOffer {
  id: string | null;
  seed: number;
  name: string;
  level: number;
  rating: number;
  power: number;
  classId: string;
  hero: string | null;
  /** wandering rivals: the team size and pet level they were built for */
  team?: { pets: number; petLevel: number };
}
interface ArenaLog { at: number; vs: string; won: boolean; delta: number; defending: boolean }

// ------------------------------------------------------------------ shared helpers

/** The tamer's ladder row (created on first visit), with the arena week rolled over. */
async function ladderRow(tx: Tx, characterId: string): Promise<LadderRow> {
  await tx.insert(ladder).values({ characterId, week: arenaWeek() }).onConflictDoNothing();
  const [r] = await tx.select().from(ladder).where(eq(ladder.characterId, characterId)).for('update');
  const week = arenaWeek();
  if (r.week === week) return r;
  // a new week: last week's best tier becomes this week's reward (if they fought at all)
  const played = r.wins + r.losses > 0;
  const [next] = await tx.update(ladder).set({ week, weekBest: r.rating, prevBest: played ? r.weekBest : r.prevBest, updatedAt: sql`now()` })
    .where(eq(ladder.characterId, characterId)).returning();
  return next;
}

/** Works out the team's power again (character plus the formation's pets) and stores it for the rankings. */
export async function refreshPower(tx: Tx, c: CharacterRow) {
  const { ch, pets } = await allyFighters(tx, c);
  const power = [ch, ...pets].reduce((t, f) => t + fighterPower(f), 0);
  await tx.insert(ladder).values({ characterId: c.id, week: arenaWeek(), power }).onConflictDoUpdate({ target: ladder.characterId, set: { power } });
  return power;
}

async function pay(tx: Tx, characterId: string, r: Reward, ref: { kind: string; refType: string; refId: string }) {
  if (r.gold) await changeCurrency(tx, characterId, 'gold', r.gold, ref);
  if (r.gems) await changeCurrency(tx, characterId, 'gems', r.gems, ref);
  for (const [id, n] of r.items) await addItem(tx, characterId, id, n, ref);
}

const fullHealth = (f: Fighter): Fighter => ({ ...f, hp: f.maxHp, mp: f.maxMp, statuses: [], cooldowns: {}, shield: 0, defending: false });

async function insertBattle(tx: Tx, c: CharacterRow, state: BattleState, seed: number) {
  const [row] = await tx.insert(battles).values({ characterId: c.id, kind: state.kind, state, seed, turn: 1 }).returning();
  return row;
}

// ------------------------------------------------------------------ arena

const arenaFightsLeft = (r: LadderRow) => ARENA.fightsPerDay - (r.day === challengeDay() ? r.dayFights : 0);

/** Three rivals near your rating: real tamers first, wandering rivals to fill the gaps. */
async function makeOffers(tx: Tx, c: CharacterRow, me: LadderRow): Promise<ArenaOffer[]> {
  const near = await tx.select({ id: characters.id, name: characters.name, level: characters.level, classId: characters.classId, appearance: characters.appearance, rating: ladder.rating, power: ladder.power })
    .from(ladder).innerJoin(characters, eq(characters.id, ladder.characterId))
    .where(and(sql`${ladder.characterId} <> ${c.id}`, gt(ladder.power, 0)))
    .orderBy(sql`abs(${ladder.rating} - ${me.rating})`).limit(8);
  const rng = new Rng(randomSeed());
  const picks = near.sort(() => rng.next() - 0.5).slice(0, ARENA.offers);
  const offers: ArenaOffer[] = picks.map((p) => ({
    id: p.id, seed: 0, name: p.name, level: p.level, rating: p.rating, power: p.power, classId: p.classId,
    hero: (p.appearance as { hero?: string } | null)?.hero ?? null,
  }));
  const mine = await allyFighters(tx, c);
  const team = { pets: mine.pets.length, petLevel: Math.round(mine.pets.reduce((t, p) => t + p.level, 0) / Math.max(1, mine.pets.length)) || c.level };
  while (offers.length < ARENA.offers) {
    const seed = randomSeed();
    const bot = arenaBot(seed, c.level, team);
    const rating = Math.max(0, me.rating + rng.int(-90, 90));
    const power = arenaBotFighters(bot, seed).reduce((t, f) => t + fighterPower(f), 0);
    offers.push({ id: null, seed, name: bot.name, level: c.level, rating, power, classId: bot.classId, hero: bot.look.appearance.hero, team });
  }
  return offers.sort((a, b) => b.rating - a.rating);
}

async function offersFor(tx: Tx, c: CharacterRow, r: LadderRow, fresh = false) {
  if (!fresh && (r.offers as ArenaOffer[]).length) return r.offers as ArenaOffer[];
  const offers = await makeOffers(tx, c, r);
  await tx.update(ladder).set({ offers }).where(eq(ladder.characterId, c.id));
  return offers;
}

export async function arenaView(tx: Tx, c: CharacterRow) {
  const r = await ladderRow(tx, c.id);
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(ladder).where(gt(ladder.rating, r.rating));
  const tier = arenaTier(r.rating);
  const next = ARENA.tiers.find((t) => t.min > r.rating) ?? null;
  return {
    rating: r.rating, bestRating: r.bestRating, wins: r.wins, losses: r.losses, rank: n + 1,
    tier: tier.id, nextTier: next ? { id: next.id, at: next.min } : null,
    weekBest: r.weekBest, weekEndsAt: arenaWeekEnds(arenaWeek()),
    fightsLeft: Math.max(0, arenaFightsLeft(r)), fightsPerDay: ARENA.fightsPerDay, turnLimit: ARENA.turnLimit,
    offers: await offersFor(tx, c, r),
    history: (r.history as ArenaLog[]).slice(0, 8),
    claim: r.prevBest !== null ? { tier: arenaTier(r.prevBest).id, reward: arenaTier(r.prevBest).reward } : null,
    winGold: ARENA.winGold, lossGold: ARENA.lossGold,
  };
}

export async function rerollRivals(tx: Tx, c: CharacterRow) {
  const r = await ladderRow(tx, c.id);
  await offersFor(tx, c, r, true);
}

export async function startArenaBattle(tx: Tx, c: CharacterRow, index: number) {
  const r = await ladderRow(tx, c.id);
  if (arenaFightsLeft(r) <= 0) throw new HttpError(409, `You have used all ${ARENA.fightsPerDay} arena fights for today. More tomorrow!`);
  const offer = (r.offers as ArenaOffer[])[index];
  if (!offer) throw new HttpError(409, 'That rival has left. Look for new rivals.');
  const seed = randomSeed();
  let enemies: Fighter[];
  let look: { appearance: unknown; classId: string } | null;
  if (offer.id) {
    const [foe] = await tx.select().from(characters).where(eq(characters.id, offer.id));
    if (!foe) throw new HttpError(409, 'That rival has left. Look for new rivals.');
    const F = await allyFighters(tx, foe);
    enemies = [{ ...fullHealth(F.ch), id: 'o', side: 'enemy' }, ...F.pets.map((p, i) => ({ ...fullHealth(p), id: `e${i}`, side: 'enemy' as const, instanceId: undefined }))];
    look = { appearance: foe.appearance, classId: foe.classId };
  } else {
    const bot = arenaBot(offer.seed, offer.level, offer.team);
    enemies = arenaBotFighters(bot, offer.seed);
    look = bot.look;
  }
  const today = challengeDay();
  await tx.update(ladder).set({ day: today, dayFights: r.day === today ? r.dayFights + 1 : 1, updatedAt: sql`now()` }).where(eq(ladder.characterId, c.id));
  const { ch, pets, active } = await allyFighters(tx, c);
  const state = createBattle({ kind: 'arena', character: fullHealth(ch), pets: pets.map(fullHealth), active, enemies, seed });
  state.capturable = false;
  state.arena = { id: offer.id, name: offer.name, rating: offer.rating, look };
  return insertBattle(tx, c, state, seed);
}

export async function settleArena(tx: Tx, characterId: string, state: BattleState, battleId: string): Promise<Outcome> {
  const info = state.arena!;
  const won = state.status === 'won';
  const me = await ladderRow(tx, characterId);
  const delta = arenaDelta(me.rating, info.rating, won);
  const rating = Math.max(0, me.rating + delta);
  const log = (l: unknown[], e: ArenaLog) => [e, ...(l as ArenaLog[])].slice(0, 20);
  const c = await lockCharacter(tx, characterId);
  await tx.update(ladder).set({
    rating, bestRating: Math.max(me.bestRating, rating), weekBest: Math.max(me.weekBest, rating),
    wins: me.wins + (won ? 1 : 0), losses: me.losses + (won ? 0 : 1), offers: [],
    history: log(me.history, { at: Date.now(), vs: info.name, won, delta, defending: false }), updatedAt: sql`now()`,
  }).where(eq(ladder.characterId, characterId));
  // a real defender moves half as far the other way, and hears about it
  if (info.id) {
    const d = await ladderRow(tx, info.id);
    const back = -Math.round(delta / 2);
    const dr = Math.max(0, d.rating + back);
    await tx.update(ladder).set({
      rating: dr, bestRating: Math.max(d.bestRating, dr), weekBest: Math.max(d.weekBest, dr),
      history: log(d.history, { at: Date.now(), vs: c.name, won: !won, delta: back, defending: true }), updatedAt: sql`now()`,
    }).where(eq(ladder.characterId, info.id));
  }
  const gold = won ? ARENA.winGold : ARENA.lossGold;
  await changeCurrency(tx, characterId, 'gold', gold, { kind: 'arena_fight', refType: 'battle', refId: battleId });
  const before = arenaTier(me.rating), after = arenaTier(rating);
  const lines = [won ? `You defeated ${info.name}!` : `${info.name} held the arena this time.`];
  if (after.min > before.min) lines.push(`Promoted to ${after.name}!`);
  else if (after.min < before.min) lines.push(`You dropped to ${after.name}.`);
  return {
    status: state.status, lines,
    rewards: { charXp: 0, petXp: {}, gold, items: [], levelUps: [], evolveReady: [], caught: [] },
    arena: { won, delta, rating, tier: after.id, promoted: after.min > before.min },
  };
}

export async function claimArenaWeekly(tx: Tx, c: CharacterRow) {
  const r = await ladderRow(tx, c.id);
  if (r.prevBest === null) throw new HttpError(409, 'There is no weekly arena reward to claim yet');
  const t = arenaTier(r.prevBest);
  await pay(tx, c.id, t.reward, { kind: 'arena_weekly', refType: 'ladder', refId: c.id });
  await tx.update(ladder).set({ prevBest: null, updatedAt: sql`now()` }).where(eq(ladder.characterId, c.id));
  return `${t.name} weekly reward claimed: ${t.reward.gold} gold, ${t.reward.gems} gems and supplies!`;
}

// ------------------------------------------------------------------ world boss

/** This appearance's boss row, sized to how many tamers have been around lately. */
async function bossRow(tx: Tx, n: number, bossId: string) {
  const [r] = await tx.select().from(worldBosses).where(eq(worldBosses.window, n)).for('update');
  if (r) return r;
  const [{ k }] = await tx.select({ k: sql<number>`count(*)::int` }).from(characters).where(sql`${characters.updatedAt} > now() - interval '3 days'`);
  const pool = worldBossPool(k);
  await tx.insert(worldBosses).values({ window: n, bossId, hp: pool, maxHp: pool }).onConflictDoNothing();
  const [made] = await tx.select().from(worldBosses).where(eq(worldBosses.window, n)).for('update');
  return made;
}

async function bossHit(tx: Tx, n: number, characterId: string) {
  const [h] = await tx.select().from(worldBossHits).where(and(eq(worldBossHits.window, n), eq(worldBossHits.characterId, characterId))).for('update');
  return h ?? null;
}

const bossBoard = (tx: Tx, n: number, limit = 20) => tx.select({ name: characters.name, id: characters.id, damage: worldBossHits.damage, fights: worldBossHits.fights })
  .from(worldBossHits).innerJoin(characters, eq(characters.id, worldBossHits.characterId))
  .where(and(eq(worldBossHits.window, n), gt(worldBossHits.damage, 0))).orderBy(desc(worldBossHits.damage)).limit(limit);

/** Unclaimed rewards from appearances that are over (it left, or it fell). */
async function unclaimed(tx: Tx, characterId: string, now = Date.now()) {
  const cur = worldBossWindow(now);
  const rows = await tx.select({ window: worldBossHits.window, damage: worldBossHits.damage, defeatedAt: worldBosses.defeatedAt, bossId: worldBosses.bossId })
    .from(worldBossHits).innerJoin(worldBosses, eq(worldBosses.window, worldBossHits.window))
    .where(and(eq(worldBossHits.characterId, characterId), eq(worldBossHits.claimed, false), gt(worldBossHits.damage, 0)));
  const out: { window: number; bossId: string; rank: number; slain: boolean; reward: Reward }[] = [];
  for (const r of rows) {
    const over = r.window < cur.n || !cur.open || !!r.defeatedAt;
    if (!over) continue;
    const [{ ahead }] = await tx.select({ ahead: sql<number>`count(*)::int` }).from(worldBossHits)
      .where(and(eq(worldBossHits.window, r.window), gt(worldBossHits.damage, r.damage)));
    const rank = ahead + 1;
    const base = worldBossRankReward(rank).reward;
    const slain = !!r.defeatedAt;
    out.push({ window: r.window, bossId: r.bossId, rank, slain, reward: { gold: base.gold + (slain ? WORLD_BOSS.slainBonus.gold : 0), gems: base.gems + (slain ? WORLD_BOSS.slainBonus.gems : 0), items: base.items } });
  }
  return out;
}

export async function worldBossView(tx: Tx, c: CharacterRow) {
  const w = worldBossWindow();
  const def = WORLD_BOSSES[w.bossId];
  const row = w.open ? await bossRow(tx, w.n, w.bossId) : (await tx.select().from(worldBosses).where(eq(worldBosses.window, w.n)))[0];
  const me = row ? await bossHit(tx, w.n, c.id) : null;
  const board = row ? await bossBoard(tx, w.n) : [];
  const nextBoss = WORLD_BOSSES[worldBossWindow(w.next).bossId];
  return {
    id: def.id, name: def.name, title: def.title, element: def.element, art: def.art, tint: def.tint, intro: def.intro, powers: def.powers,
    level: Math.max(8, c.level + WORLD_BOSS.levelsAbove),
    open: w.open && !row?.defeatedAt, defeated: !!row?.defeatedAt, startsAt: w.startsAt, endsAt: w.endsAt, nextAt: w.next,
    next: { id: nextBoss.id, name: nextBoss.name, title: nextBoss.title, art: nextBoss.art, element: nextBoss.element },
    hp: row?.hp ?? 0, maxHp: row?.maxHp ?? 0,
    fightsLeft: Math.max(0, WORLD_BOSS.fightsPerWindow - (me?.fights ?? 0)), fightsPerWindow: WORLD_BOSS.fightsPerWindow, turnLimit: WORLD_BOSS.turnLimit,
    myDamage: me?.damage ?? 0,
    myRank: me && me.damage > 0 ? board.findIndex((b) => b.id === c.id) + 1 || null : null,
    board: board.map(({ id: _id, ...b }) => b),
    ranks: WORLD_BOSS.ranks.map((r) => ({ label: r.label, reward: r.reward })), slainBonus: WORLD_BOSS.slainBonus,
    claims: (await unclaimed(tx, c.id)).map((u) => ({ ...u, name: WORLD_BOSSES[u.bossId]?.name ?? u.bossId })),
    schedule: Array.from({ length: 3 }, (_, i) => { const x = worldBossWindow(w.next + i * WORLD_BOSS.everyHours * 3_600_000); return { at: x.startsAt, name: WORLD_BOSSES[x.bossId].name }; }),
  };
}

export async function startWorldBossBattle(tx: Tx, c: CharacterRow) {
  const w = worldBossWindow();
  if (!w.open) throw new HttpError(409, 'The world boss is not here right now. Check the schedule for its next appearance.');
  const row = await bossRow(tx, w.n, w.bossId);
  if (row.defeatedAt) throw new HttpError(409, 'The world boss has already fallen. It will return at the next appearance.');
  const h = await bossHit(tx, w.n, c.id);
  if (h && h.fights >= WORLD_BOSS.fightsPerWindow) throw new HttpError(409, `You have used all ${WORLD_BOSS.fightsPerWindow} fights against this appearance.`);
  if (h) await tx.update(worldBossHits).set({ fights: h.fights + 1, updatedAt: sql`now()` }).where(and(eq(worldBossHits.window, w.n), eq(worldBossHits.characterId, c.id)));
  else await tx.insert(worldBossHits).values({ window: w.n, characterId: c.id, fights: 1 });
  const { ch, pets, active } = await allyFighters(tx, c);
  const seed = randomSeed();
  const state = createBattle({ kind: 'worldboss', raid: w.bossId, character: fullHealth(ch), pets: pets.map(fullHealth), active, enemies: [worldBossFighter(w.bossId, row.hp, row.maxHp, c.level)], seed });
  state.capturable = false;
  state.raid!.window = w.n;
  return insertBattle(tx, c, state, seed);
}

export async function settleWorldBoss(tx: Tx, characterId: string, state: BattleState, battleId: string): Promise<Outcome> {
  const info = state.raid!;
  const def = WORLD_BOSSES[info.id];
  const dealt = Math.max(0, info.start[0] - Math.max(0, state.enemies[0]?.hp ?? 0));
  const [r] = await tx.select().from(worldBosses).where(eq(worldBosses.window, info.window!)).for('update');
  let total = 0;
  let defeated = false;
  const lines: string[] = [];
  if (r && !r.defeatedAt) {
    const hp = Math.max(0, r.hp - dealt);
    total = r.hp - hp;
    defeated = hp <= 0;
    await tx.update(worldBosses).set({ hp, ...(defeated ? { defeatedAt: sql`now()` } : {}), updatedAt: sql`now()` }).where(eq(worldBosses.window, r.window));
    await tx.update(worldBossHits).set({ damage: sql`${worldBossHits.damage} + ${total}`, updatedAt: sql`now()` })
      .where(and(eq(worldBossHits.window, r.window), eq(worldBossHits.characterId, characterId)));
  } else if (r?.defeatedAt) lines.push(`Someone else landed the final blow on ${def.name} first!`);
  const gold = Math.round(total * WORLD_BOSS.goldPerDamage);
  if (gold > 0) await changeCurrency(tx, characterId, 'gold', gold, { kind: 'worldboss_fight', refType: 'battle', refId: battleId });
  if (defeated) lines.push(`${def.name} falls! The whole server shares the victory.`, 'Claim your ranked reward in the Challenge Hall.');
  else if (state.status === 'lost') lines.push(`${def.name} overwhelmed your team, but every hit counts.`);
  lines.push(`You dealt ${total.toLocaleString()} damage${gold ? ` and earned ${gold.toLocaleString()} gold` : ''}.`);
  return {
    status: state.status, lines,
    rewards: { charXp: 0, petXp: {}, gold, items: [], levelUps: [], evolveReady: [], caught: [] },
    raid: { damage: total, defeated, dealt: [total] },
  };
}

export async function claimWorldBoss(tx: Tx, c: CharacterRow) {
  const list = await unclaimed(tx, c.id);
  if (!list.length) throw new HttpError(409, 'There is no world boss reward for you to claim yet');
  const sum: Reward = { gold: 0, gems: 0, items: [] };
  for (const u of list) {
    await pay(tx, c.id, u.reward, { kind: 'worldboss_reward', refType: 'world_boss', refId: String(u.window) });
    await tx.update(worldBossHits).set({ claimed: true, updatedAt: sql`now()` }).where(and(eq(worldBossHits.window, u.window), eq(worldBossHits.characterId, c.id)));
    sum.gold += u.reward.gold;
    sum.gems += u.reward.gems;
  }
  const best = Math.min(...list.map((u) => u.rank));
  return `World boss reward${list.length > 1 ? 's' : ''} claimed: ${sum.gold.toLocaleString()} gold and ${sum.gems} gems (best rank #${best})!`;
}

// ------------------------------------------------------------------ tower

export async function towerView(tx: Tx, c: CharacterRow) {
  const r = await ladderRow(tx, c.id);
  const floor = r.tower + 1;
  const f = towerFloor(floor);
  const milestones = Array.from({ length: 40 }, (_, i) => floor + i).filter((x) => x % 5 === 0).slice(0, 3)
    .map((x) => ({ floor: x, reward: towerReward(x) }));
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(ladder).where(gt(ladder.tower, r.tower));
  return {
    best: r.tower, rank: r.tower > 0 ? n + 1 : null,
    next: { floor, element: f.element, guardian: f.guardian, level: f.level, enemies: f.enemies.map(([id, lv], i) => ({ speciesId: id, name: `${f.guardian && i === 0 ? 'Guardian ' : ''}${SPECIES[id].name}`, level: lv, guardian: f.guardian && i === 0 })), reward: towerReward(floor) },
    milestones, guardianEvery: TOWER.guardianEvery,
  };
}

export async function startTowerBattle(tx: Tx, c: CharacterRow) {
  const r = await ladderRow(tx, c.id);
  const floor = r.tower + 1;
  const { ch, pets, active } = await allyFighters(tx, c);
  const seed = randomSeed();
  const state = createBattle({ kind: 'tower', tower: floor, character: fullHealth(ch), pets: pets.map(fullHealth), active, enemies: towerFighters(floor), seed });
  state.capturable = false;
  return insertBattle(tx, c, state, seed);
}

/** A cleared floor: the climb moves up one, and the first-clear reward is paid. */
export async function towerCleared(tx: Tx, characterId: string, floor: number, battleId: string) {
  const r = await ladderRow(tx, characterId);
  if (floor !== r.tower + 1) return { lines: [] as string[], reward: null };
  await tx.update(ladder).set({ tower: floor, updatedAt: sql`now()` }).where(eq(ladder.characterId, characterId));
  const reward = towerReward(floor);
  await pay(tx, characterId, reward, { kind: 'tower_floor', refType: 'battle', refId: battleId });
  return { lines: [`Floor ${floor} cleared!${floor % TOWER.guardianEvery === 0 ? ' The guardian falls.' : ''} The stairs to floor ${floor + 1} open.`], reward };
}

// ------------------------------------------------------------------ rankings

export async function rankings(tx: Tx, board: BoardId, c: CharacterRow) {
  if (!BOARDS.some((b) => b.id === board)) throw new HttpError(404, 'Unknown ranking');
  if (board === 'power') {
    await refreshPower(tx, c);
    // fill in tamers who never opened the hall, and refresh day-old numbers, a few at a time
    const stale = await tx.select().from(characters).leftJoin(ladder, eq(ladder.characterId, characters.id))
      .where(sql`${ladder.characterId} is null or ${ladder.updatedAt} < now() - interval '1 day'`).orderBy(desc(characters.level)).limit(40);
    for (const row of stale) {
      await refreshPower(tx, row.characters);
      await tx.update(ladder).set({ updatedAt: sql`now()` }).where(eq(ladder.characterId, row.characters.id));
    }
  }
  const base = { id: characters.id, name: characters.name, level: characters.level, classId: characters.classId, appearance: characters.appearance };
  let rows: { id: string; name: string; level: number; classId: string; appearance: unknown; value: number }[];
  let mine: number;
  const valueOf = {
    level: sql<number>`${characters.level}`,
    pets: sql<number>`jsonb_array_length(${characters.dexCaught})`,
    power: sql<number>`${ladder.power}`,
    arena: sql<number>`${ladder.rating}`,
    tower: sql<number>`${ladder.tower}`,
  }[board];
  if (board === 'level' || board === 'pets') {
    const order = board === 'level' ? [desc(characters.level), desc(characters.xp)] : [desc(valueOf)];
    rows = await tx.select({ ...base, value: valueOf }).from(characters).orderBy(...order, characters.name).limit(50);
    const [me] = await tx.select({ v: valueOf }).from(characters).where(eq(characters.id, c.id));
    mine = me.v;
  } else {
    const where = board === 'arena' ? sql`(${ladder.wins} + ${ladder.losses}) > 0` : sql`${valueOf} > 0`;
    rows = await tx.select({ ...base, value: valueOf }).from(ladder).innerJoin(characters, eq(characters.id, ladder.characterId))
      .where(where).orderBy(desc(valueOf), characters.name).limit(50);
    const [me] = await tx.select({ v: valueOf }).from(ladder).innerJoin(characters, eq(characters.id, ladder.characterId)).where(eq(ladder.characterId, c.id));
    mine = me?.v ?? 0;
  }
  // your place, even outside the top 50
  const [{ ahead }] = board === 'level' || board === 'pets'
    ? await tx.select({ ahead: sql<number>`count(*)::int` }).from(characters).where(sql`${valueOf} > ${mine}`)
    : await tx.select({ ahead: sql<number>`count(*)::int` }).from(ladder).innerJoin(characters, eq(characters.id, ladder.characterId)).where(sql`${valueOf} > ${mine}`);
  const listed = board === 'level' || board === 'pets' || mine > 0;
  const myRank = rows.findIndex((r) => r.id === c.id) + 1 || (listed ? ahead + 1 : null);
  return {
    board,
    rows: rows.map((r, i) => ({ rank: i + 1, name: r.name, level: r.level, classId: r.classId, hero: (r.appearance as { hero?: string } | null)?.hero ?? null, value: Number(r.value), me: r.id === c.id })),
    me: { rank: myRank, value: Number(mine ?? 0) },
  };
}
