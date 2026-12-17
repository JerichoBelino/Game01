/**
 * Classic MMORPG Party HUD Frame (under the top-left hero plate).
 * Shows incoming party invites and live portraits, levels, HP bars, and map status for up to 3 party members.
 */
import type { ClassId } from '@wildbond/shared';
import { api, ApiError, type BattleView } from '../api';
import { portraitSvg } from '../art/portrait';
import { h, svg, toast } from '../dom';
import { net } from '../net';
import { store } from '../store';
import { inspectPlayerModal } from './inspect';
import { coopModal } from './coop';

export class PartyHud {
  private el = h('aside', { class: 'party-hud', 'aria-label': 'Party' });

  constructor(stage: HTMLElement, private onBattle?: (b: BattleView) => void) {
    this.el.hidden = true;
    stage.append(this.el);
    net.on('party', () => this.render());
    store.onChange(() => this.render());
    this.render();
  }

  private async act(fn: () => Promise<unknown>) {
    try {
      const r = await fn() as { party: NonNullable<typeof net.party>['party']; invites: NonNullable<typeof net.party>['invites']; message?: string };
      net.setParty(r);
      if (r.message) toast(r.message);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Party action failed');
    }
  }

  private render() {
    const state = net.party;
    const me = store.char;
    if (!state || !me || (!state.party && !state.invites.length)) {
      this.el.hidden = true;
      this.el.replaceChildren();
      return;
    }
    this.el.hidden = false;
    const nodes: HTMLElement[] = [];

    for (const inv of state.invites) {
      nodes.push(h('div', { class: 'party-invite frame' },
        h('div', { class: 'party-inv-text' },
          h('b', {}, `⚔ ${inv.fromName}`),
          h('small', {}, `Lv.${inv.fromLevel} invites you to a Party`)),
        h('div', { class: 'party-inv-btns' },
          h('button', { class: 'btn small', onclick: () => void this.act(() => api.partyAccept(inv.fromId)) }, 'Accept'),
          h('button', { class: 'btn small dark', onclick: () => void this.act(() => api.partyDecline(inv.fromId)) }, 'Decline'))));
    }

    if (state.party) {
      const mates = state.party.members.filter((m) => m.id !== me.id);
      const sameMap = mates.filter((m) => m.mapId === me.mapId).length;
      nodes.push(h('div', { class: 'party-box frame' },
        h('div', { class: 'party-head' },
          h('span', { class: 'party-title' }, `⚔ Party (${state.party.members.length}/3)`),
          sameMap > 0 ? h('span', { class: 'party-bonus', title: 'Party Bond XP bonus active on this map' }, '+15% XP') : null,
          this.onBattle ? h('button', { class: 'party-leave', title: 'Open Co-Op Party Raids', onclick: () => coopModal(this.onBattle!) }, 'Co-Op') : null,
          h('button', { class: 'party-leave', title: 'Leave party', onclick: () => void this.act(() => api.partyLeave()) }, 'Leave')),
        ...mates.map((m) => {
          const pct = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));
          const here = m.mapId === me.mapId;
          return h('div', { class: 'party-mate', onclick: () => void inspectPlayerModal(m.name), title: `Inspect ${m.name}` },
            h('div', { class: 'pm-pf' },
              svg(portraitSvg(m.appearance, m.classId as ClassId, 38)),
              h('b', { class: 'pm-lv' }, String(m.level))),
            h('div', { class: 'pm-info' },
              h('div', { class: 'pm-name' },
                m.leader ? h('span', { class: 'pm-crown', title: 'Party Leader' }, '♛ ') : null,
                h('b', {}, m.name),
                h('small', { class: here ? 'here' : '' }, here ? 'Here' : m.mapName)),
              h('div', { class: 'bar hp pm-hp' }, h('i', { style: `width:${pct}%` }))));
        })));
    }

    this.el.replaceChildren(...nodes);
  }
}
