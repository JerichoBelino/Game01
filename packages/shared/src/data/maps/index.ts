import { SUNMEADOW } from './sunmeadow.js';
import { SALTWIND } from './saltwind.js';
import type { MapDef } from './types.js';

export * from './types.js';
export { SUNMEADOW, SALTWIND };

export const MAPS: Record<string, MapDef> = { sunmeadow: SUNMEADOW, saltwind: SALTWIND };

export function getMap(id: string): MapDef {
  const m = MAPS[id];
  if (!m) throw new Error(`Unknown map ${id}`);
  return m;
}
