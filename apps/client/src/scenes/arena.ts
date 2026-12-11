/**
 * Isometric battle arena: grid maths plus a painted stage drawn with Canvas 2D (gradients, stone texture,
 * torchlight). The platform is a raised cobblestone island with a dry-grass fringe, floating over a dark town,
 * with a sandstone citadel along the back edge. Themes: meadow (dusk citadel), coast (sea fort), thicket (mossy ruin).
 */
export interface Iso {
  L: number;
  D: number;
  tw: number;
  th: number;
  ox: number;
  oy: number;
  at(gx: number, gy: number): { x: number; y: number };
}

export const GRID_L = 10;
export const GRID_D = 6;

/** Fits a GRID_L × GRID_D isometric platform into the area above the command bar. */
export function makeIso(W: number, fieldH: number): Iso {
  const L = GRID_L, D = GRID_D;
  const top = 44;
  const usable = Math.max(160, fieldH - top);
  const tw = Math.max(40, Math.min((W * 0.9 * 2) / (L + D), (usable * 0.74) / ((L + D) / 4 + 0.35)));
  const th = tw / 2;
  const platformH = ((L + D) * th) / 2;
  const ox = W / 2 - ((L - D) * tw) / 4;
  // leave room for the citadel behind; when width-limited, centre the platform in the spare height
  const oy = top + Math.max(th * 4.2, (usable - platformH - th) * 0.66);
  return { L, D, tw, th, ox, oy, at: (gx, gy) => ({ x: ox + ((gx - gy) * tw) / 2, y: oy + ((gx + gy) * th) / 2 }) };
}

export type ArenaTheme = 'meadow' | 'thicket' | 'coast' | 'highland' | 'volcanic' | 'sanctum';

interface Pal {
  void: [string, string]; town: string[]; glow: string;
  stone: string[]; dirt: string; grout: string; cliff: [string, string];
  grass: string[]; wall: [string, string, string]; arch: string; trim: string; cloth: string; fire: string;
}
const PAL: Record<ArenaTheme, Pal> = {
  meadow: {
    void: ['#3a2716', '#0b0704'], town: ['#2a1d13', '#33241a', '#24190f', '#3d2b1c'], glow: '#ff9a3a',
    stone: ['#8c7a5c', '#7d6c50', '#9a8866', '#6f604a', '#a39274'], dirt: '#6b5638', grout: '#3a2e20', cliff: ['#4a3622', '#1e150c'],
    grass: ['#8ab04a', '#6a9a3a', '#b8c45a', '#557a2a', '#c8b858'], wall: ['#e2c58f', '#b8945c', '#7a5a34'], arch: '#24160c', trim: '#c9963c', cloth: '#a8281c', fire: '#ffb347',
  },
  coast: {
    void: ['#143040', '#03090d'], town: ['#0f2a38', '#12333f', '#0b222d', '#16394a'], glow: '#7fd6ff',
    stone: ['#9a9a8c', '#8a8b7e', '#a7a698', '#7b7c70', '#b3b2a2'], dirt: '#7a7258', grout: '#3c3d35', cliff: ['#3d4440', '#111816'],
    grass: ['#c9b46a', '#a89650', '#ddcc85', '#8f7d3e', '#b9a45c'], wall: ['#e8e2d2', '#b9b19c', '#76705e'], arch: '#14202a', trim: '#4a86b8', cloth: '#2f6fb0', fire: '#ffc46a',
  },
  thicket: {
    void: ['#18261c', '#030604'], town: ['#0f1d14', '#132418', '#0b170f', '#18301e'], glow: '#9ad86a',
    stone: ['#6c7262', '#5e6456', '#787e6c', '#52584b', '#83897a'], dirt: '#4a4a34', grout: '#262a20', cliff: ['#2e3024', '#0b0d08'],
    grass: ['#5f8a3a', '#47702a', '#7aa04a', '#38581f', '#6a9a3c'], wall: ['#8c9584', '#626b5c', '#3c4338'], arch: '#0c120e', trim: '#7a5cb0', cloth: '#4e3a80', fire: '#c8a0ff',
  },
  volcanic: {
    void: ['#2c140e', '#090302'], town: ['#24110c', '#2e1610', '#1a0b08', '#381a10'], glow: '#ff6a2a',
    stone: ['#5e504a', '#4e423e', '#6c5c56', '#423834', '#7a6860'], dirt: '#402c24', grout: '#1f120e', cliff: ['#2e221e', '#100806'],
    grass: ['#8c4424', '#6a2e18', '#b85c2a', '#4a2012', '#d87a38'], wall: ['#7a6860', '#544640', '#342a26'], arch: '#140806', trim: '#e87830', cloth: '#a82a14', fire: '#ff963a',
  },
  highland: {
    void: ['#1c2e3a', '#060c10'], town: ['#16242e', '#1e303c', '#101b22', '#263a48'], glow: '#9ae2ff',
    stone: ['#828e94', '#707c82', '#94a0a6', '#606c72', '#a2aeb4'], dirt: '#58666a', grout: '#2c3438', cliff: ['#444e54', '#161c20'],
    grass: ['#6c9684', '#507868', '#8eb8a6', '#406054', '#a8d0be'], wall: ['#b8c6cc', '#88969c', '#546066'], arch: '#101820', trim: '#5ab4d8', cloth: '#2c6e8e', fire: '#b8f0ff',
  },
  sanctum: {
    void: ['#1d1638', '#05040c'], town: ['#15102a', '#1e163a', '#0e0a1c', '#281e4a'], glow: '#c8a8ff',
    stone: ['#645c88', '#524a72', '#746c9c', '#423a5e', '#847cb0'], dirt: '#362e52', grout: '#181428', cliff: ['#282040', '#0a0814'],
    grass: ['#6a52a8', '#4c3880', '#8a72c8', '#3a2a64', '#a892e8'], wall: ['#9e94c8', '#6e6496', '#443c64'], arch: '#0a0814', trim: '#ffd26a', cloth: '#54348a', fire: '#e0c8ff',
  },
};

type Pt = { x: number; y: number };

/** Painted scenery seen far below the arena (one per theme), loaded once and drawn under the island. */
const BACKDROP_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../art/backdrops/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]),
);
const backdrops = new Map<string, Promise<HTMLImageElement | null>>();
export function loadBackdrop(theme: ArenaTheme): Promise<HTMLImageElement | null> {
  const url = BACKDROP_URLS[theme];
  if (!url) return Promise.resolve(null);
  if (!backdrops.has(theme)) backdrops.set(theme, new Promise((res) => { const im = new Image(); im.onload = () => { ready.set(theme, im); res(im); }; im.onerror = () => res(null); im.src = url; }));
  return backdrops.get(theme)!;
}
const ready = new Map<string, HTMLImageElement>();

export function paintArena(iso: Iso, W: number, H: number, theme: ArenaTheme): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  const c = PAL[theme];
  const { L, D, tw, th } = iso;
  let seed = 1234;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = iso.at;
  const path = (pts: Pt[], dy = 0) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y + dy) : g.moveTo(p.x, p.y + dy))); g.closePath(); };

  // ------------------------------------------------ the world below: painted scenery if we have it, else drawn rooftops
  const scenery = ready.get(theme);
  if (scenery) {
    // cover the screen, softened and dimmed so the arena reads as the focus
    const k = Math.max(W / scenery.width, H / scenery.height) * 1.04;
    const sw = scenery.width * k, sh = scenery.height * k;
    g.save();
    g.filter = 'blur(2px) saturate(.9) brightness(.6)';
    g.drawImage(scenery, (W - sw) / 2, (H - sh) / 2, sw, sh);
    g.restore();
  } else {
    const bg = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.75);
    bg.addColorStop(0, c.void[0]);
    bg.addColorStop(1, c.void[1]);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // rooftops and alleys far below, as iso blocks
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W, y = rnd() * H, s = tw * (0.6 + rnd() * 1.6);
      g.fillStyle = c.town[i % c.town.length];
      g.globalAlpha = 0.55 + rnd() * 0.35;
      isoBlock(g, x, y, s, s * (0.3 + rnd() * 0.6), c.town[(i + 1) % c.town.length]);
    }
    g.globalAlpha = 1;
    if (theme === 'coast') {
      g.strokeStyle = 'rgba(160,220,255,.18)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 70; i++) { const x = rnd() * W, y = rnd() * H, w = 8 + rnd() * 26; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3, x + w, y); g.stroke(); }
    }
    if (theme === 'thicket') {
      for (let i = 0; i < 40; i++) {
        const x = rnd() * W, y = rnd() * H, r = tw * (0.5 + rnd());
        const tg = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
        tg.addColorStop(0, '#1d3a22'); tg.addColorStop(1, '#07100a');
        g.fillStyle = tg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    }
    // window lights in the dark town
    for (let i = 0; i < 26; i++) glow(g, rnd() * W, rnd() * H, 6 + rnd() * 10, c.glow, 0.35);
  }

  // ------------------------------------------------ island outline: irregular, a bit wider than the grid
  const edge: Pt[] = [];
  const R = 0.9;
  const ring: [number, number][] = [];
  const N = 22;
  for (let i = 0; i < N; i++) ring.push([-R + (L + 2 * R) * (i / N), -R]);
  for (let i = 0; i < 14; i++) ring.push([L + R, -R + (D + 2 * R) * (i / 14)]);
  for (let i = 0; i < N; i++) ring.push([L + R - (L + 2 * R) * (i / N), D + R]);
  for (let i = 0; i < 14; i++) ring.push([-R, D + R - (D + 2 * R) * (i / 14)]);
  for (const [gx, gy] of ring) {
    // pull the corners in and wobble the coastline
    const cx = gx < 0 ? -1 : gx > L ? 1 : 0, cy = gy < 0 ? -1 : gy > D ? 1 : 0;
    const k = cx && cy ? 0.55 : 0;
    const p = at(gx - cx * k, gy - cy * k);
    edge.push({ x: p.x + (rnd() - 0.5) * tw * 0.18, y: p.y + (rnd() - 0.5) * th * 0.18 });
  }

  // drop shadow and earthen cliff under the island
  g.save();
  g.filter = `blur(${Math.round(tw * 0.5)}px)`;
  g.fillStyle = 'rgba(0,0,0,.75)';
  path(edge, th * 1.6);
  g.fill();
  g.restore();
  const depth = th * 1.25;
  const cliff = g.createLinearGradient(0, at(0, 0).y, 0, at(L, D).y + depth);
  cliff.addColorStop(0, c.cliff[0]); cliff.addColorStop(1, c.cliff[1]);
  g.fillStyle = cliff;
  path(edge, depth);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 60; i++) {
    const p = edge[Math.floor(rnd() * edge.length)];
    const y = p.y + depth * (0.3 + rnd() * 0.6);
    g.beginPath(); g.moveTo(p.x - tw * 0.2, y); g.lineTo(p.x + tw * 0.2, y + (rnd() - 0.5) * 3); g.stroke();
  }

  // ------------------------------------------------ cobblestone top, clipped to the island
  g.save();
  path(edge);
  g.clip();
  const topG = g.createLinearGradient(at(0, D).x, at(0, 0).y, at(L, 0).x, at(L, D).y);
  topG.addColorStop(0, shade(GROUND[theme].base, 0.12)); topG.addColorStop(1, shade(GROUND[theme].base, -0.3));
  g.fillStyle = topG;
  g.fillRect(0, 0, W, H);
  groundFor(theme, g, iso, c, rnd);
  // light from the upper left, shade toward the lower right
  const lit = g.createLinearGradient(at(0, D).x, at(0, 0).y - th * 2, at(L, D).x, at(L, D).y);
  lit.addColorStop(0, 'rgba(255,225,170,.16)'); lit.addColorStop(0.55, 'rgba(0,0,0,0)'); lit.addColorStop(1, 'rgba(0,0,0,.35)');
  g.fillStyle = lit;
  g.fillRect(0, 0, W, H);
  g.restore();

  // ------------------------------------------------ dry grass fringe hanging over the rim
  const cx0 = at(L / 2, D / 2);
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length];
    const mx = (a.x + b.x) / 2 - cx0.x, my = (a.y + b.y) / 2 - cx0.y;
    const m = Math.hypot(mx, my * 2) || 1;
    const out = { x: mx / m, y: ((my * 2) / m) * 0.5 };
    for (let n = 0; n < 46; n++) {
      const k = rnd();
      const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k;
      const len = th * (0.35 + rnd() * 0.6);
      const ox = out.x * len * (0.5 + rnd()) + (rnd() - 0.5) * len * 0.6;
      const oy = out.y * len * (0.5 + rnd()) - len * (0.2 + rnd() * 0.5);
      g.strokeStyle = c.grass[Math.floor(rnd() * c.grass.length)];
      g.lineWidth = 0.8 + rnd() * 1.4;
      g.beginPath(); g.moveTo(x - out.x * len * 0.4, y - out.y * len * 0.4); g.quadraticCurveTo(x + ox * 0.4, y + oy * 0.2, x + ox, y + oy); g.stroke();
    }
  }
  // tufts poking through the stones near the back edges
  for (let i = 0; i < 40; i++) {
    const side = rnd() < 0.5;
    const p = at(side ? -0.6 + rnd() * 0.8 : rnd() * L, side ? rnd() * D : -0.6 + rnd() * 0.8);
    for (let k = 0; k < 7; k++) {
      g.strokeStyle = c.grass[Math.floor(rnd() * c.grass.length)];
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + (rnd() - 0.5) * tw * 0.2, p.y - th * (0.2 + rnd() * 0.3)); g.stroke();
    }
  }

  // ------------------------------------------------ citadel along the back edge
  citadel(g, iso, c, rnd);

  // ------------------------------------------------ vignette
  const vg = g.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.7)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  return cv;
}

// ---------------------------------------------------------------- themed ground + duelling ring
const GROUND: Record<ArenaTheme, { base: string; blades: string[]; patch: string; ring: string[]; rune: string }> = {
  meadow: { base: '#4f6a2c', blades: ['#6f9a3a', '#86b04a', '#5a8030', '#9cc25a', '#4a6a26'], patch: '#7a6440', ring: ['#a39274', '#8c7a5c', '#b3a284', '#7d6c50'], rune: '#ffd27a' },
  coast: { base: '#b89c70', blades: ['#d8c49a', '#c8b088', '#e4d4ae', '#a8906a'], patch: '#8a7a5c', ring: ['#b3b2a2', '#9a9a8c', '#c4c3b4', '#8a8b7e'], rune: '#8ae6ff' },
  thicket: { base: '#2e3a22', blades: ['#4a6a2c', '#5a7a34', '#3a5424', '#6a8a3a'], patch: '#3a2e1e', ring: ['#787e6c', '#6c7262', '#83897a', '#5e6456'], rune: '#c8a0ff' },
  volcanic: { base: '#3d302a', blades: ['#7a3c22', '#a85028', '#5a2a18', '#c86e32'], patch: '#261814', ring: ['#6c5c56', '#5e504a', '#7a6860', '#4e423e'], rune: '#ff8a3a' },
  highland: { base: '#546c64', blades: ['#709688', '#8eb4a6', '#5a7e72', '#a8cec0'], patch: '#424c50', ring: ['#94a0a6', '#828e94', '#a2aeb4', '#707c82'], rune: '#9ae2ff' },
  sanctum: { base: '#2a2244', blades: ['#5e4896', '#7a64b8', '#463472', '#9a84dc'], patch: '#1c1630', ring: ['#746c9c', '#645c88', '#847cb0', '#524a72'], rune: '#ffd86a' },
};

function groundFor(theme: ArenaTheme, g: CanvasRenderingContext2D, iso: Iso, c: Pal, rnd: () => number) {
  const { L, D, tw, th, at } = iso;
  const G = GROUND[theme];
  const any = () => at(-1.2 + rnd() * (L + 2.4), -1.2 + rnd() * (D + 2.4));
  // broad soft light/dark patches so the ground never looks flat
  for (let i = 0; i < 40; i++) {
    const p = any(), r = tw * (0.6 + rnd() * 1.4);
    const pg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const col = rnd() < 0.5 ? shade(G.base, 0.18) : shade(G.base, -0.22);
    pg.addColorStop(0, hexA(col, 0.7)); pg.addColorStop(1, hexA(col, 0));
    g.fillStyle = pg; g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2); g.fill();
  }
  // bare earth where fighters have scuffed the ground
  for (let i = 0; i < 14; i++) {
    const p = at(1 + rnd() * (L - 2), 0.5 + rnd() * (D - 1)), r = tw * (0.4 + rnd() * 0.7);
    const dg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    dg.addColorStop(0, hexA(G.patch, 0.75)); dg.addColorStop(1, hexA(G.patch, 0));
    g.fillStyle = dg; g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2); g.fill();
  }
  if (theme === 'coast') {
    // wind ripples in the sand, wet dark sand toward the front, shells and pebbles
    g.lineWidth = 1.1;
    for (let i = 0; i < 160; i++) {
      const p = any(), w = tw * (0.2 + rnd() * 0.4);
      g.strokeStyle = rnd() < 0.5 ? 'rgba(90,70,40,.35)' : 'rgba(255,245,220,.3)';
      g.beginPath(); g.moveTo(p.x - w, p.y); g.quadraticCurveTo(p.x, p.y - th * 0.12, p.x + w, p.y + th * 0.05); g.stroke();
    }
    const wet = g.createLinearGradient(0, at(0, 0).y, 0, at(L, D).y);
    wet.addColorStop(0, 'rgba(40,60,70,0)'); wet.addColorStop(1, 'rgba(40,60,70,.35)');
    g.fillStyle = wet; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    for (let i = 0; i < 5; i++) {
      const p = at(rnd() * L, rnd() * D), r = tw * (0.3 + rnd() * 0.4);
      const wg = g.createRadialGradient(p.x - r * 0.3, p.y - r * 0.15, 0, p.x, p.y, r);
      wg.addColorStop(0, '#9ad8e8'); wg.addColorStop(0.7, '#3a7a90'); wg.addColorStop(1, 'rgba(58,122,144,0)');
      g.fillStyle = wg; g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.45, 0, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 60; i++) {
      const p = any(), r = 1.2 + rnd() * 2.4;
      g.fillStyle = rnd() < 0.3 ? '#f4e8e0' : rnd() < 0.5 ? '#e8b8a0' : '#7a7a70';
      g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.6, rnd(), 0, Math.PI * 2); g.fill();
    }
  } else {
    // dense short grass (meadow) or moss with fallen leaves and roots (thicket)
    const n = theme === 'meadow' ? 5200 : 2600;
    for (let i = 0; i < n; i++) {
      const p = any(), len = th * (0.08 + rnd() * 0.16);
      g.strokeStyle = G.blades[Math.floor(rnd() * G.blades.length)];
      g.globalAlpha = 0.3 + rnd() * 0.4;
      g.lineWidth = 0.7 + rnd() * 0.6;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + (rnd() - 0.5) * len * 0.8, p.y - len); g.stroke();
    }
    g.globalAlpha = 1;
    if (theme === 'meadow') {
      for (let i = 0; i < 120; i++) {
        const p = any();
        g.fillStyle = ['#fff4c8', '#ffd84a', '#e8a8d8', '#ffffff', '#a8c8ff'][Math.floor(rnd() * 5)];
        g.beginPath(); g.arc(p.x, p.y, 1 + rnd() * 1.3, 0, Math.PI * 2); g.fill();
      }
    } else {
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        let p = any();
        g.strokeStyle = '#2a1e12'; g.lineWidth = 3 + rnd() * 3;
        g.beginPath(); g.moveTo(p.x, p.y);
        for (let k = 0; k < 4; k++) { p = { x: p.x + (rnd() - 0.5) * tw * 0.7, y: p.y + (rnd() - 0.3) * th * 0.4 }; g.lineTo(p.x, p.y); }
        g.stroke();
      }
      g.lineCap = 'butt';
      for (let i = 0; i < 160; i++) {
        const p = any(), r = 1.5 + rnd() * 2.5;
        g.fillStyle = ['#8a5a20', '#a8742a', '#6a3e18', '#c89040'][Math.floor(rnd() * 4)];
        g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.5, rnd() * 3, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 14; i++) {
        const p = at(-0.8 + rnd() * (L + 1.6), rnd() < 0.5 ? -0.8 + rnd() * 1.2 : D - 0.4 + rnd() * 1.2), r = 2 + rnd() * 3;
        g.fillStyle = '#e8e0d0'; g.fillRect(p.x - 0.8, p.y - r, 1.6, r);
        g.fillStyle = rnd() < 0.5 ? '#c84a3a' : '#b89adc';
        g.beginPath(); g.ellipse(p.x, p.y - r, r, r * 0.6, 0, Math.PI, 0); g.fill();
      }
    }
  }

  // the old duelling ring in the middle: a circle of set flagstones with faintly glowing runes
  const mid = at(L / 2, D / 2);
  const RX = tw * 2.6, RY = RX * 0.5;
  const ringStones = 34;
  for (let i = 0; i < ringStones; i++) {
    const a0 = (i / ringStones) * Math.PI * 2, a1 = ((i + 0.86) / ringStones) * Math.PI * 2;
    const pt = (a: number, k: number) => ({ x: mid.x + Math.cos(a) * RX * k, y: mid.y + Math.sin(a) * RY * k });
    const q = [pt(a0, 0.9), pt(a1, 0.9), pt(a1, 1.08), pt(a0, 1.08)];
    const col = G.ring[Math.floor(rnd() * G.ring.length)];
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.beginPath(); q.forEach((p, j) => (j ? g.lineTo(p.x + 1, p.y + 1.5) : g.moveTo(p.x + 1, p.y + 1.5))); g.closePath(); g.fill();
    const sg = g.createLinearGradient(q[0].x, q[0].y - 4, q[2].x, q[2].y + 4);
    sg.addColorStop(0, shade(col, 0.2)); sg.addColorStop(1, shade(col, -0.22));
    g.fillStyle = sg;
    g.beginPath(); q.forEach((p, j) => (j ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    if (i % 4 === 0) {
      const m = pt((a0 + a1) / 2, 0.99);
      glow(g, m.x, m.y, tw * 0.22, G.rune, 0.5);
      g.strokeStyle = G.rune; g.lineWidth = 1.2; g.globalAlpha = 0.85;
      g.beginPath(); g.moveTo(m.x - 3, m.y + 1.5); g.lineTo(m.x, m.y - 1.5); g.lineTo(m.x + 3, m.y + 1.5); g.moveTo(m.x, m.y - 1.5); g.lineTo(m.x, m.y + 2); g.stroke();
      g.globalAlpha = 1;
    }
  }
  // worn centre stone with a faded crest
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(mid.x + 1, mid.y + 2, RX * 0.3, RY * 0.3, 0, 0, Math.PI * 2); g.fill();
  const cg = g.createRadialGradient(mid.x - RX * 0.08, mid.y - RY * 0.1, 0, mid.x, mid.y, RX * 0.3);
  cg.addColorStop(0, shade(G.ring[0], 0.2)); cg.addColorStop(1, shade(G.ring[3], -0.15));
  g.fillStyle = cg; g.beginPath(); g.ellipse(mid.x, mid.y, RX * 0.28, RY * 0.28, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = hexA(G.rune, 0.45); g.lineWidth = 1.4;
  g.beginPath(); g.ellipse(mid.x, mid.y, RX * 0.18, RY * 0.18, 0, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; g.beginPath(); g.moveTo(mid.x, mid.y); g.lineTo(mid.x + Math.cos(a) * RX * 0.18, mid.y + Math.sin(a) * RY * 0.18); g.stroke(); }
  void c;
}

// ---------------------------------------------------------------- pieces

function citadel(g: CanvasRenderingContext2D, iso: Iso, c: Pal, rnd: () => number) {
  const { L, tw, th } = iso;
  const at = iso.at;
  const m = -1.35; // wall line just behind the far edge
  const a = at(-0.2, m), b = at(L + 0.6, m);
  const H1 = th * 2.6; // ground floor
  const H2 = th * 1.25; // upper terrace
  const along = (k: number, dy = 0) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + dy });
  const quad = (p1: Pt, p2: Pt, h1: number, h2: number) => { g.beginPath(); g.moveTo(p1.x, p1.y - h1); g.lineTo(p2.x, p2.y - h1); g.lineTo(p2.x, p2.y - h2); g.lineTo(p1.x, p1.y - h2); g.closePath(); };

  // shadow cast forward onto the island
  g.save();
  g.filter = `blur(${Math.round(tw * 0.35)}px)`;
  g.fillStyle = 'rgba(0,0,0,.5)';
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b.x - tw * 0.3, b.y + th * 0.9); g.lineTo(a.x - tw * 0.3, a.y + th * 0.9); g.closePath(); g.fill();
  g.restore();

  // main wall face with stone courses
  const face = g.createLinearGradient(0, a.y - H1, 0, a.y);
  face.addColorStop(0, c.wall[0]); face.addColorStop(1, c.wall[1]);
  g.fillStyle = face;
  quad(a, b, 0, H1); g.fill();
  g.strokeStyle = 'rgba(60,35,15,.28)';
  g.lineWidth = 1;
  for (let r = 1; r < 8; r++) { const h = (H1 * r) / 8; const p = along(0, -h), q = along(1, -h); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
  // arches with warm light inside
  const nA = 7;
  for (let i = 0; i < nA; i++) {
    const p1 = along((i + 0.22) / nA), p2 = along((i + 0.78) / nA);
    const ah = H1 * 0.62;
    const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    const wdt = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    g.fillStyle = c.arch;
    g.beginPath(); g.moveTo(p1.x, p1.y); g.lineTo(p1.x, p1.y - ah); g.quadraticCurveTo(mid.x, mid.y - ah - wdt * 0.75, p2.x, p2.y - ah); g.lineTo(p2.x, p2.y); g.closePath(); g.fill();
    glow(g, mid.x, mid.y - ah * 0.35, wdt * 0.6, c.glow, 0.35);
    g.strokeStyle = c.wall[2]; g.lineWidth = 2;
    g.beginPath(); g.moveTo(p1.x, p1.y - ah); g.quadraticCurveTo(mid.x, mid.y - ah - wdt * 0.75, p2.x, p2.y - ah); g.stroke();
  }
  // pilasters
  for (let i = 0; i <= nA; i++) {
    const p = along(i / nA);
    const w = tw * 0.16;
    const pg = g.createLinearGradient(p.x - w, 0, p.x + w, 0);
    pg.addColorStop(0, c.wall[0]); pg.addColorStop(1, c.wall[2]);
    g.fillStyle = pg;
    g.fillRect(p.x - w / 2, p.y - H1, w, H1);
  }
  // cornice with round shield ornaments
  g.fillStyle = c.wall[2];
  quad(a, b, H1, H1 + th * 0.18); g.fill();
  for (let i = 0; i < 14; i++) {
    const p = along((i + 0.5) / 14, -H1 - th * 0.05);
    const og = g.createRadialGradient(p.x - 2, p.y - 2, 0, p.x, p.y, tw * 0.1);
    og.addColorStop(0, '#ffe7a0'); og.addColorStop(1, c.trim);
    g.fillStyle = og;
    g.beginPath(); g.ellipse(p.x, p.y, tw * 0.09, tw * 0.09, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(60,30,8,.7)'; g.stroke();
  }
  // upper terrace, set back, with a balustrade
  const a2 = { x: a.x + tw * 0.25, y: a.y - th * 0.12 }, b2 = { x: b.x + tw * 0.25, y: b.y - th * 0.12 };
  const up = g.createLinearGradient(0, a2.y - H1 - H2, 0, a2.y - H1);
  up.addColorStop(0, c.wall[0]); up.addColorStop(1, c.wall[1]);
  g.fillStyle = up;
  quad(a2, b2, H1 + th * 0.18, H1 + H2); g.fill();
  g.fillStyle = c.wall[2];
  for (let i = 0; i <= 24; i++) {
    const k = i / 24;
    const p = { x: a2.x + (b2.x - a2.x) * k, y: a2.y + (b2.y - a2.y) * k };
    g.fillRect(p.x - 1.5, p.y - H1 - H2 - th * 0.35, 3, th * 0.35);
  }
  g.strokeStyle = c.wall[0]; g.lineWidth = 3;
  g.beginPath(); g.moveTo(a2.x, a2.y - H1 - H2 - th * 0.36); g.lineTo(b2.x, b2.y - H1 - H2 - th * 0.36); g.stroke();
  // cloth banners hanging from the terrace
  for (const k of [0.18, 0.5, 0.82]) {
    const p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k - H1 - th * 0.15 };
    const w = tw * 0.32, hh = H1 * 0.55;
    const bg = g.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0);
    bg.addColorStop(0, shade(c.cloth, 0.15)); bg.addColorStop(1, shade(c.cloth, -0.35));
    g.fillStyle = bg;
    g.beginPath(); g.moveTo(p.x - w / 2, p.y - w * 0.25); g.lineTo(p.x + w / 2, p.y + w * 0.25); g.lineTo(p.x + w / 2, p.y + hh + w * 0.25); g.lineTo(p.x, p.y + hh * 0.85); g.lineTo(p.x - w / 2, p.y + hh - w * 0.25); g.closePath(); g.fill();
    g.fillStyle = c.trim;
    g.beginPath(); g.arc(p.x, p.y + hh * 0.35, w * 0.16, 0, Math.PI * 2); g.fill();
  }

  // stone guardian at the left corner, tall column at the right, braziers along the wall
  statue(g, at(-1.3, -0.7), tw, th, c);
  column(g, at(L + 1.2, -0.9), tw, th, c);
  for (const p of [at(-0.4, -0.55), at(L * 0.5, -0.75), at(L + 0.4, -0.55)]) brazier(g, p, tw, th, c, rnd);
}

function statue(g: CanvasRenderingContext2D, p: Pt, tw: number, th: number, c: Pal) {
  const s = tw * 0.9;
  const sg = g.createLinearGradient(p.x - s * 0.4, 0, p.x + s * 0.4, 0);
  sg.addColorStop(0, c.wall[0]); sg.addColorStop(1, c.wall[2]);
  g.fillStyle = c.wall[2];
  g.fillRect(p.x - s * 0.35, p.y - th * 0.6, s * 0.7, th * 0.6);
  g.fillStyle = c.wall[1];
  g.fillRect(p.x - s * 0.35, p.y - th * 0.7, s * 0.7, th * 0.15);
  const y0 = p.y - th * 0.7;
  g.fillStyle = sg;
  // legs, armoured torso, shoulders, helmeted head
  g.beginPath();
  g.moveTo(p.x - s * 0.18, y0); g.lineTo(p.x - s * 0.14, y0 - s * 0.7); g.lineTo(p.x - s * 0.3, y0 - s * 0.95); g.lineTo(p.x - s * 0.22, y0 - s * 1.35);
  g.lineTo(p.x + s * 0.22, y0 - s * 1.35); g.lineTo(p.x + s * 0.3, y0 - s * 0.95); g.lineTo(p.x + s * 0.14, y0 - s * 0.7); g.lineTo(p.x + s * 0.18, y0); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(p.x, y0 - s * 1.5, s * 0.13, s * 0.17, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = c.wall[2];
  g.fillRect(p.x - s * 0.1, y0 - s * 1.52, s * 0.2, s * 0.035);
  // spear
  g.strokeStyle = c.wall[2]; g.lineWidth = Math.max(2, s * 0.04);
  g.beginPath(); g.moveTo(p.x + s * 0.34, y0); g.lineTo(p.x + s * 0.34, y0 - s * 2.05); g.stroke();
  g.fillStyle = c.wall[1];
  g.beginPath(); g.moveTo(p.x + s * 0.34, y0 - s * 2.3); g.lineTo(p.x + s * 0.42, y0 - s * 2.02); g.lineTo(p.x + s * 0.26, y0 - s * 2.02); g.closePath(); g.fill();
  g.fillStyle = 'rgba(30,20,10,.35)';
  g.fillRect(p.x - s * 0.35, p.y - th * 0.25, s * 0.7, th * 0.25);
}

function column(g: CanvasRenderingContext2D, p: Pt, tw: number, th: number, c: Pal) {
  const w = tw * 0.55, h = th * 5.2;
  const cg = g.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0);
  cg.addColorStop(0, c.wall[0]); cg.addColorStop(0.6, c.wall[1]); cg.addColorStop(1, c.wall[2]);
  g.fillStyle = cg;
  g.fillRect(p.x - w / 2, p.y - h, w, h);
  g.strokeStyle = 'rgba(60,35,15,.3)';
  g.lineWidth = 1;
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(p.x - w / 2 + (w * i) / 4, p.y - h); g.lineTo(p.x - w / 2 + (w * i) / 4, p.y); g.stroke(); }
  g.fillStyle = c.wall[0];
  g.beginPath(); g.ellipse(p.x, p.y - h, w * 0.7, w * 0.25, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = c.wall[2];
  g.beginPath(); g.ellipse(p.x, p.y - h + w * 0.12, w * 0.62, w * 0.2, 0, 0, Math.PI); g.fill();
}

function brazier(g: CanvasRenderingContext2D, p: Pt, tw: number, th: number, c: Pal, rnd: () => number) {
  const w = tw * 0.22, h = th * 0.9;
  g.fillStyle = '#2a1a10';
  g.fillRect(p.x - w * 0.12, p.y - h, w * 0.24, h);
  const bowl = g.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0);
  bowl.addColorStop(0, '#6a4a2a'); bowl.addColorStop(1, '#24160c');
  g.fillStyle = bowl;
  g.beginPath(); g.moveTo(p.x - w / 2, p.y - h); g.lineTo(p.x + w / 2, p.y - h); g.lineTo(p.x + w * 0.3, p.y - h + w * 0.4); g.lineTo(p.x - w * 0.3, p.y - h + w * 0.4); g.closePath(); g.fill();
  glow(g, p.x, p.y - h - w * 0.3, tw * 1.1, c.fire, 0.55);
  for (let i = 0; i < 3; i++) {
    const fx = p.x + (rnd() - 0.5) * w * 0.5, fh = w * (0.9 + rnd() * 0.8);
    const fg = g.createLinearGradient(0, p.y - h, 0, p.y - h - fh);
    fg.addColorStop(0, '#fff2b0'); fg.addColorStop(0.4, c.fire); fg.addColorStop(1, 'rgba(200,40,10,0)');
    g.fillStyle = fg;
    g.beginPath(); g.moveTo(fx - w * 0.3, p.y - h); g.quadraticCurveTo(fx - w * 0.2, p.y - h - fh * 0.6, fx, p.y - h - fh); g.quadraticCurveTo(fx + w * 0.2, p.y - h - fh * 0.6, fx + w * 0.3, p.y - h); g.closePath(); g.fill();
  }
}

function isoBlock(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, side: string) {
  const top = g.fillStyle;
  g.beginPath(); g.moveTo(x, y - w * 0.25); g.lineTo(x + w / 2, y); g.lineTo(x, y + w * 0.25); g.lineTo(x - w / 2, y); g.closePath(); g.fill();
  g.fillStyle = side;
  g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x, y + w * 0.25); g.lineTo(x, y + w * 0.25 + h); g.lineTo(x - w / 2, y + h); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x, y + w * 0.25); g.lineTo(x, y + w * 0.25 + h); g.lineTo(x + w / 2, y + h); g.closePath(); g.fill();
  g.fillStyle = top;
}

function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  const gg = g.createRadialGradient(x, y, 0, x, y, r);
  gg.addColorStop(0, hexA(color, a)); gg.addColorStop(1, hexA(color, 0));
  const op = g.globalCompositeOperation;
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = gg;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalCompositeOperation = op;
}

function shade(h: string, f: number) {
  const n = parseInt(h.slice(1), 16);
  let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  const m = f < 0 ? 0 : 255, k = Math.abs(f);
  r = Math.round(r + (m - r) * k); gg = Math.round(gg + (m - gg) * k); b = Math.round(b + (m - b) * k);
  return `rgb(${r},${gg},${b})`;
}
function hexA(h: string, a: number) {
  if (h.startsWith('rgb(')) return h.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  const n = parseInt(h.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
