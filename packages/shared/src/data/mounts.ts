/**
 * Tamable Mounts: faster travel across Wildbond's 3x expanded regions.
 * Players unlock mounts permanently in character flags (`mount_<id>: true`) and track
 * their active ride with `mount_on: <index>` (0 = on foot). Mounts automatically dismount indoors.
 */
export interface MountDef {
  id: string;
  index: number;
  name: string;
  speciesId: string;
  minLevel: number;
  speedMult: number;
  costGold?: number;
  costGems?: number;
  blurb: string;
}

export const MOUNTS: Record<string, MountDef> = {
  grovestag_mount: {
    id: 'grovestag_mount',
    index: 1,
    name: 'Meadow Grovestag',
    speciesId: 'grovestag',
    minLevel: 1,
    speedMult: 1.35,
    costGold: 500,
    blurb: 'A gentle woodland stag that glides swiftly down dirt roads and meadow paths.',
  },
  kelpmare_mount: {
    id: 'kelpmare_mount',
    index: 2,
    name: 'Tide Kelpmare',
    speciesId: 'kelpmare',
    minLevel: 10,
    speedMult: 1.4,
    costGold: 1500,
    blurb: 'A nimble coastal steed bred along Saltwind shores. Keeps a brisk, effortless stride.',
  },
  cloudhart_mount: {
    id: 'cloudhart_mount',
    index: 3,
    name: 'Gale Cloudhart',
    speciesId: 'cloudhart',
    minLevel: 20,
    speedMult: 1.45,
    costGold: 3500,
    blurb: 'A wind-blessed highland hart that skims across cliffs and frontier trails.',
  },
  aurelion_mount: {
    id: 'aurelion_mount',
    index: 4,
    name: 'Radiant Aurelion',
    speciesId: 'aurelion',
    minLevel: 30,
    speedMult: 1.5,
    costGems: 80,
    blurb: 'A legendary golden-maned guardian carrying tamers at blazing speed across every realm.',
  },
};

export const MOUNT_LIST: MountDef[] = Object.values(MOUNTS).sort((a, b) => a.index - b.index);

export const mountFlag = (id: string) => `mount_${id}`;

export function ownedMountsFromFlags(flags: Record<string, boolean | number | string>): MountDef[] {
  return MOUNT_LIST.filter((m) => !!flags[mountFlag(m.id)]);
}

/** Returns the active mount if owned and not indoors (`tavern_hall`), otherwise null. */
export function activeMountFromFlags(flags: Record<string, boolean | number | string>, mapId?: string): MountDef | null {
  if (mapId === 'tavern_hall') return null;
  const idx = Number(flags.mount_on ?? 0);
  if (!idx) return null;
  const m = MOUNT_LIST.find((x) => x.index === idx);
  return m && flags[mountFlag(m.id)] ? m : null;
}
