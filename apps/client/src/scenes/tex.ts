import Phaser from 'phaser';
import type { Appearance } from '@wildbond/shared';
import { CYCLE, strideFrame, strideLift } from './stride';
import { creatureSvg, svgDataUrl } from '../art/creatureArt';
import { NPC_LOOKS, paintPerson, playerLook } from '../art/tiles';
import { chibiSvg, NPC_CHIBI, type ChibiLook, type Facing } from '../art/chibi';

/** Rasterises code-drawn SVG into a Phaser texture (once per key). */
export function svgTexture(scene: Phaser.Scene, key: string, markup: string): Promise<void> {
  if (scene.textures.exists(key)) return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (!scene.textures.exists(key)) scene.textures.addImage(key, img);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = svgDataUrl(markup);
  });
}

/** Creature texture; `flip` faces it left (enemies). Art can be swapped for a PNG later via the same key. */
export async function creatureTexture(scene: Phaser.Scene, speciesId: string, flip: boolean, size = 192) {
  const key = `cr-${speciesId}-${flip ? 'l' : 'r'}`;
  await svgTexture(scene, key, creatureSvg(speciesId, { flip, size }));
  return key;
}

type Dir = 'up' | 'down' | 'left' | 'right';
export function personTexture(scene: Phaser.Scene, key: string, dir: Dir, look: Parameters<typeof paintPerson>[3], size = 48) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  paintPerson(cv.getContext('2d')!, size, dir, look);
  scene.textures.addCanvas(key, cv);
  return key;
}

export function playerTextures(scene: Phaser.Scene, a: Appearance, size = 48, prefix = 'pl') {
  for (const d of ['up', 'down', 'left', 'right'] as Dir[]) personTexture(scene, `${prefix}-${d}`, d, playerLook(a), size);
}

export function npcTexture(scene: Phaser.Scene, ch: string, dir: Dir = 'down', size = 48) {
  const key = `npc-${ch}-${dir}-${size}`;
  if (!scene.textures.exists(key)) personTexture(scene, key, dir, NPC_LOOKS[ch] ?? NPC_LOOKS.N, size);
  return key;
}

/**
 * Painted people (AI-painted, cut out to the 160×240 sprite frame, feet at y=228), by file name:
 * an NPC map letter (`N.webp`) or a player class view (`class-vanguard-front.webp`, `class-vanguard-back.webp`).
 * Painted figures face right; left is mirrored. Anyone without a painting keeps the drawn figure.
 */
const PEOPLE: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../art/people/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]),
);
const loaded = new Map<string, Promise<HTMLImageElement | null>>();
function loadImg(url: string) {
  if (!loaded.has(url)) loaded.set(url, new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }));
  return loaded.get(url)!;
}
/**
 * Draws a painted figure into a sprite texture, mirrored for left. Frame 0 stands; `w1..w8` walk and
 * `r1..r8` run (see stride.ts). Frame 1 is kept as an alias of a mid-stride walk frame.
 */
function paintedFrame(scene: Phaser.Scene, key: string, im: HTMLImageElement, mirror: boolean, frame: number | string) {
  if (scene.textures.exists(key)) return;
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 240;
  const g = cv.getContext('2d')!;
  const f = frame === 1 ? 'w5' : frame;
  // soft ground shadow under the feet: shrinks and softens slightly as the body lifts mid-stride
  const lift = typeof f === 'string' ? strideLift(Number(f.slice(1)), f[0] === 'r') : 0;
  const rx = 34 * (1 - lift * 0.16);
  const ry = 9 * (1 - lift * 0.14);
  const alpha = 0.45 * (1 - lift * 0.22);
  const sh = g.createRadialGradient(80, 229, 0, 80, 229, rx);
  sh.addColorStop(0, `rgba(0,0,0,${alpha.toFixed(3)})`); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.beginPath(); g.ellipse(80, 229, rx, ry, 0, 0, Math.PI * 2); g.fill();
  if (mirror) { g.translate(160, 0); g.scale(-1, 1); }
  if (typeof f === 'string') g.drawImage(strideFrame(im, Number(f.slice(1)), f[0] === 'r'), 0, 0);
  else g.drawImage(im, 0, 0);
  scene.textures.addCanvas(key, cv);
}
const WALK_FRAMES = Array.from({ length: CYCLE }, (_, i) => [`w${i + 1}`, `r${i + 1}`]).flat();

/**
 * Texture key for a figure part-way through its stride. `phase` counts footfalls (one per tile, so
 * 0.5 = halfway across a tile). Painted figures use the walk/run cycle; drawn ones alternate 0 and 1.
 */
export function strideKey(scene: Phaser.Scene, prefix: string, dir: string, phase: number, run = false) {
  const i = Math.floor((((phase / 2) % 1) + 1) % 1 * CYCLE) + 1;
  const k = `${prefix}-${dir}-${run ? 'r' : 'w'}${i}`;
  if (scene.textures.exists(k)) return k;
  const p = ((phase % 1) + 1) % 1;
  return `${prefix}-${dir}-${p > 0.15 && p < 0.75 ? 1 : 0}`;
}
/** True when the frame at this phase is a footfall (for dust). */
export function isFootfall(prev: number, next: number) {
  // footfalls land at phases 0.5, 1.5, 2.5 … (legs fully apart, half-way across each tile)
  return Math.floor(prev - 0.5) !== Math.floor(next - 0.5);
}
export const hasPaintedClass = (gear: string) => !!PEOPLE[`class-${gear}-front`];

/** Chibi frames `${prefix}-${dir}-${frame}` for all four directions (frame 0 standing, 1 stepping). */
export async function chibiTextures(scene: Phaser.Scene, prefix: string, look: ChibiLook, dirs: Facing[] = ['up', 'down', 'left', 'right'], frames = [0, 1], painted = true) {
  const front = painted && (PEOPLE[`hero-${look.hero}`] ?? PEOPLE[`class-${look.gear}-front`]);
  if (front) {
    const back = look.hero && PEOPLE[`hero-${look.hero}`] ? PEOPLE[`hero-${look.hero}-back`] : PEOPLE[`class-${look.gear}-back`];
    const [fi, bi] = await Promise.all([loadImg(front), back ? loadImg(back) : Promise.resolve(null)]);
    if (fi) {
      // a moving figure also gets the full walk and run cycles
      const all: (number | string)[] = frames.includes(1) ? [...frames, ...WALK_FRAMES] : frames;
      for (const d of dirs) for (const f of all) {
        const im = d === 'up' && bi ? bi : fi;
        paintedFrame(scene, `${prefix}-${d}-${f}`, im, d === 'left', f);
      }
      return;
    }
  }
  const jobs: Promise<void>[] = [];
  for (const d of dirs) for (const f of frames) jobs.push(svgTexture(scene, `${prefix}-${d}-${f}`, chibiSvg(look, d, f, 2)));
  await Promise.all(jobs);
}

/** One frame for an NPC by map letter: the painting if there is one, else the drawn figure. */
export async function npcChibi(scene: Phaser.Scene, ch: string, dir: Facing = 'down') {
  const url = PEOPLE[ch];
  if (url) {
    const im = await loadImg(url);
    if (im) { paintedFrame(scene, `npcp-${ch}`, im, false, 0); return `npcp-${ch}`; }
  }
  const look = NPC_CHIBI[ch] ?? NPC_CHIBI.N;
  await chibiTextures(scene, `npc-${ch}`, look, [dir], [0], false);
  return `npc-${ch}-${dir}-0`;
}

/** Display scale for 2x-rasterised chibis: 160×240 texture → 64×96 on the map. */
export const CHIBI_SCALE = 0.4;
/** feet sit at y=114 of the 120-unit viewBox */
export const CHIBI_ORIGIN_Y = 114 / 120;
