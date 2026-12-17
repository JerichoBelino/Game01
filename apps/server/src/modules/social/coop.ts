/**
 * Co-Op Multiplayer Party Raids:
 * Shared boss instances scoped to a live Party (or solo instance if not in a party).
 * All party members battle the exact same boss HP pool; every hit deducts live HP,
 * updates the party damage board, and when defeated every participant claims the
 * Co-Op clear reward with +25% bonus Gold & Gems per extra party ally!
 */
import crypto from 'node:crypto';
import {
  COOP_PARTY_BONUS_PER_ALLY, COOP_RAID_LIST, COOP_RAIDS, coopRaidFighter, createBattle, randomSeed,
  type BattleState,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { battles } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { addItem, changeCurrency } from '../economy/service.js';
import type { CharacterRow } from '../characters/service.js';
import { allyFighters, type Outcome } from '../battles/service.js';
import { partyGroupOf } from './party.js';

interface CoopRun {
  runId: string;
  scopeKey: string;
  raidId: string;
  hp: number;
  maxHp: number;
  defeatedAt: number | null;
  startedBy: string;
  startedAt: number;
  /** characterId -> { name, damage, fights, claimed } */
  hits: Map<string, { name: string; damage: number; fights: number; claimed: boolean }>;
}

/** Active co-op raid run per scopeKey (`party:<partyId>` or `solo:<charId>`). */
const runsByScope = new Map<string, CoopRun>();
const runsById = new Map<string, CoopRun>();

function scopeFor(characterId: string) {
  const g = partyGroupOf(characterId);
  if (g) return { key: `party:${g.id}`, partySize: g.members.length, memberIds: g.members };
  return { key: `solo:${characterId}`, partySize: 1, memberIds: [characterId] };
}

export function coopState(c: CharacterRow) {
  const sc = scopeFor(c.id);
  const run = runsByScope.get(sc.key) ?? null;
  const bonusPct = Math.round((sc.partySize - 1) * COOP_PARTY_BONUS_PER_ALLY * 100);
  const active = run ? (() => {
    const def = COOP_RAIDS[run.raidId];
    const me = run.hits.get(c.id);
    const board = [...run.hits.values()]
      .filter((h) => h.damage > 0 || h.fights > 0)
      .sort((a, b) => b.damage - a.damage);
    return {
      runId: run.runId,
      raidId: run.raidId,
      name: def.name,
      bossName: def.bossName,
      speciesId: def.speciesId,
      element: def.element,
      hp: run.hp,
      maxHp: run.maxHp,
      defeated: !!run.defeatedAt,
      fightsLeft: Math.max(0, def.fightsPerRun - (me?.fights ?? 0)),
      fightsPerRun: def.fightsPerRun,
      myDamage: me?.damage ?? 0,
      canClaim: !!run.defeatedAt && !!me && me.damage > 0 && !me.claimed,
      claimed: !!me?.claimed,
      startedBy: run.startedBy,
      board,
      reward: def.reward,
    };
  })() : null;

  return {
    partySize: sc.partySize,
    bonusPct,
    raids: COOP_RAID_LIST.map((r) => ({
      id: r.id,
      name: r.name,
      minLevel: r.minLevel,
      bossName: r.bossName,
      speciesId: r.speciesId,
      element: r.element,
      blurb: r.blurb,
      maxHp: r.maxHp,
      fightsPerRun: r.fightsPerRun,
      reward: r.reward,
      locked: c.level < r.minLevel,
    })),
    active,
  };
}

/** Launches a new shared Co-Op Party Raid for the player's current Party (or solo). */
export function startCoopRun(c: CharacterRow, raidId: string) {
  const def = COOP_RAIDS[raidId];
  if (!def) throw new HttpError(404, 'Unknown Co-Op Raid');
  if (c.level < def.minLevel) throw new HttpError(409, `Requires level ${def.minLevel} to launch ${def.name}`);
  const sc = scopeFor(c.id);
  const prev = runsByScope.get(sc.key);
  if (prev && !prev.defeatedAt) {
    throw new HttpError(409, `Your group already has an active run in ${COOP_RAIDS[prev.raidId].name}. Defeat it first!`);
  }
  const run: CoopRun = {
    runId: crypto.randomUUID(),
    scopeKey: sc.key,
    raidId: def.id,
    hp: def.maxHp,
    maxHp: def.maxHp,
    defeatedAt: null,
    startedBy: c.name,
    startedAt: Date.now(),
    hits: new Map(),
  };
  runsByScope.set(sc.key, run);
  runsById.set(run.runId, run);
  return { state: coopState(c), memberIds: sc.memberIds, message: `${c.name} launched the Co-Op Raid: ${def.name}!` };
}

/** Starts a live battle against the Party's active Co-Op Raid Boss. */
export async function startCoopBattle(tx: Tx, c: CharacterRow) {
  const sc = scopeFor(c.id);
  const run = runsByScope.get(sc.key);
  if (!run) throw new HttpError(409, 'Launch a Co-Op Party Raid first');
  if (run.defeatedAt || run.hp <= 0) throw new HttpError(409, 'This Co-Op Raid boss is already defeated! Claim your rewards or start a new run.');
  const def = COOP_RAIDS[run.raidId];
  const me = run.hits.get(c.id) ?? { name: c.name, damage: 0, fights: 0, claimed: false };
  if (me.fights >= def.fightsPerRun) throw new HttpError(409, `You have used all ${def.fightsPerRun} attempts in this Co-Op Raid run.`);
  me.fights += 1;
  me.name = c.name;
  run.hits.set(c.id, me);

  const { ch, pets, active } = await allyFighters(tx, c);
  const seed = randomSeed();
  const enemy = coopRaidFighter(def, run.hp, run.maxHp, c.level);
  const state = createBattle({ kind: 'raid', character: ch, pets, active, enemies: [enemy], seed });
  state.coop = { runId: run.runId, raidId: def.id, startHp: run.hp, turnLimit: def.turnLimit };
  const [row] = await tx.insert(battles).values({ characterId: c.id, kind: 'raid', state, seed, turn: 1 }).returning();
  return row;
}

/** Settles a finished Co-Op Raid fight: deducts damage from the shared boss HP pool and awards battle gold. */
export async function settleCoopRaid(tx: Tx, characterId: string, state: BattleState, battleId: string): Promise<Outcome> {
  const info = state.coop!;
  const def = COOP_RAIDS[info.raidId];
  const endHp = Math.max(0, state.enemies[0]?.hp ?? 0);
  const dealt = Math.max(0, info.startHp - endHp);
  const run = runsById.get(info.runId);
  let defeated = false;
  if (run) {
    run.hp = Math.max(0, run.hp - dealt);
    const entry = run.hits.get(characterId);
    if (entry) entry.damage += dealt;
    if (run.hp <= 0 && !run.defeatedAt) {
      run.defeatedAt = Date.now();
      defeated = true;
    }
  }
  const battleGold = Math.max(40, Math.round(dealt / 45));
  await changeCurrency(tx, characterId, 'gold', battleGold, { kind: 'coop_hit', refType: 'battle', refId: battleId });
  const lines = [
    `Co-Op Raid: dealt ${dealt.toLocaleString()} damage to ${def.bossName} (+${battleGold} Gold)!`,
    ...(defeated ? [`${def.bossName} has fallen! Everyone in your party can now claim the Co-Op Raid reward!`] : []),
  ];
  return {
    status: state.status,
    raid: { damage: dealt, defeated, dealt: [dealt] },
    lines,
  };
}

/** Claims the Co-Op Party Raid clear reward (+25% Gold & Gems per extra party ally) once per defeated run. */
export async function claimCoopReward(tx: Tx, c: CharacterRow) {
  const sc = scopeFor(c.id);
  const run = runsByScope.get(sc.key);
  if (!run || !run.defeatedAt) throw new HttpError(409, 'No defeated Co-Op Raid reward ready to claim');
  const me = run.hits.get(c.id);
  if (!me || me.damage <= 0) throw new HttpError(409, 'Deal damage to the boss to earn the Co-Op reward');
  if (me.claimed) throw new HttpError(409, 'You already claimed this Co-Op Raid reward');
  me.claimed = true;

  const def = COOP_RAIDS[run.raidId];
  const mult = 1 + (sc.partySize - 1) * COOP_PARTY_BONUS_PER_ALLY;
  const goldAmt = Math.round(def.reward.gold * mult);
  const gemAmt = Math.round(def.reward.gems * mult);
  const ref = { kind: 'coop_clear', refType: 'coop_raid', refId: run.runId };
  await changeCurrency(tx, c.id, 'gold', goldAmt, ref);
  await changeCurrency(tx, c.id, 'gems', gemAmt, ref);
  for (const [itemId, qty] of def.reward.items) await addItem(tx, c.id, itemId, qty, ref);
  const bonusLabel = sc.partySize > 1 ? ` (includes +${Math.round((mult - 1) * 100)}% Party Co-Op bonus!)` : '';
  return {
    message: `Claimed ${def.name} reward: +${goldAmt} Gold, +${gemAmt} Gems, and raid loot${bonusLabel}`,
    state: coopState(c),
  };
}

/** Resets in-memory co-op runs (used by automated tests). */
export function resetCoopRuns() {
  runsByScope.clear();
  runsById.clear();
}
