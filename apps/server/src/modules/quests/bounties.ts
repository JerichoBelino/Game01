/**
 * Daily Bounty Noticeboard: 3 rotating UTC daily bounties tracked in `characters.flags` (plain ASCII keys).
 * Winning wild/dungeon/tower battles and bonding creatures automatically advance today's bounties.
 */
import { eq, sql } from 'drizzle-orm';
import { applyXp, bountyDay, dailyBountiesFor, getSpecies, ITEMS, MAX_CHAR_LEVEL, type BountyDef } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { healCharacter, type CharacterRow } from '../characters/service.js';
import { addItem, changeCurrency } from '../economy/service.js';

export interface BountySlotView extends BountyDef {
  have: number;
  claimed: boolean;
  ready: boolean;
}

export interface BountyBoardView {
  day: string;
  bounties: [BountySlotView, BountySlotView, BountySlotView];
}

function normalizedFlags(flags: CharacterRow['flags'], day: string): Record<string, number | boolean | string> {
  if (flags.bday === day) return { ...flags };
  return {
    ...flags,
    bday: day,
    bp0: 0, bp1: 0, bp2: 0,
    bc0: false, bc1: false, bc2: false,
  };
}

export function bountyView(c: CharacterRow, now = Date.now()): BountyBoardView {
  const day = bountyDay(now);
  const defs = dailyBountiesFor(day, c.level);
  const f = normalizedFlags(c.flags, day);
  const slots = defs.map((d, i) => {
    const have = Math.min(d.need, Number(f[`bp${i}`] ?? 0));
    const claimed = Boolean(f[`bc${i}`]);
    return { ...d, have, claimed, ready: !claimed && have >= d.need };
  }) as [BountySlotView, BountySlotView, BountySlotView];
  return { day, bounties: slots };
}

/** Advances today's 3 daily bounties after a victorious battle. Returns short lines for newly completed bounties. */
export async function recordBattleBounties(
  tx: Tx,
  c: CharacterRow,
  ev: { kind: string; defeatedSpecies: string[]; caughtCount: number; clearedStageOrFloor: boolean },
  now = Date.now(),
): Promise<string[]> {
  const day = bountyDay(now);
  const defs = dailyBountiesFor(day, c.level);
  const next = normalizedFlags(c.flags, day);
  let changed = c.flags.bday !== day;
  const readyLines: string[] = [];

  for (let i = 0; i < defs.length; i++) {
    const d = defs[i];
    if (next[`bc${i}`]) continue;
    const before = Math.min(d.need, Number(next[`bp${i}`] ?? 0));
    if (before >= d.need) continue;
    let add = 0;
    if (d.kind === 'element_hunt' && d.elements) {
      add = ev.defeatedSpecies.filter((sp) => d.elements!.includes(getSpecies(sp).element)).length;
    } else if (d.kind === 'capture') {
      add = ev.caughtCount;
    } else if (d.kind === 'battle_wins') {
      if (ev.kind === 'wild' || ev.kind === 'dungeon') add = 1;
    } else if (d.kind === 'expedition') {
      if (ev.clearedStageOrFloor) add = 1;
    }
    if (add > 0) {
      const after = Math.min(d.need, before + add);
      next[`bp${i}`] = after;
      changed = true;
      if (after >= d.need) readyLines.push(`Bounty complete: ${d.title}! Claim your reward on the Noticeboard.`);
    }
  }

  if (changed) {
    c.flags = next;
    await tx.update(characters).set({ flags: next, updatedAt: sql`now()` }).where(eq(characters.id, c.id));
  }
  return readyLines;
}

export async function claimBounty(tx: Tx, c: CharacterRow, index: number, now = Date.now()): Promise<{ message: string; board: BountyBoardView }> {
  if (!Number.isInteger(index) || index < 0 || index > 2) throw new HttpError(400, 'Unknown bounty slot');
  const day = bountyDay(now);
  const defs = dailyBountiesFor(day, c.level);
  const def = defs[index];
  const flags = normalizedFlags(c.flags, day);
  if (flags[`bc${index}`]) throw new HttpError(409, 'You already claimed that bounty today');
  const have = Number(flags[`bp${index}`] ?? 0);
  if (have < def.need) throw new HttpError(409, `Finish ${def.title} (${have}/${def.need}) before claiming`);

  flags[`bc${index}`] = true;
  const cx = applyXp(c.level, c.xp, def.rewards.xp, MAX_CHAR_LEVEL);
  await tx.update(characters).set({ level: cx.level, xp: cx.xp, flags, updatedAt: sql`now()` }).where(eq(characters.id, c.id));
  c.level = cx.level;
  c.xp = cx.xp;
  c.flags = flags;
  if (cx.gained) await healCharacter(tx, c);

  const ref = { kind: 'bounty_reward', refType: 'bounty', refId: `${day}:${def.id}` };
  if (def.rewards.gold) await changeCurrency(tx, c.id, 'gold', def.rewards.gold, ref);
  if (def.rewards.gems) await changeCurrency(tx, c.id, 'gems', def.rewards.gems, ref);
  for (const [itemId, qty] of def.rewards.items) await addItem(tx, c.id, itemId, qty, ref);

  const itemText = def.rewards.items.map(([id, n]) => `${n}x ${ITEMS[id]?.name ?? id}`).join(', ');
  const msg = `Bounty claimed: ${def.title}! +${def.rewards.xp} XP, +${def.rewards.gold} gold, +${def.rewards.gems} gems${itemText ? `, ${itemText}` : ''}.`;
  return { message: msg, board: bountyView(c, now) };
}
