/**
 * Top-right live isometric minimap HUD widget: renders a zoomed miniature of the painted isometric
 * ground centered smoothly on your hero, with NPC/quest/warp pins and a pulsing player marker.
 * Clicking it opens the full World Map drawer (M).
 */
import type { MapView } from '../api';
import type { IsoWorld } from '../art/isoWorld';
import { h } from '../dom';
import { store } from '../store';

const ROLE_COLOR: Record<string, string> = {
  boss: '#ff5a5a',
  dungeon: '#ffb86a',
  evolution: '#c8a0ff',
  shop: '#ffd86a',
  smith: '#ffd86a',
};

const W = 176;
const H = 114;

export class MiniMap {
  el: HTMLElement;
  private cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private lbl: HTMLElement;
  private iso: IsoWorld | null = null;
  private map: MapView | null = null;
  private hx = 0;
  private hy = 0;
  private lastDraw = 0;

  constructor(stage: HTMLElement, onOpenMap: () => void) {
    this.cv = h('canvas', { width: W, height: H, 'aria-hidden': 'true' }) as HTMLCanvasElement;
    this.g = this.cv.getContext('2d')!;
    this.lbl = h('span', { class: 'mm-lbl' }, 'Map');
    this.el = h('button', { class: 'minimap frame', type: 'button', title: 'Open World Map (M)', 'aria-label': 'Open World Map', onclick: onOpenMap },
      this.cv,
      h('div', { class: 'mm-foot' }, this.lbl, h('kbd', {}, 'M')),
    );
    stage.append(this.el);
  }

  setMap(iso: IsoWorld, map: MapView) {
    this.iso = iso;
    this.map = map;
    const c = store.char;
    this.lbl.textContent = c?.area || map.name;
    if (c) {
      const p = iso.center(c.x, c.y);
      this.hx = p.x;
      this.hy = p.y;
    }
    this.draw(true);
  }

  setArea(name: string) {
    if (this.lbl.textContent !== name) this.lbl.textContent = name;
  }

  setHero(wx: number, wy: number) {
    this.hx = wx;
    this.hy = wy;
    this.draw(false);
  }

  private draw(force: boolean) {
    if (!this.iso || !this.map) return;
    const now = performance.now();
    // 20 fps is silky smooth for a minimap and uses almost zero CPU
    if (!force && now - this.lastDraw < 50) return;
    this.lastDraw = now;

    const g = this.g;
    const iso = this.iso;
    const m = this.map;
    const zoom = 0.22; // world pixels -> minimap pixels
    const viewW = W / zoom;
    const viewH = H / zoom;
    const sx = Math.max(0, Math.min(iso.width - viewW, this.hx - viewW / 2));
    const sy = Math.max(0, Math.min(iso.height - viewH, this.hy - viewH / 2));

    // ocean/sky backdrop matching region theme
    g.fillStyle = { coast: '#2a6f98', volcanic: '#281410', highland: '#4a6a7c', sanctum: '#140c2a', meadow: '#244456', tavern: '#1c1008' }[m.theme] ?? '#244456';
    g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = true;
    g.drawImage(iso.ground, sx, sy, viewW, viewH, 0, 0, W, H);

    const toMini = (wx: number, wy: number) => ({ x: (wx - sx) * zoom, y: (wy - sy) * zoom });
    const pin = (wx: number, wy: number, color: string, r: number) => {
      const p = toMini(wx, wy);
      if (p.x < -6 || p.x > W + 6 || p.y < -6 || p.y > H + 6) return;
      g.fillStyle = color;
      g.strokeStyle = '#140b05';
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill(); g.stroke();
    };

    // cottages as warm terracotta roof dots so landmarks pop at a glance
    for (const hs of iso.houses) {
      const c = iso.center(hs.x + hs.w * 0.5, hs.y + hs.h * 0.5);
      const p = toMini(c.x, c.y);
      if (p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) continue;
      g.fillStyle = '#b44c2c';
      g.strokeStyle = '#3a1608';
      g.lineWidth = 1;
      g.beginPath(); g.roundRect(p.x - 5, p.y - 4, 10, 7, 2); g.fill(); g.stroke();
    }
    // exits & NPCs
    for (const k of Object.keys(m.warps)) {
      const [x, y] = k.split(',').map(Number);
      const c = iso.center(x, y);
      pin(c.x, c.y, '#7ae8ff', 3.4);
    }
    for (const n of m.npcs) {
      const c = iso.center(n.x, n.y);
      pin(c.x, c.y, ROLE_COLOR[n.role] ?? '#8dff6a', 3);
    }

    // pulsing hero marker
    const hp = toMini(this.hx, this.hy);
    const pulse = 0.5 + 0.5 * Math.sin(now / 260);
    g.fillStyle = `rgba(120, 232, 255, ${(0.28 + 0.25 * pulse).toFixed(2)})`;
    g.beginPath(); g.arc(hp.x, hp.y, 6.5 + pulse * 2.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#1a0e06';
    g.lineWidth = 1.8;
    g.beginPath(); g.arc(hp.x, hp.y, 4, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}
