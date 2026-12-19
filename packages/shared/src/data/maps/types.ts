/**
 * Shared map types and helpers. Each map file documents its own tile legend.
 */
export interface EncounterZone {
  id: string;
  name: string;
  minLevel: number;
  maxLevel: number;
  /** 0..1 chance per step */
  rate: number;
  maxGroup: number;
  table: [string, number][];
}

export interface NpcDef {
  id: string;
  char: string;
  name: string;
  role: 'evolution' | 'elder' | 'quartermaster' | 'boss' | 'villager' | 'smith' | 'dungeon';
  bossId?: string;
  /** dungeon gate (see DUNGEONS) */
  dungeonId?: string;
  /** what a villager says when there is no quest business */
  lines?: string[];
  /** shop id (see SHOPS) this NPC runs */
  shop?: string;
}

export type MapTheme = 'meadow' | 'coast' | 'highland' | 'volcanic' | 'sanctum' | 'tavern';

import type { Dir } from '../../pathfinding.js';

export interface Warp {
  map: string;
  x: number;
  y: number;
  facing: Dir;
  minLevel?: number;
  label?: string;
}

export interface MapDef {
  id: string;
  name: string;
  desc?: string;
  minLevel?: number;
  tiles: string[];
  width: number;
  height: number;
  spawn: { x: number; y: number };
  solid: string;
  zones: Record<string, EncounterZone>;
  npcs: NpcDef[];
  signs: Record<string, string[]>;
  areas: { name: string; x0: number; y0: number; x1: number; y1: number }[];
  warps: Record<string, Warp>;
  /** waystone tile ('O') name, for fast travel */
  waystone?: { x: number; y: number; name: string };
  /** a marked square where two tamers standing inside can challenge each other to a duel */
  duel?: DuelGrounds;
  theme: MapTheme;
}

export function tileAt(map: MapDef, x: number, y: number): string {
  return map.tiles[y]?.[x] ?? 'T';
}
export function isSolid(map: MapDef, x: number, y: number): boolean {
  return map.solid.includes(tileAt(map, x, y));
}
export function areaName(map: MapDef, x: number, y: number): string {
  for (const a of map.areas) if (x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1) return a.name;
  return map.name;
}
export function findChar(map: MapDef, ch: string): { x: number; y: number } | null {
  for (let y = 0; y < map.height; y++) {
    const x = map.tiles[y].indexOf(ch);
    if (x >= 0) return { x, y };
  }
  return null;
}

export interface DuelGrounds { name: string; x0: number; y0: number; x1: number; y1: number }

/** True when the tile lies inside the map's duel grounds. */
export function inDuelGrounds(m: { duel?: DuelGrounds }, x: number, y: number) {
  const d = m.duel;
  return !!d && x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1;
}
