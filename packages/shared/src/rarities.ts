export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical'] as const;
export type Rarity = (typeof RARITIES)[number];

export const RARITY_INFO: Record<
  Rarity,
  { name: string; color: string; statMult: number; maxLevel: number; skillSlots: number; captureMod: number; goldBonus: number }
> = {
  common: { name: 'Common', color: '#9aa39a', statMult: 1, maxLevel: 40, skillSlots: 3, captureMod: 1, goldBonus: 0 },
  uncommon: { name: 'Uncommon', color: '#4fb35a', statMult: 1.08, maxLevel: 45, skillSlots: 3, captureMod: 0.8, goldBonus: 5 },
  rare: { name: 'Rare', color: '#3a8de0', statMult: 1.16, maxLevel: 50, skillSlots: 4, captureMod: 0.55, goldBonus: 15 },
  epic: { name: 'Epic', color: '#a45ad8', statMult: 1.26, maxLevel: 55, skillSlots: 4, captureMod: 0.35, goldBonus: 30 },
  legendary: { name: 'Legendary', color: '#f0a020', statMult: 1.38, maxLevel: 60, skillSlots: 4, captureMod: 0.15, goldBonus: 80 },
  mythical: { name: 'Mythical', color: '#e0457a', statMult: 1.5, maxLevel: 60, skillSlots: 4, captureMod: 0.05, goldBonus: 150 },
};
