import { seedTiles, TILE_PAINTERS } from './tiles';

/** Isometric drawing of a grid map. The grid (and the server's rules) stay square; only the picture is projected. */
export const TW = 64;
export const TH = 32;
const PAD = 40;
const CLIFF = 44;

type G = CanvasRenderingContext2D;
interface MapLike { width: number; height: number; tiles: string[]; theme?: string }

export type BuildingKind = 'cottage' | 'tavern' | 'forge' | 'observatory' | 'watchtower' | 'pavilion' | 'bank' | 'dojo';
export interface DecorSpot { kind: 'lamp' | 'crates' | 'flowers' | 'board'; x: number; y: number; depthY: number }

export interface IsoWorld {
  ground: HTMLCanvasElement;
  ox: number;
  oy: number;
  width: number;
  height: number;
  /** screen point at the middle of a tile's diamond (where feet stand) */
  center(x: number, y: number): { x: number; y: number };
  houses: { x: number; y: number; w: number; h: number; kind: BuildingKind }[];
  /** automatic town & harbor scenery props (streetlamps, crates, flower beds, noticeboards) */
  decor: DecorSpot[];
  /** world coordinates of cottage chimney tops for animated smoke wisps */
  chimneys: { x: number; y: number }[];
  /** water shape for the water shader: alpha = water, red = depth (0 shallow … 255 deep); null if dry */
  water: HTMLCanvasElement | null;
}

let sd = 3;
const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

const GROUND_OF: Record<string, string> = {
  T: '.', S: '.', H: '.', B: '.', E: '.', N: '.', Q: '.', K: '.', D: '.', O: '.', R: '.',
  '1': '.', '2': '.', '3': '.', '4': '.', '5': '.', '6': '.', '7': '.', $: '.', '*': ',', '^': '.',
  W: 'G', A: 'G', C: '.', F: '.', P: 'd', Y: 'p',
  V: '.', M: '.', X: 'v', I: '.', L: '.', Z: 'c', J: '.', U: 'u', e: 'a',
  j: 'd', o: 'd', m: ',', u: ',', k: ',', i: ',', v: ',',
};
const TUFTS: Record<string, [string, string, number, string]> = {
  g: ['#2f5a1a', '#5f9036', 18, '#a8d060'],
  h: ['#34561a', '#7a9c40', 20, '#d0c870'],
  G: ['#12281a', '#2a5232', 19, '#4f8a5a'],
  k: ['#6a6a32', '#a8a060', 17, '#e0d8a0'],
  r: ['#4a4236', '#7c725a', 15, '#b8ae90'],
  v: ['#3a1812', '#6a2e1a', 16, '#ff8a3a'],
  z: ['#2f4a56', '#5a8290', 17, '#b8e4ff'],
  c: ['#5a7a74', '#94b8b0', 17, '#e2fff8'],
  u: ['#26183a', '#52387a', 18, '#cfa8ff'],
};
const CLIFF_PAL: Record<string, [string, string, string]> = {
  meadow: ['#4a3622', '#33251a', '#3d6424'],
  coast: ['#7a6a4a', '#52442c', '#9a8a5a'],
  volcanic: ['#342824', '#1a1210', '#4a3228'],
  highland: ['#545e66', '#343c44', '#567062'],
  sanctum: ['#282040', '#120c24', '#463872'],
  tavern: ['#3a2212', '#221309', '#6e4726'],
};

export function buildIsoWorld(m: MapLike): IsoWorld {
  const W = m.width, H = m.height;
  const theme = m.theme ?? 'meadow';
  const ox = PAD + (H * TW) / 2;
  const oy = PAD;
  const width = ((W + H) * TW) / 2 + PAD * 2;
  const height = ((W + H) * TH) / 2 + PAD * 2 + CLIFF;
  const top = (x: number, y: number) => ({ x: ox + ((x - y) * TW) / 2, y: oy + ((x + y) * TH) / 2 });
  const center = (x: number, y: number) => { const t = top(x, y); return { x: t.x, y: t.y + TH / 2 }; };

  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const g = cv.getContext('2d')!;
  seedTiles(7);
  sd = 3;

  // cliffs under the two front edges, so the map reads as a raised island
  const [cliffA, cliffB, lip] = CLIFF_PAL[theme] ?? CLIFF_PAL.meadow;
  for (let x = 0; x < W; x++) {
    const t = top(x, H - 1);
    const l = { x: t.x - TW / 2, y: t.y + TH / 2 }, b = { x: t.x, y: t.y + TH };
    quad(g, l, b, CLIFF, cliffA, cliffB, lip);
  }
  for (let y = 0; y < H; y++) {
    const t = top(W - 1, y);
    const b = { x: t.x, y: t.y + TH }, r = { x: t.x + TW / 2, y: t.y + TH / 2 };
    quad(g, b, r, CLIFF, cliffA, cliffB, lip);
  }

  const isWater = (x: number, y: number) => { const k = m.tiles[y]?.[x]; return k === 'w' || k === 'p' || k === 'Y' || k === 'a' || k === 'e'; };
  /** The land a shore blends into: the commonest non-water ground within two tiles. */
  const landNear = (x: number, y: number) => {
    const n: Record<string, number> = {};
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const k = m.tiles[y + dy]?.[x + dx];
      if (!k || isWater(x + dx, y + dy)) continue;
      const kind = GROUND_OF[k] ?? (TILE_PAINTERS[k] ? k : '.');
      if (['.', 'd', 'k', 'g', 'h', 'G', ',', 'r', 'v', 'z', 'c', 'u'].includes(kind)) n[kind] = (n[kind] ?? 0) + 1;
    }
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '.';
  };
  // ground diamonds: the square tile painters, projected onto each diamond
  const S = 48;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = m.tiles[y][x];
      let kind = GROUND_OF[ch] ?? (TILE_PAINTERS[ch] ? ch : '.');
      if (kind === 'w' || kind === 'p' || kind === 'a') kind = landNear(x, y);
      if (kind === '.' && TILE_PAINTERS[`.${theme}`]) kind = `.${theme}`;
      if (theme === 'tavern' && (kind === ',' || kind === '=' || kind === '.')) kind = `${kind}tavern`;
      const t = top(x, y);
      g.save();
      g.beginPath();
      g.moveTo(t.x, t.y - 0.5); g.lineTo(t.x + TW / 2 + 0.5, t.y + TH / 2); g.lineTo(t.x, t.y + TH + 0.5); g.lineTo(t.x - TW / 2 - 0.5, t.y + TH / 2);
      g.closePath();
      g.clip();
      g.setTransform(TW / 2 / S, TH / 2 / S, -TW / 2 / S, TH / 2 / S, t.x, t.y);
      g.scale(1.03, 1.03);
      (TILE_PAINTERS[kind] ?? TILE_PAINTERS['.'])(g, S);
      g.restore();
    }
  }
  // upright grass tufts in encounter zones, drawn back-to-front
  for (let s = 0; s < W + H; s++) {
    for (let y = 0; y < H; y++) {
      const x = s - y;
      if (x < 0 || x >= W) continue;
      const tf = TUFTS[m.tiles[y][x]];
      if (!tf) continue;
      const t = top(x, y);
      // a dark, lush bed under the tall grass so encounter zones read at a glance
      const bed = g.createRadialGradient(t.x, t.y + TH / 2, 0, t.x, t.y + TH / 2, TW * 0.6);
      bed.addColorStop(0, 'rgba(10,25,5,.35)'); bed.addColorStop(1, 'rgba(10,25,5,0)');
      g.fillStyle = bed; g.beginPath(); g.ellipse(t.x, t.y + TH / 2, TW * 0.6, TH * 0.6, 0, 0, 7); g.fill();
      const pts: [number, number][] = [];
      for (let i = 0; i < 9; i++) pts.push([0.08 + rnd() * 0.84, 0.08 + rnd() * 0.84]);
      pts.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
      for (const [u, v] of pts) {
        const px = t.x + ((u - v) * TW) / 2, py = t.y + ((u + v) * TH) / 2;
        tuft(g, px, py, tf[2] + rnd() * 6, tf[0], tf[1], tf[3]);
      }
      // the odd seed head or bloom poking out of the grass
      if (rnd() < 0.45) {
        const px = t.x + (rnd() - 0.5) * TW * 0.5, py = t.y + TH * (0.3 + rnd() * 0.4) - tf[2] * 1.05;
        g.fillStyle = ['#f0e0a0', '#e8a8d8', '#fff4d0', '#c8a0f0'][Math.floor(rnd() * 4)];
        g.beginPath(); g.ellipse(px, py, 2, 3, 0, 0, 7); g.fill();
      }
    }
  }
  // healing spring basin, drawn flat in screen space
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m.tiles[y][x] === 'H') {
    const c = center(x, y);
    ell(g, c.x, c.y + 4, TW * 0.44, TH * 0.44, 'rgba(0,0,0,.35)');
    ell(g, c.x, c.y + 2, TW * 0.42, TH * 0.42, '#5e5a52');
    ell(g, c.x, c.y, TW * 0.4, TH * 0.38, '#9a9488');
    const wg = g.createRadialGradient(c.x - 6, c.y - 2, 1, c.x, c.y, TW * 0.32);
    wg.addColorStop(0, '#9af0ff'); wg.addColorStop(0.5, '#3ab0c8'); wg.addColorStop(1, '#1a6a80');
    g.fillStyle = wg; g.beginPath(); g.ellipse(c.x, c.y + 1, TW * 0.31, TH * 0.27, 0, 0, 7); g.fill();
    ell(g, c.x - 6, c.y - 2, TW * 0.1, TH * 0.05, 'rgba(230,253,255,.8)');
  }

  const water = paintWater(g, m, W, H, width, height, top, isWater);

  // lily pads on still pond water
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isWater(x, y)) continue;
    if (m.tiles[y][x] === 'w' && rnd() < 0.3) {
      const c = center(x, y), px = c.x + (rnd() - 0.5) * TW * 0.4, py = c.y + (rnd() - 0.5) * TH * 0.4, r = 5 + rnd() * 3;
      ell(g, px + 1, py + 1.5, r, r * 0.5, 'rgba(0,30,30,.35)');
      g.fillStyle = '#4f8a3a'; g.beginPath(); g.ellipse(px, py, r, r * 0.5, 0, 0.35, Math.PI * 2 - 0.1); g.lineTo(px, py); g.closePath(); g.fill();
      g.strokeStyle = '#7ab05a'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(px, py, r * 0.7, r * 0.35, 0, 0.5, Math.PI * 1.6); g.stroke();
      if (rnd() < 0.5) { ell(g, px - 1, py - 2, 2.4, 1.6, '#ffd8ec'); ell(g, px - 1, py - 2.4, 1, 0.8, '#ffe27a'); }
    }
  }

  // wildflower clumps and stones scattered over open grass
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (m.tiles[y][x] !== '.' || rnd() > 0.16) continue;
    const c = center(x, y);
    const px = c.x + (rnd() - 0.5) * TW * 0.5, py = c.y + (rnd() - 0.5) * TH * 0.5;
    if (rnd() < 0.3) {
      // a mossy stone
      const r = 3 + rnd() * 4;
      ell(g, px + 1, py + 1.5, r, r * 0.55, 'rgba(0,0,0,.3)');
      const sg = g.createLinearGradient(px - r, py - r, px + r, py + r);
      sg.addColorStop(0, '#b0aa98'); sg.addColorStop(1, '#5a5648');
      g.fillStyle = sg; g.beginPath(); g.ellipse(px, py - r * 0.2, r, r * 0.6, 0, 0, 7); g.fill();
      ell(g, px - r * 0.2, py - r * 0.6, r * 0.5, r * 0.2, 'rgba(100,140,60,.7)');
    } else {
      const col = ['#fff4d0', '#ffd84a', '#e88ac0', '#a8b8ff', '#ff8a6a'][Math.floor(rnd() * 5)];
      for (let k = 0; k < 6; k++) {
        const fx = px + (rnd() - 0.5) * 14, fy = py + (rnd() - 0.5) * 6;
        g.strokeStyle = '#3f6a22'; g.lineWidth = 1; g.beginPath(); g.moveTo(fx, fy + 4); g.lineTo(fx, fy); g.stroke();
        ell(g, fx, fy, 2, 1.5, col);
        ell(g, fx, fy - 0.3, 0.8, 0.6, '#fff8c0');
      }
    }
  }

  // carved stone curbs + grass creeping over the edges of cobbled paths (outdoor maps only)
  const isPath = (x: number, y: number) => m.tiles[y]?.[x] === ',';
  g.lineCap = 'round';
  if (theme !== 'tavern') for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isPath(x, y)) continue;
    const t = top(x, y);
    const corners = [t, { x: t.x + TW / 2, y: t.y + TH / 2 }, { x: t.x, y: t.y + TH }, { x: t.x - TW / 2, y: t.y + TH / 2 }];
    const sides: [number, number, number, number][] = [[0, 1, x, y - 1], [1, 2, x + 1, y], [2, 3, x, y + 1], [3, 0, x - 1, y]];
    for (const [i, j, nx, ny] of sides) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || isPath(nx, ny)) continue;
      const A = corners[i], B = corners[j];
      // subtle beveled stone curb edging the cobblestone road
      g.strokeStyle = 'rgba(42,38,34,.75)'; g.lineWidth = 4.2;
      g.beginPath(); g.moveTo(A.x, A.y + 1); g.lineTo(B.x, B.y + 1); g.stroke();
      g.strokeStyle = 'rgba(176,170,158,.78)'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke();
      for (let k = 0; k < 6; k++) {
        const u = rnd(), px = A.x + (B.x - A.x) * u, py = A.y + (B.y - A.y) * u;
        const ix = (t.x - px) * 0.12, iy = (t.y + TH / 2 - py) * 0.12;
        g.strokeStyle = ['#4e7a2c', '#5f8c38', '#3f6a22'][k % 3]; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(px - ix, py - iy); g.lineTo(px + ix * (1 + rnd()), py + iy * (1 + rnd()) - 3); g.stroke();
      }
    }
  }
  // 3D wooden harbor pier pilings, waterline foam rings & mooring bollards on '=' tiles
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (m.tiles[y][x] !== '=') continue;
    const c = center(x, y);
    const waterEdge = isWater(x, y + 1) || isWater(x + 1, y) || isWater(x - 1, y) || isWater(x, y - 1);
    if (!waterEdge) continue;
    for (const [oxp, oyp] of [[-TW * 0.32, TH * 0.12], [TW * 0.32, TH * 0.12]] as const) {
      const px = c.x + oxp, py = c.y + oyp;
      // waterline foam ring + timber piling
      g.strokeStyle = 'rgba(220,246,255,.65)'; g.lineWidth = 1.4;
      g.beginPath(); g.ellipse(px, py + 14, 7, 2.8, 0, 0, 7); g.stroke();
      g.fillStyle = '#3a2414'; g.fillRect(px - 3, py, 6, 15);
      g.fillStyle = '#5c3c22'; g.fillRect(px - 2.5, py, 3, 14);
      // mooring post rising above deck edge
      g.fillStyle = '#4a2e18'; g.fillRect(px - 3, py - 14, 6, 14);
      g.fillStyle = '#7c5230'; g.fillRect(px - 2, py - 14, 3, 13);
      ell(g, px, py - 14, 3.4, 1.5, '#a07044');
    }
    // sagging hemp rope between the two bollards
    g.strokeStyle = 'rgba(186,158,112,.85)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(c.x - TW * 0.32, c.y + TH * 0.12 - 11);
    g.quadraticCurveTo(c.x, c.y + TH * 0.12 - 4, c.x + TW * 0.32, c.y + TH * 0.12 - 11);
    g.stroke();
  }
  // soft light and shade blotches across the whole island, so tiles never read as a grid
  g.save();
  g.beginPath();
  const c0 = top(0, 0), c1 = top(W, 0), c2 = top(W, H), c3 = top(0, H);
  g.moveTo(c0.x, c0.y); g.lineTo(c1.x, c1.y); g.lineTo(c2.x, c2.y); g.lineTo(c3.x, c3.y); g.closePath(); g.clip();
  for (let i = 0; i < (W * H) / 6; i++) {
    const p = top(rnd() * W, rnd() * H), r = TW * (0.8 + rnd() * 2);
    const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const dark = rnd() < 0.55;
    gr.addColorStop(0, dark ? 'rgba(20,30,10,.16)' : 'rgba(255,240,190,.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }
  const lg = g.createLinearGradient(c3.x, c0.y, c1.x, c2.y);
  lg.addColorStop(0, 'rgba(255,230,170,.08)'); lg.addColorStop(1, 'rgba(10,20,30,.18)');
  g.fillStyle = lg; g.fillRect(0, 0, width, height);
  g.restore();

  // buildings: each contiguous block of 'B' or '1'..'7' becomes a distinct fantasy building
  const BLD_MAP: Record<string, BuildingKind> = {
    B: 'cottage', '1': 'tavern', '2': 'forge', '3': 'observatory', '4': 'watchtower', '5': 'pavilion', '6': 'bank', '7': 'dojo',
  };
  const houses: IsoWorld['houses'] = [];
  const chimneys: IsoWorld['chimneys'] = [];
  const decor: DecorSpot[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = m.tiles[y][x];
    const kind = BLD_MAP[ch];
    if (!kind || m.tiles[y - 1]?.[x] === ch || m.tiles[y][x - 1] === ch) continue;
    let w = 1, h = 1;
    while (m.tiles[y][x + w] === ch) w++;
    while (m.tiles[y + h]?.[x] === ch) h++;
    houses.push({ x, y, w, h, kind });
    const foot = center(x + w - 0.5, y + h - 0.5);
    if (kind === 'cottage' || kind === 'tavern' || kind === 'forge') {
      chimneys.push({ x: foot.x + (w * TW) * (kind === 'forge' ? 0.24 : 0.18), y: foot.y - (kind === 'tavern' ? 142 : 122) });
    }
    // tuck decorative flower bed or cargo crates right beside the building wall (never blocking roads)
    if (m.tiles[y + h]?.[x] === '.' || m.tiles[y + h]?.[x] === 'd') {
      const sp = center(x, y + h);
      decor.push({ kind: (x + y) % 2 === 0 ? 'flowers' : 'crates', x: sp.x + 8, y: sp.y - 4, depthY: sp.y - 6 });
    }
    if (m.tiles[y]?.[x + w] === '.' || m.tiles[y]?.[x + w] === 'd') {
      const sp = center(x + w, y);
      decor.push({ kind: 'crates', x: sp.x - 10, y: sp.y + 2, depthY: sp.y - 2 });
    }
  }
  // warm glowing streetlamps spaced neatly along the outer edge of cobblestone town roads
  if (theme === 'meadow' || theme === 'coast' || theme === 'highland') {
    const usedLamp: [number, number][] = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      if (m.tiles[y][x] !== ',') continue;
      // place on an open grass/sand margin directly north-west of a road tile, spaced >= 5 tiles apart
      const mx = x, my = y - 1;
      const mt = m.tiles[my]?.[mx];
      if (mt !== '.' && mt !== 'd') continue;
      if (usedLamp.some(([lx, ly]) => Math.hypot(lx - mx, ly - my) < 5.5)) continue;
      usedLamp.push([mx, my]);
      const p = center(mx, my);
      decor.push({ kind: 'lamp', x: p.x + 10, y: p.y + 6, depthY: p.y + 5 });
    }
  }
  return { ground: cv, ox, oy, width, height, center, houses, decor, chimneys, water };
}

function quad(g: G, a: { x: number; y: number }, b: { x: number; y: number }, d: number, c1: string, c2: string, lip = '#3d6424') {
  // earthen cliff face: gradient, rock strata, then a biome-tinted lip
  const gr = g.createLinearGradient(0, Math.min(a.y, b.y), 0, Math.max(a.y, b.y) + d);
  gr.addColorStop(0, c1); gr.addColorStop(1, '#140d08');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b.x, b.y + d); g.lineTo(a.x, a.y + d); g.closePath(); g.fill();
  g.strokeStyle = c2; g.lineWidth = 1.5;
  for (const k of [0.35, 0.6, 0.82]) { g.beginPath(); g.moveTo(a.x, a.y + d * k + (rnd() - 0.5) * 3); g.lineTo(b.x, b.y + d * k + (rnd() - 0.5) * 3); g.stroke(); }
  for (let i = 0; i < 3; i++) {
    const k = rnd(), x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k + d * (0.3 + rnd() * 0.5);
    g.fillStyle = 'rgba(120,100,80,.35)'; g.beginPath(); g.ellipse(x, y, 4 + rnd() * 4, 2 + rnd() * 2, 0, 0, 7); g.fill();
  }
  g.fillStyle = lip;
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b.x, b.y + 4); g.lineTo(a.x, a.y + 4); g.closePath(); g.fill();
  g.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const k = rnd(), x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k + 3;
    g.strokeStyle = lip; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(x, y - 2); g.lineTo(x + (rnd() - 0.5) * 4, y + 4 + rnd() * 6); g.stroke();
  }
}
function ell(g: G, x: number, y: number, rx: number, ry: number, c: string) {
  g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
}
function tuft(g: G, x: number, y: number, h: number, a: string, b: string, tip?: string) {
  g.lineCap = 'round';
  // soft contact shadow, then blades back to front with lighter tips
  g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(x, y + 1, h * 0.38, h * 0.12, 0, 0, 7); g.fill();
  for (let i = 0; i < 7; i++) {
    const dx = (i - 3) * h * 0.09, lean = (i - 3) * h * 0.12 + (rnd() - 0.5) * h * 0.2;
    const ex = x + dx + lean, ey = y - h * (0.75 + rnd() * 0.35);
    const cx = x + dx + lean * 0.3, cy = y - h * 0.6;
    if (tip) {
      const gr = g.createLinearGradient(x, y, ex, ey);
      gr.addColorStop(0, a); gr.addColorStop(0.55, b); gr.addColorStop(1, tip);
      g.strokeStyle = gr;
    } else g.strokeStyle = i % 2 ? a : b;
    g.lineWidth = 1.3 + rnd() * 0.7;
    g.beginPath(); g.moveTo(x + dx, y); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
  }
}

// ------------------------------------------------------------------ water: one smooth body instead of square tiles
/**
 * Blurs a mask of the water tiles and thresholds it, so shores curve naturally. Depth comes from a wider blur:
 * shallow turquoise at the edge, deep blue in the middle, a foam rim and a dark wet bank just outside.
 */
function paintWater(g: G, m: MapLike, W: number, H: number, width: number, height: number,
  top: (x: number, y: number) => { x: number; y: number }, isWater: (x: number, y: number) => boolean): HTMLCanvasElement | null {
  const mask = document.createElement('canvas');
  mask.width = width; mask.height = height;
  const mg = mask.getContext('2d')!;
  mg.fillStyle = '#fff';
  const diamond = (x: number, y: number) => {
    const t = top(x, y);
    mg.beginPath(); mg.moveTo(t.x, t.y - 1); mg.lineTo(t.x + TW / 2 + 1, t.y + TH / 2); mg.lineTo(t.x, t.y + TH + 1); mg.lineTo(t.x - TW / 2 - 1, t.y + TH / 2); mg.closePath(); mg.fill();
  };
  let any = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isWater(x, y)) continue;
    any = true;
    diamond(x, y);
    // water at the map border runs on past it, so the sea doesn't round off at the island's edge
    for (let d = 1; d <= 3; d++) {
      if (x === 0) diamond(-d, y); if (y === 0) diamond(x, -d);
      if (x === W - 1) diamond(W - 1 + d, y); if (y === H - 1) diamond(x, H - 1 + d);
    }
  }
  if (!any) return null;
  const blurred = (r: number) => {
    const c = document.createElement('canvas'); c.width = width; c.height = height;
    const cg = c.getContext('2d')!; cg.filter = `blur(${r}px)`; cg.drawImage(mask, 0, 0);
    return cg.getImageData(0, 0, width, height).data;
  };
  const edge = blurred(TW * 0.07), deep = blurred(TW * 0.28);
  const out = g.createImageData(width, height);
  const o = out.data;
  const dm = g.createImageData(width, height);
  const dd = dm.data;
  const shallow = [74, 168, 178], mid = [31, 106, 138], dark = [16, 58, 88], foam = [226, 246, 248], bank = [40, 46, 26];
  let n = 7;
  for (let i = 0; i < o.length; i += 4) {
    const a = edge[i + 3];
    if (a < 70) continue;
    if (a < 112) { // wet bank just outside the water
      const k = (a - 70) / 42;
      o[i] = bank[0]; o[i + 1] = bank[1]; o[i + 2] = bank[2]; o[i + 3] = 110 * k;
      continue;
    }
    if (a < 128) { // foam rim
      o[i] = foam[0]; o[i + 1] = foam[1]; o[i + 2] = foam[2]; o[i + 3] = 200;
      continue;
    }
    const d = Math.min(1, deep[i + 3] / 255);
    const t = Math.min(1, Math.max(0, (d - 0.45) / 0.5));
    const [p, q, u] = t < 0.5 ? [shallow, mid, t * 2] : [mid, dark, (t - 0.5) * 2];
    n = (n * 16807) % 2147483647;
    const jitter = ((n / 2147483647) - 0.5) * 8;
    o[i] = p[0] + (q[0] - p[0]) * u + jitter; o[i + 1] = p[1] + (q[1] - p[1]) * u + jitter; o[i + 2] = p[2] + (q[2] - p[2]) * u + jitter; o[i + 3] = 255;
    dd[i] = 255 * t; dd[i + 3] = Math.min(255, (a - 128) * 12); // fades in just inside the foam
  }
  const wc = document.createElement('canvas'); wc.width = width; wc.height = height;
  const wg = wc.getContext('2d')!;
  wg.putImageData(out, 0, 0);
  // ripples and sky reflections, only on the water itself
  wg.globalCompositeOperation = 'source-atop';
  wg.lineCap = 'round';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isWater(x, y)) continue;
    const t = top(x, y);
    for (let k = 0; k < 2; k++) {
      const px = t.x + (rnd() - 0.5) * TW * 0.6, py = t.y + TH * (0.25 + rnd() * 0.5), w = 6 + rnd() * 10;
      wg.strokeStyle = 'rgba(200,240,255,.28)'; wg.lineWidth = 1.2;
      wg.beginPath(); wg.moveTo(px - w, py); wg.quadraticCurveTo(px, py - 2.5, px + w, py); wg.stroke();
    }
  }
  const sky = wg.createLinearGradient(0, 0, width, height);
  sky.addColorStop(0, 'rgba(255,255,255,.1)'); sky.addColorStop(1, 'rgba(0,10,30,.12)');
  wg.fillStyle = sky; wg.fillRect(0, 0, width, height);
  // keep it on the island
  wg.globalCompositeOperation = 'destination-in';
  wg.fillStyle = '#000';
  const c0 = top(0, 0), c1 = top(W, 0), c2 = top(W, H), c3 = top(0, H);
  wg.beginPath(); wg.moveTo(c0.x, c0.y); wg.lineTo(c1.x, c1.y); wg.lineTo(c2.x, c2.y); wg.lineTo(c3.x, c3.y); wg.closePath(); wg.fill();
  g.drawImage(wc, 0, 0);
  // the same shape, clipped to the island, as a depth mask for the water shader
  const dc = document.createElement('canvas'); dc.width = width; dc.height = height;
  const dg = dc.getContext('2d')!;
  dg.putImageData(dm, 0, 0);
  dg.globalCompositeOperation = 'destination-in';
  dg.fillStyle = '#000';
  dg.beginPath(); dg.moveTo(c0.x, c0.y); dg.lineTo(c1.x, c1.y); dg.lineTo(c2.x, c2.y); dg.lineTo(c3.x, c3.y); dg.closePath(); dg.fill();
  void m;
  return dc;
}

// ------------------------------------------------------------------ props (each returns a canvas + its foot anchor)
export interface Prop { canvas: HTMLCanvasElement; ax: number; ay: number }

export function treeProp(dark: boolean, variant: number): Prop {
  const w = 96, h = 130, ax = 48, ay = 118;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  let ts = 17 + variant * 31 + (dark ? 7 : 0);
  const r = () => (ts = (ts * 16807) % 2147483647) / 2147483647;
  // ground shadow
  const sh = g.createRadialGradient(ax + 6, ay, 0, ax + 6, ay, 34);
  sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.beginPath(); g.ellipse(ax + 6, ay, 34, 12, 0, 0, 7); g.fill();
  // trunk with roots and bark
  const tg = g.createLinearGradient(ax - 7, 0, ax + 7, 0);
  tg.addColorStop(0, dark ? '#4a3a2e' : '#7a5636'); tg.addColorStop(1, dark ? '#1e1610' : '#36230f');
  g.fillStyle = tg;
  g.beginPath(); g.moveTo(ax - 12, ay); g.quadraticCurveTo(ax - 6, ay - 6, ax - 6, ay - 22); g.lineTo(ax - 5, ay - 46); g.lineTo(ax + 5, ay - 46); g.lineTo(ax + 6, ay - 22); g.quadraticCurveTo(ax + 6, ay - 6, ax + 13, ay); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1;
  for (let i = 0; i < 4; i++) { const x = ax - 4 + i * 2.6; g.beginPath(); g.moveTo(x, ay - 4); g.lineTo(x + (r() - 0.5) * 2, ay - 40); g.stroke(); }
  // foliage: many clustered leaf masses, darker underneath, lit from the upper left
  const [d0, d1, d2, d3] = dark ? ['#0e2416', '#173a22', '#24502f', '#3a6a40']
    : [['#1f3d18', '#2f5a22', '#4a7a2e', '#7aa448'], ['#243f16', '#365e1e', '#55822e', '#8aac4a'], ['#1c3a22', '#2c5530', '#457a40', '#72a05a']][variant % 3];
  const sc = 1 + (variant % 2) * 0.08;
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = r() * 26 * sc;
    blobs.push([ax + Math.cos(a) * d, ay - 70 * sc + Math.sin(a) * d * 0.75, (14 + r() * 10) * sc]);
  }
  blobs.sort((p, q) => q[1] - p[1]);
  for (const [x, y, rad] of blobs) { g.fillStyle = d0; g.beginPath(); g.arc(x + 2, y + 4, rad, 0, 7); g.fill(); }
  for (const [x, y, rad] of blobs) {
    const lg = g.createRadialGradient(x - rad * 0.4, y - rad * 0.5, 1, x, y, rad);
    lg.addColorStop(0, d3); lg.addColorStop(0.45, d2); lg.addColorStop(1, d1);
    g.fillStyle = lg; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  // leaf speckles and a few highlight flecks
  for (let i = 0; i < 70; i++) {
    const [x, y, rad] = blobs[Math.floor(r() * blobs.length)];
    const a = r() * 7, d = r() * rad;
    g.fillStyle = r() < 0.6 ? 'rgba(0,0,0,.18)' : d3;
    g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, 2.2, 1.3, a, 0, 7); g.fill();
  }
  return { canvas: cv, ax, ay };
}

/** A timber-framed cottage covering w×h tiles: stone footing, plaster walls, flower boxes, dormer, striped awning, shingled roof. */
export function houseProp(w: number, h: number, variant = 0): Prop {
  const wallH = 50, roofH = 52, over = 10, foot = 8;
  const cw = ((w + h) * TW) / 2 + over * 2 + 10, ch = ((w + h) * TH) / 2 + wallH + roofH + over + 20;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d')!;
  const fx = over + 5 + (h * TW) / 2, fy = wallH + roofH + 16;
  const T = { x: fx, y: fy }, R = { x: fx + (w * TW) / 2, y: fy + (w * TH) / 2 }, B = { x: fx + ((w - h) * TW) / 2, y: fy + ((w + h) * TH) / 2 }, L = { x: fx - (h * TW) / 2, y: fy + (h * TH) / 2 };
  type Pt = { x: number; y: number };
  const up = (p: Pt, d: number) => ({ x: p.x, y: p.y - d });
  const lerp = (a: Pt, b: Pt, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  const poly = (c: string | CanvasGradient, ...pts: Pt[]) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill(); };
  const line = (c: string, wd: number, a: Pt, b: Pt) => { g.strokeStyle = c; g.lineWidth = wd; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); };
  // shadow on the ground
  g.save(); g.filter = 'blur(4px)';
  poly('rgba(0,0,0,.4)', { x: L.x + 6, y: L.y + 6 }, { x: B.x + 10, y: B.y + 6 }, { x: R.x + 18, y: R.y + 4 }, R, B, L);
  g.restore();
  // stone footing
  poly('#5a544a', L, B, up(B, foot), up(L, foot));
  poly('#45403a', B, R, up(R, foot), up(B, foot));
  for (const [a, b] of [[L, B], [B, R]] as const) for (let k = 0.08; k < 1; k += 0.16) { const p = lerp(a, b, k); line('rgba(0,0,0,.35)', 1, up(p, 0), up(p, foot)); }
  // plaster walls with gradient (left face lit, right face shaded)
  const lw = g.createLinearGradient(L.x, 0, B.x, 0); lw.addColorStop(0, '#efe0bf'); lw.addColorStop(1, '#d6c29a');
  const rw = g.createLinearGradient(B.x, 0, R.x, 0); rw.addColorStop(0, '#b8a27a'); rw.addColorStop(1, '#9a8660');
  poly(lw, up(L, foot), up(B, foot), up(B, wallH), up(L, wallH));
  poly(rw, up(B, foot), up(R, foot), up(R, wallH), up(B, wallH));
  // timber frame: posts, rails and cross braces
  for (const [a, b] of [[L, B], [B, R]] as const) {
    line('#4a2e18', 3.2, up(a, wallH - 1), up(b, wallH - 1));
    line('#4a2e18', 3, up(a, foot + 1), up(b, foot + 1));
    line('#4a2e18', 2.4, up(a, wallH * 0.55), up(b, wallH * 0.55));
    const n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 34));
    for (let i = 0; i <= n; i++) line('#4a2e18', 3, up(lerp(a, b, i / n), foot), up(lerp(a, b, i / n), wallH));
    for (let i = 0; i < n; i++) if (i % 2 === 0) line('#5a381e', 2, up(lerp(a, b, i / n), wallH * 0.55), up(lerp(a, b, (i + 1) / n), wallH - 2));
  }
  // windows: frame, warm glow, mullions and shutters
  for (const [a, b, k1, k2] of [[L, B, 0.12, 0.3], [B, R, 0.18, 0.38], [B, R, 0.6, 0.8]] as const) {
    const p1 = lerp(a, b, k1), p2 = lerp(a, b, k2);
    poly('#3a2414', up(p1, 18), up(p2, 18), up(p2, 38), up(p1, 38));
    const wg = g.createLinearGradient(0, p1.y - 36, 0, p1.y - 20); wg.addColorStop(0, '#ffe7a0'); wg.addColorStop(1, '#d88a2a');
    poly(wg, up(lerp(p1, p2, 0.1), 20), up(lerp(p1, p2, 0.9), 20), up(lerp(p1, p2, 0.9), 36), up(lerp(p1, p2, 0.1), 36));
    line('#3a2414', 1.4, up(lerp(p1, p2, 0.5), 20), up(lerp(p1, p2, 0.5), 36));
    line('#3a2414', 1.4, up(lerp(p1, p2, 0.1), 28), up(lerp(p1, p2, 0.9), 28));
    poly('#6a3a22', up(lerp(p1, p2, -0.35), 17), up(lerp(p1, p2, -0.02), 17), up(lerp(p1, p2, -0.02), 39), up(lerp(p1, p2, -0.35), 39));
    poly('#6a3a22', up(lerp(p1, p2, 1.02), 17), up(lerp(p1, p2, 1.35), 17), up(lerp(p1, p2, 1.35), 39), up(lerp(p1, p2, 1.02), 39));
    // wooden flower box with bright blooms beneath each window
    poly('#5a351c', up(lerp(p1, p2, -0.15), 13), up(lerp(p1, p2, 1.15), 13), up(lerp(p1, p2, 1.15), 18), up(lerp(p1, p2, -0.15), 18));
    for (let fi = 0; fi < 4; fi++) {
      const fp = up(lerp(p1, p2, 0.08 + fi * 0.28), 19.5);
      ell(g, fp.x, fp.y, 2.3, 1.8, ['#e8545c', '#ffd052', '#f28cb4', '#94b8ff'][(fi + variant) % 4]);
    }
  }
  // striped red-and-cream market awning on alternate cottages
  if (variant % 2 === 1) {
    const a1 = up(lerp(L, B, 0.06), 40), a2 = up(lerp(L, B, 0.42), 40);
    for (let si = 0; si < 5; si++) {
      const s0 = lerp(a1, a2, si / 5), s1 = lerp(a1, a2, (si + 1) / 5);
      const col = si % 2 === 0 ? '#c4422c' : '#f4e6c6';
      poly(col, s0, s1, { x: s1.x - 7, y: s1.y + 10 }, { x: s0.x - 7, y: s0.y + 10 });
    }
  }
  // arched door with iron studs and a lantern
  const d1 = lerp(L, B, 0.44), d2 = lerp(L, B, 0.66);
  const dm = lerp(d1, d2, 0.5);
  g.fillStyle = '#2a180c';
  g.beginPath(); g.moveTo(d1.x, d1.y - foot); g.lineTo(d1.x, d1.y - 30); g.quadraticCurveTo(dm.x, dm.y - 44, d2.x, d2.y - 30); g.lineTo(d2.x, d2.y - foot); g.closePath(); g.fill();
  const dg = g.createLinearGradient(d1.x, 0, d2.x, 0); dg.addColorStop(0, '#7a4a26'); dg.addColorStop(1, '#4a2c14');
  g.fillStyle = dg;
  g.beginPath(); g.moveTo(d1.x + 2, d1.y - foot); g.lineTo(d1.x + 2, d1.y - 29); g.quadraticCurveTo(dm.x, dm.y - 41, d2.x - 2, d2.y - 29); g.lineTo(d2.x - 2, d2.y - foot); g.closePath(); g.fill();
  g.fillStyle = '#c9963c'; g.beginPath(); g.arc(d2.x - 5, d2.y - 20, 1.6, 0, 7); g.fill();
  const lan = up(lerp(L, B, 0.76), 34);
  const lgl = g.createRadialGradient(lan.x, lan.y, 0, lan.x, lan.y, 16); lgl.addColorStop(0, 'rgba(255,200,100,.7)'); lgl.addColorStop(1, 'rgba(255,200,100,0)');
  g.fillStyle = lgl; g.fillRect(lan.x - 16, lan.y - 16, 32, 32);
  g.fillStyle = '#2a1a0c'; g.fillRect(lan.x - 3, lan.y - 4, 6, 8); g.fillStyle = '#ffd27a'; g.fillRect(lan.x - 2, lan.y - 3, 4, 5);
  // hipped roof with overhang: shingle rows on each face
  const o = (p: Pt, dx: number, dy: number) => ({ x: p.x + dx, y: p.y - wallH + dy });
  const rT = o(T, 0, -over), rR = o(R, over * 1.6, 0), rB = o(B, 0, over), rL = o(L, -over * 1.6, 0);
  const apex = { x: (rT.x + rB.x) / 2, y: (rT.y + rB.y) / 2 - roofH };
  const faces: [Pt, Pt, string, string][] = [[rL, rT, '#8a3a1c', '#5a220e'], [rT, rR, '#a2481f', '#6a2a10'], [rL, rB, '#c4622a', '#8a3a16'], [rB, rR, '#a84e22', '#6e2e10']];
  for (const [a, b, c1, c2] of faces) {
    const fg = g.createLinearGradient(apex.x, apex.y, (a.x + b.x) / 2, (a.y + b.y) / 2); fg.addColorStop(0, c2); fg.addColorStop(1, c1);
    poly(fg, a, b, apex);
    // scalloped shingle rows
    g.save(); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(apex.x, apex.y); g.closePath(); g.clip();
    for (let k = 0.1; k < 1; k += 0.1) {
      const p = lerp(a, apex, k), q = lerp(b, apex, k);
      const n = Math.max(4, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / 7));
      for (let i = 0; i < n; i++) {
        const c = lerp(p, q, (i + (Math.round(k * 10) % 2 ? 0.5 : 0)) / n);
        g.fillStyle = 'rgba(40,10,0,.32)'; g.beginPath(); g.ellipse(c.x, c.y + 1.5, 3.6, 2.4, 0, 0, Math.PI); g.fill();
        g.fillStyle = 'rgba(255,190,130,.14)'; g.beginPath(); g.ellipse(c.x - 0.8, c.y - 0.4, 2.2, 1, 0, Math.PI, 0); g.fill();
      }
    }
    g.restore();
  }
  // ridge lines and eaves
  g.lineCap = 'round';
  for (const c of [rL, rT, rR, rB]) line('#3a1608', 2.4, c, apex);
  line('#2a1208', 3, rL, rB); line('#2a1208', 3, rB, rR);
  // cozy attic dormer window on the sunlit front-left roof slope
  const dm0 = lerp(lerp(rL, rB, 0.5), apex, 0.48);
  poly('#4a2c16', { x: dm0.x - 10, y: dm0.y + 6 }, { x: dm0.x + 10, y: dm0.y + 6 }, { x: dm0.x + 10, y: dm0.y - 10 }, { x: dm0.x - 10, y: dm0.y - 10 });
  poly('#efe0bf', { x: dm0.x - 8, y: dm0.y + 5 }, { x: dm0.x + 8, y: dm0.y + 5 }, { x: dm0.x + 8, y: dm0.y - 9 }, { x: dm0.x - 8, y: dm0.y - 9 });
  poly('#ffdc82', { x: dm0.x - 5, y: dm0.y + 3 }, { x: dm0.x + 5, y: dm0.y + 3 }, { x: dm0.x + 5, y: dm0.y - 6 }, { x: dm0.x - 5, y: dm0.y - 6 });
  line('#3a2414', 1.2, { x: dm0.x, y: dm0.y - 6 }, { x: dm0.x, y: dm0.y + 3 });
  poly('#9a3e1c', { x: dm0.x - 13, y: dm0.y - 8 }, { x: dm0.x, y: dm0.y - 21 }, { x: dm0.x + 13, y: dm0.y - 8 });
  line('#3a1608', 1.8, { x: dm0.x - 13, y: dm0.y - 8 }, { x: dm0.x, y: dm0.y - 21 });
  line('#3a1608', 1.8, { x: dm0.x, y: dm0.y - 21 }, { x: dm0.x + 13, y: dm0.y - 8 });
  // stone chimney with a wisp of smoke
  const cp = lerp(rT, rR, 0.42);
  const cx = cp.x, cy = cp.y - 6;
  poly('#6a645a', { x: cx - 7, y: cy - 30 }, { x: cx + 1, y: cy - 30 }, { x: cx + 1, y: cy + 8 }, { x: cx - 7, y: cy + 8 });
  poly('#4a463e', { x: cx + 1, y: cy - 30 }, { x: cx + 7, y: cy - 28 }, { x: cx + 7, y: cy + 10 }, { x: cx + 1, y: cy + 8 });
  poly('#3a3630', { x: cx - 8, y: cy - 32 }, { x: cx + 8, y: cy - 30 }, { x: cx + 8, y: cy - 27 }, { x: cx - 8, y: cy - 29 });
  for (let i = 0; i < 3; i++) { const sg = g.createRadialGradient(cx + i * 3, cy - 38 - i * 7, 0, cx + i * 3, cy - 38 - i * 7, 7 + i * 2); sg.addColorStop(0, 'rgba(210,210,210,.35)'); sg.addColorStop(1, 'rgba(210,210,210,0)'); g.fillStyle = sg; g.fillRect(cx - 20, cy - 70, 50, 50); }
  return { canvas: cv, ax: B.x, ay: B.y };
}

/** A weathered wooden signpost with two carved arrow boards. */
export function signProp(): Prop {
  const w = 64, h = 76, ax = 32, ay = 68;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const sh = g.createRadialGradient(ax + 3, ay, 0, ax + 3, ay, 18);
  sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.beginPath(); g.ellipse(ax + 3, ay, 18, 6, 0, 0, 7); g.fill();
  // post with bark shading, set in a few stones
  const pg = g.createLinearGradient(ax - 3, 0, ax + 3, 0); pg.addColorStop(0, '#8a6038'); pg.addColorStop(1, '#3e2812');
  g.fillStyle = pg; g.fillRect(ax - 3, 10, 6, ay - 10);
  for (const [x, y, r] of [[-6, 0, 4], [5, 1, 3.5], [0, 2, 3]]) { ell(g, ax + x, ay + y - 1, r, r * 0.6, '#6a645a'); ell(g, ax + x - 0.8, ay + y - 1.8, r * 0.6, r * 0.3, '#8f887c'); }
  // two arrow boards pointing different ways
  const board = (y: number, dir: 1 | -1, len: number, tilt: number) => {
    g.save(); g.translate(ax, y); g.rotate(tilt);
    const x0 = dir > 0 ? -6 : 6, x1 = x0 + dir * len;
    const bg = g.createLinearGradient(0, -6, 0, 6); bg.addColorStop(0, '#c89a5c'); bg.addColorStop(1, '#7a5228');
    g.fillStyle = '#2a1a0a';
    g.beginPath(); g.moveTo(x0, -7); g.lineTo(x1 - dir * 6, -7); g.lineTo(x1 + dir * 1, 0); g.lineTo(x1 - dir * 6, 7); g.lineTo(x0, 7); g.closePath(); g.fill();
    g.fillStyle = bg;
    g.beginPath(); g.moveTo(x0 + dir, -5.6); g.lineTo(x1 - dir * 6.5, -5.6); g.lineTo(x1 - dir * 0.8, 0); g.lineTo(x1 - dir * 6.5, 5.6); g.lineTo(x0 + dir, 5.6); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(70,40,15,.55)'; g.lineWidth = 0.8;
    for (const yy of [-2.5, 1, 3.6]) { g.beginPath(); g.moveTo(x0 + dir * 2, yy); g.lineTo(x1 - dir * 8, yy + 0.4); g.stroke(); }
    g.fillStyle = '#3a2410';
    for (let i = 0; i < 4; i++) g.fillRect(x0 + dir * (5 + i * 4.5) - 1.2, -1.6, 2.4, 3.2);
    g.fillStyle = '#c8c0b0'; g.beginPath(); g.arc(dir > 0 ? x0 + 2.5 : x0 - 2.5, 0, 1.1, 0, 7); g.fill();
    g.restore();
  };
  board(20, 1, 26, -0.06);
  board(34, -1, 22, 0.05);
  // a cap on the post and a tuft of grass at its foot
  g.fillStyle = '#2e1d0c'; g.fillRect(ax - 4, 8, 8, 3);
  g.lineCap = 'round';
  for (let i = 0; i < 8; i++) { g.strokeStyle = i % 2 ? '#4f7a2c' : '#6a9438'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(ax - 6 + i * 1.6, ay - 1); g.lineTo(ax - 8 + i * 2.2, ay - 7 - (i % 3) * 2); g.stroke(); }
  return { canvas: cv, ax, ay };
}

/** A leaning coconut palm. */
export function palmProp(variant: number): Prop {
  const w = 90, h = 120, ax = 40, ay = 110;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax + 6, ay, 22, 8, 'rgba(0,0,0,.22)');
  const lean = variant % 2 ? 1 : -1;
  const topX = ax + lean * 14, topY = ay - 72;
  g.strokeStyle = '#8a6a3a'; g.lineWidth = 8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(ax, ay - 2); g.quadraticCurveTo(ax + lean * 2, ay - 40, topX, topY); g.stroke();
  g.strokeStyle = '#6e5230'; g.lineWidth = 2;
  for (let i = 1; i < 7; i++) { const t = i / 7; const x = ax + (topX - ax) * t * t, y = ay - 2 + (topY - ay + 2) * t; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y + 1); g.stroke(); }
  const leaf = (ang: number, len: number, c: string) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(topX, topY);
    const ex = topX + Math.cos(ang) * len, ey = topY + Math.sin(ang) * len * 0.6 + len * 0.25;
    g.quadraticCurveTo(topX + Math.cos(ang - 0.3) * len * 0.6, topY + Math.sin(ang - 0.3) * len * 0.5 - 10, ex, ey);
    g.quadraticCurveTo(topX + Math.cos(ang + 0.3) * len * 0.5, topY + Math.sin(ang + 0.3) * len * 0.4, topX, topY);
    g.fill();
  };
  for (const [a, l, c] of [[3.4, 36, '#2f7a3a'], [-0.2, 36, '#2f7a3a'], [4.2, 30, '#3d9446'], [5.3, 30, '#3d9446'], [2.6, 32, '#4aa852'], [0.6, 32, '#4aa852']] as [number, number, string][]) leaf(a, l, c);
  ell(g, topX - 3, topY + 4, 4, 4, '#6e4a24'); ell(g, topX + 4, topY + 5, 4, 4, '#7d5630');
  return { canvas: cv, ax, ay };
}

/** A dungeon entrance: a carved stone archway over a stair into the dark (sea-worn and pale on the coast). */
export function gateProp(coast = false): Prop {
  const w = 120, h = 120, ax = 60, ay = 108;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const [s1, s2, s3] = coast ? ['#d6ccb4', '#a89c84', '#7a7060'] : ['#8e9288', '#6a6e66', '#44473f'];
  const moss = coast ? ['#4f9a94', '#7fc4b8'] : ['#3f6a24', '#6a9438'];
  const glowC = coast ? '120,230,255' : '255,170,80';
  const sh = g.createRadialGradient(ax + 4, ay, 0, ax + 4, ay, 52);
  sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.beginPath(); g.ellipse(ax + 4, ay, 52, 15, 0, 0, 7); g.fill();
  // the dark mouth with a faint glow rising from below
  const mouth = () => { g.beginPath(); g.moveTo(ax - 24, ay - 2); g.lineTo(ax - 24, ay - 46); g.quadraticCurveTo(ax, ay - 76, ax + 24, ay - 46); g.lineTo(ax + 24, ay - 2); g.closePath(); };
  mouth(); g.fillStyle = '#07040a'; g.fill();
  g.save(); mouth(); g.clip();
  const mg = g.createRadialGradient(ax, ay - 4, 2, ax, ay - 4, 40);
  mg.addColorStop(0, `rgba(${glowC},.55)`); mg.addColorStop(1, `rgba(${glowC},0)`);
  g.fillStyle = mg; g.fillRect(ax - 30, ay - 80, 60, 80);
  // steps going down, lit from the bottom
  for (let i = 0; i < 6; i++) {
    const y = ay - 4 - i * 6, inset = i * 2.4;
    g.fillStyle = `rgba(${glowC},${0.28 - i * 0.04})`; g.fillRect(ax - 22 + inset, y - 2, 44 - inset * 2, 2);
    g.fillStyle = `rgba(40,30,30,${0.9 - i * 0.12})`; g.fillRect(ax - 22 + inset, y, 44 - inset * 2, 3.5);
  }
  g.restore();
  // pillars and arch made of individual blocks
  const block = (x: number, y: number, bw: number, bh: number) => {
    const bg = g.createLinearGradient(x, y, x + bw, y + bh); bg.addColorStop(0, s1); bg.addColorStop(1, s2);
    g.fillStyle = s3; g.beginPath(); g.roundRect(x, y, bw, bh, 2); g.fill();
    g.fillStyle = bg; g.beginPath(); g.roundRect(x + 0.6, y + 0.6, bw - 1.6, bh - 1.8, 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 1.5, y + 1.2, bw - 4, 1.4);
  };
  for (let i = 0; i < 5; i++) { block(ax - 36, ay - 10 - i * 9.5, 13, 10); block(ax + 23, ay - 10 - i * 9.5, 13, 10); }
  // pillar side faces in shadow
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(ax + 33, ay - 56, 3, 56);
  // voussoirs along the arch
  const N = 9;
  for (let i = 0; i < N; i++) {
    const t0 = Math.PI + (i / N) * Math.PI, t1 = Math.PI + ((i + 1) / N) * Math.PI;
    const R1 = 30, R2 = 42, cy = ay - 50;
    const p = (t: number, r: number) => ({ x: ax + Math.cos(t) * r, y: cy + Math.sin(t) * r * 0.9 });
    const a1 = p(t0 + 0.02, R1), a2 = p(t1 - 0.02, R1), b2 = p(t1 - 0.02, R2), b1 = p(t0 + 0.02, R2);
    const vg = g.createLinearGradient(a1.x, a1.y, b2.x, b2.y); vg.addColorStop(0, s2); vg.addColorStop(1, s1);
    g.fillStyle = s3; g.beginPath(); g.moveTo(a1.x, a1.y + 1); g.lineTo(a2.x, a2.y + 1); g.lineTo(b2.x, b2.y + 1); g.lineTo(b1.x, b1.y + 1); g.closePath(); g.fill();
    g.fillStyle = vg; g.beginPath(); g.moveTo(a1.x, a1.y); g.lineTo(a2.x, a2.y); g.lineTo(b2.x, b2.y); g.lineTo(b1.x, b1.y); g.closePath(); g.fill();
  }
  // keystone with a carved beast-eye rune that glows
  const kx = ax, ky = ay - 50 - 37;
  g.fillStyle = s3; g.beginPath(); g.moveTo(kx - 7, ky - 6); g.lineTo(kx + 7, ky - 6); g.lineTo(kx + 5, ky + 9); g.lineTo(kx - 5, ky + 9); g.closePath(); g.fill();
  g.fillStyle = s1; g.beginPath(); g.moveTo(kx - 6, ky - 5); g.lineTo(kx + 6, ky - 5); g.lineTo(kx + 4.2, ky + 8); g.lineTo(kx - 4.2, ky + 8); g.closePath(); g.fill();
  const rg = g.createRadialGradient(kx, ky + 1.5, 0, kx, ky + 1.5, 9); rg.addColorStop(0, `rgba(${glowC},.9)`); rg.addColorStop(1, `rgba(${glowC},0)`);
  g.fillStyle = rg; g.fillRect(kx - 10, ky - 8, 20, 20);
  g.fillStyle = coast ? '#d8fbff' : '#ffe2a0'; g.beginPath(); g.ellipse(kx, ky + 1.5, 3, 1.6, 0, 0, 7); g.fill();
  g.fillStyle = '#1a0e06'; g.beginPath(); g.ellipse(kx, ky + 1.5, 0.9, 1.5, 0, 0, 7); g.fill();
  // cracks, moss and hanging vines
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1;
  for (const [x1, y1, x2, y2] of [[-33, -40, -28, -30], [26, -24, 31, -16], [-8, -82, -3, -74]]) { g.beginPath(); g.moveTo(ax + x1, ay + y1); g.lineTo(ax + (x1 + x2) / 2 + 2, ay + (y1 + y2) / 2); g.lineTo(ax + x2, ay + y2); g.stroke(); }
  let sd = coast ? 7 : 3; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const [x, y, rad] of [[-34, -54, 6], [-24, -72, 5], [-12, -86, 5], [14, -84, 6], [28, -66, 5], [34, -8, 5], [-36, -6, 6], [36, -48, 4]]) {
    for (let i = 0; i < 5; i++) ell(g, ax + x + (r() - 0.5) * rad * 1.4, ay + y + (r() - 0.5) * rad * 0.8, rad * (0.4 + r() * 0.5), rad * (0.3 + r() * 0.3), moss[i % 2]);
  }
  g.strokeStyle = moss[0]; g.lineWidth = 1.4; g.lineCap = 'round';
  for (const [x, len] of [[-20, 18], [-10, 12], [12, 16], [20, 10]]) { const y0 = ay - 50 - Math.sqrt(Math.max(0, 900 - x * x)) * 0.9 - 2; g.beginPath(); g.moveTo(ax + x, y0); g.quadraticCurveTo(ax + x + 2, y0 + len / 2, ax + x - 1, y0 + len); g.stroke(); }
  return { canvas: cv, ax, ay };
}

/** A carved standing stone with a glowing rune, used for fast travel. */
export function waystoneProp(): Prop {
  const w = 80, h = 116, ax = 40, ay = 106;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  // soft blue light pooled on the ground
  const pool = g.createRadialGradient(ax, ay - 2, 0, ax, ay - 2, 38);
  pool.addColorStop(0, 'rgba(110,220,255,.35)'); pool.addColorStop(1, 'rgba(110,220,255,0)');
  g.fillStyle = pool; g.beginPath(); g.ellipse(ax, ay - 2, 38, 13, 0, 0, 7); g.fill();
  // stepped stone base
  ell(g, ax, ay + 1, 26, 9, 'rgba(0,0,0,.4)');
  ell(g, ax, ay - 1, 24, 8.5, '#4c4e52'); ell(g, ax, ay - 4, 23, 8, '#7a7f86');
  ell(g, ax, ay - 6, 17, 6, '#5a5e64'); ell(g, ax, ay - 8.5, 16, 5.6, '#8c929a');
  // the monolith: lit left face, shaded right face, chipped edges
  const lf = g.createLinearGradient(ax - 14, 0, ax, 0); lf.addColorStop(0, '#9aa3ad'); lf.addColorStop(1, '#7d868f');
  g.fillStyle = lf;
  g.beginPath(); g.moveTo(ax - 13, ay - 9); g.lineTo(ax - 11, ay - 64); g.lineTo(ax - 5, ay - 78); g.lineTo(ax + 1, ay - 84); g.lineTo(ax + 1, ay - 9); g.closePath(); g.fill();
  const rf = g.createLinearGradient(ax, 0, ax + 14, 0); rf.addColorStop(0, '#5e666f'); rf.addColorStop(1, '#3e444b');
  g.fillStyle = rf;
  g.beginPath(); g.moveTo(ax + 1, ay - 9); g.lineTo(ax + 1, ay - 84); g.lineTo(ax + 8, ay - 74); g.lineTo(ax + 12, ay - 62); g.lineTo(ax + 13, ay - 9); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1;
  for (const [x1, y1, x2, y2] of [[-10, -40, -6, -34], [6, -56, 10, -50], [-4, -22, -8, -16]]) { g.beginPath(); g.moveTo(ax + x1, ay + y1); g.lineTo(ax + x2, ay + y2); g.stroke(); }
  // glowing rune carved down the face
  const halo = g.createRadialGradient(ax - 5, ay - 46, 1, ax - 5, ay - 46, 24);
  halo.addColorStop(0, 'rgba(140,235,255,.85)'); halo.addColorStop(1, 'rgba(140,235,255,0)');
  g.fillStyle = halo; g.fillRect(ax - 30, ay - 72, 50, 52);
  g.strokeStyle = '#e6fdff'; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(ax - 5, ay - 64); g.lineTo(ax - 5, ay - 28);
  g.moveTo(ax - 11, ay - 56); g.lineTo(ax - 5, ay - 50); g.lineTo(ax + 1, ay - 56);
  g.moveTo(ax - 10, ay - 38); g.lineTo(ax - 5, ay - 43); g.lineTo(ax, ay - 38);
  g.stroke();
  g.fillStyle = '#e6fdff'; g.beginPath(); g.arc(ax - 5, ay - 68, 1.8, 0, 7); g.fill();
  // floating motes of light
  for (const [x, y, rr] of [[-18, -70, 1.4], [16, -80, 1.2], [-14, -92, 1], [20, -50, 1.3], [-22, -36, 1]]) {
    const m = g.createRadialGradient(ax + x, ay + y, 0, ax + x, ay + y, rr * 4); m.addColorStop(0, 'rgba(200,250,255,.95)'); m.addColorStop(1, 'rgba(200,250,255,0)');
    g.fillStyle = m; g.fillRect(ax + x - rr * 4, ay + y - rr * 4, rr * 8, rr * 8);
  }
  // moss creeping up the base
  for (const [x, y, r2] of [[-12, -12, 4], [10, -11, 3.5], [-6, -16, 3]]) { ell(g, ax + x, ay + y, r2, r2 * 0.55, '#3f6a24'); ell(g, ax + x - 0.8, ay + y - 0.8, r2 * 0.6, r2 * 0.3, '#6a9438'); }
  return { canvas: cv, ax, ay };
}

/** Highland pine tree (cool blue-green needles) or volcanic ember-charred tree. */
export function biomeTreeProp(theme: string, variant: number): Prop {
  if (theme === 'sanctum') return crystalProp(variant);
  const w = 92, h = 132, ax = 46, ay = 120;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const sh = g.createRadialGradient(ax + 4, ay, 0, ax + 4, ay, 30);
  sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.beginPath(); g.ellipse(ax + 4, ay, 30, 10, 0, 0, 7); g.fill();
  g.fillStyle = theme === 'volcanic' ? '#2c1e1a' : '#563c24';
  g.fillRect(ax - 5, ay - 36, 10, 36);
  const tiers = theme === 'volcanic'
    ? [['#38201c', '#582e20', '#964222'], ['#2a1816', '#4a241c', '#d86628']][variant % 2]
    : [['#204440', '#34685e', '#5ca092'], ['#284c44', '#3d7062', '#70b4a4']][variant % 2];
  for (let t = 0; t < 3; t++) {
    const bw = 34 - t * 6, topY = ay - 56 - t * 22, botY = ay - 22 - t * 20;
    const gr = g.createLinearGradient(ax - bw, topY, ax + bw, botY);
    gr.addColorStop(0, tiers[2]); gr.addColorStop(0.55, tiers[1]); gr.addColorStop(1, tiers[0]);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(ax, topY); g.lineTo(ax + bw, botY); g.quadraticCurveTo(ax, botY + 6, ax - bw, botY); g.closePath(); g.fill();
  }
  return { canvas: cv, ax, ay };
}

/** Glowing starlight crystal spire for Astral Sanctum. */
export function crystalProp(variant: number): Prop {
  const w = 80, h = 124, ax = 40, ay = 112;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const [c1, c2, glow] = variant % 2 ? ['#b088ff', '#48288a', '170,120,255'] : ['#7ce0ff', '#1e4e8c', '120,220,255'];
  const halo = g.createRadialGradient(ax, ay - 38, 2, ax, ay - 38, 36);
  halo.addColorStop(0, `rgba(${glow},.45)`); halo.addColorStop(1, `rgba(${glow},0)`);
  g.fillStyle = halo; g.fillRect(0, 0, w, h);
  ell(g, ax, ay, 24, 9, 'rgba(0,0,0,.4)');
  const spike = (ox: number, sw: number, sh: number) => {
    const gr = g.createLinearGradient(ax + ox - sw, ay - sh, ax + ox + sw, ay);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(ax + ox, ay - sh); g.lineTo(ax + ox + sw, ay - 12); g.lineTo(ax + ox, ay); g.lineTo(ax + ox - sw, ay - 12); g.closePath(); g.fill();
  };
  spike(-11, 8, 56); spike(12, 7, 48); spike(0, 12, 86);
  return { canvas: cv, ax, ay };
}

/** Weathered ancient stone pillar for 'R' ruin tiles. */
export function ruinPillarProp(theme: string): Prop {
  const w = 72, h = 104, ax = 36, ay = 94;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const [s1, s2, rune] = theme === 'sanctum' ? ['#6c6096', '#383058', '#c8b4ff']
    : theme === 'volcanic' ? ['#5a4c48', '#2e2422', '#ff8a3a'] : ['#9a9688', '#545048', '#8ad8a0'];
  ell(g, ax + 2, ay, 22, 8, 'rgba(0,0,0,.4)');
  g.fillStyle = s2; g.fillRect(ax - 12, ay - 62, 24, 62);
  g.fillStyle = s1; g.fillRect(ax - 12, ay - 62, 13, 62);
  g.fillStyle = s1; g.fillRect(ax - 15, ay - 66, 30, 7);
  g.fillStyle = s2; g.fillRect(ax - 14, ay - 8, 28, 8);
  g.fillStyle = rune; g.fillRect(ax - 2, ay - 46, 4, 20);
  return { canvas: cv, ax, ay };
}

/** Road signpost / gate marker placed beside regional warps. */
export function warpMarkerProp(locked: boolean): Prop {
  const w = 64, h = 64, ax = 32, ay = 52;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const col = locked ? '240,120,90' : '120,235,255';
  const gr = g.createRadialGradient(ax, ay - 14, 2, ax, ay - 14, 24);
  gr.addColorStop(0, `rgba(${col},.65)`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = locked ? '#7a4a3a' : '#7ae8ff';
  g.beginPath(); g.moveTo(ax, ay - 30); g.lineTo(ax + 10, ay - 16); g.lineTo(ax, ay - 4); g.lineTo(ax - 10, ay - 16); g.closePath(); g.fill();
  g.strokeStyle = '#1c120b'; g.lineWidth = 1.5; g.stroke();
  return { canvas: cv, ax, ay };
}

/** Carved timber-and-iron town streetlamp with a glowing golden lantern. */
export function lampProp(): Prop {
  const w = 64, h = 92, ax = 28, ay = 82;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  // soft ground shadow + warm light pool
  const sh = g.createRadialGradient(ax, ay, 0, ax, ay, 16);
  sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.beginPath(); g.ellipse(ax, ay, 16, 6, 0, 0, 7); g.fill();
  const pool = g.createRadialGradient(ax + 12, ay - 2, 0, ax + 12, ay - 2, 26);
  pool.addColorStop(0, 'rgba(255,210,110,.32)'); pool.addColorStop(1, 'rgba(255,210,110,0)');
  g.fillStyle = pool; g.beginPath(); g.ellipse(ax + 12, ay - 2, 26, 10, 0, 0, 7); g.fill();
  // stone base & timber post
  ell(g, ax, ay - 1, 7, 3.2, '#5a564e');
  const pg = g.createLinearGradient(ax - 3, 0, ax + 3, 0); pg.addColorStop(0, '#785230'); pg.addColorStop(1, '#342010');
  g.fillStyle = pg; g.fillRect(ax - 3, ay - 62, 6, 61);
  // iron cross-arm + brace
  g.fillStyle = '#3a2414'; g.fillRect(ax - 3, ay - 62, 21, 4.5);
  g.strokeStyle = '#3a2414'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax + 2, ay - 48); g.lineTo(ax + 12, ay - 58); g.stroke();
  // hanging lantern + halo
  const lx = ax + 15, ly = ay - 50;
  const halo = g.createRadialGradient(lx, ly, 1, lx, ly, 18);
  halo.addColorStop(0, 'rgba(255,224,126,.85)'); halo.addColorStop(1, 'rgba(255,190,80,0)');
  g.fillStyle = halo; g.fillRect(lx - 18, ly - 18, 36, 36);
  g.fillStyle = '#2a1a0e'; g.fillRect(lx - 4, ly - 7, 8, 13);
  g.fillStyle = '#ffe082'; g.fillRect(lx - 2.6, ly - 5, 5.2, 9);
  g.fillStyle = '#fff9d6'; g.fillRect(lx - 1.2, ly - 3, 2.4, 5);
  return { canvas: cv, ax, ay };
}

/** Stacked wooden cargo crates and an oak barrel for cottages and harbor docks. */
export function cratesProp(): Prop {
  const w = 64, h = 52, ax = 32, ay = 42;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 1, 22, 7, 'rgba(0,0,0,.35)');
  const crate = (x: number, y: number, sz: number) => {
    g.fillStyle = '#4a2e16'; g.fillRect(x - sz / 2 - 1, y - sz - 1, sz + 2, sz + 2);
    const cg = g.createLinearGradient(x - sz / 2, y - sz, x + sz / 2, y);
    cg.addColorStop(0, '#b07b46'); cg.addColorStop(1, '#6e4724');
    g.fillStyle = cg; g.fillRect(x - sz / 2, y - sz, sz, sz);
    g.strokeStyle = '#4a2e16'; g.lineWidth = 1.4;
    g.strokeRect(x - sz / 2 + 1.5, y - sz + 1.5, sz - 3, sz - 3);
    g.beginPath(); g.moveTo(x - sz / 2 + 2, y - sz + 2); g.lineTo(x + sz / 2 - 2, y - 2); g.stroke();
  };
  crate(ax - 7, ay, 16);
  crate(ax + 9, ay + 2, 14);
  crate(ax - 2, ay - 15, 13);
  return { canvas: cv, ax, ay };
}

/** Raised stone-bordered flower bed bursting with colorful blossoms. */
export function flowerBedProp(): Prop {
  const w = 68, h = 36, ax = 34, ay = 26;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 2, 26, 8, 'rgba(0,0,0,.3)');
  g.fillStyle = '#6c685e'; g.beginPath(); g.roundRect(ax - 24, ay - 8, 48, 14, 5); g.fill();
  g.strokeStyle = '#3a3832'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#48742c'; g.beginPath(); g.roundRect(ax - 20, ay - 6, 40, 9, 3); g.fill();
  const cols = ['#ec545c', '#ffd44e', '#f28cb8', '#8ab4ff', '#fff0b8'];
  for (let i = 0; i < 12; i++) {
    const fx = ax - 16 + (i % 6) * 6.4 + (i >= 6 ? 2 : 0);
    const fy = ay - 4 + (i >= 6 ? 3 : -2);
    ell(g, fx, fy, 2.6, 2.2, cols[i % cols.length]);
    ell(g, fx, fy - 0.3, 1, 0.8, '#fff7cc');
  }
  return { canvas: cv, ax, ay };
}

/** Roofed wooden town noticeboard with pinned parchment notices. */
export function noticeboardProp(): Prop {
  const w = 64, h = 76, ax = 32, ay = 66;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 1, 20, 6, 'rgba(0,0,0,.38)');
  g.fillStyle = '#4a2e16'; g.fillRect(ax - 15, ay - 42, 5, 42); g.fillRect(ax + 10, ay - 42, 5, 42);
  g.fillStyle = '#7c522c'; g.fillRect(ax - 18, ay - 44, 36, 24);
  g.strokeStyle = '#3a2210'; g.lineWidth = 2; g.strokeRect(ax - 18, ay - 44, 36, 24);
  // pinned parchment notes
  g.fillStyle = '#f2e2bc'; g.fillRect(ax - 13, ay - 40, 10, 12); g.fillRect(ax + 1, ay - 38, 12, 14);
  g.fillStyle = '#c4422c'; g.beginPath(); g.arc(ax - 8, ay - 39, 1.4, 0, 7); g.arc(ax + 7, ay - 37, 1.4, 0, 7); g.fill();
  // shingled little roof
  g.fillStyle = '#9a3e1c'; g.beginPath(); g.moveTo(ax - 23, ay - 43); g.lineTo(ax, ay - 56); g.lineTo(ax + 23, ay - 43); g.closePath(); g.fill();
  g.strokeStyle = '#3a1608'; g.lineWidth = 1.8; g.stroke();
  return { canvas: cv, ax, ay };
}

// ------------------------------------------------------------------ 3x Expansion: Diverse Fantasy Buildings & Interactive Props

/** Grand Tamer's Tavern / Guildhall (2x2): timber-framed hall, slate-blue gabled roof, glowing windows, hanging golden crest. */
export function tavernProp(): Prop {
  const w = 220, h = 210, ax = 110, ay = 186;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 4, 86, 36, 'rgba(0,0,0,.38)');
  // stone foundation + cream plaster isometric walls
  const drawWall = (x0: number, y0: number, x1: number, y1: number, wallH: number, c1: string, c2: string) => {
    const gr = g.createLinearGradient(x0, y0 - wallH, x1, y1);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x1, y1 - wallH); g.lineTo(x0, y0 - wallH); g.closePath(); g.fill();
    g.strokeStyle = '#3a2210'; g.lineWidth = 2.2; g.stroke();
  };
  drawWall(ax - 68, ay - 26, ax, ay + 6, 70, '#e8d5b0', '#c4aa82');
  drawWall(ax, ay + 6, ax + 68, ay - 26, 70, '#c8b08a', '#967c5a');
  // half-timber beams
  g.strokeStyle = '#4a2b14'; g.lineWidth = 4;
  for (const t of [0.33, 0.66]) {
    g.beginPath(); g.moveTo(ax - 68 * t, ay + 6 - 32 * t); g.lineTo(ax - 68 * t, ay - 64 - 32 * t); g.stroke();
    g.beginPath(); g.moveTo(ax + 68 * t, ay + 6 - 32 * t); g.lineTo(ax + 68 * t, ay - 64 - 32 * t); g.stroke();
  }
  // arched doorway & warm glowing windows
  g.fillStyle = '#4a2a12'; g.beginPath(); g.roundRect(ax - 38, ay - 46, 20, 34, [10, 10, 0, 0]); g.fill();
  g.strokeStyle = '#e2b85c'; g.lineWidth = 1.6; g.stroke();
  for (const [wx, wy] of [[ax - 56, ay - 62], [ax - 18, ay - 52], [ax + 18, ay - 52], [ax + 44, ay - 62]]) {
    g.fillStyle = '#ffdf88'; g.fillRect(wx, wy, 14, 16);
    g.strokeStyle = '#4a2a12'; g.lineWidth = 1.8; g.strokeRect(wx, wy, 14, 16);
  }
  // steep slate-blue guildhall roof + stone chimney
  g.fillStyle = '#5c5852'; g.fillRect(ax + 24, ay - 148, 16, 44);
  g.strokeStyle = '#282420'; g.lineWidth = 2; g.strokeRect(ax + 24, ay - 148, 16, 44);
  const roofL = g.createLinearGradient(ax - 76, ay - 145, ax, ay - 55);
  roofL.addColorStop(0, '#446894'); roofL.addColorStop(1, '#263d5c');
  g.fillStyle = roofL;
  g.beginPath(); g.moveTo(ax - 78, ay - 92); g.lineTo(ax, ay - 156); g.lineTo(ax, ay - 60); g.closePath(); g.fill();
  g.strokeStyle = '#18263a'; g.lineWidth = 2.4; g.stroke();
  const roofR = g.createLinearGradient(ax, ay - 156, ax + 78, ay - 92);
  roofR.addColorStop(0, '#36547a'); roofR.addColorStop(1, '#1b2e47');
  g.fillStyle = roofR;
  g.beginPath(); g.moveTo(ax, ay - 156); g.lineTo(ax + 78, ay - 92); g.lineTo(ax, ay - 60); g.closePath(); g.fill();
  g.stroke();
  // golden crest banner on gable
  g.fillStyle = '#c0392b'; g.beginPath(); g.moveTo(ax - 8, ay - 122); g.lineTo(ax + 8, ay - 122); g.lineTo(ax + 8, ay - 96); g.lineTo(ax, ay - 88); g.lineTo(ax - 8, ay - 96); g.closePath(); g.fill();
  g.strokeStyle = '#f5d98c'; g.lineWidth = 1.6; g.stroke();
  ell(g, ax, ay - 108, 4.5, 4.5, '#ffe07a');
  return { canvas: cv, ax, ay };
}

/** Blacksmith Forge Hall (2x2): dark basalt walls, glowing molten furnace hearth, smoking brick stack, iron awning. */
export function forgeHallProp(): Prop {
  const w = 220, h = 200, ax = 110, ay = 176;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 4, 84, 34, 'rgba(0,0,0,.42)');
  // dark stone masonry walls
  g.fillStyle = '#56504b';
  g.beginPath(); g.moveTo(ax - 66, ay - 24); g.lineTo(ax, ay + 6); g.lineTo(ax, ay - 60); g.lineTo(ax - 66, ay - 90); g.closePath(); g.fill();
  g.strokeStyle = '#24201c'; g.lineWidth = 2.2; g.stroke();
  g.fillStyle = '#3f3a36';
  g.beginPath(); g.moveTo(ax, ay + 6); g.lineTo(ax + 66, ay - 24); g.lineTo(ax + 66, ay - 90); g.lineTo(ax, ay - 60); g.closePath(); g.fill(); g.stroke();
  // glowing molten hearth arch
  const fire = g.createRadialGradient(ax - 30, ay - 22, 2, ax - 30, ay - 22, 24);
  fire.addColorStop(0, '#fff4b0'); fire.addColorStop(0.45, '#ff8a2a'); fire.addColorStop(1, '#8a2208');
  g.fillStyle = fire;
  g.beginPath(); g.roundRect(ax - 44, ay - 46, 28, 32, [14, 14, 0, 0]); g.fill();
  g.strokeStyle = '#281810'; g.lineWidth = 2.2; g.stroke();
  // tall brick forge chimney
  g.fillStyle = '#6c3424'; g.fillRect(ax + 20, ay - 150, 22, 68);
  g.strokeStyle = '#2a120a'; g.lineWidth = 2; g.strokeRect(ax + 20, ay - 150, 22, 68);
  // iron-trimmed dark shingle roof
  g.fillStyle = '#5a2b20';
  g.beginPath(); g.moveTo(ax - 74, ay - 88); g.lineTo(ax, ay - 134); g.lineTo(ax + 74, ay - 88); g.lineTo(ax, ay - 56); g.closePath(); g.fill();
  g.strokeStyle = '#241008'; g.lineWidth = 2.4; g.stroke();
  // anvil silhouette out front
  g.fillStyle = '#2c323a'; g.fillRect(ax - 8, ay + 2, 16, 8); g.fillRect(ax - 12, ay - 4, 24, 6);
  return { canvas: cv, ax, ay };
}

/** Alchemist Tower / Wizard Observatory (2x2): tall cylindrical stone tower, indigo-gold spire, glowing stained glass & brass finial. */
export function observatoryProp(theme = 'meadow'): Prop {
  const w = 180, h = 230, ax = 90, ay = 204;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 4, 60, 26, 'rgba(0,0,0,.4)');
  // stone cylinder body
  const body = g.createLinearGradient(ax - 44, 0, ax + 44, 0);
  body.addColorStop(0, theme === 'sanctum' ? '#7a6ea8' : '#b2aa9a');
  body.addColorStop(0.55, theme === 'sanctum' ? '#584c82' : '#8a8274');
  body.addColorStop(1, theme === 'sanctum' ? '#362c54' : '#585248');
  g.fillStyle = body;
  g.beginPath(); g.roundRect(ax - 42, ay - 118, 84, 120, [10, 10, 26, 26]); g.fill();
  g.strokeStyle = '#2a2434'; g.lineWidth = 2.2; g.stroke();
  // glowing arcane lancet windows
  for (const [wx, wy] of [[ax - 22, ay - 96], [ax + 10, ay - 96], [ax - 6, ay - 56]]) {
    g.fillStyle = '#a8e4ff';
    g.beginPath(); g.roundRect(wx, wy, 12, 24, [6, 6, 2, 2]); g.fill();
    g.strokeStyle = '#e2b85c'; g.lineWidth = 1.6; g.stroke();
  }
  // conical royal-indigo spire roof
  const spire = g.createLinearGradient(ax - 54, ay - 196, ax + 54, ay - 112);
  spire.addColorStop(0, '#5a3c9e'); spire.addColorStop(0.6, '#342264'); spire.addColorStop(1, '#1c123a');
  g.fillStyle = spire;
  g.beginPath(); g.moveTo(ax - 54, ay - 112); g.lineTo(ax, ay - 196); g.lineTo(ax + 54, ay - 112); g.quadraticCurveTo(ax, ay - 98, ax - 54, ay - 112); g.fill();
  g.strokeStyle = '#e2b85c'; g.lineWidth = 2; g.stroke();
  // brass astrolabe finial
  g.strokeStyle = '#ffe07a'; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(ax, ay - 196); g.lineTo(ax, ay - 214); g.stroke();
  g.beginPath(); g.arc(ax, ay - 208, 7, 0, Math.PI * 2); g.stroke();
  return { canvas: cv, ax, ay };
}

/** Stone Watchtower / Harbor Lighthouse (2x2): striped lighthouse on coast, crenellated watchtower inland, with glowing golden lantern top. */
export function watchtowerProp(theme = 'meadow'): Prop {
  const w = 170, h = 232, ax = 85, ay = 206;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 4, 56, 24, 'rgba(0,0,0,.4)');
  const coastal = theme === 'coast';
  // tapered tower shaft
  g.fillStyle = coastal ? '#f2ece0' : '#8e887e';
  g.beginPath(); g.moveTo(ax - 38, ay); g.lineTo(ax - 26, ay - 148); g.lineTo(ax + 26, ay - 148); g.lineTo(ax + 38, ay); g.closePath(); g.fill();
  g.strokeStyle = '#2a221c'; g.lineWidth = 2.2; g.stroke();
  if (coastal) {
    // bold crimson lighthouse bands
    g.fillStyle = '#c4382c';
    g.fillRect(ax - 33, ay - 46, 66, 20);
    g.fillRect(ax - 29, ay - 102, 58, 20);
  } else {
    // stone crenellations & timber balcony
    g.fillStyle = '#5c564e'; g.fillRect(ax - 34, ay - 154, 68, 14);
    g.strokeRect(ax - 34, ay - 154, 68, 14);
  }
  // glowing golden beacon lantern room
  const glow = g.createRadialGradient(ax, ay - 168, 2, ax, ay - 168, 26);
  glow.addColorStop(0, '#fff9cc'); glow.addColorStop(0.5, '#ffd858'); glow.addColorStop(1, 'rgba(255,200,60,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(ax, ay - 168, 26, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffe88a'; g.fillRect(ax - 16, ay - 180, 32, 24);
  g.strokeStyle = '#3a2410'; g.lineWidth = 2; g.strokeRect(ax - 16, ay - 180, 32, 24);
  // dome cap
  g.fillStyle = coastal ? '#b83226' : '#3d4c5c';
  g.beginPath(); g.moveTo(ax - 22, ay - 180); g.lineTo(ax, ay - 204); g.lineTo(ax + 22, ay - 180); g.closePath(); g.fill(); g.stroke();
  return { canvas: cv, ax, ay };
}

/** Open-Air Striped Market Pavilion (2x2): carved timber posts, festive canopy roof, hanging lanterns & merchant barrels. */
export function pavilionProp(theme = 'meadow'): Prop {
  const w = 210, h = 160, ax = 105, ay = 136;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 4, 78, 30, 'rgba(0,0,0,.35)');
  // 4 timber posts
  g.fillStyle = '#5a361a';
  for (const [px, py] of [[ax - 54, ay - 16], [ax + 54, ay - 16], [ax, ay + 12], [ax, ay - 44]]) {
    g.fillRect(px - 3, py - 56, 6, 56);
  }
  // merchant counter & barrels inside
  g.fillStyle = '#8a5a2c'; g.fillRect(ax - 26, ay - 22, 52, 16);
  g.strokeStyle = '#3a2210'; g.lineWidth = 1.6; g.strokeRect(ax - 26, ay - 22, 52, 16);
  // striped tent canopy
  const mainC = theme === 'coast' ? '#2c78a8' : theme === 'volcanic' ? '#b84224' : theme === 'sanctum' ? '#6a42a8' : '#c84232';
  g.fillStyle = mainC;
  g.beginPath(); g.moveTo(ax - 68, ay - 62); g.lineTo(ax, ay - 114); g.lineTo(ax + 68, ay - 62); g.lineTo(ax, ay - 36); g.closePath(); g.fill();
  g.strokeStyle = '#3a1a0e'; g.lineWidth = 2.2; g.stroke();
  // cream canopy stripes
  g.fillStyle = '#f7ebd0';
  g.beginPath(); g.moveTo(ax - 32, ay - 48); g.lineTo(ax, ay - 114); g.lineTo(ax + 12, ay - 42); g.closePath(); g.fill();
  // hanging golden lanterns
  for (const [lx, ly] of [[ax - 42, ay - 52], [ax + 42, ay - 52]]) {
    ell(g, lx, ly + 8, 5, 6, '#ffe27a');
  }
  return { canvas: cv, ax, ay };
}

/** Interactive Golden-Banded Treasure Chest ('$'). */
export function chestProp(opened = false): Prop {
  const w = 56, h = 52, ax = 28, ay = 42;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 2, 18, 7, 'rgba(0,0,0,.38)');
  // chest body
  g.fillStyle = opened ? '#5a3a1e' : '#8a5222';
  g.beginPath(); g.roundRect(ax - 16, ay - 18, 32, 19, 4); g.fill();
  g.strokeStyle = '#2a1608'; g.lineWidth = 2; g.stroke();
  // arched lid
  g.fillStyle = opened ? '#3a2210' : '#a8662c';
  g.beginPath(); g.roundRect(ax - 17, ay - (opened ? 30 : 26), 34, 12, [7, 7, 2, 2]); g.fill(); g.stroke();
  // gold bands & lock clasp
  g.fillStyle = '#f5d26a';
  g.fillRect(ax - 12, ay - 25, 4, 25);
  g.fillRect(ax + 8, ay - 25, 4, 25);
  g.fillRect(ax - 4, ay - 18, 8, 7);
  if (!opened) {
    // subtle sparkle glint on unopened chests
    g.fillStyle = '#fff9cc';
    g.beginPath(); g.arc(ax + 11, ay - 26, 2.8, 0, Math.PI * 2); g.fill();
  }
  return { canvas: cv, ax, ay };
}

/** Wild Frontier Blessing Shrine ('*'): glowing crystal obelisk restoring HP & MP in the wild. */
export function shrineProp(theme = 'meadow'): Prop {
  const w = 72, h = 104, ax = 36, ay = 90;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const col = theme === 'volcanic' ? '#ff9444' : theme === 'sanctum' ? '#c89eff' : theme === 'coast' ? '#6ae4ff' : '#8ef09a';
  ell(g, ax, ay + 2, 24, 9, 'rgba(0,0,0,.38)');
  // carved stone pedestal
  g.fillStyle = '#787268';
  g.beginPath(); g.roundRect(ax - 18, ay - 14, 36, 15, 4); g.fill();
  g.strokeStyle = '#2a2622'; g.lineWidth = 2; g.stroke();
  // tall glowing crystal spire
  const gr = g.createLinearGradient(ax, ay - 78, ax, ay - 14);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.4, col); gr.addColorStop(1, '#263844');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(ax, ay - 80); g.lineTo(ax + 13, ay - 46); g.lineTo(ax + 10, ay - 14); g.lineTo(ax - 10, ay - 14); g.lineTo(ax - 13, ay - 46); g.closePath(); g.fill();
  g.strokeStyle = '#1c242c'; g.lineWidth = 1.8; g.stroke();
  return { canvas: cv, ax, ay };
}

/** Stone-Ringed Frontier Campfire ('^'). */
export function campfireProp(): Prop {
  const w = 52, h = 48, ax = 26, ay = 38;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 1, 17, 7, 'rgba(0,0,0,.35)');
  // stone ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ell(g, ax + Math.cos(a) * 12, ay - 1 + Math.sin(a) * 5, 4, 2.8, i % 2 ? '#8a8478' : '#645e56');
  }
  // crossed logs
  g.strokeStyle = '#4a2a12'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(ax - 9, ay + 1); g.lineTo(ax + 9, ay - 5); g.moveTo(ax + 9, ay + 1); g.lineTo(ax - 9, ay - 5); g.stroke();
  // bright flame
  g.fillStyle = '#ff6a1a';
  g.beginPath(); g.moveTo(ax - 8, ay - 2); g.quadraticCurveTo(ax, ay - 24, ax + 8, ay - 2); g.closePath(); g.fill();
  g.fillStyle = '#ffe270';
  g.beginPath(); g.moveTo(ax - 4, ay - 2); g.quadraticCurveTo(ax, ay - 16, ax + 4, ay - 2); g.closePath(); g.fill();
  return { canvas: cv, ax, ay };
}

/** Royal Tamer Bank & Vault ('6'): marble-and-gold treasury with columns and golden vault crest. */
export function bankProp(): Prop {
  const w = 152, h = 148, ax = 76, ay = 132;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax + 4, ay + 2, 62, 26, 'rgba(0,0,0,.36)');
  // stepped marble plinth
  g.fillStyle = '#d8d2c5';
  g.beginPath(); g.moveTo(ax, ay - 46); g.lineTo(ax + 56, ay - 18); g.lineTo(ax, ay + 10); g.lineTo(ax - 56, ay - 18); g.closePath(); g.fill();
  // left & right marble walls
  g.fillStyle = '#ebe6da';
  g.beginPath(); g.moveTo(ax - 48, ay - 22); g.lineTo(ax, ay + 2); g.lineTo(ax, ay - 56); g.lineTo(ax - 48, ay - 80); g.closePath(); g.fill();
  g.fillStyle = '#c4bdb0';
  g.beginPath(); g.moveTo(ax + 48, ay - 22); g.lineTo(ax, ay + 2); g.lineTo(ax, ay - 56); g.lineTo(ax + 48, ay - 80); g.closePath(); g.fill();
  // fluted front columns
  for (const [cx, cy] of [[-32, -24], [-14, -15], [14, -15], [32, -24]]) {
    g.fillStyle = '#f5f2ea';
    g.fillRect(ax + cx - 4, ay + cy - 46, 8, 46);
    g.strokeStyle = '#9e9688'; g.lineWidth = 1.2; g.strokeRect(ax + cx - 4, ay + cy - 46, 8, 46);
  }
  // arched golden vault door
  g.fillStyle = '#3a2c18';
  g.beginPath(); g.roundRect(ax - 10, ay - 36, 20, 32, [10, 10, 0, 0]); g.fill();
  g.strokeStyle = '#f2c95c'; g.lineWidth = 2.4; g.stroke();
  // gilded triangular roof pediment & dome
  g.fillStyle = '#3a5478';
  g.beginPath(); g.moveTo(ax, ay - 110); g.lineTo(ax + 54, ay - 80); g.lineTo(ax, ay - 52); g.lineTo(ax - 54, ay - 80); g.closePath(); g.fill();
  g.strokeStyle = '#f5d26a'; g.lineWidth = 2.5; g.stroke();
  // golden coin crest at peak
  g.fillStyle = '#ffd85e';
  g.beginPath(); g.arc(ax, ay - 84, 11, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#7a5210'; g.lineWidth = 2; g.stroke();
  return { canvas: cv, ax, ay };
}

/** Tamer Training Dojo ('7'): crimson-and-gold tiered pavilion with curved eaves & lanterns. */
export function dojoProp(): Prop {
  const w = 152, h = 152, ax = 76, ay = 136;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax + 4, ay + 2, 62, 26, 'rgba(0,0,0,.36)');
  // dark timber base & warm plaster walls
  g.fillStyle = '#e6d7b8';
  g.beginPath(); g.moveTo(ax - 46, ay - 22); g.lineTo(ax, ay + 2); g.lineTo(ax, ay - 44); g.lineTo(ax - 46, ay - 68); g.closePath(); g.fill();
  g.fillStyle = '#cbb892';
  g.beginPath(); g.moveTo(ax + 46, ay - 22); g.lineTo(ax, ay + 2); g.lineTo(ax, ay - 44); g.lineTo(ax + 46, ay - 68); g.closePath(); g.fill();
  // red timber pillars
  g.fillStyle = '#9c261c';
  for (const [px, py] of [[-42, -64], [-18, -52], [18, -52], [42, -64]]) g.fillRect(ax + px - 3, ay + py, 6, 44);
  // sliding shoji entrance
  g.fillStyle = '#fff0c2';
  g.fillRect(ax - 12, ay - 34, 24, 30);
  g.strokeStyle = '#6b2016'; g.lineWidth = 2; g.strokeRect(ax - 12, ay - 34, 24, 30);
  // lower curved crimson roof
  g.fillStyle = '#b42c22';
  g.beginPath(); g.moveTo(ax, ay - 96); g.lineTo(ax + 58, ay - 64); g.lineTo(ax, ay - 38); g.lineTo(ax - 58, ay - 64); g.closePath(); g.fill();
  g.strokeStyle = '#f2c95c'; g.lineWidth = 2; g.stroke();
  // upper tiered roof
  g.fillStyle = '#8e1e16';
  g.beginPath(); g.moveTo(ax, ay - 124); g.lineTo(ax + 36, ay - 96); g.lineTo(ax, ay - 78); g.lineTo(ax - 36, ay - 96); g.closePath(); g.fill();
  g.strokeStyle = '#ffd86a'; g.lineWidth = 2; g.stroke();
  // hanging golden lanterns
  for (const lx of [-24, 24]) {
    g.fillStyle = '#ffbc38';
    g.beginPath(); g.arc(ax + lx, ay - 44, 5, 0, Math.PI * 2); g.fill();
  }
  return { canvas: cv, ax, ay };
}

/** Cozy indoor timber-and-stone tavern wall panel ('T' inside tavern_hall). */
export function tavernWallProp(variant = 0): Prop {
  const w = 72, h = 92, ax = 36, ay = 78;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  // stone foundation plinth
  g.fillStyle = '#5a5046';
  g.beginPath(); g.moveTo(ax, ay - 26); g.lineTo(ax + 32, ay - 10); g.lineTo(ax + 32, ay + 6); g.lineTo(ax, ay + 16); g.lineTo(ax - 32, ay + 6); g.lineTo(ax - 32, ay - 10); g.closePath(); g.fill();
  // left plaster/timber face
  g.fillStyle = '#6c4324';
  g.beginPath(); g.moveTo(ax - 32, ay - 10); g.lineTo(ax, ay + 6); g.lineTo(ax, ay - 54); g.lineTo(ax - 32, ay - 70); g.closePath(); g.fill();
  // right shaded timber face
  g.fillStyle = '#4e2f18';
  g.beginPath(); g.moveTo(ax + 32, ay - 10); g.lineTo(ax, ay + 6); g.lineTo(ax, ay - 54); g.lineTo(ax + 32, ay - 70); g.closePath(); g.fill();
  // warm cream plaster inlay on upper wall
  g.fillStyle = '#d8c39c';
  g.beginPath(); g.moveTo(ax - 27, ay - 20); g.lineTo(ax - 5, ay - 9); g.lineTo(ax - 5, ay - 46); g.lineTo(ax - 27, ay - 57); g.closePath(); g.fill();
  g.fillStyle = '#b9a27c';
  g.beginPath(); g.moveTo(ax + 27, ay - 20); g.lineTo(ax + 5, ay - 9); g.lineTo(ax + 5, ay - 46); g.lineTo(ax + 27, ay - 57); g.closePath(); g.fill();
  // top cap beam
  g.fillStyle = '#3b2210';
  g.beginPath(); g.moveTo(ax, ay - 86); g.lineTo(ax + 32, ay - 70); g.lineTo(ax, ay - 54); g.lineTo(ax - 32, ay - 70); g.closePath(); g.fill();
  g.strokeStyle = '#8b5e34'; g.lineWidth = 1.4; g.stroke();
  // optional wall sconce candle glow
  if (variant % 3 === 0) {
    g.fillStyle = '#ffcb52';
    g.beginPath(); g.arc(ax - 15, ay - 35, 3.6, 0, Math.PI * 2); g.fill();
    const gl = g.createRadialGradient(ax - 15, ay - 35, 0, ax - 15, ay - 35, 16);
    gl.addColorStop(0, 'rgba(255,210,100,.55)'); gl.addColorStop(1, 'rgba(255,210,100,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(ax - 15, ay - 35, 16, 0, Math.PI * 2); g.fill();
  }
  return { canvas: cv, ax, ay };
}

/** Round oak tavern table with wooden stools, foaming tankards, and candle ('R' inside tavern_hall). */
export function tavernTableProp(): Prop {
  const w = 78, h = 68, ax = 39, ay = 52;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay + 4, 30, 12, 'rgba(0,0,0,.38)');
  // small stools
  for (const [sx, sy] of [[-24, -4], [24, -4], [0, 8]] as const) {
    g.fillStyle = '#4a2a12'; g.fillRect(ax + sx - 4, ay + sy - 4, 8, 8);
    ell(g, ax + sx, ay + sy - 5, 7, 3.5, '#7c4e28');
    ell(g, ax + sx, ay + sy - 6, 5.5, 2.5, '#9b6534');
  }
  // table pedestal leg
  g.fillStyle = '#3b210e'; g.fillRect(ax - 4, ay - 16, 8, 20);
  // oak tabletop
  ell(g, ax, ay - 14, 24, 11, '#543218');
  ell(g, ax, ay - 17, 24, 11, '#8c5a2c');
  ell(g, ax, ay - 18, 20, 8.5, '#a66d36');
  // plank lines
  g.strokeStyle = 'rgba(56,30,12,.45)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(ax - 17, ay - 19); g.lineTo(ax + 17, ay - 19); g.moveTo(ax - 15, ay - 15); g.lineTo(ax + 15, ay - 15); g.stroke();
  // two foaming tankards
  for (const [tx, ty] of [[-9, -19], [9, -17]] as const) {
    g.fillStyle = '#b48246'; g.fillRect(ax + tx - 3, ay + ty - 7, 6, 7);
    g.fillStyle = '#fff5d6'; ell(g, ax + tx, ay + ty - 7, 3.2, 1.5, '#fff5d6');
  }
  // central brass candle
  g.fillStyle = '#f2c95c'; ell(g, ax, ay - 19, 3.5, 1.8, '#f2c95c');
  g.fillStyle = '#fff0c8'; g.fillRect(ax - 1.4, ay - 26, 2.8, 7);
  g.fillStyle = '#ffcb47'; g.beginPath(); g.arc(ax, ay - 28, 2.4, 0, Math.PI * 2); g.fill();
  return { canvas: cv, ax, ay };
}
