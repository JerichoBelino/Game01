import { SUNMEADOW } from './sunmeadow.js';
import { SALTWIND } from './saltwind.js';
import { CINDER_CRAGS } from './cinderCrags.js';
import { STORMSPIRE } from './stormSpire.js';
import { ASTRAL_SANCTUM } from './astralSanctum.js';
import { TAVERN_HALL } from './tavernHall.js';
import type { MapDef } from './types.js';

export * from './types.js';
export { SUNMEADOW, SALTWIND, CINDER_CRAGS, STORMSPIRE, ASTRAL_SANCTUM, TAVERN_HALL };

export const MAPS: Record<string, MapDef> = {
  sunmeadow: SUNMEADOW,
  saltwind: SALTWIND,
  cinder_crags: CINDER_CRAGS,
  storm_spire: STORMSPIRE,
  astral_sanctum: ASTRAL_SANCTUM,
  tavern_hall: TAVERN_HALL,
};

export function getMap(id: string): MapDef {
  const m = MAPS[id];
  if (!m) throw new Error(`Unknown map ${id}`);
  return m;
}
