/**
 * Playable heroes: a fixed, original cast players pick from when they start. Each belongs to a class and
 * carries a fallback look (used for drawn figures until or unless the hero has painted art).
 */
import type { ClassId } from './classes.js';

export interface HeroDef {
  id: string;
  name: string;
  classId: ClassId;
  /** one line shown on the pick card */
  blurb: string;
  look: { skin: string; hair: string; outfit: string; hairStyle: 'short' | 'long' | 'spiky' | 'cap' };
}

export const HEROES: Record<string, HeroDef> = Object.fromEntries(([
  { id: 'kael', name: 'Kael', classId: 'vanguard', blurb: 'A silver-haired knight who never lets a friend take the first hit.', look: { skin: '#f1c39a', hair: '#e8e8f0', outfit: '#2b3a6a', hairStyle: 'spiky' } },
  { id: 'brynn', name: 'Brynn', classId: 'vanguard', blurb: 'A golden-armoured knight whose lion shield has never once broken.', look: { skin: '#f1c39a', hair: '#e8c050', outfit: '#3a5aa0', hairStyle: 'long' } },
  { id: 'lyra', name: 'Lyra', classId: 'mystic', blurb: 'A gentle healer whose crystal staff hums with tidelight.', look: { skin: '#f6d3b3', hair: '#3ab0b0', outfit: '#e8e0d0', hairStyle: 'long' } },
  { id: 'elio', name: 'Elio', classId: 'mystic', blurb: 'A starry-eyed young mage who reads the sky like a book.', look: { skin: '#f1c39a', hair: '#e0b050', outfit: '#3a3a8a', hairStyle: 'short' } },
  { id: 'rin', name: 'Rin', classId: 'striker', blurb: 'Quick, quiet and deadly with a violet-edged dagger.', look: { skin: '#b07a4f', hair: '#b090e0', outfit: '#6a4aa0', hairStyle: 'long' } },
  { id: 'jax', name: 'Jax', classId: 'striker', blurb: 'A red-haired swordsman who charges first and plans later.', look: { skin: '#d9a06e', hair: '#c83a1e', outfit: '#2a2420', hairStyle: 'spiky' } },
  { id: 'sora', name: 'Sora', classId: 'beastcaller', blurb: 'A forest archer whose leaf-bound bow sings to wild beasts.', look: { skin: '#f1c39a', hair: '#a0642e', outfit: '#2f6a3a', hairStyle: 'long' } },
  { id: 'mei', name: 'Mei', classId: 'beastcaller', blurb: 'A mint-haired ranger whose bond with creatures runs deep.', look: { skin: '#f6d3b3', hair: '#7ad0a8', outfit: '#c9923a', hairStyle: 'cap' } },
] satisfies HeroDef[]).map((h) => [h.id, h]));

export const HERO_IDS = Object.keys(HEROES);
