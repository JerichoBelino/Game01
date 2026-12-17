/**
 * 3x World & Region Expansion Builder.
 *
 * Expands each region cleanly from ~48x39 (~1,872 tiles) to 84x66 (~5,544 tiles — ~3.0x total area)
 * while preserving the original core coordinates (0..origW-1, 0..origH-1) so existing players,
 * NPCs, spawns, and waystones stay right where they belong.
 *
 * Adds handcrafted Eastern and Southern frontiers featuring:
 *  - Connected road & bridge networks
 *  - Diverse fantasy buildings:
 *      '1' = Grand Tavern / Guildhall (2x2)
 *      '2' = Blacksmith Forge Hall (2x2)
 *      '3' = Wizard Observatory / Alchemist Tower (2x2)
 *      '4' = Stone Watchtower / Harbor Lighthouse (2x2)
 *      '5' = Open-Air Market Pavilion (2x2)
 *      '6' = Royal Tamer Bank & Vault (2x2)
 *      '7' = Tamer Training Dojo (2x2)
 *      'B' = Storybook Cottage (2x2)
 *  - Interactive Treasure Chests ('$', 1-time loot per chest)
 *  - Wild Blessing Shrines ('*', full HP/MP heal + lore out in the frontier)
 *  - Frontier Campfires ('^')
 *  - New regional frontier NPCs, signs, and named sub-areas
 */
import type { MapDef, NpcDef, Warp } from './types.js';

export interface FrontierSpec {
  /** Target expanded dimensions (~84x66 = ~3x area of 48x39). */
  width: number;
  height: number;
  /** Border wall character ('T' for land regions, 'w' for coast sea). */
  border: string;
  /** Default ground character for new frontier land ('.' or 'd'). */
  ground: string;
  /** Water or magma barrier character ('w' or 'm'). */
  liquid: string;
  /** Two encounter-zone tile characters used to paint wild habitats in the new frontiers. */
  zoneEast: string;
  zoneSouth: string;
  /** Row where the eastern highway exits the original map into the new eastern frontier. */
  eastGateY: number;
  /** Optional starting X inside the original map for the eastern highway/pier (defaults to oW - 3). */
  eastRoadFromX?: number;
  /** Column where the southern highway exits the original map into the new southern frontier. */
  southGateX: number;
  /** Optional starting Y inside the original map for the southern highway/pier (defaults to oH - 3). */
  southRoadFromY?: number;
  /** 2x2 buildings placed in the new frontiers: [tileChar, x, y]. */
  buildings: [string, number, number][];
  /** New frontier NPC to place at (x, y). */
  npc: NpcDef & { x: number; y: number };
  /** 3-4 interactive Treasure Chests ('$') placed at scenic frontier spots. */
  chests: [number, number][];
  /** 2 wild Blessing Shrines ('*') for frontier healing & lore. */
  shrines: [number, number][];
  /** Decorative campfires ('^'). */
  campfires: [number, number][];
  /** Additional frontier signs: [x, y, lines]. */
  signs: [number, number, string[]][];
  /** New named sub-areas covering the eastern, southern, and south-eastern frontiers. */
  areas: { name: string; x0: number; y0: number; x1: number; y1: number }[];
  /** Optional new Duel Grounds in the frontier if the region didn't have one. */
  duel?: MapDef['duel'];
}

export function expandRegion(base: MapDef, spec: FrontierSpec): MapDef {
  const oW = base.width;
  const oH = base.height;
  const W = spec.width;
  const H = spec.height;
  const g: string[][] = Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => {
      if (y === 0 || y === H - 1 || x === 0 || x === W - 1) return spec.border;
      if (y < oH && x < oW) return base.tiles[y][x];
      return spec.ground;
    }),
  );

  const set = (x: number, y: number, ch: string) => {
    if (x > 0 && x < W - 1 && y > 0 && y < H - 1) g[y][x] = ch;
  };
  const fill = (x0: number, y0: number, x1: number, y1: number, ch: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, ch);
  };
  const roadH = (y: number, x0: number, x1: number) => {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
      const cur = g[y]?.[x];
      set(x, y, cur === spec.liquid ? '=' : ',');
    }
  };
  const roadV = (x: number, y0: number, y1: number) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      const cur = g[y]?.[x];
      set(x, y, cur === spec.liquid ? '=' : ',');
    }
  };

  // 1. Open the old eastern & southern borders cleanly so the original map flows seamlessly into the 3x frontier
  const eastSpineX = Math.min(W - 14, oW + 16);
  const southSpineY = Math.min(H - 12, oH + 12);

  // Tear down the old solid tree walls along x = oW - 1 and y = oH - 1 on land regions
  // so players can walk freely into the 3x larger eastern and southern frontiers everywhere
  if (spec.border !== 'w') {
    for (let y = 1; y < oH - 1; y++) {
      if (g[y][oW - 1] === 'T' && y % 7 !== 0) g[y][oW - 1] = spec.ground;
    }
    for (let x = 1; x < oW - 1; x++) {
      if (g[oH - 1][x] === 'T' && x % 7 !== 0) g[oH - 1][x] = spec.ground;
    }
    if (g[oH - 1][oW - 1] === 'T') g[oH - 1][oW - 1] = spec.ground;
  }

  // Relocate any east-edge warps from x = oW - 1 out to the new east edge x = W - 1 with a paved highway
  const warps: Record<string, Warp> = {};
  for (const [k, wp] of Object.entries(base.warps)) {
    const [wx, wy] = k.split(',').map(Number);
    if (wx === oW - 1) {
      // pave straight east from the old warp all the way to the new border
      set(wx, wy, ',');
      roadH(wy, Math.max(1, wx - 1), W - 2);
      g[wy][W - 1] = ',';
      warps[`${W - 1},${wy}`] = wp;
    } else if (wy === oH - 1) {
      // pave straight south from the old south warp to the new south border
      set(wx, wy, ',');
      roadV(wx, Math.max(1, wy - 1), H - 2);
      g[H - 1][wx] = ',';
      warps[`${wx},${H - 1}`] = wp;
    } else {
      g[wy][wx] = base.tiles[wy][wx];
      warps[k] = wp;
    }
  }

  // 2. Paint well-spaced wild glades, scenic ponds, and clean open meadows across the Eastern & Southern frontiers
  // Keep wild grass compact (~50% less grass) so roads, plazas, and towns feel open and inviting
  // Eastern frontier glades (x: oW + 2 .. W - 3, y: 2 .. oH - 2)
  fill(oW + 5, 4, oW + 11, 9, spec.zoneEast);
  fill(oW + 22, 4, W - 6, 10, spec.zoneEast);
  fill(oW + 5, 19, oW + 11, 25, spec.zoneEast);
  fill(oW + 23, 22, W - 6, 28, spec.zoneEast);

  // Scenic pond / magma basin in the deep east (never blocking roads)
  fill(W - 12, 20, W - 7, 24, spec.liquid);

  // Southern frontier glades (x: 3 .. oW - 3, y: oH + 2 .. H - 3)
  fill(6, oH + 4, 14, oH + 9, spec.zoneSouth);
  fill(27, oH + 4, oW - 7, oH + 8, spec.zoneSouth);
  fill(7, southSpineY + 4, 15, H - 6, spec.zoneSouth);
  fill(32, southSpineY + 5, oW - 5, H - 6, spec.zoneSouth);

  // Scenic lake / cove in the deep south
  fill(10, southSpineY + 5, 15, southSpineY + 8, spec.liquid);

  // South-eastern frontier glades (clean pockets leaving room for the Tavern, Bank, Dojo & Market plaza)
  fill(oW + 5, oH + 4, oW + 11, oH + 8, spec.zoneEast);
  fill(eastSpineX + 6, oH + 4, W - 6, oH + 8, spec.zoneSouth);
  fill(oW + 6, southSpineY + 5, eastSpineX - 5, H - 6, spec.zoneSouth);
  fill(eastSpineX + 7, southSpineY + 6, W - 6, H - 6, spec.zoneEast);

  // Scattered trees / palms / ruins framing the new frontier roads
  const treeSpots: [number, number][] = [
    [oW + 1, 2], [oW + 1, 14], [oW + 1, 26], [oW + 1, 34],
    [oW + 15, 4], [oW + 15, 16], [oW + 15, 30], [W - 3, 15],
    [3, oH + 1], [19, oH + 1], [35, oH + 1], [oW + 8, oH + 1],
    [22, southSpineY + 4], [42, southSpineY + 4], [oW + 18, H - 3],
  ];
  for (const [tx, ty] of treeSpots) set(tx, ty, spec.border === 'w' ? 'P' : 'T');

  const ruinSpots: [number, number][] = [
    [oW + 9, 14], [W - 6, 15], [20, oH + 10], [oW + 10, southSpineY + 5], [W - 7, H - 5],
  ];
  for (const [rx, ry] of ruinSpots) set(rx, ry, 'R');

  // 3. Carve guaranteed-connected paved highway loops linking original town -> East -> SE -> South -> original town
  // Punch clean gate through old eastern border at eastGateY
  for (let dy = -1; dy <= 1; dy++) {
    set(oW - 1, spec.eastGateY + dy, g[spec.eastGateY + dy]?.[oW - 1] === spec.liquid ? '=' : ',');
    set(oW, spec.eastGateY + dy, g[spec.eastGateY + dy]?.[oW] === spec.liquid ? '=' : ',');
  }
  roadH(spec.eastGateY, spec.eastRoadFromX ?? (oW - 3), W - 4);
  // Punch clean gate through old southern border at southGateX
  for (let dx = -1; dx <= 1; dx++) {
    set(spec.southGateX + dx, oH - 1, g[oH - 1]?.[spec.southGateX + dx] === spec.liquid ? '=' : ',');
    set(spec.southGateX + dx, oH, g[oH]?.[spec.southGateX + dx] === spec.liquid ? '=' : ',');
  }
  roadV(spec.southGateX, spec.southRoadFromY ?? (oH - 3), H - 4);

  // Main frontier avenues forming a grand explorable loop
  roadV(eastSpineX, 4, H - 5);
  roadH(southSpineY, 4, W - 5);
  roadH(oH + 1, spec.southGateX, eastSpineX);
  roadV(oW + 2, Math.min(spec.eastGateY, 6), southSpineY);

  // Clear a cosy frontier settlement plaza around (eastSpineX, southSpineY)
  fill(eastSpineX - 3, southSpineY - 2, eastSpineX + 3, southSpineY + 2, ',');
  // Add a few flower beds near the new frontier square
  if (spec.ground === '.') {
    set(eastSpineX - 4, southSpineY - 3, 'f');
    set(eastSpineX + 4, southSpineY - 3, 'f');
    set(eastSpineX - 4, southSpineY + 3, 'f');
    set(eastSpineX + 4, southSpineY + 3, 'f');
  }

  // 4. Stamp 2x2 diverse fantasy buildings with walkable aprons around them
  for (const [bChar, bx, by] of spec.buildings) {
    fill(bx - 1, by - 1, bx + 2, by + 2, spec.ground);
    set(bx, by, bChar);
    set(bx + 1, by, bChar);
    set(bx, by + 1, bChar);
    set(bx + 1, by + 1, bChar);
    // link building entrance cleanly to nearest ground/road
    set(bx, by + 2, ',');
    set(bx + 1, by + 2, ',');
  }

  // 5. Place interactive Treasure Chests ('$'), wild Blessing Shrines ('*'), and Campfires ('^')
  for (const [cx, cy] of spec.chests) {
    fill(cx - 1, cy - 1, cx + 1, cy + 1, spec.ground);
    set(cx, cy, '$');
  }
  for (const [sx, sy] of spec.shrines) {
    fill(sx - 1, sy - 1, sx + 1, sy + 1, ',');
    set(sx, sy, '*');
  }
  for (const [fx, fy] of spec.campfires) {
    fill(fx - 1, fy - 1, fx + 1, fy + 1, spec.ground);
    set(fx, fy, '^');
  }

  // 6. Place new frontier NPC and signs
  fill(spec.npc.x - 1, spec.npc.y - 1, spec.npc.x + 1, spec.npc.y + 1, ',');
  set(spec.npc.x, spec.npc.y, spec.npc.char);

  const signs: Record<string, string[]> = { ...base.signs };
  for (const [sx, sy, lines] of spec.signs) {
    set(sx, sy, 'S');
    signs[`${sx},${sy}`] = lines;
  }

  const tiles = g.map((row) => row.join(''));
  const extraSolid = `1234567$*^${spec.npc.char}`;
  const solid = [...new Set([...base.solid, ...extraSolid])].join('');

  return {
    ...base,
    tiles,
    width: W,
    height: H,
    solid,
    warps,
    signs,
    npcs: [...base.npcs, {
      id: spec.npc.id,
      char: spec.npc.char,
      name: spec.npc.name,
      role: spec.npc.role,
      lines: spec.npc.lines,
      shop: spec.npc.shop,
    }],
    areas: [...spec.areas, ...base.areas],
    duel: base.duel ?? spec.duel,
  };
}
