import { seedTiles, TILE_PAINTERS } from './tiles';

/** Isometric drawing of a grid map. The grid (and the server's rules) stay square; only the picture is projected. */
export const TW = 64;
export const TH = 32;
const PAD = 40;
const CLIFF = 44;

type G = CanvasRenderingContext2D;
interface MapLike { width: number; height: number; tiles: string[] }

export interface IsoWorld {
  ground: HTMLCanvasElement;
  ox: number;
  oy: number;
  width: number;
  height: number;
  /** screen point at the middle of a tile's diamond (where feet stand) */
  center(x: number, y: number): { x: number; y: number };
  houses: { x: number; y: number; w: number; h: number }[];
}

let sd = 3;
const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

const GROUND_OF: Record<string, string> = { T: '.', S: '.', H: '.', B: '.', E: '.', N: '.', Q: '.', K: '.', D: '.', W: 'G', A: 'G', O: '.', C: '.', F: '.', P: 'd', Y: 'p' };
const TUFTS: Record<string, [string, string, number]> = { g: ['#3d8b32', '#6cc451', 9], h: ['#2f7a2c', '#5bb043', 11], G: ['#1d4d33', '#3a7a4e', 11], k: ['#8a9a46', '#c4c46a', 12] };

export function buildIsoWorld(m: MapLike): IsoWorld {
  const W = m.width, H = m.height;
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
  for (let x = 0; x < W; x++) {
    const t = top(x, H - 1);
    const l = { x: t.x - TW / 2, y: t.y + TH / 2 }, b = { x: t.x, y: t.y + TH };
    quad(g, l, b, CLIFF, '#6b4a2a', '#5a3d22');
  }
  for (let y = 0; y < H; y++) {
    const t = top(W - 1, y);
    const b = { x: t.x, y: t.y + TH }, r = { x: t.x + TW / 2, y: t.y + TH / 2 };
    quad(g, b, r, CLIFF, '#8a6a3c', '#75582f');
  }

  // ground diamonds: the square tile painters, projected onto each diamond
  const S = 48;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = m.tiles[y][x];
      const kind = GROUND_OF[ch] ?? (TILE_PAINTERS[ch] ? ch : '.');
      const t = top(x, y);
      g.save();
      g.beginPath();
      g.moveTo(t.x, t.y - 0.5); g.lineTo(t.x + TW / 2 + 0.5, t.y + TH / 2); g.lineTo(t.x, t.y + TH + 0.5); g.lineTo(t.x - TW / 2 - 0.5, t.y + TH / 2);
      g.closePath();
      g.clip();
      g.setTransform(TW / 2 / S, TH / 2 / S, -TW / 2 / S, TH / 2 / S, t.x, t.y);
      g.scale(1.03, 1.03);
      TILE_PAINTERS[kind](g, S);
      g.restore();
      if (kind === 'w' || kind === 'p') { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(t.x - 8 + rnd() * 10, t.y + TH * 0.45, 10, 2); }
    }
  }
  // upright grass tufts in encounter zones, drawn back-to-front
  for (let s = 0; s < W + H; s++) {
    for (let y = 0; y < H; y++) {
      const x = s - y;
      if (x < 0 || x >= W) continue;
      const tf = TUFTS[m.tiles[y][x]];
      if (!tf) continue;
      for (let i = 0; i < 4; i++) {
        const u = 0.15 + rnd() * 0.7, v = 0.15 + rnd() * 0.7;
        const t = top(x, y);
        tuft(g, t.x + ((u - v) * TW) / 2, t.y + ((u + v) * TH) / 2, tf[2] + rnd() * 4, tf[0], tf[1]);
      }
    }
  }
  // healing spring basin, drawn flat in screen space
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m.tiles[y][x] === 'H') {
    const c = center(x, y);
    ell(g, c.x, c.y + 3, TW * 0.42, TH * 0.42, '#7d848c');
    ell(g, c.x, c.y, TW * 0.4, TH * 0.38, '#c5cbd1');
    ell(g, c.x, c.y + 1, TW * 0.31, TH * 0.27, '#4fd0e0');
    ell(g, c.x - 6, c.y - 2, TW * 0.1, TH * 0.06, '#e6fdff');
  }

  // cottages: each block of 'B' tiles becomes one building
  const houses: IsoWorld['houses'] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (m.tiles[y][x] !== 'B' || m.tiles[y - 1]?.[x] === 'B' || m.tiles[y][x - 1] === 'B') continue;
    let w = 1, h = 1;
    while (m.tiles[y][x + w] === 'B') w++;
    while (m.tiles[y + h]?.[x] === 'B') h++;
    houses.push({ x, y, w, h });
  }
  return { ground: cv, ox, oy, width, height, center, houses };
}

function quad(g: G, a: { x: number; y: number }, b: { x: number; y: number }, d: number, c1: string, c2: string) {
  g.fillStyle = c1;
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b.x, b.y + d); g.lineTo(a.x, a.y + d); g.closePath(); g.fill();
  g.fillStyle = c2;
  g.beginPath(); g.moveTo(a.x, a.y + d * 0.55); g.lineTo(b.x, b.y + d * 0.55); g.lineTo(b.x, b.y + d * 0.62); g.lineTo(a.x, a.y + d * 0.62); g.closePath(); g.fill();
  g.fillStyle = '#4f9a3a';
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b.x, b.y + 4); g.lineTo(a.x, a.y + 4); g.closePath(); g.fill();
}
function ell(g: G, x: number, y: number, rx: number, ry: number, c: string) {
  g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
}
function tuft(g: G, x: number, y: number, h: number, a: string, b: string) {
  g.fillStyle = a;
  for (const i of [-1, 0, 1]) { g.beginPath(); g.moveTo(x + i * h * 0.22 - h * 0.1, y); g.lineTo(x + i * h * 0.45, y - h * (i ? 0.8 : 1)); g.lineTo(x + i * h * 0.22 + h * 0.1, y); g.fill(); }
  g.fillStyle = b;
  g.beginPath(); g.moveTo(x - h * 0.05, y); g.lineTo(x + h * 0.08, y - h * 0.75); g.lineTo(x + h * 0.12, y); g.fill();
}

// ------------------------------------------------------------------ props (each returns a canvas + its foot anchor)
export interface Prop { canvas: HTMLCanvasElement; ax: number; ay: number }

export function treeProp(dark: boolean, variant: number): Prop {
  const w = 76, h = 108, ax = 38, ay = 98;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax + 4, ay, 26, 10, 'rgba(0,0,0,.25)');
  g.fillStyle = dark ? '#4a3222' : '#7a4e2a';
  g.fillRect(ax - 5, ay - 34, 10, 34);
  const [c1, c2, c3] = dark ? ['#143826', '#1f4d33', '#2f6a45'] : [['#2c6633', '#3d8a3e', '#69ad4e'], ['#2f6a2a', '#45923a', '#7cbd55'], ['#285e3a', '#3a8048', '#5fa85a']][variant % 3];
  const s = 1 + (variant % 2) * 0.08;
  ell(g, ax, ay - 52 * s, 30 * s, 30 * s, c1);
  ell(g, ax - 12, ay - 48 * s, 18 * s, 16 * s, c1);
  ell(g, ax + 12, ay - 46 * s, 18 * s, 16 * s, c1);
  ell(g, ax - 6, ay - 60 * s, 22 * s, 20 * s, c2);
  ell(g, ax - 11, ay - 68 * s, 10 * s, 8 * s, c3);
  return { canvas: cv, ax, ay };
}

/** A cottage covering w×h tiles. Anchor = the footprint's bottom corner. */
export function houseProp(w: number, h: number): Prop {
  const wallH = 46, roofH = 44, over = 6;
  const cw = ((w + h) * TW) / 2 + over * 2, ch = ((w + h) * TH) / 2 + wallH + roofH + over;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d')!;
  const fx = over + (h * TW) / 2, fy = wallH + roofH; // footprint top corner
  const T = { x: fx, y: fy }, R = { x: fx + (w * TW) / 2, y: fy + (w * TH) / 2 }, B = { x: fx + ((w - h) * TW) / 2, y: fy + ((w + h) * TH) / 2 }, L = { x: fx - (h * TW) / 2, y: fy + (h * TH) / 2 };
  const up = (p: { x: number; y: number }, d: number) => ({ x: p.x, y: p.y - d });
  const poly = (c: string, ...pts: { x: number; y: number }[]) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill(); };
  poly('rgba(0,0,0,.22)', { x: L.x + 6, y: L.y + 4 }, { x: B.x + 6, y: B.y + 4 }, { x: R.x + 10, y: R.y + 4 }, R, B, L);
  // walls
  poly('#e8d4ae', L, B, up(B, wallH), up(L, wallH));
  poly('#d2b98c', B, R, up(R, wallH), up(B, wallH));
  // timber beams
  g.strokeStyle = '#7a4e2a'; g.lineWidth = 3;
  for (const [a, b] of [[L, B], [B, R]] as const) {
    g.beginPath(); g.moveTo(a.x, a.y - wallH * 0.98); g.lineTo(b.x, b.y - wallH * 0.98); g.stroke();
    g.beginPath(); g.moveTo(a.x, a.y - 2); g.lineTo(b.x, b.y - 2); g.stroke();
  }
  g.beginPath(); g.moveTo(B.x, B.y); g.lineTo(B.x, B.y - wallH); g.stroke();
  // door on the left face, windows on both
  const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  const d1 = lerp(L, B, 0.42), d2 = lerp(L, B, 0.62);
  poly('#6b3f1e', d1, d2, up(d2, 28), up(d1, 28));
  g.fillStyle = '#e2b85c'; g.beginPath(); g.arc(d2.x - 4, d2.y - 13, 1.8, 0, 7); g.fill();
  for (const [a, b, k1, k2] of [[L, B, 0.12, 0.3], [B, R, 0.2, 0.42], [B, R, 0.58, 0.8]] as const) {
    const p1 = lerp(a, b, k1), p2 = lerp(a, b, k2);
    poly('#4a2f1c', up(p1, 20), up(p2, 20), up(p2, 36), up(p1, 36));
    poly('#8fd0f2', up(p1, 22), up(p2, 22), up(p2, 34), up(p1, 34));
  }
  // hipped roof with overhang
  const o = (p: { x: number; y: number }, dx: number, dy: number) => ({ x: p.x + dx, y: p.y - wallH + dy });
  const rT = o(T, 0, -over), rR = o(R, over * 1.6, 0), rB = o(B, 0, over), rL = o(L, -over * 1.6, 0);
  const apex = { x: (rT.x + rB.x) / 2, y: (rT.y + rB.y) / 2 - roofH };
  poly('#a33c27', rL, rT, apex);
  poly('#c4513a', rT, rR, apex);
  poly('#b8452e', rL, rB, apex);
  poly('#d96a4a', rB, rR, apex);
  g.strokeStyle = 'rgba(80,20,10,.35)'; g.lineWidth = 1;
  for (let k = 0.2; k < 1; k += 0.2) {
    for (const [a, b] of [[rL, rB], [rB, rR]] as const) {
      const p = lerp(a, b, k);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + (apex.x - p.x) * 0.92, p.y + (apex.y - p.y) * 0.92); g.stroke();
    }
  }
  // chimney
  const cpt = lerp(rT, rR, 0.45);
  poly('#8a5a3a', { x: cpt.x - 5, y: cpt.y - 18 }, { x: cpt.x + 5, y: cpt.y - 18 }, { x: cpt.x + 5, y: cpt.y + 2 }, { x: cpt.x - 5, y: cpt.y + 2 });
  return { canvas: cv, ax: B.x, ay: B.y };
}

export function signProp(): Prop {
  const cv = document.createElement('canvas'); cv.width = 40; cv.height = 46;
  const g = cv.getContext('2d')!;
  ell(g, 21, 41, 10, 4, 'rgba(0,0,0,.22)');
  g.fillStyle = '#6e4524'; g.fillRect(18, 18, 5, 24);
  g.fillStyle = '#c98f52'; g.beginPath(); g.roundRect(5, 6, 30, 16, 3); g.fill();
  g.fillStyle = '#8a5a2b'; g.fillRect(10, 11, 20, 2); g.fillRect(10, 16, 14, 2);
  return { canvas: cv, ax: 20, ay: 41 };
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

/** A carved standing stone with a glowing rune, used for fast travel. */
/** A dungeon entrance: a mossy stone arch over a dark stair (sea-worn and pale on the coast). */
export function gateProp(coast = false): Prop {
  const w = 96, h = 96, ax = 48, ay = 86;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const stone = coast ? '#c9bfa8' : '#8b8f86', side = coast ? '#a89c84' : '#6f7369', moss = coast ? '#5fa7a0' : '#4f8a3a';
  ell(g, ax, ay, 40, 12, 'rgba(0,0,0,.28)');
  // dark opening
  g.fillStyle = '#120b08';
  g.beginPath(); g.moveTo(ax - 22, ay - 2); g.lineTo(ax - 22, ay - 40); g.quadraticCurveTo(ax, ay - 66, ax + 22, ay - 40); g.lineTo(ax + 22, ay - 2); g.closePath(); g.fill();
  // stairs going down
  g.fillStyle = '#3a2c22';
  for (let i = 0; i < 4; i++) g.fillRect(ax - 18 + i * 2, ay - 8 - i * 7, 36 - i * 4, 3);
  // arch stones
  g.lineWidth = 12; g.lineCap = 'round'; g.strokeStyle = stone;
  g.beginPath(); g.moveTo(ax - 28, ay); g.lineTo(ax - 28, ay - 42); g.quadraticCurveTo(ax, ay - 76, ax + 28, ay - 42); g.lineTo(ax + 28, ay); g.stroke();
  g.lineWidth = 4; g.strokeStyle = side;
  g.beginPath(); g.moveTo(ax + 32, ay); g.lineTo(ax + 32, ay - 40); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5;
  for (const y of [-14, -28]) { g.beginPath(); g.moveTo(ax - 34, ay + y); g.lineTo(ax - 22, ay + y); g.moveTo(ax + 22, ay + y); g.lineTo(ax + 34, ay + y); g.stroke(); }
  // moss / weed tufts
  for (const [x, y, r] of [[-30, -44, 7], [-20, -60, 6], [8, -66, 7], [26, -50, 6], [30, -6, 5], [-32, -4, 5]]) ell(g, ax + x, ay + y, r, r * 0.7, moss);
  // a glint of something waiting in the dark
  ell(g, ax - 4, ay - 30, 2.2, 2.2, coast ? '#9ff0ff' : '#ffe27a'); ell(g, ax + 4, ay - 30, 2.2, 2.2, coast ? '#9ff0ff' : '#ffe27a');
  return { canvas: cv, ax, ay };
}

export function waystoneProp(): Prop {
  const w = 60, h = 92, ax = 30, ay = 84;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  ell(g, ax, ay, 22, 8, 'rgba(0,0,0,.25)');
  ell(g, ax, ay - 2, 20, 8, '#8a8f96');
  g.fillStyle = '#9aa3ad';
  g.beginPath(); g.moveTo(ax - 13, ay - 4); g.lineTo(ax - 10, ay - 58); g.lineTo(ax, ay - 70); g.lineTo(ax + 10, ay - 58); g.lineTo(ax + 13, ay - 4); g.closePath(); g.fill();
  g.fillStyle = '#7b848e';
  g.beginPath(); g.moveTo(ax + 2, ay - 4); g.lineTo(ax + 2, ay - 66); g.lineTo(ax + 10, ay - 58); g.lineTo(ax + 13, ay - 4); g.closePath(); g.fill();
  const grad = g.createRadialGradient(ax - 2, ay - 38, 1, ax - 2, ay - 38, 18);
  grad.addColorStop(0, 'rgba(120,230,255,.9)'); grad.addColorStop(1, 'rgba(120,230,255,0)');
  g.fillStyle = grad; g.fillRect(ax - 22, ay - 58, 40, 40);
  g.strokeStyle = '#d8fbff'; g.lineWidth = 2.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(ax - 2, ay - 48); g.lineTo(ax - 2, ay - 28); g.moveTo(ax - 8, ay - 42); g.lineTo(ax - 2, ay - 36); g.lineTo(ax + 4, ay - 42); g.stroke();
  return { canvas: cv, ax, ay };
}
