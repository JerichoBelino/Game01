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
    case 'T': return { volcanic: '#2a1a16', highland: '#2a4a44', sanctum: '#3a2c66', coast: '#2f5a2a', meadow: '#1f4a22' }[m.theme] ?? '#1f4a22';
    case 'w': case 'Y': return '#2f7fae';
    case 'a': case 'e': return '#2a3a78';
    case 'm': return '#ff5a1a';
    case ',': return '#c8b48a';
    case '=': return '#8a5d38';
    case 'B': return '#a8503a';
    case 'H': return '#4fd0e0';
    case 'O': return '#9fe8ff';
    case 'R': return '#9a9688';
    case 'd': case 'P': return '#d2bc84';
    default: return { volcanic: '#4e443e', highland: '#6a8272', sanctum: '#342c4c', coast: '#c8b48a', meadow: '#6a9a4a' }[m.theme] ?? '#6a9a4a';
  }
}

function minimap(m: MapView, c: CharacterView): HTMLCanvasElement {
  const px = Math.max(4, Math.floor(440 / m.width));
  const cv = h('canvas', { class: 'atlas-map', width: m.width * px, height: m.height * px, 'aria-label': `Map of ${m.name}` }) as HTMLCanvasElement;
  const g = cv.getContext('2d')!;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
    g.fillStyle = tileColor(m, m.tiles[y][x]);
    g.fillRect(x * px, y * px, px, px);
  }
  const dot = (x: number, y: number, color: string, r = px * 0.75) => {
    g.fillStyle = color; g.strokeStyle = '#140d08'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x * px + px / 2, y * px + px / 2, r, 0, 7); g.fill(); g.stroke();
  };
  for (const n of m.npcs) dot(n.x, n.y, ROLE_COLOR[n.role] ?? '#8dff6a');
  for (const k of Object.keys(m.warps)) { const [x, y] = k.split(',').map(Number); dot(x, y, '#7ae8ff', px * 0.9); }
  dot(c.x, c.y, '#ffffff', px * 1.1);
  return cv;
}

export function atlasPanel(c: CharacterView): HTMLElement[] {
  const here = store.data.maps[c.mapId];
  const maps = Object.values(store.data.maps).sort((a, b) => (a.minLevel ?? 1) - (b.minLevel ?? 1));
  const key = (color: string, label: string) => h('li', {}, h('i', { style: `background:${color}` }), label);
  return [
    h('section', { class: 'sect' },
      h('h3', {}, here ? `${here.name} · ${c.area}` : c.area),
      here ? minimap(here, c) : h('p', { class: 'muted' }, 'No map for this place.'),
      h('ul', { class: 'atlas-key' }, key('#ffffff', 'You'), key('#8dff6a', 'People'), key('#ffd86a', 'Shops'), key('#c8a0ff', 'Evolution'),
        key('#ffb86a', 'Dungeon'), key('#ff5a5a', 'Boss'), key('#7ae8ff', 'Exits'), key('#4fd0e0', 'Spring'))),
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
