import { CLASSES, ELEMENT_INFO, HEROES, ITEMS, PASSIVES, RARITIES, RARITY_INFO, SKILLS, SPECIES, STATUS_INFO, getSkill, applyXp, feedXp, type ClassId } from '@wildbond/shared';
import { api, ApiError, type CharacterView, type CreatureView } from '../api';
import { sfx } from '../audio/sfx';
import { creatureSvg } from '../art/creatureArt';
import { portraitSvg } from '../art/portrait';
import { itemSvg } from '../art/itemArt';
import { heroViewer } from './heroView';
import { heroCard } from '../art/heroArt';
import { chibiSvg, playerChibi } from '../art/chibi';
import { bar, chip, clear, h, svg, toast } from '../dom';
import { store } from '../store';
import { questPanel } from './quests';
import { resetBounties } from './bounties';
import { bankModal } from './bank';
import { cosmeticsModal } from './cosmetics';
import { summonPanel } from './market';
import { socialPanel } from './social';
import { awardsPanel } from './live';
import { formationPanel, resetFormation } from './formation';
import { atlasPanel } from './atlas';
import { hallPanel, resetHall } from './hall';
import { net } from '../net';

export type DrawerKind = 'character' | 'pets' | 'bag' | 'dex' | 'quests' | 'summon' | 'social' | 'awards' | 'formation' | 'map' | 'hall';
const TITLES: Record<DrawerKind, string> = { character: 'Character', pets: 'Creatures', bag: 'Bag', dex: 'Bondex', quests: 'Quests', summon: 'Summon Altar', social: 'Social', awards: 'Achievements', formation: 'Formation', map: 'World Map', hall: 'Challenge Hall' };

let stageEl: HTMLElement;
let drawerEl: HTMLElement | null = null;
let current: DrawerKind | null = null;
let petFocus: string | null = null;
let dexFocus: string | null = null;
const onDrawerChange = new Set<(k: DrawerKind | null) => void>();

export function initPanels(stage: HTMLElement) {
  stageEl = stage;
  store.onChange(() => { if (current) renderDrawer(); });
  net.on('social', () => { if (current === 'social') renderDrawer(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.querySelector('.modal-bg')) return;
      if (current) { e.preventDefault(); closeDrawer(); }
    }
  });
}
export function watchDrawer(f: (k: DrawerKind | null) => void) { onDrawerChange.add(f); }
export const drawerOpen = () => current;
/** Redraws the open drawer (for data that arrives outside the character state). */
export function refreshDrawer() { if (current) renderDrawer(); }

export function toggleDrawer(k: DrawerKind) {
  if (current === k) closeDrawer();
  else openDrawer(k);
}
export function openDrawer(k: DrawerKind) {
  current = k;
  if (k !== 'pets') petFocus = null;
  if (k === 'formation') resetFormation();
  if (k === 'hall') resetHall();
  if (k === 'quests') resetBounties();
  renderDrawer();
  onDrawerChange.forEach((f) => f(k));
}
export function closeDrawer() {
  current = null;
  drawerEl?.remove();
  drawerEl = null;
  onDrawerChange.forEach((f) => f(null));
}

function renderDrawer() {
  const c = store.char;
  if (!c || !current) return;
  const scroll = drawerEl?.querySelector('.body')?.scrollTop ?? 0;
  const body = h('div', { class: 'body' });
  if (current === 'character') body.append(...characterPanel(c).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'pets') body.append(...petsPanel(c).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'bag') body.append(...bagPanel(c).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'dex') body.append(...dexPanel(c).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'quests') body.append(...questPanel(c, renderDrawer).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'awards') body.append(...awardsPanel(c, renderDrawer).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'formation') body.append(...formationPanel(c, renderDrawer).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'social') body.append(...socialPanel(c, renderDrawer).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'map') body.append(...atlasPanel(c));
  if (current === 'hall') body.append(...hallPanel(c, renderDrawer).filter((n): n is NonNullable<typeof n> => !!n));
  if (current === 'summon') body.append(...summonPanel(c, () => undefined).filter((n): n is NonNullable<typeof n> => !!n));
  // A refresh of the open drawer swaps only its contents: rebuilding the frame replayed the
  // slide-in animation, so a panel that refreshed a few times as data arrived seemed to glitch.
  if (drawerEl && drawerEl.dataset.kind === current) {
    drawerEl.querySelector('.body')?.replaceWith(body);
    body.scrollTop = scroll;
    return;
  }
  const el = h('aside', { class: `drawer frame${current === 'formation' || current === 'hall' ? ' wide' : ''}`, 'aria-label': TITLES[current], 'data-kind': current },
    h('header', {}, h('h2', {}, TITLES[current]), h('button', { class: 'x', 'aria-label': 'Close', onclick: closeDrawer }, '✕')),
    body);
  if (drawerEl) drawerEl.replaceWith(el); else stageEl.append(el);
  drawerEl = el;
  if (current === 'map') makeDraggable(el, 'wb_map_pos');
  body.scrollTop = scroll;
}

/**
 * Lets a drawer be moved by dragging its title bar (mouse or touch). The spot is remembered on this device
 * and kept inside the game area; on phone-sized screens drawers stay full screen instead.
 */
function makeDraggable(el: HTMLElement, key: string) {
  const head = el.querySelector('header') as HTMLElement | null;
  if (!head || stageEl.clientWidth < 700) return;
  el.classList.add('movable');
  // it never covers the button bar along the bottom: dragged low, it gets shorter (down to 260px) instead
  const DOCK = 96, MIN_H = 260;
  let fullH = 0;
  const place = (left: number, top: number) => {
    const maxL = stageEl.clientWidth - el.offsetWidth, maxT = stageEl.clientHeight - DOCK - MIN_H;
    const l = Math.max(0, Math.min(maxL, left)), t = Math.max(0, Math.min(maxT, top));
    const h = Math.max(MIN_H, Math.min(fullH, stageEl.clientHeight - DOCK - t));
    Object.assign(el.style, { left: `${l}px`, top: `${t}px`, right: 'auto', bottom: 'auto', height: `${h}px` });
    return { l, t };
  };
  // fixed width once it floats, so moving it never squashes it
  const fix = () => { if (!fullH) fullH = el.offsetHeight; el.style.width = `${el.offsetWidth}px`; };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as { l: number; t: number } | null;
    if (saved) { fix(); place(saved.l, saved.t); }
  } catch { /* ignore a bad saved value */ }
  head.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return; // the close button still closes
    e.preventDefault();
    fix();
    const r = el.getBoundingClientRect(), s = stageEl.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    let last = { l: r.left - s.left, t: r.top - s.top };
    const move = (ev: PointerEvent) => { last = place(ev.clientX - s.left - dx, ev.clientY - s.top - dy); };
    const up = () => {
      head.removeEventListener('pointermove', move);
      el.classList.remove('dragging');
      localStorage.setItem(key, JSON.stringify(last));
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up, { once: true });
    head.addEventListener('pointercancel', up, { once: true });
  });
  // double-click the title bar to put it back where it started
  head.addEventListener('dblclick', () => { localStorage.removeItem(key); Object.assign(el.style, { left: '', top: '', right: '', bottom: '', width: '', height: '' }); });
}

async function run(p: Promise<{ character: CharacterView; message?: string }>, ok?: string) {
  try {
    const r = await p;
    store.setChar(r.character);
    if (r.message || ok) toast(r.message ?? ok!);
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Something went wrong');
  }
}

// ------------------------------------------------------------------ character
function stat(label: string, v: number | string) {
  return h('div', { class: 'stat' }, h('small', {}, label), h('b', {}, v));
}
function characterPanel(c: CharacterView) {
  const cls = CLASSES[c.classId as ClassId];
  return [
    h('div', { class: 'hv-head' },
      h('h3', {}, c.name),
      h('div', {}, chip(cls.name, cls.color), ' ', h('span', { class: 'muted' }, `Level ${c.level}`), c.appearance.hero ? h('span', { class: 'muted' }, ` · ${Object.values(HEROES).find((x) => x.id === c.appearance.hero)?.name ?? ''}`) : null),
      c.title ? h('div', { class: 'muted' }, `“${c.title}”`) : null),
    heroViewer(c),
    h('div', { style: 'display:flex;justify-content:center;margin:6px 0 8px' },
      h('button', { class: 'btn small', onclick: () => { sfx.open(); cosmeticsModal(); } }, '✨ Hero Wardrobe (Cloaks, Glows & Dyes)')),
    h('div', { class: 'hv-bars' },
      h('small', { class: 'muted num' }, `XP ${c.xp} / ${c.xpToNext || 'max'}`), bar('xp', c.xp, c.xpToNext || 1),
      h('small', { class: 'muted num' }, `HP ${c.hp} / ${c.stats.hp}`), bar('hp', c.hp, c.stats.hp),
      h('small', { class: 'muted num' }, `MP ${c.mp} / ${c.stats.mp}`), bar('mp', c.mp, c.stats.mp)),
    heroSection(c),
    h('section', { class: 'sect' }, h('h3', {}, 'Stats (with gear)'),
      h('div', { class: 'statgrid' }, stat('Attack', c.stats.atk), stat('Defense', c.stats.def), stat('Speed', c.stats.spd), stat('Crit', `${c.stats.crit}%`), stat('Resist', c.stats.res))),
    h('section', { class: 'sect' }, h('h3', {}, 'Equipment'),
      h('div', { class: 'paperdoll' }, ...([
        ['weapon', '⚔ Weapon'],
        ['armor', '🛡 Armor'],
        ['accessory', '💍 Accessory'],
      ] as const).map(([slot, label]) => {
        const e = c.equipment[slot];
        const it = e ? ITEMS[e.itemId] : null;
        const rar = it ? RARITY_INFO[it.rarity] : undefined;
        const enh = e?.enhance ?? 0;
        return h('div', { class: `pd-slot${it ? ' filled' : ''}`, style: rar ? `--rc:${rar.color}` : '' },
          h('small', { class: 'pd-lbl' }, label),
          it ? h('span', { class: 'it-ic pd-ic' }, svg(itemSvg(e!.itemId)), enh ? h('em', { class: 'enh-tag' }, `+${enh}`) : null)
            : h('span', { class: 'it-ic pd-ic empty' }, '—'),
          h('b', { style: rar ? `color:${rar.color}` : '' }, it ? it.name : 'Empty'),
          h('small', { class: 'muted' }, it ? statLine(it.stats, 1 + enh * 0.1) : 'Equip from Bag'),
          it ? h('button', { class: 'btn small dark', onclick: () => { sfx.equip(); void run(api.unequip(slot)); } }, 'Unequip') : null);
      }))),
    h('section', { class: 'sect' }, h('h3', {}, 'Skills'),
      h('ul', { class: 'skills' }, ...c.skills.map((id) => skillLi(id, true)),
        ...cls.skills.filter(([id]) => !c.skills.includes(id)).map(([id, lvl]) => h('li', { class: 'muted' }, h('b', {}, `${SKILLS[id].name}`), ` · learns at level ${lvl}`)))),
    h('section', { class: 'sect' }, h('h3', {}, 'Record'),
      h('div', { class: 'statgrid' }, stat('Won', c.record.won), stat('Lost', c.record.lost), stat('Bonded', c.record.caught), stat('Steps', c.record.steps))),
  ];
}
/** Pick, once, which painted hero of your class you appear as (look only; stats come from the class). */
function heroSection(c: CharacterView) {
  const current = c.appearance.hero;
  if (current) return null; // the hero viewer at the top shows them
  const mine = Object.values(HEROES).filter((hd) => hd.classId === c.classId && (!current || hd.id === current));
  if (!mine.length) return null;
  return h('section', { class: 'sect' }, h('h3', {}, current ? 'Hero' : 'Choose your hero'),
    h('p', { class: 'muted' }, current ? 'Your hero is yours for good.' : 'Pick how your tamer looks, once. Your level, gear and creatures stay the same.'),
    h('div', { class: 'hero-grid small', role: 'group', 'aria-label': 'Heroes' }, ...mine.map((hd) => {
      const url = heroCard(hd.id);
      const cls = CLASSES[hd.classId];
      return h('button', {
        type: 'button', class: 'hero-card', style: `--c:${cls.color}`, 'aria-pressed': String(hd.id === current),
        'aria-label': current ? hd.name : `Choose ${hd.name}`, disabled: !!current,
        onclick: () => { if (!current && confirm(`Become ${hd.name}? You can only choose once.`)) void run(api.chooseHero(hd.id), `You are now ${hd.name}`); },
      }, h('span', { class: 'hc-art' }, url ? h('img', { src: url, alt: '', draggable: 'false' }) : svg(chibiSvg(playerChibi(hd.look, hd.classId), 'down', 0, 2))),
      h('b', {}, hd.name), h('small', {}, hd.blurb));
    })));
}
const statLine = (s?: Partial<Record<string, number>>, mult = 1) =>
  s ? Object.entries(s).map(([k, v]) => `+${+(((v ?? 0) * mult).toFixed(1))} ${k.toUpperCase()}`).join(' · ') : '';

function skillLi(id: string, character = false) {
  const s = getSkill(id);
  const e = ELEMENT_INFO[s.element];
  const cost = character ? (s.mp ? `${s.mp} MP` : 'free') : s.cooldown ? `${s.cooldown}-turn cooldown` : 'no cooldown';
  const pw = s.kind === 'damage' ? `Power ${s.power}${s.hits ? ` ×${s.hits}` : ''}` : s.kind === 'heal' ? `Heals ${s.power}%` : 'Support';
  return h('li', {}, h('b', {}, s.name), ' ', chip(e.name, e.color), h('div', { class: 'muted' }, `${pw} · ${cost} · ${s.desc}`));
}

// ------------------------------------------------------------------ creatures
function petRow(p: CreatureView, c: CharacterView) {
  const sp = SPECIES[p.speciesId];
  const el = ELEMENT_INFO[sp.element];
  const teamFull = c.team.length >= 6;
  return h('li', { class: `pet${p.hp <= 0 ? ' ko' : ''}`, 'aria-current': String(petFocus === p.id) },
    h('button', { class: 'art', style: 'background:none;border:0;padding:0', 'aria-label': `Details for ${p.name}`, onclick: () => { petFocus = p.id; renderDrawer(); } }, svg(creatureSvg(p.speciesId))),
    h('div', { style: 'display:grid;gap:3px' },
      h('div', { class: 'nm' }, h('b', {}, p.name), chip(el.name, el.color), h('small', { class: 'muted num' }, `Lv ${p.level}`)),
      h('small', { class: 'muted num' }, `HP ${p.hp}/${p.stats.hp}`), bar('hp', p.hp, p.stats.hp),
      p.canEvolveTo ? h('small', { style: 'color:var(--gold2);font-weight:800' }, '✦ Ready to evolve (visit Sage Rowan)') : null),
    h('div', { class: 'acts' },
      h('button', { class: 'btn small dark', onclick: () => { petFocus = p.id; renderDrawer(); } }, 'Info'),
      p.location === 'team'
        ? h('button', { class: 'btn small ghost', disabled: c.team.length <= 1, onclick: () => run(api.moveCreature(p.id, 'den'), `${p.name} went to the den`) }, 'To den')
        : h('button', { class: 'btn small ghost', disabled: teamFull, title: teamFull ? 'Team is full (6)' : undefined, onclick: () => run(api.moveCreature(p.id, 'team'), `${p.name} joined the team`) }, 'To team'),
      p.location === 'team' && (p.teamSlot ?? 0) > 0 ? h('button', { class: 'btn small ghost', onclick: () => run(api.moveCreature(p.id, 'team', 0), `${p.name} leads the team`) }, 'Lead') : null,
      feedFoods(p, c).length ? h('button', { class: 'btn small feed', title: `Feed a duplicate ${sp.name} to ${p.name} for XP`, onclick: () => openFeed(p) }, `Feed (${feedFoods(p, c).length})`) : null));
}

function petsPanel(c: CharacterView) {
  const p = [...c.team, ...c.den].find((x) => x.id === petFocus);
  if (p) return petDetail(p);
  return [
    h('p', { class: 'muted', style: 'margin:0' }, 'Your formation sets how many pets fight beside you (1 at Lv 1, up to 4 at Lv 5); the first on your team go, the rest stay home. Everyone heals fully after each battle.'),
    h('section', { class: 'sect' }, h('h3', {}, `Team (${c.team.length}/6)`), h('ul', { class: 'pets' }, ...c.team.map((x) => petRow(x, c)))),
    h('section', { class: 'sect' }, h('h3', {}, `Den (${c.den.length}/60)`),
      c.den.length ? h('ul', { class: 'pets' }, ...c.den.map((x) => petRow(x, c))) : h('p', { class: 'muted' }, 'Creatures you bond with when your team is full rest here.')),
  ];
}

function evoChain(speciesId: string): string[] {
  let first = speciesId;
  for (let guard = 0; guard < 5; guard++) {
    const prev = Object.values(SPECIES).find((s) => s.evolvesTo?.species === first);
    if (!prev) break;
    first = prev.id;
  }
  const chain = [first];
  while (SPECIES[chain[chain.length - 1]].evolvesTo) chain.push(SPECIES[chain[chain.length - 1]].evolvesTo!.species);
  return chain;
}

function petDetail(p: CreatureView) {
  const sp = SPECIES[p.speciesId];
  const el = ELEMENT_INFO[sp.element];
  const rar = RARITY_INFO[sp.rarity];
  const pas = PASSIVES[sp.passive];
  const nick = h('input', { value: p.nickname ?? '', maxlength: 16, placeholder: sp.name, 'aria-label': 'Nickname' });
  const chain = evoChain(p.speciesId);
  return [
    h('button', { class: 'btn small ghost', style: 'justify-self:start', onclick: () => { petFocus = null; renderDrawer(); } }, '← All creatures'),
    h('div', { class: 'pet-hero' }, svg(creatureSvg(p.speciesId)),
      h('div', { style: 'display:grid;gap:6px' },
        h('h3', { style: 'font-size:22px' }, p.name, p.awakening ? h('span', { style: 'color:var(--gold2);margin-left:6px' }, `+${p.awakening}`) : ''),
        h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, chip(el.name, el.color), chip(rar.name, rar.color), h('span', { class: 'muted num' }, `Lv ${p.level}/${p.maxLevel}`)),
        h('small', { class: 'muted num' }, `HP ${p.hp}/${p.stats.hp}`), bar('hp', p.hp, p.stats.hp),
        h('small', { class: 'muted num' }, `XP ${p.xp}/${p.xpToNext}`), bar('xp', p.xp, p.xpToNext))),
    h('p', { class: 'muted', style: 'margin:0' }, sp.desc),
    h('section', { class: 'sect' }, h('h3', {}, 'Stats'),
      h('div', { class: 'statgrid' }, stat('HP', p.stats.hp), stat('Attack', p.stats.atk), stat('Defense', p.stats.def), stat('Speed', p.stats.spd))),
    h('section', { class: 'sect' }, h('h3', {}, 'Passive'), h('ul', { class: 'skills' }, h('li', {}, h('b', {}, pas.name), h('div', { class: 'muted' }, pas.desc)))),
    h('section', { class: 'sect' }, h('h3', {}, 'Skills'), h('ul', { class: 'skills' }, ...p.skills.map((s) => skillLi(s)),
      ...sp.learnset.filter(([, l]) => l > p.level).slice(0, 3).map(([s, l]) => h('li', { class: 'muted' }, h('b', {}, SKILLS[s].name), ` · learns at level ${l}`)))),
    chain.length > 1 ? h('section', { class: 'sect' }, h('h3', {}, 'Evolution'),
      h('div', { class: 'evo-path' }, ...chain.flatMap((id, i) => {
        const node = h('div', { class: 'st', style: id === p.speciesId ? 'color:var(--gold2)' : '' }, svg(creatureSvg(id)), SPECIES[id].name);
        return i ? [h('div', { class: 'arrow' }, `Lv ${SPECIES[chain[i - 1]].evolvesTo!.level}`, h('br'), '→'), node] : [node];
      })),
      p.canEvolveTo ? h('p', { style: 'color:var(--gold2);font-weight:800;margin:8px 0 0' }, 'Ready! Visit Sage Rowan in the village to evolve.') : null) : null,
    h('section', { class: 'sect' }, h('h3', {}, 'Nickname'),
      h('form', { style: 'display:flex;gap:8px', onsubmit: (e: Event) => { e.preventDefault(); run(api.rename(p.id, nick.value.trim()), 'Name saved'); } },
        nick, h('button', { class: 'btn small', type: 'submit' }, 'Save'))),
    feedSection(p),
    awakenSection(p),
    h('section', { class: 'sect' }, h('h3', {}, 'Release'),
      h('p', { class: 'muted', style: 'margin:0 0 6px' }, `Send ${p.name} back to the wild for ${20 + p.level * 5} gold. This cannot be undone.`),
      h('button', { class: 'btn small ghost', onclick: () => modal(`Release ${p.name}?`, [h('p', {}, `${p.name} will leave for good. You get ${20 + p.level * 5} gold.`)],
        [['Keep', 'ghost', closeModal], ['Release', 'primary', async () => { closeModal(); petFocus = null; await run(api.release(p.id)); }]]) }, 'Release…')),
  ];
}

// ------------------------------------------------------------------ feeding
/** Duplicates (same species) at the same or a lower level that can be fed to `p`. Never the last team member. */
function feedFoods(p: CreatureView, c: CharacterView) {
  if (p.level >= p.maxLevel) return [];
  return [...c.team, ...c.den]
    .filter((x) => x.id !== p.id && x.speciesId === p.speciesId && x.level <= p.level && !(x.location === 'team' && c.team.length <= 1))
    .sort((a, b) => b.level - a.level || b.xp - a.xp);
}

/** Where `p` would end up after eating `food`. */
function feedPreview(p: CreatureView, food: CreatureView) {
  const gain = feedXp(food.level, food.xp);
  return { gain, ...applyXp(p.level, p.xp, gain, p.maxLevel) };
}

function openFeed(p: CreatureView) {
  const c = store.char!;
  const foods = feedFoods(p, c);
  if (!foods.length) return;
  const pick = (food: CreatureView) => {
    const r = feedPreview(p, food);
    modal(`Feed ${food.name} to ${p.name}?`, [
      h('div', { class: 'feed-pair' }, h('div', {}, svg(creatureSvg(food.speciesId)), h('small', {}, `${food.name} · Lv ${food.level}`)), h('b', { class: 'feed-arrow' }, '→'),
        h('div', {}, svg(creatureSvg(p.speciesId)), h('small', {}, `${p.name} · Lv ${p.level}${r.gained ? ` → ${r.level}` : ''}`))),
      h('p', { style: 'margin:0' }, `${p.name} (Lv ${p.level}) gains ${r.gain} XP${r.gained ? ` and reaches level ${r.level}` : ''}. ${food.name} (Lv ${food.level}) leaves your roster for good${food.awakening ? `, along with its +${food.awakening} awakening` : ''}.`),
    ], [['Cancel', 'ghost', () => openFeed(p)], ['Feed', 'primary', async () => { closeModal(); await run(api.feed(p.id, food.id)); }]]);
  };
  modal(`Feed ${p.name}`, [
    h('p', { class: 'muted', style: 'margin:0' }, `Feed a duplicate ${SPECIES[p.speciesId].name} of the same or a lower level to ${p.name} (Lv ${p.level}). ${p.name} keeps its level and gains XP; the fed creature leaves your roster.`),
    h('ul', { class: 'feed-list' }, ...foods.map((f) => {
      const r = feedPreview(p, f);
      return h('li', {},
        h('button', { class: 'feed-opt', onclick: () => pick(f) }, svg(creatureSvg(f.speciesId)),
          h('span', {}, h('b', {}, f.name), h('small', { class: 'muted' }, ` Lv ${f.level} · ${f.location === 'team' ? 'Team' : 'Den'}${f.awakening ? ` · +${f.awakening}` : ''}`)),
          h('span', { class: 'feed-gain' }, `+${r.gain} XP`, r.gained ? h('small', {}, ` → Lv ${r.level}`) : '')));
    })),
  ], [['Close', 'ghost', closeModal]]);
}

function feedSection(p: CreatureView) {
  const c = store.char!;
  const foods = feedFoods(p, c);
  const higher = [...c.team, ...c.den].filter((x) => x.id !== p.id && x.speciesId === p.speciesId && x.level > p.level);
  const text = p.level >= p.maxLevel ? `${p.name} is at its maximum level.`
    : foods.length ? `You have ${foods.length} duplicate ${SPECIES[p.speciesId].name} to feed to ${p.name} for XP.`
    : higher.length ? `Your other ${SPECIES[p.speciesId].name} is a higher level: feed this one to it instead.`
    : `Catch another ${SPECIES[p.speciesId].name} of the same or a lower level to feed it to ${p.name} for XP.`;
  return h('section', { class: 'sect' }, h('h3', {}, 'Feed'),
    h('p', { class: 'muted', style: 'margin:0 0 6px' }, text),
    foods.length ? h('button', { class: 'btn small', onclick: () => openFeed(p) }, `Feed ${p.name}…`) : null);
}

/** Awakening: +5% to every stat per rank, up to +5. Costs gold plus an Ember Core or a duplicate of the same species. */
function awakenSection(p: CreatureView) {
  const c = store.char!;
  const rank = p.awakening ?? 0;
  if (rank >= 5) return h('section', { class: 'sect' }, h('h3', {}, 'Awakening'), h('p', { class: 'muted', style: 'margin:0' }, `${p.name} is fully awakened (+5).`));
  const cost = 250 * (rank + 1);
  const cores = c.inventory.filter((r) => r.itemId === 'ember_core').reduce((n, r) => n + r.qty, 0);
  const dupes = [...c.team, ...c.den].filter((x) => x.id !== p.id && x.speciesId === p.speciesId);
  const go = (sac?: string) => run(api.awaken(p.id, sac));
  return h('section', { class: 'sect' }, h('h3', {}, `Awakening (+${rank}/5)`),
    h('p', { class: 'muted', style: 'margin:0 0 6px' }, `Next rank: +5% to every stat for ${cost} gold, plus an Ember Core (you have ${cores}) or a second ${SPECIES[p.speciesId].name}. Done at Sage Rowan or an Evolution Shrine.`),
    h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' },
      h('button', { class: 'btn small', disabled: !cores, onclick: () => go() }, 'Awaken with Ember Core'),
      ...dupes.slice(0, 3).map((d) => h('button', { class: 'btn small ghost', onclick: () => modal('Merge to awaken?', [h('p', {}, `${d.name} (Lv ${d.level}) will be merged into ${p.name} and leave your roster.`)],
        [['Cancel', 'ghost', closeModal], ['Merge', 'primary', async () => { closeModal(); await go(d.id); }]]) }, `Merge ${d.name} Lv ${d.level}`))));
}

// ------------------------------------------------------------------ bag (MMORPG Icon Grid)
type BagFilter = 'all' | 'gear' | 'potion' | 'capture' | 'material';
type BagSort = 'category' | 'rarity' | 'name';
let bagFilter: BagFilter = 'all';
let bagSort: BagSort = 'category';
let bagFocus: string | null = null;

function bagMatches(cat: string, filter: BagFilter) {
  if (filter === 'all') return true;
  if (filter === 'gear') return cat === 'weapon' || cat === 'armor' || cat === 'accessory';
  if (filter === 'potion') return cat === 'potion';
  if (filter === 'capture') return cat === 'capture';
  return cat === 'material' || cat === 'evolution' || cat === 'quest' || cat === 'summon';
}

function bagPanel(c: CharacterView) {
  // stackable items group by itemId; non-stackable gear stays individual so each +enhance is distinct
  interface BagEntry { key: string; instanceId: string; itemId: string; qty: number; enhance: number }
  const grouped = new Map<string, BagEntry>();
  for (const r of c.inventory) {
    const it = ITEMS[r.itemId];
    if (!it) continue;
    const key = it.stackable && r.enhance === 0 ? `s:${r.itemId}` : `i:${r.instanceId}`;
    const cur = grouped.get(key);
    if (cur) cur.qty += r.qty;
    else grouped.set(key, { key, instanceId: r.instanceId, itemId: r.itemId, qty: r.qty, enhance: r.enhance });
  }

  const catOrder = ['capture', 'potion', 'weapon', 'armor', 'accessory', 'evolution', 'material', 'quest'];
  const list = [...grouped.values()]
    .filter((e) => bagMatches(ITEMS[e.itemId].category, bagFilter))
    .sort((a, b) => {
      const ia = ITEMS[a.itemId], ib = ITEMS[b.itemId];
      if (bagSort === 'rarity') return RARITIES.indexOf(ib.rarity) - RARITIES.indexOf(ia.rarity) || b.enhance - a.enhance || ia.name.localeCompare(ib.name);
      if (bagSort === 'name') return ia.name.localeCompare(ib.name) || b.enhance - a.enhance;
      return (catOrder.indexOf(ia.category) - catOrder.indexOf(ib.category)) || (RARITIES.indexOf(ib.rarity) - RARITIES.indexOf(ia.rarity)) || b.enhance - a.enhance;
    });

  const selected = list.find((e) => e.key === bagFocus) ?? list[0] ?? null;
  if (selected) bagFocus = selected.key;

  const filters: [BagFilter, string][] = [['all', 'All'], ['gear', 'Gear'], ['potion', 'Potions'], ['capture', 'Seals'], ['material', 'Materials']];
  const nextSort = (): BagSort => (bagSort === 'category' ? 'rarity' : bagSort === 'rarity' ? 'name' : 'category');

  const detailCard = (() => {
    if (!selected) return h('p', { class: 'muted' }, bagFilter === 'all' ? 'Your bag is empty.' : 'No items in this category.');
    const it = ITEMS[selected.itemId];
    const rar = RARITY_INFO[it.rarity];
    const enh = selected.enhance;
    return h('div', { class: 'bag-detail', style: `border-color:${rar.color}88` },
      h('div', { class: 'bag-d-head' },
        h('span', { class: 'it-ic' }, svg(itemSvg(selected.itemId))),
        h('div', {},
          h('b', { style: `color:${rar.color}` }, `${it.name}${enh ? ` +${enh}` : ''}`), ' ',
          chip(rar.name, rar.color),
          selected.qty > 1 ? h('span', { class: 'muted num' }, ` ×${selected.qty}`) : null,
          h('small', { class: 'muted' }, it.desc),
          it.stats ? h('small', { class: 'bag-stats' }, statLine(it.stats, 1 + enh * 0.1)) : null)),
      h('div', { class: 'bag-d-acts' },
        it.slot ? h('button', { class: 'btn small', onclick: () => { sfx.equip(); void run(api.equip(selected.instanceId), `Equipped ${it.name}`); } }, 'Equip') : null,
        it.use && !it.use.captureMult ? h('button', { class: 'btn small', onclick: () => useItem(selected.itemId, c) }, 'Use') : null,
        it.category !== 'quest' ? h('button', { class: 'btn small dark', onclick: async () => {
          try {
            const r = await api.bankDeposit(selected.instanceId, selected.qty);
            store.setChar(r.character);
            sfx.coin();
            toast(r.message);
          } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not store item'); }
        } }, selected.qty > 1 ? `Store All (${selected.qty})` : 'Store in Vault') : null));
  })();

  return [
    h('div', { class: 'statgrid' }, ...Object.entries(c.wallet).map(([k, v]) => stat(k.replace('_', ' '), v))),
    h('div', { class: 'bag-bar' },
      h('div', { class: 'bag-filters', role: 'tablist' }, ...filters.map(([id, label]) =>
        h('button', { class: `bag-pill${bagFilter === id ? ' on' : ''}`, onclick: () => { bagFilter = id; sfx.click(); renderDrawer(); } }, label))),
      h('div', { class: 'bag-tools' },
        h('button', { class: 'btn small dark', title: 'Change sort order', onclick: () => { bagSort = nextSort(); sfx.click(); renderDrawer(); } }, `Sort: ${bagSort}`),
        h('button', { class: 'btn small dark', onclick: () => { sfx.open(); void bankModal(); } }, '🏦 Vault'))),
    list.length
      ? h('div', { class: 'bag-grid', role: 'listbox', 'aria-label': 'Bag items' }, ...list.map((entry) => {
        const it = ITEMS[entry.itemId];
        const rar = RARITY_INFO[it.rarity];
        const on = selected?.key === entry.key;
        return h('button', {
          type: 'button',
          class: `bag-slot${on ? ' on' : ''}`,
          style: `--rc:${rar.color}`,
          title: `${it.name}${entry.enhance ? ` +${entry.enhance}` : ''}${entry.qty > 1 ? ` ×${entry.qty}` : ''}`,
          'aria-selected': String(on),
          onclick: () => { bagFocus = entry.key; sfx.click(); renderDrawer(); },
        },
        svg(itemSvg(entry.itemId)),
        entry.enhance ? h('em', { class: 'enh-tag' }, `+${entry.enhance}`) : null,
        entry.qty > 1 ? h('small', { class: 'qty-tag num' }, String(entry.qty)) : null);
      }))
      : null,
    detailCard,
  ];
}

function useItem(itemId: string, c: CharacterView) {
  const it = ITEMS[itemId];
  if (!it.use?.heal) { run(api.useItem(itemId)); return; }
  const targets: [string, string | undefined][] = [[`${c.name} (you)`, undefined], ...c.team.filter((p) => p.hp > 0).map((p) => [`${p.name} · HP ${p.hp}/${p.stats.hp}`, p.id] as [string, string])];
  modal(`Use ${it.name} on…`, [h('ul', { class: 'items' }, ...targets.map(([label, id]) =>
    h('li', {}, h('b', {}, label), h('button', { class: 'btn small', onclick: () => { closeModal(); run(api.useItem(itemId, id)); } }, 'Use'))))],
  [['Cancel', 'ghost', closeModal]]);
}

// ------------------------------------------------------------------ bondex
function dexPanel(c: CharacterView) {
  const all = Object.values(SPECIES);
  const seen = new Set(c.dex.seen), caught = new Set(c.dex.caught);
  const f = dexFocus ? SPECIES[dexFocus] : null;
  return [
    h('p', { class: 'muted', style: 'margin:0' }, `Seen ${seen.size} · Bonded ${caught.size} · ${all.length} known species`),
    f ? h('div', { class: 'pet-hero' }, svg(creatureSvg(f.id)), h('div', { style: 'display:grid;gap:6px' },
      h('h3', {}, f.name), h('div', {}, chip(ELEMENT_INFO[f.element].name, ELEMENT_INFO[f.element].color), ' ', chip(RARITY_INFO[f.rarity].name, RARITY_INFO[f.rarity].color)),
      h('small', { class: 'muted' }, f.desc), h('small', { class: 'muted' }, `${PASSIVES[f.passive].name}: ${PASSIVES[f.passive].desc}`))) : null,
    h('div', { class: 'dex' }, ...all.map((s, i) => {
      const st = caught.has(s.id) ? 'caught' : seen.has(s.id) ? 'seen' : 'unknown';
      return h('button', {
        class: `dx ${st}`, 'aria-label': st === 'unknown' ? `#${i + 1} unknown` : `#${i + 1} ${s.name}${st === 'seen' ? ' (seen)' : ''}`,
        disabled: st === 'unknown', onclick: () => { dexFocus = s.id; renderDrawer(); },
      }, h('i', {}, `${i + 1}`), st === 'unknown' ? '?' : svg(creatureSvg(s.id)));
    })),
  ];
}

// ------------------------------------------------------------------ modal
let modalEl: HTMLElement | null = null;
export function modal(title: string, body: (Node | null)[], buttons: [string, 'primary' | 'ghost' | 'dark', () => void][]) {
  closeModal();
  const first = h('div', { class: 'row' }, ...buttons.map(([l, k, f]) => h('button', { class: `btn ${k === 'primary' ? '' : k}`, onclick: f }, l)));
  modalEl = h('div', { class: 'modal-bg' }, h('div', { class: 'modal frame', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', {}, title), ...body, first));
  stageEl.append(modalEl);
  store.busy = true;
  // focus after the key that opened it is released, so a held Space/Enter can't click the first button
  setTimeout(() => (first.querySelector('button') as HTMLButtonElement | null)?.focus({ preventScroll: true }), 250);
}
export function closeModal() {
  modalEl?.remove();
  modalEl = null;
  store.busy = false;
}
export const modalOpen = () => !!modalEl;

// ------------------------------------------------------------------ evolution (at Sage Rowan)
export function evolutionModal() {
  const c = store.char!;
  const ready = [...c.team, ...c.den].filter((p) => p.canEvolveTo);
  if (!ready.length) return;
  modal('Evolution', [
    h('p', { class: 'muted', style: 'margin:0' }, 'Sage Rowan lays a hand on your companions. Who is ready to grow?'),
    h('ul', { class: 'items' }, ...ready.map((p) => h('li', {},
      h('div', { style: 'display:flex;align-items:center;gap:8px' },
        h('span', { style: 'width:56px;height:56px;display:block' }, svg(creatureSvg(p.speciesId))), '→',
        h('span', { style: 'width:56px;height:56px;display:block' }, svg(creatureSvg(p.canEvolveTo!))),
        h('div', {}, h('b', {}, p.name), h('small', {}, `becomes ${SPECIES[p.canEvolveTo!].name}`))),
      h('button', { class: 'btn small', onclick: () => doEvolve(p) }, 'Evolve')))),
  ], [['Not now', 'ghost', closeModal]]);
}

async function doEvolve(p: CreatureView) {
  try {
    const r = await api.evolve(p.id);
    const stage = h('div', { class: 'evo-stage glow' }, svg(creatureSvg(r.from)));
    const caption = h('p', { style: 'margin:0;font-weight:800' }, `${p.name} is glowing…`);
    modal('Evolution', [stage, caption], []);
    setTimeout(() => {
      clear(stage);
      stage.append(svg(creatureSvg(r.to)));
      caption.textContent = `${p.nickname ?? SPECIES[r.from].name} evolved into ${SPECIES[r.to].name}!`;
      modal('Evolution', [stage, caption], [['Wonderful', 'primary', () => { closeModal(); store.setChar(r.character); }]]);
    }, 1300);
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Evolution failed');
  }
}

export const statusLabel = (id: string) => STATUS_INFO[id as keyof typeof STATUS_INFO]?.name ?? id;
