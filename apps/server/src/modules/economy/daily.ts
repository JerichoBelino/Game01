import { eq } from 'drizzle-orm';
import { DAILY_REWARDS, dailyDay, dailyState, ITEMS } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import type { CharacterRow } from '../characters/service.js';
import { addItem, changeCurrency } from './service.js';

/** Pays today's login reward once per UTC day. The character row is already locked by the caller. */
export async function claimDaily(tx: Tx, c: CharacterRow) {
  const s = dailyState(c.flags);
  if (!s.ready) throw new HttpError(409, 'You already collected today\'s reward. Come back tomorrow!');
  const r = DAILY_REWARDS[s.day];
  const ref = { kind: 'daily_reward', refType: 'day', refId: String(s.claimed + 1) };
  const got: string[] = [];
  if (r.gold) { await changeCurrency(tx, c.id, 'gold', r.gold, ref); got.push(`${r.gold} gold`); }
  if (r.gems) { await changeCurrency(tx, c.id, 'gems', r.gems, ref); got.push(`${r.gems} gems`); }
  for (const [itemId, qty] of r.items ?? []) { await addItem(tx, c.id, itemId, qty, ref); got.push(`${qty}× ${ITEMS[itemId]?.name ?? itemId}`); }
  await tx.update(characters).set({ flags: { ...c.flags, daily_n: s.claimed + 1, daily_last: dailyDay() } }).where(eq(characters.id, c.id));
  return `Day ${s.day + 1} reward: ${got.join(', ')}!`;
}
