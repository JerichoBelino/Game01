import { eq, sql } from 'drizzle-orm';
import {
  arrangeFormation, formationBonus, formationCells, formationUpgradeCost, normalizeFormation, petSlots,
  FORMATIONS, FORMATION_MAX_LEVEL, type FormationSave,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { changeCurrency } from '../economy/service.js';
import { teamOf } from '../creatures/service.js';
import type { CharacterRow } from '../characters/service.js';

const save = (tx: Tx, c: CharacterRow, f: FormationSave) =>
  tx.update(characters).set({ formation: f, updatedAt: sql`now()` }).where(eq(characters.id, c.id));

/** Everything the Formation panel shows: every formation, its level and bonuses, and who stands where right now. */
export async function formationView(tx: Tx, c: CharacterRow) {
  const f = normalizeFormation(c.formation);
  const team = await teamOf(tx, c.id);
  const arranged = arrangeFormation(f, c.level, team);
  return {
    active: f.active,
    formations: Object.values(FORMATIONS).map((d) => {
      const level = f.levels[d.id] ?? 0;
      return {
        id: d.id, name: d.name, minLevel: d.minLevel, grades: d.grades, blurb: d.blurb, cells: formationCells(d.id),
        level, learned: level > 0, slots: petSlots(Math.max(1, level)),
        bonus: formationBonus(d.id, Math.max(1, level)),
        next: level > 0 && level < FORMATION_MAX_LEVEL ? { cost: formationUpgradeCost(level), bonus: formationBonus(d.id, level + 1), slots: petSlots(level + 1) } : null,
        learnCost: level === 0 ? formationUpgradeCost(1) : null,
      };
    }),
    // the live line-up for the active formation, after skipping fainted or too-strong pets
    lineup: { charCell: arranged.charCell, pets: arranged.pets, bench: arranged.bench, tooStrong: arranged.tooStrong },
    place: f.place,
  };
}

export async function setActiveFormation(tx: Tx, c: CharacterRow, id: string) {
  const f = normalizeFormation(c.formation);
  if (!FORMATIONS[id]) throw new HttpError(404, 'Unknown formation');
  if (!f.levels[id]) throw new HttpError(409, 'You have not learned that formation yet');
  await save(tx, c, { ...f, active: id });
  return `${FORMATIONS[id].name} formation is now in use.`;
}

/** Learns a formation (level 0 → 1) or upgrades it, paying gold. */
export async function upgradeFormation(tx: Tx, c: CharacterRow, id: string) {
  const f = normalizeFormation(c.formation);
  const d = FORMATIONS[id];
  if (!d) throw new HttpError(404, 'Unknown formation');
  if (c.level < d.minLevel) throw new HttpError(409, `${d.name} needs character level ${d.minLevel}`);
  const lv = f.levels[id] ?? 0;
  if (lv >= FORMATION_MAX_LEVEL) throw new HttpError(409, `${d.name} is already at max level`);
  const cost = formationUpgradeCost(Math.max(1, lv));
  await changeCurrency(tx, c.id, 'gold', -cost, { kind: lv ? 'formation_upgrade' : 'formation_learn', refType: 'formation', refId: c.id });
  await save(tx, c, { ...f, levels: { ...f.levels, [id]: lv + 1 }, active: lv ? f.active : id });
  return lv ? `${d.name} rose to level ${lv + 1}!` : `You learned the ${d.name} formation!`;
}

/**
 * Saves where the tamer and pets stand in one formation. `cells` maps a cell to 'c' (the tamer) or a team pet's id.
 * The tamer must be placed; pets must be on the team, not too strong, and within the pet slot count.
 */
export async function placeFormation(tx: Tx, c: CharacterRow, id: string, cells: Record<string, string>) {
  const f = normalizeFormation(c.formation);
  const d = FORMATIONS[id];
  if (!d) throw new HttpError(404, 'Unknown formation');
  const lv = f.levels[id];
  if (!lv) throw new HttpError(409, 'You have not learned that formation yet');
  const open = new Set(formationCells(id));
  const team = await teamOf(tx, c.id);
  const seen = new Set<string>();
  let pets = 0;
  for (const [cell, who] of Object.entries(cells)) {
    if (!open.has(Number(cell))) throw new HttpError(400, 'That spot is not part of the formation');
    if (seen.has(who)) throw new HttpError(400, 'Someone is placed twice');
    seen.add(who);
    if (who === 'c') continue;
    const p = team.find((t) => t.id === who);
    if (!p) throw new HttpError(400, 'Only pets on your team can be placed');
    if (p.level > c.level + 5) throw new HttpError(409, 'A pet more than 5 levels above you cannot join the battle');
    pets++;
  }
  if (!seen.has('c')) throw new HttpError(400, 'Place yourself in the formation too');
  if (pets > petSlots(lv)) throw new HttpError(409, `This formation holds ${petSlots(lv)} pets at its level`);
  await save(tx, c, { ...f, place: { ...f.place, [id]: cells } });
  return 'Formation saved.';
}
