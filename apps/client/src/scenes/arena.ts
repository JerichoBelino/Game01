import Phaser from 'phaser';

/** Isometric battle arena: grid maths plus a code-drawn stage (Sunmeadow courtyard or Dusk Thicket ruin). */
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
  const tw = Math.max(40, Math.min((W * 0.94 * 2) / (L + D), (usable * 0.78) / ((L + D) / 4 + 0.35)));
  const th = tw / 2;
  const platformH = ((L + D) * th) / 2;
  const ox = W / 2 - ((L - D) * tw) / 4;
  // leave room for the back wall; when width-limited, centre the platform in the spare height
  const oy = top + Math.max(th * 3.6, (usable - platformH - th) * 0.62);
  return { L, D, tw, th, ox, oy, at: (gx, gy) => ({ x: ox + ((gx - gy) * tw) / 2, y: oy + ((gx + gy) * th) / 2 }) };
}

export type ArenaTheme = 'meadow' | 'thicket' | 'coast';
type Theme = ArenaTheme;
const PAL: Record<Theme, { sky: number[]; hill: number; hill2: number; ground?: number; wall: number; wallDark: number; wallTop: number; arch: number; roof: number; pillar: number; pillarDark: number; floor: number[]; grout: number; rim: number; rimDark: number; side: number; sideDark: number; banner: number[]; trim: number }> = {
  coast: {
    sky: [0x7cc8f0, 0xdff3fb], hill: 0x2f8fc4, hill2: 0x4aa8d8, ground: 0xe6d199, wall: 0xf2ece0, wallDark: 0xcfc6b2, wallTop: 0xffffff, arch: 0x2a4a64,
    roof: 0x2f6fb0, pillar: 0xf6f1e6, pillarDark: 0xc9bfa8, floor: [0xe3d3a6, 0xd8c795, 0xeadcb4, 0xcdbb86], grout: 0xa8956a,
    rim: 0xd9c48a, rimDark: 0xb39a5c, side: 0x8a6a3c, sideDark: 0x6a5030, banner: [0x2f6fb0, 0xe8a23a, 0x3fa0a0], trim: 0xf2c25c,
  },
  meadow: {
    sky: [0x8fd0f2, 0xe8f4d4], hill: 0x8cc26a, hill2: 0x74ad57, wall: 0xd9b87a, wallDark: 0xb08a4f, wallTop: 0xead2a0, arch: 0x4a3020,
    roof: 0xb8452e, pillar: 0xe6cf9c, pillarDark: 0xb99860, floor: [0xbfb091, 0xb2a382, 0xc9bc9e, 0xa99a78], grout: 0x857860,
    rim: 0xd6ad55, rimDark: 0xa7792c, side: 0x7a5a36, sideDark: 0x5c4026, banner: [0xb8452e, 0x2f84d4, 0x3f9c3c], trim: 0xe2b85c,
  },
  thicket: {
    sky: [0x14202e, 0x2c4a3a], hill: 0x1f3b2a, hill2: 0x183022, wall: 0x6f7a68, wallDark: 0x4d564a, wallTop: 0x8a9682, arch: 0x121a15,
    roof: 0x3f2f5a, pillar: 0x808c78, pillarDark: 0x586252, floor: [0x6c7062, 0x62665a, 0x767b6b, 0x595d50], grout: 0x43473d,
    rim: 0x3f7a4b, rimDark: 0x2a5536, side: 0x3a3226, sideDark: 0x28221a, banner: [0x6a4aa0, 0x2f6a5a, 0x8a3a5a], trim: 0x9a7ad0,
  },
};

const P = (o: { x: number; y: number }, dy = 0) => new Phaser.Math.Vector2(o.x, o.y + dy);

export function drawArena(g: Phaser.GameObjects.Graphics, iso: Iso, W: number, H: number, theme: Theme) {
  const c = PAL[theme];
  const { L, D, th, tw } = iso;
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.clear();

  // sky and far hills
  g.fillGradientStyle(c.sky[0], c.sky[0], c.sky[1], c.sky[1], 1).fillRect(0, 0, W, H);
  const horizon = iso.at(0, 0).y - th * 2.6;
  g.fillStyle(c.hill2, 1);
  for (let i = -1; i < 8; i++) g.fillEllipse(i * W / 6 + 40, horizon + 30, W / 4, 120);
  g.fillStyle(c.hill, 1);
  for (let i = -1; i < 9; i++) g.fillEllipse(i * W / 7, horizon + 70, W / 5, 110);
  if (theme === 'coast') {
    // open sea at the horizon: wave dashes, then a sandy foreground
    g.fillStyle(0xffffff, 0.55);
    for (let i = 0; i < 40; i++) g.fillRect(rnd() * W, horizon + 20 + rnd() * 70, 10 + rnd() * 16, 2);
    g.fillStyle(c.ground!, 1).fillRect(0, horizon + 92, W, H);
    g.fillStyle(0xfff7e0, 0.8).fillRect(0, horizon + 90, W, 3);
  } else g.fillRect(0, horizon + 70, W, H);
  if (theme === 'thicket') {
    // dark tree crowns behind the ruin, and fireflies
    for (let i = 0; i < 14; i++) {
      const x = (i / 13) * W, y = horizon + 20 + rnd() * 30, r = 40 + rnd() * 40;
      g.fillStyle(0x10261a, 1).fillCircle(x, y, r);
      g.fillStyle(0x183a26, 1).fillCircle(x - r * 0.25, y - r * 0.25, r * 0.6);
    }
    g.fillStyle(0xd9f27a, 0.8);
    for (let i = 0; i < 26; i++) g.fillCircle(rnd() * W, rnd() * (horizon + 60), 1.5 + rnd() * 1.5);
  }

  // back walls along the two far edges
  const m = 0.7;
  const wallH = th * 3.1;
  const backR = [iso.at(-m, -m), iso.at(L + m, -m)];
  g.fillStyle(c.wall, 1).fillPoints([P(backR[0]), P(backR[1]), P(backR[1], -wallH), P(backR[0], -wallH)], true);
  g.fillStyle(c.wallTop, 1).fillPoints([P(backR[0], -wallH), P(backR[1], -wallH), P(backR[1], -wallH - th * 0.35), P(backR[0], -wallH - th * 0.35)], true);
  // arches with banners between them
  for (let k = 0; k < L; k += 2) {
    const b1 = iso.at(k + 0.25, -m), b2 = iso.at(k + 1.35, -m), archH = wallH * 0.62;
    g.fillStyle(c.arch, 1).fillPoints([P(b1), P(b2), P(b2, -archH), P(b1, -archH)], true);
    g.fillEllipse((b1.x + b2.x) / 2, (b1.y + b2.y) / 2 - archH, Math.hypot(b2.x - b1.x, b2.y - b1.y), th * 1.1);
    const s1 = iso.at(k + 1.6, -m), s2 = iso.at(k + 1.95, -m);
    g.fillStyle(c.banner[(k / 2) % 3], 1).fillPoints([P(s1, -wallH), P(s2, -wallH), P(s2, -wallH * 0.38), P({ x: (s1.x + s2.x) / 2, y: (s1.y + s2.y) / 2 }, -wallH * 0.3), P(s1, -wallH * 0.38)], true);
    g.fillStyle(c.trim, 1).fillCircle((s1.x + s2.x) / 2, (s1.y + s2.y) / 2 - wallH * 0.7, tw * 0.05);
  }
  // left parapet (lower, so the team in front stays visible)
  const backL = [iso.at(-m, -m), iso.at(-m, D + m)];
  const lowH = th * 1.1;
  g.fillStyle(c.wallDark, 1).fillPoints([P(backL[0]), P(backL[1]), P(backL[1], -lowH), P(backL[0], -lowH)], true);
  g.fillStyle(c.wallTop, 1).fillPoints([P(backL[0], -lowH), P(backL[1], -lowH), P(backL[1], -lowH - th * 0.3), P(backL[0], -lowH - th * 0.3)], true);
  // pillars and corner tower
  const pillar = (o: { x: number; y: number }, h: number, w: number) => {
    g.fillStyle(c.pillarDark, 1).fillRect(o.x, o.y - h, w / 2, h);
    g.fillStyle(c.pillar, 1).fillRect(o.x - w / 2, o.y - h, w / 2, h);
    g.fillStyle(c.wallTop, 1).fillEllipse(o.x, o.y - h, w * 1.35, w * 0.55);
  };
  for (const k of [L / 2, L + m]) pillar(iso.at(k, -m), wallH * 1.25, tw * 0.32);
  pillar(iso.at(-m, D + m), lowH * 1.6, tw * 0.28);
  const corner = iso.at(-m, -m);
  pillar(corner, wallH * 1.5, tw * 0.75);
  g.fillStyle(c.roof, 1).fillTriangle(corner.x - tw * 0.48, corner.y - wallH * 1.5, corner.x + tw * 0.48, corner.y - wallH * 1.5, corner.x, corner.y - wallH * 1.5 - th * 1.8);

  // raised slab: rim band, two visible sides, then the flagstone floor
  const r = 0.38;
  const t = th * 0.9;
  const e = [iso.at(-r, -r), iso.at(L + r, -r), iso.at(L + r, D + r), iso.at(-r, D + r)];
  g.fillStyle(c.sideDark, 1).fillPoints([P(e[3]), P(e[2]), P(e[2], t), P(e[3], t)], true);
  g.fillStyle(c.side, 1).fillPoints([P(e[2]), P(e[1]), P(e[1], t), P(e[2], t)], true);
  g.fillStyle(c.rim, 1).fillPoints(e.map((o) => P(o)), true);
  for (let gx = 0; gx < L; gx++) {
    for (let gy = 0; gy < D; gy++) {
      const pts = [iso.at(gx, gy), iso.at(gx + 1, gy), iso.at(gx + 1, gy + 1), iso.at(gx, gy + 1)].map((o) => P(o));
      g.fillStyle(c.floor[Math.floor(rnd() * c.floor.length)], 1).fillPoints(pts, true);
      g.lineStyle(1, c.grout, 0.7).strokePoints(pts, true);
      if (rnd() < 0.25) {
        const mid = iso.at(gx + 0.3 + rnd() * 0.4, gy + 0.3 + rnd() * 0.4);
        g.lineStyle(1, c.grout, 0.5).lineBetween(mid.x - tw * 0.12, mid.y, mid.x + tw * 0.05, mid.y + th * 0.1);
      }
    }
  }
  // grass / straw tufts around the rim
  const tuft = (x: number, y: number) => {
    const s = tw * (0.08 + rnd() * 0.06);
    g.fillStyle(rnd() < 0.5 ? c.rimDark : c.rim, 1);
    g.fillTriangle(x - s, y, x + s, y, x + (rnd() - 0.5) * s, y - s * 2.4);
  };
  for (let i = 0; i <= 40; i++) {
    const k = i / 40;
    for (const [a, b] of [[e[0], e[1]], [e[1], e[2]], [e[2], e[3]], [e[3], e[0]]]) tuft(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 2);
  }
  // soft vignette at the screen edges
  g.fillStyle(0x000000, theme === 'thicket' ? 0.3 : 0.12).fillRect(0, 0, W, 26);
}
