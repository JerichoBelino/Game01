/**
 * The hero on a pedestal in the Character panel: hold and drag (or use the arrow keys) to turn them all the way round.
 * A painted hero turns like a card: narrowing edge-on, then mirrored (or its back painting, when there is one) facing away.
 * A drawn figure steps through its front, side and back views.
 */
import { activeCosmeticsFromFlags } from '@wildbond/shared';
import { chibiSvg, playerChibi, type Facing } from '../art/chibi';
import { heroBack, heroSprite } from '../art/heroArt';
import { h } from '../dom';
import type { CharacterView } from '../api';

let angle = 0; // degrees; kept while the panel redraws
let hinted = false;

const svgUrl = (markup: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;

export function heroViewer(c: CharacterView): HTMLElement {
  const front = heroSprite(c.appearance.hero);
  const back = heroBack(c.appearance.hero);
  const look = playerChibi(c.appearance, c.classId);
  const chibi: Partial<Record<Facing, string>> = {};
  const chibiUrl = (f: Facing) => (chibi[f] ??= svgUrl(chibiSvg(look, f, 0, 3)));

  const img = h('img', { alt: '', draggable: 'false', class: front ? 'painted' : 'drawn' }) as HTMLImageElement;
  const fig = h('div', { class: 'hv-fig' }, img);
  const hint = h('small', { class: 'hv-hint' }, '⟲ Hold and drag to turn');
  if (hinted) hint.classList.add('gone');
  const cosmetics = activeCosmeticsFromFlags(c.flags);
  const dyeFilter = cosmetics.dye?.cssFilter ? ` ${cosmetics.dye.cssFilter}` : '';
  const auraHex = cosmetics.aura ? `#${cosmetics.aura.primary.toString(16).padStart(6, '0')}` : '';
  const badges = [
    cosmetics.cloak ? h('span', { class: 'hv-cos-b', style: `--c:#${cosmetics.cloak.trim.toString(16).padStart(6, '0')}` }, `🧥 ${cosmetics.cloak.name}`) : null,
    cosmetics.aura ? h('span', { class: 'hv-cos-b', style: `--c:#${cosmetics.aura.trim.toString(16).padStart(6, '0')}` }, `✨ ${cosmetics.aura.name}`) : null,
    cosmetics.dye ? h('span', { class: 'hv-cos-b', style: `--c:#${cosmetics.dye.trim.toString(16).padStart(6, '0')}` }, `🎨 ${cosmetics.dye.name}`) : null,
  ].filter(Boolean);
  const rays = h('div', {
    class: 'hv-rays',
    'aria-hidden': 'true',
    style: auraHex ? `background:radial-gradient(circle at 50% 60%, ${auraHex}55 0%, ${auraHex}1c 45%, transparent 72%)` : '',
  });
  const el = h('div', { class: 'hv', tabindex: '0', role: 'img' },
    rays, h('div', { class: 'hv-ped', 'aria-hidden': 'true' }), fig,
    badges.length ? h('div', { class: 'hv-cos-badges' }, ...badges) : null,
    hint);

  const facingName = () => {
    const a = ((angle % 360) + 360) % 360;
    return a < 45 || a >= 315 ? 'the front' : a < 135 ? 'the side' : a < 225 ? 'the back' : 'the other side';
  };
  const draw = () => {
    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    if (front) {
      const away = cos < 0;
      const src = away && back ? back : front;
      if (img.getAttribute('src') !== src) img.src = src;
      // a negative scale mirrors the painting, so it faces the other way once turned past edge-on
      const sx = (away && back ? -cos : cos);
      const mag = Math.max(0.07, Math.abs(sx));
      img.style.transform = `scaleX(${Math.sign(sx || 1) * mag})`;
      img.style.filter = `brightness(${0.72 + 0.28 * Math.abs(cos)}) drop-shadow(0 10px 10px rgba(0,0,0,.55))${dyeFilter}`;
    } else {
      // four views: front, their left side, back, right side; a slight squash as one view hands over to the next
      const a = ((angle % 360) + 360) % 360;
      const sector = Math.round(a / 90) % 4;
      const dir: Facing = (['down', 'left', 'up', 'right'] as const)[sector];
      const src = chibiUrl(dir);
      if (img.getAttribute('src') !== src) img.src = src;
      const off = ((a - sector * 90 + 540) % 360) - 180; // −45…45 within the view
      img.style.transform = `scaleX(${0.8 + 0.2 * Math.cos((off * Math.PI) / 90)})`;
      img.style.filter = `drop-shadow(0 10px 10px rgba(0,0,0,.55))${dyeFilter}`;
    }
    el.setAttribute('aria-label', `${c.name}, showing ${facingName()}. Drag or use the arrow keys to turn.`);
  };

  // drag with a little momentum after letting go
  let dragging = false, lastX = 0, lastT = 0, vel = 0, spin = 0;
  const stopSpin = () => { cancelAnimationFrame(spin); spin = 0; };
  const coast = () => {
    if (!el.isConnected || Math.abs(vel) < 0.02) { spin = 0; return; }
    angle += vel * 16; vel *= 0.93; draw();
    spin = requestAnimationFrame(coast);
  };
  el.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; lastT = performance.now(); vel = 0; stopSpin();
    el.setPointerCapture(e.pointerId); el.classList.add('grab');
    if (!hinted) { hinted = true; hint.classList.add('gone'); }
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const now = performance.now(), dx = e.clientX - lastX;
    angle += dx * 0.9;
    vel = (dx * 0.9) / Math.max(8, now - lastT);
    lastX = e.clientX; lastT = now;
    draw();
  });
  const release = () => {
    if (!dragging) return;
    dragging = false; el.classList.remove('grab');
    if (performance.now() - lastT > 80) vel = 0;
    spin = requestAnimationFrame(coast);
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  // double-click turns them back to face you
  el.addEventListener('dblclick', () => {
    stopSpin();
    const target = Math.round(angle / 360) * 360;
    const step = () => { if (!el.isConnected) return; angle += (target - angle) * 0.2; if (Math.abs(target - angle) < 0.5) angle = target; draw(); if (angle !== target) spin = requestAnimationFrame(step); };
    spin = requestAnimationFrame(step);
  });
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation(); stopSpin();
    angle += e.key === 'ArrowRight' ? 22.5 : -22.5;
    draw();
  });
  draw();
  return el;
}
