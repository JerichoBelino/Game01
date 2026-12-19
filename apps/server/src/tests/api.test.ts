import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { Hub } from '../realtime/hub.js';
import { sql, eq } from 'drizzle-orm';
import type { Express } from 'express';
import { SUNMEADOW, SALTWIND, CINDER_CRAGS, STORMSPIRE, ASTRAL_SANCTUM, findChar, creatureStats, DUNGEONS, ACHIEVEMENT, RAID, DAILY_REWARDS, dailyDay, applyXp, feedXp, ARENA, WORLD_BOSS, towerFloor, towerReward, worldBossWindow, farmFee, farmXpPerHour, GUILD_FARM, type Action } from '@wildbond/shared';
import { makeDb, type Db } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';
import { seed } from '../db/seed.js';
import { createApp } from '../app.js';
import { achievements, battles, characters, characterStats, creatureInstances, currencies, dungeonProgress, guildFarms, guildRaids, itemInstances, ladder, questProgress, transactions, worldBosses } from '../db/schema.js';
import { addItem, changeCurrency } from '../modules/economy/service.js';
import { giveCreature } from '../modules/creatures/service.js';

const URL = process.env.TEST_DATABASE_URL ?? 'postgres://wildbond:wildbond_dev@localhost:5432/wildbond_test';
let db: Db;
let app: Express;

beforeAll(async () => {
  const admin = makeDb(URL);
  await admin.execute(sql`DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;`);
  await admin.$client.end();
  await runMigrations(URL);
  db = makeDb(URL);
  await seed(db);
  app = createApp(db, { databaseUrl: URL, port: 0, clientOrigin: '', production: false, testing: true });
}, 60_000);
afterAll(async () => { await db?.$client.end(); });

const appearance = { skin: '#f1c39a', hair: '#3a2a1a', outfit: '#3a7bd5', hairStyle: 'short' as const };
async function newPlayer(name: string, classId = 'striker', starter = 'cindrel') {
  const agent = request.agent(app);
  const email = `${name.toLowerCase()}@test.dev`;
  const reg = await agent.post('/api/auth/register').send({ email, password: 'hunter2hunter2' }).expect(201);
  const cookie = String(reg.headers['set-cookie']?.[0] ?? '').split(';')[0];
  const r = await agent.post('/api/characters').send({ name, classId, starter, appearance }).expect(201);
  return { agent, character: r.body.character, cookie };
}

async function charRow(id: string) {
  return (await db.select().from(characters).where(eq(characters.id, id)))[0];
}

/** Walks back and forth in tall grass until a wild battle starts. */
async function findBattle(agent: request.Agent, id: string) {
  const grass = { x: 2, y: 10 }; // west meadow
  await db.update(characters).set({ x: grass.x, y: grass.y }).where(eq(characters.id, id));
  for (let i = 0; i < 400; i++) {
    const r = await agent.post('/api/world/step').send({ dir: i % 2 ? 'up' : 'down' }).expect(200);
    if (r.body.battle) return r.body.battle;
  }
  throw new Error('no encounter in 400 steps');
}

function autoActions(b: { allies: { id: string; hp: number }[]; enemies: { id: string; hp: number }[] }): Action[] {
  const target = b.enemies.find((e) => e.hp > 0)!.id;
  return b.allies.filter((a) => a.hp > 0).map((a) => ({ actor: a.id, kind: 'attack', target }));
}

describe('auth', () => {
  it('registers, logs out, logs in, rejects bad passwords', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ email: 'Rin@Test.dev', password: 'short' }).expect(400);
    await agent.post('/api/auth/register').send({ email: 'Rin@Test.dev', password: 'longenough1' }).expect(201);
    await agent.post('/api/auth/register').send({ email: 'rin@test.dev', password: 'longenough1' }).expect(409);
    expect((await agent.get('/api/auth/me')).body.user.email).toBe('rin@test.dev');
    await agent.post('/api/auth/logout').send({}).expect(200);
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
    await agent.post('/api/auth/login').send({ email: 'rin@test.dev', password: 'wrongpass' }).expect(401);
    await agent.post('/api/auth/login').send({ email: 'RIN@test.dev', password: 'longenough1' }).expect(200);
    await agent.get('/api/character').expect(409);
  });
  it('blocks protected routes without a session and non-JSON posts', async () => {
    await request(app).get('/api/character').expect(401);
    await request(app).post('/api/world/step').type('form').send('dir=up').expect(415);
  });
});

describe('characters', () => {
  it('creates a character with a starter and kit; names are unique', async () => {
    const { character } = await newPlayer('Alder');
    expect(character.level).toBe(1);
    expect(character.team).toHaveLength(1);
    expect(character.team[0].speciesId).toBe('cindrel');
    expect(character.counts.bond_seal).toBe(5);
    expect(character.wallet.gold).toBe(100);
    expect(character.dex.caught).toContain('cindrel');
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ email: 'dupe@test.dev', password: 'hunter2hunter2' }).expect(201);
    await agent.post('/api/characters').send({ name: 'alder', classId: 'mystic', starter: 'brookit', appearance }).expect(409);
    await agent.post('/api/characters').send({ name: 'x', classId: 'mystic', starter: 'brookit', appearance }).expect(400);
    await agent.post('/api/characters').send({ name: 'Okname', classId: 'wizard', starter: 'brookit', appearance }).expect(400);
    await agent.post('/api/characters').send({ name: 'Okname', classId: 'mystic', starter: 'aurelion', appearance }).expect(400);
  });
});

describe('world', () => {
  it('moves only to walkable adjacent tiles', async () => {
    const { agent, character } = await newPlayer('Birch');
    const start = { x: character.x, y: character.y };
    const r = await agent.post('/api/world/step').send({ dir: 'right' }).expect(200);
    expect(r.body).toMatchObject({ x: start.x + 1, y: start.y, moved: true });
    // diagonal step across open ground succeeds
    const diag = await agent.post('/api/world/step').send({ dir: 'up_right' }).expect(200);
    expect(diag.body).toMatchObject({ x: start.x + 2, y: start.y - 1, facing: 'up_right', moved: true });
    // diagonal corner-cutting past a solid wall/tree is blocked by the server
    await db.update(characters).set({ x: 1, y: 1 }).where(eq(characters.id, character.id));
    const cornerCut = await agent.post('/api/world/step').send({ dir: 'up_right' }).expect(200);
    expect(cornerCut.body).toMatchObject({ x: 1, y: 1, facing: 'up_right', moved: false });
    const blocked = await agent.post('/api/world/step').send({ dir: 'up' }).expect(200);
    expect(blocked.body).toMatchObject({ x: 1, y: 1, moved: false });
    await agent.post('/api/world/step').send({ dir: 'north' }).expect(400);
  });
  it('interacts only with adjacent tiles; quartermaster tops up supplies', async () => {
    const { agent, character } = await newPlayer('Cedar');
    const q = findChar(SUNMEADOW, 'Q')!;
    await agent.post('/api/world/interact').send({ x: q.x, y: q.y }).expect(400);
    await db.update(characters).set({ x: q.x, y: q.y + 1 }).where(eq(characters.id, character.id));
    const r = await agent.post('/api/world/interact').send({ x: q.x, y: q.y }).expect(200);
    expect(r.body.lines[0]).toMatch(/well stocked/);
  });
});

describe('battles', () => {
  it('runs a wild battle to the end and pays rewards exactly once', async () => {
    const { agent, character } = await newPlayer('Dusk', 'striker', 'cindrel');
    await db.update(characters).set({ level: 15 }).where(eq(characters.id, character.id));
    let b = await findBattle(agent, character.id);
    // cannot walk while fighting
    await agent.post('/api/world/step').send({ dir: 'up' }).expect(409);
    const goldBefore = Number((await db.select().from(currencies).where(eq(currencies.characterId, character.id)))[0].amount);
    let last: request.Response | undefined;
    let actions: Action[] = [];
    let lastTurn = b.turn;
    for (let i = 0; i < 40 && b.status === 'active'; i++) {
      actions = autoActions(b);
      lastTurn = b.turn;
      last = await agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions }).expect(200);
      b = last.body.battle;
    }
    expect(['won', 'lost']).toContain(b.status);
    // replaying the final round is rejected, rewards are not paid twice
    await agent.post(`/api/battles/${b.id}/actions`).send({ turn: lastTurn, actions }).expect(409);
    const rewardRows = await db.select().from(transactions).where(eq(transactions.refId, b.id));
    const goldRows = rewardRows.filter((r) => r.currency === 'gold' && r.kind === 'battle_reward');
    if (b.status === 'won') {
      expect(goldRows).toHaveLength(1);
      const goldAfter = Number((await db.select().from(currencies).where(eq(currencies.characterId, character.id)))[0].amount);
      expect(goldAfter).toBe(goldBefore + Number(goldRows[0].amount));
      expect(last!.body.outcome.rewards.charXp).toBeGreaterThan(0);
    }
  }, 60_000);

  it('fields four pets with no bench, then heals everyone fully after the battle', async () => {
    const { agent, character } = await newPlayer('Quill', 'striker', 'cindrel');
    // a level 5 formation fields all four pets
    await db.update(characters).set({ level: 15, formation: { active: 'cross', levels: { cross: 5 }, place: {} } }).where(eq(characters.id, character.id));
    const ivs = { hp: 0, atk: 0, def: 0, spd: 0 };
    await db.transaction(async (tx) => {
      for (const speciesId of ['brookit', 'sproutle', 'cindrel', 'brookit', 'sproutle']) await giveCreature(tx, character.id, { speciesId, level: 10, ivs });
    });
    // everyone starts the fight hurt (but able to fight)
    await db.update(creatureInstances).set({ hp: 3 }).where(eq(creatureInstances.ownerId, character.id));
    await db.update(characterStats).set({ hp: 5, mp: 0 }).where(eq(characterStats.characterId, character.id));
    let b = await findBattle(agent, character.id);
    expect(b.allies.filter((f: { kind: string }) => f.kind === 'creature')).toHaveLength(4);
    expect(b.bench).toEqual([]);
    for (let i = 0; i < 60 && b.status === 'active'; i++) {
      b = (await agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions: autoActions(b) }).expect(200)).body.battle;
      // a fainted pet keeps its place; no one swaps in
      expect(b.allies.filter((f: { kind: string }) => f.kind === 'creature')).toHaveLength(4);
    }
    expect(b.status).not.toBe('active');
    const pets = await db.select().from(creatureInstances).where(eq(creatureInstances.ownerId, character.id));
    expect(pets).toHaveLength(6);
    for (const p of pets) expect(p.hp).toBe(creatureStats(p.speciesId, p.level, p.ivs, p.awakening).hp);
    const [st] = await db.select().from(characterStats).where(eq(characterStats.characterId, character.id));
    expect(st.hp).toBeGreaterThan(5);
    expect(st.mp).toBeGreaterThan(0);
  }, 60_000);

  it('rejects tampered actions', async () => {
    const { agent, character } = await newPlayer('Elm', 'mystic', 'brookit');
    const b = await findBattle(agent, character.id);
    const send = (turn: number, actions: Action[]) => agent.post(`/api/battles/${b.id}/actions`).send({ turn, actions });
    const good = autoActions(b);
    await send(b.turn + 1, good).expect(409); // wrong turn
    await send(b.turn, good.map((a) => (a.actor === 'c' ? { ...a, kind: 'skill', skillId: 'starfall' } : a))).expect(400); // not learned yet
    await send(b.turn, good.map((a) => (a.actor === 'c' ? { ...a, kind: 'capture', itemId: 'great_seal' } : a))).expect(400); // none owned
    await send(b.turn, [...good, { actor: 'e0', kind: 'defend' }]).expect(400); // controlling an enemy
    await send(b.turn, good.slice(0, 1)).expect(400); // missing a pet's action
    // another player cannot touch this battle
    const other = await newPlayer('Fir');
    await other.agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions: good }).expect(404);
    await send(b.turn, good).expect(200);
  }, 60_000);

  it('binds a weakened creature with a seal', async () => {
    const { agent, character } = await newPlayer('Gale', 'beastcaller', 'sproutle');
    let b = await findBattle(agent, character.id);
    // make every enemy nearly fainted so the seal has a high chance
    const row = (await db.select().from(battles).where(eq(battles.id, b.id)))[0];
    const st = row.state as { enemies: { hp: number }[] };
    st.enemies.forEach((e) => (e.hp = 1));
    await db.update(battles).set({ state: st }).where(eq(battles.id, b.id));
    b = (await agent.get(`/api/battles/${b.id}`).expect(200)).body.battle;
    const before = (await db.select().from(creatureInstances).where(eq(creatureInstances.ownerId, character.id))).length;
    for (let i = 0; i < 10 && b.status === 'active'; i++) {
      const t = b.enemies.find((e: { hp: number }) => e.hp > 0);
      const actions: Action[] = b.allies.filter((a: { hp: number }) => a.hp > 0).map((a: { id: string }) =>
        a.id === 'c' ? { actor: 'c', kind: 'capture', itemId: 'bond_seal', target: t.id } : { actor: a.id, kind: 'defend' });
      const r = await agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions });
      if (r.status === 400) break; // out of seals
      b = r.body.battle;
    }
    const after = (await db.select().from(creatureInstances).where(eq(creatureInstances.ownerId, character.id))).length;
    if (b.status === 'captured') expect(after).toBeGreaterThan(before);
    // every thrown seal is spent through the ledger (a drop may hand one back, so counts alone can't tell)
    const spent = (await db.select().from(transactions).where(eq(transactions.refId, b.id)))
      .filter((t) => t.kind === 'battle_use' && t.itemId === 'bond_seal');
    expect(spent.length).toBeGreaterThan(0);
  }, 60_000);
});

describe('creatures', () => {
  it('evolves only at the sage and only when ready', async () => {
    const { agent, character } = await newPlayer('Holly', 'vanguard', 'cindrel');
    const pet = character.team[0];
    await agent.post(`/api/creatures/${pet.id}/evolve`).send({}).expect(409); // not near the sage
    const sage = findChar(SUNMEADOW, 'E')!;
    await db.update(characters).set({ x: sage.x, y: sage.y + 1 }).where(eq(characters.id, character.id));
    await agent.post(`/api/creatures/${pet.id}/evolve`).send({}).expect(409); // too low level
    await db.update(creatureInstances).set({ level: 14 }).where(eq(creatureInstances.id, pet.id));
    const r = await agent.post(`/api/creatures/${pet.id}/evolve`).send({}).expect(200);
    expect(r.body.to).toBe('pyrrowl');
    expect(r.body.character.dex.caught).toContain('pyrrowl');
  });
  it('keeps at least one creature on the team and can rename', async () => {
    const { agent, character } = await newPlayer('Ivy');
    const pet = character.team[0];
    await agent.post(`/api/creatures/${pet.id}/move`).send({ location: 'den' }).expect(409);
    const r = await agent.post(`/api/creatures/${pet.id}/rename`).send({ nickname: 'Sparky' }).expect(200);
    expect(r.body.character.team[0].name).toBe('Sparky');
    await agent.post(`/api/creatures/${pet.id}/rename`).send({ nickname: '<script>' }).expect(400);
  });
});

describe('items', () => {
  it('uses a potion on a hurt creature and spends it', async () => {
    const { agent, character } = await newPlayer('Juniper');
    const pet = character.team[0];
    await agent.post('/api/items/use').send({ itemId: 'potion', creatureId: pet.id }).expect(409); // full HP
    await db.update(creatureInstances).set({ hp: 1 }).where(eq(creatureInstances.id, pet.id));
    const r = await agent.post('/api/items/use').send({ itemId: 'potion', creatureId: pet.id }).expect(200);
    expect(r.body.character.counts.potion).toBe(2);
    expect(r.body.character.team[0].hp).toBeGreaterThan(1);
    await agent.post('/api/items/use').send({ itemId: 'bond_seal', creatureId: pet.id }).expect(400);
  });
  it('the database refuses negative gold', async () => {
    const { character } = await newPlayer('Kale');
    await expect(db.update(currencies).set({ amount: -5 }).where(eq(currencies.characterId, character.id))).rejects.toThrow();
    expect((await charRow(character.id)).name).toBe('Kale');
  });
});

async function place(id: string, mapId: string, x: number, y: number, extra: Partial<typeof characters.$inferInsert> = {}) {
  await db.update(characters).set({ mapId, x, y, ...extra }).where(eq(characters.id, id));
}
const gold = async (id: string) => Number((await db.select().from(currencies).where(eq(currencies.characterId, id))).find((c) => c.kind === 'gold')!.amount);

describe('quests', () => {
  it('offers, accepts, tracks battle wins and pays the turn-in exactly once', async () => {
    const { agent, character } = await newPlayer('Quester');
    const maple = findChar(SUNMEADOW, 'N')!;
    await agent.post('/api/quests/main_first_steps/accept').send({}).expect(409); // not next to the giver
    await place(character.id, 'sunmeadow', maple.x, maple.y + 1);
    const talk = await agent.post('/api/world/interact').send({ x: maple.x, y: maple.y }).expect(200);
    expect(talk.body.offer.id).toBe('main_first_steps');
    await agent.post('/api/quests/main_a_bond/accept').send({}).expect(409); // prerequisite missing
    await agent.post('/api/quests/main_first_steps/accept').send({}).expect(200);
    await agent.post('/api/quests/main_first_steps/accept').send({}).expect(409);

    // a real win moves the counter
    let b = await findBattle(agent, character.id);
    for (let i = 0; i < 60 && b.status === 'active'; i++) {
      const r = await agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions: autoActions(b) }).expect(200);
      b = r.body.battle;
      if (r.body.outcome && b.status === 'won') expect(r.body.outcome.quests[0].id).toBe('main_first_steps');
    }
    const st = (await agent.get('/api/character')).body.character;
    const log = st.quests.find((q: { id: string }) => q.id === 'main_first_steps');
    if (b.status === 'won') expect(log.objectives[0].have).toBeGreaterThan(0);

    // finish it and hand in
    await db.update(questProgress).set({ progress: { have: [3] } }).where(eq(questProgress.characterId, character.id));
    await place(character.id, 'sunmeadow', maple.x, maple.y + 1);
    const before = await gold(character.id);
    const done = await agent.post('/api/world/interact').send({ x: maple.x, y: maple.y }).expect(200);
    expect(done.body.lines.join(' ')).toContain('Quest complete: First Steps');
    expect(await gold(character.id)).toBe(before + 60);
    const again = await agent.post('/api/world/interact').send({ x: maple.x, y: maple.y }).expect(200);
    expect(again.body.offer?.id).toBe('main_a_bond');
    expect(await gold(character.id)).toBe(before + 60);
    const rows = await db.select().from(transactions).where(eq(transactions.refId, 'main_first_steps'));
    expect(rows.filter((r) => r.characterId === character.id && r.kind === 'quest_reward').length).toBeGreaterThan(0);
  });

  it('reach + talk quests finish across maps', async () => {
    const { agent, character } = await newPlayer('Roadie');
    await db.insert(questProgress).values({ characterId: character.id, questId: 'main_coast_road', status: 'active', progress: { have: [0, 0] } });
    const [swX, swY] = Object.entries(SUNMEADOW.warps).find(([, w]) => w.map === 'saltwind')![0].split(',').map(Number);
    await place(character.id, 'sunmeadow', swX - 1, swY, { level: 12 });
    const w = await agent.post('/api/world/step').send({ dir: 'right' }).expect(200);
    expect(w.body.warp).toBe('saltwind');
    expect(w.body.quests[0].id).toBe('main_coast_road');
    const coral = findChar(SALTWIND, 'C')!;
    await place(character.id, 'saltwind', coral.x - 1, coral.y);
    const r = await agent.post('/api/world/interact').send({ x: coral.x, y: coral.y }).expect(200);
    expect(r.body.lines.join(' ')).toContain('Quest complete: The Coast Road');
    expect((await charRow(character.id)).level).toBeGreaterThanOrEqual(12);
  });
});

describe('travel', () => {
  it('the coast road is level-gated and leads both ways', async () => {
    const { agent, character } = await newPlayer('Wanderer');
    const [warpKey, warpToSalt] = Object.entries(SUNMEADOW.warps).find(([, w]) => w.map === 'saltwind')!;
    const [swX, swY] = warpKey.split(',').map(Number);
    await place(character.id, 'sunmeadow', swX - 1, swY);
    const blocked = await agent.post('/api/world/step').send({ dir: 'right' }).expect(200);
    expect(blocked.body.moved).toBe(false);
    expect(blocked.body.lines[0]).toContain('level 10');
    await db.update(characters).set({ level: 10 }).where(eq(characters.id, character.id));
    const there = await agent.post('/api/world/step').send({ dir: 'right' }).expect(200);
    expect(there.body.warp).toBe('saltwind');
    expect(await charRow(character.id)).toMatchObject({ mapId: 'saltwind', x: warpToSalt.x, y: warpToSalt.y });
    const back = await agent.post('/api/world/step').send({ dir: 'left' }).expect(200);
    expect(back.body.warp).toBe('sunmeadow');
    expect(await charRow(character.id)).toMatchObject({ mapId: 'sunmeadow', x: swX - 1, y: swY });
  });

  it('waystones attune on touch and only travel to attuned stones', async () => {
    const { agent, character } = await newPlayer('Pilgrim');
    const ws = SUNMEADOW.waystone!;
    await agent.post('/api/world/travel').send({ to: 'sunmeadow' }).expect(409); // not at a waystone
    await place(character.id, 'sunmeadow', ws.x, ws.y - 1);
    const t = await agent.post('/api/world/interact').send({ x: ws.x, y: ws.y }).expect(200);
    expect(t.body.open).toBe('travel');
    expect((await charRow(character.id)).flags.ws_sunmeadow).toBe(true);
    await agent.post('/api/world/travel').send({ to: 'saltwind' }).expect(409);
    const c = await charRow(character.id);
    await db.update(characters).set({ flags: { ...c.flags, ws_saltwind: true } }).where(eq(characters.id, character.id));
    const r = await agent.post('/api/world/travel').send({ to: 'saltwind' }).expect(200);
    expect(r.body.character.mapId).toBe('saltwind');
    const sw = SALTWIND.waystone!;
    expect(Math.abs(r.body.x - sw.x) + Math.abs(r.body.y - sw.y)).toBe(1);
    await agent.post('/api/world/travel').send({ to: 'nowhere' }).expect(404);
  });
});

describe('tidewyrm', () => {
  it('stays hidden until Storm-Tossed Tides is handed in, then starts a boss fight', async () => {
    const { agent, character } = await newPlayer('Seafarer');
    const wyrm = findChar(SALTWIND, 'Y')!;
    await place(character.id, 'saltwind', wyrm.x - 1, wyrm.y, { level: 16 });
    const locked = await agent.post('/api/world/interact').send({ x: wyrm.x, y: wyrm.y }).expect(200);
    expect(locked.body.battle).toBeUndefined();

    // hand in the storm quest at Coral: it sets the story flag
    await db.insert(questProgress).values({ characterId: character.id, questId: 'main_storm_tides', status: 'active', progress: { have: [4, 4] } });
    for (const q of ['main_first_steps', 'main_a_bond', 'main_warden', 'main_coast_road']) {
      await db.insert(questProgress).values({ characterId: character.id, questId: q, status: 'completed', progress: { have: [] } });
    }
    const coral = findChar(SALTWIND, 'C')!;
    await place(character.id, 'saltwind', coral.x - 1, coral.y);
    const done = await agent.post('/api/world/interact').send({ x: coral.x, y: coral.y }).expect(200);
    expect(done.body.lines.join(' ')).toContain('Storm-Tossed Tides');
    expect((await charRow(character.id)).flags.tides_calmed).toBe(true);
    expect((await charRow(character.id)).title).toBe('Tidewalker');

    await place(character.id, 'saltwind', wyrm.x - 1, wyrm.y);
    const fight = await agent.post('/api/world/interact').send({ x: wyrm.x, y: wyrm.y }).expect(200);
    expect(fight.body.battle.bossId).toBe('tidewyrm');
    expect(fight.body.battle.enemies.map((e: { speciesId: string }) => e.speciesId)).toContain('tidewyrm');
  });
});

describe('economy', () => {
  const give = (id: string, items: [string, number][], gems = 0, coins = 0) => db.transaction(async (tx) => {
    for (const [i, n] of items) await addItem(tx, id, i, n, { kind: 'test' });
    if (gems) await changeCurrency(tx, id, 'gems', gems, { kind: 'test' });
    if (coins) await changeCurrency(tx, id, 'gold', coins, { kind: 'test' });
  });

  it('buys and sells only next to the shopkeeper, never what you wear', async () => {
    const { agent, character } = await newPlayer('Merchant');
    await agent.post('/api/shop/buy').send({ shopId: 'bram', itemId: 'potion', qty: 2 }).expect(409); // too far away
    const bram = findChar(SUNMEADOW, 'Q')!;
    await place(character.id, 'sunmeadow', bram.x + 1, bram.y);
    const before = await gold(character.id);
    const b = await agent.post('/api/shop/buy').send({ shopId: 'bram', itemId: 'potion', qty: 2 }).expect(200);
    expect(b.body.character.counts.potion).toBe(5);
    expect(await gold(character.id)).toBe(before - 60);
    await agent.post('/api/shop/buy').send({ shopId: 'bram', itemId: 'coral_spear', qty: 1 }).expect(400); // not stocked
    await agent.post('/api/shop/buy').send({ shopId: 'bram', itemId: 'great_seal', qty: 50 }).expect(409); // can't afford

    await agent.post('/api/shop/sell').send({ shopId: 'bram', itemId: 'potion', qty: 1 }).expect(200);
    expect(await gold(character.id)).toBe(before - 60 + 15);
    // the only coat is equipped, so it can't be sold
    const coat = b.body.character.inventory.find((r: { itemId: string }) => r.itemId === 'traveler_coat');
    if (coat) await agent.post('/api/character/equip').send({ instanceId: coat.instanceId }).expect(200);
    await agent.post('/api/shop/sell').send({ shopId: 'bram', itemId: 'traveler_coat', qty: 1 }).expect(409);
    await agent.post('/api/shop/sell').send({ shopId: 'bram', itemId: 'ilex_badge', qty: 1 }).expect(400);
    const ledger = await db.select().from(transactions).where(eq(transactions.characterId, character.id));
    expect(ledger.filter((t) => t.kind === 'purchase' || t.kind === 'sale').length).toBe(4);
  });

  it('crafts at the forge from materials and enhances gear', async () => {
    const { agent, character } = await newPlayer('Smithy');
    const hale = findChar(SUNMEADOW, 'K')!;
    await place(character.id, 'sunmeadow', hale.x, hale.y + 1);
    await agent.post('/api/forge/craft').send({ recipeId: 'ether' }).expect(409); // no pearls
    await give(character.id, [['tide_pearl', 4], ['stone_chip', 6]], 0, 500);
    const c = await agent.post('/api/forge/craft').send({ recipeId: 'ether', times: 2 }).expect(200);
    expect(c.body.character.counts.ether).toBe(2);
    expect(c.body.character.counts.tide_pearl ?? 0).toBe(0);
    await agent.post('/api/forge/craft').send({ recipeId: 'ember_blade' }).expect(409); // level 8 recipe

    await agent.post('/api/forge/craft').send({ recipeId: 'forge_stone', times: 2 }).expect(200);
    const blade = c.body.character.inventory.find((r: { itemId: string }) => r.itemId === 'wooden_blade')
      ?? { instanceId: c.body.character.equipment.weapon.instanceId };
    const e = await agent.post('/api/forge/enhance').send({ instanceId: blade.instanceId }).expect(200);
    expect(e.body.ok).toBe(true); // +0 → +1 always succeeds
    const [row] = await db.select().from(itemInstances).where(eq(itemInstances.id, blade.instanceId));
    expect(row.enhance).toBe(1);
    expect(e.body.character.counts.forge_stone).toBe(1);
  });

  it('exchanges gems for stones and summons, with pity carried over', async () => {
    const { agent, character } = await newPlayer('Caller');
    await agent.post('/api/summon').send({ count: 1 }).expect(409); // no stones
    await give(character.id, [], 330);
    await agent.post('/api/summon/stones').send({ qty: 12 }).expect(409); // 360 gems needed
    await agent.post('/api/summon/stones').send({ qty: 11 }).expect(200);
    const ten = await agent.post('/api/summon').send({ count: 10 }).expect(200);
    expect(ten.body.results).toHaveLength(10);
    expect(ten.body.results.some((r: { tier: string }) => r.tier === 'rare' || r.tier === 'epic')).toBe(true);
    const one = await agent.post('/api/summon').send({ count: 1 }).expect(200);
    expect(one.body.character.wallet.summon_stones).toBe(0);
    expect((await charRow(character.id)).flags.summon_pity).toBe(one.body.pity);
    const mine = await db.select().from(creatureInstances).where(eq(creatureInstances.ownerId, character.id));
    expect(mine).toHaveLength(12);
  });
});

describe('friends', () => {
  it('requests, accepts from either side, and removes', async () => {
    const a = await newPlayer('Rowanna'), b = await newPlayer('Birchley');
    await a.agent.post('/api/social/friends').send({ name: 'Rowanna' }).expect(400);
    await a.agent.post('/api/social/friends').send({ name: 'Nobody Here' }).expect(404);
    await a.agent.post('/api/social/friends').send({ name: 'birchley' }).expect(200);
    await a.agent.post('/api/social/friends').send({ name: 'Birchley' }).expect(409); // already asked
    const inc = await b.agent.get('/api/social').expect(200);
    expect(inc.body.social.friends[0]).toMatchObject({ name: 'Rowanna', status: 'incoming' });
    await b.agent.post(`/api/social/friends/${a.character.id}/accept`).send({}).expect(200);
    const both = await a.agent.get('/api/social').expect(200);
    expect(both.body.social.friends[0]).toMatchObject({ name: 'Birchley', status: 'friend' });
    await b.agent.post(`/api/social/friends/${a.character.id}/remove`).send({}).expect(200);
    expect((await a.agent.get('/api/social')).body.social.friends).toHaveLength(0);
  });
});

describe('trades', () => {
  it('swaps gold, items and creatures atomically, exactly once', async () => {
    const a = await newPlayer('Tradewind'), b = await newPlayer('Bargainer', 'mystic', 'brookit');
    // give A a second creature so it can trade one away
    await db.transaction(async (tx) => { const { giveCreature } = await import('../modules/creatures/service.js'); await giveCreature(tx, a.character.id, { speciesId: 'mossbun', level: 4, ivs: { hp: 1, atk: 1, def: 1, spd: 1 } }); });
    const aChar = (await a.agent.get('/api/character')).body.character;
    const moss = aChar.team.find((p: { speciesId: string }) => p.speciesId === 'mossbun');
    // can't offer what you don't have, or your last team creature
    await a.agent.post('/api/social/trades').send({ to: 'Bargainer', offer: { items: [['great_seal', 3]] }, request: {} }).expect(409);
    await b.agent.post('/api/social/trades').send({ to: 'Tradewind', offer: { creatures: [b.character.team[0].id] }, request: {} }).expect(409);
    await a.agent.post('/api/social/trades').send({ to: 'Bargainer', offer: { items: [['ilex_badge', 1]] }, request: {} }).expect(400);

    const t = await a.agent.post('/api/social/trades').send({ to: 'Bargainer', offer: { gold: 30, items: [['potion', 2]], creatures: [moss.id] }, request: { items: [['bond_seal', 3]] } }).expect(200);
    const tradeId = t.body.social.trades[0].id;
    const goldA = await gold(a.character.id), goldB = await gold(b.character.id);
    await a.agent.post(`/api/social/trades/${tradeId}/accept`).send({}).expect(404); // only the recipient accepts
    const done = await b.agent.post(`/api/social/trades/${tradeId}/accept`).send({}).expect(200);
    expect(done.body.character.counts.potion).toBe(5);
    expect(done.body.character.counts.bond_seal).toBe(2);
    expect(done.body.character.team.map((p: { speciesId: string }) => p.speciesId)).toContain('mossbun');
    expect(await gold(b.character.id)).toBe(goldB + 30);
    expect(await gold(a.character.id)).toBe(goldA - 30);
    const after = (await a.agent.get('/api/character')).body.character;
    expect(after.counts).toMatchObject({ potion: 1, bond_seal: 8 });
    expect(after.team).toHaveLength(1);
    await b.agent.post(`/api/social/trades/${tradeId}/accept`).send({}).expect(409); // never twice
    const ledger = await db.select().from(transactions).where(eq(transactions.refId, tradeId));
    expect(ledger.length).toBe(6); // gold out/in, potions out/in, seals out/in
  });

  it('re-checks on accept and can be declined or cancelled', async () => {
    const a = await newPlayer('Offerer'), b = await newPlayer('Decliner');
    const t1 = await a.agent.post('/api/social/trades').send({ to: 'Decliner', offer: { items: [['potion', 3]] }, request: {} }).expect(200);
    // A uses a potion before B accepts: the trade no longer adds up
    await db.update(creatureInstances).set({ hp: 1 }).where(eq(creatureInstances.ownerId, a.character.id));
    await a.agent.post('/api/items/use').send({ itemId: 'potion', creatureId: a.character.team[0].id }).expect(200);
    await b.agent.post(`/api/social/trades/${t1.body.social.trades[0].id}/accept`).send({}).expect(409);
    await b.agent.post(`/api/social/trades/${t1.body.social.trades[0].id}/close`).send({}).expect(200);
    const t2 = await a.agent.post('/api/social/trades').send({ to: 'Decliner', offer: { gold: 1 }, request: {} }).expect(200);
    const id2 = t2.body.social.trades.find((t: { status: string }) => t.status === 'pending').id;
    await a.agent.post(`/api/social/trades/${id2}/close`).send({}).expect(200);
    await b.agent.post(`/api/social/trades/${id2}/accept`).send({}).expect(409);
  });
});

describe('guilds', () => {
  it('founds at level 10 for gold, joins, hands over leadership, closes when empty', async () => {
    const a = await newPlayer('Founder'), b = await newPlayer('Joiner');
    await a.agent.post('/api/guilds').send({ name: 'Dawn Riders' }).expect(409); // level 1
    await place(a.character.id, 'sunmeadow', 9, 4, { level: 12 });
    await db.update(characterStats).set({ hp: 30_000, mp: 100 }).where(eq(characterStats.characterId, a.character.id));
    await db.update(creatureInstances).set({ level: 16, hp: 18_000 }).where(eq(creatureInstances.ownerId, a.character.id));
    await db.update(currencies).set({ amount: 1500 }).where(sql`${currencies.characterId} = ${a.character.id} and ${currencies.kind} = 'gold'`);
    const g = await a.agent.post('/api/guilds').send({ name: 'Dawn Riders' }).expect(200);
    expect(g.body.social.guild).toMatchObject({ name: 'Dawn Riders', rank: 'leader' });
    expect(await gold(a.character.id)).toBe(500);
    await b.agent.post('/api/guilds').send({ name: 'Dawn Riders' }).expect(409);
    await b.agent.post('/api/guilds/join').send({ name: 'dawn riders' }).expect(200);
    await b.agent.post('/api/guilds/kick').send({ id: a.character.id }).expect(403);
    const list = await b.agent.get('/api/guilds').expect(200);
    expect(list.body.guilds.find((x: { name: string }) => x.name === 'Dawn Riders').members).toBe(2);
    await a.agent.post('/api/guilds/leave').send({}).expect(200);
    const now = await b.agent.get('/api/social').expect(200);
    expect(now.body.social.guild).toMatchObject({ rank: 'leader' });
    await b.agent.post('/api/guilds/leave').send({}).expect(200);
    expect((await b.agent.get('/api/guilds')).body.guilds.find((x: { name: string }) => x.name === 'Dawn Riders')).toBeUndefined();
  });
});

describe('guild raids', () => {
  it('fights the weekly raid bosses, wears down the shared pool and pays the reward once', async () => {
    const a = await newPlayer('Raider');
    await a.agent.get('/api/guilds/raid').expect(200).then((r) => expect(r.body.raid).toBeNull());
    await a.agent.post('/api/guilds/raid/fight').send({}).expect(409); // no guild
    await place(a.character.id, 'sunmeadow', 9, 4, { level: 12 });
    await db.update(characterStats).set({ hp: 30_000, mp: 100 }).where(eq(characterStats.characterId, a.character.id));
    await db.update(creatureInstances).set({ level: 16, hp: 18_000 }).where(eq(creatureInstances.ownerId, a.character.id));
    await db.update(currencies).set({ amount: 1500 }).where(sql`${currencies.characterId} = ${a.character.id} and ${currencies.kind} = 'gold'`);
    await a.agent.post('/api/guilds').send({ name: 'Raid Club' }).expect(200);
    const v = (await a.agent.get('/api/guilds/raid').expect(200)).body.raid;
    expect(v.bosses).toHaveLength(2);
    expect(v.bosses[0].hp).toBe(RAID.hpBase + RAID.hpPerMember);
    expect(v.fightsLeft).toBe(RAID.fightsPerDay);

    const f = await a.agent.post('/api/guilds/raid/fight').send({}).expect(200);
    const b = f.body.battle;
    expect(b.kind).toBe('raid');
    expect(b.enemies).toHaveLength(2);
    expect(b.enemies[0]).toMatchObject({ huge: true, maxHp: v.bosses[0].maxHp, level: 16 });
    await a.agent.post('/api/guilds/raid/fight').send({}).expect(409); // already in a battle
    const before = await gold(a.character.id);
    // one round of attacks, then retreat (a retreat from a raid always works)
    let turn = b.turn;
    const living = (bv: { allies: { id: string; hp: number }[] }) => bv.allies.filter((x) => x.hp > 0);
    const r1 = await a.agent.post(`/api/battles/${b.id}/actions`).send({ turn, actions: living(b).map((x) => ({ actor: x.id, kind: 'attack', target: 'e0' })) }).expect(200);
    let out = r1.body;
    if (out.battle.status === 'active') {
      turn = out.battle.turn;
      out = (await a.agent.post(`/api/battles/${b.id}/actions`).send({ turn, actions: living(out.battle).map((x, idx) => ({ actor: x.id, kind: idx === 0 ? 'flee' : 'defend' })) }).expect(200)).body;
    }
    expect(out.outcome.raid.damage).toBeGreaterThan(0);
    const after = (await a.agent.get('/api/guilds/raid').expect(200)).body.raid;
    expect(after.myDamage).toBe(out.outcome.raid.damage);
    expect(after.bosses[0].hp).toBe(v.bosses[0].hp - out.outcome.raid.damage);
    expect(after.board[0]).toMatchObject({ name: 'Raider', damage: out.outcome.raid.damage });
    expect(after.fightsLeft).toBe(RAID.fightsPerDay - 1);
    expect(await gold(a.character.id)).toBe(before + Math.round(out.outcome.raid.damage * RAID.goldPerDamage));
    await a.agent.post('/api/guilds/raid/claim').send({}).expect(409); // not defeated yet

    // the guild finishes it: everyone who fought claims exactly once, and fights stop
    await db.update(guildRaids).set({ hp: [0, 0], defeatedAt: new Date() });
    await a.agent.post('/api/guilds/raid/fight').send({}).expect(409);
    const gems = async () => Number((await db.select().from(currencies).where(eq(currencies.characterId, a.character.id))).find((c) => c.kind === 'gems')?.amount ?? 0);
    const g0 = await gems();
    await a.agent.post('/api/guilds/raid/claim').send({}).expect(200);
    expect(await gems()).toBe(g0 + RAID.reward.gems + RAID.topBonus[0]);
    await a.agent.post('/api/guilds/raid/claim').send({}).expect(409);
  });

  it('allows only a few raid fights a day', async () => {
    const a = await newPlayer('Tiredraider');
    await place(a.character.id, 'sunmeadow', 9, 4, { level: 12 });
    await db.update(characterStats).set({ hp: 30_000, mp: 100 }).where(eq(characterStats.characterId, a.character.id));
    await db.update(creatureInstances).set({ level: 16, hp: 18_000 }).where(eq(creatureInstances.ownerId, a.character.id));
    await db.update(currencies).set({ amount: 1500 }).where(sql`${currencies.characterId} = ${a.character.id} and ${currencies.kind} = 'gold'`);
    await a.agent.post('/api/guilds').send({ name: 'Sleepy Club' }).expect(200);
    for (let i = 0; i < RAID.fightsPerDay; i++) {
      const b = (await a.agent.post('/api/guilds/raid/fight').send({}).expect(200)).body.battle;
      await a.agent.post(`/api/battles/${b.id}/actions`).send({ turn: 1, actions: b.allies.filter((x: { hp: number }) => x.hp > 0).map((x: { id: string }) => ({ actor: x.id, kind: x.id === 'c' ? 'flee' : 'defend' })) }).expect(200);
    }
    await a.agent.post('/api/guilds/raid/fight').send({}).expect(409);
  });
});

describe('realtime', () => {
  let server: HttpServer, hub: Hub, url: string;
  const sockets: ClientSocket[] = [];
  beforeAll(async () => {
    server = createServer(app);
    hub = new Hub(server, db, app.locals.sessions);
    app.locals.realtime = hub;
    await new Promise<void>((r) => server.listen(0, r));
    url = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => { for (const s of sockets) s.disconnect(); app.locals.realtime = undefined; await hub.close(); });
  const connect = (cookie?: string) => {
    const s = ioClient(url, { path: '/socket.io', transports: ['websocket'], extraHeaders: cookie ? { cookie } : {}, reconnection: false, forceNew: true });
    sockets.push(s);
    return s;
  };
  const next = <T>(s: ClientSocket, ev: string, pred: (d: T) => boolean = () => true) => new Promise<T>((res, rej) => {
    const t = setTimeout(() => rej(new Error(`no ${ev}`)), 4000);
    const f = (d: T) => { if (pred(d)) { clearTimeout(t); s.off(ev, f); res(d); } };
    s.on(ev, f);
  });

  it('refuses sockets without a session', async () => {
    const s = connect();
    const err = await new Promise<Error>((r) => s.on('connect_error', r));
    expect(err.message).toBe('unauthorized');
  });

  it('shows players on the same map, their moves, and carries chat', async () => {
    const a = await newPlayer('Wavehello'), b = await newPlayer('Waveback');
    await place(a.character.id, 'sunmeadow', 9, 4);
    await place(b.character.id, 'sunmeadow', 9, 6);
    const sa = connect(a.cookie);
    await next(sa, 'players');
    const sb = connect(b.cookie);
    const seen = await next<{ name: string }[]>(sb, 'players');
    expect(seen.map((p) => p.name)).toContain('Wavehello');
    await next<{ name: string }>(sa, 'player:join', (p) => p.name === 'Waveback');

    const moved = next<{ name: string; x: number; y: number }>(sb, 'player:update', (p) => p.name === 'Wavehello');
    await a.agent.post('/api/world/step').send({ dir: 'right' }).expect(200);
    expect(await moved).toMatchObject({ x: 10, y: 4 });

    const heard = next<{ body: string; from: { name: string }; channel: string }>(sb, 'chat', (m) => m.channel === 'map');
    const ack = await sa.emitWithAck('chat', { channel: 'map', body: '  hello\u0007 there  ' });
    expect(ack).toEqual({ ok: true });
    expect(await heard).toMatchObject({ body: 'hello there', from: { name: 'Wavehello' } });

    const whisper = next<{ body: string; to: string; channel: string }>(sb, 'chat', (m) => m.channel === 'whisper');
    await sa.emitWithAck('chat', { channel: 'whisper', to: 'waveback', body: 'psst' });
    expect(await whisper).toMatchObject({ body: 'psst', to: 'Waveback' });
    expect(await sa.emitWithAck('chat', { channel: 'guild', body: 'anyone?' })).toEqual({ error: 'You are not in a guild' });
    for (let i = 0; i < 6; i++) await sa.emitWithAck('chat', { channel: 'world', body: `spam ${i}` });
    expect(await sa.emitWithAck('chat', { channel: 'world', body: 'more' })).toEqual({ error: 'Slow down a little' });

    const left = next<{ id: string }>(sa, 'player:leave');
    sb.disconnect();
    expect((await left).id).toBe(b.character.id);
  });
});

describe('dungeons', () => {
  /** Makes a character strong enough to sweep a dungeon with basic attacks. */
  async function powerUp(id: string) {
    await db.update(characters).set({ level: 40 }).where(eq(characters.id, id));
    await db.update(characterStats).set({ hp: 999_999, mp: 9999 }).where(eq(characterStats.characterId, id));
    for (const p of await db.select().from(creatureInstances).where(eq(creatureInstances.ownerId, id))) {
      await db.update(creatureInstances).set({ level: 50, hp: creatureStats(p.speciesId, 50, p.ivs).hp }).where(eq(creatureInstances.id, p.id));
    }
  }
  async function fight(agent: request.Agent, b: { id: string; turn: number; status: string; allies: { id: string; hp: number }[]; enemies: { id: string; hp: number }[] }) {
    let r: request.Response | undefined;
    for (let i = 0; i < 40 && b.status === 'active'; i++) {
      r = await agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions: autoActions(b) }).expect(200);
      b = r.body.battle;
    }
    return r!.body;
  }

  it('gates entry, runs every stage, pays the clear once and counts toward achievements', async () => {
    const { agent, character } = await newPlayer('Delver');
    const gate = findChar(SUNMEADOW, 'D')!;
    await place(character.id, 'sunmeadow', gate.x + 1, gate.y);
    await agent.post('/api/dungeons/hollow/enter').send({}).expect(409); // level 1 < 6
    await powerUp(character.id);
    await place(character.id, 'sunmeadow', gate.x + 3, gate.y);
    await agent.post('/api/dungeons/hollow/enter').send({}).expect(409); // not at the gate
    await place(character.id, 'sunmeadow', gate.x + 1, gate.y);
    const info = await agent.get('/api/dungeons/hollow').expect(200);
    expect(info.body.dungeon).toMatchObject({ entriesLeft: 3, bestStage: 0, cleared: false });

    const gemsBefore = Number((await db.select().from(currencies).where(eq(currencies.characterId, character.id))).find((c) => c.kind === 'gems')?.amount ?? 0);
    let b = (await agent.post('/api/dungeons/hollow/enter').send({}).expect(200)).body.battle;
    expect(b.kind).toBe('dungeon');
    const stages = DUNGEONS.hollow.stages.length;
    for (let s = 0; s < stages; s++) {
      const out = await fight(agent, b);
      expect(out.battle.status).toBe('won');
      expect(out.outcome.dungeon).toMatchObject({ id: 'hollow', stage: s, total: stages, next: s + 1 < stages ? s + 1 : null });
      if (s + 1 < stages) {
        // the run holds you in place between stages
        const st = await agent.post('/api/world/step').send({ dir: 'right' }).expect(200);
        expect(st.body.moved).toBe(false);
        b = (await agent.post('/api/dungeons/continue').send({}).expect(200)).body.battle;
        expect(b.enemies.map((e: { speciesId: string }) => e.speciesId)).toEqual(DUNGEONS.hollow.stages[s + 1].enemies.map(([sp]) => sp));
      } else {
        expect(out.achievements.map((a: { id: string }) => a.id)).toContain('dungeon_1');
      }
    }
    await agent.post('/api/dungeons/continue').send({}).expect(409); // run over
    const row = (await charRow(character.id));
    expect(row.flags.dun).toBeUndefined();
    expect(row.flags.dungeon_clears).toBe(1);
    const [prog] = await db.select().from(dungeonProgress).where(eq(dungeonProgress.characterId, character.id));
    expect(prog).toMatchObject({ bestStage: stages, entriesToday: 1 });
    const firstClear = await db.select().from(transactions).where(sql`${transactions.characterId} = ${character.id} and ${transactions.kind} = 'dungeon_reward' and ${transactions.itemId} = 'ember_core'`);
    expect(firstClear).toHaveLength(1);

    // achievements pay once even when checked again
    const gemsAfter = Number((await db.select().from(currencies).where(eq(currencies.characterId, character.id))).find((c) => c.kind === 'gems')!.amount);
    const list = await agent.get('/api/achievements').expect(200);
    expect(list.body.unlocked).toEqual([]);
    const ach = list.body.achievements.find((a: { id: string }) => a.id === 'dungeon_1');
    expect(ach.unlockedAt).toBeTruthy();
    const ledger = await db.select().from(transactions).where(sql`${transactions.characterId} = ${character.id} and ${transactions.kind} = 'achievement'`);
    expect(ledger.map((l) => l.refId).sort()).toEqual([...new Set(ledger.map((l) => l.refId))].sort());
    expect(Number((await db.select().from(currencies).where(eq(currencies.characterId, character.id))).find((c) => c.kind === 'gems')!.amount)).toBe(gemsAfter);
    expect(gemsAfter - gemsBefore).toBeGreaterThanOrEqual(DUNGEONS.hollow.clear.gems + DUNGEONS.hollow.firstClear.gems + ACHIEVEMENT.dungeon_1.gems);
    expect((await db.select().from(achievements).where(eq(achievements.characterId, character.id))).length).toBeGreaterThan(0);
  });

  it('limits daily entries and can be left between stages', async () => {
    const { agent, character } = await newPlayer('Quitter');
    const gate = findChar(SUNMEADOW, 'D')!;
    await powerUp(character.id);
    await place(character.id, 'sunmeadow', gate.x + 1, gate.y);
    for (let i = 0; i < DUNGEONS.hollow.dailyLimit; i++) {
      const b = (await agent.post('/api/dungeons/hollow/enter').send({}).expect(200)).body.battle;
      await agent.post('/api/dungeons/leave').send({}).expect(409); // mid-battle
      await fight(agent, b);
      await agent.post('/api/dungeons/hollow/enter').send({}).expect(409); // already inside
      await agent.post('/api/dungeons/leave').send({}).expect(200);
    }
    const no = await agent.post('/api/dungeons/hollow/enter').send({}).expect(409);
    expect(no.body.error).toContain('No entries left');
    // a new UTC day resets the count
    await db.update(dungeonProgress).set({ lastEntry: new Date(Date.now() - 864e5) }).where(eq(dungeonProgress.characterId, character.id));
    await agent.post('/api/dungeons/hollow/enter').send({}).expect(200);
  });
});

describe('expanded world, awakening & release', () => {
  it('walks across all five regions when level gates are met', async () => {
    const { agent, character } = await newPlayer('Explorer');
    await db.update(characters).set({ level: 45 }).where(eq(characters.id, character.id));
    const [ccX, ccY] = Object.entries(SUNMEADOW.warps).find(([, w]) => w.map === 'cinder_crags')![0].split(',').map(Number);
    await place(character.id, 'sunmeadow', ccX - 1, ccY);
    expect((await agent.post('/api/world/step').send({ dir: 'right' }).expect(200)).body.warp).toBe('cinder_crags');

    const [spX, spY] = Object.entries(CINDER_CRAGS.warps).find(([, w]) => w.map === 'storm_spire')![0].split(',').map(Number);
    await place(character.id, 'cinder_crags', spX - 1, spY);
    expect((await agent.post('/api/world/step').send({ dir: 'right' }).expect(200)).body.warp).toBe('storm_spire');

    const [asX, asY] = Object.entries(STORMSPIRE.warps).find(([, w]) => w.map === 'astral_sanctum')![0].split(',').map(Number);
    await place(character.id, 'storm_spire', asX - 1, asY);
    expect((await agent.post('/api/world/step').send({ dir: 'right' }).expect(200)).body.warp).toBe('astral_sanctum');

    const oracle = findChar(ASTRAL_SANCTUM, 'E')!;
    expect(oracle).toBeTruthy();
  });

  it('awakens and releases creatures while protecting the last team member', async () => {
    const { agent, character } = await newPlayer('Awakener');
    const me = await agent.get('/api/character').expect(200);
    const starter = me.body.character.team[0];
    await agent.post(`/api/creatures/${starter.id}/release`).send({}).expect(409); // last team member

    const extra = await db.transaction(async (tx) => {
      await changeCurrency(tx, character.id, 'gold', 1000, { kind: 'test', refType: 'test', refId: '1' });
      await addItem(tx, character.id, 'ember_core', 1, { kind: 'test', refType: 'test', refId: '1' });
      return giveCreature(tx, character.id, { speciesId: 'mossbun', level: 8, ivs: { hp: 8, atk: 8, def: 8, spd: 8 } });
    });

    const shrine = findChar(CINDER_CRAGS, 'E')!;
    await place(character.id, 'cinder_crags', shrine.x, shrine.y + 1);
    const aw = await agent.post(`/api/creatures/${starter.id}/awaken`).send({}).expect(200);
    expect(aw.body.awakening).toBe(1);
    expect(aw.body.character.team[0].awakening).toBe(1);

    const rel = await agent.post(`/api/creatures/${extra.id}/release`).send({}).expect(200);
    expect(rel.body.message).toContain('released');
    expect(rel.body.character.team.some((p: { id: string }) => p.id === extra.id)).toBe(false);
  });
});

describe('duels', () => {
  /** Tamers on the Duel Grounds with a fake socket hub that says everyone is online and records what it sends. */
  async function duellists(n1: string, n2: string) {
    const sent: { to: string; event: string; data: unknown }[] = [];
    app.locals.realtime = { touch() {}, notify: (to: string, event: string, data?: unknown) => { sent.push({ to, event, data }); }, isOnline: () => true };
    const a = await newPlayer(n1), b = await newPlayer(n2);
    const d = SUNMEADOW.duel!;
    await db.update(characters).set({ mapId: 'sunmeadow', x: d.x0, y: d.y0 }).where(eq(characters.id, a.character.id));
    await db.update(characters).set({ mapId: 'sunmeadow', x: d.x0 + 1, y: d.y0 }).where(eq(characters.id, b.character.id));
    return { a, b, sent };
  }
  afterAll(() => { delete app.locals.realtime; });

  it('only challenges inside the Duel Grounds, then plays two-sided rounds to a winner', async () => {
    const { a, b, sent } = await duellists('DuelA', 'DuelB');
    // outside the grounds: refused
    await db.update(characters).set({ x: 4, y: 7 }).where(eq(characters.id, b.character.id));
    await a.agent.post('/api/duels/challenge').send({ name: 'DuelB' }).expect(409);
    const d = SUNMEADOW.duel!;
    await db.update(characters).set({ x: d.x1, y: d.y1 }).where(eq(characters.id, b.character.id));
    await a.agent.post('/api/duels/challenge').send({ name: 'DuelB' }).expect(200);
    expect(sent.some((s) => s.to === b.character.id && s.event === 'duel:invite')).toBe(true);
    // a stranger cannot accept someone else's challenge
    const c = await newPlayer('DuelC');
    await c.agent.post('/api/duels/accept').send({ id: a.character.id }).expect(409);
    const acc = await b.agent.post('/api/duels/accept').send({ id: a.character.id }).expect(200);
    const bView = acc.body.battle;
    expect(bView.kind).toBe('pvp');
    expect(bView.duel.opponent).toBe('DuelA');
    expect(bView.allies[0].name).toBe('DuelB'); // each side sees their own team as allies
    const aView = (await a.agent.get('/api/battles/active').expect(200)).body.battle;
    expect(aView.allies[0].name).toBe('DuelA');
    expect(aView.enemies[0].name).toBe('DuelB');
    // no items, no wandering off, no second battle, no normal battle route
    await a.agent.post('/api/world/step').send({ dir: 'up' }).expect(409);
    await b.agent.post('/api/world/step').send({ dir: 'up' }).expect(409);
    await a.agent.post(`/api/battles/${aView.id}/actions`).send({ turn: 1, actions: autoActions(aView) }).expect(409);
    await a.agent.post(`/api/duels/${aView.id}/actions`).send({ turn: 1, actions: [{ actor: 'c', kind: 'item', itemId: 'potion', target: 'c' }, ...autoActions(aView).slice(1)] }).expect(400);

    // rounds: a waits for b, then both see the same events
    let va = aView, vb = bView;
    for (let turn = 1; turn < 60 && va.status === 'active'; turn++) {
      const r1 = await a.agent.post(`/api/duels/${va.id}/actions`).send({ turn, actions: autoActions(va) }).expect(200);
      expect(r1.body.events).toBeNull();
      expect(r1.body.battle.duel.waiting).toBe(true);
      await a.agent.post(`/api/duels/${va.id}/actions`).send({ turn, actions: autoActions(va) }).expect(409); // only once
      const r2 = await b.agent.post(`/api/duels/${vb.id}/actions`).send({ turn, actions: autoActions(vb) }).expect(200);
      expect(r2.body.events.length).toBeGreaterThan(0);
      vb = r2.body.battle;
      va = (await a.agent.get(`/api/battles/active`)).body.battle ?? { ...vb, status: vb.status === 'won' ? 'lost' : 'won' };
    }
    expect(['won', 'lost']).toContain(vb.status);
    const winner = vb.status === 'won' ? b.character.id : a.character.id;
    const loser = winner === a.character.id ? b.character.id : a.character.id;
    expect((await charRow(winner)).flags.duel_wins).toBe(1);
    expect((await charRow(loser)).flags.duel_losses).toBe(1);
    // both free again
    await a.agent.post('/api/world/step').send({ dir: 'up' }).expect(200);
    await b.agent.post('/api/world/step').send({ dir: 'up' }).expect(200);
  });

  it('forfeits, and lets the AI move for a rival who stops answering', async () => {
    const { a, b } = await duellists('DuelD', 'DuelE');
    await a.agent.post('/api/duels/challenge').send({ name: 'DuelE' }).expect(200);
    const vb = (await b.agent.post('/api/duels/accept').send({ id: a.character.id }).expect(200)).body.battle;
    const va = (await a.agent.get('/api/battles/active')).body.battle;
    await a.agent.post(`/api/duels/${va.id}/actions`).send({ turn: 1, actions: autoActions(va) }).expect(200);
    expect((await a.agent.post(`/api/duels/${va.id}/nudge`).send({}).expect(200)).body.resolved).toBe(false); // too early
    await db.execute(sql`update battles set state = jsonb_set(state, '{duel,deadline}', '1') where id = ${va.id}`);
    expect((await a.agent.post(`/api/duels/${va.id}/nudge`).send({}).expect(200)).body.resolved).toBe(true);
    const now = (await b.agent.get('/api/battles/active')).body.battle;
    if (now) {
      expect(now.turn).toBe(2);
      const f = await b.agent.post(`/api/duels/${vb.id}/forfeit`).send({}).expect(200);
      expect(f.body.battle.status).toBe('lost');
      expect((await charRow(a.character.id)).flags.duel_wins).toBe(1);
    }
    expect((await b.agent.get('/api/battles/active')).body.battle).toBeNull();
  });
});

describe('daily login rewards', () => {
  it('pays one reward per day and moves along the 7-day calendar', async () => {
    const a = await newPlayer('Dailyhero');
    const g0 = await gold(a.character.id);
    const r1 = await a.agent.post('/api/daily/claim').send({}).expect(200);
    expect(r1.body.message).toContain('Day 1');
    expect(await gold(a.character.id)).toBe(g0 + DAILY_REWARDS[0].gold!);
    expect(r1.body.character.flags).toMatchObject({ daily_n: 1 });
    await a.agent.post('/api/daily/claim').send({}).expect(409); // once a day
    // pretend the last claim was yesterday: day 2 is ready
    await db.update(characters).set({ flags: sql`jsonb_set(${characters.flags}, '{daily_last}', to_jsonb(${dailyDay() - 1}::int))` }).where(eq(characters.id, a.character.id));
    const r2 = await a.agent.post('/api/daily/claim').send({}).expect(200);
    expect(r2.body.message).toContain('Day 2');
    expect(r2.body.character.counts.potion).toBeGreaterThanOrEqual(DAILY_REWARDS[1].items![0][1]);
  });
});

describe('feeding duplicates', () => {
  it('feeds a lower-level duplicate into a higher one for XP, and refuses the other way round', async () => {
    const a = await newPlayer('Feeder');
    const ivs = { hp: 5, atk: 5, def: 5, spd: 5 };
    const [big, small, other] = await db.transaction(async (tx) => [
      await giveCreature(tx, a.character.id, { speciesId: 'mossbun', level: 12, ivs }),
      await giveCreature(tx, a.character.id, { speciesId: 'mossbun', level: 6, ivs }),
      await giveCreature(tx, a.character.id, { speciesId: 'cindrel', level: 3, ivs }),
    ]);
    await a.agent.post(`/api/creatures/${small.id}/feed`).send({ foodId: big.id }).expect(400); // higher into lower
    await a.agent.post(`/api/creatures/${big.id}/feed`).send({ foodId: other.id }).expect(400); // other species
    await a.agent.post(`/api/creatures/${big.id}/feed`).send({ foodId: big.id }).expect(400); // itself
    const r = await a.agent.post(`/api/creatures/${big.id}/feed`).send({ foodId: small.id }).expect(200);
    const all = [...r.body.character.team, ...r.body.character.den];
    expect(all.find((x: { id: string }) => x.id === small.id)).toBeUndefined();
    const fed = all.find((x: { id: string }) => x.id === big.id);
    const want = applyXp(12, 0, feedXp(6, 0), 100);
    expect(fed).toMatchObject({ level: want.level, xp: want.xp });
    expect(r.body.message).toContain(`+${feedXp(6, 0)} XP`);
  });
});

describe('challenge hall', () => {
  it('arena: fights a rival run by the computer, moves the rating and limits fights per day', async () => {
    const a = await newPlayer('Gladia');
    const hall = (await a.agent.get('/api/challenges').expect(200)).body;
    expect(hall.power).toBeGreaterThan(0);
    expect(hall.arena.rating).toBe(ARENA.startRating);
    expect(hall.arena.offers).toHaveLength(ARENA.offers);
    expect(hall.arena.fightsLeft).toBe(ARENA.fightsPerDay);
    const f = (await a.agent.post('/api/arena/fight').send({ index: 0 }).expect(200)).body.battle;
    expect(f.kind).toBe('arena');
    expect(f.arena.name).toBe(hall.arena.offers[0].name);
    expect(f.enemies.some((e: { id: string; kind: string }) => e.id === 'o' && e.kind === 'character')).toBe(true);
    expect(f.allies.every((x: { hp: number; maxHp: number }) => x.hp === x.maxHp)).toBe(true);
    // no items in the arena; giving up is a loss
    const turn = f.turn;
    await a.agent.post(`/api/battles/${f.id}/actions`).send({ turn, actions: f.allies.map((x: { id: string }) => (x.id === 'c' ? { actor: 'c', kind: 'item', itemId: 'potion', target: 'c' } : { actor: x.id, kind: 'defend' })) }).expect(400);
    const before = await gold(a.character.id);
    const out = (await a.agent.post(`/api/battles/${f.id}/actions`).send({ turn, actions: f.allies.map((x: { id: string }) => (x.id === 'c' ? { actor: 'c', kind: 'flee' } : { actor: x.id, kind: 'defend' })) }).expect(200)).body;
    expect(out.battle.status).toBe('lost');
    expect(out.outcome.arena.won).toBe(false);
    expect(out.outcome.arena.delta).toBeLessThan(0);
    expect(await gold(a.character.id)).toBe(before + ARENA.lossGold);
    const after = (await a.agent.get('/api/challenges').expect(200)).body.arena;
    expect(after.rating).toBe(ARENA.startRating + out.outcome.arena.delta);
    expect(after.fightsLeft).toBe(ARENA.fightsPerDay - 1);
    expect(after.losses).toBe(1);
    expect(after.history[0]).toMatchObject({ vs: hall.arena.offers[0].name, won: false });
    // the day's fights run out
    await db.update(ladder).set({ dayFights: ARENA.fightsPerDay }).where(eq(ladder.characterId, a.character.id));
    await a.agent.post('/api/arena/fight').send({ index: 0 }).expect(409);
    // the weekly reward pays once
    await a.agent.post('/api/arena/claim').send({}).expect(409);
    await db.update(ladder).set({ week: 1 }).where(eq(ladder.characterId, a.character.id));
    const g0 = await gold(a.character.id);
    await a.agent.post('/api/arena/claim').send({}).expect(200);
    expect(await gold(a.character.id)).toBe(g0 + ARENA.tiers[0].reward.gold);
    await a.agent.post('/api/arena/claim').send({}).expect(409);
  });

  it('tower: climbs one floor at a time and pays each floor once', async () => {
    const a = await newPlayer('Climber');
    const t = (await a.agent.get('/api/challenges').expect(200)).body.tower;
    expect(t.best).toBe(0);
    expect(t.next.floor).toBe(1);
    expect(t.next.enemies.map((e: { speciesId: string }) => e.speciesId)).toEqual(towerFloor(1).enemies.map(([id]) => id));
    const f = (await a.agent.post('/api/tower/fight').send({}).expect(200)).body.battle;
    expect(f.kind).toBe('tower');
    expect(f.capturable).toBe(false);
    // weaken the floor so one round of attacks wins it
    const [row] = await db.select().from(battles).where(eq(battles.id, f.id));
    const st = row.state as { enemies: { hp: number; def: number }[] };
    for (const e of st.enemies) { e.hp = 1; e.def = 1; }
    await db.update(battles).set({ state: st }).where(eq(battles.id, f.id));
    const before = await gold(a.character.id);
    let b = f;
    let out;
    for (let i = 0; i < 6 && b.status === 'active'; i++) {
      out = (await a.agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions: autoActions(b) }).expect(200)).body;
      b = out.battle;
    }
    expect(b.status).toBe('won');
    expect(out.outcome.tower).toMatchObject({ floor: 1, cleared: true });
    expect(await gold(a.character.id)).toBeGreaterThanOrEqual(before + towerReward(1).gold);
    const t2 = (await a.agent.get('/api/challenges').expect(200)).body.tower;
    expect(t2.best).toBe(1);
    expect(t2.next.floor).toBe(2);
    // losing costs nothing
    const g = await gold(a.character.id);
    const f2 = (await a.agent.post('/api/tower/fight').send({}).expect(200)).body.battle;
    const quit = (await a.agent.post(`/api/battles/${f2.id}/actions`).send({ turn: f2.turn, actions: f2.allies.map((x: { id: string }) => (x.id === 'c' ? { actor: 'c', kind: 'flee' } : { actor: x.id, kind: 'defend' })) }).expect(200)).body;
    expect(quit.battle.status).toBe('fled');
    expect(await gold(a.character.id)).toBe(g);
    expect((await a.agent.get('/api/challenges').expect(200)).body.tower.best).toBe(1);
  });

  it('world boss: only while it is here, shares one pool, pays by rank once it leaves', async () => {
    const w = worldBossWindow();
    // a time inside the next appearance, and one just after it
    const during = w.next + 5 * 60_000;
    const after = w.next + (WORLD_BOSS.openMinutes + 5) * 60_000;
    const a = await newPlayer('Slayer');
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(w.next - 60 * 60_000);
      const closed = (await a.agent.get('/api/challenges').expect(200)).body.worldBoss;
      expect(closed.open).toBe(false);
      await a.agent.post('/api/worldboss/fight').send({}).expect(409);
      vi.setSystemTime(during);
      const open = (await a.agent.get('/api/challenges').expect(200)).body.worldBoss;
      expect(open.open).toBe(true);
      expect(open.hp).toBe(open.maxHp);
      expect(open.fightsLeft).toBe(WORLD_BOSS.fightsPerWindow);
      const f = (await a.agent.post('/api/worldboss/fight').send({}).expect(200)).body.battle;
      expect(f.kind).toBe('worldboss');
      expect(f.enemies).toHaveLength(1);
      expect(f.enemies[0]).toMatchObject({ huge: true, maxHp: open.maxHp });
      let b = f;
      let out = (await a.agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions: autoActions(b) }).expect(200)).body;
      if (out.battle.status === 'active') {
        b = out.battle;
        out = (await a.agent.post(`/api/battles/${b.id}/actions`).send({ turn: b.turn, actions: b.allies.filter((x: { hp: number }) => x.hp > 0).map((x: { id: string }) => (x.id === 'c' ? { actor: 'c', kind: 'flee' } : { actor: x.id, kind: 'defend' })) }).expect(200)).body;
      }
      const dmg = out.outcome.raid.damage;
      expect(dmg).toBeGreaterThan(0);
      const mid = (await a.agent.get('/api/challenges').expect(200)).body.worldBoss;
      expect(mid.hp).toBe(open.maxHp - dmg);
      expect(mid.myDamage).toBe(dmg);
      expect(mid.myRank).toBe(1);
      expect(mid.fightsLeft).toBe(WORLD_BOSS.fightsPerWindow - 1);
      await a.agent.post('/api/worldboss/claim').send({}).expect(409); // still here
      vi.setSystemTime(after);
      const g = await gold(a.character.id);
      await a.agent.post('/api/worldboss/claim').send({}).expect(200);
      expect(await gold(a.character.id)).toBe(g + WORLD_BOSS.ranks[0].reward.gold);
      await a.agent.post('/api/worldboss/claim').send({}).expect(409);
      await db.delete(worldBosses);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rankings: level, power, bondex, arena and tower boards with your own place', async () => {
    const a = await newPlayer('Ranker');
    for (const board of ['level', 'power', 'pets', 'arena', 'tower']) {
      const r = (await a.agent.get(`/api/rankings/${board}`).expect(200)).body;
      expect(r.board).toBe(board);
      expect(Array.isArray(r.rows)).toBe(true);
    }
    const lv = (await a.agent.get('/api/rankings/level').expect(200)).body;
    expect(lv.me.rank).toBeGreaterThan(0);
    const pw = (await a.agent.get('/api/rankings/power').expect(200)).body;
    expect(pw.rows.some((x: { name: string; me: boolean }) => x.name === 'Ranker' && x.me)).toBe(true);
    await a.agent.get('/api/rankings/nope').expect(404);
  });
});

describe('guild farm', () => {
  it('grows den creatures while away, eats feed, levels the farm and sends pets home on leaving', async () => {
    const a = await newPlayer('Farmhand');
    await a.agent.get('/api/guilds/farm').expect(200).then((r) => expect(r.body.farm).toBeNull());
    await db.update(characters).set({ level: 20 }).where(eq(characters.id, a.character.id));
    await db.transaction((tx) => changeCurrency(tx, a.character.id, 'gold', 20_000, { kind: 'test' }));
    await a.agent.post('/api/guilds').send({ name: 'Green Acres' }).expect(200);
    const v = (await a.agent.get('/api/guilds/farm').expect(200)).body.farm;
    expect(v).toMatchObject({ level: 1, pens: 1, feed: GUILD_FARM.startFeed, mine: [] });
    // only den creatures go to the farm
    const starter = (await a.agent.get('/api/character').expect(200)).body.character.team[0];
    await a.agent.post('/api/guilds/farm/place').send({ id: starter.id }).expect(409);
    const [one, two] = await db.transaction(async (tx) => [
      await giveCreature(tx, a.character.id, { speciesId: 'cindrel', level: 5, ivs: { hp: 5, atk: 5, def: 5, spd: 5 } }),
      await giveCreature(tx, a.character.id, { speciesId: 'cindrel', level: 6, ivs: { hp: 5, atk: 5, def: 5, spd: 5 } }),
    ]);
    await db.update(creatureInstances).set({ location: 'den', teamSlot: null }).where(sql`${creatureInstances.id} in (${one.id}, ${two.id})`);
    const g0 = await gold(a.character.id);
    const placed = (await a.agent.post('/api/guilds/farm/place').send({ id: one.id }).expect(200)).body;
    expect(await gold(a.character.id)).toBe(g0 - farmFee(5));
    expect(placed.character.den.some((d: { id: string }) => d.id === one.id)).toBe(false); // away from the den
    await a.agent.post('/api/guilds/farm/place').send({ id: two.id }).expect(409); // one pen at farm level 1
    await a.agent.post('/api/creatures/' + one.id + '/release').send({}).expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    // twenty hours pass: XP is stored and feed is eaten
    await db.update(guildFarms).set({ lastTick: new Date(Date.now() - 20 * 3_600_000) });
    const later = (await a.agent.get('/api/guilds/farm').expect(200)).body.farm;
    expect(later.mine[0].stored).toBeGreaterThanOrEqual(20 * farmXpPerHour(1, 5) - 1);
    expect(later.feed).toBeGreaterThanOrEqual(GUILD_FARM.startFeed - 21);
    expect(later.feed).toBeLessThanOrEqual(GUILD_FARM.startFeed - 20);
    await a.agent.post('/api/guilds/farm/collect').send({}).expect(200);
    const [grown] = await db.select().from(creatureInstances).where(eq(creatureInstances.id, one.id));
    expect(grown.level).toBeGreaterThan(5);
    await a.agent.post('/api/guilds/farm/collect').send({}).expect(409); // nothing new
    // an empty pantry stops growth
    await db.update(guildFarms).set({ feed: 0, lastTick: new Date(Date.now() - 5 * 3_600_000) });
    expect((await a.agent.get('/api/guilds/farm').expect(200)).body.farm.mine[0].stored).toBe(0);
    // tending once a day, donating set amounts, and the farm levels up
    await a.agent.post('/api/guilds/farm/tend').send({}).expect(200);
    await a.agent.post('/api/guilds/farm/tend').send({}).expect(409);
    await a.agent.post('/api/guilds/farm/donate').send({ gold: 7 }).expect(400);
    await a.agent.post('/api/guilds/farm/donate').send({ gold: 2000 }).expect(200);
    const big = (await a.agent.get('/api/guilds/farm').expect(200)).body.farm;
    expect(big.feed).toBeGreaterThanOrEqual(GUILD_FARM.tendFeed + 239);
    expect(big.level).toBeGreaterThan(1);
    expect(big.keepers[0]).toMatchObject({ name: 'Farmhand' });
    // leaving the guild brings every farm creature home
    await a.agent.post('/api/guilds/leave').send({}).expect(200);
    const [home] = await db.select().from(creatureInstances).where(eq(creatureInstances.id, one.id));
    expect(home.location).toBe('den');
  });
});

describe('player inspect and party', () => {
  it('inspects players, forms up to 3-tamer parties, grants +15% same-map XP, and handles kick/leave', async () => {
    const a = await newPlayer('PartyLead', 'vanguard', 'cindrel');
    const b = await newPlayer('PartyMate', 'mystic', 'cindrel');
    const c = await newPlayer('PartyThird', 'striker', 'cindrel');
    const d = await newPlayer('PartyFourth', 'beastcaller', 'cindrel');

    const insp = (await a.agent.get('/api/players/partymate/inspect').expect(200)).body.player;
    expect(insp).toMatchObject({ name: 'PartyMate', classId: 'mystic', level: 1 });
    expect(insp.power).toBeGreaterThan(0);
    expect(insp.team).toHaveLength(1);
    await a.agent.get('/api/players/NobodyHere/inspect').expect(404);

    // invite & accept up to 3 members, reject 4th
    await a.agent.post('/api/party/invite').send({ name: 'PartyMate' }).expect(200);
    const bView = (await b.agent.get('/api/party').expect(200)).body;
    expect(bView.invites).toHaveLength(1);
    const joined = (await b.agent.post('/api/party/accept').send({ id: a.character.id }).expect(200)).body;
    expect(joined.party.members).toHaveLength(2);

    await a.agent.post('/api/party/invite').send({ name: 'PartyThird' }).expect(200);
    await c.agent.post('/api/party/accept').send({ id: a.character.id }).expect(200);
    await a.agent.post('/api/party/invite').send({ name: 'PartyFourth' }).expect(409);

    // wild battle on the same map grants +15% Party Bond XP
    let battle = await findBattle(a.agent, a.character.id);
    let out: { outcome?: { lines: string[]; rewards?: { charXp: number } } } | undefined;
    for (let i = 0; i < 30 && battle.status === 'active'; i++) {
      const r = await a.agent.post(`/api/battles/${battle.id}/actions`).send({ turn: battle.turn, actions: autoActions(battle) }).expect(200);
      battle = r.body.battle;
      out = r.body;
    }
    expect(out?.outcome?.lines.some((l) => l.includes('Party Bond bonus: +15% XP'))).toBe(true);

    // non-leader cannot kick; leader kicks 3rd, then leaving disbands 2-person party
    await b.agent.post('/api/party/kick').send({ id: c.character.id }).expect(403);
    await a.agent.post('/api/party/kick').send({ id: c.character.id }).expect(200);
    expect((await c.agent.get('/api/party').expect(200)).body.party).toBeNull();
    await b.agent.post('/api/party/leave').send({}).expect(200);
    expect((await a.agent.get('/api/party').expect(200)).body.party).toBeNull();
  });
});

describe('roaming encounters, daily bounties and town bank', () => {
  it('validates roaming wild encounters strictly against map zones and species tables', async () => {
    const a = await newPlayer('RoamHunter');
    // standing in town: far from grass zone -> rejected
    await a.agent.post('/api/world/encounter').send({ x: 1, y: 10, speciesId: 'cindrel' }).expect(400);
    // move into west meadow grass ('g')
    await place(a.character.id, 'sunmeadow', 1, 10);
    const zoneSpecies = SUNMEADOW.zones.g.table[0][0];
    const b = (await a.agent.post('/api/world/encounter').send({ x: 1, y: 10, speciesId: zoneSpecies }).expect(200)).body.battle;
    expect(b.kind).toBe('wild');
    expect(b.enemies[0].speciesId).toBe(zoneSpecies);
  });

  it('tracks daily bounties on battle wins and pays rewards once per day', async () => {
    const a = await newPlayer('BountyAce');
    const b0 = (await a.agent.get('/api/bounties').expect(200)).body.board;
    expect(b0.bounties).toHaveLength(3);
    // cannot claim unfinished bounty
    await a.agent.post('/api/bounties/0/claim').send({}).expect(409);
    // mark slot 0 completed in flags for today and claim once
    const row = await charRow(a.character.id);
    await db.update(characters).set({ flags: { ...row.flags, bday: b0.day, bp0: b0.bounties[0].need, bc0: false } }).where(eq(characters.id, a.character.id));
    const gBefore = await gold(a.character.id);
    const claimed = (await a.agent.post('/api/bounties/0/claim').send({}).expect(200)).body;
    expect(claimed.board.bounties[0].claimed).toBe(true);
    expect(await gold(a.character.id)).toBe(gBefore + b0.bounties[0].rewards.gold);
    await a.agent.post('/api/bounties/0/claim').send({}).expect(409);
  });

  it('deposits and withdraws stacked items and enhanced gear safely in the Town Storage Vault', async () => {
    const a = await newPlayer('VaultKeeper');
    // give an enhanced sword + 5 potions
    await db.transaction(async (tx) => {
      await addItem(tx, a.character.id, 'iron_sword', 1, { kind: 'test' });
      await addItem(tx, a.character.id, 'potion', 5, { kind: 'test' });
    });
    const inv0 = (await a.agent.get('/api/character').expect(200)).body.character.inventory;
    const sword = inv0.find((i: { itemId: string }) => i.itemId === 'iron_sword');
    await db.update(itemInstances).set({ enhance: 4 }).where(eq(itemInstances.id, sword.instanceId));
    const pot = inv0.find((i: { itemId: string }) => i.itemId === 'potion');

    // deposit sword (+4) and 3 potions
    const d1 = (await a.agent.post('/api/bank/deposit').send({ instanceId: sword.instanceId, qty: 1 }).expect(200)).body;
    expect(d1.bank.items).toHaveLength(1);
    expect(d1.bank.items[0]).toMatchObject({ itemId: 'iron_sword', enhance: 4, qty: 1 });
    expect(d1.character.inventory.some((i: { itemId: string }) => i.itemId === 'iron_sword')).toBe(false);

    const d2 = (await a.agent.post('/api/bank/deposit').send({ instanceId: pot.instanceId, qty: 3 }).expect(200)).body;
    expect(d2.bank.items).toHaveLength(2);
    const bankSword = d2.bank.items.find((x: { itemId: string }) => x.itemId === 'iron_sword');

    // withdraw sword and confirm +4 enhancement is preserved
    const w1 = (await a.agent.post('/api/bank/withdraw').send({ bankId: bankSword.bankId, qty: 1 }).expect(200)).body;
    expect(w1.character.inventory.find((i: { itemId: string }) => i.itemId === 'iron_sword')).toMatchObject({ enhance: 4 });
  });

  it('opens frontier treasure chests once and heals at wild blessing shrines', async () => {
    const a = await newPlayer('TreasureSeeker');
    const chest = findChar(SUNMEADOW, '$')!;
    expect(chest).toBeTruthy();
    await place(a.character.id, 'sunmeadow', chest.x - 1, chest.y);
    const g0 = await gold(a.character.id);
    const open1 = (await a.agent.post('/api/world/interact').send({ x: chest.x, y: chest.y }).expect(200)).body;
    expect(open1.lines[0]).toMatch(/Treasure discovered/);
    expect(await gold(a.character.id)).toBeGreaterThan(g0);
    // second interact yields empty chest
    const open2 = (await a.agent.post('/api/world/interact').send({ x: chest.x, y: chest.y }).expect(200)).body;
    expect(open2.lines[0]).toMatch(/empty/i);

    // blessing shrine heals wounded character to full HP
    const shrine = findChar(SUNMEADOW, '*')!;
    expect(shrine).toBeTruthy();
    await db.update(characterStats).set({ hp: 50 }).where(eq(characterStats.characterId, a.character.id));
    await place(a.character.id, 'sunmeadow', shrine.x - 1, shrine.y);
    const blessed = (await a.agent.post('/api/world/interact').send({ x: shrine.x, y: shrine.y }).expect(200)).body;
    expect(blessed.lines[0]).toMatch(/restored/i);
    const chAfter = (await a.agent.get('/api/character').expect(200)).body.character;
    expect(chAfter.hp).toBe(chAfter.stats.hp);
  });

  it('grants real daily rewards and opens panels for all beneficial buildings', async () => {
    const a = await newPlayer('BuilderFan');
    // Tavern ('1'): heals + pays daily feast gold/XP once per day
    const tav = findChar(SUNMEADOW, '1')!;
    await place(a.character.id, 'sunmeadow', tav.x - 1, tav.y);
    const g0 = await gold(a.character.id);
    const rTav = (await a.agent.post('/api/world/interact').send({ x: tav.x, y: tav.y }).expect(200)).body;
    expect(rTav.lines.join(' ')).toMatch(/Daily Tavern Feast/);
    expect(await gold(a.character.id)).toBeGreaterThan(g0);

    // Royal Bank ('6'): pays daily dividend + opens Storage Vault
    const bnk = findChar(SUNMEADOW, '6')!;
    await place(a.character.id, 'sunmeadow', bnk.x - 1, bnk.y);
    const g1 = await gold(a.character.id);
    const rBank = (await a.agent.post('/api/world/interact').send({ x: bnk.x, y: bnk.y }).expect(200)).body;
    expect(rBank.open).toBe('bank');
    expect(await gold(a.character.id)).toBeGreaterThan(g1);

    // Training Dojo ('7'): awards daily team creature XP + opens Formation
    const dojo = findChar(SUNMEADOW, '7')!;
    await place(a.character.id, 'sunmeadow', dojo.x - 1, dojo.y);
    const rDojo = (await a.agent.post('/api/world/interact').send({ x: dojo.x, y: dojo.y }).expect(200)).body;
    expect(rDojo.open).toBe('formation');
    expect(rDojo.lines.join(' ')).toMatch(/Daily Sparring Session/);
  });

  it('enters and exits the Grand Tavern interior and runs a shared 2-tamer Co-Op Party Raid', async () => {
    const a = await newPlayer('CoopAlpha');
    const b = await newPlayer('CoopBeta');
    // raise both to Lv 6 so Brambleheart Den (Lv 5+) is unlocked
    await db.update(characters).set({ level: 6 }).where(eq(characters.id, a.character.id));
    await db.update(characters).set({ level: 6 }).where(eq(characters.id, b.character.id));

    // Step inside the Grand Tavern from Sunmeadow (10, 4)
    await place(a.character.id, 'sunmeadow', 10, 4);
    const inside = (await a.agent.post('/api/world/tavern/enter').send({}).expect(200)).body;
    expect(inside.mapId).toBe('tavern_hall');
    expect(inside.character.mapId).toBe('tavern_hall');

    // Talk to Raid Captain Veyra ('v' at 12,9) -> opens Co-Op Raid Hall
    await place(a.character.id, 'tavern_hall', 12, 10);
    const veyra = (await a.agent.post('/api/world/interact').send({ x: 12, y: 9 }).expect(200)).body;
    expect(veyra.open).toBe('coop');

    // Step out the exit doorway (11,16) -> returns to exact saved Sunmeadow doorstep (10,4)
    await place(a.character.id, 'tavern_hall', 11, 15);
    const exit = (await a.agent.post('/api/world/step').send({ dir: 'down' }).expect(200)).body;
    expect(exit.warp).toBe('sunmeadow');
    expect(exit.x).toBe(10);
    expect(exit.y).toBe(4);

    // Form a 2-tamer party and launch Brambleheart Den
    await a.agent.post('/api/party/invite').send({ name: b.character.name }).expect(200);
    await b.agent.post('/api/party/accept').send({ id: a.character.id }).expect(200);
    const launched = (await a.agent.post('/api/coop/start').send({ raidId: 'bramble_den' }).expect(200)).body;
    expect(launched.coop.partySize).toBe(2);
    expect(launched.coop.bonusPct).toBe(25);
    expect(launched.coop.active.raidId).toBe('bramble_den');

    // Party mate B sees the exact same active run!
    const bView = (await b.agent.get('/api/coop').expect(200)).body.coop;
    expect(bView.active.runId).toBe(launched.coop.active.runId);

    // A fights the Co-Op boss, attacks once, then retreats so damage is recorded on the shared pool
    const fight = (await a.agent.post('/api/coop/fight').send({}).expect(200)).body.battle;
    expect(fight.kind).toBe('raid');
    const r1 = (await a.agent.post(`/api/battles/${fight.id}/actions`).send({
      turn: fight.turn,
      actions: fight.allies.map((f: { id: string }) => ({ actor: f.id, kind: 'attack', target: fight.enemies[0].id })),
    }).expect(200)).body;
    if (r1.battle.status === 'active') {
      await a.agent.post(`/api/battles/${fight.id}/actions`).send({
        turn: r1.battle.turn,
        actions: r1.battle.allies.map((f: { id: string }, idx: number) => idx === 0 ? { actor: f.id, kind: 'flee' } : { actor: f.id, kind: 'defend' }),
      }).expect(200);
    }
    const after = (await b.agent.get('/api/coop').expect(200)).body.coop;
    expect(after.active.hp).toBeLessThan(after.active.maxHp);
    expect(after.active.board[0].name).toBe('CoopAlpha');
  });

  it('unlocks, rides, dismounts, and auto-dismounts mounts indoors', async () => {
    const a = await newPlayer('RiderOne');
    // grant gold for Meadow Grovestag (500g)
    await db.transaction((tx) => changeCurrency(tx, a.character.id, 'gold', 600, { kind: 'test' }));
    const initial = (await a.agent.get('/api/mounts').expect(200)).body.mounts;
    expect(initial.activeId).toBeNull();

    // Unlock and mount Grovestag
    const unlocked = (await a.agent.post('/api/mounts/unlock').send({ id: 'grovestag_mount' }).expect(200)).body;
    expect(unlocked.mounts.activeId).toBe('grovestag_mount');
    expect(unlocked.mounts.speedMult).toBeGreaterThan(1);

    // Toggle dismount -> remount
    const off = (await a.agent.post('/api/mounts/toggle').send({}).expect(200)).body;
    expect(off.mounts.activeId).toBeNull();
    const on = (await a.agent.post('/api/mounts/toggle').send({}).expect(200)).body;
    expect(on.mounts.activeId).toBe('grovestag_mount');

    // Entering the Grand Tavern auto-dismounts; attempting to mount indoors returns 409
    await a.agent.post('/api/world/tavern/enter').send({}).expect(200);
    const indoors = (await a.agent.get('/api/mounts').expect(200)).body.mounts;
    expect(indoors.activeId).toBeNull();
    await a.agent.post('/api/mounts/toggle').send({}).expect(409);
  });

  it('unlocks, equips, swaps, and removes hero cosmetics with level and gold checks', async () => {
    const a = await newPlayer('StyleHero');
    await a.agent.post('/api/cosmetics/unlock').send({ id: 'verdant_cloak' }).expect(409); // insufficient gold
    await a.agent.post('/api/cosmetics/unlock').send({ id: 'stormweaver_cape' }).expect(409); // level 1 < 15
    await a.agent.post('/api/cosmetics/equip').send({ slot: 'cloak', id: 'verdant_cloak' }).expect(409); // not owned
    await a.agent.post('/api/cosmetics/equip').send({ slot: 'hat', id: null }).expect(400); // invalid slot

    await db.transaction((tx) => changeCurrency(tx, a.character.id, 'gold', 1500, { kind: 'test' }));
    const initial = (await a.agent.get('/api/cosmetics').expect(200)).body.cosmetics;
    expect(initial.active).toEqual({ cloak: null, aura: null, dye: null });

    const c1 = (await a.agent.post('/api/cosmetics/unlock').send({ id: 'verdant_cloak' }).expect(200)).body.cosmetics;
    expect(c1.active.cloak).toBe('verdant_cloak');
    await a.agent.post('/api/cosmetics/unlock').send({ id: 'verdant_cloak' }).expect(409); // already owned

    const c2 = (await a.agent.post('/api/cosmetics/unlock').send({ id: 'sunbeam_glow' }).expect(200)).body.cosmetics;
    expect(c2.active).toEqual({ cloak: 'verdant_cloak', aura: 'sunbeam_glow', dye: null });

    const c3 = (await a.agent.post('/api/cosmetics/unlock').send({ id: 'gold_dye' }).expect(200)).body.cosmetics;
    expect(c3.active).toEqual({ cloak: 'verdant_cloak', aura: 'sunbeam_glow', dye: 'gold_dye' });

    // Mismatched slot rejected
    await a.agent.post('/api/cosmetics/equip').send({ slot: 'aura', id: 'verdant_cloak' }).expect(400);

    // Toggle off by equipping same item, then re-equip
    const off = (await a.agent.post('/api/cosmetics/equip').send({ slot: 'cloak', id: 'verdant_cloak' }).expect(200)).body.cosmetics;
    expect(off.active.cloak).toBeNull();
    const back = (await a.agent.post('/api/cosmetics/equip').send({ slot: 'cloak', id: 'verdant_cloak' }).expect(200)).body.cosmetics;
    expect(back.active.cloak).toBe('verdant_cloak');

    // Clear slot with null
    const cleared = (await a.agent.post('/api/cosmetics/equip').send({ slot: 'dye', id: null }).expect(200)).body.cosmetics;
    expect(cleared.active.dye).toBeNull();
  });
});
