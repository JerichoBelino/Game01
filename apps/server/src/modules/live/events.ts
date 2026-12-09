import { and, gt, lte } from 'drizzle-orm';
import { eventMods, scheduledEvents, type EventKind, type WorldEvent } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { events } from '../../db/schema.js';

const KINDS: EventKind[] = ['xp', 'gold', 'drops', 'rare'];
let cache: { at: number; list: WorldEvent[] } | null = null;

/** The rotation event plus custom events from the database, cached for a minute. */
export async function activeEvents(tx: Tx, now = new Date()): Promise<WorldEvent[]> {
  if (cache && now.getTime() - cache.at < 60_000) return cache.list;
  const rows = await tx.select().from(events).where(and(lte(events.startsAt, now), gt(events.endsAt, now)));
  const custom = rows.filter((r) => KINDS.includes(r.kind as EventKind)).map((r) => {
    const cfg = r.config as { mult?: number; desc?: string; mapId?: string };
    return { id: r.id, name: r.name, desc: cfg.desc ?? '', kind: r.kind as EventKind, mult: Math.min(5, Math.max(1, Number(cfg.mult) || 1.5)), startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString(), mapId: cfg.mapId };
  });
  const list = [...scheduledEvents(now), ...custom];
  cache = { at: now.getTime(), list };
  return list;
}
export function clearEventCache() { cache = null; }

export async function modsFor(tx: Tx, mapId: string) {
  return eventMods(await activeEvents(tx), mapId);
}
