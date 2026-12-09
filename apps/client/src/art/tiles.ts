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

export const TILE_PAINTERS: Record<string, (g: G, s: number) => void> = {
  '.'(g, s) { g.fillStyle = '#8ccb5e'; g.fillRect(0, 0, s, s); for (let i = 0; i < 7; i++) { g.fillStyle = sr() < .5 ? '#7dbb51' : '#a0d873'; g.fillRect(sr() * s, sr() * s, s * .06, s * .06); } },
  ','(g, s) { g.fillStyle = '#d9bf84'; g.fillRect(0, 0, s, s); for (let i = 0; i < 6; i++) { g.fillStyle = sr() < .5 ? '#c9ad72' : '#e6d29e'; ci(g, sr() * s, sr() * s, s * .035); } },
  g(g, s) { g.fillStyle = '#74b84b'; g.fillRect(0, 0, s, s); for (let i = 0; i < 5; i++) tuft(g, s * (.14 + sr() * .72), s * (.35 + sr() * .6), s * .32, '#3d8b32', '#62b84a'); },
  h(g, s) { g.fillStyle = '#6aae48'; g.fillRect(0, 0, s, s); for (let i = 0; i < 6; i++) tuft(g, s * (.14 + sr() * .72), s * (.35 + sr() * .6), s * .34, '#2f7a2c', '#58a840'); },
  G(g, s) { g.fillStyle = '#3f7a4b'; g.fillRect(0, 0, s, s); for (let i = 0; i < 6; i++) tuft(g, s * (.12 + sr() * .76), s * (.3 + sr() * .65), s * .34, '#1d4d33', '#2f6a45'); if (sr() < .4) { g.fillStyle = '#9a7ad0'; ci(g, s * sr(), s * sr(), s * .03); } },
  T(g, s) { TILE_PAINTERS['.'](g, s); g.fillStyle = 'rgba(0,0,0,.2)'; el(g, s * .52, s * .88, s * .36, s * .1); g.fillStyle = '#7a4e2a'; g.fillRect(s * .44, s * .6, s * .12, s * .28); g.fillStyle = '#2c6633'; ci(g, s * .5, s * .44, s * .4); g.fillStyle = '#3d8a3e'; ci(g, s * .43, s * .38, s * .28); g.fillStyle = '#69ad4e'; ci(g, s * .36, s * .3, s * .1); },
  w(g, s) { g.fillStyle = '#3b86cf'; g.fillRect(0, 0, s, s); g.fillStyle = '#4a95da'; g.fillRect(0, 0, s, s * .5); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = s * .04; g.beginPath(); g.arc(s * (.3 + sr() * .4), s * .65, s * .12, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); },
  H(g, s) { TILE_PAINTERS['.'](g, s); g.fillStyle = '#8d949c'; el(g, s / 2, s * .56, s * .44, s * .34); g.fillStyle = '#c5cbd1'; el(g, s / 2, s * .52, s * .42, s * .3); g.fillStyle = '#4fd0e0'; el(g, s / 2, s * .55, s * .32, s * .2); g.fillStyle = '#d6fbff'; el(g, s * .42, s * .5, s * .1, s * .05); },
  S(g, s) { TILE_PAINTERS['.'](g, s); g.fillStyle = 'rgba(0,0,0,.18)'; el(g, s * .5, s * .9, s * .22, s * .06); g.fillStyle = '#6e4524'; g.fillRect(s * .46, s * .45, s * .08, s * .45); g.fillStyle = '#c98f52'; rr(g, s * .16, s * .18, s * .68, s * .36, 4); g.fillStyle = '#8a5a2b'; g.fillRect(s * .27, s * .28, s * .46, s * .05); g.fillRect(s * .27, s * .39, s * .32, s * .05); },
  f(g, s) { TILE_PAINTERS['.'](g, s); for (let i = 0; i < 5; i++) { const x = s * (.15 + sr() * .7), y = s * (.15 + sr() * .7); g.fillStyle = sr() < .5 ? '#fff' : '#ff9cc0'; for (let a = 0; a < 5; a++) ci(g, x + Math.cos(a * 1.257) * s * .045, y + Math.sin(a * 1.257) * s * .045, s * .035); g.fillStyle = '#ffd23f'; ci(g, x, y, s * .03); } },
  d(g, s) { g.fillStyle = '#ead59a'; g.fillRect(0, 0, s, s); for (let i = 0; i < 8; i++) { g.fillStyle = sr() < .5 ? '#dcc283' : '#f5e6b8'; ci(g, sr() * s, sr() * s, s * .03); } },
  k(g, s) { g.fillStyle = '#c9c47a'; g.fillRect(0, 0, s, s); for (let i = 0; i < 6; i++) { g.fillStyle = sr() < .5 ? '#b5b366' : '#ddd896'; ci(g, sr() * s, sr() * s, s * .04); } },
  p(g, s) { g.fillStyle = '#5fc4d4'; g.fillRect(0, 0, s, s); for (let i = 0; i < 5; i++) { g.fillStyle = sr() < .5 ? '#8fdde6' : '#4aaec2'; el(g, sr() * s, sr() * s, s * .12, s * .05); } g.fillStyle = '#c9b57a'; for (let i = 0; i < 3; i++) ci(g, sr() * s, sr() * s, s * .05); },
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
