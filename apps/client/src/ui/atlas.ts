/**
 * World Map drawer (M): a minimap of the current region (terrain, you, people, springs, waystones, exits)
 * and the atlas of every region with its level range and whether you have attuned its waystone.
 */
import { h } from '../dom';
import { store } from '../store';
import type { CharacterView, MapView } from '../api';

const ROLE_COLOR: Record<string, string> = { boss: '#ff5a5a', dungeon: '#ffb86a', evolution: '#c8a0ff', shop: '#ffd86a', smith: '#ffd86a' };

/** Colour for one map tile on the minimap. */
function tileColor(m: MapView, ch: string): string {
  if (m.zones[ch]) return { r: '#7c725a', v: '#8a3e22', z: '#4f7a8a', c: '#a8c8c0', u: '#5a4290', a: '#2a3a78', g: '#4f8a34', h: '#7a9c40', k: '#a8a060', p: '#3c8c9a', G: '#2a5232' }[ch] ?? '#6a9a4a';
  switch (ch) {
    case 'T': return { volcanic: '#2a1a16', highland: '#2a4a44', sanctum: '#3a2c66', coast: '#2f5a2a', meadow: '#1f4a22', tavern: '#3b2210' }[m.theme] ?? '#1f4a22';
    case 'w': case 'Y': return '#2f7fae';
    case 'a': case 'e': return '#2a3a78';
    case 'm': return '#ff5a1a';
    case ',': return m.theme === 'tavern' ? '#8f292e' : '#c8b48a';
    case '=': return '#8a5d38';
    case 'B': return '#a8503a';
    case '1': return '#d4823a';
    case '2': return '#c95432';
    case '3': return '#7c6ae6';
    case '4': return '#9ca4b0';
    case '5': return '#e0b84c';
    case '6': return '#f0d378';
    case '7': return '#d9483b';
    case 'H': return '#4fd0e0';
    case '*': return '#8ef7ff';
    case '$': return '#ffe45e';
    case '^': return '#ff8438';
    case 'O': return '#9fe8ff';
    case 'R': return '#9a9688';
    case 'd': case 'P': return '#d2bc84';
    default: return { volcanic: '#4e443e', highland: '#6a8272', sanctum: '#342c4c', coast: '#c8b48a', meadow: '#6a9a4a', tavern: '#754925' }[m.theme] ?? '#6a9a4a';
  }
}

function minimap(m: MapView, c: CharacterView): HTMLCanvasElement {
  const px = Math.max(4, Math.floor(440 / m.width));
  const cv = h('canvas', { class: 'atlas-map', width: m.width * px, height: m.height * px, 'aria-label': `Map of ${m.name}` }) as HTMLCanvasElement;
  const g = cv.getContext('2d')!;
  const chests: [number, number][] = [];
  const shrines: [number, number][] = [];
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
    const ch = m.tiles[y][x];
    if (ch === '$') chests.push([x, y]);
    else if (ch === '*') shrines.push([x, y]);
    g.fillStyle = tileColor(m, ch);
    g.fillRect(x * px, y * px, px, px);
  }
  const dot = (x: number, y: number, color: string, r = px * 0.75) => {
    g.fillStyle = color; g.strokeStyle = '#140d08'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x * px + px / 2, y * px + px / 2, r, 0, 7); g.fill(); g.stroke();
  };
  for (const [x, y] of chests) dot(x, y, '#ffe45e', px * 0.72);
  for (const [x, y] of shrines) dot(x, y, '#8ef7ff', px * 0.78);
  for (const n of m.npcs) dot(n.x, n.y, ROLE_COLOR[n.role] ?? '#8dff6a');
  for (const k of Object.keys(m.warps)) { const [x, y] = k.split(',').map(Number); dot(x, y, '#7ae8ff', px * 0.9); }
  // Area name labels across the 3x expanded map
  g.font = 'bold 10px Nunito, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const a of m.areas) {
    const cx = ((a.x0 + a.x1 + 1) / 2) * px;
    const cy = ((a.y0 + a.y1 + 1) / 2) * px;
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(18, 12, 8, 0.85)';
    g.strokeText(a.name, cx, cy);
    g.fillStyle = '#fff5dc';
    g.fillText(a.name, cx, cy);
  }
  dot(c.x, c.y, '#ffffff', px * 1.15);
  return cv;
}

export function atlasPanel(c: CharacterView): HTMLElement[] {
  const here = store.data.maps[c.mapId];
  const maps = Object.values(store.data.maps).filter((m) => m.id !== 'tavern_hall').sort((a, b) => (a.minLevel ?? 1) - (b.minLevel ?? 1));
  const key = (color: string, label: string) => h('li', {}, h('i', { style: `background:${color}` }), label);
  return [
    h('section', { class: 'sect' },
      h('h3', {}, here ? `${here.name} (${here.width}×${here.height}) · ${c.area}` : c.area),
      here ? minimap(here, c) : h('p', { class: 'muted' }, 'No map for this place.'),
      h('ul', { class: 'atlas-key' }, key('#ffffff', 'You'), key('#8dff6a', 'People'), key('#ffd86a', 'Shops'), key('#ffe45e', 'Chests'),
        key('#8ef7ff', 'Shrines'), key('#c8a0ff', 'Evolution'), key('#ffb86a', 'Dungeon'), key('#ff5a5a', 'Boss'), key('#7ae8ff', 'Exits'))),
    h('section', { class: 'sect' },
      h('h3', {}, 'Regions'),
      h('ul', { class: 'atlas-list' }, ...maps.map((m) => {
        const zones = Object.values(m.zones);
        const lo = Math.min(...zones.map((z) => z.minLevel)), hi = Math.max(...zones.map((z) => z.maxLevel));
        const attuned = !!c.flags[`ws_${m.id}`];
        const locked = (m.minLevel ?? 1) > c.level;
        return h('li', { class: `${m.id === c.mapId ? 'here' : ''}${locked ? ' locked' : ''}` },
          h('b', {}, m.name),
          h('small', {}, zones.length ? `Wild Lv ${lo}–${hi}` : '', m.minLevel && m.minLevel > 1 ? ` · Road opens at Lv ${m.minLevel}` : ''),
          m.desc ? h('p', {}, m.desc) : null,
          h('small', { class: 'muted' }, m.id === c.mapId ? 'You are here' : attuned ? 'Waystone attuned: you can travel here' : m.waystone ? 'Waystone not attuned yet' : ''));
      }))),
  ];
}
