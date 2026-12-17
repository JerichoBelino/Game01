import { z } from 'zod';
import { CLASS_IDS } from '../data/classes.js';
import { STARTERS } from '../data/creatures.js';
import { HERO_IDS, HEROES } from '../data/heroes.js';
import { DIR_IDS } from '../pathfinding.js';

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, 'Password needs at least 8 characters').max(200),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const appearanceSchema = z.object({ skin: hex, hair: hex, outfit: hex, hairStyle: z.enum(['short', 'long', 'spiky', 'cap']), hero: z.enum(HERO_IDS as [string, ...string[]]).optional() });
export type Appearance = z.infer<typeof appearanceSchema>;

export const createCharacterSchema = z.object({
  name: z.string().trim().min(3, 'Name needs 3–16 characters').max(16, 'Name needs 3–16 characters').regex(/^[A-Za-z][A-Za-z0-9 _-]*$/, 'Letters, numbers, spaces, - and _ only; start with a letter'),
  classId: z.enum(CLASS_IDS as [string, ...string[]]),
  starter: z.enum(STARTERS as unknown as [string, ...string[]]),
  appearance: appearanceSchema,
}).refine((c) => !c.appearance.hero || HEROES[c.appearance.hero].classId === c.classId, { message: 'That hero belongs to another class', path: ['classId'] });

export const stepSchema = z.object({ dir: z.enum(DIR_IDS) });
export const travelSchema = z.object({ to: z.string().max(32) });
export const interactSchema = z.object({ x: z.number().int().min(0).max(500), y: z.number().int().min(0).max(500) });
export const encounterSchema = z.object({
  x: z.number().int().min(0).max(500),
  y: z.number().int().min(0).max(500),
  speciesId: z.string().max(64).optional(),
});

export const actionSchema = z.object({
  actor: z.string().max(64),
  kind: z.enum(['attack', 'skill', 'defend', 'item', 'capture', 'swap', 'flee']),
  skillId: z.string().max(64).optional(),
  target: z.string().max(64).optional(),
  itemId: z.string().max(64).optional(),
  swapWith: z.string().max(64).optional(),
});
export const battleActionsSchema = z.object({ turn: z.number().int().min(1), actions: z.array(actionSchema).min(1).max(8) });

export const moveCreatureSchema = z.object({ location: z.enum(['team', 'den']), slot: z.number().int().min(0).max(5).optional() });
export const renameCreatureSchema = z.object({ nickname: z.string().trim().max(16).regex(/^[A-Za-z0-9 _-]*$/) });
export const awakenCreatureSchema = z.object({ sacrificeId: z.string().uuid().optional() });
export const feedCreatureSchema = z.object({ foodId: z.string().uuid() });
export const useItemSchema = z.object({ itemId: z.string().max(64), creatureId: z.string().uuid().optional() });

// ---------------------------------------------------------- economy
export const shopTradeSchema = z.object({ shopId: z.string().max(32), itemId: z.string().max(64), qty: z.number().int().min(1).max(99) });
export const craftSchema = z.object({ recipeId: z.string().max(64), times: z.number().int().min(1).max(20).default(1) });
export const enhanceSchema = z.object({ instanceId: z.string().uuid() });
export const buyStonesSchema = z.object({ qty: z.number().int().min(1).max(50) });
export const summonSchema = z.object({ count: z.union([z.literal(1), z.literal(10)]) });
export const bankDepositSchema = z.object({ instanceId: z.string().uuid(), qty: z.number().int().min(1).max(9999).default(1) });
export const bankWithdrawSchema = z.object({ bankId: z.string().uuid(), qty: z.number().int().min(1).max(9999).default(1) });

// ---------------------------------------------------------- social
export const CHAT_MAX = 200;
export const chatSchema = z.object({
  channel: z.enum(['world', 'map', 'guild', 'party', 'whisper']),
  to: z.string().min(1).max(16).optional(),
  body: z.string().trim().min(1).max(CHAT_MAX),
});
export const nameSchema = z.object({ name: z.string().trim().min(2).max(16) });
export const idSchema = z.object({ id: z.string().uuid() });
const bundle = z.object({
  gold: z.number().int().min(0).max(10_000_000).default(0),
  items: z.array(z.tuple([z.string().max(64), z.number().int().min(1).max(999)])).max(8).default([]),
  creatures: z.array(z.string().uuid()).max(6).default([]),
});
export const tradeSchema = z.object({ to: z.string().trim().min(2).max(16), offer: bundle, request: bundle.omit({ creatures: true }) });
export const guildCreateSchema = z.object({ name: z.string().trim().min(3).max(20).regex(/^[A-Za-z0-9' ]+$/, 'Letters, numbers, spaces and apostrophes only') });
export type TradeBundle = z.infer<typeof bundle>;

export const formationIdSchema = z.object({ id: z.string().max(32) });
export const formationPlaceSchema = z.object({
  id: z.string().max(32),
  cells: z.record(z.string().regex(/^[0-8]$/), z.string().max(64)).refine((c) => Object.keys(c).length <= 9),
});
