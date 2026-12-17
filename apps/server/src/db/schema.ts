import { sql } from 'drizzle-orm';
import {
  pgTable, uuid, text, integer, timestamp, jsonb, boolean, bigint, serial, primaryKey, uniqueIndex, index, check, real, doublePrecision,
} from 'drizzle-orm/pg-core';

const ts = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};
const id = () => uuid('id').primaryKey().defaultRandom();

// ------------------------------------------------------------ accounts

export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['player', 'moderator', 'admin'] }).notNull().default('player'),
  bannedUntil: timestamp('banned_until', { withTimezone: true }),
  ...ts,
}, (t) => [uniqueIndex('users_email_uq').on(sql`lower(${t.email})`)]);

export const playerSessions = pgTable('player_sessions', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ip: text('ip'),
  userAgent: text('user_agent'),
  ...ts,
}, (t) => [uniqueIndex('sessions_token_uq').on(t.tokenHash), index('sessions_user_idx').on(t.userId)]);

// ------------------------------------------------------------ static game data (seeded from @wildbond/shared)

export const maps = pgTable('maps', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  tiles: jsonb('tiles').$type<string[]>().notNull(),
  requiredLevel: integer('required_level').notNull().default(1),
  ...ts,
});

export const mapLocations = pgTable('map_locations', {
  id: serial('id').primaryKey(),
  mapId: text('map_id').notNull().references(() => maps.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['encounter_zone', 'spawn', 'heal', 'sign', 'boss', 'teleport', 'resource'] }).notNull(),
  key: text('key').notNull(),
  x: integer('x'),
  y: integer('y'),
  data: jsonb('data').notNull().default({}),
}, (t) => [uniqueIndex('map_locations_uq').on(t.mapId, t.kind, t.key)]);

export const npcs = pgTable('npcs', {
  id: text('id').primaryKey(),
  mapId: text('map_id').notNull().references(() => maps.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  role: text('role').notNull(),
  x: integer('x').notNull(),
  y: integer('y').notNull(),
  data: jsonb('data').notNull().default({}),
});

export const creatures = pgTable('creatures', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  element: text('element').notNull(),
  rarity: text('rarity').notNull(),
  stage: integer('stage').notNull(),
  baseHp: integer('base_hp').notNull(),
  baseAtk: integer('base_atk').notNull(),
  baseDef: integer('base_def').notNull(),
  baseSpd: integer('base_spd').notNull(),
  passive: text('passive').notNull(),
  xpYield: integer('xp_yield').notNull(),
  catchable: boolean('catchable').notNull(),
  artKey: jsonb('art_key').notNull(),
  artUrl: text('art_url'),
  description: text('description').notNull(),
  ...ts,
});

export const creatureSkills = pgTable('creature_skills', {
  speciesId: text('species_id').notNull().references(() => creatures.id, { onDelete: 'cascade' }),
  skillId: text('skill_id').notNull(),
  unlockLevel: integer('unlock_level').notNull(),
}, (t) => [primaryKey({ columns: [t.speciesId, t.skillId] })]);

export const creatureEvolutions = pgTable('creature_evolutions', {
  fromSpecies: text('from_species').notNull().references(() => creatures.id, { onDelete: 'cascade' }),
  toSpecies: text('to_species').notNull().references(() => creatures.id, { onDelete: 'cascade' }),
  minLevel: integer('min_level').notNull(),
  materials: jsonb('materials').notNull().default([]),
}, (t) => [primaryKey({ columns: [t.fromSpecies, t.toSpecies] })]);

export const items = pgTable('items', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  rarity: text('rarity').notNull(),
  stackable: boolean('stackable').notNull(),
  price: integer('price').notNull(),
  data: jsonb('data').notNull().default({}),
  description: text('description').notNull(),
  ...ts,
});

// ------------------------------------------------------------ characters

export const characters = pgTable('characters', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  classId: text('class_id').notNull(),
  level: integer('level').notNull().default(1),
  xp: integer('xp').notNull().default(0),
  mapId: text('map_id').notNull().references(() => maps.id),
  x: integer('x').notNull(),
  y: integer('y').notNull(),
  facing: text('facing').notNull().default('down'),
  appearance: jsonb('appearance').notNull(),
  flags: jsonb('flags').$type<Record<string, number | boolean | string>>().notNull().default({}),
  dexSeen: jsonb('dex_seen').$type<string[]>().notNull().default([]),
  dexCaught: jsonb('dex_caught').$type<string[]>().notNull().default([]),
  formation: jsonb('formation').notNull().default({}),
  title: text('title'),
  stepsSinceEncounter: integer('steps_since_encounter').notNull().default(0),
  ...ts,
}, (t) => [uniqueIndex('characters_name_uq').on(sql`lower(${t.name})`), uniqueIndex('characters_user_uq').on(t.userId)]);

export const characterStats = pgTable('character_stats', {
  characterId: uuid('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  hp: integer('hp').notNull(),
  mp: integer('mp').notNull(),
  battlesWon: integer('battles_won').notNull().default(0),
  battlesLost: integer('battles_lost').notNull().default(0),
  creaturesCaught: integer('creatures_caught').notNull().default(0),
  stepsTaken: integer('steps_taken').notNull().default(0),
  ...ts,
}, (t) => [check('stats_hp_nonneg', sql`${t.hp} >= 0 AND ${t.mp} >= 0`)]);

export const itemInstances = pgTable('item_instances', {
  id: id(),
  itemId: text('item_id').notNull().references(() => items.id),
  ownerId: uuid('owner_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  qty: integer('qty').notNull(),
  enhance: integer('enhance').notNull().default(0),
  rolls: jsonb('rolls').notNull().default({}),
  ...ts,
}, (t) => [
  index('item_instances_owner_idx').on(t.ownerId),
  check('item_qty_pos', sql`${t.qty} > 0`),
]);

export const characterInventory = pgTable('character_inventory', {
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  itemInstanceId: uuid('item_instance_id').notNull().references(() => itemInstances.id, { onDelete: 'cascade' }),
  slot: integer('slot').notNull(),
}, (t) => [primaryKey({ columns: [t.characterId, t.itemInstanceId] }), uniqueIndex('inventory_slot_uq').on(t.characterId, t.slot)]);

export const characterEquipment = pgTable('character_equipment', {
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  slot: text('slot', { enum: ['weapon', 'armor', 'accessory'] }).notNull(),
  itemInstanceId: uuid('item_instance_id').notNull().references(() => itemInstances.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.characterId, t.slot] })]);

/** Town Storage Vault (Bank): safely holds deposited gear (keeping enhance/rolls) and stacked items away from shops/forge. */
export const characterBank = pgTable('character_bank', {
  id: id(),
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  itemId: text('item_id').notNull().references(() => items.id),
  qty: integer('qty').notNull(),
  enhance: integer('enhance').notNull().default(0),
  rolls: jsonb('rolls').notNull().default({}),
  ...ts,
}, (t) => [
  index('character_bank_char_idx').on(t.characterId),
  check('bank_qty_pos', sql`${t.qty} > 0`),
]);

// ------------------------------------------------------------ owned creatures

export const creatureInstances = pgTable('creature_instances', {
  id: id(),
  ownerId: uuid('owner_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  speciesId: text('species_id').notNull().references(() => creatures.id),
  nickname: text('nickname'),
  level: integer('level').notNull(),
  xp: integer('xp').notNull().default(0),
  hp: integer('hp').notNull(),
  ivs: jsonb('ivs').$type<{ hp: number; atk: number; def: number; spd: number }>().notNull(),
  awakening: integer('awakening').notNull().default(0),
  location: text('location', { enum: ['team', 'den', 'farm'] }).notNull(),
  teamSlot: integer('team_slot'),
  caughtAt: text('caught_at'),
  ...ts,
}, (t) => [
  index('creature_owner_loc_idx').on(t.ownerId, t.location),
  uniqueIndex('creature_team_slot_uq').on(t.ownerId, t.teamSlot).where(sql`${t.location} = 'team'`),
  check('creature_hp_nonneg', sql`${t.hp} >= 0`),
]);

/** creature_storage: the den is every creature_instances row with location = 'den'. */
export const creatureStorage = pgTable('creature_storage', {
  characterId: uuid('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  capacity: integer('capacity').notNull().default(60),
});

// ------------------------------------------------------------ battles

export const battles = pgTable('battles', {
  id: id(),
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['wild', 'boss', 'pvp', 'dungeon', 'raid', 'arena', 'worldboss', 'tower'] }).notNull(),
  bossId: text('boss_id'),
  state: jsonb('state').notNull(),
  seed: bigint('seed', { mode: 'number' }).notNull(),
  turn: integer('turn').notNull().default(1),
  status: text('status', { enum: ['active', 'won', 'lost', 'fled', 'captured'] }).notNull().default('active'),
  version: integer('version').notNull().default(0),
  rewards: jsonb('rewards'),
  ...ts,
}, (t) => [
  index('battles_char_status_idx').on(t.characterId, t.status),
  uniqueIndex('battles_one_active_uq').on(t.characterId).where(sql`${t.status} = 'active'`),
]);

export const battleLogs = pgTable('battle_logs', {
  id: serial('id').primaryKey(),
  battleId: uuid('battle_id').notNull().references(() => battles.id, { onDelete: 'cascade' }),
  turn: integer('turn').notNull(),
  actions: jsonb('actions').notNull(),
  events: jsonb('events').notNull(),
  createdAt: ts.createdAt,
}, (t) => [uniqueIndex('battle_logs_turn_uq').on(t.battleId, t.turn)]);

// ------------------------------------------------------------ economy

export const currencies = pgTable('currencies', {
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['gold', 'gems', 'summon_stones', 'event_tokens'] }).notNull(),
  amount: bigint('amount', { mode: 'number' }).notNull().default(0),
  ...ts,
}, (t) => [primaryKey({ columns: [t.characterId, t.kind] }), check('currency_nonneg', sql`${t.amount} >= 0`)]);

export const transactions = pgTable('transactions', {
  id: id(),
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // battle_reward, npc_grant, purchase, ...
  currency: text('currency'),
  amount: bigint('amount', { mode: 'number' }),
  itemId: text('item_id'),
  itemQty: integer('item_qty'),
  refType: text('ref_type'),
  refId: text('ref_id'),
  createdAt: ts.createdAt,
}, (t) => [index('transactions_char_time_idx').on(t.characterId, t.createdAt)]);

// ------------------------------------------------------------ later phases (schema ready, unused until then)

export const quests = pgTable('quests', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  requiredLevel: integer('required_level').notNull().default(1),
  npcId: text('npc_id').references(() => npcs.id),
  objectives: jsonb('objectives').notNull(),
  rewards: jsonb('rewards').notNull(),
  ...ts,
});
export const questProgress = pgTable('quest_progress', {
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  questId: text('quest_id').notNull().references(() => quests.id, { onDelete: 'cascade' }),
  status: text('status').notNull(),
  progress: jsonb('progress').notNull().default({}),
  ...ts,
}, (t) => [primaryKey({ columns: [t.characterId, t.questId] })]);
export const dungeons = pgTable('dungeons', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  requiredLevel: integer('required_level').notNull(),
  dailyLimit: integer('daily_limit').notNull(),
  stages: jsonb('stages').notNull(),
  ...ts,
});
export const dungeonProgress = pgTable('dungeon_progress', {
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  dungeonId: text('dungeon_id').notNull().references(() => dungeons.id, { onDelete: 'cascade' }),
  bestStage: integer('best_stage').notNull().default(0),
  entriesToday: integer('entries_today').notNull().default(0),
  lastEntry: timestamp('last_entry', { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.characterId, t.dungeonId] })]);
export const guilds = pgTable('guilds', {
  id: id(),
  name: text('name').notNull().unique(),
  leaderId: uuid('leader_id').references(() => characters.id, { onDelete: 'set null' }),
  level: integer('level').notNull().default(1),
  ...ts,
});
export const guildMembers = pgTable('guild_members', {
  guildId: uuid('guild_id').notNull().references(() => guilds.id, { onDelete: 'cascade' }),
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  rank: text('rank').notNull().default('member'),
  joinedAt: ts.createdAt,
}, (t) => [primaryKey({ columns: [t.guildId, t.characterId] }), uniqueIndex('guild_member_one_uq').on(t.characterId)]);
/** A guild's raid for one week: the two bosses' shared health pools. */
export const guildRaids = pgTable('guild_raids', {
  guildId: uuid('guild_id').notNull().references(() => guilds.id, { onDelete: 'cascade' }),
  week: integer('week').notNull(),
  raidId: text('raid_id').notNull(),
  hp: jsonb('hp').$type<number[]>().notNull(),
  maxHp: jsonb('max_hp').$type<number[]>().notNull(),
  defeatedAt: timestamp('defeated_at', { withTimezone: true }),
  ...ts,
}, (t) => [primaryKey({ columns: [t.guildId, t.week] })]);
/** Each member's part in a guild's weekly raid. */
export const guildRaidHits = pgTable('guild_raid_hits', {
  guildId: uuid('guild_id').notNull().references(() => guilds.id, { onDelete: 'cascade' }),
  week: integer('week').notNull(),
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  damage: integer('damage').notNull().default(0),
  fights: integer('fights').notNull().default(0),
  day: integer('day').notNull().default(0),
  dayFights: integer('day_fights').notNull().default(0),
  claimed: boolean('claimed').notNull().default(false),
  ...ts,
}, (t) => [primaryKey({ columns: [t.guildId, t.week, t.characterId] })]);
/** A guild's farm: its level, growth toward the next level, and the shared feed pantry. */
export const guildFarms = pgTable('guild_farms', {
  guildId: uuid('guild_id').primaryKey().references(() => guilds.id, { onDelete: 'cascade' }),
  level: integer('level').notNull().default(1),
  xp: integer('xp').notNull().default(0),
  feed: doublePrecision('feed').notNull().default(48),
  lastTick: timestamp('last_tick', { withTimezone: true }).notNull().defaultNow(),
  /** the farm log: the latest things members did, newest first */
  log: jsonb('log').$type<{ at: number; text: string }[]>().notNull().default([]),
  ...ts,
});
/** A creature in a guild farm pen (its creature_instances row has location 'farm'), and the XP it has stored up. */
export const guildFarmPens = pgTable('guild_farm_pens', {
  instanceId: uuid('instance_id').primaryKey().references(() => creatureInstances.id, { onDelete: 'cascade' }),
  guildId: uuid('guild_id').notNull().references(() => guilds.id, { onDelete: 'cascade' }),
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  stored: doublePrecision('stored').notNull().default(0),
  earned: integer('earned').notNull().default(0),
  placedAt: ts.createdAt,
}, (t) => [index('farm_pen_guild_idx').on(t.guildId), index('farm_pen_owner_idx').on(t.characterId)]);
/** What each member has put into their guild's farm, and the day they last tended it. */
export const guildFarmKeepers = pgTable('guild_farm_keepers', {
  characterId: uuid('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  guildId: uuid('guild_id').notNull().references(() => guilds.id, { onDelete: 'cascade' }),
  given: integer('given').notNull().default(0),
  tendDay: integer('tend_day').notNull().default(0),
});
/** Each tamer's place in the Challenge Hall: arena rating, team power and highest tower floor. */
export const ladder = pgTable('ladder', {
  characterId: uuid('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull().default(1000),
  bestRating: integer('best_rating').notNull().default(1000),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  day: integer('day').notNull().default(0),
  dayFights: integer('day_fights').notNull().default(0),
  power: integer('power').notNull().default(0),
  tower: integer('tower').notNull().default(0),
  /** the arena week `weekBest` belongs to; `prevBest` is the last played week's best, until its reward is claimed */
  week: integer('week').notNull().default(0),
  weekBest: integer('week_best').notNull().default(1000),
  prevBest: integer('prev_best'),
  offers: jsonb('offers').$type<unknown[]>().notNull().default([]),
  history: jsonb('history').$type<unknown[]>().notNull().default([]),
  ...ts,
}, (t) => [index('ladder_rating_idx').on(t.rating), index('ladder_power_idx').on(t.power), index('ladder_tower_idx').on(t.tower)]);
/** One appearance of the server-wide world boss, with its shared health. */
export const worldBosses = pgTable('world_bosses', {
  window: integer('window').primaryKey(),
  bossId: text('boss_id').notNull(),
  hp: integer('hp').notNull(),
  maxHp: integer('max_hp').notNull(),
  defeatedAt: timestamp('defeated_at', { withTimezone: true }),
  ...ts,
});
export const worldBossHits = pgTable('world_boss_hits', {
  window: integer('window').notNull(),
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  damage: integer('damage').notNull().default(0),
  fights: integer('fights').notNull().default(0),
  claimed: boolean('claimed').notNull().default(false),
  ...ts,
}, (t) => [primaryKey({ columns: [t.window, t.characterId] }), index('world_boss_hits_dmg_idx').on(t.window, t.damage)]);
export const friendships = pgTable('friendships', {
  a: uuid('a').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  b: uuid('b').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  status: text('status').notNull(),
  ...ts,
}, (t) => [primaryKey({ columns: [t.a, t.b] })]);
export const messages = pgTable('messages', {
  id: id(),
  fromId: uuid('from_id').references(() => characters.id, { onDelete: 'set null' }),
  toId: uuid('to_id').references(() => characters.id, { onDelete: 'cascade' }),
  channel: text('channel').notNull(),
  body: text('body').notNull(),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: ts.createdAt,
}, (t) => [index('messages_to_idx').on(t.toId, t.createdAt)]);
export const playerTrades = pgTable('player_trades', {
  id: id(),
  fromId: uuid('from_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  toId: uuid('to_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  offer: jsonb('offer').notNull(),
  request: jsonb('request').notNull(),
  status: text('status').notNull(),
  ...ts,
});
export const achievements = pgTable('achievements', {
  characterId: uuid('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  achievementId: text('achievement_id').notNull(),
  progress: real('progress').notNull().default(0),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.characterId, t.achievementId] })]);
export const events = pgTable('events', {
  id: id(),
  name: text('name').notNull(),
  kind: text('kind').notNull(),
  config: jsonb('config').notNull().default({}),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  ...ts,
});
