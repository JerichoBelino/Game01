import Phaser from 'phaser';

/** Code-made particle textures and elemental skill effects for battles. */
export function ensureFxTextures(scene: Phaser.Scene) {
  const tx = scene.textures;
  if (!tx.exists('fx-soft')) {
    const c = tx.createCanvas('fx-soft', 64, 64)!;
    const g = c.getContext();
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    c.refresh();
  }
  const shape = (key: string, draw: (g: Phaser.GameObjects.Graphics) => void, w: number, h: number) => {
    if (tx.exists(key)) return;
    const g = scene.make.graphics({}, false);
    g.fillStyle(0xffffff, 1);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  shape('fx-spark', (g) => {
    g.fillPoints([new Phaser.Math.Vector2(16, 0), new Phaser.Math.Vector2(19, 13), new Phaser.Math.Vector2(32, 16), new Phaser.Math.Vector2(19, 19),
      new Phaser.Math.Vector2(16, 32), new Phaser.Math.Vector2(13, 19), new Phaser.Math.Vector2(0, 16), new Phaser.Math.Vector2(13, 13)], true);
  }, 32, 32);
  shape('fx-leaf', (g) => { g.fillEllipse(10, 6, 20, 10); }, 20, 12);
  shape('fx-shard', (g) => { g.fillTriangle(0, 18, 9, 0, 16, 14); }, 16, 18);
}

const DEPTH = 5000;
const later = (ms: number, f: () => void) => setTimeout(f, ms);

function burst(scene: Phaser.Scene, x: number, y: number, tex: string, n: number, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, life = 700) {
  const em = scene.add.particles(x, y, tex, { emitting: false, lifespan: life, ...cfg }).setDepth(DEPTH);
  em.explode(n);
  later(life + 200, () => em.destroy());
}

function flash(scene: Phaser.Scene, x: number, y: number, color: number, size: number, ms = 320) {
  const img = scene.add.image(x, y, 'fx-soft').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH).setScale(size / 64 * 0.4).setAlpha(0.95);
  scene.tweens.add({ targets: img, scale: size / 64 * 1.9, alpha: 0, duration: ms, ease: 'Cubic.easeOut' });
  later(ms + 60, () => img.destroy());
}

function ring(scene: Phaser.Scene, x: number, y: number, color: number, size: number, ms = 450) {
  const e = scene.add.ellipse(x, y, size * 0.4, size * 0.16).setStrokeStyle(4, color, 1).setDepth(DEPTH);
  scene.tweens.add({ targets: e, scaleX: 3, scaleY: 3, alpha: 0, duration: ms, ease: 'Cubic.easeOut' });
  later(ms + 60, () => e.destroy());
}

function bolt(scene: Phaser.Scene, x: number, y: number, size: number) {
  const g = scene.add.graphics().setDepth(DEPTH).setBlendMode(Phaser.BlendModes.ADD);
  const pts: Phaser.Math.Vector2[] = [];
  const x0 = x + Phaser.Math.Between(-40, 40), y0 = Math.max(0, y - size * 3.2);
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    pts.push(new Phaser.Math.Vector2(x0 + (x - x0) * k + (i && i < 8 ? Phaser.Math.Between(-18, 18) : 0), y0 + (y - y0) * k));
  }
  g.lineStyle(9, 0x7ab8ff, 0.5).strokePoints(pts);
  g.lineStyle(4, 0xffffff, 1).strokePoints(pts);
  g.lineStyle(2, 0xfff27a, 1).strokePoints(pts);
  scene.tweens.add({ targets: g, alpha: 0, duration: 260, delay: 90 });
  later(400, () => g.destroy());
}

function slash(scene: Phaser.Scene, x: number, y: number, size: number, color: number) {
  const g = scene.add.graphics().setDepth(DEPTH).setBlendMode(Phaser.BlendModes.ADD);
  for (const dir of [1, -1]) {
    const c = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(x - size * 0.45 * dir, y - size * 0.45), new Phaser.Math.Vector2(x + size * 0.1 * dir, y - size * 0.2), new Phaser.Math.Vector2(x + size * 0.4 * dir, y + size * 0.3));
    g.lineStyle(7, color, 0.45);
    c.draw(g, 24);
    g.lineStyle(3, 0xffffff, 1);
    c.draw(g, 24);
  }
  scene.tweens.add({ targets: g, alpha: 0, duration: 300, delay: 60 });
  later(420, () => g.destroy());
}

function rays(scene: Phaser.Scene, x: number, y: number, size: number, color: number) {
  const g = scene.add.graphics({ x, y }).setDepth(DEPTH).setBlendMode(Phaser.BlendModes.ADD);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.lineStyle(i % 2 ? 3 : 6, color, 0.9).lineBetween(Math.cos(a) * size * 0.1, Math.sin(a) * size * 0.1, Math.cos(a) * size * 0.55, Math.sin(a) * size * 0.55);
  }
  g.setScale(0.3);
  scene.tweens.add({ targets: g, scale: 1.3, angle: 30, alpha: 0, duration: 520, ease: 'Cubic.easeOut' });
  later(600, () => g.destroy());
}

function swirl(scene: Phaser.Scene, x: number, y: number, size: number) {
  const g = scene.add.graphics({ x, y }).setDepth(DEPTH);
  for (let i = 0; i < 3; i++) {
    g.lineStyle(4 - i, 0xbff5e6, 0.9 - i * 0.2);
    g.beginPath();
    g.arc(0, 0, size * (0.2 + i * 0.12), i, i + 4.2);
    g.strokePath();
  }
  g.setScale(0.4, 0.25);
  scene.tweens.add({ targets: g, scaleX: 1.4, scaleY: 0.9, angle: 540, alpha: 0, duration: 600, ease: 'Sine.easeOut' });
  later(700, () => g.destroy());
}

/** Impact effect on a target for a skill of this element. `size` is the target's sprite size. */
export function impactFx(scene: Phaser.Scene, element: string, x: number, y: number, size: number) {
  const s = Math.max(60, size);
  switch (element) {
    case 'fire':
      flash(scene, x, y, 0xff8a2a, s * 1.2);
      burst(scene, x, y, 'fx-soft', 34, { speed: { min: 60, max: s * 2.2 }, scale: { start: s / 64 * 0.75, end: 0.05 }, alpha: { start: 1, end: 0 }, tint: [0xfff0a0, 0xffb02e, 0xff6a1a, 0xd8341a], blendMode: 'ADD' }, 650);
      burst(scene, x, y, 'fx-soft', 14, { speedY: { min: -s * 1.6, max: -s * 0.6 }, speedX: { min: -40, max: 40 }, scale: { start: 0.25, end: 0 }, tint: 0xffd23f, blendMode: 'ADD' }, 900);
      break;
    case 'water':
      ring(scene, x, y + s * 0.3, 0x9fe6ff, s);
      burst(scene, x, y, 'fx-soft', 30, { speed: { min: 90, max: s * 2.4 }, angle: { min: -165, max: -15 }, gravityY: 620, scale: { start: s / 64 * 0.35, end: 0.05 }, tint: [0xd8f4ff, 0x4aa3ff, 0x2f6fd4], blendMode: 'ADD' }, 750);
      break;
    case 'nature':
      burst(scene, x, y, 'fx-leaf', 22, { speed: { min: 60, max: s * 1.8 }, rotate: { min: 0, max: 360 }, gravityY: 140, scale: { start: 1.1, end: 0.5 }, alpha: { start: 1, end: 0 }, tint: [0x7fd65a, 0x3f9c3c, 0xc8f07a] }, 900);
      flash(scene, x, y, 0x8fe06a, s * 0.8);
      break;
    case 'lightning':
      bolt(scene, x, y, s);
      flash(scene, x, y, 0xfff6a0, s * 1.1, 220);
      burst(scene, x, y, 'fx-spark', 16, { speed: { min: 120, max: s * 2.6 }, scale: { start: 0.7, end: 0 }, tint: [0xffffff, 0xfff27a, 0x7ab8ff], blendMode: 'ADD' }, 450);
      break;
    case 'earth':
      burst(scene, x, y + s * 0.2, 'fx-shard', 18, { speed: { min: 140, max: s * 3 }, angle: { min: -160, max: -20 }, gravityY: 900, rotate: { min: 0, max: 360 }, scale: { start: 1.4, end: 0.8 }, tint: [0x8a6a3c, 0xb08a4f, 0x5c4026] }, 750);
      burst(scene, x, y + s * 0.3, 'fx-soft', 12, { speed: { min: 20, max: 90 }, scale: { start: s / 64 * 0.6, end: s / 64 * 1.1 }, alpha: { start: 0.5, end: 0 }, tint: 0xc9a46a }, 800);
      break;
    case 'wind':
      swirl(scene, x, y, s);
      burst(scene, x, y, 'fx-soft', 16, { speed: { min: 80, max: s * 2 }, scale: { start: 0.35, end: 0 }, tint: [0xffffff, 0xbff5e6], blendMode: 'ADD' }, 550);
      break;
    case 'light':
      rays(scene, x, y, s, 0xfff2a8);
      flash(scene, x, y, 0xfff6c8, s * 1.3);
      burst(scene, x, y, 'fx-spark', 18, { speed: { min: 60, max: s * 2 }, scale: { start: 0.8, end: 0 }, tint: [0xffffff, 0xffe27a], blendMode: 'ADD' }, 700);
      break;
    case 'dark':
      burst(scene, x, y, 'fx-soft', 24, { speed: { min: 20, max: s * 1.1 }, scale: { start: s / 64 * 0.9, end: s / 64 * 0.3 }, alpha: { start: 0.85, end: 0 }, tint: [0x1c0f30, 0x4a2a7a, 0x8a5ad8] }, 900);
      flash(scene, x, y, 0xb07cff, s, 380);
      break;
    default:
      slash(scene, x, y, s, 0xffe8b0);
      burst(scene, x, y, 'fx-spark', 8, { speed: { min: 80, max: s * 1.8 }, scale: { start: 0.6, end: 0 }, tint: 0xffffff, blendMode: 'ADD' }, 380);
  }
}

/** Glow around the user of a support or healing skill. */
export function auraFx(scene: Phaser.Scene, x: number, y: number, size: number, color: number) {
  ring(scene, x, y, color, size, 520);
  burst(scene, x, y - size * 0.2, 'fx-spark', 12, { speedY: { min: -140, max: -50 }, speedX: { min: -50, max: 50 }, scale: { start: 0.6, end: 0 }, tint: color, blendMode: 'ADD' }, 800);
}

export function healFx(scene: Phaser.Scene, x: number, y: number, size: number) {
  flash(scene, x, y - size * 0.3, 0x6fd18a, size * 0.9, 420);
  burst(scene, x, y, 'fx-soft', 16, { speedY: { min: -160, max: -60 }, speedX: { min: -40, max: 40 }, scale: { start: 0.35, end: 0 }, tint: [0xb8ffc8, 0x4ccf6a], blendMode: 'ADD' }, 900);
}

export function puffFx(scene: Phaser.Scene, x: number, y: number, color: number) {
  burst(scene, x, y, 'fx-soft', 10, { speed: { min: 20, max: 80 }, scale: { start: 0.4, end: 0 }, tint: color, alpha: { start: 0.8, end: 0 } }, 600);
}
