import { SPECIES, type CreatureLook } from '@wildbond/shared';
import { beastSvg } from './beastArt';

/** Part-based creature art (ported from the Wildbond prototype, with more parts). */

function shade(h: string, f: number) {
  const n = parseInt(h.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = f < 0 ? 0 : 255, k = Math.abs(f);
  r = Math.round(r + (m - r) * k); g = Math.round(g + (m - g) * k); b = Math.round(b + (m - b) * k);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function ear(k: CreatureLook['ears'], x: number, y: number, sd: number, hr: number, c1: string, c2: string, c3: string, tip: boolean) {
  const e = hr * 0.6;
  switch (k) {
    case 'point': return `<path d="M${x - e * .55},${y + e * .6} L${x + sd * e * .25},${y - e * 1.05} L${x + e * .55},${y + e * .6}Z" fill="${c1}"/><path d="M${x - e * .28},${y + e * .45} L${x + sd * e * .18},${y - e * .6} L${x + e * .28},${y + e * .45}Z" fill="${tip ? c3 : c2}"/>`;
    case 'round': return `<circle cx="${x}" cy="${y}" r="${e * .62}" fill="${c1}"/><circle cx="${x}" cy="${y + e * .06}" r="${e * .34}" fill="${c2}"/>`;
    case 'leaf': return `<g transform="rotate(${sd * 38} ${x} ${y + e * .5})"><ellipse cx="${x}" cy="${y - e * .3}" rx="${e * .38}" ry="${e * .95}" fill="${c3}"/><path d="M${x},${y + e * .5} L${x},${y - e * 1.1}" stroke="${shade(c3, .35)}" stroke-width="1.6"/></g>`;
    case 'fin': return `<path d="M${x - sd * e * .3},${y + e * .6} Q${x + sd * e * 1.2},${y - e * .2} ${x + sd * e * .9},${y - e * .9} Q${x + sd * e * .2},${y - e * .4} ${x - sd * e * .3},${y + e * .6}Z" fill="${c3}"/>`;
    case 'horn': return `<path d="M${x - e * .3},${y + e * .5} Q${x + sd * e * .8},${y - e * .1} ${x + sd * e * .5},${y - e * 1.2} Q${x + sd * e * .15},${y - e * .2} ${x + e * .3},${y + e * .5}Z" fill="${c3}"/>`;
    case 'antenna': return `<path d="M${x},${y + e * .5} Q${x + sd * e * .3},${y - e * .6} ${x + sd * e * .9},${y - e * 1.1}" stroke="${shade(c3, -.25)}" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="${x + sd * e * .9}" cy="${y - e * 1.1}" r="${e * .28}" fill="${c3}"/>`;
    default: return '';
  }
}

function crest(k: CreatureLook['crest'], x: number, y: number, c3: string) {
  switch (k) {
    case 'flame': return `<path d="M${x - 8},${y + 6} C${x - 12},${y - 6} ${x - 4},${y - 10} ${x - 2},${y - 20} C${x + 2},${y - 12} ${x + 10},${y - 10} ${x + 8},${y + 6}Z" fill="#ffb02e"/><path d="M${x - 4},${y + 6} C${x - 6},${y - 2} ${x - 1},${y - 5} ${x},${y - 11} C${x + 2},${y - 5} ${x + 6},${y - 3} ${x + 4},${y + 6}Z" fill="#ffe36b"/>`;
    case 'horn': return `<path d="M${x + 2},${y + 7} L${x + 7},${y - 13} L${x + 12},${y + 8}Z" fill="${c3}" stroke="${shade(c3, -.3)}" stroke-width="1"/>`;
    case 'petal': return [0, 72, 144, 216, 288].map((a) => `<ellipse cx="${x}" cy="${y - 5}" rx="4" ry="7" fill="${c3}" transform="rotate(${a} ${x} ${y + 1})"/>`).join('') + `<circle cx="${x}" cy="${y + 1}" r="3.5" fill="#ffd84a"/>`;
    case 'spike': return [-10, 0, 10].map((d) => `<path d="M${x + d - 5},${y + 6} L${x + d},${y - 8 + Math.abs(d) * .3} L${x + d + 5},${y + 6}Z" fill="${c3}"/>`).join('');
    case 'plume': return `<path d="M${x},${y + 6} C${x - 4},${y - 8} ${x - 14},${y - 14} ${x - 20},${y - 12} C${x - 10},${y - 6} ${x - 6},${y} ${x - 2},${y + 6}Z" fill="${c3}"/><path d="M${x + 3},${y + 6} C${x + 2},${y - 6} ${x - 4},${y - 16} ${x - 10},${y - 20} C${x - 2},${y - 10} ${x + 2},${y - 2} ${x + 6},${y + 6}Z" fill="${shade(c3, .3)}"/>`;
    case 'halo': return `<ellipse cx="${x}" cy="${y - 10}" rx="13" ry="4" fill="none" stroke="#ffe27a" stroke-width="3"/><ellipse cx="${x}" cy="${y - 10}" rx="13" ry="4" fill="none" stroke="#fff8d0" stroke-width="1"/>`;
    case 'crown': return `<path d="M${x - 11},${y + 5} L${x - 12},${y - 9} L${x - 5},${y - 2} L${x},${y - 13} L${x + 5},${y - 2} L${x + 12},${y - 9} L${x + 11},${y + 5}Z" fill="${c3}" stroke="${shade(c3, -.35)}" stroke-width="1.2"/>`;
    default: return '';
  }
}

function tail(k: CreatureLook['tail'], x: number, y: number, c1: string, c3: string, dk: string) {
  const T = (b: string) => `<g transform="translate(${x} ${y})">${b}</g>`;
  switch (k) {
    case 'flame': return T(`<path d="M6,4 C-14,2 -26,-14 -20,-36 C-14,-26 -8,-28 -6,-40 C4,-30 10,-12 6,4Z" fill="#ff7a2a"/><path d="M3,0 C-8,-2 -15,-12 -11,-25 C-7,-18 -3,-20 -2,-27 C3,-20 6,-8 3,0Z" fill="#ffe36b"/>`);
    case 'leaf': return T(`<g transform="rotate(-38)"><ellipse cx="0" cy="-20" rx="10" ry="24" fill="${c3}"/><path d="M0,4 L0,-42" stroke="${shade(c3, .35)}" stroke-width="2"/></g>`);
    case 'fin': return T(`<path d="M8,0 C-6,-2 -14,-10 -24,-24 C-18,-6 -22,4 -30,14 C-16,10 -4,8 8,6Z" fill="${c3}"/>`);
    case 'bolt': return T(`<path d="M6,0 L-10,-8 L-4,-14 L-22,-26 L-14,-30 L-34,-44 L-10,-30 L-16,-24 L2,-12 L-2,-8 L10,-2Z" fill="${shade(c1, .25)}" stroke="${dk}" stroke-width="1.5" stroke-linejoin="round"/>`);
    case 'rock': return T(`<circle cx="-6" cy="-6" r="10" fill="${c3}"/><circle cx="-18" cy="-14" r="7" fill="${shade(c3, .15)}"/><circle cx="-26" cy="-24" r="5" fill="${c3}"/>`);
    case 'curl': return T(`<path d="M4,-2 C-14,0 -26,-10 -24,-24 C-22,-34 -10,-36 -6,-28 C-3,-22 -9,-17 -13,-21" stroke="${c1}" stroke-width="6" fill="none" stroke-linecap="round"/>`);
    case 'feather': return T(`<path d="M6,0 C-10,-4 -22,-8 -32,-2 C-22,0 -14,4 6,6Z" fill="${c3}"/><path d="M6,-2 C-8,-10 -18,-18 -26,-18 C-18,-12 -10,-6 6,2Z" fill="${shade(c3, .25)}"/>`);
    case 'wisp': return T(`<path d="M6,2 C-6,-2 -18,-12 -16,-28 C-14,-38 -2,-40 -4,-30 C-6,-22 -14,-20 -8,-10 C-4,-4 2,-2 6,2Z" fill="${c3}" opacity=".9"/><circle cx="-6" cy="-32" r="3" fill="#fff" opacity=".7"/>`);
    default: return '';
  }
}

let gid = 0;

/** Painted creature art (200×200, feet at y 176, facing right), served as hashed cacheable WebP URLs. */
const PAINTED: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('./painted/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]),
);

/** Returns the hashed asset URL for a painted creature/boss species, if one exists. */
export function paintedCreatureUrl(speciesId: string): string | undefined {
  return PAINTED[speciesId];
}

/** Returns an SVG string for a species. `size` sets the raster size used when turned into a texture. */
export function creatureSvg(speciesId: string, opts: { flip?: boolean; size?: number } = {}): string {
  const art = PAINTED[speciesId];
  if (art) {
    const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
    const name = SPECIES[speciesId]?.name ?? speciesId;
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 200"${size} role="img" aria-label="${name}">`
      + `<ellipse cx="100" cy="177" rx="58" ry="10" fill="#000" opacity=".35"/>`
      + `<image href="${art}" xlink:href="${art}" width="200" height="200"${opts.flip ? ' transform="translate(200 0) scale(-1 1)"' : ''}/></svg>`;
  }
  const painted = beastSvg(speciesId, opts);
  if (painted) return painted;
  const s = SPECIES[speciesId];
  if (!s) return '';
  const L = s.look;
  const { c1, c2 } = L, c3 = L.c3 || c1, hr = L.hr, bw = L.bw, bh = L.bh, sz = L.sz || 1, g = 'cg' + gid++;
  const by = 108 - bh, hx = 64, hy = 108 - bh * 1.55 - hr * .55, dk = shade(c1, -.28), lt = shade(c1, .35);
  let o = `<defs><linearGradient id="${g}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="${lt}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${dk}"/></linearGradient>`;
  if (L.aura) {
    const ac = L.aura === 'light' ? '#fff2a8' : L.aura === 'dark' ? '#8a5ad8' : '#9fe6ff';
    o += `<radialGradient id="${g}a"><stop offset="0" stop-color="${ac}" stop-opacity=".7"/><stop offset="1" stop-color="${ac}" stop-opacity="0"/></radialGradient>`;
  }
  o += '</defs>';
  if (L.aura) o += `<ellipse cx="60" cy="${hy + 6}" rx="${bw + 26}" ry="${bh + hr + 18}" fill="url(#${g}a)"/>`;
  o += `<ellipse cx="60" cy="109" rx="${bw + 8}" ry="5" fill="#000" opacity=".22"/>`;
  if (L.wings === 'moth') o += `<g fill="${c3}" opacity=".9"><ellipse cx="${hx - 22}" cy="${by - 4}" rx="20" ry="30" transform="rotate(-28 ${hx - 22} ${by - 4})"/><ellipse cx="${hx + 20}" cy="${by - 6}" rx="17" ry="27" transform="rotate(24 ${hx + 20} ${by - 6})" opacity=".75"/></g><g fill="#fff" opacity=".6"><circle cx="${hx - 28}" cy="${by - 14}" r="5"/><circle cx="${hx + 24}" cy="${by - 16}" r="4"/></g>`;
  if (L.wings === 'bird') o += `<path d="M${60 - bw * .2},${by - bh * .3} C${60 - bw - 18},${by - bh - 24} ${60 - bw - 26},${by - 4} ${60 - bw - 8},${by + 6} C${60 - bw},${by + 2} ${60 - bw * .4},${by + 2} ${60 - bw * .2},${by - bh * .3}Z" fill="${c3}"/><path d="M${60 - bw - 4},${by - 6} l-10,6 M${60 - bw - 2},${by - 14} l-12,2" stroke="${shade(c3, .3)}" stroke-width="2" stroke-linecap="round"/>`;
  if (L.wings === 'bat') o += `<path d="M${hx - 6},${by - bh * .6} L${hx - 52},${by - bh - 30} L${hx - 44},${by - 8} L${hx - 34},${by - 18} L${hx - 26},${by - 2} L${hx - 16},${by - 10}Z" fill="${shade(c3, -.2)}"/><path d="M${hx + 6},${by - bh * .6} L${hx + 46},${by - bh - 26} L${hx + 40},${by - 8} L${hx + 30},${by - 16} L${hx + 22},${by - 2}Z" fill="${shade(c3, -.35)}" opacity=".85"/>`;
  if (L.coil) {
    // serpent: a tail hump arching out of the water, then the neck rising to the head, fins along the back
    const w1 = bw * .5, w2 = bw * .66, ny = (hy + hr * .5).toFixed(1);
    const hump = 'M20,99 C22,68 44,66 47,93';
    const neck = `M47,93 C50,110 74,106 ${hx},${ny}`;
    o += `<ellipse cx="54" cy="103" rx="${bw + 14}" ry="7" fill="${c2}" opacity=".5"/>`;
    o += tail(L.tail, 22, 98, c1, c3, dk);
    o += [[26, 75], [34, 69], [42, 72]].map(([x, y]) => `<path d="M${x - 5},${y + 4} L${x},${y - 9} L${x + 6},${y + 4}Z" fill="${c3}"/>`).join('');
    o += [[60, 96], [70, 84]].map(([x, y]) => `<path d="M${x + 4},${y - 3} L${x + 14},${y - 8} L${x + 8},${y + 4}Z" fill="${c3}"/>`).join('');
    for (const [d, w] of [[hump, w1], [neck, w2]] as [string, number][]) {
      o += `<path d="${d}" stroke="${dk}" stroke-width="${w + 3}" fill="none" stroke-linecap="round"/>`;
      o += `<path d="${d}" stroke="url(#${g})" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
      o += `<path d="${d}" stroke="${c2}" stroke-width="${w * .32}" fill="none" stroke-linecap="round" opacity=".75" transform="translate(2.5 3)"/>`;
    }
    o += `<path d="M30,100 q14,-6 28,0 M58,104 q10,-4 20,0" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/>`;
  } else {
    o += tail(L.tail, 60 - bw + 4, by - 2, c1, c3, dk);
    o += `<ellipse cx="${60 - bw * .5}" cy="106" rx="${bw * .28}" ry="5" fill="${dk}"/><ellipse cx="${60 + bw * .55}" cy="106" rx="${bw * .28}" ry="5" fill="${dk}"/>`;
    o += `<ellipse cx="60" cy="${by}" rx="${bw}" ry="${bh}" fill="url(#${g})"/><ellipse cx="66" cy="${by + bh * .2}" rx="${bw * .55}" ry="${bh * .62}" fill="${c2}"/>`;
    if (L.shell) o += `<path d="M${60 - bw * .95},${by + 2} C${60 - bw},${by - bh * 1.7} ${60 + bw * .7},${by - bh * 1.7} ${60 + bw * .55},${by - 2}Z" fill="${c3}"/><path d="M${60 - bw * .6},${by - bh * .5} q${bw * .4},-${bh * .7} ${bw * .9},0 M${60 - bw * .3},${by + 1} l${bw * .25},-${bh * .9}" stroke="${shade(c3, -.3)}" stroke-width="2" fill="none"/>`;
    if (L.mark === 'stripe') o += [0, 1, 2].map((i) => `<path d="M${60 - bw * .75 + i * 7},${by - bh * .8} q-5,${bh * .5} 0,${bh * .9}" stroke="${dk}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`).join('');
    if (L.mark === 'spot') o += `<g fill="${c2}" opacity=".85"><circle cx="${60 - bw * .55}" cy="${by - bh * .3}" r="3.5"/><circle cx="${60 - bw * .3}" cy="${by - bh * .6}" r="2.6"/><circle cx="${60 - bw * .72}" cy="${by + bh * .1}" r="2.4"/></g>`;
    if (L.mark === 'star') o += `<path d="M${60 - bw * .5},${by - bh * .55} l2,4 4.5,.6 -3.3,3 .8,4.5 -4,-2.2 -4,2.2 .8,-4.5 -3.3,-3 4.5,-.6Z" fill="#fff6c8"/>`;
  }
  if (L.mane) o += Array.from({ length: 9 }, (_, i) => {
    const a = (-150 + i * 37.5) * Math.PI / 180;
    const px = hx + Math.cos(a) * hr * 1.05, py = hy + Math.sin(a) * hr * 1.05;
    return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${hr * .42}" fill="${i % 2 ? c3 : shade(c3, -.15)}"/>`;
  }).join('');
  o += ear(L.ears, hx - hr * .62, hy - hr * .72, -1, hr, c1, c2, c3, L.mark === 'tip') + ear(L.ears, hx + hr * .62, hy - hr * .72, 1, hr, c1, c2, c3, L.mark === 'tip');
  o += `<circle cx="${hx}" cy="${hy}" r="${hr}" fill="url(#${g})"/>` + crest(L.crest, hx, hy - hr, c3);
  if (L.beak) o += `<path d="M${hx + hr * .55},${hy + hr * .05} L${hx + hr * 1.25},${hy + hr * .3} L${hx + hr * .55},${hy + hr * .55}Z" fill="#ffb02e"/><path d="M${hx + hr * .55},${hy + hr * .3} L${hx + hr * 1.2},${hy + hr * .32}" stroke="#c97a10" stroke-width="1"/>`;
  else o += `<ellipse cx="${hx + hr * .32}" cy="${hy + hr * .42}" rx="${hr * .48}" ry="${hr * .32}" fill="${c2}"/>`;
  const ey = hy - hr * .02;
  for (const ex of [hx - hr * .12, hx + hr * .5]) o += `<ellipse cx="${ex}" cy="${ey}" rx="${hr * .17}" ry="${hr * .22}" fill="#fff"/><ellipse cx="${ex + hr * .05}" cy="${ey + hr * .02}" rx="${hr * .12}" ry="${hr * .16}" fill="#1b1a24"/><circle cx="${ex + hr * .09}" cy="${ey - hr * .06}" r="${hr * .05}" fill="#fff"/>`;
  o += `<ellipse cx="${hx + hr * .8}" cy="${hy + hr * .3}" rx="${hr * .14}" ry="${hr * .09}" fill="#ff7d93" opacity=".55"/>`;
  if (!L.beak) o += `<path d="M${hx + hr * .3},${hy + hr * .4} q${hr * .1},${hr * .12} ${hr * .2},0" stroke="#3a2a2a" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  o += `<ellipse cx="${hx - hr * .45}" cy="${hy - hr * .5}" rx="${hr * .28}" ry="${hr * .16}" fill="#fff" opacity=".35" transform="rotate(-30 ${hx - hr * .45} ${hy - hr * .5})"/>`;
  const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
  const flip = opts.flip ? 'translate(120 0) scale(-1 1) ' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"${size} role="img" aria-label="${s.name}"><g transform="${flip}translate(60 108) scale(${sz}) translate(-60 -108)">${o}</g></svg>`;
}

export function svgDataUrl(svg: string): string {
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}
