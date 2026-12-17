import { DUNGEONS } from '../data/dungeons.js';
import { ELEMENT_MATERIAL, FORGE_STONE_DROP, MATERIAL_DROP } from '../data/economy.js';
import { elementMultiplier, type SkillElement } from '../elements.js';
import { getSkill, SKILLS, type Skill, type StatusId } from '../data/skills.js';
import { getSpecies, PASSIVES, skillsAtLevel } from '../data/creatures.js';
import { CLASSES, classSkillsAt, type ClassId, type ClassStats } from '../data/classes.js';
import { BOSSES, BOSS_CORE } from '../data/bosses.js';
import { RAID, RAIDS } from '../data/raids.js';
import { ARENA, WORLD_BOSS, WORLD_BOSSES, towerFloor, type ArenaBot } from '../data/challenges.js';
import { getItem } from '../data/items.js';
import { RARITY_INFO } from '../rarities.js';
import { captureChance, characterStats, creatureStats, goldYield, HP_SCALE, rollIvs, xpYield, ACTIVE_PETS as ACTIVE, type Ivs } from '../formulas.js';
import { Rng } from '../rng.js';
import type { Action, BattleEvent, BattleKind, BattleState, Fighter, Inventory, RoundResult, Side, StatusInst } from './types.js';
import { chooseEnemyAction } from './ai.js';

export const BASIC_ATTACK = 'strike';
const DISABLING: StatusId[] = ['stun', 'sleep', 'freeze'];
const AILMENTS: StatusId[] = ['burn', 'poison', 'bleed', 'stun', 'sleep', 'freeze'];
const DEBUFFS: StatusId[] = ['atk_down', 'def_down', 'spd_down'];

// ---------------------------------------------------------------- factories

export interface PetInput {
  instanceId: string;
  speciesId: string;
  nickname?: string | null;
  level: number;
  ivs: Ivs;
  hp: number;
  awakening?: number;
}

export function petFighter(p: PetInput, side: 'ally' | 'enemy', id: string): Fighter {
  const sp = getSpecies(p.speciesId);
  const st = creatureStats(p.speciesId, p.level, p.ivs, p.awakening ?? 0);
  return {
    id, side, kind: 'creature', name: p.nickname || sp.name, speciesId: sp.id, instanceId: p.instanceId,
    element: sp.element, level: p.level, maxHp: st.hp, hp: Math.min(st.hp, Math.max(0, p.hp)), maxMp: 0, mp: 0,
    atk: st.atk, def: st.def, spd: st.spd, crit: st.crit,
    skills: skillsAtLevel(sp.id, p.level, RARITY_INFO[sp.rarity].skillSlots),
    cooldowns: {}, statuses: [], shield: 0, defending: false, passive: sp.passive,
  };
}

export function wildFighter(speciesId: string, level: number, rng: Rng, id: string): Fighter {
  const ivs = rollIvs(rng);
  const f = petFighter({ instanceId: '', speciesId, level, ivs, hp: 9_999_999 }, 'enemy', id);
  f.ivs = ivs;
  return f;
}

export interface CharacterInput {
  name: string;
  classId: ClassId;
  level: number;
  stats: ClassStats;
  hp: number;
  mp: number;
}

export function characterFighter(c: CharacterInput): Fighter {
  const cls = CLASSES[c.classId];
  return {
    id: 'c', side: 'ally', kind: 'character', name: c.name, classId: c.classId, element: 'neutral', level: c.level,
    maxHp: c.stats.hp, hp: Math.min(c.stats.hp, Math.max(0, c.hp)), maxMp: c.stats.mp, mp: Math.min(c.stats.mp, Math.max(0, c.mp)),
    atk: c.stats.atk, def: c.stats.def, spd: c.stats.spd, crit: c.stats.crit,
    skills: classSkillsAt(c.classId, c.level), cooldowns: {}, statuses: [], shield: 0, defending: false,
    captureBonus: cls.captureBonus, passive: undefined,
  };
}

/** The fixed enemy line-up of one dungeon stage. */
export function dungeonFighters(dungeonId: string, stage: number, rng: Rng): Fighter[] {
  return DUNGEONS[dungeonId].stages[stage].enemies.map(([sp, lv], i) => wildFighter(sp, lv, rng, `e${i}`));
}

export function bossFighters(bossId: string, rng: Rng): Fighter[] {
  const boss = BOSSES[bossId];
  return boss.team.map((m, i) => {
    if (m.speciesId) {
      const f = wildFighter(m.speciesId, m.level, rng, `e${i}`);
      return f;
    }
    const s = m.stats!;
    return {
      id: `e${i}`, side: 'enemy', kind: 'character', name: m.name!, element: (m.element ?? 'neutral') as SkillElement, level: m.level,
      maxHp: s.hp, hp: s.hp, maxMp: 0, mp: 0, atk: s.atk, def: s.def, spd: s.spd, crit: 8,
      skills: m.skills ?? [], cooldowns: {}, statuses: [], shield: 0, defending: false,
    } satisfies Fighter;
  });
}

/** The week's raid bosses, at the guild's remaining health. A boss already at 0 starts the fight fallen. */
export function raidFighters(raidId: string, hp: number[], maxHp: number[], tamerLevel: number): Fighter[] {
  // the bosses always stand a few levels above whoever challenges them
  const level = Math.max(8, tamerLevel + RAID.levelsAbove);
  const k = level / 50;
  return RAIDS[raidId].bosses.map((b, i) => ({
    id: `e${i}`, side: 'enemy', kind: 'creature', name: b.name, speciesId: b.art, element: b.element, level,
    maxHp: maxHp[i], hp: Math.max(0, Math.min(maxHp[i], hp[i])), maxMp: 0, mp: 0,
    atk: Math.round(b.atk * k), def: Math.round(b.def * k), spd: Math.round(b.spd * k), crit: 10,
    skills: [...b.skills], cooldowns: {}, statuses: [], shield: 0, defending: false, baseHp: Math.round(b.baseHp * k), huge: true,
  } satisfies Fighter));
}

/** The world boss, at the server's remaining health. */
export function worldBossFighter(bossId: string, hp: number, maxHp: number, tamerLevel: number): Fighter {
  const b = WORLD_BOSSES[bossId];
  const level = Math.max(8, tamerLevel + WORLD_BOSS.levelsAbove);
  const k = level / 50;
  return {
    id: 'e0', side: 'enemy', kind: 'creature', name: `${b.name}, ${b.title}`, speciesId: b.art, element: b.element, level,
    maxHp, hp: Math.max(0, Math.min(maxHp, hp)), maxMp: 0, mp: 0,
    atk: Math.round(b.atk * k), def: Math.round(b.def * k), spd: Math.round(b.spd * k), crit: 10,
    skills: [...b.skills], cooldowns: {}, statuses: [], shield: 0, defending: false, baseHp: Math.round(b.baseHp * k), huge: true,
  };
}

/** One tower floor: the same creatures every time; a guardian (bigger and much tougher) every 5th floor. */
export function towerFighters(floor: number): Fighter[] {
  const f = towerFloor(floor);
  const rng = new Rng(0x7011 ^ floor);
  return f.enemies.map(([sp, lv], i) => {
    const x = wildFighter(sp, lv, rng, `e${i}`);
    const grow = (n: number, m: number) => Math.round(n * m);
    let m = f.boost;
    if (f.guardian && i === 0) {
      x.name = `Guardian ${x.name}`;
      x.huge = true;
      x.maxHp = x.hp = grow(x.maxHp, 2.6 * m);
      m *= 1.2;
    } else x.maxHp = x.hp = grow(x.maxHp, m);
    x.atk = grow(x.atk, m); x.def = grow(x.def, m); x.spd = grow(x.spd, Math.sqrt(m));
    delete x.ivs; // tower creatures cannot be bound
    return x;
  });
}

/** A wandering arena rival and their pets, all at full strength. */
export function arenaBotFighters(bot: ArenaBot, seed: number): Fighter[] {
  const rng = new Rng(seed ^ 0xa7e4a);
  const st = characterStats(bot.classId, bot.level);
  const ch = { ...characterFighter({ name: bot.name, classId: bot.classId, level: bot.level, stats: st, hp: st.hp, mp: st.mp }), id: 'o', side: 'enemy' as const };
  const pets = bot.pets.map((p, i) => {
    const f = petFighter({ instanceId: '', speciesId: p.speciesId, level: p.level, ivs: rollIvs(rng), hp: 9_999_999 }, 'enemy', `e${i}`);
    return f;
  });
  return [ch, ...pets];
}

export function createBattle(opts: {
  kind: BattleKind;
  raid?: string;
  bossId?: string;
  dungeon?: { id: string; stage: number };
  tower?: number;
  character: Fighter;
  pets: Fighter[]; // carried team in order
  enemies: Fighter[];
  seed: number;
  /** how many pets start on the field (formation slots); defaults to ACTIVE_PETS */
  active?: number;
}): BattleState {
  const alive = opts.pets.filter((p) => p.hp > 0);
  const ACTIVE_PETS = opts.active ?? ACTIVE;
  const boss = opts.bossId ? BOSSES[opts.bossId] : undefined;
  return {
    kind: opts.kind,
    bossId: opts.bossId,
    ...(opts.dungeon ? { dungeon: opts.dungeon } : {}),
    ...(opts.raid ? { raid: { id: opts.raid, start: opts.enemies.map((e) => e.hp), revive: {} } } : {}),
    ...(opts.tower ? { tower: { floor: opts.tower } } : {}),
    rng: opts.seed >>> 0,
    turn: 1,
    status: 'active',
    capturable: opts.kind === 'wild' || !!boss?.capturable,
    allies: [opts.character, ...alive.slice(0, ACTIVE_PETS)],
    bench: alive.slice(ACTIVE_PETS),
    enemies: opts.enemies,
    participants: [opts.character.id, ...alive.slice(0, ACTIVE_PETS).map((p) => p.id)],
    phase: 1,
    captured: [],
  };
}

// ---------------------------------------------------------------- helpers

export const alive = (f: Fighter) => f.hp > 0;
/** Tamer against tamer: both sides follow the same rules (MP, taunt, status resistance). */
const twoSided = (s: BattleState) => s.kind === 'pvp' || s.kind === 'arena';
/** Fights against a shared health pool: a retreat always works, a turn limit ends them. */
export const poolFight = (kind: BattleKind) => kind === 'raid' || kind === 'worldboss';
export const hasStatus = (f: Fighter, s: StatusId) => f.statuses.some((x) => x.id === s);
export const isDisabled = (f: Fighter) => DISABLING.some((s) => hasStatus(f, s));

export function effective(f: Fighter, stat: 'atk' | 'def' | 'spd'): number {
  let v = f[stat];
  if (hasStatus(f, `${stat}_up` as StatusId)) v *= 1.3;
  if (hasStatus(f, `${stat}_down` as StatusId)) v *= 0.75;
  if (stat === 'atk' && hasStatus(f, 'burn')) v *= 0.85;
  return v;
}

function find(state: BattleState, id: string | undefined): Fighter | undefined {
  if (!id) return undefined;
  return state.allies.find((f) => f.id === id) ?? state.enemies.find((f) => f.id === id);
}

const foesOf = (state: BattleState, f: Fighter) => (f.side === 'ally' ? state.enemies : state.allies);
const friendsOf = (state: BattleState, f: Fighter) => (f.side === 'ally' ? state.allies : state.enemies);

export function skillFor(action: Action): Skill {
  return getSkill(action.kind === 'attack' ? BASIC_ATTACK : action.skillId!);
}

// ---------------------------------------------------------------- validation

/** Returns an error message, or null when every action is legal. */
export function validateActions(state: BattleState, actions: Action[], inv: Inventory): string | null {
  if (state.status !== 'active') return 'Battle is over';
  const living = state.allies.filter(alive);
  const seen = new Set<string>();
  const swapped = new Set<string>();
  let itemsUsed = 0;
  for (const a of actions) {
    const f = state.allies.find((x) => x.id === a.actor);
    if (!f) return `Unknown actor ${a.actor}`;
    if (!alive(f)) return `${f.name} cannot act`;
    if (seen.has(a.actor)) return `${f.name} has two actions`;
    seen.add(a.actor);
    const enemyTarget = () => state.enemies.some((e) => e.id === a.target && alive(e));
    const allyTarget = () => state.allies.some((e) => e.id === a.target && alive(e));
    switch (a.kind) {
      case 'attack':
        if (!enemyTarget()) return 'Pick a living enemy';
        break;
      case 'defend':
        break;
      case 'skill': {
        if (!a.skillId || !f.skills.includes(a.skillId)) return `${f.name} does not know that skill`;
        const sk = SKILLS[a.skillId];
        if ((f.cooldowns[a.skillId] ?? 0) > 0) return `${sk.name} is cooling down`;
        if (f.kind === 'character' && f.mp < sk.mp) return 'Not enough MP';
        if (sk.target === 'enemy' && !enemyTarget()) return 'Pick a living enemy';
        if (sk.target === 'ally' && !allyTarget()) return 'Pick a living ally';
        break;
      }
      case 'item': {
        if (state.kind === 'pvp') return 'No items in a duel';
        if (state.kind === 'arena') return 'No items in the arena';
        if (f.kind !== 'character') return 'Only your character can use items';
        const it = a.itemId ? safeItem(a.itemId) : undefined;
        if (!it?.use || it.use.captureMult) return 'That item cannot be used here';
        if ((inv[a.itemId!] ?? 0) <= itemsUsed) return `No ${it.name} left`;
        if (!allyTarget()) return 'Pick a living ally';
        itemsUsed++;
        break;
      }
      case 'capture': {
        if (f.kind !== 'character') return 'Only your character can throw seals';
        if (!state.capturable) return 'This creature cannot be bound';
        if (state.kind === 'boss' && state.phase < 2) return 'It is too strong to bind yet';
        const it = a.itemId ? safeItem(a.itemId) : undefined;
        if (!it?.use?.captureMult) return 'Choose a seal';
        if ((inv[a.itemId!] ?? 0) < 1) return `No ${it.name} left`;
        const t = state.enemies.find((e) => e.id === a.target && alive(e));
        if (!t || t.kind !== 'creature') return 'Pick a creature to bind';
        if (state.kind === 'boss' && t.speciesId !== BOSS_CORE[state.bossId ?? '']) return 'Only the boss itself can be bound';
        break;
      }
      case 'swap': {
        if (f.kind !== 'creature') return 'Only pets can switch out';
        const b = state.bench.find((x) => x.id === a.swapWith && alive(x));
        if (!b || swapped.has(b.id)) return 'Pick a healthy pet from the bench';
        swapped.add(b.id);
        break;
      }
      case 'flee':
        if (f.kind !== 'character') return 'Only your character can call a retreat';
        if (!['wild', 'raid', 'worldboss', 'arena', 'tower'].includes(state.kind)) return 'You cannot run from this fight';
        break;
      default:
        return 'Unknown action';
    }
  }
  for (const f of living) if (!seen.has(f.id)) return `Choose an action for ${f.name}`;
  return null;
}

function safeItem(id: string) {
  try {
    return getItem(id);
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------- round resolution

interface Ctx {
  state: BattleState;
  rng: Rng;
  ev: BattleEvent[];
  used: Inventory;
}

/**
 * The battle seen from the other side: enemies become allies and the result flips.
 * Duels use it to check and pick side b's moves with the same rules as side a's.
 */
export function mirrorState(s: BattleState): BattleState {
  const flip = (f: Fighter, side: Side): Fighter => ({ ...f, side });
  const status = s.status === 'won' ? 'lost' : s.status === 'lost' ? 'won' : s.status;
  return { ...s, status, allies: s.enemies.map((f) => flip(f, 'ally')), enemies: s.allies.map((f) => flip(f, 'enemy')), bench: [] };
}

/** Moves picked by the AI for every living fighter on the player's side (an idle duellist's turn). */
export function autoActions(state: BattleState, seed: number): Action[] {
  const m = mirrorState(state);
  const rng = new Rng(seed >>> 0);
  return m.enemies.filter(alive).map((f) => chooseEnemyAction(f, m, rng));
}

/**
 * Resolves one round. In a duel, `foeActions` are side b's moves (checked against the mirrored battle);
 * otherwise the enemy AI chooses.
 */
export function resolveRound(input: BattleState, actions: Action[], inv: Inventory, foeActions?: Action[]): RoundResult {
  const err = validateActions(input, actions, inv);
  if (err) throw new Error(err);
  if (foeActions) {
    const ferr = validateActions(mirrorState(input), foeActions, {});
    if (ferr) throw new Error(ferr);
  }
  const state: BattleState = structuredClone(input);
  const ctx: Ctx = { state, rng: new Rng(state.rng), ev: [], used: {} };

  const enemyActions = foeActions ?? state.enemies.filter(alive).map((e) => chooseEnemyAction(e, state, ctx.rng));
  const all = [...actions, ...enemyActions];
  const priority = (a: Action) => (a.kind === 'swap' ? 4 : a.kind === 'flee' ? 3 : a.kind === 'item' ? 2 : a.kind === 'capture' ? 1 : 0);
  const order = all
    .map((a) => ({ a, p: priority(a), s: effective(find(state, a.actor)!, 'spd'), r: ctx.rng.next() }))
    .sort((x, y) => y.p - x.p || y.s - x.s || y.r - x.r)
    .map((x) => x.a);

  for (const a of order) {
    if (state.status !== 'active') break;
    const actor = find(state, a.actor);
    if (!actor || !alive(actor)) continue;
    if (isDisabled(actor)) {
      const st = actor.statuses.find((s) => DISABLING.includes(s.id))!;
      ctx.ev.push({ t: 'skip', actor: actor.id, reason: st.id });
      if (st.id === 'sleep') {
        st.turns--;
        if (st.turns <= 0) removeStatus(ctx, actor, 'sleep');
      } else removeStatus(ctx, actor, st.id);
      continue;
    }
    if (actor.side === 'ally' && !state.participants.includes(actor.id)) state.participants.push(actor.id);
    perform(ctx, actor, a);
    checkEnd(ctx);
  }

  if (state.status === 'active') endOfRound(ctx);
  state.rng = ctx.rng.state;
  if (state.status === 'active') state.turn++;
  else ctx.ev.push({ t: 'end', status: state.status });
  return { state, events: ctx.ev, used: ctx.used };
}

function perform(ctx: Ctx, actor: Fighter, a: Action) {
  const { state } = ctx;
  switch (a.kind) {
    case 'defend':
      actor.defending = true;
      ctx.ev.push({ t: 'act', actor: actor.id, name: actor.name, skill: 'Defend' });
      return;
    case 'flee': {
      const avg = (l: Fighter[]) => l.filter(alive).reduce((s, f) => s + effective(f, 'spd'), 0) / Math.max(1, l.filter(alive).length);
      const p = Math.min(0.95, Math.max(0.3, 0.6 + (avg(state.allies) - avg(state.enemies)) / 60));
      const ok = state.kind !== 'wild' || ctx.rng.chance(p);
      ctx.ev.push({ t: 'flee', success: ok });
      // giving up an arena fight counts as a loss
      if (ok) state.status = state.kind === 'arena' ? 'lost' : 'fled';
      return;
    }
    case 'swap': {
      const idx = state.allies.findIndex((f) => f.id === actor.id);
      const bi = state.bench.findIndex((f) => f.id === a.swapWith);
      if (idx < 0 || bi < 0) return;
      const incoming = state.bench[bi];
      actor.statuses = actor.statuses.filter((s) => !DEBUFFS.includes(s.id) && !s.id.endsWith('_up'));
      actor.defending = false;
      incoming.pos = actor.pos;
      state.allies[idx] = incoming;
      state.bench[bi] = actor;
      if (!state.participants.includes(incoming.id)) state.participants.push(incoming.id);
      ctx.ev.push({ t: 'swap', out: actor.id, in: incoming.id });
      return;
    }
    case 'item': {
      const it = getItem(a.itemId!);
      const t = find(state, a.target);
      ctx.used[it.id] = (ctx.used[it.id] ?? 0) + 1;
      ctx.ev.push({ t: 'act', actor: actor.id, name: actor.name, skill: it.name });
      if (!t || !alive(t)) return;
      if (it.use?.heal) heal(ctx, t, Math.round(t.maxHp * it.use.heal));
      if (it.use?.mp && t.maxMp > 0) {
        const amt = Math.min(t.maxMp - t.mp, it.use.mp);
        t.mp += amt;
        ctx.ev.push({ t: 'mp', target: t.id, amount: amt, mp: t.mp });
      }
      return;
    }
    case 'capture': {
      const it = getItem(a.itemId!);
      ctx.used[it.id] = (ctx.used[it.id] ?? 0) + 1;
      ctx.ev.push({ t: 'act', actor: actor.id, name: actor.name, skill: it.name });
      const t = find(state, a.target);
      if (!t || !alive(t) || !t.speciesId) return;
      const chance = captureChance({
        speciesId: t.speciesId, level: t.level, hp: t.hp, maxHp: t.maxHp, disabled: isDisabled(t),
        sealMult: it.use!.captureMult!, classBonus: actor.captureBonus ?? 1,
      });
      const ok = ctx.rng.chance(chance);
      ctx.ev.push({ t: 'capture', target: t.id, shakes: ok ? 3 : ctx.rng.int(0, 2), success: ok, chance: Math.round(chance * 100) });
      if (ok) {
        state.enemies = state.enemies.filter((e) => e.id !== t.id);
        (state.captured ??= []).push(t);
        if (!state.enemies.some(alive)) state.status = 'captured';
      }
      return;
    }
    default:
      useSkill(ctx, actor, skillFor(a), a.target);
  }
}

function useSkill(ctx: Ctx, actor: Fighter, sk: Skill, targetId?: string) {
  const { state } = ctx;
  ctx.ev.push({ t: 'act', actor: actor.id, name: actor.name, skill: sk.name });
  if (sk.id !== BASIC_ATTACK) {
    if (actor.kind === 'character' && (actor.side === 'ally' || twoSided(state))) actor.mp -= sk.mp;
    if (sk.cooldown) actor.cooldowns[sk.id] = sk.cooldown;
  }

  let targets: Fighter[];
  const foes = foesOf(state, actor).filter(alive);
  const friends = friendsOf(state, actor).filter(alive);
  switch (sk.target) {
    case 'all_enemies': targets = foes; break;
    case 'all_allies': targets = friends; break;
    case 'self': targets = [actor]; break;
    case 'ally': {
      const t = friends.find((f) => f.id === targetId) ?? lowest(friends);
      targets = t ? [t] : [];
      break;
    }
    default: {
      const taunter = foes.find((f) => hasStatus(f, 'taunt'));
      let t = foes.find((f) => f.id === targetId);
      if (taunter && (actor.side === 'enemy' || twoSided(state))) t = taunter;
      if (!t) t = foes.length ? ctx.rng.pick(foes) : undefined;
      targets = t ? [t] : [];
    }
  }

  for (const t of targets) {
    if (!alive(t)) continue;
    if (sk.kind === 'damage') {
      const hits = sk.hits ?? 1;
      let landed = false;
      for (let h = 0; h < hits && alive(t) && alive(actor); h++) landed = hit(ctx, actor, t, sk) || landed;
      if (landed) applyEffects(ctx, actor, t, sk);
    } else if (sk.kind === 'heal') {
      if (sk.cleanse) cleanse(ctx, t);
      if (sk.power) heal(ctx, t, Math.round((pctHp(t) * sk.power) / 100));
      applyEffects(ctx, actor, t, sk);
    } else {
      if (sk.target === 'enemy' && ctx.rng.next() * 100 >= sk.accuracy) {
        ctx.ev.push({ t: 'miss', target: t.id });
        continue;
      }
      if (sk.cleanse) cleanse(ctx, t);
      if (sk.shield) addShield(ctx, t, Math.round((pctHp(actor) * sk.shield) / 100));
      applyEffects(ctx, actor, t, sk);
    }
  }
}

function lowest(list: Fighter[]): Fighter | undefined {
  return [...list].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

/** Returns true if the hit landed. */
function hit(ctx: Ctx, att: Fighter, def: Fighter, sk: Skill): boolean {
  const { state, rng } = ctx;
  if (rng.next() * 100 >= sk.accuracy) {
    ctx.ev.push({ t: 'miss', target: def.id });
    return false;
  }
  const A = effective(att, 'atk');
  const D = Math.max(1, effective(def, 'def') * (1 - (sk.pierce ?? 0)));
  let dmg = (((2 * att.level) / 5 + 2) * sk.power * (A / D) / 50 + 2) * HP_SCALE;
  const mult = elementMultiplier(sk.element, def.element);
  dmg *= mult;
  if (sk.element !== 'neutral' && sk.element === att.element) dmg *= 1.2;
  const boost = att.passive ? PASSIVES[att.passive as keyof typeof PASSIVES]?.boost : undefined;
  if (boost && boost === sk.element) dmg *= 1.15;
  if (att.passive === 'predator' && def.hp < def.maxHp / 2) dmg *= 1.2;
  if (sk.packScale) dmg *= 1 + 0.15 * friendsOf(state, att).filter((f) => alive(f) && f.kind === 'creature').length;
  const crit = def.passive !== 'stoneskin' && rng.chance(att.crit / 100);
  if (crit) dmg *= 1.5;
  if (def.defending) dmg *= 0.5;
  if (def.passive === 'thick_hide') dmg *= 0.9;
  if (hasStatus(def, 'bleed')) dmg *= 1.1;
  if (hasStatus(def, 'freeze')) dmg *= 1.2;
  dmg *= 0.9 + rng.next() * 0.1;
  const total = Math.max(1, Math.round(dmg));
  const absorbed = Math.min(def.shield, total);
  def.shield -= absorbed;
  def.hp = Math.max(0, def.hp - (total - absorbed));
  ctx.ev.push({ t: 'dmg', target: def.id, amount: total, crit, mult, hp: def.hp, shield: def.shield });
  if (sk.drain && alive(att)) heal(ctx, att, Math.round((total - absorbed) * sk.drain));
  if (alive(def) && hasStatus(def, 'sleep')) removeStatus(ctx, def, 'sleep');
  if (alive(def) && def.passive === 'static_skin' && alive(att) && rng.chance(0.15)) addStatus(ctx, att, 'stun', 1);
  afterHp(ctx, def);
  return true;
}

function afterHp(ctx: Ctx, f: Fighter) {
  if (f.hp <= 0) {
    f.hp = 0;
    f.statuses = [];
    f.shield = 0;
    ctx.ev.push({ t: 'faint', target: f.id });
    return;
  }
  if (f.passive === 'second_wind' && !f.passiveUsed && f.hp < f.maxHp * 0.3) {
    f.passiveUsed = true;
    ctx.ev.push({ t: 'text', text: `${f.name}'s Second Wind kicks in!` });
    heal(ctx, f, Math.round(f.maxHp * 0.25));
  }
}

function heal(ctx: Ctx, f: Fighter, amount: number) {
  if (!alive(f)) return;
  const amt = Math.max(0, Math.min(f.maxHp - f.hp, amount));
  f.hp += amt;
  ctx.ev.push({ t: 'heal', target: f.id, amount: amt, hp: f.hp });
}

function addShield(ctx: Ctx, f: Fighter, amount: number) {
  f.shield = Math.min(Math.round(pctHp(f) * 0.6), f.shield + amount);
  ctx.ev.push({ t: 'shield', target: f.id, amount: f.shield });
}

function cleanse(ctx: Ctx, f: Fighter) {
  const before = f.statuses.length;
  f.statuses = f.statuses.filter((s) => !AILMENTS.includes(s.id) && !DEBUFFS.includes(s.id));
  if (f.statuses.length !== before) ctx.ev.push({ t: 'cleanse', target: f.id });
}

function applyEffects(ctx: Ctx, actor: Fighter, target: Fighter, sk: Skill) {
  for (const e of sk.effects ?? []) {
    const recipients =
      e.on === 'self' ? [actor] : e.on === 'all_allies' ? friendsOf(ctx.state, actor).filter(alive) : [target];
    for (const r of recipients) {
      if (!alive(r)) continue;
      let p = e.chance;
      const harmful = AILMENTS.includes(e.status) || DEBUFFS.includes(e.status);
      if (harmful && r.kind === 'character' && (r.side === 'ally' || twoSided(ctx.state))) p *= 1 - Math.min(0.6, (r.level + 30) / 200);
      if (p >= 1 || ctx.rng.chance(p)) addStatus(ctx, r, e.status, e.turns);
    }
  }
}

function addStatus(ctx: Ctx, f: Fighter, id: StatusId, turns: number) {
  const cur = f.statuses.find((s) => s.id === id);
  if (cur) cur.turns = Math.max(cur.turns, turns);
  else f.statuses.push({ id, turns } as StatusInst);
  ctx.ev.push({ t: 'status', target: f.id, status: id, on: true });
}

function removeStatus(ctx: Ctx, f: Fighter, id: StatusId) {
  f.statuses = f.statuses.filter((s) => s.id !== id);
  ctx.ev.push({ t: 'status', target: f.id, status: id, on: false });
}

function checkEnd(ctx: Ctx) {
  const { state } = ctx;
  if (state.status !== 'active') return;
  if (!state.enemies.some(alive)) {
    state.status = state.captured?.length && !state.enemies.length ? 'captured' : 'won';
    return;
  }
  if (!state.allies.some(alive) && !state.bench.some(alive)) state.status = 'lost';
}

const DOTS: Partial<Record<StatusId, number>> = { burn: 0.06, poison: 0.08, bleed: 0.05 };

function endOfRound(ctx: Ctx) {
  const { state } = ctx;
  const everyone = [...state.allies, ...state.enemies];
  for (const f of everyone) {
    if (!alive(f)) continue;
    for (const s of f.statuses) {
      const dot = DOTS[s.id];
      if (dot) {
        const amt = Math.max(1, Math.round(pctHp(f) * dot));
        f.hp = Math.max(0, f.hp - amt);
        ctx.ev.push({ t: 'tick', target: f.id, status: s.id, amount: -amt, hp: f.hp });
        if (f.hp <= 0) break;
      }
      if (s.id === 'regen') {
        const amt = Math.min(f.maxHp - f.hp, Math.round(pctHp(f) * 0.08));
        f.hp += amt;
        if (amt) ctx.ev.push({ t: 'tick', target: f.id, status: 'regen', amount: amt, hp: f.hp });
      }
    }
    afterHp(ctx, f);
    if (!alive(f)) continue;
    if (f.passive === 'photosynth' && f.hp < f.maxHp) heal(ctx, f, Math.round(f.maxHp * 0.05));
    if (f.passive === 'radiance') for (const x of friendsOf(state, f)) if (alive(x) && x.hp < x.maxHp) heal(ctx, x, Math.round(x.maxHp * 0.03));
    // durations (disabling statuses are consumed when they cause a skip)
    for (const s of f.statuses) if (!DISABLING.includes(s.id)) s.turns--;
    for (const s of f.statuses.filter((x) => x.turns <= 0 && !DISABLING.includes(x.id))) removeStatus(ctx, f, s.id);
    for (const k of Object.keys(f.cooldowns)) if (f.cooldowns[k] > 0) f.cooldowns[k]--;
    f.defending = false;
  }
  bossScript(ctx);
  raidScript(ctx);
  // a fainted pet stays down: no one comes in from a bench, the battle goes on with whoever is left
  checkEnd(ctx);
  worldBossScript(ctx);
  if (state.kind === 'raid' && state.status === 'active' && state.turn >= RAID.turnLimit) {
    ctx.ev.push({ t: 'text', text: 'Time is up! The raid bosses pull back to lick their wounds. Every hit you landed counts.' });
    state.status = 'fled';
  }
  if (state.kind === 'worldboss' && state.status === 'active' && state.turn >= WORLD_BOSS.turnLimit) {
    ctx.ev.push({ t: 'text', text: 'Time is up! The world boss shakes you off. Every hit you landed counts.' });
    state.status = 'fled';
  }
  if (state.kind === 'arena' && state.status === 'active' && state.turn >= ARENA.turnLimit) {
    ctx.ev.push({ t: 'text', text: `Time is up! ${state.arena?.name ?? 'The defender'} holds the ground, and the defender wins.` });
    state.status = 'lost';
  }
}

/** The HP that %-based effects scale with: a raid boss's own size, not its guild-wide pool. */
const pctHp = (f: Fighter) => f.baseHp ?? f.maxHp;

/** A raid signature move: every living ally loses a share of their max HP (halved when defending, soaked by shields). */
function raidBlast(ctx: Ctx, pct: number) {
  for (const f of ctx.state.allies.filter(alive)) {
    let total = Math.round(f.maxHp * pct);
    if (f.defending) total = Math.round(total / 2);
    const absorbed = Math.min(f.shield, total);
    f.shield -= absorbed;
    f.hp = Math.max(0, f.hp - (total - absorbed));
    ctx.ev.push({ t: 'dmg', target: f.id, amount: total, crit: false, mult: 1, hp: f.hp, shield: f.shield });
    afterHp(ctx, f);
  }
}

function raidScript(ctx: Ctx) {
  const { state } = ctx;
  const r = state.raid;
  if (state.kind !== 'raid' || !r || state.status !== 'active') return;
  const say = (text: string) => ctx.ev.push({ t: 'text', text });
  const [a, b] = state.enemies;
  const round = state.turn;
  // enrage once either boss is below half of the guild's pool
  if (state.phase === 1 && state.enemies.some((e) => alive(e) && e.hp < e.maxHp * 0.5)) {
    state.phase = 2;
    say('The raid bosses are ENRAGED! Their attacks grow stronger and faster.');
    for (const e of state.enemies.filter(alive)) {
      addStatus(ctx, e, 'atk_up', 99);
      addStatus(ctx, e, 'spd_up', 99);
    }
  }
  if (r.id === 'eclipse_twins') {
    state.enemies.forEach((e, i) => {
      const other = state.enemies[1 - i];
      if (alive(e) || !alive(other)) {
        delete r.revive[e.id];
        return;
      }
      if (r.revive[e.id] === undefined) {
        r.revive[e.id] = 2;
        say(`Soul Link! ${other.name} howls, and ${e.name} will rise again in 2 rounds unless ${other.name} falls too.`);
      } else if (--r.revive[e.id] <= 0) {
        delete r.revive[e.id];
        e.hp = Math.max(1, Math.round(r.start[i] * 0.5));
        e.statuses = [];
        say(`${e.name} rises again through the Soul Link!`);
        ctx.ev.push({ t: 'heal', target: e.id, amount: e.hp, hp: e.hp });
      } else say(`${e.name} stirs… it will rise next round!`);
    });
    if (round % 4 === 0 && state.enemies.some(alive)) {
      say('ECLIPSE! Light and shadow crash together over your whole team.');
      raidBlast(ctx, 0.25);
      for (const f of state.allies.filter(alive)) addStatus(ctx, f, 'atk_down', 2);
    }
  }
  if (r.id === 'forge_titans') {
    if (alive(a) && alive(b)) {
      addShield(ctx, b, Math.round(pctHp(b) * 0.08));
      if (round === 1) say(`Molten Armor: while ${a.name} stands, ${b.name} is shielded every round.`);
    }
    if (round % 3 === 0 && state.enemies.some(alive)) {
      say('ERUPTION! The ground bursts open beneath your team.');
      raidBlast(ctx, 0.2);
      for (const f of state.allies.filter(alive)) addStatus(ctx, f, 'burn', 2);
    }
  }
  if (r.id === 'storm_hydra') {
    if (alive(a)) {
      if (hasStatus(a, 'burn') || hasStatus(a, 'poison')) {
        if (a.hp < r.start[0]) say(`${a.name}'s wounds are seared: it cannot regrow!`);
      } else {
        // regrows, but never past the health it had when this fight began
        const amt = Math.min(Math.round(pctHp(a) * 0.06), r.start[0] - a.hp);
        if (amt > 0) {
          say(`Regrowth: ${a.name}'s heads knit back together.`);
          heal(ctx, a, amt);
        }
      }
    }
    if (alive(b) && round % 3 === 0) {
      say(`THUNDERSTORM! ${b.name} calls down the storm.`);
      raidBlast(ctx, 0.15);
      const strongest = [...state.allies.filter(alive)].sort((x, y) => effective(y, 'atk') - effective(x, 'atk'))[0];
      if (strongest) addStatus(ctx, strongest, 'stun', 1);
    }
  }
}

function worldBossScript(ctx: Ctx) {
  const { state } = ctx;
  if (state.kind !== 'worldboss' || state.status !== 'active') return;
  const boss = state.enemies[0];
  if (!boss || !alive(boss)) return;
  const say = (text: string) => ctx.ev.push({ t: 'text', text });
  const round = state.turn;
  const team = state.allies.filter(alive);
  if (state.phase === 1 && boss.hp < boss.maxHp * 0.3) {
    state.phase = 2;
    say(`${boss.name} is ENRAGED! The whole region trembles.`);
    addStatus(ctx, boss, 'atk_up', 99);
  }
  switch (state.raid?.id) {
    case 'pyrothrax':
      if (hasStatus(boss, 'burn')) {
        removeStatus(ctx, boss, 'burn');
        addStatus(ctx, boss, 'atk_up', 2);
        say('Kindling Rage! The flames only feed Pyrothrax.');
      }
      if (round % 3 === 0) {
        say('SCORCHED EARTH! The ground bursts into flame.');
        raidBlast(ctx, 0.15);
        for (const f of state.allies.filter(alive)) addStatus(ctx, f, 'burn', 2);
      }
      break;
    case 'nethrys': {
      const fastest = [...team].sort((x, y) => effective(y, 'spd') - effective(x, 'spd'))[0];
      if (fastest && !hasStatus(fastest, 'spd_down')) {
        addStatus(ctx, fastest, 'spd_down', 2);
        if (round === 1) say(`Undertow: the current drags at ${fastest.name}.`);
      }
      if (round % 3 === 0) {
        say('TIDAL CRUSH! A wall of water slams into your team.');
        raidBlast(ctx, 0.18);
      }
      break;
    }
    case 'zephyrax':
      if (round % 2 === 0) addStatus(ctx, boss, 'spd_up', 3);
      if (round % 4 === 0) {
        say('CYCLONE! The storm tears through your team.');
        raidBlast(ctx, 0.22);
        for (const f of state.allies.filter(alive)) addStatus(ctx, f, 'atk_down', 2);
      }
      break;
    case 'gravemaul':
      addShield(ctx, boss, Math.round(pctHp(boss) * 0.07));
      if (round % 3 === 0) {
        say('QUAKE! The earth heaves under your feet.');
        raidBlast(ctx, 0.12);
        const left = state.allies.filter(alive);
        if (left.length) addStatus(ctx, ctx.rng.pick(left), 'stun', 1);
      }
      break;
  }
}

function bossScript(ctx: Ctx) {
  const { state } = ctx;
  if (state.kind !== 'boss' || state.phase !== 1) return;
  if (state.bossId === 'ilex') {
    const ilex = state.enemies[0];
    if (ilex && ilex.hp < ilex.maxHp * 0.5) {
      state.phase = 2;
      ctx.ev.push({ t: 'text', text: 'Warden Ilex: Roots, hold fast! The grove rallies around its Warden.' });
      for (const e of state.enemies.filter(alive)) {
        addStatus(ctx, e, 'def_up', 3);
        addStatus(ctx, e, 'regen', 3);
      }
    }
  }
  if (state.bossId === 'aurelion') {
    const a = state.enemies[0];
    if (a && a.hp < a.maxHp * 0.5) {
      state.phase = 2;
      ctx.ev.push({ t: 'text', text: 'Aurelion blazes with light! Its guard wavers: now it can be bound.' });
      addShield(ctx, a, Math.round(a.maxHp * 0.15));
      addStatus(ctx, a, 'atk_up', 3);
      a.cooldowns = {};
    }
  }
  if (state.bossId === 'tidewyrm') {
    const w = state.enemies.find((e) => e.speciesId === 'tidewyrm');
    if (w && w.hp < w.maxHp * 0.5) {
      state.phase = 2;
      ctx.ev.push({ t: 'text', text: 'The Tidewyrm coils and the tide surges back! Its scales split open: now it can be bound.' });
      for (const e of state.enemies.filter(alive)) addStatus(ctx, e, 'spd_up', 3);
      addShield(ctx, w, Math.round(w.maxHp * 0.12));
      w.cooldowns = {};
    }
  }
}

// ---------------------------------------------------------------- rewards

export interface Rewards {
  charXp: number;
  petXp: Record<string, number>; // instanceId -> xp
  gold: number;
  items: [string, number][];
}

/** Event multipliers for XP, gold and material drop chance (1 = normal). */
export interface RewardMods { xp: number; gold: number; drops: number }

export function computeRewards(state: BattleState, seed: number, mods: RewardMods = { xp: 1, gold: 1, drops: 1 }): Rewards {
  const rng = new Rng(seed ^ 0x9e3779b9);
  const beaten = [...state.enemies.filter((e) => !alive(e)), ...(state.captured ?? [])];
  let xp = 0;
  let gold = 0;
  for (const e of beaten) {
    if (e.speciesId) {
      xp += xpYield(e.speciesId, e.level, state.kind === 'boss');
      gold += goldYield(e.speciesId, e.level, rng);
    } else {
      xp += e.level * 30;
      gold += e.level * 10;
    }
  }
  const items: [string, number][] = [];
  const drop = (id: string, n = 1) => { const it = items.find((x) => x[0] === id); if (it) it[1] += n; else items.push([id, n]); };
  if (state.kind === 'wild') {
    if (rng.chance(0.18)) drop('bond_seal');
    if (rng.chance(0.15)) drop('potion');
  }
  // crafting materials: the element's material from beaten creatures, sometimes a forge stone
  for (const e of beaten) {
    if (!e.speciesId) continue;
    const mat = ELEMENT_MATERIAL[getSpecies(e.speciesId).element];
    if (mat && (state.kind === 'boss' || rng.chance(Math.min(1, MATERIAL_DROP * mods.drops)))) drop(mat, state.kind === 'boss' ? 2 : 1);
    if (rng.chance(FORGE_STONE_DROP * mods.drops)) drop('forge_stone');
  }
  const petXp: Record<string, number> = {};
  const pets = [...state.allies, ...state.bench].filter((f) => f.kind === 'creature' && state.participants.includes(f.id));
  for (const p of pets) if (p.instanceId) petXp[p.instanceId] = alive(p) ? xp : Math.floor(xp / 2);
  xp = Math.floor(xp * mods.xp);
  gold = Math.floor(gold * mods.gold);
  for (const k of Object.keys(petXp)) petXp[k] = Math.floor(petXp[k] * mods.xp);
  return { charXp: Math.floor(xp * 0.8), petXp, gold, items };
}
