import { and, eq, or, sql, type SQL } from 'drizzle-orm';
import type { Tx } from '../../db/client.js';
import { battles } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';

/** Battles a character takes part in: their own, plus duels where they are the challenged side. */
export function involves(characterId: string): SQL {
  return or(eq(battles.characterId, characterId), and(eq(battles.kind, 'pvp'), sql`${battles.state}->'duel'->>'b' = ${characterId}`))!;
}

export async function activeBattleGuard(tx: Tx, characterId: string) {
  const [b] = await tx.select({ id: battles.id }).from(battles).where(and(involves(characterId), eq(battles.status, 'active')));
  if (b) throw new HttpError(409, 'Finish your battle first', 'in_battle');
}
