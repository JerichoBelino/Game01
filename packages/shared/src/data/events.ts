/**
 * World events: a weekly rotation everyone shares (by UTC weekday), plus any custom events stored in the database.
 * Multipliers stack by multiplying.
 */
export type EventKind = 'xp' | 'gold' | 'drops' | 'rare';
export interface WorldEvent { id: string; name: string; desc: string; kind: EventKind; mult: number; startsAt: string; endsAt: string; mapId?: string }
export interface EventMods { xp: number; gold: number; drops: number; rare: number }

const ROTATION: Record<number, Omit<WorldEvent, 'startsAt' | 'endsAt' | 'id'>> = {
  1: { name: 'Bright Day', desc: 'Everyone earns 1.5× battle experience.', kind: 'xp', mult: 1.5 },
  2: { name: 'Gilded Tide', desc: 'Battles pay 1.5× gold.', kind: 'gold', mult: 1.5 },
  3: { name: 'Forge Fair', desc: 'Crafting materials drop twice as often.', kind: 'drops', mult: 2 },
  4: { name: 'Bright Day', desc: 'Everyone earns 1.5× battle experience.', kind: 'xp', mult: 1.5 },
  5: { name: 'Gilded Tide', desc: 'Battles pay 1.5× gold.', kind: 'gold', mult: 1.5 },
  6: { name: 'Forge Fair', desc: 'Crafting materials drop twice as often.', kind: 'drops', mult: 2 },
  0: { name: 'Wanderer\'s Sunday', desc: 'Rare creatures appear three times as often in the wild.', kind: 'rare', mult: 3 },
};

/** The rotation event for the UTC day containing `now`. */
export function scheduledEvents(now: Date): WorldEvent[] {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const end = new Date(start.getTime() + 864e5);
  const e = ROTATION[start.getUTCDay()];
  return [{ ...e, id: `rot-${start.toISOString().slice(0, 10)}`, startsAt: start.toISOString(), endsAt: end.toISOString() }];
}

export function eventMods(events: WorldEvent[], mapId?: string): EventMods {
  const m: EventMods = { xp: 1, gold: 1, drops: 1, rare: 1 };
  for (const e of events) if (!e.mapId || e.mapId === mapId) m[e.kind] *= e.mult;
  return m;
}
