import type { ActiveCosmeticIds, CosmeticSlot, FormationStat, Grade, Appearance, BattleEvent, Fighter, Action, QuestDef, QuestStatus, WorldEvent, DungeonDef, Dir } from '@wildbond/shared';
export type { Dir };

/** Thin JSON client for the Wildbond REST API. The server decides every outcome. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined || method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Can\'t reach the server. Is it running?');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`, data.code);
  return data as T;
}

export interface FormationView {
  active: string;
  formations: {
    id: string; name: string; minLevel: number; blurb: string; cells: number[]; level: number; learned: boolean; slots: number;
    grades: Record<FormationStat, Grade>; bonus: Record<FormationStat, number>;
    next: { cost: number; bonus: Record<FormationStat, number>; slots: number } | null; learnCost: number | null;
  }[];
  lineup: { charCell: number; pets: { id: string; cell: number }[]; bench: string[]; tooStrong: string[] };
  place: Record<string, Record<string, string>>;
}
type FormationResult = { message: string; formation: FormationView; character: CharacterView };

export interface CreatureView {
  id: string; speciesId: string; name: string; nickname: string | null; level: number; xp: number; xpToNext: number; maxLevel: number;
  hp: number; stats: { hp: number; atk: number; def: number; spd: number }; skills: string[];
  location: 'team' | 'den'; teamSlot: number | null; canEvolveTo: string | null; caughtAt: string | null; awakening?: number;
}
export interface CharacterView {
  id: string; name: string; classId: 'vanguard' | 'mystic' | 'striker' | 'beastcaller'; className: string; level: number; xp: number; xpToNext: number;
  appearance: Appearance; title: string | null; mapId: string; x: number; y: number; facing: Dir; area: string;
  hp: number; mp: number; stats: Record<'hp' | 'mp' | 'atk' | 'def' | 'spd' | 'crit' | 'res', number>; skills: string[];
  record: { won: number; lost: number; caught: number; steps: number };
  flags: Record<string, boolean | number>; dex: { seen: string[]; caught: string[] };
  wallet: Record<string, number>; inventory: { instanceId: string; itemId: string; qty: number; enhance: number }[];
  equipment: Partial<Record<'weapon' | 'armor' | 'accessory', { instanceId: string; itemId: string; enhance: number }>>;
  counts: Record<string, number>; team: CreatureView[]; den: CreatureView[];
  activeBattleId?: string | null;
  mapName: string;
  questStates: Record<string, QuestStatus>;
  quests: QuestLogEntry[];
  events: WorldEvent[];
}
export interface QuestLogEntry {
  id: string; title: string; kind: 'main' | 'side' | 'daily'; status: 'active' | 'completed'; summary: string; turnIn: string; day?: string; ready: boolean;
  objectives: { text: string; have: number; need: number }[]; rewards: QuestDef['rewards'];
}
export interface QuestUpdate { id: string; title: string; text: string; ready: boolean }
export interface QuestOffer { id: string; title: string; kind: 'main' | 'side' | 'daily'; summary: string; objectives: string[]; rewards: QuestDef['rewards'] }
export interface BattleView {
  id: string; kind: 'wild' | 'boss' | 'dungeon' | 'pvp' | 'raid' | 'arena' | 'worldboss' | 'tower'; bossId: string | null; status: 'active' | 'won' | 'lost' | 'fled' | 'captured'; turn: number;
  capturable: boolean; phase: number; allies: Fighter[]; bench: Fighter[]; enemies: Fighter[]; rewards: unknown;
  /** guild raids only */
  raid?: { id: string; revive: Record<string, number> };
  /** player duels only */
  duel?: { opponent: string; waiting: boolean; deadline: number | null; look: { appearance: Appearance; classId: string } | null };
  /** arena fights: the defending tamer */
  arena?: { name: string; rating: number; look: { appearance: Appearance; classId: string } | null };
  /** tower fights: which floor */
  tower?: { floor: number };
}
export type Reward = { gold: number; gems: number; items: [string, number][] };
export interface ArenaOffer { id: string | null; name: string; level: number; rating: number; power: number; classId: string; hero: string | null }
export interface ChallengesView {
  power: number;
  arena: {
    rating: number; bestRating: number; wins: number; losses: number; rank: number; tier: string; nextTier: { id: string; at: number } | null;
    weekBest: number; weekEndsAt: number; fightsLeft: number; fightsPerDay: number; turnLimit: number; offers: ArenaOffer[];
    history: { at: number; vs: string; won: boolean; delta: number; defending: boolean }[];
    claim: { tier: string; reward: Reward } | null; winGold: number; lossGold: number;
  };
  worldBoss: {
    id: string; name: string; title: string; element: string; art: string; tint: number; intro: string; powers: { name: string; text: string }[];
    level: number; open: boolean; defeated: boolean; startsAt: number; endsAt: number; nextAt: number;
    next: { id: string; name: string; title: string; art: string; element: string };
    hp: number; maxHp: number; fightsLeft: number; fightsPerWindow: number; turnLimit: number; myDamage: number; myRank: number | null;
    board: { name: string; damage: number; fights: number }[];
    ranks: { label: string; reward: Reward }[]; slainBonus: { gold: number; gems: number };
    claims: { window: number; bossId: string; name: string; rank: number; slain: boolean; reward: Reward }[];
    schedule: { at: number; name: string }[];
  };
  tower: {
    best: number; rank: number | null; guardianEvery: number;
    next: { floor: number; element: string; guardian: boolean; level: number; enemies: { speciesId: string; name: string; level: number; guardian: boolean }[]; reward: Reward };
    milestones: { floor: number; reward: Reward }[];
  };
}
export interface RankingsView {
  board: string;
  rows: { rank: number; name: string; level: number; classId: string; hero: string | null; value: number; me: boolean }[];
  me: { rank: number | null; value: number };
}
export interface RaidView {
  id: string; name: string; blurb: string; powers: { name: string; text: string }[];
  bosses: { name: string; element: string; art: string; tint: number; hp: number; maxHp: number }[];
  level: number; endsAt: number; defeated: boolean; fightsLeft: number; fightsPerDay: number; turnLimit: number;
  myDamage: number; canClaim: boolean; claimed: boolean; board: { name: string; damage: number; fights: number }[];
  reward: { gold: number; gems: number; items: [string, number][] }; topBonus: number[]; guildLevel: number;
}
export interface DuelRoundView { battle: BattleView; events: BattleEvent[] | null }
export interface Outcome {
  status: BattleView['status'];
  rewards?: { charXp: number; petXp: Record<string, number>; gold: number; items: [string, number][]; levelUps: { name: string; level: number }[]; evolveReady: string[]; caught: { id: string; speciesId: string; location: string }[]; bossItems?: [string, number][]; bossGems?: number };
  dungeon?: { id: string; stage: number; total: number; next: number | null; rewards: string[] };
  raid?: { damage: number; defeated: boolean; dealt: number[] };
  arena?: { won: boolean; delta: number; rating: number; tier: string; promoted: boolean };
  tower?: { floor: number; cleared: boolean; reward: Reward | null };
  lines: string[];
  quests?: QuestUpdate[];
}
export interface StepResult { x: number; y: number; facing: Dir; moved: boolean; area: string; lines?: string[]; refresh?: boolean; battle?: BattleView; warp?: string; quests?: QuestUpdate[]; dungeon?: string }
export interface InteractResult {
  npc?: string; lines: string[]; open?: 'evolution' | 'travel' | 'shop' | 'forge' | 'dungeon' | 'bank' | 'formation' | 'tavern' | 'coop' | 'bounties'; shopId?: string; dungeonId?: string; refresh?: boolean; battle?: BattleView;
  offer?: QuestOffer; quests?: QuestUpdate[]; waystones?: { map: string; name: string; here: boolean }[];
}

export const api = {
  data: () => call<GameData>('GET', '/data'),
  me: () => call<{ user: { id: string; email: string } | null }>('GET', '/auth/me'),
  register: (email: string, password: string) => call<{ user: unknown }>('POST', '/auth/register', { email, password }),
  login: (email: string, password: string) => call<{ user: unknown }>('POST', '/auth/login', { email, password }),
  logout: () => call('POST', '/auth/logout'),
  character: () => call<{ character: CharacterView }>('GET', '/character'),
  createCharacter: (b: { name: string; classId: string; starter: string; appearance: Appearance }) => call<{ character: CharacterView }>('POST', '/characters', b),
  equip: (instanceId: string) => call<{ character: CharacterView }>('POST', '/character/equip', { instanceId }),
  chooseHero: (hero: string) => call<{ character: CharacterView }>('POST', '/character/hero', { hero }),
  unequip: (slot: string) => call<{ character: CharacterView }>('POST', '/character/unequip', { slot }),
  useItem: (itemId: string, creatureId?: string) => call<{ message: string; character: CharacterView }>('POST', '/items/use', { itemId, creatureId }),
  moveCreature: (id: string, location: 'team' | 'den', slot?: number) => call<{ character: CharacterView }>('POST', `/creatures/${id}/move`, { location, slot }),
  rename: (id: string, nickname: string) => call<{ character: CharacterView }>('POST', `/creatures/${id}/rename`, { nickname }),
  awaken: (id: string, sacrificeId?: string) => call<{ awakening: number; message: string; character: CharacterView }>('POST', `/creatures/${id}/awaken`, sacrificeId ? { sacrificeId } : {}),
  feed: (id: string, foodId: string) => call<{ message: string; character: CharacterView }>('POST', `/creatures/${id}/feed`, { foodId }),
  release: (id: string) => call<{ message: string; character: CharacterView }>('POST', `/creatures/${id}/release`, {}),
  evolve: (id: string) => call<{ from: string; to: string; character: CharacterView }>('POST', `/creatures/${id}/evolve`),
  step: (dir: Dir) => call<StepResult>('POST', '/world/step', { dir }),
  interact: (x: number, y: number) => call<InteractResult>('POST', '/world/interact', { x, y }),
  travel: (to: string) => call<{ mapId: string; x: number; y: number; quests: QuestUpdate[]; character: CharacterView }>('POST', '/world/travel', { to }),
  enterTavern: () => call<{ mapId: string; x: number; y: number; character: CharacterView }>('POST', '/world/tavern/enter', {}),
  mounts: () => call<{ mounts: MountsStateView }>('GET', '/mounts'),
  mountUnlock: (id: string) => call<{ message: string; mounts: MountsStateView; character: CharacterView }>('POST', '/mounts/unlock', { id }),
  mountToggle: (id?: string | null) => call<{ message: string; mounts: MountsStateView; character: CharacterView }>('POST', '/mounts/toggle', id === undefined ? {} : { id }),
  cosmetics: () => call<{ cosmetics: CosmeticsStateView }>('GET', '/cosmetics'),
  cosmeticUnlock: (id: string) => call<{ message: string; cosmetics: CosmeticsStateView; character: CharacterView }>('POST', '/cosmetics/unlock', { id }),
  cosmeticEquip: (slot: CosmeticSlot, id: string | null) => call<{ message: string; cosmetics: CosmeticsStateView; character: CharacterView }>('POST', '/cosmetics/equip', { slot, id }),
  coop: () => call<{ coop: CoopStateView }>('GET', '/coop'),
  coopStart: (raidId: string) => call<{ coop: CoopStateView; message: string }>('POST', '/coop/start', { raidId }),
  coopFight: () => call<{ battle: BattleView; character: CharacterView }>('POST', '/coop/fight', {}),
  coopClaim: () => call<{ coop: CoopStateView; message: string; character: CharacterView }>('POST', '/coop/claim', {}),
  encounter: (x: number, y: number, speciesId?: string) => call<{ battle: BattleView; character: CharacterView }>('POST', '/world/encounter', { x, y, speciesId }),
  bounties: () => call<{ board: BountyBoardView }>('GET', '/bounties'),
  claimBounty: (index: number) => call<{ message: string; board: BountyBoardView; character: CharacterView }>('POST', `/bounties/${index}/claim`, {}),
  bank: () => call<{ bank: BankView }>('GET', '/bank'),
  bankDeposit: (instanceId: string, qty = 1) => call<{ message: string; bank: BankView; character: CharacterView }>('POST', '/bank/deposit', { instanceId, qty }),
  bankWithdraw: (bankId: string, qty = 1) => call<{ message: string; bank: BankView; character: CharacterView }>('POST', '/bank/withdraw', { bankId, qty }),
  acceptQuest: (id: string) => call<{ message: string; character: CharacterView }>('POST', `/quests/${id}/accept`),
  abandonQuest: (id: string) => call<{ message: string; character: CharacterView }>('POST', `/quests/${id}/abandon`),
  buy: (shopId: string, itemId: string, qty: number) => call<{ message: string; character: CharacterView }>('POST', '/shop/buy', { shopId, itemId, qty }),
  sell: (shopId: string, itemId: string, qty: number) => call<{ message: string; character: CharacterView }>('POST', '/shop/sell', { shopId, itemId, qty }),
  craft: (recipeId: string, times = 1) => call<{ message: string; character: CharacterView }>('POST', '/forge/craft', { recipeId, times }),
  enhance: (instanceId: string) => call<{ ok: boolean; level: number; message: string; character: CharacterView }>('POST', '/forge/enhance', { instanceId }),
  buyStones: (qty: number) => call<{ message: string; character: CharacterView }>('POST', '/summon/stones', { qty }),
  summon: (count: 1 | 10) => call<{ results: { id: string; speciesId: string; tier: string; name: string; location: string }[]; pity: number; character: CharacterView }>('POST', '/summon', { count }),
  social: () => call<{ social: SocialView }>('GET', '/social'),
  inspectPlayer: (name: string) => call<{ player: PlayerInspectView }>('GET', `/players/${encodeURIComponent(name)}/inspect`),
  party: () => call<PartyStateView>('GET', '/party'),
  partyInvite: (name: string) => call<PartyResult>('POST', '/party/invite', { name }),
  partyAccept: (id: string) => call<PartyResult>('POST', '/party/accept', { id }),
  partyDecline: (id: string) => call<PartyStateView>('POST', '/party/decline', { id }),
  partyLeave: () => call<PartyResult>('POST', '/party/leave', {}),
  partyKick: (id: string) => call<PartyResult>('POST', '/party/kick', { id }),
  addFriend: (name: string) => call<SocialResult>('POST', '/social/friends', { name }),
  acceptFriend: (id: string) => call<SocialResult>('POST', `/social/friends/${id}/accept`),
  removeFriend: (id: string) => call<SocialResult>('POST', `/social/friends/${id}/remove`),
  offerTrade: (to: string, offer: TradeBundle, request: Omit<TradeBundle, 'creatures'>) => call<SocialResult>('POST', '/social/trades', { to, offer, request }),
  acceptTrade: (id: string) => call<SocialResult>('POST', `/social/trades/${id}/accept`),
  closeTrade: (id: string) => call<SocialResult>('POST', `/social/trades/${id}/close`),
  guilds: () => call<{ guilds: { name: string; members: number }[] }>('GET', '/guilds'),
  raid: () => call<{ raid: RaidView | null }>('GET', '/guilds/raid'),
  raidFight: () => call<{ battle: BattleView; character: CharacterView }>('POST', '/guilds/raid/fight', {}),
  raidClaim: () => call<SocialResult>('POST', '/guilds/raid/claim', {}),
  farm: () => call<{ farm: FarmView | null }>('GET', '/guilds/farm'),
  farmPlace: (id: string) => call<SocialResult>('POST', '/guilds/farm/place', { id }),
  farmTake: (id: string) => call<SocialResult>('POST', '/guilds/farm/take', { id }),
  farmCollect: () => call<SocialResult>('POST', '/guilds/farm/collect', {}),
  farmTend: () => call<SocialResult>('POST', '/guilds/farm/tend', {}),
  farmDonate: (gold: number) => call<SocialResult>('POST', '/guilds/farm/donate', { gold }),
  challenges: () => call<ChallengesView>('GET', '/challenges'),
  rankings: (board: string) => call<RankingsView>('GET', `/rankings/${board}`),
  arenaFight: (index: number) => call<{ battle: BattleView; character: CharacterView }>('POST', '/arena/fight', { index }),
  arenaRivals: () => call<SocialResult>('POST', '/arena/rivals', {}),
  arenaClaim: () => call<SocialResult>('POST', '/arena/claim', {}),
  worldBossFight: () => call<{ battle: BattleView; character: CharacterView }>('POST', '/worldboss/fight', {}),
  worldBossClaim: () => call<SocialResult>('POST', '/worldboss/claim', {}),
  towerFight: () => call<{ battle: BattleView; character: CharacterView }>('POST', '/tower/fight', {}),
  dailyClaim: () => call<SocialResult>('POST', '/daily/claim', {}),
  foundGuild: (name: string) => call<SocialResult>('POST', '/guilds', { name }),
  joinGuild: (name: string) => call<SocialResult>('POST', '/guilds/join', { name }),
  leaveGuild: () => call<SocialResult>('POST', '/guilds/leave'),
  kick: (id: string) => call<SocialResult>('POST', '/guilds/kick', { id }),
  dungeon: (id: string) => call<{ dungeon: DungeonInfo }>('GET', `/dungeons/${id}`),
  enterDungeon: (id: string) => call<{ battle: BattleView; character: CharacterView }>('POST', `/dungeons/${id}/enter`),
  continueDungeon: () => call<{ battle: BattleView; character: CharacterView }>('POST', '/dungeons/continue'),
  leaveDungeon: () => call<{ message: string; character: CharacterView }>('POST', '/dungeons/leave'),
  achievements: () => call<{ achievements: { id: string; value: number; target: number; unlockedAt: string | null }[] }>('GET', '/achievements'),
  formation: () => call<{ formation: FormationView }>('GET', '/formation'),
  formationUse: (id: string) => call<FormationResult>('POST', '/formation/active', { id }),
  formationUpgrade: (id: string) => call<FormationResult>('POST', '/formation/upgrade', { id }),
  formationPlace: (id: string, cells: Record<string, string>) => call<FormationResult>('POST', '/formation/place', { id, cells }),
  activeBattle: () => call<{ battle: BattleView | null }>('GET', '/battles/active'),
  duelChallenge: (name: string) => call<{ message: string }>('POST', '/duels/challenge', { name }),
  duelAccept: (id: string) => call<{ battle: BattleView }>('POST', '/duels/accept', { id }),
  duelDecline: (id: string) => call<{ ok: true }>('POST', '/duels/decline', { id }),
  duelAct: (id: string, turn: number, actions: Action[]) => call<DuelRoundView>('POST', `/duels/${id}/actions`, { turn, actions }),
  duelNudge: (id: string) => call<{ resolved: boolean }>('POST', `/duels/${id}/nudge`, {}),
  duelForfeit: (id: string) => call<DuelRoundView>('POST', `/duels/${id}/forfeit`, {}),
  act: (id: string, turn: number, actions: Action[]) => call<{ battle: BattleView; events: BattleEvent[]; outcome?: Outcome }>('POST', `/battles/${id}/actions`, { turn, actions }),
};

export interface DungeonInfo {
  id: string; name: string; desc: string; requiredLevel: number; dailyLimit: number; entriesLeft: number; bestStage: number; cleared: boolean;
  stages: DungeonDef['stages']; clear: DungeonDef['clear']; firstClear: DungeonDef['firstClear']; run: { id: string; stage: number } | null;
}
export interface TradeBundle { gold: number; items: [string, number][]; creatures: string[] }
export interface Person { id: string; name: string; level: number; classId: string; mapId: string; online: boolean }
export interface SocialView {
  friends: (Person & { status: 'friend' | 'incoming' | 'outgoing' })[];
  guild: { id: string; name: string; rank: string; members: (Person & { rank: string })[] } | null;
  trades: { id: string; status: string; mine: boolean; from: Person; to: Person; offer: TradeBundle; request: TradeBundle; at: string }[];
  creatures: Record<string, { id: string; speciesId: string; level: number; nickname: string | null }>;
}
export interface FarmPen {
  id: string; speciesId: string; name: string; level: number; xp: number; xpToNext: number; owner: string;
  stored: number; storeCap: number; perHour: number; earned: number; capped: boolean; capReason: 'max' | 'tamer';
}
export interface FarmView {
  guildName: string; level: number; xp: number; xpNext: number; maxLevel: number;
  pens: number; nextPens: { level: number | null; pens: number } | null; ratePct: number;
  feed: number; growing: number; feedHours: number | null; tended: boolean; tendFeed: number;
  donations: { gold: number; feed: number }[];
  mine: FarmPen[]; others: FarmPen[]; keepers: { name: string; given: number }[]; log: { at: number; text: string }[];
  den: { id: string; speciesId: string; name: string; level: number; fee: number; blocked: string | null }[];
}
export interface SocialResult { message?: string; social: SocialView; character: CharacterView }
export interface PlayerInspectView {
  id: string; name: string; classId: string; className: string; level: number; title: string | null; appearance: Appearance;
  guild: { name: string; rank: string } | null; mapId: string; mapName: string; online: boolean; power: number;
  stats: Record<'hp' | 'mp' | 'atk' | 'def' | 'spd' | 'crit' | 'res', number>;
  equipment: Partial<Record<'weapon' | 'armor' | 'accessory', { itemId: string; enhance: number }>>;
  team: { speciesId: string; name: string; level: number; awakening: number }[];
  record: { won: number; caught: number };
}
export interface PartyMemberView {
  id: string; name: string; classId: string; className: string; level: number; appearance: Appearance;
  mapId: string; mapName: string; hp: number; maxHp: number; online: boolean; leader: boolean;
}
export interface PartyInviteView { fromId: string; fromName: string; fromLevel: number; fromClassId: string; expiresAt: number }
export interface PartyStateView {
  party: { id: string; leaderId: string; members: PartyMemberView[] } | null;
  invites: PartyInviteView[];
}
export interface PartyResult extends PartyStateView { message?: string }
export interface BankEntryView { bankId: string; itemId: string; qty: number; enhance: number }
export interface BankView { capacity: number; items: BankEntryView[] }
export interface BountySlotView {
  index: 0 | 1 | 2; id: string; kind: string; title: string; desc: string; need: number; have: number; claimed: boolean; ready: boolean;
  rewards: { xp: number; gold: number; gems: number; items: [string, number][] };
}
export interface BountyBoardView { day: string; bounties: [BountySlotView, BountySlotView, BountySlotView] }
export interface CoopRaidItem {
  id: string; name: string; minLevel: number; bossName: string; speciesId: string; element: string; blurb: string;
  maxHp: number; fightsPerRun: number; reward: Reward; locked: boolean;
}
export interface CoopActiveRun {
  runId: string; raidId: string; name: string; bossName: string; speciesId: string; element: string;
  hp: number; maxHp: number; defeated: boolean; fightsLeft: number; fightsPerRun: number; myDamage: number;
  canClaim: boolean; claimed: boolean; startedBy: string;
  board: { name: string; damage: number; fights: number }[];
  reward: Reward;
}
export interface CoopStateView { partySize: number; bonusPct: number; raids: CoopRaidItem[]; active: CoopActiveRun | null }
export interface MountItemView {
  id: string; name: string; speciesId: string; minLevel: number; speedMult: number;
  costGold: number | null; costGems: number | null; blurb: string; owned: boolean; active: boolean; locked: boolean;
}
export interface MountsStateView { activeId: string | null; speedMult: number; mounts: MountItemView[] }
export interface CosmeticItemView {
  id: string; slot: CosmeticSlot; name: string; rarity: string; minLevel: number;
  costGold: number | null; costGems: number | null; blurb: string;
  primary: number; trim: number; glow: number | null; style: string;
  owned: boolean; equipped: boolean; locked: boolean;
}
export interface CosmeticsStateView { active: ActiveCosmeticIds; items: CosmeticItemView[] }

export interface MapView {
  id: string; name: string; width: number; height: number; tiles: string[]; spawn: { x: number; y: number }; solid: string; theme: 'meadow' | 'coast' | 'highland' | 'volcanic' | 'sanctum' | 'tavern';
  desc?: string; minLevel?: number;
  warps: Record<string, { map: string; x: number; y: number; minLevel?: number; label?: string }>; waystone?: { x: number; y: number; name: string };
  npcs: { id: string; char: string; name: string; role: string; bossId?: string; dungeonId?: string; x: number; y: number }[];
  zones: Record<string, { name: string; minLevel: number; maxLevel: number; species?: string[] }>;
  areas: { name: string; x0: number; y0: number; x1: number; y1: number }[];
  duel?: { name: string; x0: number; y0: number; x1: number; y1: number };
}
export interface GameData {
  maps: Record<string, MapView>;
  quests: Record<string, QuestDef>;
}
