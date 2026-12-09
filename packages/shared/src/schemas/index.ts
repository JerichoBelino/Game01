import { z } from 'zod';
import { CLASS_IDS } from '../data/classes.js';
import { STARTERS } from '../data/creatures.js';

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, 'Password needs at least 8 characters').max(200),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const appearanceSchema = z.object({ skin: hex, hair: hex, outfit: hex, hairStyle: z.enum(['short', 'long', 'spiky', 'cap']) });
export type Appearance = z.infer<typeof appearanceSchema>;

export const createCharacterSchema = z.object({
  name: z.string().trim().min(3, 'Name needs 3–16 characters').max(16, 'Name needs 3–16 characters').regex(/^[A-Za-z][A-Za-z0-9 _-]*$/, 'Letters, numbers, spaces, - and _ only; start with a letter'),
  classId: z.enum(CLASS_IDS as [string, ...string[]]),
  starter: z.enum(STARTERS as unknown as [string, ...string[]]),
  appearance: appearanceSchema,
});

export const stepSchema = z.object({ dir: z.enum(['up', 'down', 'left', 'right']) });
export const travelSchema = z.object({ to: z.string().max(32) });
export const interactSchema = z.object({ x: z.number().int().min(0).max(500), y: z.number().int().min(0).max(500) });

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
export const useItemSchema = z.object({ itemId: z.string().max(64), creatureId: z.string().uuid().optional() });

// ---------------------------------------------------------- economy
export const shopTradeSchema = z.object({ shopId: z.string().max(32), itemId: z.string().max(64), qty: z.number().int().min(1).max(99) });
export const craftSchema = z.object({ recipeId: z.string().max(64), times: z.number().int().min(1).max(20).default(1) });
export const enhanceSchema = z.object({ instanceId: z.string().uuid() });
export const buyStonesSchema = z.object({ qty: z.number().int().min(1).max(50) });
export const summonSchema = z.object({ count: z.union([z.literal(1), z.literal(10)]) });
