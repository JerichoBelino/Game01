/**
 * Player duels. Two tamers standing in a map's Duel Grounds can challenge each other; once accepted, a 'pvp'
 * battle row (owned by the challenger, side a) holds both teams. Each round waits for both players' moves,
 * then the shared engine resolves it. A player who goes quiet for a minute has the AI move for them, and
 * either side can forfeit. Duels pay nothing and cost nothing: they only count wins and losses.
 */
import { and, eq, sql } from 'drizzle-orm';
import {
  autoActions, createBattle, getMap, inDuelGrounds, mirrorState, randomSeed, resolveRound, validateActions,
  type Action, type BattleState, type Fighter,
} from '@wildbond/shared';
import type { Db, Tx } from '../../db/client.js';
import { battleLogs, battles, characters } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { lockCharacter, type CharacterRow } from '../characters/service.js';
import { activeBattleGuard } from '../world/guards.js';
import { allyFighters } from '../battles/service.js';

type BattleRow = typeof battles.$inferSelect;
export type DuelSide = 'a' | 'b';

/** How long a player has to pick moves once the other side is ready. */
export const DUEL_TURN_MS = 60_000;
/** How long a challenge stays open. */
export const CHALLENGE_MS = 30_000;

/** Open challenges, challenger id -> target id + expiry. In memory: a restart just drops them. */
const challenges = new Map<string, { to: string; until: number }>();

export function sideOf(b: BattleRow, characterId: string): DuelSide | null {
  const d = (b.state as BattleState).duel;
  if (!d) return null;
  return d.a === characterId ? 'a' : d.b === characterId ? 'b' : null;
}

/** The duel as one player sees it: their team on the ally side, the rival's on the enemy side. */
export function duelView(b: BattleRow, characterId: string) {
  const side = sideOf(b, characterId);
  const raw = b.state as BattleState;
  const s = structuredClone(side === 'b' ? mirrorState(raw) : raw);
  const d = raw.duel!;
  const strip = (f: Fighter) => { delete f.ivs; return f; };
  const status = side === 'b' ? (b.status === 'won' ? 'lost' : b.status === 'lost' ? 'won' : b.status) : b.status;
  return {
    id: b.id, kind: b.kind, bossId: null, status, turn: b.turn, capturable: false, phase: s.phase,
    allies: s.allies.map(strip), bench: [], enemies: s.enemies.map(strip), rewards: b.rewards,
    duel: {
      opponent: side === 'b' ? d.names.a : d.names.b,
      look: (side === 'b' ? d.looks?.a : d.looks?.b) ?? null,
      waiting: !!(side && d.pending[side]),
      deadline: d.deadline ?? null,
    },
  };
}

async function charByName(tx: Tx, name: string) {
  const [c] = await tx.select().from(characters).where(sql`lower(${characters.name}) = lower(${name})`);
  if (!c) throw new HttpError(404, `No tamer named ${name}`);
  return c;
}

function bothInGrounds(a: CharacterRow, b: CharacterRow) {
  if (a.mapId !== b.mapId) return false;
  const m = getMap(a.mapId);
  return inDuelGrounds(m, a.x, a.y) && inDuelGrounds(m, b.x, b.y);
}

/** Challenger asks; returns the target so the route can tell them. */
export async function challenge(db: Db, fromId: string, targetName: string, isOnline: (id: string) => boolean) {
  return db.transaction(async (tx) => {
    const me = await lockCharacter(tx, fromId);
    const them = await charByName(tx, targetName);
    if (them.id === me.id) throw new HttpError(400, 'You cannot duel yourself');
    if (!isOnline(them.id)) throw new HttpError(409, `${them.name} is not online`);
    if (!inDuelGrounds(getMap(me.mapId), me.x, me.y)) throw new HttpError(409, 'Step into the Duel Grounds first');
    if (!bothInGrounds(me, them)) throw new HttpError(409, `${them.name} is not in the Duel Grounds`);
    await activeBattleGuard(tx, me.id);
    const [busy] = await tx.select({ id: battles.id }).from(battles).where(and(eq(battles.status, 'active'), sql`(${battles.characterId} = ${them.id} or (${battles.kind} = 'pvp' and ${battles.state}->'duel'->>'b' = ${them.id}))`));
    if (busy) throw new HttpError(409, `${them.name} is busy in a battle`);
    challenges.set(me.id, { to: them.id, until: Date.now() + CHALLENGE_MS });
    return { me, them };
  });
}

export function declineChallenge(fromId: string, toId: string) {
  const c = challenges.get(fromId);
  if (c?.to === toId) challenges.delete(fromId);
}

/** The challenged player accepts: both teams line up at full strength and round 1 begins. */
export async function acceptChallenge(db: Db, toId: string, fromId: string) {
  return db.transaction(async (tx) => {
    const c = challenges.get(fromId);
    if (!c || c.to !== toId || c.until < Date.now()) throw new HttpError(409, 'That challenge is no longer open');
    challenges.delete(fromId);
    // lock both in id order so two accepts can never deadlock
    const [first, second] = [fromId, toId].sort();
    const r1 = await lockCharacter(tx, first), r2 = await lockCharacter(tx, second);
    const a = r1.id === fromId ? r1 : r2, b = r1.id === fromId ? r2 : r1;
    if (!bothInGrounds(a, b)) throw new HttpError(409, 'You both need to stand in the Duel Grounds');
    await activeBattleGuard(tx, a.id);
    await activeBattleGuard(tx, b.id);
    const A = await allyFighters(tx, a), B = await allyFighters(tx, b);
    // a fair fight: everyone starts full
    const fresh = (f: Fighter) => ({ ...f, hp: f.maxHp, mp: f.maxMp, statuses: [], cooldowns: {}, shield: 0, defending: false });
    const foe = (f: Fighter, id: string): Fighter => ({ ...fresh(f), id, side: 'enemy' });
    const seed = randomSeed();
    const state = createBattle({ kind: 'pvp', character: fresh(A.ch), pets: A.pets.map(fresh), active: A.active, enemies: [foe(B.ch, 'o'), ...B.pets.map((p) => foe(p, p.id))], seed });
    state.capturable = false;
    state.duel = { a: a.id, b: b.id, names: { a: a.name, b: b.name }, looks: { a: { appearance: a.appearance, classId: a.classId }, b: { appearance: b.appearance, classId: b.classId } }, pending: {} };
    const [row] = await tx.insert(battles).values({ characterId: a.id, kind: 'pvp', state, seed, turn: 1 }).returning();
    return { row, a, b };
  });
}

export interface DuelRound { row: BattleRow; events: unknown[] | null; done: boolean }

async function lockDuel(tx: Tx, id: string, characterId: string) {
  const [b] = await tx.select().from(battles).where(eq(battles.id, id)).for('update');
  if (!b || b.kind !== 'pvp') throw new HttpError(404, 'Duel not found');
  const side = sideOf(b, characterId);
  if (!side) throw new HttpError(404, 'Duel not found');
  if (b.status !== 'active') throw new HttpError(409, 'This duel is already over', 'battle_over');
  return { b, side };
}

/** Resolves the round once both sides are in, writes it, and settles the duel when someone falls. */
async function resolve(tx: Tx, b: BattleRow, state: BattleState, aActs: Action[], bActs: Action[]): Promise<DuelRound> {
  const result = resolveRound({ ...state, duel: { ...state.duel!, pending: {} } }, aActs, {}, bActs);
  result.state.duel = { ...state.duel!, pending: {}, deadline: undefined };
  await tx.insert(battleLogs).values({ battleId: b.id, turn: b.turn, actions: [...aActs, ...bActs], events: result.events });
  const done = result.state.status !== 'active';
  if (done) await settle(tx, result.state);
  const [row] = await tx.update(battles).set({
    state: result.state, turn: result.state.turn, status: result.state.status, version: sql`${battles.version} + 1`, updatedAt: sql`now()`,
  }).where(eq(battles.id, b.id)).returning();
  return { row, events: result.events, done };
}

/** Counts the result on both tamers (flags.duel_wins / duel_losses). */
async function settle(tx: Tx, state: BattleState) {
  const d = state.duel!;
  const winner = state.status === 'won' ? d.a : state.status === 'lost' ? d.b : null;
  if (!winner) return;
  const loser = winner === d.a ? d.b : d.a;
  for (const [id, key] of [[winner, 'duel_wins'], [loser, 'duel_losses']] as const) {
    await tx.update(characters).set({ flags: sql`jsonb_set(${characters.flags}, ${`{${key}}`}, to_jsonb(coalesce((${characters.flags}->>${key})::int, 0) + 1))` }).where(eq(characters.id, id));
  }
}

/** One player's moves for this turn. Waits for the rival, or resolves when they were already in. */
export async function submitDuel(db: Db, characterId: string, id: string, turn: number, actions: Action[]): Promise<DuelRound> {
  return db.transaction(async (tx) => {
    const { b, side } = await lockDuel(tx, id, characterId);
    if (b.turn !== turn) throw new HttpError(409, 'Out of date: that turn was already played', 'stale_turn');
    const state = b.state as BattleState;
    const d = state.duel!;
    if (d.pending[side]) throw new HttpError(409, 'Your moves are already in. Waiting for your rival.');
    const err = validateActions(side === 'a' ? state : mirrorState(state), actions, {});
    if (err) throw new HttpError(400, err);
    const other: DuelSide = side === 'a' ? 'b' : 'a';
    const theirs = d.pending[other];
    if (!theirs) {
      const next = { ...state, duel: { ...d, pending: { ...d.pending, [side]: actions }, deadline: Date.now() + DUEL_TURN_MS } };
      const [row] = await tx.update(battles).set({ state: next, version: sql`${battles.version} + 1`, updatedAt: sql`now()` }).where(eq(battles.id, b.id)).returning();
      return { row, events: null, done: false };
    }
    return side === 'a' ? resolve(tx, b, state, actions, theirs) : resolve(tx, b, state, theirs, actions);
  });
}

/** The waiting player's nudge: once the rival's minute is up, the AI moves for them. */
export async function nudgeDuel(db: Db, characterId: string, id: string): Promise<DuelRound | null> {
  return db.transaction(async (tx) => {
    const { b, side } = await lockDuel(tx, id, characterId);
    const state = b.state as BattleState;
    const d = state.duel!;
    if (!d.pending[side] || !d.deadline || Date.now() < d.deadline) return null;
    const other: DuelSide = side === 'a' ? 'b' : 'a';
    if (d.pending[other]) return null;
    const auto = autoActions(other === 'a' ? state : mirrorState(state), b.seed + b.turn);
    return side === 'a' ? resolve(tx, b, state, d.pending.a!, auto) : resolve(tx, b, state, auto, d.pending.b!);
  });
}

/** Gives up: the other side wins. */
export async function forfeitDuel(db: Db, characterId: string, id: string): Promise<DuelRound> {
  return db.transaction(async (tx) => {
    const { b, side } = await lockDuel(tx, id, characterId);
    const state = structuredClone(b.state as BattleState);
    state.status = side === 'a' ? 'lost' : 'won';
    state.duel = { ...state.duel!, pending: {}, deadline: undefined };
    await settle(tx, state);
    const events = [{ t: 'text', text: `${side === 'a' ? state.duel.names.a : state.duel.names.b} gives up the duel.` }, { t: 'end', status: state.status }];
    const [row] = await tx.update(battles).set({ state, status: state.status, version: sql`${battles.version} + 1`, updatedAt: sql`now()` }).where(eq(battles.id, b.id)).returning();
    return { row, events, done: true };
  });
}

export function duelists(b: BattleRow) {
  const d = (b.state as BattleState).duel!;
  return [d.a, d.b];
}
