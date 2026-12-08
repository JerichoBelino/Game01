import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { sql, eq } from 'drizzle-orm';
import type { Express } from 'express';
import { SUNMEADOW, findChar, type Action } from '@wildbond/shared';
import { makeDb, type Db } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';
import { seed } from '../db/seed.js';
import { createApp } from '../app.js';
import { battles, characters, creatureInstances, currencies, transactions } from '../db/schema.js';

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
  await agent.post('/api/auth/register').send({ email, password: 'hunter2hunter2' }).expect(201);
  const r = await agent.post('/api/characters').send({ name, classId, starter, appearance }).expect(201);
  return { agent, character: r.body.character };
}

async function charRow(id: string) {
  return (await db.select().from(characters).where(eq(characters.id, id)))[0];
}

/** Walks back and forth in tall grass until a wild battle starts. */
async function findBattle(agent: request.Agent, id: string) {
  const grass = { x: 1, y: 10 }; // west meadow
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
    await db.update(characters).set({ x: 1, y: 1 }).where(eq(characters.id, character.id));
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
