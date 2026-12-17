/**
 * Town Storage Vault (Bank): lets tamers safely deposit spare gear (preserving enhancement levels)
 * and stacked consumables/seals/materials away from shops, forge crafting, and trades.
 */
import { and, asc, eq, sql } from 'drizzle-orm';
import { getItem } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characterBank, characterEquipment, characterInventory, itemInstances, transactions } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import type { CharacterRow } from '../characters/service.js';
import { addItem } from './service.js';

export const BANK_CAPACITY = 60;

export interface BankEntryView {
  bankId: string;
  itemId: string;
  qty: number;
  enhance: number;
}

export async function bankView(tx: Tx, characterId: string): Promise<{ capacity: number; items: BankEntryView[] }> {
  const rows = await tx.select().from(characterBank)
    .where(eq(characterBank.characterId, characterId))
    .orderBy(asc(characterBank.createdAt));
  return {
    capacity: BANK_CAPACITY,
    items: rows.map((r) => ({ bankId: r.id, itemId: r.itemId, qty: r.qty, enhance: r.enhance })),
  };
}

async function nextInvSlot(tx: Tx, characterId: string): Promise<number> {
  const [r] = await tx.select({ m: sql<number>`coalesce(max(${characterInventory.slot}), -1)` })
    .from(characterInventory).where(eq(characterInventory.characterId, characterId));
  return Number(r.m) + 1;
}

export async function bankDeposit(tx: Tx, c: CharacterRow, instanceId: string, qty: number): Promise<string> {
  const [inst] = await tx.select().from(itemInstances)
    .where(and(eq(itemInstances.id, instanceId), eq(itemInstances.ownerId, c.id))).for('update');
  if (!inst) throw new HttpError(404, 'Item not found in your bag');
  const [worn] = await tx.select({ slot: characterEquipment.slot }).from(characterEquipment)
    .where(and(eq(characterEquipment.characterId, c.id), eq(characterEquipment.itemInstanceId, inst.id)));
  if (worn) throw new HttpError(409, 'Unequip that item before storing it in the vault');

  const def = getItem(inst.itemId);
  if (def.category === 'quest') throw new HttpError(400, `${def.name} cannot be stored in the vault`);
  const amount = Math.min(inst.qty, Math.max(1, qty));

  if (def.stackable && inst.enhance === 0) {
    const [existing] = await tx.select().from(characterBank)
      .where(and(eq(characterBank.characterId, c.id), eq(characterBank.itemId, inst.itemId), eq(characterBank.enhance, 0)))
      .for('update').limit(1);
    if (existing) {
      await tx.update(characterBank).set({ qty: sql`${characterBank.qty} + ${amount}`, updatedAt: sql`now()` })
        .where(eq(characterBank.id, existing.id));
    } else {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(characterBank).where(eq(characterBank.characterId, c.id));
      if (n >= BANK_CAPACITY) throw new HttpError(409, `Your storage vault is full (${BANK_CAPACITY} slots)`);
      await tx.insert(characterBank).values({ characterId: c.id, itemId: inst.itemId, qty: amount, enhance: 0, rolls: inst.rolls ?? {} });
    }
  } else {
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(characterBank).where(eq(characterBank.characterId, c.id));
    if (n >= BANK_CAPACITY) throw new HttpError(409, `Your storage vault is full (${BANK_CAPACITY} slots)`);
    await tx.insert(characterBank).values({
      characterId: c.id,
      itemId: inst.itemId,
      qty: 1,
      enhance: inst.enhance,
      rolls: inst.rolls ?? {},
    });
  }

  const used = def.stackable && inst.enhance === 0 ? amount : 1;
  if (inst.qty > used) {
    await tx.update(itemInstances).set({ qty: inst.qty - used, updatedAt: sql`now()` }).where(eq(itemInstances.id, inst.id));
  } else {
    await tx.delete(itemInstances).where(eq(itemInstances.id, inst.id));
  }
  await tx.insert(transactions).values({
    characterId: c.id, kind: 'bank_deposit', itemId: inst.itemId, itemQty: -used, refType: 'bank', refId: inst.id,
  });
  return `Stored ${used > 1 ? `${used}x ` : ''}${def.name}${inst.enhance ? ` +${inst.enhance}` : ''} in your vault.`;
}

export async function bankWithdraw(tx: Tx, c: CharacterRow, bankId: string, qty: number): Promise<string> {
  const [row] = await tx.select().from(characterBank)
    .where(and(eq(characterBank.id, bankId), eq(characterBank.characterId, c.id))).for('update');
  if (!row) throw new HttpError(404, 'That item is no longer in your vault');
  const def = getItem(row.itemId);
  const amount = def.stackable && row.enhance === 0 ? Math.min(row.qty, Math.max(1, qty)) : 1;

  if (row.qty > amount) {
    await tx.update(characterBank).set({ qty: row.qty - amount, updatedAt: sql`now()` }).where(eq(characterBank.id, row.id));
  } else {
    await tx.delete(characterBank).where(eq(characterBank.id, row.id));
  }

  if (def.stackable && row.enhance === 0) {
    await addItem(tx, c.id, row.itemId, amount, { kind: 'bank_withdraw', refType: 'bank', refId: row.id });
  } else {
    const [inst] = await tx.insert(itemInstances).values({
      itemId: row.itemId,
      ownerId: c.id,
      qty: 1,
      enhance: row.enhance,
      rolls: row.rolls ?? {},
    }).returning({ id: itemInstances.id });
    await tx.insert(characterInventory).values({ characterId: c.id, itemInstanceId: inst.id, slot: await nextInvSlot(tx, c.id) });
    await tx.insert(transactions).values({
      characterId: c.id, kind: 'bank_withdraw', itemId: row.itemId, itemQty: 1, refType: 'bank', refId: row.id,
    });
  }
  return `Withdrew ${amount > 1 ? `${amount}x ` : ''}${def.name}${row.enhance ? ` +${row.enhance}` : ''} from your vault.`;
}
