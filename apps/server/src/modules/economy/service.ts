import { and, eq, sql } from 'drizzle-orm';
import { getItem } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characterInventory, currencies, itemInstances, transactions } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';

export type CurrencyKind = 'gold' | 'gems' | 'summon_stones' | 'event_tokens';
interface Ref { kind: string; refType?: string; refId?: string }

/** Item counts by item id. Locks the rows when `lock` is set. */
export async function inventoryCounts(tx: Tx, characterId: string, lock = false): Promise<Record<string, number>> {
  let q = tx.select({ itemId: itemInstances.itemId, qty: itemInstances.qty }).from(itemInstances).where(eq(itemInstances.ownerId, characterId)).$dynamic();
  if (lock) q = q.for('update');
  const rows = await q;
  const out: Record<string, number> = {};
  for (const r of rows) out[r.itemId] = (out[r.itemId] ?? 0) + r.qty;
  return out;
}

async function nextSlot(tx: Tx, characterId: string): Promise<number> {
  const [r] = await tx.select({ m: sql<number>`coalesce(max(${characterInventory.slot}), -1)` }).from(characterInventory).where(eq(characterInventory.characterId, characterId));
  return Number(r.m) + 1;
}

export async function addItem(tx: Tx, characterId: string, itemId: string, qty: number, ref: Ref) {
  if (qty <= 0) return;
  const def = getItem(itemId);
  if (def.stackable) {
    const [existing] = await tx.select().from(itemInstances)
      .where(and(eq(itemInstances.ownerId, characterId), eq(itemInstances.itemId, itemId))).for('update').limit(1);
    if (existing) {
      await tx.update(itemInstances).set({ qty: sql`${itemInstances.qty} + ${qty}`, updatedAt: sql`now()` }).where(eq(itemInstances.id, existing.id));
    } else {
      const [inst] = await tx.insert(itemInstances).values({ itemId, ownerId: characterId, qty }).returning({ id: itemInstances.id });
      await tx.insert(characterInventory).values({ characterId, itemInstanceId: inst.id, slot: await nextSlot(tx, characterId) });
    }
  } else {
    for (let i = 0; i < qty; i++) {
      const [inst] = await tx.insert(itemInstances).values({ itemId, ownerId: characterId, qty: 1 }).returning({ id: itemInstances.id });
      await tx.insert(characterInventory).values({ characterId, itemInstanceId: inst.id, slot: await nextSlot(tx, characterId) });
    }
  }
  await tx.insert(transactions).values({ characterId, kind: ref.kind, itemId, itemQty: qty, refType: ref.refType, refId: ref.refId });
}

export async function removeItem(tx: Tx, characterId: string, itemId: string, qty: number, ref: Ref) {
  if (qty <= 0) return;
  const rows = await tx.select().from(itemInstances)
    .where(and(eq(itemInstances.ownerId, characterId), eq(itemInstances.itemId, itemId))).for('update');
  let left = qty;
  const total = rows.reduce((s, r) => s + r.qty, 0);
  if (total < qty) throw new HttpError(409, `Not enough ${getItem(itemId).name}`);
  for (const r of rows) {
    if (left <= 0) break;
    if (r.qty > left) {
      await tx.update(itemInstances).set({ qty: r.qty - left, updatedAt: sql`now()` }).where(eq(itemInstances.id, r.id));
      left = 0;
    } else {
      await tx.delete(itemInstances).where(eq(itemInstances.id, r.id));
      left -= r.qty;
    }
  }
  await tx.insert(transactions).values({ characterId, kind: ref.kind, itemId, itemQty: -qty, refType: ref.refType, refId: ref.refId });
}

/** Adds (or with a negative amount, spends) currency. The CHECK constraint blocks going below zero. */
export async function changeCurrency(tx: Tx, characterId: string, kind: CurrencyKind, amount: number, ref: Ref) {
  if (!amount) return;
  await tx.insert(currencies).values({ characterId, kind, amount: 0 }).onConflictDoNothing();
  const [row] = await tx.update(currencies)
    .set({ amount: sql`${currencies.amount} + ${amount}`, updatedAt: sql`now()` })
    .where(and(eq(currencies.characterId, characterId), eq(currencies.kind, kind), sql`${currencies.amount} + ${amount} >= 0`))
    .returning({ amount: currencies.amount });
  if (!row) throw new HttpError(409, `Not enough ${kind}`);
  await tx.insert(transactions).values({ characterId, kind: ref.kind, currency: kind, amount, refType: ref.refType, refId: ref.refId });
  return row.amount;
}

export async function wallet(tx: Tx, characterId: string): Promise<Record<CurrencyKind, number>> {
  const rows = await tx.select().from(currencies).where(eq(currencies.characterId, characterId));
  const w = { gold: 0, gems: 0, summon_stones: 0, event_tokens: 0 };
  for (const r of rows) w[r.kind] = r.amount;
  return w;
}
