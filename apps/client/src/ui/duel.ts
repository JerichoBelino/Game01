/**
 * Duels on the client: the panel that appears while you stand in a map's Duel Grounds (who else is there,
 * with a Challenge button each), and the pop-up when someone challenges you.
 */
import { api, ApiError, type BattleView, type MapView } from '../api';
import { h, toast } from '../dom';
import { net } from '../net';
import { store } from '../store';
import { closeModal, modal, modalOpen } from './panels';

const inside = (d: NonNullable<MapView['duel']>, x: number, y: number) => x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1;

export class DuelPanel {
  private el = h('section', { class: 'duel-panel frame', 'aria-label': 'Duel Grounds', hidden: true });
  private key = '';
  private sent = new Map<string, number>();

  constructor(stage: HTMLElement, private startBattle: (b: BattleView) => void) {
    stage.append(this.el);
    net.on('players', () => this.refresh());
    net.on('duel:declined', (d) => { toast(`${(d as { name: string }).name} declined your duel.`); this.key = ''; this.refresh(); });
    net.on('duel:start', (d) => { this.startBattle((d as { battle: BattleView }).battle); });
    net.on('duel:invite', (d) => this.invite(d as { from: { id: string; name: string; level: number }; expires: number }));
  }

  /** Shows or hides the panel for where the character stands now. */
  refresh() {
    const c = store.char;
    const m = c ? store.data.maps[c.mapId] : undefined;
    const d = m?.duel;
    if (!c || !d || !inside(d, c.x, c.y) || store.battle) { this.el.hidden = true; this.key = ''; return; }
    const here = [...net.others.values()].filter((p) => p.mapId === c.mapId && inside(d, p.x, p.y));
    const key = `${d.name}#` + here.map((p) => `${p.id}:${p.battle}:${this.sent.has(p.id)}`).join('|');
    this.el.hidden = false;
    if (key === this.key) return;
    this.key = key;
    this.el.replaceChildren(
      h('h3', {}, `⚔ ${d.name}`),
      here.length ? h('ul', {}, ...here.map((p) => {
        const waiting = (this.sent.get(p.id) ?? 0) > Date.now();
        return h('li', {},
          h('span', {}, h('b', {}, p.name), h('small', {}, ` Lv ${p.level}`)),
          p.battle ? h('small', { class: 'muted' }, 'in a battle')
            : h('button', { class: 'btn small', disabled: waiting, onclick: () => void this.challenge(p.id, p.name) }, waiting ? 'Asked…' : 'Challenge'));
      })) : h('p', { class: 'muted' }, 'No one else is here. Ask a friend to step in, then challenge them.'),
    );
  }

  private async challenge(id: string, name: string) {
    try {
      const r = await api.duelChallenge(name);
      toast(r.message);
      this.sent.set(id, Date.now() + 30_000);
      setTimeout(() => { this.sent.delete(id); this.key = ''; this.refresh(); }, 30_000);
      this.key = '';
      this.refresh();
    } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not send the challenge'); }
  }

  private invite(d: { from: { id: string; name: string; level: number }; expires: number }) {
    if (modalOpen() || store.battle) { void api.duelDecline(d.from.id).catch(() => {}); return; }
    let answered = false;
    const answer = async (yes: boolean) => {
      answered = true;
      closeModal();
      try {
        if (!yes) { await api.duelDecline(d.from.id); return; }
        const r = await api.duelAccept(d.from.id);
        this.startBattle(r.battle);
      } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not answer the challenge'); }
    };
    modal('Duel challenge!', [
      h('p', { style: 'margin:0' }, `${d.from.name} (Lv ${d.from.level}) challenges you to a duel.`),
      h('p', { class: 'muted', style: 'margin:0' }, 'Your hero and formation pets against theirs, both at full strength. No gold or XP is won or lost.'),
    ], [['Decline', 'ghost', () => void answer(false)], ['Fight!', 'primary', () => void answer(true)]]);
    setTimeout(() => { if (!answered) { closeModal(); toast(`${d.from.name}'s challenge ran out.`); } }, Math.max(1000, d.expires - Date.now()));
  }
}
