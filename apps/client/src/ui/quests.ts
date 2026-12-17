import { ITEMS } from '@wildbond/shared';
import { api, ApiError, type CharacterView, type QuestLogEntry, type QuestOffer, type QuestUpdate } from '../api';
import { h, toast } from '../dom';
import { store } from '../store';
import { closeModal, modal } from './panels';
import { currentGoal, onGoal, type Goal } from './guide';
import { bountySection } from './bounties';

const KIND: Record<QuestLogEntry['kind'], [string, string]> = { main: ['Main', '#f2c25c'], side: ['Side', '#7fc8f0'], daily: ['Daily', '#9be07a'] };
const kindChip = (k: QuestLogEntry['kind']) => h('span', { class: 'qkind', style: `--c:${KIND[k][1]}` }, KIND[k][0]);

function rewardLine(r: QuestOffer['rewards']) {
  const parts = [`${r.xp} XP`, `${r.gold} gold`, ...(r.gems ? [`${r.gems} gems`] : []), ...(r.items ?? []).map(([i, n]) => `${n}× ${ITEMS[i]?.name ?? i}`), ...(r.title ? [`title « ${r.title} »`] : [])];
  return h('p', { class: 'qreward' }, h('b', {}, 'Rewards: '), parts.join(' · '));
}

// ------------------------------------------------------------------ quest log drawer
export function questPanel(c: CharacterView, redraw: () => void) {
  const active = c.quests.filter((q) => q.status === 'active').sort((a, b) => order(a) - order(b));
  const done = c.quests.filter((q) => q.status === 'completed');
  const today = new Date().toISOString().slice(0, 10);
  return [
    bountySection(redraw),
    h('section', { class: 'sect' },
      h('h3', {}, `Active (${active.length})`),
      active.length
        ? h('div', { class: 'qlist' }, ...active.map((q) => h('article', { class: `qcard${q.ready ? ' ready' : ''}` },
          h('header', {}, kindChip(q.kind), h('b', {}, q.title)),
          h('p', { class: 'muted' }, q.summary),
          h('ul', { class: 'qobj' }, ...q.objectives.map((o) => h('li', { class: o.have >= o.need ? 'ok' : '' }, `${o.have >= o.need ? '✔' : '•'} ${o.text}`, o.need > 1 ? h('span', {}, ` ${o.have}/${o.need}`) : null))),
          q.ready ? h('p', { class: 'qready' }, `Complete! Return to ${q.turnIn}.`) : null,
          rewardLine(q.rewards),
          q.kind !== 'main' ? h('button', { class: 'btn small ghost', onclick: () => void abandon(q) }, 'Abandon') : null)))
        : h('p', { class: 'muted' }, 'No active quests. Look for ❗ above villagers\' heads.')),
    done.length ? h('section', { class: 'sect' },
      h('h3', {}, `Completed (${done.length})`),
      h('ul', { class: 'qdone' }, ...done.map((q) => h('li', {}, kindChip(q.kind), ' ', q.title, q.kind === 'daily' ? h('small', { class: 'muted' }, q.day === today ? '  done today' : '  available again') : null)))) : null,
  ];
}
const order = (q: QuestLogEntry) => (q.ready ? 0 : 1) * 10 + ({ main: 0, side: 1, daily: 2 })[q.kind];

async function abandon(q: QuestLogEntry) {
  modal('Abandon quest?', [h('p', { style: 'margin:0' }, `Give up “${q.title}”? Progress is lost, but you can pick it up again from ${q.turnIn}.`)], [
    ['Abandon', 'dark', async () => {
      closeModal();
      try { const r = await api.abandonQuest(q.id); store.setChar(r.character); toast(r.message); } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not abandon'); }
    }],
    ['Keep it', 'ghost', closeModal],
  ]);
}

// ------------------------------------------------------------------ offer
export function questOfferModal(o: QuestOffer, after?: () => void) {
  const done = () => { closeModal(); after?.(); };
  modal(o.title, [
    h('div', {}, kindChip(o.kind)),
    h('p', { style: 'margin:0' }, o.summary),
    h('ul', { class: 'qobj' }, ...o.objectives.map((t) => h('li', {}, `• ${t}`))),
    rewardLine(o.rewards),
  ], [
    ['Accept', 'primary', async () => {
      try {
        const r = await api.acceptQuest(o.id);
        store.setChar(r.character);
        toast(r.message);
      } catch (e) {
        toast(e instanceof ApiError ? e.message : 'Could not accept the quest');
      }
      done();
    }],
    ['Not now', 'ghost', done],
  ]);
}

// ------------------------------------------------------------------ waystone travel
export function travelModal(stones: { map: string; name: string; here: boolean }[], go: (map: string) => void) {
  modal('Waystone', [
    h('p', { class: 'muted', style: 'margin:0' }, 'The rune glows. Where do you want to go?'),
    h('ul', { class: 'items' }, ...stones.map((s) => h('li', {},
      h('div', {}, h('b', {}, s.name), h('small', {}, store.data.maps[s.map]?.name ?? s.map)),
      s.here ? h('small', { class: 'muted' }, 'You are here') : h('button', { class: 'btn small', onclick: () => { closeModal(); go(s.map); } }, 'Travel')))),
    stones.length < 2 ? h('p', { class: 'muted', style: 'margin:0' }, 'Touch other waystones on your travels to link them.') : null,
  ], [['Close', 'ghost', closeModal]]);
}

// ------------------------------------------------------------------ toasts + on-screen tracker
export function announceQuests(updates: QuestUpdate[] | undefined) {
  if (!updates?.length) return;
  const ready = updates.find((u) => u.ready);
  toast(`📜 ${(ready ?? updates[0]).text}`);
}

export class QuestTracker {
  el = h('div', { class: 'qtrack', 'aria-label': 'Quest tracker' });
  private goal: Goal | null = null;
  constructor(stage: HTMLElement) {
    stage.append(this.el);
    store.onChange(() => this.render());
    onGoal((g) => { this.goal = g; this.render(); });
    this.render();
  }
  show(v: boolean) { this.el.style.visibility = v ? '' : 'hidden'; }
  render() {
    const c = store.char;
    this.el.replaceChildren();
    const active = (c?.quests ?? []).filter((q) => q.status === 'active').sort((a, b) => order(a) - order(b)).slice(0, 3);
    if (!active.length) { this.el.hidden = true; return; }
    this.el.hidden = false;
    // the guide: what to do next and where, for the quest the gold arrow follows
    const g = this.goal?.quest === active[0].title ? this.goal : (c ? currentGoal(c) : null);
    const guide = g ? h('div', { class: 'qguide' },
      h('span', { class: 'qg-arrow', 'aria-hidden': 'true' }, '➤'),
      h('div', {}, h('b', {}, g.todo), h('small', {}, g.where || 'Follow the gold arrow'))) : '';
    this.el.append(h('div', { class: 'qtitle' }, 'Quests', h('kbd', {}, 'J')), guide,
      ...active.map((q) => h('div', { class: `qt${q.ready ? ' ready' : ''}` },
        h('b', {}, q.title),
        q.ready ? h('small', {}, `Return to ${q.turnIn}`)
          : q.objectives.filter((o) => o.have < o.need).slice(0, 2).map((o) => h('small', {}, o.need > 1 ? `${o.text} ${o.have}/${o.need}` : o.text)))));
  }
}
