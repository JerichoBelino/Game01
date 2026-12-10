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
  { id: 'kael', name: 'Kael', classId: 'vanguard', blurb: 'A silver-haired swordsman whose sun blade burns brightest for his friends.', look: { skin: '#f1c39a', hair: '#e8e8f0', outfit: '#b0302a', hairStyle: 'spiky' } },
  { id: 'brynn', name: 'Brynn', classId: 'vanguard', blurb: 'A phoenix valkyrie whose winged shield rises again after every blow.', look: { skin: '#f6d3b3', hair: '#c8284a', outfit: '#ece4d4', hairStyle: 'long' } },
  { id: 'lyra', name: 'Lyra', classId: 'mystic', blurb: 'A tide priestess who heals with ribbons of living water.', look: { skin: '#f6d3b3', hair: '#1f6a6a', outfit: '#1e2f6a', hairStyle: 'long' } },
  { id: 'elio', name: 'Elio', classId: 'mystic', blurb: 'An elf druid whose budding staff mends what the wild breaks.', look: { skin: '#f6d3b3', hair: '#d8d4b8', outfit: '#4a7a3a', hairStyle: 'short' } },
  { id: 'rin', name: 'Rin', classId: 'striker', blurb: 'A silent ninja with twin violet daggers and a scarf like a flame.', look: { skin: '#f1c39a', hair: '#2a1e3a', outfit: '#2a2a36', hairStyle: 'spiky' } },
  { id: 'jax', name: 'Jax', classId: 'striker', blurb: 'A brawler whose bandaged fists crackle with lightning.', look: { skin: '#d9a06e', hair: '#1a1a22', outfit: '#2a4a8a', hairStyle: 'spiky' } },
  { id: 'sora', name: 'Sora', classId: 'beastcaller', blurb: 'A star-armoured lancer who calls beasts down from the night sky.', look: { skin: '#f6d3b3', hair: '#2a2a5a', outfit: '#2a2238', hairStyle: 'long' } },
  { id: 'mei', name: 'Mei', classId: 'beastcaller', blurb: 'A cheerful tinkerer whose crystal blaster charms even wild creatures.', look: { skin: '#f6d3b3', hair: '#d8502a', outfit: '#7a4a2a', hairStyle: 'cap' } },
] satisfies HeroDef[]).map((h) => [h.id, h]));

export const HERO_IDS = Object.keys(HEROES);
