/**
 * Tamable Mounts server logic: unlock mounts with Gold or Gems and toggle riding on/off.
 * Persists ownership in `characters.flags['mount_<id>']` and active mount index in `characters.flags.mount_on`.
 */
import { eq } from 'drizzle-orm';
import { activeMountFromFlags, MOUNT_LIST, mountFlag, MOUNTS, ownedMountsFromFlags } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import type { CharacterRow } from '../characters/service.js';
import { changeCurrency } from '../economy/service.js';

export function mountsView(c: CharacterRow) {
  const active = activeMountFromFlags(c.flags, c.mapId);
  return {
    activeId: active?.id ?? null,
    speedMult: active?.speedMult ?? 1,
    mounts: MOUNT_LIST.map((m) => ({
      id: m.id,
      name: m.name,
      speciesId: m.speciesId,
      minLevel: m.minLevel,
      speedMult: m.speedMult,
      costGold: m.costGold ?? null,
      costGems: m.costGems ?? null,
      blurb: m.blurb,
      owned: !!c.flags[mountFlag(m.id)],
      active: active?.id === m.id,
      locked: c.level < m.minLevel,
    })),
  };
}

export async function unlockMount(tx: Tx, c: CharacterRow, mountId: string) {
  const def = MOUNTS[mountId];
  if (!def) throw new HttpError(404, 'Unknown mount');
  if (c.flags[mountFlag(def.id)]) throw new HttpError(409, `You already own ${def.name}`);
  if (c.level < def.minLevel) throw new HttpError(409, `Reach level ${def.minLevel} to unlock ${def.name}`);

  const ref = { kind: 'mount_unlock', refType: 'mount', refId: def.id };
  if (def.costGold) await changeCurrency(tx, c.id, 'gold', -def.costGold, ref);
  else if (def.costGems) await changeCurrency(tx, c.id, 'gems', -def.costGems, ref);

  const indoors = c.mapId === 'tavern_hall';
  const flags: Record<string, boolean | number> = {
    ...c.flags,
    [mountFlag(def.id)]: true,
    ...(indoors ? {} : { mount_on: def.index }),
  };
  await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
  const updated = { ...c, flags };
  return {
    message: indoors
      ? `Unlocked ${def.name}! Step outside the Tavern to ride (+${Math.round((def.speedMult - 1) * 100)}% speed).`
      : `Unlocked and mounted ${def.name} (+${Math.round((def.speedMult - 1) * 100)}% speed)!`,
    mounts: mountsView(updated),
  };
}

export async function toggleMount(tx: Tx, c: CharacterRow, mountId?: string | null) {
  const current = activeMountFromFlags(c.flags, c.mapId);
  if (mountId === null) {
    const flags = { ...c.flags, mount_on: 0 };
    await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
    return { message: current ? `Dismounted ${current.name}.` : 'You are on foot.', mounts: mountsView({ ...c, flags }) };
  }

  if (mountId !== undefined) {
    const def = MOUNTS[mountId];
    if (!def) throw new HttpError(404, 'Unknown mount');
    if (!c.flags[mountFlag(def.id)]) throw new HttpError(409, `Unlock ${def.name} first`);
    if (current?.id === def.id) {
      const flags = { ...c.flags, mount_on: 0 };
      await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
      return { message: `Dismounted ${def.name}.`, mounts: mountsView({ ...c, flags }) };
    }
    if (c.mapId === 'tavern_hall') throw new HttpError(409, 'Dismount indoors - mounts can only be ridden outside the Tavern');
    const flags = { ...c.flags, mount_on: def.index };
    await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
    return { message: `Mounted ${def.name} (+${Math.round((def.speedMult - 1) * 100)}% speed)!`, mounts: mountsView({ ...c, flags }) };
  }

  // Quick toggle: dismount if riding, otherwise ride fastest owned mount
  if (current) {
    const flags = { ...c.flags, mount_on: 0 };
    await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
    return { message: `Dismounted ${current.name}.`, mounts: mountsView({ ...c, flags }) };
  }
  const owned = ownedMountsFromFlags(c.flags);
  if (!owned.length) throw new HttpError(409, 'Unlock a mount at the Stable first');
  if (c.mapId === 'tavern_hall') throw new HttpError(409, 'Dismount indoors - mounts can only be ridden outside the Tavern');
  const best = [...owned].sort((a, b) => b.speedMult - a.speedMult)[0];
  const flags = { ...c.flags, mount_on: best.index };
  await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
  return { message: `Mounted ${best.name} (+${Math.round((best.speedMult - 1) * 100)}% speed)!`, mounts: mountsView({ ...c, flags }) };
}
