import Phaser from 'phaser';
import type { Appearance } from '@wildbond/shared';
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
/** Draws a painted figure into a sprite texture: mirrored for left, lifted a little for the mid-step frame. */
function paintedFrame(scene: Phaser.Scene, key: string, im: HTMLImageElement, mirror: boolean, frame: number) {
  if (scene.textures.exists(key)) return;
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 240;
  const g = cv.getContext('2d')!;
  // soft ground shadow under the feet
  const sh = g.createRadialGradient(80, 229, 0, 80, 229, 34);
  sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.beginPath(); g.ellipse(80, 229, 34, 9, 0, 0, Math.PI * 2); g.fill();
  const lift = frame ? 4 : 0;
  if (mirror) { g.translate(160, 0); g.scale(-1, 1); }
  // mid-step: a slight lean and squash so walking reads without separate leg frames
  if (frame) { g.translate(80, 228); g.rotate((mirror ? -1 : 1) * 0.03); g.scale(1.02, 0.98); g.translate(-80, -228); }
  g.drawImage(im, 0, -lift);
  scene.textures.addCanvas(key, cv);
}
export const hasPaintedClass = (gear: string) => !!PEOPLE[`class-${gear}-front`];

/** Chibi frames `${prefix}-${dir}-${frame}` for all four directions (frame 0 standing, 1 stepping). */
export async function chibiTextures(scene: Phaser.Scene, prefix: string, look: ChibiLook, dirs: Facing[] = ['up', 'down', 'left', 'right'], frames = [0, 1], painted = true) {
  const front = painted && (PEOPLE[`hero-${look.hero}`] ?? PEOPLE[`class-${look.gear}-front`]);
  if (front) {
    const back = look.hero && PEOPLE[`hero-${look.hero}`] ? PEOPLE[`hero-${look.hero}-back`] : PEOPLE[`class-${look.gear}-back`];
    const [fi, bi] = await Promise.all([loadImg(front), back ? loadImg(back) : Promise.resolve(null)]);
    if (fi) {
      for (const d of dirs) for (const f of frames) {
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
