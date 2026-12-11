import { SPECIES, RARITIES, type Species } from '@wildbond/shared';

/**
 * Painted-style creature art, drawn in code. Each species uses a body plan (fox/wolf, drake, raptor,
 * serpent…) plus features (horns, wings, manes, spines), its colours from the species data, and an
 * element aura that grows with rarity: evolved and legendary creatures burn, crackle or smoke.
 * 200×200 frame, facing right, feet on y=176.
 */

type Plan = 'canine' | 'deer' | 'drake' | 'bird' | 'serpent' | 'turtle' | 'crab' | 'frog' | 'moth' | 'jelly' | 'golem' | 'sheep' | 'rodent' | 'spirit' | 'mushroom' | 'whale';
interface Beast {
  plan: Plan;
  ears?: 'fox' | 'wolf' | 'round' | 'long' | 'fin' | 'leaf' | 'none';
  tail?: 'brush' | 'flame' | 'fin' | 'bolt' | 'leaf' | 'spade' | 'whip' | 'stub' | 'smoke' | 'coral' | 'rock';
  horns?: 'single' | 'pair' | 'ram' | 'antler' | 'tusk' | 'halo' | 'crown';
  mane?: 'fur' | 'flame' | 'leaf' | 'bolt' | 'sun' | 'smoke' | 'cloud';
  wings?: 'bat' | 'feather';
  spikes?: 'fin' | 'rock' | 'crystal' | 'flower' | 'coral' | 'leaf';
  marks?: 'stripe' | 'spot';
  young?: boolean;
  variant?: string;
}

const BEASTS: Record<string, Beast> = {
  cindrel: { plan: 'canine', ears: 'fox', tail: 'flame', young: true },
  pyrrowl: { plan: 'canine', ears: 'fox', tail: 'flame', marks: 'stripe', mane: 'fur' },
  infernox: { plan: 'canine', ears: 'fox', tail: 'flame', mane: 'flame', horns: 'pair', marks: 'stripe' },
  emberat: { plan: 'rodent', tail: 'flame', young: true },
  kilnback: { plan: 'turtle', young: true },
  magmashell: { plan: 'turtle', variant: 'lava' },
  brookit: { plan: 'canine', ears: 'round', tail: 'fin', young: true, variant: 'otter' },
  torrenox: { plan: 'canine', ears: 'fin', tail: 'fin', horns: 'single', mane: 'fur' },
  abyssurge: { plan: 'serpent', horns: 'pair', variant: 'dragon' },
  puddlop: { plan: 'frog', young: true },
  bogroar: { plan: 'frog', variant: 'big' },
  shellnook: { plan: 'crab' },
  sproutle: { plan: 'drake', spikes: 'leaf', tail: 'leaf', young: true },
  thornmane: { plan: 'drake', spikes: 'flower', mane: 'leaf', tail: 'leaf' },
  elderbloom: { plan: 'drake', spikes: 'flower', mane: 'leaf', horns: 'antler', tail: 'leaf', variant: 'grove' },
  fernfawn: { plan: 'deer', horns: 'antler', young: true, marks: 'spot' },
  grovestag: { plan: 'deer', horns: 'antler', mane: 'leaf' },
  mossbun: { plan: 'rodent', ears: 'long', young: true, variant: 'rabbit' },
  zapkin: { plan: 'rodent', tail: 'bolt', young: true },
  voltusk: { plan: 'canine', ears: 'wolf', tail: 'bolt', horns: 'tusk', mane: 'bolt', marks: 'stripe' },
  mothwisp: { plan: 'moth', young: true },
  stormoth: { plan: 'moth' },
  sparkeel: { plan: 'serpent', variant: 'eel' },
  pebbun: { plan: 'golem', young: true },
  bouldrake: { plan: 'drake', spikes: 'rock', tail: 'rock' },
  terraclast: { plan: 'drake', spikes: 'crystal', horns: 'pair', tail: 'rock', variant: 'big' },
  gritmole: { plan: 'rodent', young: true, variant: 'mole' },
  burrowk: { plan: 'rodent', variant: 'mole' },
  gustling: { plan: 'bird', young: true },
  galehawk: { plan: 'bird' },
  tempestral: { plan: 'bird', wings: 'feather', mane: 'fur' },
  puffnip: { plan: 'sheep', young: true },
  nimbram: { plan: 'sheep', horns: 'ram' },
  glimmit: { plan: 'spirit', young: true },
  lumora: { plan: 'canine', ears: 'fox', tail: 'brush', wings: 'feather', horns: 'halo', mane: 'fur' },
  halofox: { plan: 'canine', ears: 'fox', tail: 'brush', horns: 'halo', marks: 'spot' },
  shadepup: { plan: 'canine', ears: 'wolf', tail: 'smoke', young: true },
  duskhound: { plan: 'canine', ears: 'wolf', tail: 'smoke', mane: 'smoke', marks: 'stripe' },
  nocturgeist: { plan: 'canine', ears: 'wolf', tail: 'smoke', mane: 'smoke', horns: 'pair', wings: 'bat', marks: 'stripe' },
  gloomcap: { plan: 'mushroom', young: true },
  seapup: { plan: 'canine', ears: 'round', tail: 'fin', young: true, variant: 'otter' },
  brinewolf: { plan: 'canine', ears: 'fin', tail: 'fin', mane: 'fur' },
  skerrow: { plan: 'bird', young: true, variant: 'gull' },
  squallbeak: { plan: 'bird', variant: 'gull' },
  jellume: { plan: 'jelly', young: true },
  stormedusa: { plan: 'jelly', horns: 'crown' },
  coralisk: { plan: 'drake', spikes: 'coral', tail: 'coral' },
  tidewyrm: { plan: 'serpent', horns: 'pair', variant: 'dragon' },
  aurelion: { plan: 'canine', ears: 'round', tail: 'whip', mane: 'sun', horns: 'crown', variant: 'lion' },
  umbraxis: { plan: 'drake', wings: 'bat', horns: 'pair', spikes: 'fin', tail: 'spade', variant: 'big' },
  eonwhale: { plan: 'whale' },
  // the southern frontiers
  reedling: { plan: 'drake', spikes: 'leaf', tail: 'whip', marks: 'spot', young: true },
  marshdrake: { plan: 'drake', spikes: 'leaf', tail: 'whip', mane: 'leaf', marks: 'spot', variant: 'big' },
  fogwhisp: { plan: 'spirit', tail: 'smoke', mane: 'cloud' },
  barnaclaw: { plan: 'crab', spikes: 'coral', young: true },
  wreckclaw: { plan: 'crab', spikes: 'rock', horns: 'pair' },
  kelpmare: { plan: 'deer', ears: 'fin', tail: 'fin', mane: 'leaf' },
  shardling: { plan: 'drake', spikes: 'crystal', tail: 'rock', young: true },
  glasshulk: { plan: 'drake', spikes: 'crystal', horns: 'pair', tail: 'rock', variant: 'big' },
  ashmoth: { plan: 'moth', marks: 'spot' },
  frostkit: { plan: 'canine', ears: 'fox', tail: 'brush', young: true },
  glacivix: { plan: 'canine', ears: 'fox', tail: 'brush', mane: 'fur', horns: 'crown' },
  hailhorn: { plan: 'sheep', horns: 'ram', mane: 'cloud', marks: 'stripe' },
  petalwisp: { plan: 'spirit', spikes: 'flower', tail: 'leaf' },
  moonstag: { plan: 'deer', horns: 'antler', mane: 'cloud', marks: 'spot' },
};

const EYE: Record<string, string> = { fire: '#ffd23f', water: '#7fe8ff', nature: '#c8ff6a', lightning: '#fff27a', earth: '#ffb347', wind: '#d8f6ff', light: '#fff3a0', dark: '#ff3a3a' };
const OL = '#120a08';

function shade(h: string, f: number) {
  const n = parseInt(h.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = f < 0 ? 0 : 255, k = Math.abs(f);
  r = Math.round(r + (m - r) * k); g = Math.round(g + (m - g) * k); b = Math.round(b + (m - b) * k);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
const f1 = (n: number) => Math.round(n * 10) / 10;

/** Small seeded random so every species always draws the same. */
function rand(seed: string) {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

interface Ctx { id: string; B: string; Bd: string; Bl: string; c1: string; c2: string; c3: string; dk: string; lt: string; eye: string; fierce: boolean; el: string; b: Beast }

/** Outlined path; attributes in `extra` override the default stroke (SVG rasterising rejects duplicates). */
const P = (d: string, fill: string, extra = '') => {
  const has = (k: string) => ` ${extra}`.includes(` ${k}=`);
  return `<path d="${d}" fill="${fill}"${has('stroke') ? '' : ` stroke="${OL}"`}${has('stroke-width') ? '' : ' stroke-width="1.9"'} stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
};
const F = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const S = (d: string, color: string, w: number, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const tr = (x: number, y: number, s: number, body: string) => `<g transform="translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})">${body}</g>`;

function eye(c: Ctx, x: number, y: number, r: number) {
  if (!c.fierce) {
    return `<ellipse cx="${x}" cy="${y}" rx="${f1(r * 0.95)}" ry="${f1(r * 1.15)}" fill="${OL}"/>`
      + `<ellipse cx="${f1(x + r * 0.1)}" cy="${f1(y + r * 0.15)}" rx="${f1(r * 0.68)}" ry="${f1(r * 0.82)}" fill="${c.eye}"/>`
      + `<ellipse cx="${f1(x + r * 0.15)}" cy="${f1(y + r * 0.2)}" rx="${f1(r * 0.36)}" ry="${f1(r * 0.52)}" fill="${OL}"/>`
      + `<circle cx="${f1(x - r * 0.28)}" cy="${f1(y - r * 0.42)}" r="${f1(r * 0.36)}" fill="#fff"/><circle cx="${f1(x + r * 0.38)}" cy="${f1(y + r * 0.5)}" r="${f1(r * 0.15)}" fill="#fff"/>`;
  }
  const d = `M${f1(x - r * 1.4)},${f1(y - r * 0.2)} Q${f1(x - r * 0.2)},${f1(y - r * 1.25)} ${f1(x + r * 1.3)},${f1(y - r * 0.15)} Q${f1(x + r * 0.1)},${f1(y + r * 0.95)} ${f1(x - r * 1.4)},${f1(y - r * 0.2)}Z`;
  return `<path d="${d}" fill="${c.eye}" filter="url(#${c.id}-glow)" opacity=".9"/>`
    + `<path d="${d}" fill="${c.eye}" stroke="${OL}" stroke-width="1.5"/>`
    + `<ellipse cx="${f1(x + r * 0.15)}" cy="${f1(y - r * 0.12)}" rx="${f1(r * 0.24)}" ry="${f1(r * 0.62)}" fill="${OL}"/>`
    + `<circle cx="${f1(x - r * 0.4)}" cy="${f1(y - r * 0.45)}" r="${f1(r * 0.2)}" fill="#fff"/>`
    + S(`M${f1(x - r * 1.8)},${f1(y - r * 1.15)} L${f1(x + r * 1.1)},${f1(y - r * 0.55)}`, OL, f1(r * 0.55));
}

/** Short strokes that suggest fur or scale texture. */
function fur(c: Ctx, pts: [number, number][], len = 7, color = c.lt) {
  return pts.map(([x, y]) => S(`M${x},${y} q${-len * 0.5},${len * 0.3} ${-len},${len * 0.1}`, color, 1.6, 'opacity=".55"')).join('');
}

function claws(x: number, y: number, n = 3) {
  return Array.from({ length: n }, (_, i) => F(`M${x + i * 4},${y - 1} l3,3 l-4,0Z`, '#f3ead8', `stroke="${OL}" stroke-width=".8"`)).join('');
}

// ------------------------------------------------------------------ parts
function tail(c: Ctx, x: number, y: number, s = 1): string {
  const t = c.b.tail;
  const g = (b: string) => `<g transform="translate(${x} ${y}) scale(${s})">${b}</g>`;
  switch (t) {
    case 'brush': return g(P('M0,0 C-22,-4 -38,-20 -42,-42 C-44,-54 -38,-66 -32,-72 C-30,-56 -22,-48 -14,-42 C-18,-52 -16,-62 -10,-68 C-8,-50 0,-32 10,-16 C8,-8 4,-2 0,0Z', `url(#${c.id}-b)`)
      + F('M-42,-42 C-44,-54 -38,-66 -32,-72 C-30,-58 -24,-50 -18,-46 C-26,-44 -34,-42 -42,-42Z', c.c2) + fur(c, [[-24, -30], [-30, -44], [-14, -22]]));
    case 'flame': return g(`<g filter="url(#${c.id}-flick)">${F('M4,0 C-24,-2 -44,-22 -44,-50 C-36,-40 -32,-44 -32,-60 C-24,-48 -18,-50 -16,-74 C-6,-52 -2,-56 0,-66 C8,-44 14,-24 12,-8Z', `url(#${c.id}-fire)`, `stroke="${shade('#c0300a', 0)}" stroke-width="1.5"`)
      + F('M2,-4 C-14,-8 -28,-22 -28,-40 C-22,-34 -18,-36 -18,-48 C-12,-38 -8,-40 -6,-54 C0,-38 6,-24 6,-10Z', '#ffd84a') + F('M0,-8 C-8,-12 -16,-22 -16,-32 C-10,-26 -6,-30 -4,-38 C0,-28 4,-18 0,-8Z', '#fff6c0')}</g>`);
    case 'fin': return g(P('M2,0 C-14,4 -30,8 -48,-4 C-38,-8 -32,-14 -30,-24 C-20,-12 -10,-8 2,-8Z', `url(#${c.id}-a)`) + S('M-8,-4 L-40,-4 M-12,-6 L-32,-16', shade(c.c3, 0.4), 1.4, 'opacity=".7"'));
    case 'bolt': return g(P('M4,0 L-14,-10 L-6,-16 L-28,-30 L-18,-34 L-44,-56 L-12,-36 L-20,-30 L0,-16 L-4,-10 L10,-4Z', '#ffe86a') + `<path d="M4,0 L-14,-10 L-6,-16 L-28,-30 L-18,-34 L-44,-56" fill="none" stroke="#fff" stroke-width="1.5" opacity=".8"/>`);
    case 'leaf': return g(`<g transform="rotate(-30)">${P('M0,0 C-14,-10 -18,-34 0,-60 C18,-34 14,-10 0,0Z', `url(#${c.id}-a)`)}${S('M0,-4 L0,-54 M0,-20 l-8,-8 M0,-32 l8,-8 M0,-44 l-6,-6', shade(c.c3, -0.35), 1.6)}</g>`);
    case 'spade': return g(P('M0,0 C-20,6 -40,18 -60,22 C-70,24 -78,20 -84,14 L-96,20 L-90,4 L-100,-8 L-84,-2 C-74,4 -64,6 -54,2 C-36,-6 -18,-12 0,-12Z', `url(#${c.id}-b)`) + S('M-10,-6 C-30,0 -50,10 -70,12', c.c2, 3, 'opacity=".6"'));
    case 'whip': return g(S('M0,-4 C-24,0 -40,-10 -46,-30 C-48,-40 -44,-46 -40,-50', OL, 8) + S('M0,-4 C-24,0 -40,-10 -46,-30 C-48,-40 -44,-46 -40,-50', c.c1, 5) + P('M-40,-50 C-48,-54 -50,-64 -44,-72 C-40,-64 -34,-62 -30,-58 C-32,-54 -36,-50 -40,-50Z', c.c3));
    case 'stub': return g(P('M0,0 C-8,-2 -14,-8 -12,-14 C-6,-14 0,-10 2,-6Z', c.c2));
    case 'smoke': return g(`<g filter="url(#${c.id}-smoke)">${F('M4,0 C-20,0 -36,-14 -40,-36 C-42,-50 -34,-62 -24,-64 C-28,-52 -22,-44 -14,-46 C-20,-34 -10,-22 6,-10Z', shade(c.c1, -0.2), 'opacity=".95"')}${F('M-30,-56 C-34,-62 -28,-70 -20,-70 C-24,-64 -22,-60 -18,-58Z', c.c3, 'opacity=".8"')}</g>`);
    case 'coral': return g(P('M0,0 C-20,2 -36,0 -52,-6 C-48,-10 -40,-12 -30,-12 C-20,-12 -10,-10 0,-12Z', `url(#${c.id}-b)`) + [[-14, -12], [-28, -12], [-40, -10]].map(([a, b], i) => P(`M${a},${b} l-2,${-10 - i * 2} l-5,-4 m5,4 l5,-6`, 'none', `stroke="${c.c3}" stroke-width="3"`)).join(''));
    case 'rock': return g(P('M0,0 C-20,4 -36,6 -56,2 C-50,-6 -40,-12 -28,-14 C-16,-14 -6,-12 0,-12Z', `url(#${c.id}-b)`) + P('M-56,2 L-64,-6 L-58,-16 L-46,-12 L-44,-2Z', c.c3));
    default: return '';
  }
}

function ears(c: Ctx, near: boolean, x: number, y: number) {
  const k = c.b.ears ?? 'wolf';
  const fill = near ? `url(#${c.id}-b)` : c.dk, inner = c.b.mane === 'flame' ? '#ffb02e' : near ? shade(c.c3, 0.1) : shade(c.dk, -0.2);
  const g = (b: string) => `<g transform="translate(${x} ${y})">${b}</g>`;
  switch (k) {
    case 'fox': return g(P('M-10,6 L-6,-34 L14,0Z', fill) + F('M-5,0 L-4,-24 L7,-2Z', inner));
    case 'wolf': return g(P('M-10,6 L-4,-26 L12,2Z', fill) + F('M-5,0 L-3,-17 L6,0Z', inner));
    case 'round': return g(`<circle cx="0" cy="-4" r="9" fill="${fill}" stroke="${OL}" stroke-width="2.4"/><circle cx="0" cy="-3" r="4.5" fill="${inner}"/>`);
    case 'fin': return g(P('M-10,6 C-14,-10 -10,-26 0,-34 C2,-22 8,-10 14,2Z', near ? `url(#${c.id}-a)` : shade(c.c3, -0.3)) + S('M-6,0 L-4,-24 M0,0 L2,-18', shade(c.c3, 0.4), 1.2, 'opacity=".7"'));
    case 'long': return g(`<g transform="rotate(-18)">${P('M-7,4 C-12,-18 -10,-40 -2,-52 C6,-40 8,-18 6,4Z', fill)}${F('M-3,0 C-6,-16 -5,-34 -1,-44 C3,-32 4,-16 2,0Z', '#f4a5b5')}</g>`);
    default: return '';
  }
}

function horns(c: Ctx, x: number, y: number, s = 1) {
  const g = (b: string) => `<g transform="translate(${x} ${y}) scale(${s})">${b}</g>`;
  const hc = c.el === 'dark' ? '#3a2a40' : c.el === 'light' ? '#fff1b0' : '#efe3c4';
  switch (c.b.horns) {
    case 'single': return g(P('M-4,4 C0,-12 8,-26 20,-34 C14,-20 10,-6 8,6Z', hc) + S('M2,-4 l6,-2 M6,-14 l6,-2', shade(hc, -0.3), 1.4));
    case 'pair': return g(P('M-10,6 C-18,-10 -30,-20 -46,-22 C-34,-12 -26,0 -20,10Z', shade(hc, -0.25)) + P('M0,4 C-6,-14 -18,-28 -36,-34 C-24,-20 -16,-6 -10,8Z', hc) + S('M-10,-4 l-6,-4 M-18,-16 l-6,-3', shade(hc, -0.35), 1.4));
    case 'ram': return g(P('M-4,0 C-6,-16 6,-26 18,-22 C30,-18 32,-2 22,6 C14,12 4,8 6,0 C8,-6 16,-6 16,0 C14,-10 4,-12 2,-4Z', '#d9c39a') + S('M4,-14 l4,4 M14,-20 l2,5 M24,-14 l-4,3', '#8a7350', 1.4));
    case 'antler': {
      const lc = c.el === 'nature' ? '#8a6238' : hc, leaf = shade(c.c3, 0.1);
      const branch = (sx: number) => S(`M0,6 C${sx * 2},-10 ${sx * 4},-24 ${sx * 2},-40 M${sx * 2},-12 L${sx * 14},-22 M${sx * 3},-26 L${sx * 14},-36 M${sx * 3},-30 L${sx * -6},-42`, OL, 6) + S(`M0,6 C${sx * 2},-10 ${sx * 4},-24 ${sx * 2},-40 M${sx * 2},-12 L${sx * 14},-22 M${sx * 3},-26 L${sx * 14},-36 M${sx * 3},-30 L${sx * -6},-42`, lc, 3.4);
      const leaves = c.el === 'nature' ? [[14, -22], [14, -36], [-6, -42], [2, -40]].map(([a, b], i) => P(`M${a},${b} c4,-6 10,-6 12,-2 c-4,4 -8,6 -12,2Z`, i % 2 ? leaf : shade(leaf, 0.2), `transform="rotate(${-30 + i * 25} ${a} ${b})"`)).join('') : '';
      return g(`<g transform="translate(-8 0)" opacity=".85">${branch(-1)}</g>${branch(1)}${leaves}`);
    }
    case 'tusk': return g(P('M0,0 C8,2 14,-4 16,-14 C10,-8 4,-6 -2,-6Z', '#f6efd8'));
    case 'halo': return g(`<ellipse cx="0" cy="-14" rx="18" ry="5" fill="none" stroke="#ffe27a" stroke-width="4" filter="url(#${c.id}-glow)"/><ellipse cx="0" cy="-14" rx="18" ry="5" fill="none" stroke="#fffbe0" stroke-width="1.6"/>`);
    case 'crown': return g(P('M-14,4 L-16,-14 L-8,-6 L0,-20 L8,-6 L16,-14 L14,4Z', '#ffd54a') + `<circle cx="0" cy="-4" r="3" fill="${c.el === 'lightning' ? '#7ab8ff' : '#e0457a'}"/>`);
    default: return '';
  }
}

function mane(c: Ctx, x: number, y: number, r: number) {
  const k = c.b.mane; if (!k) return '';
  const n = 11, pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (-200 + i * (220 / n)) * Math.PI / 180, ri = i % 2 ? r * 0.72 : r * 1.12;
    pts.push(`${f1(x + Math.cos(a) * ri)},${f1(y + Math.sin(a) * ri)}`);
  }
  const ring = `M${x},${y + r * 0.6} L${pts.join(' L')} L${x + r * 0.3},${y + r * 0.7}Z`;
  switch (k) {
    case 'fur': return P(ring, shade(c.c3, -0.1)) + fur(c, [[x - r * 0.6, y - r * 0.3], [x - r * 0.3, y - r * 0.7], [x - r * 0.8, y + r * 0.2]], 9, shade(c.c3, 0.3));
    case 'flame': return `<g filter="url(#${c.id}-flick)">${F(ring, `url(#${c.id}-fire)`)}${tr(x, y, 0.7, F(ring, '#ffd84a'))}${tr(x, y, 0.42, F(ring, '#fff6c0'))}</g>`;
    case 'leaf': return Array.from({ length: 9 }, (_, i) => {
      const a = -200 + i * 25;
      return `<g transform="rotate(${a + 90} ${x} ${y})">${P(`M${x},${y - r * 0.4} C${x - 9},${y - r * 0.8} ${x - 6},${y - r * 1.3} ${x},${y - r * 1.5} C${x + 6},${y - r * 1.3} ${x + 9},${y - r * 0.8} ${x},${y - r * 0.4}Z`, i % 2 ? c.c3 : shade(c.c3, -0.18))}</g>`;
    }).join('') + [0, 1, 2].map((i) => `<circle cx="${f1(x - r * 0.9 + i * r * 0.5)}" cy="${f1(y - r * 0.95 + (i % 2) * 8)}" r="4" fill="#ff9ec4" stroke="${OL}" stroke-width="1.2"/><circle cx="${f1(x - r * 0.9 + i * r * 0.5)}" cy="${f1(y - r * 0.95 + (i % 2) * 8)}" r="1.6" fill="#ffe36b"/>`).join('');
    case 'bolt': return P(ring, '#ffe86a') + S(ring, '#fff', 1.2, 'opacity=".8"');
    case 'sun': return Array.from({ length: 14 }, (_, i) => {
      const a = (-215 + i * 17) * Math.PI / 180;
      const x1 = x + Math.cos(a) * r * 0.5, y1 = y + Math.sin(a) * r * 0.5, x2 = x + Math.cos(a) * r * (i % 2 ? 1.25 : 1.5), y2 = y + Math.sin(a) * r * (i % 2 ? 1.25 : 1.5);
      const px = -Math.sin(a) * 7, py = Math.cos(a) * 7;
      return P(`M${f1(x1 + px)},${f1(y1 + py)} L${f1(x2)},${f1(y2)} L${f1(x1 - px)},${f1(y1 - py)}Z`, i % 2 ? '#ffb02e' : '#ffd84a');
    }).join('') + `<circle cx="${x}" cy="${y}" r="${f1(r * 0.62)}" fill="#e8a52a" stroke="${OL}" stroke-width="2.4"/>`;
    case 'smoke': return `<g filter="url(#${c.id}-smoke)">${F(ring, shade(c.c1, -0.35))}${tr(x, y, 0.8, F(ring, c.c3, 'opacity=".6"'))}</g>`;
    case 'cloud': return '';
  }
}

/** Ridge of spines/plates/flowers along a list of points on the back. */
function spikes(c: Ctx, pts: [number, number, number][]) {
  const k = c.b.spikes; if (!k) return '';
  return pts.map(([x, y, s], i) => {
    switch (k) {
      case 'fin': return P(`M${x - 7 * s},${y + 3} L${x - 2 * s},${y - 16 * s} L${x + 6 * s},${y + 3}Z`, shade(c.c3, i % 2 ? -0.1 : 0));
      case 'rock': return P(`M${x - 8 * s},${y + 4} L${x - 6 * s},${y - 8 * s} L${x + 2 * s},${y - 13 * s} L${x + 8 * s},${y - 4 * s} L${x + 7 * s},${y + 4}Z`, i % 2 ? c.c3 : shade(c.c3, -0.15));
      case 'crystal': {
        const col = i % 2 ? '#7fe0ff' : '#c98aff';
        return P(`M${x - 6 * s},${y + 4} L${x - 4 * s},${y - 14 * s} L${x + 1 * s},${y - 24 * s} L${x + 6 * s},${y - 14 * s} L${x + 6 * s},${y + 4}Z`, col) + F(`M${x - 2 * s},${y} L${x},${y - 18 * s} L${x + 2 * s},${y}Z`, '#fff', 'opacity=".6"');
      }
      case 'flower': return i % 2
        ? P(`M${x - 5 * s},${y + 3} C${x - 8 * s},${y - 8 * s} ${x - 2 * s},${y - 14 * s} ${x + 2 * s},${y - 16 * s} C${x + 3 * s},${y - 8 * s} ${x + 6 * s},${y - 4 * s} ${x + 5 * s},${y + 3}Z`, c.c3)
        : [0, 72, 144, 216, 288].map((a) => `<ellipse cx="${x}" cy="${y - 9 * s}" rx="${4 * s}" ry="${6.5 * s}" fill="#ff9ec4" stroke="${OL}" stroke-width="1.2" transform="rotate(${a} ${x} ${y - 3 * s})"/>`).join('') + `<circle cx="${x}" cy="${y - 3 * s}" r="${3 * s}" fill="#ffe36b"/>`;
      case 'leaf': return P(`M${x - 4 * s},${y + 3} C${x - 8 * s},${y - 8 * s} ${x - 4 * s},${y - 16 * s} ${x + 4 * s},${y - 20 * s} C${x + 6 * s},${y - 10 * s} ${x + 6 * s},${y - 2 * s} ${x + 5 * s},${y + 3}Z`, i % 2 ? c.c3 : shade(c.c3, 0.15));
      case 'coral': return S(`M${x},${y + 2} L${x - 2 * s},${y - 14 * s} M${x - 1 * s},${y - 7 * s} L${x + 6 * s},${y - 14 * s} M${x - 2 * s},${y - 14 * s} L${x - 7 * s},${y - 19 * s}`, OL, 6 * s) + S(`M${x},${y + 2} L${x - 2 * s},${y - 14 * s} M${x - 1 * s},${y - 7 * s} L${x + 6 * s},${y - 14 * s} M${x - 2 * s},${y - 14 * s} L${x - 7 * s},${y - 19 * s}`, i % 2 ? '#ff8a7a' : '#ffb0a0', 3.6 * s);
    }
  }).join('');
}

function batWings(c: Ctx, x: number, y: number, s: number, near: boolean) {
  const q = (dx: number, dy: number) => `${f1(x + dx * s)},${f1(y + dy * s)}`;
  const W: [number, number] = [-6, -100], tips: [number, number][] = [[-54, -104], [-92, -84], [-114, -48], [-106, -10]];
  const ctl: [number, number][] = [[-66, -86], [-84, -62], [-86, -30], [-58, -10]];
  let d = `M${q(0, 0)} L${q(-16, -50)} L${q(...W)} L${q(...tips[0])}`;
  for (let i = 1; i < tips.length; i++) d += ` Q${q(...ctl[i - 1])} ${q(...tips[i])}`;
  d += ` Q${q(...ctl[3])} ${q(-26, 6)}Z`;
  const mem = near ? shade(c.c3, -0.05) : shade(c.c3, -0.42), bone = near ? shade(c.c1, 0.15) : shade(c.c1, -0.25);
  let o = P(d, mem, near ? '' : 'opacity=".95"');
  if (near) o += F(`M${q(-16, -50)} L${q(...W)} L${q(...tips[0])} Q${q(-66, -86)} ${q(-92, -84)} Q${q(-60, -70)} ${q(-16, -50)}Z`, '#fff', 'opacity=".12"');
  const bones = `M${q(0, 0)} L${q(-16, -50)} L${q(...W)} ` + tips.map((t) => `M${q(...W)} L${q(...t)}`).join(' ');
  o += S(bones, OL, 5.5 * s) + S(bones, bone, 3 * s);
  o += P(`M${q(-6, -100)} C${q(-2, -110)} ${q(4, -114)} ${q(10, -112)} C${q(4, -108)} ${q(2, -104)} ${q(0, -98)}Z`, '#f3ead8', 'stroke-width="1.4"');
  return o;
}

function featherWings(c: Ctx, x: number, y: number, s: number, near: boolean) {
  const fill = near ? `url(#${c.id}-a)` : shade(c.c3, -0.35);
  const q = (dx: number, dy: number) => `${f1(x + dx * s)},${f1(y + dy * s)}`;
  const tips: [number, number][] = [[-74, -100], [-88, -84], [-98, -64], [-102, -44], [-98, -24], [-84, -8]];
  let d = `M${q(0, 0)} C${q(-6, -30)} ${q(-14, -56)} ${q(-30, -74)} C${q(-44, -88)} ${q(-58, -96)} ${q(-74, -100)}`;
  for (let i = 1; i < tips.length; i++) { const [px, py] = tips[i - 1], [tx, ty] = tips[i]; d += ` L${q(px + (tx - px) * 0.3 + 8, py + (ty - py) * 0.5 + 4)} L${q(tx, ty)}`; }
  d += ` C${q(-60, -2)} ${q(-24, 4)} ${q(0, 0)}Z`;
  let o = P(d, fill);
  if (near) {
    o += F(`M${q(0, 0)} C${q(-6, -30)} ${q(-14, -56)} ${q(-30, -74)} C${q(-40, -58)} ${q(-50, -38)} ${q(-54, -18)} C${q(-38, -8)} ${q(-18, -2)} ${q(0, 0)}Z`, shade(c.c3, 0.35), 'opacity=".7"');
    o += tips.map(([tx, ty]) => S(`M${q(-40, -40)} L${q(tx * 0.92, ty * 0.92)}`, shade(c.c3, -0.3), 1.4, 'opacity=".6"')).join('');
  }
  return o;
}

// ------------------------------------------------------------------ body plans
function canine(c: Ctx): string {
  const b = c.b, lion = b.variant === 'lion', otter = b.variant === 'otter';
  const body = `url(#${c.id}-b)`;
  let o = '';
  if (b.wings === 'feather') o += featherWings(c, 112, 96, 0.72, false);
  if (b.wings === 'bat') o += `<g transform="rotate(-10 110 94)">${batWings(c, 110, 94, 0.62, false)}</g>`;
  // far legs (darker): front one striding forward, hind one pushing back
  o += P('M140,112 C144,128 150,142 156,156 C158,162 158,168 156,174 L170,174 C170,170 166,168 166,164 C162,146 158,128 154,110Z', c.dk);
  o += P('M78,120 C72,136 66,148 60,156 L56,166 C54,170 56,174 58,174 L72,174 C72,170 70,168 68,166 L76,154 C84,144 90,132 92,122Z', c.dk);
  o += tail(c, 58, 106, lion ? 1 : 1.08);
  // torso + neck in one silhouette
  o += P('M62,98 C80,92 100,94 116,88 C126,84 132,72 140,62 L162,68 C160,84 162,100 158,114 C154,126 144,130 132,130 C120,130 110,124 100,124 C92,124 88,132 76,134 C62,134 52,124 54,110 C55,104 58,100 62,98Z', body);
  o += F('M100,124 C112,126 122,130 132,130 C124,126 112,120 100,118Z', c.c2, 'opacity=".8"');
  o += F('M152,70 C156,84 160,98 156,112 C152,124 144,128 134,128 C140,122 142,116 138,112 L146,108 L138,102 L146,96 L140,88 L148,84 L142,76Z', c.c2);
  if (b.marks === 'stripe') o += [0, 1, 2].map((i) => F(`M${76 + i * 14},${96 - i} C${72 + i * 14},106 ${78 + i * 14},114 ${74 + i * 14},122 C${82 + i * 14},114 ${82 + i * 14},104 ${84 + i * 14},${94 - i}Z`, c.dk, 'opacity=".85"')).join('');
  if (b.marks === 'spot') o += [[76, 106], [90, 100], [84, 116], [104, 104], [116, 96]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${c.c2}" opacity=".9"/>`).join('');
  o += fur(c, [[100, 100], [118, 96], [84, 104], [132, 84]]);
  o += F('M62,104 C58,112 60,122 68,128 C66,118 66,110 70,102Z', '#fff', 'opacity=".18"');
  // near legs: hind leg with knee and hock, front leg with elbow and wrist
  o += P('M64,116 C58,132 66,144 78,148 L72,160 C70,166 70,170 72,174 L90,174 C90,170 86,168 84,166 L92,150 C98,140 96,124 88,116Z', body);
  o += P('M134,112 C130,128 132,144 134,158 C134,164 132,170 130,174 L148,174 C148,170 145,168 145,164 C144,148 146,130 150,114Z', body);
  o += F('M136,118 C134,130 136,142 138,150 C140,140 140,128 142,118Z', c.lt, 'opacity=".25"');
  if (c.fierce) o += claws(141, 174) + claws(85, 174) + claws(163, 174);
  if (b.wings === 'feather') o += featherWings(c, 122, 98, 0.8, true);
  if (b.wings === 'bat') o += batWings(c, 122, 96, 0.7, true);
  // head
  let head = '';
  head += ears(c, false, 160, 54);
  const muzzle = otter ? 'M136,78 C134,60 146,50 160,50 C172,50 180,56 184,64 L190,74 C192,84 186,90 178,90 L166,92 C160,98 150,100 144,96 C138,92 136,86 136,78Z'
    : lion ? 'M134,78 C132,58 146,48 162,48 C174,48 182,56 186,66 L192,76 C194,86 188,92 180,92 L166,94 C158,100 148,100 142,96 C136,92 134,86 134,78Z'
    : 'M136,78 C134,60 146,50 160,50 C172,50 178,58 182,66 L198,78 C202,84 198,90 190,90 L172,92 C166,98 154,100 146,96 C140,92 136,86 136,78Z';
  head += P(muzzle, body);
  head += F(otter || lion ? 'M168,78 C178,76 188,78 190,74 C192,84 186,90 178,90 L166,92 C164,86 164,82 168,78Z' : 'M170,80 C180,80 192,82 198,78 C202,86 198,90 190,90 L172,92 C168,88 168,84 170,80Z', c.c2);
  head += F('M140,86 L132,94 L144,94 L140,102 L152,98 C146,96 142,92 140,86Z', c.c2);
  const nx = otter || lion ? 190 : 197;
  head += `<ellipse cx="${nx}" cy="${otter || lion ? 75 : 79}" rx="4.5" ry="3.4" fill="${OL}"/>`;
  head += S(`M${nx - 6},${otter || lion ? 88 : 90} C${nx - 12},92 ${nx - 18},92 ${nx - 26},89`, OL, 1.8);
  if (c.fierce) head += F(`M${nx - 10},${otter || lion ? 89 : 90.5} l-2,7 l-3,-6.5Z`, '#fff', `stroke="${OL}" stroke-width=".8"`);
  if (otter) head += S('M178,84 l12,-2 M178,86 l12,2', OL, 1, 'opacity=".6"');
  if (b.marks === 'stripe') head += F('M150,56 C152,64 150,70 146,74 C152,70 156,64 156,56Z', c.dk, 'opacity=".85"');
  head += ears(c, true, 146, 58);
  head += eye(c, 164, 70, c.fierce ? 5 : 6);
  if (b.horns === 'tusk') head += horns(c, nx - 10, 92, 1);
  else if (b.horns === 'single') head += horns(c, 168, 54, 1);
  else if (b.horns === 'halo' || b.horns === 'crown') head += horns(c, 156, 48, 1);
  else if (b.horns) head += horns(c, 154, 56, 0.9);
  head = `<g transform="translate(2 -14)">${head}</g>`;
  if (b.young) head = tr(150, 72, 1.3, head);
  const mn = b.mane ? (b.young ? tr(150, 72, 1.3, mane(c, 148, 66, lion ? 38 : 32)) : mane(c, 148, 66, lion ? 38 : 32)) : '';
  return o + mn + head;
}

function deer(c: Ctx): string {
  const body = `url(#${c.id}-b)`, b = c.b;
  let o = '';
  const leg = (x: number, y: number, fill: string, bend: number) => P(`M${x},${y} C${x + bend},${y + 18} ${x - 2},${y + 30} ${x},${y + 46} L${x - 1},174 L${x + 9},174 L${x + 9},${y + 44} C${x + 11},${y + 28} ${x + 12},${y + 12} ${x + 12},${y}Z`, fill) + F(`M${x - 2},170 L${x + 10},170 L${x + 10},175 L${x - 2},175Z`, '#3a2a1a');
  o += leg(126, 110, c.dk, 0) + leg(74, 112, c.dk, -6);
  o += P('M62,96 C56,90 58,82 66,82 C70,86 70,92 66,98Z', c.c2);
  o += P('M60,104 C56,86 72,76 96,78 C112,80 126,74 138,72 C152,70 156,88 150,104 C146,116 136,122 122,124 C104,128 86,128 74,124 C64,120 60,112 60,104Z', body);
  o += F('M96,124 C112,126 128,122 138,114 C146,104 150,92 148,82 C140,98 126,112 96,124Z', c.c2, 'opacity=".9"');
  if (b.marks === 'spot') o += [[76, 92], [90, 86], [84, 100], [104, 90], [100, 104], [118, 88]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="2.6" fill="#fff6e0" opacity=".9"/>`).join('');
  o += fur(c, [[100, 84], [116, 82], [82, 90]]);
  o += leg(120, 112, body, 0) + leg(68, 110, body, -8);
  o += mane(c, 138, 70, 22);
  let head = P('M134,80 C130,66 132,52 140,40 L150,46 C146,58 146,70 150,84Z', body);
  head += P('M140,44 C140,32 150,26 160,28 C170,30 176,38 182,44 L192,52 C194,58 188,62 182,62 L168,62 C160,64 150,62 144,56 C140,52 140,48 140,44Z', body);
  head += F('M172,52 C180,52 188,52 192,52 C194,58 188,62 182,62 L168,62 C168,58 168,54 172,52Z', c.c2);
  head += `<ellipse cx="190" cy="51" rx="3.6" ry="2.8" fill="${OL}"/>`;
  head += P('M142,36 C134,28 130,22 132,16 C140,18 146,26 148,34Z', c.dk) + P('M150,34 C146,24 146,16 150,12 C156,16 158,24 156,34Z', body) + F('M151,30 C149,24 149,19 151,16 C154,19 155,24 154,30Z', '#f4b5a5');
  head += eye(c, 164, 42, c.fierce ? 4.6 : 5.5);
  head += horns(c, 150, 30, b.young ? 0.6 : 1.15);
  if (b.young) head = tr(140, 70, 1.25, head);
  return o + head;
}

function drake(c: Ctx): string {
  const body = `url(#${c.id}-b)`, b = c.b, big = b.variant === 'big' || b.variant === 'grove';
  let o = '';
  if (b.wings === 'bat') o += `<g transform="rotate(-10 108 94)">${batWings(c, 108, 94, 0.7, false)}</g>`;
  o += P('M146,116 C152,132 158,146 160,160 L158,174 L176,174 C176,170 172,168 172,164 C170,146 166,130 160,114Z', c.dk) + P('M80,124 C74,140 68,150 62,158 L58,174 L76,174 C76,170 74,168 72,166 L80,154 C88,144 94,132 96,124Z', c.dk);
  o += tail(c, 62, 122, b.tail === 'spade' ? 0.58 : 1.1);
  if (!b.tail || b.tail === 'leaf' || b.tail === 'coral' || b.tail === 'rock') o += P('M64,112 C46,118 32,130 22,144 C18,150 12,150 14,144 C22,126 36,110 52,102 C58,100 62,102 66,104Z', body) + S('M58,112 C44,120 32,132 20,144', c.c2, 3, 'opacity=".6"');
  if (b.tail === 'leaf') o += tail(c, 20, 144, 0.6);
  if (b.tail === 'coral') o += tail(c, 30, 136, 0.55);
  if (b.tail === 'rock') o += tail(c, 34, 136, 0.5);
  o += spikes(c, [[150, 50, 0.8], [141, 62, 0.9], [131, 76, 1], [117, 87, 1.1], [101, 89, 1.15], [85, 91, 1.1], [71, 97, 1], [58, 105, 0.9], [44, 114, 0.75], [32, 124, 0.6], [22, 134, 0.5]]);
  o += P('M56,108 C70,92 96,90 116,90 C126,88 132,78 136,66 C140,54 148,46 158,44 L172,54 C162,62 158,74 158,90 C158,108 154,122 144,130 C130,138 110,138 96,136 C84,140 74,140 64,136 C52,130 50,118 56,108Z', body);
  o += F('M64,136 C90,140 120,138 142,128 C150,118 156,104 158,90 C152,106 140,120 118,128 C100,134 82,134 64,136Z', c.c2);
  o += F('M160,58 C156,68 154,80 156,96 C158,80 162,66 170,58Z', c.c2, 'opacity=".9"');
  o += S('M92,136 L96,128 M106,136 L110,126 M120,134 L124,124 M132,130 L136,118 M142,124 L146,110', shade(c.c2, -0.3), 1.4, 'opacity=".7"');
  if (b.variant === 'grove') o += F('M70,96 C74,84 90,78 104,80 C96,86 84,90 70,96Z', '#5c8a3a');
  o += fur(c, [[96, 92], [112, 92], [80, 98]], 6, shade(c.c1, 0.3));
  o += P('M60,118 C52,136 60,152 74,154 L70,164 C66,168 66,172 68,174 L92,174 C92,170 88,168 86,166 L90,152 C98,142 96,126 86,118Z', body);
  o += P('M130,120 C128,136 132,152 128,164 C126,168 124,172 124,174 L146,174 C146,170 142,168 142,164 C146,150 148,134 150,118Z', body);
  o += F('M64,124 C60,136 64,146 72,150 C70,140 70,130 74,124Z', '#fff', 'opacity=".18"');
  if (c.fierce) o += claws(139, 174) + claws(85, 174) + claws(169, 174);
  if (b.wings === 'bat') o += batWings(c, 120, 94, 0.74, true);
  // neck and head
  let head = mane(c, 152, 54, 28);
  head += P('M144,52 C142,38 152,30 166,30 C176,30 184,36 190,42 L202,50 C204,56 200,60 192,60 L174,62 C162,66 150,62 144,52Z', body);
  head += c.fierce ? P('M172,62 L194,60 C192,68 182,72 168,68Z', shade(c.c1, -0.15)) + F('M178,61 l2,5 l2,-5Z M186,60.5 l2,5 l2,-5Z', '#fff') : '';
  head += F('M174,52 C182,52 194,52 202,50 C204,56 200,60 192,60 L174,62Z', c.c2, 'opacity=".85"');
  head += `<ellipse cx="198" cy="47" rx="2.6" ry="1.8" fill="${OL}"/>`;
  head += S('M154,44 C162,40 168,40 174,42', shade(c.c1, -0.35), 2, 'opacity=".7"');
  head += eye(c, 166, 44, c.fierce ? 4.6 : 6);
  head += horns(c, 154, 38, big ? 0.85 : 0.7);
  if (b.young) head = tr(144, 92, 1.3, head);
  return o + head;
}

function bird(c: Ctx): string {
  const body = `url(#${c.id}-b)`, b = c.b, gull = b.variant === 'gull';
  let o = '';
  if (b.wings === 'feather') o += featherWings(c, 108, 96, 0.78, false);
  o += P('M64,120 L24,132 L30,140 L20,150 L64,134Z', shade(c.c3, -0.15)) + P('M66,118 L30,118 L34,126 L22,132 L66,128Z', c.c3);
  const legC = gull ? '#ff9a3a' : '#e8b24a';
  o += S('M100,140 L96,170 M114,140 L116,170', OL, 6) + S('M100,140 L96,170 M114,140 L116,170', legC, 3.5);
  o += S('M88,174 L96,170 L104,174 M108,174 L116,170 L124,174', OL, 4.5) + S('M88,174 L96,170 L104,174 M108,174 L116,170 L124,174', legC, 2.5);
  o += P('M60,118 C68,92 98,78 126,82 C146,86 154,104 148,122 C140,142 112,150 88,146 C72,142 62,132 60,118Z', body);
  o += F('M96,146 C116,146 138,138 146,122 C150,108 146,94 138,88 C140,110 126,130 96,146Z', c.c2);
  o += fur(c, [[120, 128], [132, 120], [110, 134]], 6, shade(c.c2, -0.2));
  if (b.wings === 'feather') o += featherWings(c, 118, 98, 0.86, true);
  else o += P('M82,94 C104,86 132,94 138,110 C120,124 96,132 58,140 C66,126 70,106 82,94Z', `url(#${c.id}-a)`) + S('M76,120 C96,116 114,112 128,108 M70,132 C90,128 108,122 122,116', shade(c.c3, -0.35), 1.6, 'opacity=".6"');
  let head = '';
  head += b.mane ? P('M136,66 L114,58 L130,72 L110,76 L132,82Z', c.c3) : '';
  head += P('M134,72 C134,56 146,46 160,48 C172,50 178,60 176,72 C174,86 162,92 150,90 C140,88 134,82 134,72Z', body);
  head += gull ? '' : P('M142,52 C134,42 126,40 118,42 C126,46 130,50 134,58Z', c.c3) + P('M148,48 C144,36 136,30 128,30 C136,36 140,42 142,52Z', shade(c.c3, 0.15));
  head += F('M156,80 C164,82 170,80 174,74 C174,84 166,90 156,90Z', c.c2);
  const beak = gull ? 'M170,64 L196,70 C196,74 192,76 186,76 L170,78 C166,74 166,68 170,64Z' : 'M170,62 C182,60 194,64 198,74 C198,80 194,84 190,86 C190,80 188,78 184,78 L170,78 C166,74 166,66 170,62Z';
  head += P(beak, '#f2b23a') + S('M172,72 L188,73', '#a86a10', 1.4);
  head += eye(c, 160, 64, c.fierce ? 4.6 : 6.5);
  if (b.young) head = tr(150, 90, 1.35, head);
  return o + head;
}

function serpent(c: Ctx): string {
  const body = `url(#${c.id}-b)`, b = c.b, eel = b.variant === 'eel';
  const w = eel ? 18 : 26;
  const hump = 'M18,160 C20,110 60,104 66,150', neck = 'M66,150 C70,182 118,178 126,140 C132,110 140,90 152,74';
  let o = `<ellipse cx="90" cy="168" rx="86" ry="10" fill="${c.el === 'lightning' ? '#7ab8ff' : '#4aa3ff'}" opacity=".35"/>`;
  o += [[30, 118], [44, 110], [58, 116]].map(([x, y]) => P(`M${x - 6},${y + 6} L${x},${y - 14} L${x + 7},${y + 6}Z`, `url(#${c.id}-a)`)).join('');
  o += [[128, 118], [136, 100], [144, 86]].map(([x, y]) => P(`M${x - 4},${y} L${x - 18},${y - 10} L${x - 8},${y + 8}Z`, `url(#${c.id}-a)`)).join('');
  for (const d of [hump, neck]) {
    o += S(d, OL, w + 5) + S(d, body, w) + S(d, c.c2, w * 0.34, 'opacity=".8" transform="translate(3 4)"');
    o += S(d, shade(c.c1, -0.3), w * 0.7, `stroke-dasharray="2 7" opacity=".45"`);
  }
  if (eel) o += [[40, 132], [100, 170], [128, 130]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#fff6a0" filter="url(#${c.id}-glow)"/>`).join('');
  o += S('M10,166 q16,-8 32,0 M58,170 q14,-6 28,0 M110,168 q14,-6 28,0', '#fff', 3, 'opacity=".85"');
  let head = P('M138,72 C136,58 146,48 160,46 C172,46 182,52 188,58 L200,64 C202,70 198,74 190,74 L172,78 C160,84 146,82 138,72Z', body);
  if (c.fierce && !eel) head += P('M170,78 L192,74 C190,82 180,88 166,84Z', shade(c.c1, -0.15)) + F('M176,77 l2,5 l2,-5Z M184,76 l2,5 l2,-5Z', '#fff');
  head += F('M172,66 C182,66 192,66 200,64 C202,70 198,74 190,74 L172,78Z', c.c2, 'opacity=".85"');
  head += P('M146,54 C136,46 130,36 132,26 C140,34 148,40 156,48Z', `url(#${c.id}-a)`) + S('M140,44 L134,32', shade(c.c3, 0.4), 1.4);
  head += eye(c, 166, 60, c.fierce ? 4.8 : 6);
  if (b.horns) head += horns(c, 156, 50, 0.9);
  if (eel) head += S('M190,74 C196,84 194,92 188,96', OL, 2) + `<circle cx="188" cy="97" r="4" fill="#fff6a0" filter="url(#${c.id}-glow)"/>`;
  return o + head;
}

function turtle(c: Ctx): string {
  const body = `url(#${c.id}-b)`, lava = c.b.variant === 'lava';
  let o = P('M150,128 C162,124 176,122 186,112 C196,104 200,116 194,126 C186,138 170,142 152,142Z', body);
  o += P('M56,140 C50,150 52,166 58,172 L76,172 L76,146Z', c.dk) + P('M124,144 L124,172 L142,172 C146,164 146,150 140,140Z', c.dk);
  o += P('M30,144 C30,96 64,66 102,66 C140,66 168,96 168,144 C140,152 60,152 30,144Z', shade(c.c3, lava ? -0.5 : -0.05));
  const plates = [[70, 102], [102, 90], [134, 102], [56, 128], [100, 122], [144, 128]];
  o += plates.map(([x, y]) => P(`M${x - 14},${y} L${x - 8},${y - 12} L${x + 8},${y - 12} L${x + 14},${y} L${x + 8},${y + 12} L${x - 8},${y + 12}Z`, lava ? '#3a2420' : shade(c.c3, 0.12), 'stroke-width="1.6"')).join('');
  if (lava) o += S('M44,138 L62,118 L56,102 L76,90 L96,100 L102,80 L124,92 L136,84 M100,100 L102,122 L120,134 M66,120 L84,132', '#ffb02e', 3, `filter="url(#${c.id}-glow)"`) + S('M44,138 L62,118 L56,102 L76,90 L96,100 L102,80 L124,92 L136,84 M100,100 L102,122 L120,134 M66,120 L84,132', '#fff2a0', 1.2);
  else o += `<path d="M84,74 C90,58 100,50 108,48 C110,58 104,68 96,74Z" fill="#ffb02e" stroke="${OL}" stroke-width="2"/><path d="M60,92 q10,-4 18,0" stroke="#fff" stroke-width="2" fill="none" opacity=".35"/>`;
  o += P('M28,146 C60,156 140,156 170,146 C170,154 150,160 100,160 C50,160 28,154 28,146Z', c.c2);
  o += P('M48,148 C40,156 42,168 48,174 L68,174 L70,150Z', body) + P('M120,150 L118,174 L138,174 C142,166 142,156 136,148Z', body);
  o += P('M162,120 C160,100 170,88 184,88 C196,88 202,98 200,110 C198,122 186,130 172,128 C168,126 164,124 162,120Z', body);
  o += S('M188,118 C192,120 196,118 198,114', OL, 1.8);
  o += eye(c, 184, 104, c.fierce ? 4.4 : 5.5);
  return c.b.young ? tr(100, 176, 0.92, o) : o;
}

function crab(c: Ctx): string {
  const body = `url(#${c.id}-b)`;
  let o = P('M40,98 L22,62 L58,82Z', shade(c.c3, 0.15));
  o += P('M46,152 C28,134 30,100 54,84 C74,72 102,76 114,94 C124,110 120,134 106,146 C96,154 76,156 46,152Z', `url(#${c.id}-a)`);
  o += S('M62,104 C70,92 90,92 94,108 C97,122 84,130 74,124 C66,118 70,106 80,108 C86,110 86,118 80,118', shade(c.c3, -0.4), 2.6);
  o += S('M50,92 C46,110 48,130 60,146 M38,80 L52,90', shade(c.c3, -0.35), 2, 'opacity=".6"');
  o += F('M60,90 C72,82 90,82 100,88 C88,88 76,92 66,100Z', '#fff', 'opacity=".35"');
  for (const [x, d] of [[96, -1], [112, -1], [128, 1], [142, 1]] as [number, number][]) o += S(`M${x},150 L${x + d * 10},162 L${x + d * 6},174`, OL, 6) + S(`M${x},150 L${x + d * 10},162 L${x + d * 6},174`, c.c1, 3.5);
  o += P('M96,152 C92,132 108,120 128,122 C146,124 156,136 154,150 C150,160 104,162 96,152Z', body);
  o += S('M124,124 L120,100 M136,124 L142,100', OL, 4.5) + S('M124,124 L120,100 M136,124 L142,100', c.c1, 2.6);
  o += `<circle cx="120" cy="98" r="7" fill="#fff" stroke="${OL}" stroke-width="2"/><circle cx="122" cy="98" r="3.5" fill="${OL}"/><circle cx="142" cy="98" r="7" fill="#fff" stroke="${OL}" stroke-width="2"/><circle cx="144" cy="98" r="3.5" fill="${OL}"/>`;
  o += P('M150,142 C164,140 172,130 168,118 C178,116 190,124 190,136 L176,138 L190,146 C186,154 170,158 150,150Z', shade(c.c1, 0.05));
  o += S('M120,144 q6,4 12,0', OL, 1.8);
  return o;
}

function frog(c: Ctx): string {
  const body = `url(#${c.id}-b)`, big = c.b.variant === 'big';
  let o = P('M48,150 C40,164 46,172 30,176 L64,176 C66,166 64,158 60,150Z', c.dk);
  o += P('M40,144 C36,104 70,78 110,80 C148,82 170,108 166,140 C162,164 130,174 100,174 C70,174 44,166 40,144Z', body);
  o += F('M100,174 C124,174 152,166 162,146 C150,158 124,166 100,166 C84,166 70,162 60,156 C72,168 86,174 100,174Z', c.c2);
  if (big) o += P('M104,140 C108,154 130,160 148,152 C156,146 152,134 144,132 C132,140 116,142 104,140Z', '#f4e0a0', 'opacity=".95"');
  o += S('M112,128 C126,134 144,134 160,124', OL, 2.4);
  if (big) o += [[64, 110], [78, 98], [92, 112], [58, 128]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="${c.dk}" stroke="${OL}" stroke-width="1.2"/>`).join('');
  else o += [[70, 104], [84, 96], [62, 122]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="${c.c2}" opacity=".7"/>`).join('');
  o += P('M96,92 C90,72 100,60 114,60 C126,60 132,72 128,86Z', body) + P('M130,92 C128,74 138,64 150,66 C162,68 166,80 160,94Z', body);
  o += eye(c, 113, 76, c.fierce ? 6 : 7.5) + eye(c, 148, 80, c.fierce ? 5.5 : 7);
  o += P('M120,152 C112,160 112,170 108,176 L140,176 C138,168 136,160 132,152Z', body) + S('M110,176 l-4,-4 M120,176 l0,-5 M130,176 l4,-4', OL, 1.4);
  return big ? o : tr(100, 176, 0.85, o);
}

function moth(c: Ctx): string {
  const wing = `url(#${c.id}-a)`;
  let o = '';
  o += P('M92,96 C70,60 34,40 14,56 C4,74 20,100 52,110 C40,120 30,140 44,156 C62,166 84,140 94,118Z', shade(c.c3, -0.3));
  o += P('M104,96 C110,54 140,22 168,30 C186,40 182,74 154,98 C170,108 182,128 168,148 C148,160 120,140 108,118Z', wing);
  o += `<circle cx="150" cy="56" r="11" fill="${c.c2}" stroke="${OL}" stroke-width="1.6"/><circle cx="150" cy="56" r="5" fill="${OL}"/><circle cx="148" cy="54" r="1.6" fill="#fff"/>`;
  o += `<circle cx="152" cy="126" r="7" fill="${c.c2}" stroke="${OL}" stroke-width="1.4"/><circle cx="152" cy="126" r="3" fill="${OL}"/>`;
  o += S('M108,100 C124,80 140,60 162,40 M110,112 C128,112 148,118 164,136', shade(c.c3, 0.4), 1.6, 'opacity=".7"');
  if (!c.b.young) o += S('M160,32 L150,46 L158,48 L146,64 M176,96 L166,104 L172,108 L160,118', '#fff27a', 2.2, `filter="url(#${c.id}-glow)"`);
  o += P('M86,104 C84,88 94,80 104,82 C114,84 118,98 114,118 C110,140 104,156 98,158 C92,150 88,126 86,104Z', `url(#${c.id}-b)`);
  o += S('M90,112 h22 M90,124 h20 M92,136 h16', shade(c.c1, -0.3), 2, 'opacity=".6"');
  o += P('M88,84 C86,70 94,62 104,62 C114,62 120,72 116,84 C112,92 94,94 88,84Z', `url(#${c.id}-b)`);
  o += S('M98,64 C92,48 84,40 76,38 M108,64 C114,48 122,40 130,38', OL, 2.2);
  o += `<circle cx="76" cy="38" r="4" fill="${c.c3}" stroke="${OL}" stroke-width="1.4"/><circle cx="130" cy="38" r="4" fill="${c.c3}" stroke="${OL}" stroke-width="1.4"/>`;
  o += eye(c, 108, 74, c.fierce ? 4.5 : 5.5);
  o = `<g transform="translate(0 -14)">${o}</g>`;
  return c.b.young ? tr(100, 176, 0.85, o) : o;
}

function jelly(c: Ctx): string {
  let o = '';
  for (let i = 0; i < 6; i++) {
    const x = 66 + i * 14;
    o += S(`M${x},120 C${x - 10},136 ${x + 10},146 ${x - 4},${160 + (i % 2) * 6} C${x - 12},170 ${x + 4},174 ${x},176`, c.c3, 4, 'opacity=".85"');
  }
  o += P('M54,122 C48,80 72,52 104,52 C136,52 160,80 154,122 C146,128 138,120 130,126 C122,132 114,122 104,128 C94,134 86,122 78,128 C70,132 62,122 54,122Z', `url(#${c.id}-b)`, 'opacity=".92"');
  o += F('M70,70 C80,60 94,56 104,58 C88,64 78,74 74,88Z', '#fff', 'opacity=".55"');
  o += F('M74,110 C86,96 122,96 134,110 C120,104 90,104 74,110Z', c.c2, 'opacity=".55"');
  o += S('M92,72 L84,92 L96,92 L88,112 M124,72 L118,88 L128,88 L120,104', '#fff6a0', 2.2, `filter="url(#${c.id}-glow)"`);
  o += eye(c, 96, 94, c.fierce ? 4.5 : 6) + eye(c, 122, 94, c.fierce ? 4.5 : 6);
  if (c.b.horns) o += horns(c, 104, 56, 1.3);
  o = `<g transform="translate(0 -10)">${o}</g>`;
  return c.b.young ? tr(100, 176, 0.85, o) : o;
}

function golem(c: Ctx): string {
  let o = P('M64,166 L60,176 L84,176 L84,166Z', c.dk) + P('M118,166 L116,176 L140,176 L138,166Z', c.dk);
  o += P('M46,140 C40,104 66,74 102,74 C138,74 160,100 156,136 C152,160 128,172 100,172 C70,172 50,162 46,140Z', `url(#${c.id}-b)`);
  o += S('M70,96 L84,112 L78,130 M128,92 L118,108 L130,122 M96,140 L108,152', shade(c.c1, -0.4), 2.4);
  o += F('M60,92 C70,80 86,76 96,76 C86,84 74,90 66,104Z', '#fff', 'opacity=".3"');
  o += P('M70,84 C78,70 98,66 112,72 C102,72 88,78 80,90Z', '#6fae4a', 'stroke-width="1.6"');
  o += eye(c, 112, 116, c.fierce ? 5 : 7) + eye(c, 140, 116, c.fierce ? 5 : 7);
  o += S('M120,138 q8,4 16,0', OL, 2);
  return tr(100, 176, 0.88, o);
}

function sheep(c: Ctx): string {
  const wool = c.el === 'wind' ? '#f4f8ff' : c.c2;
  let o = P('M68,150 L66,176 L78,176 L80,150Z', '#3a3446') + P('M120,150 L120,176 L132,176 L132,150Z', '#3a3446');
  const puffs = [[60, 120, 22], [82, 100, 24], [108, 96, 24], [132, 108, 22], [140, 132, 20], [118, 146, 22], [86, 148, 22], [58, 140, 18]];
  o += puffs.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${shade(wool, -0.12)}" stroke="${OL}" stroke-width="2.4"/>`).join('');
  o += puffs.map(([x, y, r]) => `<circle cx="${x - 3}" cy="${y - 3}" r="${r - 3}" fill="${wool}"/>`).join('');
  o += `<circle cx="100" cy="124" r="26" fill="${wool}"/>`;
  if (c.b.horns) o += S('M80,130 L74,138 M118,140 L124,150', '#fff27a', 2.4, `filter="url(#${c.id}-glow)"`);
  o += P('M140,104 C138,88 148,78 162,78 C176,78 184,90 182,104 C180,118 170,126 160,126 C150,126 142,118 140,104Z', `url(#${c.id}-b)`);
  o += P('M142,90 C130,86 124,92 126,98 C132,98 138,96 142,96Z', `url(#${c.id}-b)`);
  o += `<circle cx="150" cy="80" r="9" fill="${wool}"/><circle cx="162" cy="76" r="9" fill="${wool}"/><circle cx="172" cy="82" r="7" fill="${wool}"/>`;
  o += eye(c, 166, 98, c.fierce ? 4.5 : 6);
  o += S('M168,114 q5,3 10,-1', OL, 1.8);
  if (c.b.horns) o += horns(c, 148, 92, 1.1);
  return c.b.young ? tr(100, 176, 0.85, o) : o;
}

function rodent(c: Ctx): string {
  const body = `url(#${c.id}-b)`, b = c.b, mole = b.variant === 'mole', rabbit = b.variant === 'rabbit';
  let o = '';
  if (b.tail === 'flame' || b.tail === 'bolt') o += tail(c, 58, 146, 0.8);
  else if (!rabbit && !mole) o += S('M60,150 C36,156 26,140 34,126', OL, 5) + S('M60,150 C36,156 26,140 34,126', '#f4a5b5', 3);
  if (rabbit) o += `<circle cx="54" cy="140" r="11" fill="#fff" stroke="${OL}" stroke-width="2.4"/>`;
  o += P('M56,148 C50,118 74,96 104,96 C134,96 152,116 150,144 C148,166 126,174 100,174 C76,174 60,166 56,148Z', body);
  o += F('M100,174 C120,174 140,168 146,152 C138,160 120,166 100,166 C90,166 80,164 74,160 C80,170 90,174 100,174Z', c.c2);
  if (rabbit) o += [[76, 118], [96, 108], [70, 140]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="${shade(c.c1, 0.25)}" opacity=".8"/>`).join('');
  o += fur(c, [[90, 108], [106, 104], [76, 124]]);
  if (mole) {
    const cl = b.young ? 1 : 1.5;
    o += P(`M128,150 C142,146 ${150 + 6 * cl},${150 + 2 * cl} ${150 + 8 * cl},${158 + 6 * cl} L${148 + 10 * cl},${170 + 4 * cl} L${140 + 4 * cl},${164 + 4 * cl} L${138 + 4 * cl},172 L${130},${166} C126,162 124,156 128,150Z`, '#f4c0a0');
    o += S(`M${150 + 8 * cl},${158 + 6 * cl} l${6 * cl},${4 * cl} M${148 + 10 * cl},${170 + 4 * cl} l${6 * cl},${2 * cl}`, '#efe3c4', 3);
  }
  let head = '';
  if (rabbit) head += ears({ ...c, b: { ...b, ears: 'long' } }, false, 122, 92) + ears({ ...c, b: { ...b, ears: 'long' } }, true, 110, 94);
  else if (!mole) head += `<circle cx="116" cy="92" r="12" fill="${c.dk}" stroke="${OL}" stroke-width="2.4"/><circle cx="136" cy="90" r="13" fill="${c.c1}" stroke="${OL}" stroke-width="2.4"/><circle cx="136" cy="91" r="7" fill="#f4a5b5"/>`;
  head += P('M108,118 C104,98 118,86 136,86 C154,86 166,98 170,110 L178,118 C180,126 172,132 160,132 C140,136 112,136 108,118Z', body);
  head += F('M150,122 C160,122 172,122 178,118 C180,126 172,132 160,132 L148,132Z', c.c2);
  head += mole ? P('M172,112 l6,-4 l4,4 l4,-1 l-2,6 l3,4 l-6,1 l-2,4 l-4,-4 l-5,0 l2,-5 l-3,-4Z', '#ff8aa0', 'stroke-width="1.2"') : `<ellipse cx="177" cy="117" rx="3.6" ry="3" fill="${OL}"/>`;
  head += S('M168,124 l14,-2 M168,126 l14,3', OL, 1, 'opacity=".55"');
  if (!mole || !c.fierce) head += eye(c, 146, 108, mole ? 3 : c.fierce ? 4.5 : 6);
  else head += S('M140,106 q6,-3 12,0', OL, 2.4);
  if (mole) head += S('M140,106 q6,-3 12,0', OL, 0);
  return b.young ? tr(100, 176, 0.9, o + head) : o + head;
}

function spirit(c: Ctx): string {
  const wraith = c.b.variant === 'wraith';
  let o = '';
  if (wraith) {
    o += `<g filter="url(#${c.id}-smoke)">${F('M50,170 C40,140 50,100 70,80 C90,60 130,56 150,74 C166,90 166,120 156,146 C150,160 140,170 120,174 C100,168 80,176 50,170Z', shade(c.c1, -0.4), 'opacity=".95"')}</g>`;
    o += P('M62,160 C56,128 66,96 88,78 C108,62 138,64 150,82 C158,96 156,120 148,140 C142,152 132,160 120,164 C104,158 86,170 62,160Z', `url(#${c.id}-b)`);
    o += P('M96,74 C96,56 112,44 128,46 C144,48 156,62 154,80 C150,96 134,104 118,102 C104,100 96,88 96,74Z', '#120a1a');
    o += horns(c, 124, 52, 1);
    o += eye(c, 116, 76, 5) + eye(c, 138, 76, 5);
    o += P('M140,120 L170,112 L162,120 L176,122 L162,128 L172,136 L144,130Z', shade(c.c3, -0.2));
    o += S('M70,150 l-8,14 M86,156 l-4,16 M104,160 l0,14', shade(c.c1, -0.3), 4, 'opacity=".7"');
    return o;
  }
  const r = c.b.young ? 26 : 30;
  o += `<circle cx="100" cy="96" r="${r + 22}" fill="url(#${c.id}-halo)"/>`;
  if (c.b.wings) o += featherWings(c, 92, 100, 0.7, false) + `<g transform="translate(200 0) scale(-1 1)">${featherWings(c, 92, 100, 0.7, true)}</g>`;
  else o += P('M76,90 C56,70 46,74 48,90 C52,100 64,102 76,100Z', c.c3, 'opacity=".85"') + P('M124,90 C144,70 154,74 152,90 C148,100 136,102 124,100Z', c.c3, 'opacity=".85"');
  o += P(`M74,104 C70,124 80,146 96,160 C100,168 96,176 88,176 C104,178 118,170 122,156 C132,140 130,118 126,104Z`, `url(#${c.id}-a)`, 'opacity=".9"');
  o += `<circle cx="100" cy="96" r="${r}" fill="url(#${c.id}-b)" stroke="${OL}" stroke-width="2.4"/>`;
  o += F(`M${100 - r * 0.6},${96 - r * 0.4} C${100 - r * 0.4},${96 - r * 0.8} ${100},${96 - r * 0.9} ${100 + r * 0.2},${96 - r * 0.85} C${100 - r * 0.2},${96 - r * 0.6} ${100 - r * 0.5},${96 - r * 0.3} ${100 - r * 0.6},${96 - r * 0.1}Z`, '#fff', 'opacity=".7"');
  o += eye(c, 90, 98, c.fierce ? 4.5 : 6) + eye(c, 112, 98, c.fierce ? 4.5 : 6);
  o += S('M96,112 q5,4 10,0', OL, 1.8);
  if (c.b.horns) o += horns(c, 100, 72, 1.2);
  return `<g transform="translate(0 -14)">${o}</g>`;
}

function mushroom(c: Ctx): string {
  let o = P('M72,120 C68,148 72,168 80,176 L124,176 C132,168 136,148 130,120Z', `url(#${c.id}-a)`);
  o += eye(c, 92, 146, c.fierce ? 4.5 : 6) + eye(c, 114, 146, c.fierce ? 4.5 : 6);
  o += S('M98,160 q5,3 10,0', OL, 1.8);
  o += P('M30,124 C30,80 64,52 102,52 C140,52 172,80 172,124 C150,132 54,132 30,124Z', `url(#${c.id}-b)`);
  o += [[60, 96, 9], [96, 76, 11], [134, 92, 8], [80, 116, 6], [148, 116, 6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e8c8ff" filter="url(#${c.id}-glow)"/><circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="#fff"/>`).join('');
  o += S('M44,124 q10,8 20,0 q10,8 20,0 q10,8 20,0 q10,8 20,0 q10,8 20,0 q10,8 20,0', OL, 1.6, 'opacity=".5"');
  return tr(100, 176, 0.88, o);
}

function whale(c: Ctx): string {
  let o = '';
  o += P('M40,104 C24,84 10,80 2,86 C10,96 14,104 12,112 C20,108 30,110 40,116Z', `url(#${c.id}-a)`);
  o += P('M30,110 C34,74 80,56 128,60 C168,64 196,88 196,112 C196,140 160,156 120,156 C80,156 34,146 30,110Z', `url(#${c.id}-b)`);
  o += F('M60,140 C90,152 140,154 176,140 C186,134 192,124 194,116 C180,132 140,144 100,142 C84,142 70,140 60,140Z', c.c2);
  o += S('M120,142 L124,152 M136,140 L140,152 M152,138 L156,148 M168,132 L172,142', shade(c.c2, -0.3), 1.4);
  o += Array.from({ length: 9 }, (_, i) => { const r = rand('eon' + i); return `<circle cx="${f1(60 + r() * 110)}" cy="${f1(72 + r() * 46)}" r="${f1(1.2 + r() * 2)}" fill="#fff" filter="url(#${c.id}-glow)"/>`; }).join('');
  o += P('M110,128 C116,146 108,160 94,168 C98,154 96,142 92,134Z', shade(c.c1, -0.15));
  o += eye(c, 164, 104, 5);
  o += S('M170,122 C178,124 186,122 192,118', OL, 2);
  o += P('M120,60 L128,40 L136,60Z', `url(#${c.id}-a)`);
  return `<g transform="translate(0 -10)">${o}</g>`;
}

const PLANS: Record<Plan, (c: Ctx) => string> = { canine, deer, drake, bird, serpent, turtle, crab, frog, moth, jelly, golem, sheep, rodent, spirit, mushroom, whale };

// ------------------------------------------------------------------ element auras
function aura(c: Ctx, tier: number, rnd: () => number): { back: string; front: string } {
  if (tier <= 0) return { back: '', front: '' };
  const glowCol = { fire: '#ff8a2a', water: '#4ab8ff', nature: '#7fe05a', lightning: '#8ac8ff', earth: '#d8a060', wind: '#d8f6ff', light: '#ffe68a', dark: '#9a4ae0' }[c.el] ?? '#fff';
  let back = `<ellipse cx="104" cy="112" rx="${70 + tier * 10}" ry="${56 + tier * 8}" fill="${glowCol}" opacity="${0.1 + tier * 0.05}" filter="url(#${c.id}-soft)"/>`;
  let front = '';
  if (tier < 2) return { back, front };
  const big = tier >= 3;
  switch (c.el) {
    case 'fire': {
      const n = big ? 11 : 6;
      let fl = '';
      for (let i = 0; i < n; i++) {
        const x = 24 + (i / (n - 1)) * 160 + (rnd() - 0.5) * 10, h = (big ? 70 : 40) + rnd() * (big ? 70 : 30) - Math.abs(x - 104) * 0.35, w = 16 + rnd() * 14;
        fl += F(`M${f1(x - w)},174 C${f1(x - w)},${f1(174 - h * 0.5)} ${f1(x - w * 0.2)},${f1(174 - h * 0.6)} ${f1(x + (rnd() - 0.5) * 12)},${f1(174 - h)} C${f1(x + w * 0.4)},${f1(174 - h * 0.55)} ${f1(x + w)},${f1(174 - h * 0.45)} ${f1(x + w)},174Z`, `url(#${c.id}-fire)`);
      }
      back += `<g filter="url(#${c.id}-blaze)" opacity=".95">${fl}</g>`;
      back += `<ellipse cx="104" cy="172" rx="${big ? 92 : 70}" ry="12" fill="#ffd84a" opacity=".55" filter="url(#${c.id}-soft)"/>`;
      front += Array.from({ length: big ? 12 : 6 }, () => `<circle cx="${f1(20 + rnd() * 170)}" cy="${f1(30 + rnd() * 130)}" r="${f1(1 + rnd() * 2.2)}" fill="#ffe27a" filter="url(#${c.id}-glow)"/>`).join('');
      if (big) front += `<g filter="url(#${c.id}-blaze)" opacity=".55">${F('M40,176 C50,160 60,166 66,150 C72,164 82,160 88,176Z M120,176 C128,158 140,166 146,148 C152,166 160,162 168,176Z', `url(#${c.id}-fire)`)}</g>`;
      break;
    }
    case 'water':
      back += S('M18,150 C30,90 90,60 150,72 C186,80 196,120 180,150', '#7fd8ff', big ? 10 : 6, `opacity=".55" filter="url(#${c.id}-blaze)"`);
      back += S('M30,160 C46,116 96,92 140,100', '#c8f0ff', 3, 'opacity=".6"');
      front += Array.from({ length: big ? 9 : 5 }, () => { const x = 20 + rnd() * 170, y = 40 + rnd() * 120; return F(`M${f1(x)},${f1(y)} c-3,5 -4,9 0,10 c4,-1 3,-5 0,-10Z`, '#bff0ff', 'opacity=".9"'); }).join('');
      front += S('M14,172 q14,-8 28,0 q14,-8 28,0 q14,-8 28,0 q14,-8 28,0 q14,-8 28,0 q14,-8 28,0', '#e8fbff', 2.5, 'opacity=".75"');
      break;
    case 'lightning': {
      const bolts = big ? 6 : 3;
      for (let i = 0; i < bolts; i++) {
        const a = rnd() * Math.PI * 2, r0 = 46, r1 = 86 + rnd() * 10;
        let x = 104 + Math.cos(a) * r0, y = 104 + Math.sin(a) * r0 * 0.8;
        let d = `M${f1(x)},${f1(y)}`;
        for (let k = 1; k <= 4; k++) { const r = r0 + (r1 - r0) * k / 4; x = 104 + Math.cos(a) * r + (rnd() - 0.5) * 14; y = 104 + Math.sin(a) * r * 0.8 + (rnd() - 0.5) * 14; d += ` L${f1(x)},${f1(y)}`; }
        back += S(d, '#7ab8ff', 5, `filter="url(#${c.id}-glow)"`) + S(d, '#fff', 2);
      }
      break;
    }
    case 'nature':
      front += Array.from({ length: big ? 10 : 5 }, () => { const x = 20 + rnd() * 170, y = 30 + rnd() * 130, a = rnd() * 360; return P(`M${f1(x)},${f1(y)} c4,-6 12,-6 14,-1 c-5,5 -10,6 -14,1Z`, rnd() > 0.5 ? '#8fe05a' : '#c8f07a', `stroke-width="1" transform="rotate(${f1(a)} ${f1(x)} ${f1(y)})"`); }).join('');
      back += S('M20,150 C40,100 100,70 170,90', '#b8f08a', 3, 'opacity=".45"') + S('M30,166 C60,130 120,120 186,130', '#b8f08a', 2, 'opacity=".35"');
      break;
    case 'earth':
      front += Array.from({ length: big ? 8 : 4 }, () => { const x = 16 + rnd() * 176, y = 40 + rnd() * 100, s = 4 + rnd() * 6; return P(`M${f1(x - s)},${f1(y)} L${f1(x - s * 0.4)},${f1(y - s)} L${f1(x + s)},${f1(y - s * 0.6)} L${f1(x + s * 0.8)},${f1(y + s * 0.6)} L${f1(x - s * 0.4)},${f1(y + s * 0.8)}Z`, rnd() > 0.5 ? '#a8865a' : '#c9a46a', 'stroke-width="1.4"'); }).join('');
      back += `<ellipse cx="104" cy="172" rx="${big ? 90 : 70}" ry="10" fill="#c9a46a" opacity=".5" filter="url(#${c.id}-soft)"/>`;
      if (big) back += S('M20,176 L40,160 L56,170 L74,150 M150,176 L164,156 L178,166 L190,150', '#5c4026', 4, 'opacity=".7"');
      break;
    case 'wind':
      back += [0, 1, 2, 3].slice(0, big ? 4 : 2).map((i) => S(`M${10 + i * 6},${60 + i * 30} C${60},${40 + i * 30} ${140},${70 + i * 28} ${194},${50 + i * 30}`, '#fff', 3 - i * 0.4, 'opacity=".55"')).join('');
      front += S('M20,150 c20,-6 30,6 50,0 M130,40 c14,-6 26,4 44,-2', '#fff', 2.2, 'opacity=".75"');
      break;
    case 'light':
      back += `<g opacity=".55" filter="url(#${c.id}-soft)">${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2, x = 104 + Math.cos(a) * 110, y = 100 + Math.sin(a) * 110, px = -Math.sin(a) * 8, py = Math.cos(a) * 8; return F(`M104,100 L${f1(x + px)},${f1(y + py)} L${f1(x - px)},${f1(y - py)}Z`, '#fff2a0'); }).join('')}</g>`;
      front += Array.from({ length: big ? 10 : 5 }, () => { const x = 20 + rnd() * 170, y = 30 + rnd() * 130; return F(`M${f1(x)},${f1(y - 5)} L${f1(x + 1.4)},${f1(y - 1.4)} L${f1(x + 5)},${f1(y)} L${f1(x + 1.4)},${f1(y + 1.4)} L${f1(x)},${f1(y + 5)} L${f1(x - 1.4)},${f1(y + 1.4)} L${f1(x - 5)},${f1(y)} L${f1(x - 1.4)},${f1(y - 1.4)}Z`, '#fffbe0', `filter="url(#${c.id}-glow)"`); }).join('');
      break;
    case 'dark': {
      let sm = '';
      for (let i = 0; i < (big ? 9 : 5); i++) { const x = 20 + rnd() * 168, y = 60 + rnd() * 110, r = 16 + rnd() * 20; sm += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${rnd() > 0.5 ? '#2a1640' : '#5a2a8a'}"/>`; }
      back += `<g filter="url(#${c.id}-smoke)" opacity=".75">${sm}</g>`;
      front += Array.from({ length: big ? 8 : 4 }, () => `<circle cx="${f1(20 + rnd() * 170)}" cy="${f1(30 + rnd() * 130)}" r="${f1(1 + rnd() * 1.8)}" fill="#ff5a7a" filter="url(#${c.id}-glow)"/>`).join('');
      break;
    }
  }
  return { back, front };
}

let gid = 0;

/** Tier of the aura: babies none, evolved and rare creatures glow, epic and above blaze. */
function tierOf(s: Species, b: Beast) {
  const r = RARITIES.indexOf(s.rarity);
  if (b.young && r < 2) return 0;
  return Math.min(4, Math.max(r - 1, s.stage - 1 + (r >= 2 ? 1 : 0)));
}

export function beastSvg(speciesId: string, opts: { flip?: boolean; size?: number } = {}): string | null {
  const s = SPECIES[speciesId];
  const b = BEASTS[speciesId];
  if (!s || !b) return null;
  const L = s.look, id = `bz${gid++}`;
  const c1 = L.c1, c2 = L.c2, c3 = L.c3 || L.c1;
  // every form is drawn with fierce, grown-up proportions (no big heads or cartoon eyes); first forms are just smaller
  const drawn: Beast = { ...b, young: false };
  const c: Ctx = { id, B: `url(#${id}-b)`, Bd: shade(c1, -0.42), Bl: shade(c1, 0.22), c1, c2, c3, dk: shade(c1, -0.45), lt: shade(c1, 0.28), eye: EYE[s.element] ?? '#fff', fierce: true, el: s.element, b: drawn };
  const rnd = rand(speciesId);
  const tier = tierOf(s, b);
  const defs = `<defs>
<linearGradient id="${id}-b" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${shade(c1, 0.18)}"/><stop offset=".45" stop-color="${shade(c1, -0.08)}"/><stop offset="1" stop-color="${shade(c1, -0.55)}"/></linearGradient>
<linearGradient id="${id}-a" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="${shade(c3, 0.15)}"/><stop offset="1" stop-color="${shade(c3, -0.45)}"/></linearGradient>
<linearGradient id="${id}-fire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff3a0"/><stop offset=".3" stop-color="#ffb02e"/><stop offset=".7" stop-color="#f0541a"/><stop offset="1" stop-color="#a01e0a" stop-opacity=".2"/></linearGradient>
<radialGradient id="${id}-halo"><stop offset="0" stop-color="${EYE[s.element]}" stop-opacity=".75"/><stop offset="1" stop-color="${EYE[s.element]}" stop-opacity="0"/></radialGradient>
<filter id="${id}-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="${id}-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="${id}-flick" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.04 0.09" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="6"/></filter>
<filter id="${id}-blaze" x="-20%" y="-30%" width="140%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.025 0.07" numOctaves="3" seed="${Math.floor(rnd() * 50)}"/><feDisplacementMap in="SourceGraphic" scale="22"/><feGaussianBlur stdDeviation="1.2"/></filter>
<filter id="${id}-smoke" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="14"/><feGaussianBlur stdDeviation="1.4"/></filter>
<filter id="${id}-paint" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="6" result="bl"/>
<feDiffuseLighting in="bl" surfaceScale="5" diffuseConstant="1.25" lighting-color="#fff1d8" result="lit"><feDistantLight azimuth="225" elevation="42"/></feDiffuseLighting>
<feComposite in="SourceGraphic" in2="lit" operator="arithmetic" k1="1.18" k2="0" k3="0" k4="0" result="shaded"/>
<feSpecularLighting in="bl" surfaceScale="5" specularConstant=".55" specularExponent="18" lighting-color="#fff4dc" result="spec"><feDistantLight azimuth="225" elevation="48"/></feSpecularLighting>
<feComposite in="spec" in2="SourceAlpha" operator="in" result="spec2"/>
<feComposite in="shaded" in2="spec2" operator="arithmetic" k1="0" k2="1" k3=".35" k4="0" result="sheen"/>
<feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="${Math.floor(rnd() * 90)}" result="noise"/>
<feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 .62" result="grain"/>
<feComposite in="grain" in2="SourceAlpha" operator="in" result="grain2"/>
<feMerge result="m"><feMergeNode in="sheen"/><feMergeNode in="grain2"/></feMerge>
<feColorMatrix in="m" type="saturate" values=".82"/>
</filter>
</defs>`;
  const au = aura(c, tier, rnd);
  const floating = b.plan === 'spirit' || b.plan === 'moth' || b.plan === 'jelly' || b.plan === 'whale';
  const shadow = `<ellipse cx="104" cy="176" rx="${floating ? 44 : 70}" ry="${floating ? 6 : 9}" fill="#000" opacity=".4"/>`;
  const scale = b.young ? 0.8 : s.stage >= 3 || s.rarity === 'legendary' || s.rarity === 'mythical' ? 1 : 0.9;
  const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
  const flip = opts.flip ? 'translate(200 0) scale(-1 1)' : '';
  const art = `<g transform="${flip}"><g transform="translate(-6 0)">${tr(100, 176, scale, PLANS[b.plan](c))}</g></g>`;
  // the paint filter sits outside the mirror: lighting filters go black under a negative scale
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"${size} role="img" aria-label="${s.name}">${defs}<g transform="${flip}">${au.back}${shadow}</g><g filter="url(#${id}-paint)">${art}</g><g transform="${flip}">${au.front}</g></svg>`;
}
