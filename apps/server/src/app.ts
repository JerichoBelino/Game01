import express, { Router, type RequestHandler } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { hash, verify } from '@node-rs/argon2';
import { and, eq, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import {
  registerSchema, loginSchema, createCharacterSchema, stepSchema, interactSchema, battleActionsSchema,
  moveCreatureSchema, renameCreatureSchema, useItemSchema, SPECIES, SKILLS, CLASSES, ITEMS, STATUS_INFO, PASSIVES,
  creatureStats, getItem, findChar, SUNMEADOW, BOSSES, QUESTS, travelSchema,
  shopTradeSchema, craftSchema, enhanceSchema, buyStonesSchema, summonSchema, SHOPS, RECIPES, SUMMON,
} from '@wildbond/shared';
import type { Db } from './db/client.js';
import { characterStats as statsT, creatureInstances, users } from './db/schema.js';
import type { Config } from './config.js';
import { errorHandler, HttpError, notFoundHandler } from './middleware/errors.js';
import { requireCharacter, requireJson, requireUser, Sessions } from './middleware/auth.js';
import { body } from './middleware/validate.js';
import { characterState, createCharacter, equipItem, fullStats, lockCharacter, unequipSlot } from './modules/characters/service.js';
import { evolveCreature, moveCreature } from './modules/creatures/service.js';
import { allMapViews, interact, step, travel } from './modules/world/service.js';
import { abandonQuest, acceptQuest } from './modules/quests/service.js';
import { activeBattle, battleView, getBattle, submitRound } from './modules/battles/service.js';
import { removeItem } from './modules/economy/service.js';
import { activeBattleGuard } from './modules/world/guards.js';
import { buy, buyStones, craft, enhance, sell, summon } from './modules/economy/market.js';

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
      res.json({ ...extra, character: await characterState(db, req.characterId!) });
    });
  api.post('/shop/buy', requireUser, needChar, econ((tx, c, req) => { const b = body(req, shopTradeSchema); return buy(tx, c, b.shopId, b.itemId, b.qty); }));
  api.post('/shop/sell', requireUser, needChar, econ((tx, c, req) => { const b = body(req, shopTradeSchema); return sell(tx, c, b.shopId, b.itemId, b.qty); }));
  api.post('/forge/craft', requireUser, needChar, econ((tx, c, req) => { const b = body(req, craftSchema); return craft(tx, c, b.recipeId, b.times); }));
  api.post('/forge/enhance', requireUser, needChar, econ((tx, c, req) => enhance(tx, c, body(req, enhanceSchema).instanceId)));
  api.post('/summon/stones', requireUser, needChar, econ((tx, c, req) => buyStones(tx, c, body(req, buyStonesSchema).qty)));
  api.post('/summon', requireUser, needChar, limit(60_000, 30), econ((tx, c, req) => summon(tx, c, body(req, summonSchema).count)));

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
  api.post('/creatures/:id/evolve', requireUser, needChar, h(async (req, res) => {
    const result = await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, req.characterId!);
      await activeBattleGuard(tx, c.id);
      const sage = findChar(SUNMEADOW, 'E')!;
      if (c.mapId !== SUNMEADOW.id || Math.abs(c.x - sage.x) + Math.abs(c.y - sage.y) > 2) throw new HttpError(409, 'Visit Sage Rowan to evolve creatures');
      return evolveCreature(tx, c.id, String(req.params.id));
    });
    res.json({ from: result.from, to: result.to, character: await characterState(db, req.characterId!) });
  }));

  // ---------------------------------------------------------- world
  api.post('/world/step', requireUser, needChar, h(async (req, res) => {
    const { dir } = body(req, stepSchema);
    res.json(await step(db, req.characterId!, dir, cfg.testing));
  }));
  api.post('/world/interact', requireUser, needChar, h(async (req, res) => {
    const { x, y } = body(req, interactSchema);
    res.json(await interact(db, req.characterId!, x, y));
  }));

  api.post('/world/travel', requireUser, needChar, h(async (req, res) => {
    const { to } = body(req, travelSchema);
    const r = await travel(db, req.characterId!, to);
    res.json({ ...r, character: await characterState(db, req.characterId!) });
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
    res.json({ battle: b ? battleView(b) : null });
  }));
  api.get('/battles/:id', requireUser, needChar, h(async (req, res) => {
    res.json({ battle: battleView(await getBattle(db, req.characterId!, String(req.params.id))) });
  }));
  api.post('/battles/:id/actions', requireUser, needChar, limit(10_000, 40), h(async (req, res) => {
    const { turn, actions } = body(req, battleActionsSchema);
    res.json(await submitRound(db, req.characterId!, String(req.params.id), turn, actions));
  }));

  app.get('/health', (_req, res) => { res.json({ ok: true }); });
  app.use('/api', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
