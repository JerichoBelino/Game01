import type { SkillElement } from '../elements.js';
import type { StatusId } from '../data/skills.js';
import type { Ivs } from '../formulas.js';

export type Side = 'ally' | 'enemy';

export interface StatusInst {
  id: StatusId;
  turns: number;
}

export interface Fighter {
  /** unique within the battle, e.g. "c" (character), "p:<uuid>" (pet), "e0" (enemy) */
  id: string;
  side: Side;
  kind: 'character' | 'creature';
  name: string;
  speciesId?: string;
  classId?: string;
  /** creature_instances.id for the player's pets */
  instanceId?: string;
  element: SkillElement;
  level: number;
  maxHp: number;
  hp: number;
  maxMp: number;
  mp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
  skills: string[];
  cooldowns: Record<string, number>;
  statuses: StatusInst[];
  shield: number;
  defending: boolean;
  passive?: string;
  passiveUsed?: boolean;
  /** player's character only */
  captureBonus?: number;
  /** allies: formation grid cell (row * 3 + col, col 0 = back, 2 = front) */
  pos?: number;
  /** wild creatures: rolled IVs, kept if captured */
  ivs?: Ivs;
  /** raid bosses: what %-based effects (burn, shields, heals) scale with, since their maxHp is a whole guild's pool */
  baseHp?: number;
  /** raid bosses: colour laid over the picture, and drawn extra large */
  tint?: number;
  huge?: boolean;
}

export type BattleKind = 'wild' | 'boss' | 'dungeon' | 'pvp' | 'raid' | 'arena' | 'worldboss' | 'tower';
export type BattleStatus = 'active' | 'won' | 'lost' | 'fled' | 'captured';

export interface BattleState {
  kind: BattleKind;
  bossId?: string;
  /** dungeon runs: which dungeon and stage (0-based) */
  dungeon?: { id: string; stage: number };
  rng: number;
  turn: number;
  status: BattleStatus;
  capturable: boolean;
  allies: Fighter[];
  /** pets waiting to swap in; empty in normal battles now (the four formation pets fight, the rest stay home) */
  bench: Fighter[];
  enemies: Fighter[];
  /** ids of allies who acted at any point, for XP */
  participants: string[];
  phase: number;
  /** wild creatures bound this battle */
  captured?: Fighter[];
  /** player duels: side a = allies (the challenger), side b = enemies; each round waits for both players' actions */
  duel?: DuelInfo;
  /** guild raids: which raid, each boss's HP when the fight began, and Soul Link countdowns */
  raid?: RaidInfo;
  /** ranked arena: the defending tamer (a real player, or a wandering rival when `id` is null) */
  arena?: ArenaInfo;
  /** the endless tower: which floor */
  tower?: { floor: number };
  /** co-op multiplayer party raid: shared run id, raid id, and starting HP */
  coop?: { runId: string; raidId: string; startHp: number; turnLimit: number };
}

export interface ArenaInfo {
  id: string | null;
  name: string;
  rating: number;
  /** how the defender looks, so they are drawn as themselves */
  look: { appearance: unknown; classId: string } | null;
}

export interface RaidInfo {
  id: string;
  start: number[];
  revive: Record<string, number>;
  /** the guild and raid week this fight counts toward (set by the server) */
  guild?: string;
  week?: number;
  /** world boss: the appearance (window number) this fight counts toward */
  window?: number;
}

export interface DuelInfo {
  a: string;
  b: string;
  names: { a: string; b: string };
  /** how each tamer looks, so the rival is drawn as themselves */
  looks?: { a: { appearance: unknown; classId: string }; b: { appearance: unknown; classId: string } };
  /** actions already sent this turn, by side */
  pending: { a?: Action[]; b?: Action[] };
  /** ms timestamp: once passed, the waiting player may have the idle side's moves picked for them */
  deadline?: number;
}

export type ActionKind = 'attack' | 'skill' | 'defend' | 'item' | 'capture' | 'swap' | 'flee';

export interface Action {
  actor: string;
  kind: ActionKind;
  skillId?: string;
  target?: string;
  itemId?: string;
  swapWith?: string;
}

export interface Inventory {
  [itemId: string]: number;
}

export type BattleEvent =
  | { t: 'act'; actor: string; name: string; skill: string }
  | { t: 'dmg'; target: string; amount: number; crit: boolean; mult: number; hp: number; shield: number }
  | { t: 'heal'; target: string; amount: number; hp: number }
  | { t: 'mp'; target: string; amount: number; mp: number }
  | { t: 'miss'; target: string }
  | { t: 'status'; target: string; status: StatusId; on: boolean }
  | { t: 'shield'; target: string; amount: number }
  | { t: 'cleanse'; target: string }
  | { t: 'skip'; actor: string; reason: StatusId }
  | { t: 'tick'; target: string; status: StatusId; amount: number; hp: number }
  | { t: 'faint'; target: string }
  | { t: 'capture'; target: string; shakes: number; success: boolean; chance: number }
  | { t: 'flee'; success: boolean }
  | { t: 'swap'; out: string; in: string }
  | { t: 'text'; text: string }
  | { t: 'end'; status: BattleStatus };

export interface RoundResult {
  state: BattleState;
  events: BattleEvent[];
  /** items used this round, for the server to deduct */
  used: Inventory;
}
