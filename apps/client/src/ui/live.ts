/** Phase 7 screens: dungeon gates, the achievements panel, world event banner and unlock pop-ups. */
import { ACHIEVEMENTS, ITEMS, SPECIES, type WorldEvent } from '@wildbond/shared';
import { api, ApiError, type BattleView, type CharacterView } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { h, svg, toast } from '../dom';
import { net } from '../net';
import { store } from '../store';
import { closeModal, modal } from './panels';

const itemList = (items: [string, number][]) => items.map(([id, n]) => `${n}× ${ITEMS[id]?.name ?? id}`);

// ------------------------------------------------------------------ dungeons
export async function dungeonModal(id: string, start: (b: BattleView) => void) {
  let d;
  try { d = (await api.dungeon(id)).dungeon; } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not open the gate'); return; }
  const c = store.char!;
  const low = c.level < d.requiredLevel;
  const team = c.team.filter((p) => p.hp > 0).length;
  const enter = async () => {
    try {
      const r = await api.enterDungeon(id);
      closeModal();
      store.setChar(r.character);
      start(r.battle);
    } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not enter'); }
  };
  modal(d.name, [
    h('p', { class: 'muted', style: 'margin:0' }, d.desc),
    h('div', { class: 'dun-meta' },
      h('span', {}, `Level ${d.requiredLevel}+`),
      h('span', {}, `Entries today: ${d.entriesLeft}/${d.dailyLimit}`),
      h('span', {}, d.cleared ? '✔ Cleared before' : `Best: stage ${d.bestStage}/${d.stages.length}`)),
    h('ol', { class: 'dun-stages' }, ...d.stages.map((s, i) => h('li', { class: i < d.bestStage ? 'done' : '' },
      h('b', {}, s.name),
      h('span', { class: 'dun-foes' }, ...s.enemies.map(([sp, lv]) => h('span', { class: 'foe', title: `${SPECIES[sp].name} Lv ${lv}` }, svg(creatureSvg(sp)), h('small', {}, `${lv}`)))),
      h('small', { class: 'muted' }, [`${s.rewards.gold} gold`, ...itemList(s.rewards.items ?? [])].join(' · '))))),
    h('p', { class: 'qreward' }, h('b', {}, 'Clear reward: '), [`${d.clear.gold} gold`, `${d.clear.gems} gems`, ...itemList(d.clear.items)].join(' · ')),
    d.cleared ? null : h('p', { class: 'qreward' }, h('b', {}, 'First clear bonus: '), [`${d.firstClear.gems} gems`, ...itemList(d.firstClear.items)].join(' · ')),
    h('p', { class: 'muted', style: 'margin:0;font-size:13px' }, 'Your HP carries over between stages. You can\'t flee or bond creatures inside, and leaving ends the run (the entry is used).'),
    team ? null : h('p', { style: 'margin:0;color:#ff9a85' }, 'Your team needs rest first. Visit the spring.'),
  ], [['Not now', 'ghost', closeModal], [low ? `Needs level ${d.requiredLevel}` : d.entriesLeft ? 'Enter' : 'No entries left', 'primary', () => { if (!low && d.entriesLeft) void enter(); }]]);
}

/** Between stages: go on, or climb out. */
export function runModal(c: CharacterView, start: (b: BattleView) => void) {
  const [id, stage] = String(c.flags.dun ?? '').split(':');
  const name = store.data.maps[c.mapId]?.npcs.find((n) => n.dungeonId === id)?.name ?? 'the dungeon';
  modal(name, [
    h('p', { style: 'margin:0' }, `You stand at the way down to stage ${Number(stage) + 1}.`),
    h('p', { class: 'muted', style: 'margin:0' }, `HP ${c.hp}/${c.stats.hp} · team ${c.team.map((p) => `${p.name} ${p.hp}/${p.stats.hp}`).join(', ')}`),
  ], [['Leave dungeon', 'ghost', () => void leaveDungeon()], ['Next stage', 'primary', () => void nextStage(start)]]);
}

export async function nextStage(start: (b: BattleView) => void) {
  try {
    const r = await api.continueDungeon();
    closeModal();
    store.setChar(r.character);
    start(r.battle);
  } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not go on'); }
}

export async function leaveDungeon() {
  try {
    const r = await api.leaveDungeon();
    closeModal();
    store.setChar(r.character);
    toast(r.message);
  } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not leave'); }
}

// ------------------------------------------------------------------ achievements
let list: { id: string; value: number; target: number; unlockedAt: string | null }[] | null = null;
let loading = false;
export function resetAwards() { list = null; }

export function awardsPanel(_c: CharacterView, redraw: () => void) {
  if (!list && !loading) {
    loading = true;
    api.achievements().then((r) => { list = r.achievements; loading = false; redraw(); }).catch(() => { loading = false; });
  }
  if (!list) return [h('p', { class: 'muted' }, 'Loading…')];
  const got = list.filter((a) => a.unlockedAt).length;
  const byId = new Map(list.map((a) => [a.id, a]));
  const rows = [...ACHIEVEMENTS].sort((a, b) => Number(!!byId.get(b.id)?.unlockedAt) - Number(!!byId.get(a.id)?.unlockedAt) || (byId.get(b.id)!.value / b.target) - (byId.get(a.id)!.value / a.target));
  return [
    h('p', { class: 'muted', style: 'margin:0' }, `${got} of ${ACHIEVEMENTS.length} unlocked. Each one pays gems once.`),
    h('ul', { class: 'awards' }, ...rows.map((a) => {
      const p = byId.get(a.id)!;
      const done = !!p.unlockedAt;
      return h('li', { class: done ? 'done' : '' },
        h('span', { class: 'aw-icon', 'aria-hidden': 'true' }, a.icon),
        h('div', {}, h('b', {}, a.name), h('small', {}, a.desc),
          done ? h('small', { class: 'aw-date' }, `Unlocked ${new Date(p.unlockedAt!).toLocaleDateString()}`)
            : h('div', { class: 'aw-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(a.target), 'aria-valuenow': String(p.value) },
              h('i', { style: `width:${(p.value / a.target) * 100}%` }), h('span', {}, `${p.value.toLocaleString()} / ${a.target.toLocaleString()}`))),
        h('span', { class: 'aw-gems' }, `💎 ${a.gems}`));
    })),
  ];
}

/** Pop-up for each newly unlocked achievement (sent live by the server). */
export function watchAchievements(onUnlock: () => void) {
  net.on('achievement', (d) => {
    const got = d as { id: string; name: string; gems: number; icon: string }[];
    list = null;
    onUnlock();
    got.forEach((a, i) => setTimeout(() => {
      const el = h('div', { class: 'aw-pop frame', role: 'status' }, h('span', { class: 'aw-icon' }, a.icon), h('div', {}, h('small', {}, 'Achievement unlocked'), h('b', {}, a.name)), h('span', { class: 'aw-gems' }, `+💎 ${a.gems}`));
      (document.querySelector('.stage') ?? document.body).append(el);
      setTimeout(() => el.remove(), 4200);
    }, i * 1500));
  });
}

// ------------------------------------------------------------------ world events
export class EventBanner {
  private el = h('div', { class: 'event-pill', role: 'status' });
  constructor(stage: HTMLElement) {
    stage.append(this.el);
    store.onChange(() => this.render());
    this.render();
    setInterval(() => this.render(), 60_000);
  }
  private render() {
    const evs = (store.char?.events ?? []) as WorldEvent[];
    const now = Date.now();
    const live = evs.filter((e) => Date.parse(e.startsAt) <= now && Date.parse(e.endsAt) > now);
    this.el.hidden = !live.length;
    this.el.replaceChildren(...live.map((e) => {
      const left = Math.max(0, Date.parse(e.endsAt) - now);
      const hrs = Math.floor(left / 36e5), mins = Math.floor((left % 36e5) / 6e4);
      return h('span', { class: `ev ev-${e.kind}`, title: e.desc }, h('b', {}, `✦ ${e.name}`), ` ${e.desc} `, h('small', {}, `${hrs}h ${mins}m left`));
    }));
  }
}
