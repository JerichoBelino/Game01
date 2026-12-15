/**
 * Shared 8-directional grid movement rules and weighted A* pathfinding.
 * Both client and server use `canStepGrid` so diagonal corner-cutting rules match 100%.
 */

export const DIR_IDS = [
  'up',
  'down',
  'left',
  'right',
  'up_left',
  'up_right',
  'down_left',
  'down_right',
] as const;

export type Dir = (typeof DIR_IDS)[number];

export const DIR_DELTA: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
  up_left: [-1, -1],
  up_right: [1, -1],
  down_left: [-1, 1],
  down_right: [1, 1],
};

export function isDiagonalDir(dir: Dir): boolean {
  const [dx, dy] = DIR_DELTA[dir];
  return dx !== 0 && dy !== 0;
}

export function dirFromDelta(dx: number, dy: number): Dir | null {
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  for (const d of DIR_IDS) {
    const [ax, ay] = DIR_DELTA[d];
    if (ax === sx && ay === sy) return d;
  }
  return null;
}

/**
 * True when stepping from `(x, y)` in `dir` lands on an in-bounds walkable tile,
 * and (for diagonal steps) does NOT cut across a solid corner on either side.
 */
export function canStepGrid(
  width: number,
  height: number,
  solidAt: (x: number, y: number) => boolean,
  x: number,
  y: number,
  dir: Dir,
): boolean {
  const [dx, dy] = DIR_DELTA[dir];
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= width || ny >= height || solidAt(nx, ny)) return false;
  if (dx !== 0 && dy !== 0) {
    if (solidAt(x + dx, y) || solidAt(x, y + dy)) return false;
  }
  return true;
}

/**
 * Terrain cost multiplier so click-to-move naturally follows roads/bridges (0.88)
 * and avoids clipping wild tall-grass corners (1.22) unless headed into the grass.
 */
export function mapTileCost(tiles: string[], zones: Record<string, unknown>, x: number, y: number): number {
  const ch = tiles[y]?.[x];
  if (ch === ',' || ch === '=') return 0.88;
  if (ch && zones[ch]) return 1.45;
  return 1;
}

export interface AStarOptions {
  width: number;
  height: number;
  start: { x: number; y: number };
  goals: { x: number; y: number }[];
  solidAt: (x: number, y: number) => boolean;
  tileCost?: (x: number, y: number) => number;
}

/**
 * Weighted 8-directional A* pathfinder with octile heuristic and strict corner-cut prevention.
 * Returns the shortest/lowest-cost list of `Dir` steps, `[]` if already on a goal, or `null` if unreachable.
 */
export function findPathAStar(opts: AStarOptions): Dir[] | null {
  const { width, height, start, solidAt, tileCost } = opts;
  const validGoals = opts.goals.filter(
    (g) => g.x >= 0 && g.y >= 0 && g.x < width && g.y < height && !solidAt(g.x, g.y),
  );
  if (!validGoals.length) return null;

  const key = (x: number, y: number) => y * width + x;
  const startKey = key(start.x, start.y);
  const goalSet = new Set(validGoals.map((g) => key(g.x, g.y)));
  if (goalSet.has(startKey)) return [];

  const SQRT2_MINUS_2 = Math.SQRT2 - 2;
  const heuristic = (x: number, y: number) => {
    let best = Infinity;
    for (const g of validGoals) {
      const dx = Math.abs(g.x - x);
      const dy = Math.abs(g.y - y);
      const oct = dx + dy + SQRT2_MINUS_2 * Math.min(dx, dy);
      if (oct < best) best = oct;
    }
    return best * 0.85; // admissible even on 0.88 road tiles
  };

  const gScore = new Float64Array(width * height).fill(Infinity);
  const closed = new Uint8Array(width * height);
  const cameNode = new Int32Array(width * height).fill(-1);
  const cameDir = new Array<Dir>(width * height);

  // Binary min-heap of [nodeKey, fScore]
  const heapNodes: number[] = [];
  const heapF: number[] = [];
  const push = (node: number, f: number) => {
    let i = heapNodes.length;
    heapNodes.push(node);
    heapF.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= f) break;
      heapNodes[i] = heapNodes[p];
      heapF[i] = heapF[p];
      i = p;
    }
    heapNodes[i] = node;
    heapF[i] = f;
  };
  const pop = (): number => {
    const top = heapNodes[0];
    const lastN = heapNodes.pop()!;
    const lastF = heapF.pop()!;
    const len = heapNodes.length;
    if (len > 0) {
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        if (l >= len) break;
        const sm = r < len && heapF[r] < heapF[l] ? r : l;
        if (lastF <= heapF[sm]) break;
        heapNodes[i] = heapNodes[sm];
        heapF[i] = heapF[sm];
        i = sm;
      }
      heapNodes[i] = lastN;
      heapF[i] = lastF;
    }
    return top;
  };

  gScore[startKey] = 0;
  push(startKey, heuristic(start.x, start.y));

  while (heapNodes.length > 0) {
    const cur = pop();
    if (closed[cur]) continue;
    if (goalSet.has(cur)) {
      const path: Dir[] = [];
      for (let c = cur; c !== startKey; c = cameNode[c]) path.push(cameDir[c]);
      path.reverse();
      return path;
    }
    closed[cur] = 1;
    const cx = cur % width;
    const cy = (cur - cx) / width;
    const curG = gScore[cur];

    for (const dir of DIR_IDS) {
      if (!canStepGrid(width, height, solidAt, cx, cy, dir)) continue;
      const [dx, dy] = DIR_DELTA[dir];
      const nx = cx + dx;
      const ny = cy + dy;
      const nk = ny * width + nx;
      if (closed[nk]) continue;
      const base = dx !== 0 && dy !== 0 ? Math.SQRT2 : 1;
      const ng = curG + base * (tileCost ? tileCost(nx, ny) : 1);
      if (ng < gScore[nk]) {
        gScore[nk] = ng;
        cameNode[nk] = cur;
        cameDir[nk] = dir;
        push(nk, ng + heuristic(nx, ny));
      }
    }
  }
  return null;
}
