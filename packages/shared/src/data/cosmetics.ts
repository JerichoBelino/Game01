/**
 * Hero Cosmetics: unlockable flowing Cloaks, Weapon & Hero Glows (Auras), and Outfit Dyes.
 * Stored with zero DB migrations in `characters.flags`:
 *  - Ownership: `cos_<id>: true`
 *  - Active slot: `cos_cloak`, `cos_aura`, `cos_dye` (numeric index, 0 = none)
 */
export type CosmeticSlot = 'cloak' | 'aura' | 'dye';

export interface CosmeticDef {
  id: string;
  slot: CosmeticSlot;
  index: number;
  name: string;
  minLevel: number;
  costGold?: number;
  costGems?: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  blurb: string;
  primary: number;
  trim: number;
  glow?: number;
  style: string;
  tint?: number;
  cssFilter?: string;
}

export interface ActiveCosmeticIds {
  cloak: string | null;
  aura: string | null;
  dye: string | null;
}

export const COSMETIC_SLOTS: readonly CosmeticSlot[] = ['cloak', 'aura', 'dye'];

export const COSMETICS: Record<string, CosmeticDef> = {
  // ------------------------------------------------------------------ cloaks
  verdant_cloak: {
    id: 'verdant_cloak',
    slot: 'cloak',
    index: 1,
    name: "Wayfarer's Verdant Cloak",
    minLevel: 1,
    costGold: 250,
    rarity: 'uncommon',
    blurb: 'A forest-woven travelling cloak trimmed with sun-gold stitching.',
    primary: 0x246b44,
    trim: 0xe6bf67,
    glow: 0x7be09c,
    style: 'forest',
  },
  crimson_mantle: {
    id: 'crimson_mantle',
    slot: 'cloak',
    index: 2,
    name: 'Suncrest Royal Mantle',
    minLevel: 5,
    costGold: 900,
    rarity: 'rare',
    blurb: 'A sweeping scarlet mantle edged in gleaming bullion for bold tamers.',
    primary: 0xa61f2d,
    trim: 0xffd76a,
    glow: 0xff8a7a,
    style: 'royal',
  },
  stormweaver_cape: {
    id: 'stormweaver_cape',
    slot: 'cloak',
    index: 3,
    name: 'Stormweaver Gale Cape',
    minLevel: 15,
    costGold: 2200,
    rarity: 'epic',
    blurb: 'A high-altitude sapphire cape stitched with wind-lit silver thread.',
    primary: 0x224a9c,
    trim: 0x8ce8ff,
    glow: 0x70d8ff,
    style: 'storm',
  },
  starfall_shroud: {
    id: 'starfall_shroud',
    slot: 'cloak',
    index: 4,
    name: 'Starfall Astral Cloak',
    minLevel: 25,
    costGems: 50,
    rarity: 'legendary',
    blurb: 'A twilight violet cloak drifting with faint constellation sparks.',
    primary: 0x3b2178,
    trim: 0xffe48c,
    glow: 0xd4a6ff,
    style: 'astral',
  },

  // ------------------------------------------------------------------ weapon & hero glows
  sunbeam_glow: {
    id: 'sunbeam_glow',
    slot: 'aura',
    index: 1,
    name: 'Sunbeam Blade Spark',
    minLevel: 1,
    costGold: 350,
    rarity: 'uncommon',
    blurb: 'Warm golden motes and a sunlit ring circling your weapon and boots.',
    primary: 0xffd24a,
    trim: 0xfff3b8,
    glow: 0xffe074,
    style: 'sun',
  },
  emberflame_aura: {
    id: 'emberflame_aura',
    slot: 'aura',
    index: 2,
    name: 'Emberforge Flame Aura',
    minLevel: 8,
    costGold: 1200,
    rarity: 'rare',
    blurb: 'Crackling forge embers rising steadily around your hero in town.',
    primary: 0xff5e24,
    trim: 0xffcf5c,
    glow: 0xff8738,
    style: 'ember',
  },
  frostfire_aura: {
    id: 'frostfire_aura',
    slot: 'aura',
    index: 3,
    name: 'Glacier Spire Glow',
    minLevel: 16,
    costGold: 2500,
    rarity: 'epic',
    blurb: 'Crystalline frost orbs orbiting beside a shimmering cyan weapon gleam.',
    primary: 0x4ad8ff,
    trim: 0xe0fbff,
    glow: 0x7ae8ff,
    style: 'frost',
  },
  celestial_halo: {
    id: 'celestial_halo',
    slot: 'aura',
    index: 4,
    name: 'Aurelion Celestial Halo',
    minLevel: 25,
    costGems: 65,
    rarity: 'legendary',
    blurb: 'A radiant astral-gold halo and twinkling starlight circling your hero.',
    primary: 0xc078ff,
    trim: 0xffe680,
    glow: 0xe4b8ff,
    style: 'celestial',
  },

  // ------------------------------------------------------------------ outfit dyes
  gold_dye: {
    id: 'gold_dye',
    slot: 'dye',
    index: 1,
    name: 'Gilded Dawn Dye',
    minLevel: 1,
    costGold: 200,
    rarity: 'common',
    blurb: 'A luminous golden finish that warms up your armor and cloak.',
    primary: 0xf5cc62,
    trim: 0xfff0b5,
    tint: 0xfff0c8,
    style: 'dye',
    cssFilter: 'sepia(0.18) saturate(1.22) brightness(1.04)',
  },
  crimson_dye: {
    id: 'crimson_dye',
    slot: 'dye',
    index: 2,
    name: 'Scarlet Vanguard Dye',
    minLevel: 5,
    costGold: 600,
    rarity: 'uncommon',
    blurb: 'A bright rosy-crimson tint favored by Sunmeadow duelists.',
    primary: 0xd94848,
    trim: 0xffb3a8,
    tint: 0xffd8d2,
    style: 'dye',
    cssFilter: 'hue-rotate(-10deg) saturate(1.25)',
  },
  sapphire_dye: {
    id: 'sapphire_dye',
    slot: 'dye',
    index: 3,
    name: 'Tideborn Sapphire Dye',
    minLevel: 10,
    costGold: 1000,
    rarity: 'rare',
    blurb: 'A cool sea-glass tint inspired by Saltwind Coast harbors.',
    primary: 0x3b8ce0,
    trim: 0xa8e0ff,
    tint: 0xd4ecff,
    style: 'dye',
    cssFilter: 'hue-rotate(14deg) saturate(1.18)',
  },
  amethyst_dye: {
    id: 'amethyst_dye',
    slot: 'dye',
    index: 4,
    name: 'Starlight Amethyst Dye',
    minLevel: 18,
    costGold: 1800,
    rarity: 'epic',
    blurb: 'A shimmering lilac-violet tint steeped in Astral Sanctum dew.',
    primary: 0x9b5de5,
    trim: 0xe4c6ff,
    tint: 0xedd6ff,
    style: 'dye',
    cssFilter: 'hue-rotate(-28deg) saturate(1.2)',
  },
};

export const COSMETIC_LIST: CosmeticDef[] = Object.values(COSMETICS).sort((a, b) => {
  const s = COSMETIC_SLOTS.indexOf(a.slot) - COSMETIC_SLOTS.indexOf(b.slot);
  return s !== 0 ? s : a.index - b.index;
});

export const cosmeticFlag = (id: string) => `cos_${id}`;
export const cosmeticSlotKey = (slot: CosmeticSlot) => `cos_${slot}`;

export function ownedCosmeticsFromFlags(flags: Record<string, boolean | number | string>): CosmeticDef[] {
  return COSMETIC_LIST.filter((c) => !!flags[cosmeticFlag(c.id)]);
}

function activeForSlot(flags: Record<string, boolean | number | string>, slot: CosmeticSlot): CosmeticDef | null {
  const idx = Number(flags[cosmeticSlotKey(slot)] ?? 0);
  if (!idx) return null;
  const def = COSMETIC_LIST.find((x) => x.slot === slot && x.index === idx);
  return def && flags[cosmeticFlag(def.id)] ? def : null;
}

export function activeCosmeticsFromFlags(flags: Record<string, boolean | number | string>): {
  cloak: CosmeticDef | null;
  aura: CosmeticDef | null;
  dye: CosmeticDef | null;
} {
  return {
    cloak: activeForSlot(flags, 'cloak'),
    aura: activeForSlot(flags, 'aura'),
    dye: activeForSlot(flags, 'dye'),
  };
}

export function activeCosmeticIdsFromFlags(flags: Record<string, boolean | number | string>): ActiveCosmeticIds {
  const a = activeCosmeticsFromFlags(flags);
  return {
    cloak: a.cloak?.id ?? null,
    aura: a.aura?.id ?? null,
    dye: a.dye?.id ?? null,
  };
}
