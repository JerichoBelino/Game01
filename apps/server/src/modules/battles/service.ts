import { and, eq, sql } from 'drizzle-orm';
import {
  applyXp, BOSSES, BOSS_CORE, bossFighters, characterFighter, computeRewards, createBattle, maxLevelFor, MAX_CHAR_LEVEL, petFighter,
  randomSeed, resolveRound, arrangeFormation, applyFormation, normalizeFormation, Rng, getMap, validateActions, wildFighter, getSpecies, creatureStats, canEvolve, dungeonFighters, parseRun, DUNGEONS, RARITIES,
  type Action, type BattleState, type ClassId, type EncounterZone, type Fighter, type Rewards,
} from '@wildbond/shared';
import type { Db, Tx } from '../../db/client.js';
import { battleLogs, battles, characterStats as statsT, characters, creatureInstances } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { involves } from '../world/guards.js';
import { addItem, changeCurrency, inventoryCounts, removeItem } from '../economy/service.js';
import { giveCreature, healAllCreatures, markSeen, teamOf } from '../creatures/service.js';
import { fullStats, healCharacter, lockCharacter, type CharacterRow } from '../characters/service.js';
import { battleQuestEvents, questEvents, type QuestUpdate } from '../quests/service.js';
import { modsFor } from '../live/events.js';
import { dungeonStageDone } from '../live/dungeons.js';
import { settleRaid } from '../social/raids.js';
import { settleCoopRaid } from '../social/coop.js';
import { PARTY_XP_BONUS, partyAlliesOnMap } from '../social/party.js';
import { recordBattleBounties } from '../quests/bounties.js';
import { settleArena, settleWorldBoss, towerCleared } from '../challenges/service.js';

type BattleRow = typeof battles.$inferSelect;

/** What the client may see: no RNG state, no hidden IVs. */
export function battleView(b: BattleRow) {
  const s = structuredClone(b.state as BattleState);
  const strip = (f: Fighter) => { delete f.ivs; return f; };
  return {
    id: b.id,
    kind: b.kind,
    bossId: b.bossId,
    status: b.status,
    turn: b.turn,
    capturable: s.capturable && (s.kind === 'wild' || s.phase >= 2),
    phase: s.phase,
    ...(s.raid ? { raid: { id: s.raid.id, revive: s.raid.revive } } : {}),
    ...(s.arena ? { arena: { name: s.arena.name, rating: s.arena.rating, look: s.arena.look } } : {}),
    ...(s.tower ? { tower: s.tower } : {}),
    allies: s.allies.map(strip),
    bench: s.bench.map(strip),
    enemies: s.enemies.map(strip),
    rewards: b.rewards,
  };
}

export async function allyFighters(tx: Tx, c: CharacterRow) {
  const [st] = await tx.select().from(statsT).where(eq(statsT.characterId, c.id));
  const stats = await fullStats(tx, c);
  const ch = characterFighter({ name: c.name, classId: c.classId as ClassId, level: c.level, stats, hp: st.hp, mp: st.mp });
  const team = await teamOf(tx, c.id, true);
  const fighter = (p: (typeof team)[number]) => petFighter({ instanceId: p.id, speciesId: p.speciesId, nickname: p.nickname, level: p.level, ivs: p.ivs, hp: p.hp, awakening: p.awakening }, 'ally', `p:${p.id}`);
  // formation: who stands where, with its bonuses; too-strong pets stay home
  const f = arrangeFormation(normalizeFormation(c.formation), c.level, team);
  applyFormation(ch, f.bonus, f.charCell);
  const byId = new Map(team.map((p) => [p.id, p]));
  const front = f.pets.map((x) => applyFormation(fighter(byId.get(x.id)!), f.bonus, x.cell));
  // only the formation's four pets fight; the rest of the team stays home (no bench, no swaps)
  return { ch, pets: front, active: front.length };
}

async function insertBattle(tx: Tx, c: CharacterRow, state: BattleState, seed: number) {
  const [row] = await tx.insert(battles).values({ characterId: c.id, kind: state.kind, bossId: state.bossId, state, seed, turn: 1 }).returning();
  await markSeen(tx, c.id, state.enemies.map((e) => e.speciesId).filter((x): x is string => !!x));
  return row;
}

export async function startWildBattle(tx: Tx, c: CharacterRow, zone: EncounterZone, rng: Rng, leadSpeciesId?: string) {
  const { ch, pets, active } = await allyFighters(tx, c);
  if (ch.hp <= 0 && !pets.some((p) => p.hp > 0)) return null;
  const size = Math.min(zone.maxGroup, rng.weighted<number>([[1, 6], [2, 3], [3, 1]]));
  // events can make rare (and rarer) creatures show up more often
  const { rare } = await modsFor(tx, c.mapId);
  const table = rare === 1 ? zone.table : zone.table.map(([sp, w]) => [sp, RARITIES.indexOf(getSpecies(sp).rarity) >= RARITIES.indexOf('rare') ? w * rare : w] as [string, number]);
  const validLead = leadSpeciesId && zone.table.some(([sp]) => sp === leadSpeciesId) ? leadSpeciesId : undefined;
  const enemies = Array.from({ length: size }, (_, i) =>
    wildFighter(i === 0 && validLead ? validLead : rng.weighted(table), rng.int(zone.minLevel, zone.maxLevel), rng, `e${i}`));
  const seed = randomSeed();
  const state = createBattle({ kind: 'wild', character: ch, pets, active, enemies, seed });
  return insertBattle(tx, c, state, seed);
}

export async function startBossBattle(tx: Tx, c: CharacterRow, bossId: string) {
  const boss = BOSSES[bossId];
  if (!boss) throw new HttpError(404, 'Unknown boss');
  if (boss.requiresFlag && !c.flags[boss.requiresFlag]) throw new HttpError(409, 'Something holds you back. You are not ready yet.');
  if (!boss.repeatable && c.flags[boss.flag]) throw new HttpError(409, 'Already done');
  if (BOSS_CORE[bossId] && c.flags[`caught_${bossId}`]) throw new HttpError(409, `${boss.name} already travels with you.`);
  const { ch, pets, active } = await allyFighters(tx, c);
  const seed = randomSeed();
  const state = createBattle({ kind: 'boss', bossId, character: ch, pets, active, enemies: bossFighters(bossId, new Rng(seed ^ 0xabcdef)), seed });
  return insertBattle(tx, c, state, seed);
}

/** Starts the next stage of the character's dungeon run (flags.dun). */
export async function startDungeonBattle(tx: Tx, c: CharacterRow) {
  const run = parseRun(c.flags.dun);
  if (!run) throw new HttpError(409, 'You are not in a dungeon');
  const d = DUNGEONS[run.id];
  if (run.stage >= d.stages.length) throw new HttpError(409, 'This run is already over');
  const { ch, pets, active } = await allyFighters(tx, c);
  if (ch.hp <= 0 && !pets.some((p) => p.hp > 0)) throw new HttpError(409, 'Your team is too worn out to go on');
  const seed = randomSeed();
  const state = createBattle({ kind: 'dungeon', dungeon: run, character: ch, pets, active, enemies: dungeonFighters(run.id, run.stage, new Rng(seed ^ 0x5eed)), seed });
  return insertBattle(tx, c, state, seed);
}

export async function activeBattle(db: Db, characterId: string) {
  const [b] = await db.select().from(battles).where(and(involves(characterId), eq(battles.status, 'active')));
  return b ?? null;
}

export async function getBattle(db: Db, characterId: string, id: string) {
  const [b] = await db.select().from(battles).where(and(eq(battles.id, id), eq(battles.characterId, characterId)));
  if (!b) throw new HttpError(404, 'Battle not found');
  return b;
}

export interface Outcome {
  status: BattleState['status'];
  rewards?: Rewards & { levelUps: { name: string; level: number }[]; evolveReady: string[]; caught: { id: string; speciesId: string; location: string }[]; bossItems?: [string, number][]; bossGems?: number };
  lines: string[];
  quests?: QuestUpdate[];
  dungeon?: { id: string; stage: number; total: number; next: number | null; rewards: string[] };
  raid?: { damage: number; defeated: boolean; dealt: number[] };
  arena?: { won: boolean; delta: number; rating: number; tier: string; promoted: boolean };
  tower?: { floor: number; cleared: boolean; reward: { gold: number; gems: number; items: [string, number][] } | null };
}

/** Resolves one round. Everything happens in a single transaction with the battle row locked. */
export async function submitRound(db: Db, characterId: string, battleId: string, turn: number, actions: Action[]) {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(battles).where(and(eq(battles.id, battleId), eq(battles.characterId, characterId))).for('update');
    if (!b) throw new HttpError(404, 'Battle not found');
    if (b.kind === 'pvp') throw new HttpError(409, 'Duels take moves at /duels');
    if (b.status !== 'active') throw new HttpError(409, 'This battle is already over', 'battle_over');
    if (b.turn !== turn) throw new HttpError(409, 'Out of date: that turn was already played', 'stale_turn');
    const state = b.state as BattleState;
    const inv = await inventoryCounts(tx, characterId, true);
    const err = validateActions(state, actions, inv);
    if (err) throw new HttpError(400, err);
    const result = resolveRound(state, actions, inv);
    for (const [itemId, qty] of Object.entries(result.used)) {
      await removeItem(tx, characterId, itemId, qty, { kind: 'battle_use', refType: 'battle', refId: b.id });
    }
    await tx.insert(battleLogs).values({ battleId: b.id, turn: b.turn, actions, events: result.events });
    let outcome: Outcome | undefined;
    let rewards: unknown = null;
    if (result.state.status !== 'active') {
      outcome = await finishBattle(tx, characterId, b, result.state);
      rewards = outcome;
    }
    const [row] = await tx.update(battles).set({
      state: result.state, turn: result.state.turn, status: result.state.status, version: sql`${battles.version} + 1`,
      rewards, updatedAt: sql`now()`,
    }).where(and(eq(battles.id, b.id), eq(battles.version, b.version))).returning();
    if (!row) throw new HttpError(409, 'Battle changed underneath you, try again', 'stale_turn');
    return { battle: battleView(row), events: result.events, outcome };
  });
}

/** Ends a battle, then fully restores the tamer (HP and MP) and every pet, whatever the outcome. */
async function finishBattle(tx: Tx, characterId: string, b: BattleRow, state: BattleState): Promise<Outcome> {
  const outcome = await settleBattle(tx, characterId, b, state);
  await healAllCreatures(tx, characterId);
  await healCharacter(tx, await lockCharacter(tx, characterId));
  return outcome;
}

async function settleBattle(tx: Tx, characterId: string, b: BattleRow, state: BattleState): Promise<Outcome> {
  if (state.coop) return settleCoopRaid(tx, characterId, state, b.id);
  if (state.kind === 'raid') return settleRaid(tx, characterId, state, b.id);
  if (state.kind === 'worldboss') return settleWorldBoss(tx, characterId, state, b.id);
  if (state.kind === 'arena') return settleArena(tx, characterId, state, b.id);
  if (state.kind === 'tower' && state.status !== 'won') {
    const floor = state.tower!.floor;
    return { status: state.status, lines: [state.status === 'fled' ? `You step back down from floor ${floor}.` : `Floor ${floor} was too much this time. Train up and climb again; the tower costs nothing to retry.`], tower: { floor, cleared: false, reward: null } };
  }
  const c = await lockCharacter(tx, characterId);
  const lines: string[] = [];
  const everyone = [...state.allies, ...state.bench];
  const chF = everyone.find((f) => f.kind === 'character')!;
  const won = state.status === 'won' || state.status === 'captured';

  // persist HP / MP of everyone who came along
  for (const f of everyone) {
    if (f.kind === 'creature' && f.instanceId) await tx.update(creatureInstances).set({ hp: f.hp }).where(and(eq(creatureInstances.id, f.instanceId), eq(creatureInstances.ownerId, characterId)));
  }
  await tx.update(statsT).set({ hp: Math.max(chF.hp, won ? 1 : 0), mp: chF.mp, updatedAt: sql`now()` }).where(eq(statsT.characterId, characterId));

  if (state.status === 'lost') {
    await tx.update(statsT).set({ battlesLost: sql`${statsT.battlesLost} + 1` }).where(eq(statsT.characterId, characterId));
    const [gold] = await tx.execute<{ amount: number }>(sql`SELECT amount FROM currencies WHERE character_id = ${characterId} AND kind = 'gold'`);
    const lost = Math.floor(Number(gold?.amount ?? 0) * 0.1);
    if (lost > 0) await changeCurrency(tx, characterId, 'gold', -lost, { kind: 'defeat_penalty', refType: 'battle', refId: b.id });
    const home = getMap(c.mapId).spawn;
    await tx.update(characters).set({ x: home.x, y: home.y, facing: 'down', stepsSinceEncounter: 0 }).where(eq(characters.id, characterId));
    await healAllCreatures(tx, characterId);
    await healCharacter(tx, c);
    if (b.bossId) lines.push(...BOSSES[b.bossId].defeat);
    if (state.dungeon) lines.push(...(await dungeonStageDone(tx, c, state.dungeon, false, b.id)).lines);
    lines.push(`Your team was overwhelmed. You wake up by the spring${lost ? ` and ${lost} gold is missing` : ''}.`);
    return { status: state.status, lines };
  }
  if (state.status === 'fled') return { status: state.status, lines: ['You got away safely.'] };

  // ----- victory or capture
  const r = computeRewards(state, b.seed + b.turn, await modsFor(tx, c.mapId));
  if (state.kind === 'wild' || state.kind === 'dungeon') {
    const partyAllies = await partyAlliesOnMap(tx, characterId, c.mapId);
    if (partyAllies > 0) {
      const mult = 1 + PARTY_XP_BONUS;
      r.charXp = Math.max(1, Math.round(r.charXp * mult));
      for (const k of Object.keys(r.petXp)) r.petXp[k] = Math.max(1, Math.round(r.petXp[k] * mult));
      lines.push(`Party Bond bonus: +15% XP (${partyAllies === 1 ? '1 party ally' : `${partyAllies} party allies`} nearby)!`);
    }
  }
  const levelUps: { name: string; level: number }[] = [];
  const evolveReady: string[] = [];

  const cx = applyXp(c.level, c.xp, r.charXp, MAX_CHAR_LEVEL);
  await tx.update(characters).set({ level: cx.level, xp: cx.xp, updatedAt: sql`now()` }).where(eq(characters.id, characterId));
  if (cx.gained) {
    levelUps.push({ name: c.name, level: cx.level });
    await healCharacter(tx, { ...c, level: cx.level });
  }

  for (const [instanceId, xp] of Object.entries(r.petXp)) {
    const [p] = await tx.select().from(creatureInstances).where(and(eq(creatureInstances.id, instanceId), eq(creatureInstances.ownerId, characterId))).for('update');
    if (!p) continue;
    const px = applyXp(p.level, p.xp, xp, maxLevelFor(p.speciesId));
    let hp = p.hp;
    if (px.gained) {
      const before = creatureStats(p.speciesId, p.level, p.ivs, p.awakening).hp;
      const after = creatureStats(p.speciesId, px.level, p.ivs, p.awakening).hp;
      hp = Math.min(after, p.hp + (after - before));
      levelUps.push({ name: p.nickname || getSpecies(p.speciesId).name, level: px.level });
      if (canEvolve(p.speciesId, px.level) && !canEvolve(p.speciesId, p.level)) evolveReady.push(p.nickname || getSpecies(p.speciesId).name);
    }
    await tx.update(creatureInstances).set({ level: px.level, xp: px.xp, hp, updatedAt: sql`now()` }).where(eq(creatureInstances.id, p.id));
  }

  const ref = { kind: 'battle_reward', refType: 'battle', refId: b.id };
  await changeCurrency(tx, characterId, 'gold', r.gold, ref);
  for (const [itemId, qty] of r.items) await addItem(tx, characterId, itemId, qty, ref);

  const caught: { id: string; speciesId: string; location: string }[] = [];
  for (const f of state.captured ?? []) {
    const row = await giveCreature(tx, characterId, {
      speciesId: f.speciesId!, level: f.level, ivs: f.ivs ?? { hp: 0, atk: 0, def: 0, spd: 0 }, hp: f.hp,
      caughtAt: state.kind === 'boss' ? `${getMap(c.mapId).name} (boss)` : getMap(c.mapId).name,
    });
    caught.push({ id: row.id, speciesId: row.speciesId, location: row.location });
  }
  await tx.update(statsT).set({
    battlesWon: sql`${statsT.battlesWon} + 1`, creaturesCaught: sql`${statsT.creaturesCaught} + ${caught.length}`,
  }).where(eq(statsT.characterId, characterId));

  let bossItems: [string, number][] | undefined;
  let bossGems = 0;
  if (b.bossId) {
    const boss = BOSSES[b.bossId];
    const first = !c.flags[boss.flag];
    const flags = { ...c.flags, [boss.flag]: true, ...(caught.some((x) => x.speciesId === BOSS_CORE[b.bossId!]) ? { [`caught_${b.bossId}`]: true } : {}) };
    c.flags = flags;
    await tx.update(characters).set({ flags, ...(b.bossId === 'ilex' && first ? { title: 'Grove Champion' } : {}) }).where(eq(characters.id, characterId));
    if (first) {
      bossItems = boss.rewards.items;
      await changeCurrency(tx, characterId, 'gold', boss.rewards.gold, { kind: 'boss_reward', refType: 'battle', refId: b.id });
      bossGems = boss.rewards.gems ?? 0;
      if (bossGems) await changeCurrency(tx, characterId, 'gems', bossGems, { kind: 'boss_reward', refType: 'battle', refId: b.id });
      for (const [itemId, qty] of boss.rewards.items) await addItem(tx, characterId, itemId, qty, { kind: 'boss_reward', refType: 'battle', refId: b.id });
    }
    const core = caught.find((x) => x.speciesId === BOSS_CORE[b.bossId!]);
    lines.push(...(core ? [`${getSpecies(core.speciesId).name} accepts your bond!`] : boss.victory));
  }
  let dungeon: Outcome['dungeon'];
  if (state.dungeon) {
    const d = await dungeonStageDone(tx, c, state.dungeon, true, b.id);
    lines.push(...d.lines);
    dungeon = { id: state.dungeon.id, stage: state.dungeon.stage, total: DUNGEONS[state.dungeon.id].stages.length, next: d.next, rewards: d.rewards };
  }
  let tower: Outcome['tower'];
  if (state.tower) {
    const t = await towerCleared(tx, characterId, state.tower.floor, b.id);
    lines.push(...t.lines);
    tower = { floor: state.tower.floor, cleared: true, reward: t.reward };
  }
  const defeated = state.enemies.filter((e) => e.hp <= 0 && e.speciesId).map((e) => e.speciesId!);
  const quests = await questEvents(tx, characterId, battleQuestEvents(c.mapId, defeated, caught.map((x) => x.speciesId), b.bossId));
  const bountyLines = await recordBattleBounties(tx, c, {
    kind: state.kind,
    defeatedSpecies: defeated,
    caughtCount: caught.length,
    clearedStageOrFloor: Boolean(dungeon || tower?.cleared),
  });
  lines.push(...bountyLines);
  return { status: state.status, rewards: { ...r, levelUps, evolveReady, caught, bossItems, bossGems }, lines, quests, dungeon, tower };
}
