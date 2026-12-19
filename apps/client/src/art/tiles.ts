import type { Appearance } from '@wildbond/shared';

/** Canvas tile painters, ported from the prototype and extended for the new map. */
type G = CanvasRenderingContext2D;
let sd = 1;
const sr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
export const seedTiles = (s: number) => { sd = s; };
const ci = (g: G, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const el = (g: G, x: number, y: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
const rr = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

function tuft(g: G, x: number, y: number, h: number, a: string, b: string) {
  g.fillStyle = a;
  for (const i of [-1, 0, 1]) {
    g.beginPath(); g.moveTo(x + i * h * .22 - h * .08, y); g.lineTo(x + i * h * .42, y - h * (i ? .85 : 1)); g.lineTo(x + i * h * .22 + h * .08, y); g.fill();
  }
  g.fillStyle = b;
  g.beginPath(); g.moveTo(x - h * .05, y); g.lineTo(x + h * .06, y - h * .8); g.lineTo(x + h * .1, y); g.fill();
}

/** Many thin grass blades in square tile space (projected onto the iso diamond later). */
function blades(g: G, s: number, n: number, cols: string[], len: number) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = sr() * s, y = sr() * s, l = s * len * (0.5 + sr());
    g.strokeStyle = cols[Math.floor(sr() * cols.length)];
    g.lineWidth = s * 0.018 + sr() * s * 0.015;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.55, y - l * 0.55 + (sr() - 0.5) * l * 0.3); g.stroke();
  }
}
function base(g: G, s: number, a: string, b: string) {
  const gr = g.createLinearGradient(0, 0, s, s);
  gr.addColorStop(0, a); gr.addColorStop(1, b);
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
}
function mottle(g: G, s: number, n: number, dark: string, light: string) {
  for (let i = 0; i < n; i++) { g.fillStyle = sr() < 0.5 ? dark : light; el(g, sr() * s, sr() * s, s * (0.05 + sr() * 0.12), s * (0.04 + sr() * 0.08)); }
}

export const TILE_PAINTERS: Record<string, (g: G, s: number) => void> = {
  '.'(g, s) {
    base(g, s, '#5f8c38', '#4e7a2c');
    mottle(g, s, 6, 'rgba(40,70,20,.35)', 'rgba(150,190,90,.18)');
    blades(g, s, 26, ['#6f9e3e', '#456f26', '#86b04c', '#5a8a32'], 0.12);
    if (sr() < 0.15) { g.fillStyle = '#9a9080'; el(g, sr() * s, sr() * s, s * 0.04, s * 0.03); }
  },
  ','(g, s) {
    // beveled 3D flagstones: multi-toned slate & warm stone with dark mortar, lit bevels, and crevice moss
    base(g, s, '#4c4840', '#3a3630');
    const rows = 4, cols = 4;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const w = s / cols, h = s / rows;
      const x = c * w + (r % 2 ? w * 0.5 : 0) - w * 0.5 + (sr() - 0.5) * w * 0.14;
      const y = r * h + (sr() - 0.5) * h * 0.14;
      const tone = ['#9e998c', '#8e8a7e', '#aba596', '#837f74', '#969286'][Math.floor(sr() * 5)];
      const gr = g.createLinearGradient(x, y, x + w, y + h);
      gr.addColorStop(0, tone); gr.addColorStop(1, '#58544b');
      g.fillStyle = 'rgba(18,15,10,.58)'; rr(g, x + 1.4, y + 1.4, w * 0.9, h * 0.86, w * 0.22);
      g.fillStyle = gr; rr(g, x, y, w * 0.9, h * 0.86, w * 0.22);
      g.fillStyle = 'rgba(255,250,235,.24)'; rr(g, x + w * 0.1, y + h * 0.08, w * 0.55, h * 0.16, w * 0.08);
      if (sr() < 0.16) { g.fillStyle = 'rgba(84,122,52,.42)'; ci(g, x + w * 0.82, y + h * 0.78, w * 0.12); }
    }
    for (let i = 0; i < 20; i++) { g.fillStyle = sr() < 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,245,220,.11)'; g.fillRect(sr() * s, sr() * s, 1.2, 1.2); }
  },
  g(g, s) { base(g, s, '#557f30', '#446a24'); mottle(g, s, 5, 'rgba(30,60,15,.35)', 'rgba(140,180,80,.15)'); blades(g, s, 40, ['#3f6a22', '#5f9036', '#7aa848'], 0.18); },
  h(g, s) { base(g, s, '#5a7f2c', '#486a22'); mottle(g, s, 5, 'rgba(30,60,15,.35)', 'rgba(170,180,80,.18)'); blades(g, s, 44, ['#3d6420', '#6a9434', '#8aac48', '#a8a850'], 0.2); },
  G(g, s) {
    base(g, s, '#2c4a2c', '#1f3a22'); mottle(g, s, 6, 'rgba(10,25,10,.45)', 'rgba(90,130,90,.12)');
    blades(g, s, 40, ['#1d3a1f', '#2f5a34', '#3f6a44'], 0.2);
    if (sr() < 0.4) { g.fillStyle = '#9a7ad0'; ci(g, s * sr(), s * sr(), s * 0.025); }
  },
  w(g, s) {
    base(g, s, '#1f5a7a', '#163f5c');
    g.strokeStyle = 'rgba(160,220,240,.28)'; g.lineWidth = s * 0.025;
    for (let i = 0; i < 3; i++) { const x = sr() * s, y = sr() * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.12, y - s * 0.05, x + s * 0.24, y); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.08)'; el(g, s * sr(), s * sr(), s * 0.2, s * 0.06);
  },
  f(g, s) {
    TILE_PAINTERS['.'](g, s);
    for (let i = 0; i < 4; i++) {
      const x = s * (0.15 + sr() * 0.7), y = s * (0.15 + sr() * 0.7);
      g.fillStyle = ['#e8e0d0', '#d88aa8', '#e8c860', '#a8a0e0'][Math.floor(sr() * 4)];
      for (let a = 0; a < 5; a++) ci(g, x + Math.cos(a * 1.257) * s * 0.03, y + Math.sin(a * 1.257) * s * 0.03, s * 0.022);
      g.fillStyle = '#c8901a'; ci(g, x, y, s * 0.016);
    }
  },
  d(g, s) { base(g, s, '#d2bc84', '#b9a068'); mottle(g, s, 8, 'rgba(120,90,40,.2)', 'rgba(255,245,210,.2)'); for (let i = 0; i < 20; i++) { g.fillStyle = sr() < 0.5 ? '#a89060' : '#e8d8a8'; g.fillRect(sr() * s, sr() * s, 1.2, 1.2); } },
  k(g, s) { base(g, s, '#a8a060', '#8c8448'); blades(g, s, 30, ['#7a7a3a', '#b8b06a', '#9a9450'], 0.14); },
  p(g, s) { base(g, s, '#3c8c9a', '#2a7080'); mottle(g, s, 5, 'rgba(20,60,70,.3)', 'rgba(180,240,240,.2)'); g.fillStyle = '#b8a670'; for (let i = 0; i < 3; i++) ci(g, sr() * s, sr() * s, s * 0.04); },
  '='(g, s) {
    base(g, s, '#4a311c', '#2e1d0f');
    for (let i = 0; i < 5; i++) {
      const y = i * (s / 5);
      const gr = g.createLinearGradient(0, y, s, y + s / 5);
      gr.addColorStop(0, i % 2 ? '#986a40' : '#845934');
      gr.addColorStop(1, i % 2 ? '#6e4928' : '#5e3d20');
      g.fillStyle = gr; rr(g, 1, y + 1, s - 2, s / 5 - 2, 1.8);
      g.fillStyle = 'rgba(255,236,200,.18)'; g.fillRect(2, y + 1.4, s - 4, 1.4);
      g.fillStyle = 'rgba(30,16,8,.55)';
      ci(g, 4, y + s / 10, 1.1); ci(g, s - 4, y + s / 10, 1.1);
    }
    g.fillStyle = '#321e0e'; g.fillRect(0, 0, s, 2.4); g.fillRect(0, s - 2.4, s, 2.4);
  },
  r(g, s) { base(g, s, '#6c6258', '#4f463e'); mottle(g, s, 6, 'rgba(20,16,12,.35)', 'rgba(190,170,150,.18)'); blades(g, s, 32, ['#7c725a', '#948a6a', '#5a5248'], 0.15); },
  v(g, s) {
    base(g, s, '#3a241e', '#261612'); mottle(g, s, 6, 'rgba(15,6,4,.45)', 'rgba(210,110,50,.16)');
    blades(g, s, 28, ['#5a3624', '#7a4428', '#c86a2a'], 0.14);
    if (sr() < 0.35) { g.fillStyle = '#ff8a3a'; ci(g, s * sr(), s * sr(), s * 0.024); }
  },
  m(g, s) {
    base(g, s, '#3a140c', '#1f0804');
    mottle(g, s, 6, '#ff4818', '#ff9a2e');
    g.strokeStyle = '#ffd26a'; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(0, s * sr()); g.quadraticCurveTo(s * 0.5, s * sr(), s, s * sr()); g.stroke();
  },
  z(g, s) {
    base(g, s, '#4c6672', '#354b56'); mottle(g, s, 5, 'rgba(20,30,40,.35)', 'rgba(150,210,240,.18)');
    blades(g, s, 34, ['#5c7c88', '#7aa4b0', '#c8d67a'], 0.17);
  },
  c(g, s) {
    base(g, s, '#8aa8a2', '#688a84'); mottle(g, s, 6, 'rgba(40,60,60,.25)', 'rgba(235,250,255,.25)');
    blades(g, s, 34, ['#a4c6be', '#cce6df', '#729890'], 0.16);
  },
  u(g, s) {
    base(g, s, '#2e2646', '#1e1830'); mottle(g, s, 6, 'rgba(10,6,20,.45)', 'rgba(160,120,240,.18)');
    blades(g, s, 32, ['#4a3a72', '#6a529a', '#8c72c8'], 0.16);
    if (sr() < 0.35) { g.fillStyle = '#d8b4ff'; ci(g, s * sr(), s * sr(), s * 0.024); }
  },
  a(g, s) {
    base(g, s, '#1f2e58', '#121b38'); mottle(g, s, 5, 'rgba(8,10,25,.4)', 'rgba(140,210,255,.24)');
    for (let i = 0; i < 4; i++) { g.fillStyle = '#fff0a8'; ci(g, sr() * s, sr() * s, s * 0.022); }
  },
  // biome base turfs when using '.' in regional maps
  '.volcanic'(g, s) { base(g, s, '#4e443e', '#3c342e'); mottle(g, s, 7, 'rgba(20,14,10,.35)', 'rgba(140,120,100,.15)'); if (sr() < 0.22) { g.fillStyle = '#6c625a'; el(g, sr() * s, sr() * s, s * 0.06, s * 0.04); } },
  '.highland'(g, s) { base(g, s, '#6a8272', '#52685a'); mottle(g, s, 6, 'rgba(30,45,35,.3)', 'rgba(200,225,210,.18)'); blades(g, s, 20, ['#7a9684', '#98b4a0', '#587062'], 0.12); },
  '.sanctum'(g, s) { base(g, s, '#342c4c', '#241d38'); mottle(g, s, 6, 'rgba(12,8,24,.4)', 'rgba(180,160,240,.16)'); if (sr() < 0.25) { g.fillStyle = '#8c7ad8'; ci(g, sr() * s, sr() * s, s * 0.025); } },
  '.tavern'(g, s) {
    base(g, s, '#6d4423', '#523018');
    const planks = 4;
    for (let i = 0; i < planks; i++) {
      const y = (i * s) / planks, h = s / planks;
      g.fillStyle = i % 2 ? '#784c28' : '#633d1f';
      g.fillRect(0, y, s, h - 1);
      g.fillStyle = 'rgba(28,14,6,.55)';
      g.fillRect(0, y + h - 1.2, s, 1.2);
      const seam = ((i * 19 + 11) % (s - 8)) + 4;
      g.fillRect(seam, y, 1.1, h);
      g.fillStyle = 'rgba(255,216,155,.08)';
      g.fillRect(0, y + 1, s, 1.5);
    }
  },
  ',tavern'(g, s) {
    base(g, s, '#7b2226', '#5c171b');
    g.strokeStyle = '#d8a84a';
    g.lineWidth = s * 0.09;
    g.strokeRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
    g.strokeStyle = 'rgba(255,220,140,.28)';
    g.lineWidth = s * 0.03;
    g.strokeRect(s * 0.18, s * 0.18, s * 0.64, s * 0.64);
    g.fillStyle = 'rgba(226,184,92,.22)';
    el(g, s * 0.5, s * 0.5, s * 0.16, s * 0.16);
  },
  '=tavern'(g, s) {
    base(g, s, '#85562d', '#68401f');
    const planks = 4;
    for (let i = 0; i < planks; i++) {
      const y = (i * s) / planks, h = s / planks;
      g.fillStyle = i % 2 ? '#8f5d32' : '#7a4d27';
      g.fillRect(0, y, s, h - 1);
      g.fillStyle = 'rgba(36,18,8,.5)';
      g.fillRect(0, y + h - 1.2, s, 1.2);
      const seam = ((i * 13 + 7) % (s - 8)) + 4;
      g.fillRect(seam, y, 1.1, h);
      g.fillStyle = 'rgba(255,230,175,.11)';
      g.fillRect(0, y + 1, s, 1.4);
    }
  },
  T(g, s) { TILE_PAINTERS['.'](g, s); g.fillStyle = 'rgba(0,0,0,.2)'; el(g, s * .52, s * .88, s * .36, s * .1); g.fillStyle = '#7a4e2a'; g.fillRect(s * .44, s * .6, s * .12, s * .28); g.fillStyle = '#2c6633'; ci(g, s * .5, s * .44, s * .4); g.fillStyle = '#3d8a3e'; ci(g, s * .43, s * .38, s * .28); g.fillStyle = '#69ad4e'; ci(g, s * .36, s * .3, s * .1); },
  H(g, s) { TILE_PAINTERS['.'](g, s); g.fillStyle = '#8d949c'; el(g, s / 2, s * .56, s * .44, s * .34); g.fillStyle = '#c5cbd1'; el(g, s / 2, s * .52, s * .42, s * .3); g.fillStyle = '#4fd0e0'; el(g, s / 2, s * .55, s * .32, s * .2); g.fillStyle = '#d6fbff'; el(g, s * .42, s * .5, s * .1, s * .05); },
  S(g, s) { TILE_PAINTERS['.'](g, s); g.fillStyle = 'rgba(0,0,0,.18)'; el(g, s * .5, s * .9, s * .22, s * .06); g.fillStyle = '#6e4524'; g.fillRect(s * .46, s * .45, s * .08, s * .45); g.fillStyle = '#c98f52'; rr(g, s * .16, s * .18, s * .68, s * .36, 4); g.fillStyle = '#8a5a2b'; g.fillRect(s * .27, s * .28, s * .46, s * .05); g.fillRect(s * .27, s * .39, s * .32, s * .05); },
  // cottage: roof when the tile above is not a cottage, wall + door otherwise
  Broof(g, s) { TILE_PAINTERS['.'](g, s); g.fillStyle = '#b8452e'; g.beginPath(); g.moveTo(-1, s); g.lineTo(s * .5, s * .05); g.lineTo(s + 1, s); g.fill(); g.fillStyle = '#d4603f'; g.beginPath(); g.moveTo(s * .12, s); g.lineTo(s * .5, s * .2); g.lineTo(s * .5, s); g.fill(); g.fillStyle = '#7a2a1c'; g.fillRect(0, s * .9, s, s * .1); },
  Bwall(g, s) { g.fillStyle = '#f0e0c0'; g.fillRect(0, 0, s, s); g.fillStyle = '#d8c49c'; for (let y = s * .2; y < s; y += s * .25) g.fillRect(0, y, s, 2); g.fillStyle = '#7a4e2a'; rr(g, s * .36, s * .42, s * .28, s * .58, 3); g.fillStyle = '#5bb0e0'; g.fillRect(s * .08, s * .2, s * .2, s * .18); g.fillRect(s * .72, s * .2, s * .2, s * .18); },
};

/** Draws a person (player or NPC) facing a direction, on a square of size s. */
export function paintPerson(g: G, s: number, dir: 'up' | 'down' | 'left' | 'right', look: { body: string; hat: string; skin?: string; hair?: string; robe?: boolean }) {
  const c = s / 2, b = s * .92;
  g.fillStyle = 'rgba(0,0,0,.25)'; el(g, c, s * .93, s * .26, s * .07);
  g.fillStyle = '#2b3045'; rr(g, c - s * .17, b - s * .26, s * .13, s * .26, 3); rr(g, c + s * .04, b - s * .26, s * .13, s * .26, 3);
  g.fillStyle = look.body; rr(g, c - s * .23, b - s * (look.robe ? .58 : .58), s * .46, s * (look.robe ? .52 : .38), s * .12);
  g.fillStyle = look.skin ?? '#f1c39a'; ci(g, c, b - s * .7, s * .19);
  g.fillStyle = look.hat; g.beginPath(); g.arc(c, b - s * .73, s * .2, Math.PI, 0); g.fill();
  if (dir === 'up') { g.fillStyle = look.hair ?? look.hat; ci(g, c, b - s * .7, s * .19); return; }
  const bx = dir === 'left' ? c - s * .32 : dir === 'right' ? c : c - s * .2, bw = dir === 'down' ? s * .4 : s * .32;
  g.fillStyle = look.hat; g.fillRect(bx, b - s * .76, bw, s * .06);
  g.fillStyle = '#1d1d28';
  const ex = dir === 'left' ? [c - s * .1] : dir === 'right' ? [c + s * .1] : [c - s * .07, c + s * .07];
  for (const e of ex) ci(g, e, b - s * .66, s * .028);
}

export function playerLook(a: Appearance) {
  return { body: a.outfit, hat: a.hairStyle === 'cap' ? a.outfit : a.hair, skin: a.skin, hair: a.hair };
}

export const NPC_LOOKS: Record<string, { body: string; hat: string; robe?: boolean }> = {
  E: { body: '#6a4aa0', hat: '#e0d0ff', robe: true },
  N: { body: '#8a6a3a', hat: '#e8e8e8', robe: true },
  Q: { body: '#3a6a8a', hat: '#5a3a1a' },
  K: { body: '#7a4a2a', hat: '#2a1a12' },
  W: { body: '#1b6f73', hat: '#e8c35a', robe: true },
};
