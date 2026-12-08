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

/** Chibi frames `${prefix}-${dir}-${frame}` for all four directions (frame 0 standing, 1 stepping). */
export async function chibiTextures(scene: Phaser.Scene, prefix: string, look: ChibiLook, dirs: Facing[] = ['up', 'down', 'left', 'right'], frames = [0, 1]) {
  const jobs: Promise<void>[] = [];
  for (const d of dirs) for (const f of frames) jobs.push(svgTexture(scene, `${prefix}-${d}-${f}`, chibiSvg(look, d, f, 2)));
  await Promise.all(jobs);
}

/** One chibi frame for an NPC by map letter. */
export async function npcChibi(scene: Phaser.Scene, ch: string, dir: Facing = 'down') {
  const look = NPC_CHIBI[ch] ?? NPC_CHIBI.N;
  await chibiTextures(scene, `npc-${ch}`, look, [dir], [0]);
  return `npc-${ch}-${dir}-0`;
}

/** Display scale for 2x-rasterised chibis: 160×240 texture → 64×96 on the map. */
export const CHIBI_SCALE = 0.4;
/** feet sit at y=114 of the 120-unit viewBox */
export const CHIBI_ORIGIN_Y = 114 / 120;
