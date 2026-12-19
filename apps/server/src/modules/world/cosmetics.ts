/**
 * Hero Cosmetics server logic: unlock and equip Cloaks, Weapon/Hero Glows (Auras), and Outfit Dyes.
 * Persists ownership in `characters.flags['cos_<id>']` and active slot indices in `cos_cloak`, `cos_aura`, `cos_dye`.
 */
import { eq } from 'drizzle-orm';
import {
  activeCosmeticIdsFromFlags,
  COSMETIC_LIST,
  COSMETIC_SLOTS,
  COSMETICS,
  cosmeticFlag,
  cosmeticSlotKey,
  type CosmeticSlot,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import type { CharacterRow } from '../characters/service.js';
import { changeCurrency } from '../economy/service.js';

const SLOT_LABELS: Record<CosmeticSlot, string> = {
  cloak: 'cloak',
  aura: 'weapon glow',
  dye: 'outfit dye',
};

export function cosmeticsView(c: CharacterRow) {
  const active = activeCosmeticIdsFromFlags(c.flags);
  return {
    active,
    items: COSMETIC_LIST.map((def) => ({
      id: def.id,
      slot: def.slot,
      name: def.name,
      rarity: def.rarity,
      minLevel: def.minLevel,
      costGold: def.costGold ?? null,
      costGems: def.costGems ?? null,
      blurb: def.blurb,
      primary: def.primary,
      trim: def.trim,
      glow: def.glow ?? null,
      style: def.style,
      owned: !!c.flags[cosmeticFlag(def.id)],
      equipped: active[def.slot] === def.id,
      locked: c.level < def.minLevel,
    })),
  };
}

export async function unlockCosmetic(tx: Tx, c: CharacterRow, cosmeticId: string) {
  const def = COSMETICS[cosmeticId];
  if (!def) throw new HttpError(404, 'Unknown cosmetic');
  if (c.flags[cosmeticFlag(def.id)]) throw new HttpError(409, `You already own ${def.name}`);
  if (c.level < def.minLevel) throw new HttpError(409, `Reach level ${def.minLevel} to unlock ${def.name}`);

  const ref = { kind: 'cosmetic_unlock', refType: 'cosmetic', refId: def.id };
  if (def.costGold) await changeCurrency(tx, c.id, 'gold', -def.costGold, ref);
  else if (def.costGems) await changeCurrency(tx, c.id, 'gems', -def.costGems, ref);

  const flags: Record<string, boolean | number | string> = {
    ...c.flags,
    [cosmeticFlag(def.id)]: true,
    [cosmeticSlotKey(def.slot)]: def.index,
  };
  await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
  const updated = { ...c, flags };
  return {
    message: `Unlocked and equipped ${def.name}!`,
    cosmetics: cosmeticsView(updated),
  };
}

export async function equipCosmetic(tx: Tx, c: CharacterRow, slot: CosmeticSlot, cosmeticId: string | null) {
  if (!COSMETIC_SLOTS.includes(slot)) throw new HttpError(400, 'Invalid cosmetic slot');

  const slotKey = cosmeticSlotKey(slot);
  if (cosmeticId === null) {
    const flags: Record<string, boolean | number | string> = { ...c.flags, [slotKey]: 0 };
    await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
    return {
      message: `Removed your ${SLOT_LABELS[slot]}.`,
      cosmetics: cosmeticsView({ ...c, flags }),
    };
  }

  const def = COSMETICS[cosmeticId];
  if (!def) throw new HttpError(404, 'Unknown cosmetic');
  if (def.slot !== slot) throw new HttpError(400, `${def.name} belongs in the ${def.slot} slot`);
  if (!c.flags[cosmeticFlag(def.id)]) throw new HttpError(409, `Unlock ${def.name} first`);

  const active = activeCosmeticIdsFromFlags(c.flags);
  if (active[slot] === def.id) {
    const flags: Record<string, boolean | number | string> = { ...c.flags, [slotKey]: 0 };
    await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
    return {
      message: `Removed ${def.name}.`,
      cosmetics: cosmeticsView({ ...c, flags }),
    };
  }

  const flags: Record<string, boolean | number | string> = { ...c.flags, [slotKey]: def.index };
  await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
  return {
    message: `Equipped ${def.name}!`,
    cosmetics: cosmeticsView({ ...c, flags }),
  };
}
