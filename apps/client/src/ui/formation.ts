import { FORMATION_STATS, FORMATION_STAT_NAMES, FORMATION_LEVEL_GAP, type FormationStat, type Grade } from '@wildbond/shared';
import { api, ApiError, type CharacterView, type FormationView } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { portraitSvg } from '../art/portrait';
import { h, svg, toast } from '../dom';
import { store } from '../store';
import type { ClassId } from '@wildbond/shared';

/**
 * Formation panel: pick a formation on the left, place yourself and up to 3–4 pets in its green cells,
 * see its grades and bonuses, and learn or upgrade formations with gold.
 */
let view: FormationView | null = null;
let loading = false;
let focus: string | null = null; // formation being looked at
let draft: Record<string, string> | null = null; // unsaved placement for `focus`
let held: string | null = null; // 'c' or a pet id picked up for placing
let busy = false;

export function resetFormation() { view = null; draft = null; held = null; }

const GRADE_COLOR: Record<Grade, string> = { S: '#ff9d2e', A: '#e2b85c', B: '#7cc4ff', C: '#9fd58a', D: '#b0a08a' };
const fmt = (s: FormationStat, v: number) => (s === 'crit' ? `+${v}%` : s === 'vitality' ? `${v}% shield` : `+${v}%`);

async function act(p: Promise<{ message: string; formation: FormationView; character: CharacterView }>, redraw: () => void) {
  if (busy) return;
  busy = true;
  try {
    const r = await p;
    view = r.formation;
    draft = null;
    held = null;
    store.setChar(r.character);
    toast(r.message);
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Something went wrong');
  } finally {
    busy = false;
    redraw();
  }
}

let seenKey = '';
export function formationPanel(c: CharacterView, redraw: () => void) {
  // refetch when the team or levels change (a capture, a level up, a pet moved to the den)
  const key = `${c.level}|${c.team.map((p) => `${p.id}:${p.level}:${p.hp > 0 ? 1 : 0}`).join(',')}`;
  if ((!view || key !== seenKey) && !loading) {
    loading = true;
    seenKey = key;
    api.formation().then((r) => { view = r.formation; loading = false; redraw(); }).catch(() => { loading = false; toast('Could not load formations'); });
  }
  if (!view) return [h('p', { class: 'muted' }, 'Loading…')];
  const v = view;
  const fid = focus && v.formations.some((f) => f.id === focus) ? focus : v.active;
  const f = v.formations.find((x) => x.id === fid)!;
  const team = c.team;
  const tooStrong = (lv: number) => lv > c.level + FORMATION_LEVEL_GAP;

  // current placement: unsaved draft, else what is saved, else the live line-up (active formation only)
  const saved = v.place[f.id];
  const auto: Record<string, string> = {};
  if (f.id === v.active) {
    auto[v.lineup.charCell] = 'c';
    for (const p of v.lineup.pets) auto[p.cell] = p.id;
  } else if (f.learned) {
    auto[f.cells.find((x) => x % 3 === 0) ?? f.cells[0]] = 'c';
  }
  const place: Record<string, string> = draft ?? (saved ? { ...saved } : auto);
  const placedPets = Object.values(place).filter((x) => x !== 'c').length;
  const who = (id: string) => (id === 'c' ? null : team.find((p) => p.id === id));
  const dirty = draft !== null;

  const setDraft = (next: Record<string, string>) => { draft = next; redraw(); };
  const clickCell = (cell: number) => {
    if (!f.learned) return;
    const key = String(cell);
    const next = { ...place };
    if (held) {
      // move the held one here; whoever stood here swaps to the held one's old spot (if any)
      const from = Object.keys(next).find((k) => next[k] === held);
      const there = next[key];
      if (held !== 'c' && !from && !(there && there !== 'c') && placedPets >= f.slots) { toast(`This formation holds ${f.slots} pets at its level`); return; }
      if (from) delete next[from];
      if (there && from) next[from] = there;
      else if (there === 'c') { toast('Move yourself first, or place the pet in another spot'); return; }
      next[key] = held;
      held = null;
      setDraft(next);
    } else if (next[key]) {
      held = next[key];
      redraw();
    }
  };
  const pick = (id: string) => { held = held === id ? null : id; redraw(); };
  const remove = (id: string) => {
    const next = { ...place };
    for (const k of Object.keys(next)) if (next[k] === id) delete next[k];
    held = null;
    setDraft(next);
  };
  const autoFill = () => {
    const next = { ...place };
    if (!Object.values(next).includes('c')) {
      const charSpot = f.cells.find((x) => !next[x] && x % 3 === 0) ?? f.cells.find((x) => !next[x]) ?? f.cells[0];
      next[charSpot] = 'c';
    }
    const openSpots = f.cells.filter((x) => !next[x]).sort((a, b) => (b % 3) - (a % 3));
    let count = Object.values(next).filter((x) => x !== 'c').length;
    for (const p of team) {
      if (count >= f.slots || !openSpots.length) break;
      if (tooStrong(p.level) || p.hp <= 0 || Object.values(next).includes(p.id)) continue;
      const cell = openSpots.shift()!;
      next[cell] = p.id;
      count++;
    }
    held = null;
    setDraft(next);
  };

  const board = h('div', { class: 'fm-board', role: 'grid', 'aria-label': `${f.name} formation grid. Left is your back line, right is the front line, nearest the enemy.` },
    ...[0, 1, 2].map((r) => h('div', { class: 'fm-row', role: 'row' }, ...[0, 1, 2].map((col) => {
      const cell = r * 3 + col;
      const open = f.cells.includes(cell);
      const occ = place[cell];
      const p = occ ? who(occ) : null;
      const label = !open ? 'closed' : occ === 'c' ? `you (${c.name})` : p ? `${p.nickname || p.name} Lv ${p.level}` : 'empty';
      return h('button', {
        class: `fm-cell${open ? ' open' : ''}${occ && occ === held ? ' held' : ''}${held && open ? ' target' : ''}`,
        role: 'gridcell', disabled: !open || !f.learned || busy,
        'aria-label': `${['Back', 'Middle', 'Front'][col]} line, row ${r + 1}: ${label}`,
        onclick: () => clickCell(cell),
      },
      occ === 'c' ? h('span', { class: 'fm-who' }, svg(portraitSvg(c.appearance, c.classId as ClassId, 44)))
        : p ? h('span', { class: 'fm-who' }, svg(creatureSvg(p.speciesId, { size: 56 })), h('small', {}, `Lv ${p.level}`)) : null);
    }))));

  const grades = h('div', { class: 'fm-grades' },
    h('h3', {}, f.name),
    ...FORMATION_STATS.map((s) => h('div', { class: 'fm-grade' },
      h('span', {}, FORMATION_STAT_NAMES[s]),
      h('b', { style: `color:${GRADE_COLOR[f.grades[s]]}` }, f.grades[s]),
      h('small', { class: 'num' }, fmt(s, f.bonus[s])))));

  const list = h('ul', { class: 'fm-list', 'aria-label': 'Formations' }, ...v.formations.map((x) => {
    const locked = c.level < x.minLevel;
    return h('li', {},
      h('button', {
        class: `fm-pick${x.id === fid ? ' on' : ''}`, 'aria-pressed': String(x.id === fid),
        onclick: () => { if (x.id !== fid) { focus = x.id; draft = null; held = null; redraw(); } },
      },
      h('span', { class: 'fm-mini', 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, (_, i) => h('i', { class: x.cells.includes(i) ? 'on' : '' }))),
      h('span', {}, h('b', {}, x.name, x.id === v.active ? h('span', { class: 'fm-use' }, 'In use') : null),
        h('small', {}, x.learned ? `Level ${x.level}` : locked ? `Needs Lv ${x.minLevel}` : 'Not learned'),
        h('small', { class: 'fm-letters' }, FORMATION_STATS.map((s) => x.grades[s]).join(' ')))));
  }));

  const gold = c.wallet.gold ?? 0;
  const hasEmptyPetSpot = f.learned && placedPets < f.slots && team.some((p) => !tooStrong(p.level) && p.hp > 0 && !Object.values(place).includes(p.id));
  const actions = h('div', { class: 'fm-actions' },
    f.learned && f.id !== v.active ? h('button', { class: 'btn', disabled: busy, onclick: () => act(api.formationUse(f.id), redraw) }, 'Use this formation') : null,
    hasEmptyPetSpot ? h('button', { class: 'btn', disabled: busy, onclick: autoFill }, 'Fill empty spots') : null,
    f.learned && dirty ? h('button', { class: 'btn', disabled: busy || !Object.values(place).includes('c'), onclick: () => act(api.formationPlace(f.id, place), redraw) }, 'Save placement') : null,
    f.learned && dirty ? h('button', { class: 'btn ghost', onclick: () => { draft = null; held = null; redraw(); } }, 'Undo') : null,
    !f.learned ? h('button', {
      class: 'btn', disabled: busy || c.level < f.minLevel || gold < (f.learnCost ?? 0), onclick: () => act(api.formationUpgrade(f.id), redraw),
    }, c.level < f.minLevel ? `Learn at Lv ${f.minLevel}` : `Learn · 🪙 ${f.learnCost?.toLocaleString()}`) : null,
    f.next ? h('button', {
      class: 'btn dark', disabled: busy || gold < f.next.cost, onclick: () => act(api.formationUpgrade(f.id), redraw),
      title: `Level ${f.level + 1}: ${FORMATION_STATS.map((s) => `${FORMATION_STAT_NAMES[s]} ${fmt(s, f.next!.bonus[s])}`).join(', ')}${f.next.slots > f.slots ? ', +1 pet slot' : ''}`,
    }, `Upgrade to Lv ${f.level + 1}${f.next.slots > f.slots ? ' · +1 pet' : ''} · 🪙 ${f.next.cost.toLocaleString()}`) : f.learned ? h('span', { class: 'muted' }, 'Max level') : null);

  const roster = h('ul', { class: 'fm-roster', 'aria-label': 'Your team' },
    h('li', {}, h('button', { class: `fm-chip${held === 'c' ? ' on' : ''}`, disabled: !f.learned, onclick: () => pick('c') },
      h('span', { class: 'fm-face' }, svg(portraitSvg(c.appearance, c.classId as ClassId, 32))), h('span', {}, h('b', {}, c.name), h('small', {}, 'You')))),
    ...team.map((p) => {
      const strong = tooStrong(p.level);
      const isPlaced = Object.values(place).includes(p.id);
      return h('li', {}, h('button', {
        class: `fm-chip${held === p.id ? ' on' : ''}${isPlaced ? ' placed' : ''}`, disabled: !f.learned || strong,
        title: strong ? `More than ${FORMATION_LEVEL_GAP} levels above you, so it cannot join battles` : undefined,
        onclick: () => pick(p.id),
      },
      h('span', { class: 'fm-face' }, svg(creatureSvg(p.speciesId, { size: 36 }))),
      h('span', {}, h('b', {}, p.nickname || p.name), h('small', {}, strong ? `Lv ${p.level} · too strong` : p.hp <= 0 ? `Lv ${p.level} · fainted` : `Lv ${p.level}${isPlaced ? ' · placed' : ''}`))),
      isPlaced ? h('button', { class: 'fm-x', 'aria-label': `Take ${p.nickname || p.name} out`, onclick: () => remove(p.id) }, '✕') : null);
    }));

  return [
    h('div', { class: 'fm-top' }, list,
      h('div', { class: 'fm-main' },
        h('div', { class: 'fm-stage' }, board, grades),
        h('p', { class: 'fm-blurb muted' }, f.blurb),
        actions,
        f.learned ? h('section', { class: 'sect fm-team-sect' },
          h('h3', {}, `Your team · ${placedPets}/${f.slots} pets`),
          h('p', { class: 'muted fm-help' }, held
            ? 'Now tap a green spot on the grid.'
            : 'Tap a pet below, then tap an empty green spot on the grid. Tap someone on the grid to move them.'),
          roster) : null)),
    h('ul', { class: 'fm-notes muted' },
      h('li', {}, 'Front line (right) gets +8% defense. Back line (left) gets +6% offense.'),
      h('li', {}, 'Upgrading raises every bonus and opens pet spots: 1 pet at Lv 1, 2 at Lv 2, 3 at Lv 3, 4 at Lv 4. A pet that faints stays down until the battle ends.'),
      h('li', {}, `A pet more than ${FORMATION_LEVEL_GAP} levels above you cannot join the battle.`)),
  ];
}
