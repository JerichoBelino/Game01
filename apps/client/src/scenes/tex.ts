import Phaser from 'phaser';
import type { Appearance } from '@wildbond/shared';
import { creatureSvg, svgDataUrl } from '../art/creatureArt';
import { NPC_LOOKS, paintPerson, playerLook } from '../art/tiles';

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
