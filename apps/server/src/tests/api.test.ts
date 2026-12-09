import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { sql, eq } from 'drizzle-orm';
import type { Express } from 'express';
import { SUNMEADOW, SALTWIND, findChar, type Action } from '@wildbond/shared';
import { makeDb, type Db } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';
import { seed } from '../db/seed.js';
import { createApp } from '../app.js';
import { battles, characters, creatureInstances, currencies, itemInstances, questProgress, transactions } from '../db/schema.js';
import { addItem, changeCurrency } from '../modules/economy/service.js';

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
    await place(character.id, 'sunmeadow', 34, 15, { level: 12 });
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
    await place(character.id, 'sunmeadow', 34, 15);
    const blocked = await agent.post('/api/world/step').send({ dir: 'right' }).expect(200);
    expect(blocked.body.moved).toBe(false);
    expect(blocked.body.lines[0]).toContain('level 10');
    await db.update(characters).set({ level: 10 }).where(eq(characters.id, character.id));
    const there = await agent.post('/api/world/step').send({ dir: 'right' }).expect(200);
    expect(there.body.warp).toBe('saltwind');
    expect(await charRow(character.id)).toMatchObject({ mapId: 'saltwind', x: 1, y: 6 });
    const back = await agent.post('/api/world/step').send({ dir: 'left' }).expect(200);
    expect(back.body.warp).toBe('sunmeadow');
    expect(await charRow(character.id)).toMatchObject({ mapId: 'sunmeadow', x: 34, y: 15 });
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
