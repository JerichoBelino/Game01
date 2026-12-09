import { and, eq, notInArray, sql } from 'drizzle-orm';
import {
  DEN_SIZE, enhanceChance, enhanceCost, getItem, getMap, getSpecies, ITEMS, MAX_BUY, MAX_ENHANCE, randomSeed, RECIPES, Rng, rollIvs,
  rollSummons, sellPrice, SHOPS, SUMMON, TEAM_SIZE, findChar,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characterEquipment, characters, itemInstances, transactions } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import type { CharacterRow } from '../characters/service.js';
import { giveCreature, listCreatures } from '../creatures/service.js';
import { addItem, changeCurrency, inventoryCounts, removeItem } from './service.js';

/** The character must stand next to this NPC on their current map. */
export function requireNear(c: CharacterRow, npcId: string, what: string) {
  const m = getMap(c.mapId);
  const npc = m.npcs.find((n) => n.id === npcId);
  const at = npc && findChar(m, npc.char);
  if (!at || Math.abs(at.x - c.x) + Math.abs(at.y - c.y) !== 1) throw new HttpError(409, `Visit ${what} to do that`);
}

/**
 * Takes items out of the bag. Stackables come off the stack; for equipment only unequipped copies are taken,
 * so you can never sell or melt down what you are wearing.
 */
export async function takeItems(tx: Tx, characterId: string, itemId: string, qty: number, ref: { kind: string; refType?: string; refId?: string }) {
  const def = getItem(itemId);
  if (def.stackable) return removeItem(tx, characterId, itemId, qty, ref);
  const worn = (await tx.select({ id: characterEquipment.itemInstanceId }).from(characterEquipment).where(eq(characterEquipment.characterId, characterId))).map((r) => r.id);
  const rows = await tx.select().from(itemInstances)
    .where(and(eq(itemInstances.ownerId, characterId), eq(itemInstances.itemId, itemId), ...(worn.length ? [notInArray(itemInstances.id, worn)] : [])))
    .orderBy(itemInstances.enhance).limit(qty).for('update');
  if (rows.length < qty) throw new HttpError(409, `Not enough ${def.name} (equipped items can't be used)`);
  for (const r of rows) await tx.delete(itemInstances).where(eq(itemInstances.id, r.id));
  await tx.insert(transactions).values({ characterId, kind: ref.kind, itemId, itemQty: -qty, refType: ref.refType, refId: ref.refId });
}

// ------------------------------------------------------------------ shops
export async function buy(tx: Tx, c: CharacterRow, shopId: string, itemId: string, qty: number) {
  const shop = SHOPS[shopId];
  if (!shop) throw new HttpError(404, 'Unknown shop');
  requireNear(c, shop.npc, shop.name);
  if (!shop.stock.includes(itemId)) throw new HttpError(400, 'That item is not sold here');
  if (qty < 1 || qty > MAX_BUY) throw new HttpError(400, 'Bad quantity');
  const def = getItem(itemId);
  const ref = { kind: 'purchase', refType: 'shop', refId: shopId };
  await changeCurrency(tx, c.id, 'gold', -def.price * qty, ref);
  await addItem(tx, c.id, itemId, qty, ref);
  return `Bought ${qty} ${def.name} for ${def.price * qty} gold.`;
}

export async function sell(tx: Tx, c: CharacterRow, shopId: string, itemId: string, qty: number) {
  const shop = SHOPS[shopId];
  if (!shop) throw new HttpError(404, 'Unknown shop');
  requireNear(c, shop.npc, shop.name);
  if (!ITEMS[itemId]) throw new HttpError(404, 'Unknown item');
  const each = sellPrice(itemId);
  if (each <= 0) throw new HttpError(400, `${ITEMS[itemId].name} can't be sold`);
  if (qty < 1 || qty > MAX_BUY) throw new HttpError(400, 'Bad quantity');
  const ref = { kind: 'sale', refType: 'shop', refId: shopId };
  await takeItems(tx, c.id, itemId, qty, ref);
  await changeCurrency(tx, c.id, 'gold', each * qty, ref);
  return `Sold ${qty} ${ITEMS[itemId].name} for ${each * qty} gold.`;
}

// ------------------------------------------------------------------ forge
export async function craft(tx: Tx, c: CharacterRow, recipeId: string, times: number) {
  const rec = RECIPES[recipeId];
  if (!rec) throw new HttpError(404, 'Unknown recipe');
  requireNear(c, 'hale', 'Smith Hale\'s forge');
  if (c.level < rec.minLevel) throw new HttpError(409, `Needs level ${rec.minLevel}`);
  if (times < 1 || times > 20) throw new HttpError(400, 'Bad quantity');
  const ref = { kind: 'craft', refType: 'recipe', refId: rec.id };
  if (rec.gold) await changeCurrency(tx, c.id, 'gold', -rec.gold * times, ref);
  for (const [id, n] of rec.inputs) await takeItems(tx, c.id, id, n * times, ref);
  await addItem(tx, c.id, rec.out[0], rec.out[1] * times, ref);
  return `Crafted ${rec.out[1] * times} ${getItem(rec.out[0]).name}.`;
}

export async function enhance(tx: Tx, c: CharacterRow, instanceId: string, rng = new Rng(randomSeed())) {
  requireNear(c, 'hale', 'Smith Hale\'s forge');
  const [inst] = await tx.select().from(itemInstances).where(and(eq(itemInstances.id, instanceId), eq(itemInstances.ownerId, c.id))).for('update');
  if (!inst) throw new HttpError(404, 'Item not found');
  const def = getItem(inst.itemId);
  if (!def.slot) throw new HttpError(400, `${def.name} can't be enhanced`);
  if (inst.enhance >= MAX_ENHANCE) throw new HttpError(409, `${def.name} is already +${MAX_ENHANCE}`);
  const cost = enhanceCost(inst.enhance);
  const ref = { kind: 'enhance', refType: 'item_instance', refId: inst.id };
  await changeCurrency(tx, c.id, 'gold', -cost.gold, ref);
  await removeItem(tx, c.id, 'forge_stone', cost.stones, ref);
  const ok = rng.chance(enhanceChance(inst.enhance));
  if (ok) await tx.update(itemInstances).set({ enhance: inst.enhance + 1, updatedAt: sql`now()` }).where(eq(itemInstances.id, inst.id));
  return { ok, level: ok ? inst.enhance + 1 : inst.enhance, message: ok ? `${def.name} is now +${inst.enhance + 1}!` : `The metal cracks and cools… ${def.name} stays at +${inst.enhance}.` };
}

// ------------------------------------------------------------------ summon altar
export async function buyStones(tx: Tx, c: CharacterRow, qty: number) {
  if (qty < 1 || qty > 50) throw new HttpError(400, 'Bad quantity');
  const ref = { kind: 'stone_exchange', refType: 'summon', refId: 'stones' };
  await changeCurrency(tx, c.id, 'gems', -SUMMON.stoneGems * qty, ref);
  await changeCurrency(tx, c.id, 'summon_stones', qty, ref);
  return `Exchanged ${SUMMON.stoneGems * qty} gems for ${qty} summon stone${qty > 1 ? 's' : ''}.`;
}

export async function summon(tx: Tx, c: CharacterRow, count: 1 | 10, rng = new Rng(randomSeed())) {
  const have = (await listCreatures(tx, c.id, true)).length;
  if (have + count > TEAM_SIZE + DEN_SIZE) throw new HttpError(409, 'Not enough room in your team and den');
  await changeCurrency(tx, c.id, 'summon_stones', -SUMMON.cost * count, { kind: 'summon', refType: 'summon', refId: String(count) });
  const pity = Number(c.flags.summon_pity ?? 0);
  const roll = rollSummons(rng, count, pity);
  const out = [];
  for (const r of roll.results) {
    const row = await giveCreature(tx, c.id, { speciesId: r.speciesId, level: SUMMON.level, ivs: rollIvs(rng), caughtAt: 'Summon Altar' });
    await tx.insert(transactions).values({ characterId: c.id, kind: 'summon_result', refType: 'creature', refId: row.id, itemId: null, itemQty: null, currency: null, amount: null });
    out.push({ id: row.id, speciesId: r.speciesId, tier: r.tier, name: getSpecies(r.speciesId).name, location: row.location });
  }
  await tx.update(characters).set({ flags: { ...c.flags, summon_pity: roll.pity, summons: Number(c.flags.summons ?? 0) + count } }).where(eq(characters.id, c.id));
  return { results: out, pity: roll.pity };
}

export { inventoryCounts };
