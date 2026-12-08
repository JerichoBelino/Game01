export const ELEMENTS = ['fire', 'water', 'earth', 'wind', 'lightning', 'light', 'dark', 'nature'] as const;
export type Element = (typeof ELEMENTS)[number];
export type SkillElement = Element | 'neutral';

export const ELEMENT_INFO: Record<SkillElement, { name: string; color: string }> = {
  fire: { name: 'Fire', color: '#e8562e' },
  water: { name: 'Water', color: '#2f84d4' },
  earth: { name: 'Earth', color: '#8a6a3c' },
  wind: { name: 'Wind', color: '#3fae9a' },
  lightning: { name: 'Lightning', color: '#c99a0c' },
  light: { name: 'Light', color: '#d4a72c' },
  dark: { name: 'Dark', color: '#5b4a7a' },
  nature: { name: 'Nature', color: '#3f9c3c' },
  neutral: { name: 'Neutral', color: '#6f7a72' },
};

/** Attacker element -> defender elements it is strong against. */
export const STRONG_AGAINST: Record<Element, Element[]> = {
  fire: ['nature'],
  nature: ['water'],
  water: ['fire'],
  earth: ['lightning'],
  lightning: ['water'],
  wind: ['nature', 'earth'],
  light: ['dark'],
  dark: ['light'],
};

export const STRONG_MULT = 1.5;
export const WEAK_MULT = 0.67;

export function elementMultiplier(attack: SkillElement, defend: SkillElement): number {
  if (attack === 'neutral' || defend === 'neutral') return 1;
  if (STRONG_AGAINST[attack].includes(defend)) return STRONG_MULT;
  if (STRONG_AGAINST[defend].includes(attack)) return WEAK_MULT;
  return 1;
}
