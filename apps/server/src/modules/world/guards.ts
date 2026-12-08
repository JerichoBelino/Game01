import { and, eq } from 'drizzle-orm';
import type { Tx } from '../../db/client.js';
import { battles } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';

export async function activeBattleGuard(tx: Tx, characterId: string) {
  const [b] = await tx.select({ id: battles.id }).from(battles).where(and(eq(battles.characterId, characterId), eq(battles.status, 'active')));
  if (b) throw new HttpError(409, 'Finish your battle first', 'in_battle');
}
