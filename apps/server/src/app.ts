import express, { Router, type RequestHandler } from 'express';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { hash, verify } from '@node-rs/argon2';
import { and, eq, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import {
  registerSchema, loginSchema, createCharacterSchema, stepSchema, interactSchema, battleActionsSchema,
  moveCreatureSchema, renameCreatureSchema, awakenCreatureSchema, feedCreatureSchema, useItemSchema, SPECIES, SKILLS, CLASSES, ITEMS, STATUS_INFO, PASSIVES,
  creatureStats, getItem, findChar, getMap, BOSSES, QUESTS, travelSchema,
  shopTradeSchema, craftSchema, enhanceSchema, buyStonesSchema, summonSchema, SHOPS, RECIPES, SUMMON,
  nameSchema, idSchema, tradeSchema, guildCreateSchema, formationIdSchema, formationPlaceSchema,
  encounterSchema, bankDepositSchema, bankWithdrawSchema,
} from '@wildbond/shared';
import type { Db } from './db/client.js';
import { characterStats as statsT, characters, creatureInstances, guildMembers, guilds, users } from './db/schema.js';
import type { Config } from './config.js';
import { errorHandler, HttpError, notFoundHandler } from './middleware/errors.js';
import { requireCharacter, requireJson, requireUser, Sessions } from './middleware/auth.js';
import { body } from './middleware/validate.js';
import { characterState, chooseHero, createCharacter, equipItem, fullStats, lockCharacter, unequipSlot } from './modules/characters/service.js';
import { awakenCreature, evolveCreature, feedCreature, moveCreature, releaseCreature } from './modules/creatures/service.js';
import { allMapViews, enterTavern, interact, roamingEncounter, step, travel } from './modules/world/service.js';
import { abandonQuest, acceptQuest } from './modules/quests/service.js';
import { bountyView, claimBounty } from './modules/quests/bounties.js';
import { bankDeposit, bankView, bankWithdraw } from './modules/economy/bank.js';
import { activeBattle, battleView, getBattle, submitRound } from './modules/battles/service.js';
import { removeItem } from './modules/economy/service.js';
import { activeBattleGuard } from './modules/world/guards.js';
import { acceptChallenge, challenge, CHALLENGE_MS, declineChallenge, duelists, duelView, forfeitDuel, nudgeDuel, submitDuel, type DuelRound } from './modules/duels/service.js';
import { buy, buyStones, craft, enhance, sell, summon } from './modules/economy/market.js';
import {
  acceptTrade, closeTrade, createGuild, createTrade, friendAccept, friendRemove, friendRequest, guildMemberIds, guildOf, joinGuild, kickMember, leaveGuild, socialView,
} from './modules/social/service.js';
import {
  inspectPlayer, partyAccept, partyDecline, partyInvite, partyKick, partyLeave, partyMemberIds, partyView,
} from './modules/social/party.js';
import { noRealtime, type Realtime } from './realtime/types.js';
import { achievementView, checkAchievements } from './modules/live/achievements.js';
import { dungeonInfo, enterDungeon, leaveRun } from './modules/live/dungeons.js';
import { claimRaid, raidView, startRaidBattle } from './modules/social/raids.js';
import { claimCoopReward, coopState, startCoopBattle, startCoopRun } from './modules/social/coop.js';
import { mountsView, toggleMount, unlockMount } from './modules/world/mounts.js';
import { cosmeticsView, equipCosmetic, unlockCosmetic } from './modules/world/cosmetics.js';
import { farmCollect, farmDonate, farmPlace, farmReturnAll, farmTake, farmTend, farmView } from './modules/social/farm.js';
import { claimDaily } from './modules/economy/daily.js';
import {
  arenaView, claimArenaWeekly, claimWorldBoss, rankings, refreshPower, rerollRivals, startArenaBattle, startTowerBattle, startWorldBossBattle,
  towerView, worldBossView,
} from './modules/challenges/service.js';
import { startDungeonBattle } from './modules/battles/service.js';
import { formationView, placeFormation, setActiveFormation, upgradeFormation } from './modules/formation/service.js';

/** Wraps async handlers so thrown errors reach the error middleware. */
const h = (fn: (req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res).catch(next); };

export function createApp(db: Db, cfg: Config, redis: Redis | null = null) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  const sessions = new Sessions(db, redis, cfg.production);
  app.use(sessions.middleware());
  app.locals.sessions = sessions;
  /** The socket hub, once index.ts attaches one (tests may attach one too). */
  const live = (): Realtime => (app.locals.realtime as Realtime | undefined) ?? noRealtime;
  /** Checks achievements after something that can move them; new unlocks pay gems and pop up live. */
  const achieve = async (characterId: string) => {
    const got = await db.transaction(async (tx) => { await lockCharacter(tx, characterId); return checkAchievements(tx, characterId); });
    if (got.length) live().notify(characterId, 'achievement', got);
    return got;
  };

  const limit = (windowMs: number, max: number) =>
    rateLimit({ windowMs, limit: cfg.testing ? 100000 : max, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests, slow down' } });

  const api = Router();
  api.use(requireJson);
  api.use(limit(60_000, 600));

  // ---------------------------------------------------------- static game data
  api.get('/data', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ species: SPECIES, skills: SKILLS, classes: CLASSES, items: ITEMS, statuses: STATUS_INFO, passives: PASSIVES, bosses: Object.fromEntries(Object.entries(BOSSES).map(([k, b]) => [k, { id: b.id, name: b.name }])), maps: allMapViews(), quests: QUESTS, shops: SHOPS, recipes: RECIPES, summon: SUMMON });
  });

  // ---------------------------------------------------------- auth
  const authLimit = limit(15 * 60_000, 30);
  api.post('/auth/register', authLimit, h(async (req, res) => {
    const { email, password } = body(req, registerSchema);
    const [exists] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`);
    if (exists) throw new HttpError(409, 'An account with that email already exists');
    const passwordHash = await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
    const [u] = await db.insert(users).values({ email, passwordHash }).returning({ id: users.id, email: users.email, role: users.role });
    await sessions.create(res, req, u.id);
    res.status(201).json({ user: u, character: null });
  }));
  api.post('/auth/login', authLimit, h(async (req, res) => {
    const { email, password } = body(req, loginSchema);
    const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`);
    const ok = u ? await verify(u.passwordHash, password) : (await hash('timing-pad'), false);
    if (!u || !ok) throw new HttpError(401, 'Wrong email or password');
    if (u.bannedUntil && u.bannedUntil > new Date()) throw new HttpError(403, 'This account is suspended');
    await sessions.create(res, req, u.id);
    res.json({ user: { id: u.id, email: u.email, role: u.role } });
  }));
  api.post('/auth/logout', h(async (req, res) => {
    if (req.user) {
      const [c] = await db.select({ id: characters.id, name: characters.name }).from(characters).where(eq(characters.userId, req.user.id));
      if (c) {
        const left = partyLeave(c.id);
        for (const m of left.notifyIds) if (m !== c.id) live().notify(m, 'party', { toast: `${c.name} left the party` });
      }
    }
    await sessions.destroy(req, res);
    res.json({ ok: true });
  }));
  api.get('/auth/me', h(async (req, res) => {
    if (!req.user) return res.json({ user: null });
    res.json({ user: req.user });
  }));

  // ---------------------------------------------------------- character
  const needChar = requireCharacter(db);
  api.post('/characters', requireUser, h(async (req, res) => {
    const input = body(req, createCharacterSchema);
    const c = await createCharacter(db, req.user!.id, input);
    res.status(201).json({ character: await characterState(db, c.id) });
  }));
  api.get('/character', requireUser, needChar, h(async (req, res) => {
    res.json({ character: await characterState(db, req.characterId!) });
  }));
  api.post('/character/equip', requireUser, needChar, h(async (req, res) => {
    const { instanceId } = req.body ?? {};
    if (typeof instanceId !== 'string') throw new HttpError(400, 'instanceId required');
    await equipItem(db, req.characterId!, instanceId);
    res.json({ character: await characterState(db, req.characterId!) });
  }));
  api.post('/character/unequip', requireUser, needChar, h(async (req, res) => {
    const { slot } = req.body ?? {};
    if (!['weapon', 'armor', 'accessory'].includes(slot)) throw new HttpError(400, 'Bad slot');
    await unequipSlot(db, req.characterId!, slot);
    res.json({ character: await characterState(db, req.characterId!) });
  }));
  api.post('/character/hero', requireUser, needChar, h(async (req, res) => {
    const { hero } = req.body ?? {};
    if (typeof hero !== 'string' || hero.length > 32) throw new HttpError(400, 'hero required');
    await chooseHero(db, req.characterId!, hero);
    res.json({ character: await characterState(db, req.characterId!) });
  }));
  api.post('/items/use', requireUser, needChar, h(async (req, res) => {
    const { itemId, creatureId } = body(req, useItemSchema);
    const def = getItem(itemId);
    if (!def.use || def.use.captureMult) throw new HttpError(400, `${def.name} can't be used here`);
    const line = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      if (creatureId) {
        if (!def.use!.heal) throw new HttpError(400, `${def.name} has no effect on creatures`);
        const [p] = await tx.select().from(creatureInstances).where(and(eq(creatureInstances.id, creatureId), eq(creatureInstances.ownerId, c.id))).for('update');
        if (!p) throw new HttpError(404, 'Creature not found');
        const max = creatureStats(p.speciesId, p.level, p.ivs, p.awakening).hp;
        if (p.hp >= max) throw new HttpError(409, 'Already at full health');
        await removeItem(tx, c.id, itemId, 1, { kind: 'item_use', refType: 'creature', refId: p.id });
        const hp = Math.min(max, p.hp + Math.round(max * def.use!.heal));
        await tx.update(creatureInstances).set({ hp }).where(eq(creatureInstances.id, p.id));
        return `${p.nickname || SPECIES[p.speciesId].name} recovered ${hp - p.hp} HP.`;
      }
      const stats = await fullStats(tx, c);
      const [st] = await tx.select().from(statsT).where(eq(statsT.characterId, c.id)).for('update');
      const hp = def.use!.heal ? Math.min(stats.hp, st.hp + Math.round(stats.hp * def.use!.heal)) : st.hp;
      const mp = def.use!.mp ? Math.min(stats.mp, st.mp + def.use!.mp) : st.mp;
      if (hp === st.hp && mp === st.mp) throw new HttpError(409, 'That would have no effect right now');
      await removeItem(tx, c.id, itemId, 1, { kind: 'item_use', refType: 'character', refId: c.id });
      await tx.update(statsT).set({ hp, mp }).where(eq(statsT.characterId, c.id));
      return `${c.name} feels better.`;
    });
    res.json({ message: line, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- economy: shops, forge, summon altar
  /** Runs an economy action in one locked transaction and returns the fresh character with the result. */
  const econ = (fn: (tx: Parameters<Parameters<Db['transaction']>[0]>[0], c: Awaited<ReturnType<typeof lockCharacter>>, req: Parameters<RequestHandler>[0]) => Promise<unknown>) =>
    h(async (req, res) => {
      const out = await db.transaction(async (tx) => {
        const c = await lockCharacter(tx, req.characterId!);
        await activeBattleGuard(tx, c.id);
        return fn(tx, c, req);
      });
      const extra = typeof out === 'string' ? { message: out } : (out as object);
      const achievements = await achieve(req.characterId!);
      res.json({ ...extra, achievements, character: await characterState(db, req.characterId!) });
    });
  api.post('/shop/buy', requireUser, needChar, econ((tx, c, req) => { const b = body(req, shopTradeSchema); return buy(tx, c, b.shopId, b.itemId, b.qty); }));
  api.post('/shop/sell', requireUser, needChar, econ((tx, c, req) => { const b = body(req, shopTradeSchema); return sell(tx, c, b.shopId, b.itemId, b.qty); }));
  api.post('/forge/craft', requireUser, needChar, econ((tx, c, req) => { const b = body(req, craftSchema); return craft(tx, c, b.recipeId, b.times); }));
  api.post('/forge/enhance', requireUser, needChar, econ((tx, c, req) => enhance(tx, c, body(req, enhanceSchema).instanceId)));
  api.post('/summon/stones', requireUser, needChar, econ((tx, c, req) => buyStones(tx, c, body(req, buyStonesSchema).qty)));
  api.post('/summon', requireUser, needChar, limit(60_000, 30), econ((tx, c, req) => summon(tx, c, body(req, summonSchema).count)));
  // ---- Town Storage Vault (Bank)
  api.get('/bank', requireUser, needChar, h(async (req, res) => {
    res.json({ bank: await db.transaction((tx) => bankView(tx, req.characterId!)) });
  }));
  api.post('/bank/deposit', requireUser, needChar, limit(60_000, 60), h(async (req, res) => {
    const b = body(req, bankDepositSchema);
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      const message = await bankDeposit(tx, c, b.instanceId, b.qty);
      return { message, bank: await bankView(tx, c.id) };
    });
    res.json({ ...out, character: await characterState(db, req.characterId!) });
  }));
  api.post('/bank/withdraw', requireUser, needChar, limit(60_000, 60), h(async (req, res) => {
    const b = body(req, bankWithdrawSchema);
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      const message = await bankWithdraw(tx, c, b.bankId, b.qty);
      return { message, bank: await bankView(tx, c.id) };
    });
    res.json({ ...out, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- social: friends, trades, guilds
  const social = (id: string) => db.transaction((tx) => socialView(tx, id, (x) => live().isOnline(x)));
  const tell = (ids: (string | null | undefined)[], toast?: string, refreshChar = false) => { for (const i of ids) if (i) live().notify(i, 'social', { toast, refreshChar }); };
  /** Runs a social action under the character lock, then answers with the fresh social view and character. */
  const soc = (fn: (tx: Parameters<Parameters<Db['transaction']>[0]>[0], c: Awaited<ReturnType<typeof lockCharacter>>, req: Parameters<RequestHandler>[0]) => Promise<string | void>) =>
    h(async (req, res) => {
      const message = await db.transaction(async (tx) => fn(tx, await lockCharacter(tx, req.characterId!), req));
      const achievements = await achieve(req.characterId!);
      res.json({ achievements, message: message || undefined, social: await social(req.characterId!), character: await characterState(db, req.characterId!) });
    });
  api.get('/social', requireUser, needChar, h(async (req, res) => { res.json({ social: await social(req.characterId!) }); }));
  // ---- public player inspect & 3-tamer party co-op
  api.get('/players/:name/inspect', requireUser, needChar, h(async (req, res) => {
    const player = await db.transaction((tx) => inspectPlayer(tx, String(req.params.name), (id) => live().isOnline(id)));
    res.json({ player });
  }));
  const pview = (id: string) => db.transaction((tx) => partyView(tx, id, (x) => live().isOnline(x)));
  const tellParty = (ids: string[], toast?: string) => { for (const id of ids) live().notify(id, 'party', toast ? { toast } : {}); };
  api.get('/party', requireUser, needChar, h(async (req, res) => {
    res.json(await pview(req.characterId!));
  }));
  api.post('/party/invite', requireUser, needChar, limit(60_000, 30), h(async (req, res) => {
    const r = await db.transaction(async (tx) => partyInvite(tx, await lockCharacter(tx, req.characterId!), body(req, nameSchema).name));
    tellParty([r.toId], `Party invite received!`);
    res.json({ message: r.message, ...(await pview(req.characterId!)) });
  }));
  api.post('/party/accept', requireUser, needChar, h(async (req, res) => {
    const r = await db.transaction(async (tx) => partyAccept(tx, await lockCharacter(tx, req.characterId!), body(req, idSchema).id));
    tellParty(r.notifyIds, r.message);
    res.json({ message: r.message, ...(await pview(req.characterId!)) });
  }));
  api.post('/party/decline', requireUser, needChar, h(async (req, res) => {
    const { fromId } = partyDecline(req.characterId!, body(req, idSchema).id);
    tellParty([fromId], 'Party invite declined');
    res.json({ ...(await pview(req.characterId!)) });
  }));
  api.post('/party/leave', requireUser, needChar, h(async (req, res) => {
    const r = partyLeave(req.characterId!);
    tellParty(r.notifyIds.filter((id) => id !== req.characterId!), r.message);
    res.json({ message: r.message, ...(await pview(req.characterId!)) });
  }));
  api.post('/party/kick', requireUser, needChar, h(async (req, res) => {
    const targetId = body(req, idSchema).id;
    const r = partyKick(req.characterId!, targetId);
    for (const id of r.notifyIds) {
      if (id === req.characterId!) continue;
      live().notify(id, 'party', { toast: id === targetId ? 'You were removed from the party' : 'A member left the party' });
    }
    res.json({ message: r.message, ...(await pview(req.characterId!)) });
  }));
  api.post('/social/friends', requireUser, needChar, soc(async (tx, c, req) => {
    const r = await friendRequest(tx, c, body(req, nameSchema).name);
    tell([r.other], r.message.startsWith('You and') ? `${c.name} accepted your friend request` : `${c.name} wants to be friends`);
    return r.message;
  }));
  api.post('/social/friends/:id/accept', requireUser, needChar, soc(async (tx, c, req) => {
    await friendAccept(tx, c, String(req.params.id));
    tell([String(req.params.id)], `${c.name} accepted your friend request`);
    return 'Friend added';
  }));
  api.post('/social/friends/:id/remove', requireUser, needChar, soc(async (tx, c, req) => {
    await friendRemove(tx, c, String(req.params.id));
    tell([String(req.params.id)]);
  }));
  api.post('/social/trades', requireUser, needChar, limit(60_000, 20), soc(async (tx, c, req) => {
    const b = body(req, tradeSchema);
    const r = await createTrade(tx, c, b.to, b.offer, b.request);
    tell([r.other.id], `${c.name} offers you a trade`);
    return `Trade offer sent to ${r.other.name}`;
  }));
  api.post('/social/trades/:id/accept', requireUser, needChar, soc(async (tx, c, req) => {
    const r = await acceptTrade(tx, c, String(req.params.id));
    queueMicrotask(() => void achieve(r.from.id).catch(() => {}));
    tell([r.from.id], `${c.name} accepted your trade`, true);
    return `Trade with ${r.from.name} complete!`;
  }));
  api.post('/social/trades/:id/close', requireUser, needChar, soc(async (tx, c, req) => {
    const r = await closeTrade(tx, c, String(req.params.id));
    tell([r.other], r.status === 'declined' ? `${c.name} declined your trade` : undefined);
    return r.status === 'declined' ? 'Trade declined' : 'Trade cancelled';
  }));
  api.get('/guilds', requireUser, needChar, h(async (_req, res) => {
    const rows = await db.select({ name: guilds.name, members: sql<number>`count(${guildMembers.characterId})::int` })
      .from(guilds).leftJoin(guildMembers, eq(guildMembers.guildId, guilds.id)).groupBy(guilds.id).orderBy(sql`count(${guildMembers.characterId}) desc`).limit(30);
    res.json({ guilds: rows });
  }));
  const guildTell = async (tx: Parameters<Parameters<Db['transaction']>[0]>[0], guildId: string, toast?: string) => tell(await guildMemberIds(tx, guildId), toast);
  api.post('/guilds', requireUser, needChar, soc(async (tx, c, req) => {
    const g = await createGuild(tx, c, body(req, guildCreateSchema).name);
    queueMicrotask(() => live().touch(c.id));
    return `You founded ${g.name}!`;
  }));
  api.post('/guilds/join', requireUser, needChar, soc(async (tx, c, req) => {
    const g = await joinGuild(tx, c, body(req, nameSchema).name);
    await guildTell(tx, g.id, `${c.name} joined the guild`);
    setTimeout(() => live().touch(c.id), 50);
    return `Welcome to ${g.name}!`;
  }));
  api.post('/guilds/leave', requireUser, needChar, soc(async (tx, c) => {
    const mine = await guildOf(tx, c.id);
    if (mine) await farmReturnAll(tx, c.id, mine.guildId);
    const r = await leaveGuild(tx, c);
    tell(r.members, `${c.name} left the guild`);
    setTimeout(() => live().touch(c.id), 50);
    return r.closed ? `${r.guild.name} has closed` : `You left ${r.guild.name}`;
  }));
  api.get('/guilds/raid', requireUser, needChar, h(async (req, res) => {
    res.json({ raid: await db.transaction(async (tx) => raidView(tx, await lockCharacter(tx, req.characterId!))) });
  }));
  api.post('/guilds/raid/fight', requireUser, needChar, limit(60_000, 20), h(async (req, res) => {
    const b = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return startRaidBattle(tx, c);
    });
    live().touch(req.characterId!);
    res.json({ battle: battleView(b), character: await characterState(db, req.characterId!) });
  }));
  // ---- the guild farm
  api.get('/guilds/farm', requireUser, needChar, h(async (req, res) => {
    res.json({ farm: await db.transaction(async (tx) => farmView(tx, await lockCharacter(tx, req.characterId!))) });
  }));
  const idOf = (req: Parameters<RequestHandler>[0]) => body(req, idSchema).id;
  api.post('/guilds/farm/place', requireUser, needChar, limit(60_000, 30), soc(async (tx, c, req) => farmPlace(tx, c, idOf(req))));
  api.post('/guilds/farm/take', requireUser, needChar, limit(60_000, 30), soc(async (tx, c, req) => farmTake(tx, c, idOf(req))));
  api.post('/guilds/farm/collect', requireUser, needChar, limit(60_000, 30), soc(async (tx, c) => farmCollect(tx, c)));
  api.post('/guilds/farm/tend', requireUser, needChar, limit(60_000, 30), soc(async (tx, c) => farmTend(tx, c)));
  api.post('/guilds/farm/donate', requireUser, needChar, limit(60_000, 30), soc(async (tx, c, req) => farmDonate(tx, c, Number((req.body as { gold?: unknown } | undefined)?.gold))));
  // ---- the Challenge Hall: arena, world boss, tower and rankings
  api.get('/challenges', requireUser, needChar, h(async (req, res) => {
    res.json(await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      const power = await refreshPower(tx, c);
      return { power, arena: await arenaView(tx, c), worldBoss: await worldBossView(tx, c), tower: await towerView(tx, c) };
    }));
  }));
  api.get('/rankings/:board', requireUser, needChar, limit(60_000, 60), h(async (req, res) => {
    res.json(await db.transaction(async (tx) => rankings(tx, String(req.params.board) as never, await lockCharacter(tx, req.characterId!))));
  }));
  /** Starts a Challenge Hall fight, answering like the raid route. */
  const hallFight = (start: (tx: Parameters<Parameters<Db['transaction']>[0]>[0], c: Awaited<ReturnType<typeof lockCharacter>>, req: Parameters<RequestHandler>[0]) => Promise<Parameters<typeof battleView>[0]>) =>
    h(async (req, res) => {
      const b = await db.transaction(async (tx) => {
        const c = await lockCharacter(tx, req.characterId!);
        await activeBattleGuard(tx, c.id);
        return start(tx, c, req);
      });
      live().touch(req.characterId!);
      res.json({ battle: battleView(b), character: await characterState(db, req.characterId!) });
    });
  api.post('/arena/fight', requireUser, needChar, limit(60_000, 20), hallFight((tx, c, req) => {
    const i = Number((req.body as { index?: unknown } | undefined)?.index);
    if (!Number.isInteger(i) || i < 0 || i > 5) throw new HttpError(400, 'Pick a rival');
    return startArenaBattle(tx, c, i);
  }));
  api.post('/arena/rivals', requireUser, needChar, limit(60_000, 20), soc(async (tx, c) => { await rerollRivals(tx, c); return 'New rivals step into the arena.'; }));
  api.post('/arena/claim', requireUser, needChar, soc(async (tx, c) => claimArenaWeekly(tx, c)));
  api.post('/worldboss/fight', requireUser, needChar, limit(60_000, 20), hallFight((tx, c) => startWorldBossBattle(tx, c)));
  api.post('/worldboss/claim', requireUser, needChar, soc(async (tx, c) => claimWorldBoss(tx, c)));
  api.post('/tower/fight', requireUser, needChar, limit(60_000, 30), hallFight((tx, c) => startTowerBattle(tx, c)));
  api.post('/guilds/raid/claim', requireUser, needChar, soc(async (tx, c) => claimRaid(tx, c)));
  api.post('/daily/claim', requireUser, needChar, limit(60_000, 20), soc(async (tx, c) => claimDaily(tx, c)));
  api.post('/guilds/kick', requireUser, needChar, soc(async (tx, c, req) => {
    const { id } = body(req, idSchema);
    const g = await kickMember(tx, c, id);
    await farmReturnAll(tx, id, g.guildId);
    await guildTell(tx, g.guildId);
    tell([id], `You were removed from ${g.name}`);
    setTimeout(() => live().touch(id), 50);
    return 'Member removed';
  }));

  // ---------------------------------------------------------- dungeons and achievements
  api.get('/dungeons/:id', requireUser, needChar, h(async (req, res) => {
    res.json({ dungeon: await db.transaction(async (tx) => dungeonInfo(tx, await lockCharacter(tx, req.characterId!), String(req.params.id))) });
  }));
  const dungeonBattle = (enter: boolean) => h(async (req, res) => {
    const b = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      if (enter) await enterDungeon(tx, c, String(req.params.id));
      return startDungeonBattle(tx, c);
    });
    live().touch(req.characterId!);
    res.json({ battle: battleView(b), character: await characterState(db, req.characterId!) });
  });
  api.post('/dungeons/:id/enter', requireUser, needChar, dungeonBattle(true));
  api.post('/dungeons/continue', requireUser, needChar, dungeonBattle(false));
  api.post('/dungeons/leave', requireUser, needChar, h(async (req, res) => {
    await db.transaction(async (tx) => { const c = await lockCharacter(tx, req.characterId!); await activeBattleGuard(tx, c.id); await leaveRun(tx, c); });
    res.json({ message: 'You climb back out into the daylight.', character: await characterState(db, req.characterId!) });
  }));
  api.get('/achievements', requireUser, needChar, h(async (req, res) => {
    const got = await achieve(req.characterId!);
    res.json({ achievements: await db.transaction((tx) => achievementView(tx, req.characterId!)), unlocked: got });
  }));

  // ---------------------------------------------------------- formation
  const fview = (id: string) => db.transaction(async (tx) => formationView(tx, await lockCharacter(tx, id)));
  api.get('/formation', requireUser, needChar, h(async (req, res) => { res.json({ formation: await fview(req.characterId!) }); }));
  /** Runs a formation change under the character lock (not mid-battle), then answers with the fresh view. */
  const form = (fn: (tx: Parameters<Parameters<Db['transaction']>[0]>[0], c: Awaited<ReturnType<typeof lockCharacter>>, req: Parameters<RequestHandler>[0]) => Promise<string>) =>
    h(async (req, res) => {
      const message = await db.transaction(async (tx) => {
        const c = await lockCharacter(tx, req.characterId!);
        await activeBattleGuard(tx, c.id);
        return fn(tx, c, req);
      });
      res.json({ message, formation: await fview(req.characterId!), character: await characterState(db, req.characterId!) });
    });
  api.post('/formation/active', requireUser, needChar, form((tx, c, req) => setActiveFormation(tx, c, body(req, formationIdSchema).id)));
  api.post('/formation/upgrade', requireUser, needChar, form((tx, c, req) => upgradeFormation(tx, c, body(req, formationIdSchema).id)));
  api.post('/formation/place', requireUser, needChar, form((tx, c, req) => { const b = body(req, formationPlaceSchema); return placeFormation(tx, c, b.id, b.cells); }));

  // ---------------------------------------------------------- creatures
  api.post('/creatures/:id/move', requireUser, needChar, h(async (req, res) => {
    const { location, slot } = body(req, moveCreatureSchema);
    await db.transaction(async (tx) => {
      await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, req.characterId!);
      await moveCreature(tx, req.characterId!, String(req.params.id), location, slot);
    });
    res.json({ character: await characterState(db, req.characterId!) });
  }));
  api.post('/creatures/:id/rename', requireUser, needChar, h(async (req, res) => {
    const { nickname } = body(req, renameCreatureSchema);
    const r = await db.update(creatureInstances).set({ nickname: nickname || null })
      .where(and(eq(creatureInstances.id, String(req.params.id)), eq(creatureInstances.ownerId, req.characterId!))).returning({ id: creatureInstances.id });
    if (!r.length) throw new HttpError(404, 'Creature not found');
    res.json({ character: await characterState(db, req.characterId!) });
  }));
  const nearEvolutionNpc = (mapId: string, x: number, y: number) => {
    const m = getMap(mapId);
    return m.npcs.some((n) => {
      if (n.role !== 'evolution') return false;
      const p = findChar(m, n.char);
      return p && Math.abs(x - p.x) + Math.abs(y - p.y) <= 2;
    });
  };
  api.post('/creatures/:id/evolve', requireUser, needChar, h(async (req, res) => {
    const result = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      if (!nearEvolutionNpc(c.mapId, c.x, c.y)) throw new HttpError(409, 'Visit Sage Rowan or an Evolution Shrine to evolve creatures');
      return evolveCreature(tx, c.id, String(req.params.id));
    });
    res.json({ from: result.from, to: result.to, character: await characterState(db, req.characterId!) });
  }));
  api.post('/creatures/:id/awaken', requireUser, needChar, h(async (req, res) => {
    const { sacrificeId } = body(req, awakenCreatureSchema);
    const result = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      if (!nearEvolutionNpc(c.mapId, c.x, c.y)) throw new HttpError(409, 'Visit Sage Rowan or an Evolution Shrine to awaken creatures');
      return awakenCreature(tx, c.id, String(req.params.id), sacrificeId);
    });
    res.json({ awakening: result.awakening, message: `Awakened to rank +${result.awakening}!`, character: await characterState(db, req.characterId!) });
  }));
  api.post('/creatures/:id/feed', requireUser, needChar, h(async (req, res) => {
    const { foodId } = body(req, feedCreatureSchema);
    const result = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return feedCreature(tx, c.id, String(req.params.id), foodId);
    });
    res.json({ message: result.message, character: await characterState(db, req.characterId!) });
  }));
  api.post('/creatures/:id/release', requireUser, needChar, h(async (req, res) => {
    const result = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return releaseCreature(tx, c.id, String(req.params.id));
    });
    res.json({ message: `${result.name} was released (+${result.gold} gold).`, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- world
  api.post('/world/step', requireUser, needChar, h(async (req, res) => {
    const { dir } = body(req, stepSchema);
    const r = await step(db, req.characterId!, dir, cfg.testing);
    res.json(r);
    if ('warp' in r || 'battle' in r || 'refresh' in r) {
      live().touch(req.characterId!);
    } else if (r.moved) {
      const rt = live();
      if (typeof rt.move === 'function') rt.move(req.characterId!, { x: r.x, y: r.y, facing: r.facing });
      else rt.touch(req.characterId!);
    }
  }));
  api.post('/world/interact', requireUser, needChar, h(async (req, res) => {
    const { x, y } = body(req, interactSchema);
    const r = await interact(db, req.characterId!, x, y);
    const achievements = r.quests?.length || r.refresh ? await achieve(req.characterId!) : [];
    res.json({ ...r, achievements });
    live().touch(req.characterId!);
  }));

  api.post('/world/travel', requireUser, needChar, h(async (req, res) => {
    const { to } = body(req, travelSchema);
    const r = await travel(db, req.characterId!, to);
    live().touch(req.characterId!);
    res.json({ ...r, character: await characterState(db, req.characterId!) });
  }));
  api.post('/world/tavern/enter', requireUser, needChar, h(async (req, res) => {
    const r = await enterTavern(db, req.characterId!);
    live().touch(req.characterId!);
    res.json({ ...r, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- tamable mounts
  api.get('/mounts', requireUser, needChar, h(async (req, res) => {
    const mounts = await db.transaction(async (tx) => mountsView(await lockCharacter(tx, req.characterId!)));
    res.json({ mounts });
  }));
  api.post('/mounts/unlock', requireUser, needChar, limit(60_000, 20), h(async (req, res) => {
    const id = String((req.body as { id?: unknown } | undefined)?.id ?? '');
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return unlockMount(tx, c, id);
    });
    live().touch(req.characterId!);
    res.json({ ...out, character: await characterState(db, req.characterId!) });
  }));
  api.post('/mounts/toggle', requireUser, needChar, limit(60_000, 30), h(async (req, res) => {
    const raw = (req.body as { id?: unknown } | undefined)?.id;
    const id = raw === null ? null : typeof raw === 'string' && raw ? raw : undefined;
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return toggleMount(tx, c, id);
    });
    live().touch(req.characterId!);
    res.json({ ...out, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- hero cosmetics
  api.get('/cosmetics', requireUser, needChar, h(async (req, res) => {
    const cosmetics = await db.transaction(async (tx) => cosmeticsView(await lockCharacter(tx, req.characterId!)));
    res.json({ cosmetics });
  }));
  api.post('/cosmetics/unlock', requireUser, needChar, limit(60_000, 20), h(async (req, res) => {
    const id = String((req.body as { id?: unknown } | undefined)?.id ?? '');
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return unlockCosmetic(tx, c, id);
    });
    live().touch(req.characterId!);
    res.json({ ...out, character: await characterState(db, req.characterId!) });
  }));
  api.post('/cosmetics/equip', requireUser, needChar, limit(60_000, 30), h(async (req, res) => {
    const payload = (req.body as { slot?: unknown; id?: unknown } | undefined) ?? {};
    const slot = String(payload.slot ?? '') as 'cloak' | 'aura' | 'dye';
    const id = payload.id === null ? null : typeof payload.id === 'string' && payload.id ? payload.id : null;
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return equipCosmetic(tx, c, slot, id);
    });
    live().touch(req.characterId!);
    res.json({ ...out, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- co-op multiplayer party raids
  api.get('/coop', requireUser, needChar, h(async (req, res) => {
    const state = await db.transaction(async (tx) => coopState(await lockCharacter(tx, req.characterId!)));
    res.json({ coop: state });
  }));
  api.post('/coop/start', requireUser, needChar, limit(60_000, 20), h(async (req, res) => {
    const raidId = String((req.body as { raidId?: unknown } | undefined)?.raidId ?? '');
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return startCoopRun(c, raidId);
    });
    tell(out.memberIds.filter((id) => id !== req.characterId!), out.message);
    res.json({ coop: out.state, message: out.message });
  }));
  api.post('/coop/fight', requireUser, needChar, limit(60_000, 20), h(async (req, res) => {
    const b = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return startCoopBattle(tx, c);
    });
    live().touch(req.characterId!);
    res.json({ battle: battleView(b), character: await characterState(db, req.characterId!) });
  }));
  api.post('/coop/claim', requireUser, needChar, limit(60_000, 20), h(async (req, res) => {
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return claimCoopReward(tx, c);
    });
    res.json({ coop: out.state, message: out.message, character: await characterState(db, req.characterId!) });
  }));
  api.post('/world/encounter', requireUser, needChar, limit(60_000, 30), h(async (req, res) => {
    const { x, y, speciesId } = body(req, encounterSchema);
    const battle = await roamingEncounter(db, req.characterId!, x, y, speciesId);
    live().touch(req.characterId!);
    res.json({ battle, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- daily bounties
  api.get('/bounties', requireUser, needChar, h(async (req, res) => {
    const board = await db.transaction(async (tx) => bountyView(await lockCharacter(tx, req.characterId!)));
    res.json({ board });
  }));
  api.post('/bounties/:index/claim', requireUser, needChar, limit(60_000, 20), h(async (req, res) => {
    const idx = Number(req.params.index);
    const out = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return claimBounty(tx, c, idx);
    });
    const achievements = await achieve(req.characterId!);
    res.json({ ...out, achievements, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- quests
  api.post('/quests/:id/accept', requireUser, needChar, h(async (req, res) => {
    const def = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      return acceptQuest(tx, c, String(req.params.id));
    });
    res.json({ message: `New quest: ${def.title}`, character: await characterState(db, req.characterId!) });
  }));
  api.post('/quests/:id/abandon', requireUser, needChar, h(async (req, res) => {
    await db.transaction(async (tx) => {
      await lockCharacter(tx, req.characterId!);
      await abandonQuest(tx, req.characterId!, String(req.params.id));
    });
    res.json({ message: 'Quest abandoned', character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- battles
  api.get('/battles/active', requireUser, needChar, h(async (req, res) => {
    const b = await activeBattle(db, req.characterId!);
    res.json({ battle: b ? (b.kind === 'pvp' ? duelView(b, req.characterId!) : battleView(b)) : null });
  }));

  // ---------------------------------------------------------- duels (two tamers in the Duel Grounds)
  /** After a duel round: both players get their own view of it, live. */
  const tellDuel = (r: DuelRound) => {
    for (const id of duelists(r.row)) {
      if (r.events) live().notify(id, 'duel:round', { events: r.events, battle: duelView(r.row, id) });
      else live().notify(id, 'duel:wait', { battle: duelView(r.row, id) });
      if (r.done) live().touch(id);
    }
  };
  api.post('/duels/challenge', requireUser, needChar, limit(60_000, 20), h(async (req, res) => {
    const { me, them } = await challenge(db, req.characterId!, body(req, nameSchema).name, (id) => live().isOnline(id));
    live().notify(them.id, 'duel:invite', { from: { id: me.id, name: me.name, level: me.level, classId: me.classId }, expires: Date.now() + CHALLENGE_MS });
    res.json({ message: `Challenge sent to ${them.name}. Waiting for an answer…` });
  }));
  api.post('/duels/accept', requireUser, needChar, h(async (req, res) => {
    const { id } = body(req, idSchema);
    const { row, a, b } = await acceptChallenge(db, req.characterId!, id);
    live().notify(a.id, 'duel:start', { battle: duelView(row, a.id) });
    live().touch(a.id);
    live().touch(b.id);
    res.json({ battle: duelView(row, b.id) });
  }));
  api.post('/duels/decline', requireUser, needChar, h(async (req, res) => {
    const { id } = body(req, idSchema);
    declineChallenge(id, req.characterId!);
    const [me] = await db.select({ name: characters.name }).from(characters).where(eq(characters.id, req.characterId!));
    live().notify(id, 'duel:declined', { name: me?.name ?? 'They' });
    res.json({ ok: true });
  }));
  api.post('/duels/:id/actions', requireUser, needChar, limit(10_000, 40), h(async (req, res) => {
    const { turn, actions } = body(req, battleActionsSchema);
    const r = await submitDuel(db, req.characterId!, String(req.params.id), turn, actions);
    tellDuel(r);
    res.json({ battle: duelView(r.row, req.characterId!), events: r.events });
  }));
  api.post('/duels/:id/nudge', requireUser, needChar, limit(10_000, 20), h(async (req, res) => {
    const r = await nudgeDuel(db, req.characterId!, String(req.params.id));
    if (r) tellDuel(r);
    res.json({ resolved: !!r });
  }));
  api.post('/duels/:id/forfeit', requireUser, needChar, h(async (req, res) => {
    const r = await forfeitDuel(db, req.characterId!, String(req.params.id));
    tellDuel(r);
    res.json({ battle: duelView(r.row, req.characterId!), events: r.events });
  }));
  api.get('/battles/:id', requireUser, needChar, h(async (req, res) => {
    res.json({ battle: battleView(await getBattle(db, req.characterId!, String(req.params.id))) });
  }));
  api.post('/battles/:id/actions', requireUser, needChar, limit(10_000, 40), h(async (req, res) => {
    const { turn, actions } = body(req, battleActionsSchema);
    const r = await submitRound(db, req.characterId!, String(req.params.id), turn, actions);
    const achievements = r.outcome ? await achieve(req.characterId!) : [];
    res.json({ ...r, achievements });
    live().touch(req.characterId!);
    if (r.outcome) for (const m of partyMemberIds(req.characterId!)) if (m !== req.characterId!) live().notify(m, 'party');
  }));

  app.get('/health', (_req, res) => { res.json({ ok: true }); });
  app.use('/api', api);
  // hosting: the built game on the same address (hashed assets cache for a year, pages never)
  if (cfg.staticDir && existsSync(cfg.staticDir)) {
    const dir = resolve(cfg.staticDir);
    app.use('/assets', express.static(join(dir, 'assets'), { immutable: true, maxAge: '365d' }));
    app.use(express.static(dir, { index: 'index.html', maxAge: 0 }));
    app.get(/^\/(?!api\/|socket\.io\/).*/, (_req, res) => res.sendFile(join(dir, 'index.html')));
  }
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
