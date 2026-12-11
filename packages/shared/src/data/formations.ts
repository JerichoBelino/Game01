import type { Fighter } from '../combat/types.js';

/**
 * Formations: a 3×3 battle grid. Columns run back (0) → middle (1) → front (2), rows top (0) → bottom (2);
 * a cell is row * 3 + col. Each formation opens five cells: one for the tamer and the rest for pets.
 * Pick a formation, place your character and pets in its cells, and upgrade it with gold for bigger bonuses.
 */
export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';
export type FormationStat = 'offense' | 'defense' | 'speed' | 'crit' | 'vitality';
export const FORMATION_STATS: FormationStat[] = ['offense', 'defense', 'speed', 'crit', 'vitality'];
export const FORMATION_STAT_NAMES: Record<FormationStat, string> = { offense: 'Offense', defense: 'Defense', speed: 'Speed', crit: 'Crit', vitality: 'Vitality' };

export interface Formation {
  id: string;
  name: string;
  /** character level needed to learn it */
  minLevel: number;
  /** three strings (rows), each three chars back→front; X = open cell */
  shape: [string, string, string];
  grades: Record<FormationStat, Grade>;
  blurb: string;
}

export const FORMATION_MAX_LEVEL = 10;
/** Pets above the tamer's level by more than this cannot fight. */
export const FORMATION_LEVEL_GAP = 5;

export const FORMATIONS: Record<string, Formation> = {
  cross: {
    id: 'cross', name: 'Cross', minLevel: 1, shape: ['.X.', 'XXX', '.X.'],
    grades: { offense: 'B', defense: 'B', speed: 'B', crit: 'B', vitality: 'B' },
    blurb: 'A steady all-rounder. Nothing great, nothing weak.',
  },
  wall: {
    id: 'wall', name: 'Wall', minLevel: 5, shape: ['.XX', '..X', '.XX'],
    grades: { offense: 'C', defense: 'S', speed: 'D', crit: 'C', vitality: 'A' },
    blurb: 'Shoulder to shoulder at the front. Hard to break, slow to strike.',
  },
  triangle: {
    id: 'triangle', name: 'Triangle', minLevel: 10, shape: ['X..', 'XXX', 'X..'],
    grades: { offense: 'C', defense: 'C', speed: 'B', crit: 'S', vitality: 'D' },
    blurb: 'A sharp point aimed at the weak spot. Crits land far more often.',
  },
  assault: {
    id: 'assault', name: 'Assault', minLevel: 15, shape: ['..X', 'XXX', '..X'],
    grades: { offense: 'S', defense: 'D', speed: 'C', crit: 'A', vitality: 'D' },
    blurb: 'Everyone charges. Hits hard, but leaves little cover.',
  },
  oblique: {
    id: 'oblique', name: 'Oblique', minLevel: 20, shape: ['XX.', '.X.', '.XX'],
    grades: { offense: 'B', defense: 'D', speed: 'S', crit: 'B', vitality: 'C' },
    blurb: 'A slanted line that slips around the enemy and acts first.',
  },
  crescent: {
    id: 'crescent', name: 'Crescent', minLevel: 25, shape: ['XX.', '..X', 'XX.'],
    grades: { offense: 'C', defense: 'A', speed: 'C', crit: 'D', vitality: 'S' },
    blurb: 'A moon-shaped guard. Everyone starts the fight behind a thick shield.',
  },
};
export const FORMATION_IDS = Object.keys(FORMATIONS);

export function formationCells(id: string): number[] {
  const f = FORMATIONS[id];
  if (!f) return [];
  const out: number[] = [];
  f.shape.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'X') out.push(r * 3 + c); }));
  return out;
}
export const cellCol = (cell: number) => cell % 3;
export const cellRow = (cell: number) => Math.floor(cell / 3);

/** Pets a formation fields at its level: 1 at Lv 1, 2 at Lv 2, 3 at Lv 3–4, and all 4 from Lv 5. */
export const petSlots = (level: number) => (level >= 5 ? 4 : Math.max(1, Math.min(3, level)));

const GRADE_PCT: Record<Grade, number> = { S: 6, A: 5, B: 4, C: 3, D: 2 };
/** Bonus per stat at a formation level: percent for offense/defense/speed/vitality, flat points for crit. */
export function formationBonus(id: string, level: number): Record<FormationStat, number> {
  const f = FORMATIONS[id];
  const lv = Math.max(1, Math.min(FORMATION_MAX_LEVEL, level));
  const scale = 1 + (lv - 1) * 0.25;
  const out = {} as Record<FormationStat, number>;
  for (const s of FORMATION_STATS) {
    const base = f ? GRADE_PCT[f.grades[s]] * scale : 0;
    out[s] = Math.round((s === 'crit' ? base / 2 : base) * 10) / 10;
  }
  return out;
}

/** Gold to go from `level` to `level + 1`. */
export const formationUpgradeCost = (level: number) => 300 * level * level;

/** Saved on the character. `place[formationId][cell] = 'c' (tamer) | creature instance id`. */
export interface FormationSave {
  active: string;
  levels: Record<string, number>;
  place: Record<string, Record<string, string>>;
}
export const DEFAULT_FORMATION: FormationSave = { active: 'cross', levels: { cross: 1 }, place: {} };

export function normalizeFormation(raw: unknown): FormationSave {
  const r = (raw ?? {}) as Partial<FormationSave>;
  const levels: Record<string, number> = { cross: 1, ...(r.levels ?? {}) };
  const active = r.active && FORMATIONS[r.active] && levels[r.active] ? r.active : 'cross';
  return { active, levels, place: r.place ?? {} };
}

export interface TeamPet { id: string; level: number; hp: number }

/**
 * Who fights where. Placed pets go first (if healthy and not too strong for the tamer), then empty
 * pet cells fill from the rest of the team in team order. The rest stay home: `bench` lists them, but they
 * do not join the battle.
 */
export function arrangeFormation(save: FormationSave, charLevel: number, team: TeamPet[]) {
  const id = save.active;
  const level = save.levels[id] ?? 1;
  const cells = formationCells(id);
  const place = save.place[id] ?? {};
  const allowed = (p: TeamPet) => p.level <= charLevel + FORMATION_LEVEL_GAP;
  const fit = team.filter((p) => allowed(p) && p.hp > 0);
  const slots = petSlots(level);
  let charCell = cells.find((c) => place[c] === 'c') ?? cells.find((c) => cellCol(c) === 0) ?? cells[0];
  const pets: { id: string; cell: number }[] = [];
  const used = new Set<number>([charCell]);
  for (const c of cells) {
    const pid = place[c];
    if (!pid || pid === 'c' || pets.length >= slots) continue;
    if (fit.some((p) => p.id === pid) && !pets.some((x) => x.id === pid)) { pets.push({ id: pid, cell: c }); used.add(c); }
  }
  // fill the rest, front cells first
  const free = cells.filter((c) => !used.has(c)).sort((a, b) => cellCol(b) - cellCol(a) || a - b);
  for (const p of fit) {
    if (pets.length >= slots || !free.length) break;
    if (pets.some((x) => x.id === p.id)) continue;
    pets.push({ id: p.id, cell: free.shift()! });
  }
  const bench = fit.filter((p) => !pets.some((x) => x.id === p.id)).map((p) => p.id);
  const tooStrong = team.filter((p) => !allowed(p)).map((p) => p.id);
  charCell = charCell ?? 0;
  return { id, level, charCell, pets, bench, tooStrong, bonus: formationBonus(id, level) };
}

/** Applies formation bonuses (and the small front/back row edge) to one fighter. */
export function applyFormation(f: Fighter, bonus: Record<FormationStat, number>, cell: number) {
  const col = cellCol(cell);
  const pct = (v: number, p: number) => Math.round(v * (1 + p / 100));
  f.pos = cell;
  f.atk = pct(f.atk, bonus.offense + (col === 0 ? 6 : 0));
  f.def = pct(f.def, bonus.defense + (col === 2 ? 8 : 0));
  f.spd = pct(f.spd, bonus.speed);
  f.crit = Math.round((f.crit + bonus.crit) * 10) / 10;
  // vitality: a starting shield, so saved HP stays honest after the battle
  f.shield += Math.round(f.maxHp * bonus.vitality / 100);
  return f;
}
