/**
 * Classic MMORPG Target Frame & Player Inspect Modal.
 * Clicking another tamer on the map targets them at the top of the screen; clicking Inspect (or tapping
 * a targeted tamer again) opens their full equipment, active creature team, stats, and 1-click social actions.
 */
import { CLASSES, ITEMS, RARITY_INFO, SPECIES, type ClassId } from '@wildbond/shared';
import { api, ApiError } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { portraitSvg } from '../art/portrait';
import { h, svg, toast } from '../dom';
import { net, type Presence } from '../net';
import { store } from '../store';
import { closeModal, modal } from './panels';
import { socialHooks, tradeModal } from './social';

export async function inviteToParty(name: string) {
  try {
    const r = await api.partyInvite(name);
    net.setParty(r);
    if (r.message) toast(r.message);
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Could not send party invite');
  }
}

export async function inspectPlayerModal(name: string) {
  try {
    const { player: p } = await api.inspectPlayer(name);
    const me = store.char;
    const isMe = me?.id === p.id;
    const map = me ? store.data.maps[me.mapId] : undefined;
    const inDuelRing = (() => {
      const d = map?.duel;
      const other = net.others.get(p.id);
      if (!me || !d || !other || other.mapId !== me.mapId) return false;
      const inside = (x: number, y: number) => x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1;
      return inside(me.x, me.y) && inside(other.x, other.y) && !other.battle;
    })();

    const slots: ['weapon' | 'armor' | 'accessory', string, string][] = [
      ['weapon', '⚔ Weapon', 'None equipped'],
      ['armor', '🛡 Armor', 'None equipped'],
      ['accessory', '💍 Accessory', 'None equipped'],
    ];

    const gearCards = h('div', { class: 'inspect-gear' }, ...slots.map(([slot, label, empty]) => {
      const eq = p.equipment[slot];
      const def = eq ? ITEMS[eq.itemId] : undefined;
      const rar = def?.rarity ? RARITY_INFO[def.rarity] : undefined;
      return h('div', { class: `inspect-slot${eq ? ' filled' : ''}`, style: rar ? `border-color:${rar.color}88` : '' },
        h('small', { class: 'muted' }, label),
        def
          ? h('b', { style: rar ? `color:${rar.color}` : '' }, `${def.name}${eq!.enhance ? ` +${eq!.enhance}` : ''}`)
          : h('span', { class: 'muted' }, empty));
    }));

    const teamCards = p.team.length
      ? h('div', { class: 'inspect-team' }, ...p.team.map((cr) => {
        const sp = SPECIES[cr.speciesId];
        const rar = sp ? RARITY_INFO[sp.rarity] : undefined;
        return h('div', { class: 'inspect-pet', style: rar ? `border-color:${rar.color}66` : '' },
          h('div', { class: 'inspect-pet-art' }, svg(creatureSvg(cr.speciesId, { size: 64 }))),
          h('b', {}, cr.name),
          h('small', {}, `Lv.${cr.level}${cr.awakening ? ` ★${cr.awakening}` : ''}`));
      }))
      : h('p', { class: 'muted' }, 'No creatures on active team.');

    const actions = isMe ? null : h('div', { class: 'inspect-actions' },
      h('button', { class: 'btn small', onclick: () => { closeModal(); void inviteToParty(p.name); } }, '⚔ Invite to Party'),
      h('button', { class: 'btn small dark', disabled: !p.online, onclick: () => { closeModal(); socialHooks.whisper(p.name); } }, '💬 Whisper'),
      h('button', { class: 'btn small dark', onclick: async () => {
        try {
          const r = await api.addFriend(p.name);
          net.setSocial(r.social);
          if (r.message) toast(r.message);
        } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not add friend'); }
      } }, '➕ Add Friend'),
      h('button', { class: 'btn small dark', onclick: () => { closeModal(); tradeModal(p.name); } }, '⚖ Trade'),
      inDuelRing ? h('button', { class: 'btn small', onclick: async () => {
        closeModal();
        try {
          const r = await api.duelChallenge(p.name);
          toast(r.message);
        } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not challenge'); }
      } }, '⚔ Duel') : null);

    modal(`${p.name} · Lv.${p.level} ${p.className}`, [
      h('div', { class: 'inspect-head' },
        h('div', { class: 'inspect-pf' }, svg(portraitSvg(p.appearance, p.classId as ClassId, 78))),
        h('div', { class: 'inspect-meta' },
          h('div', { class: 'inspect-title-row' },
            h('span', { class: `dot ${p.online ? 'on' : ''}` }),
            h('b', {}, p.name),
            p.title ? h('span', { class: 'inspect-title' }, `« ${p.title} »`) : null,
            p.guild ? h('span', { class: 'inspect-guild' }, `‹${p.guild.name}›`) : null),
          h('small', { class: 'muted' }, `${p.online ? `Online in ${p.mapName}` : `Last seen in ${p.mapName}`} · Combat Power ${p.power.toLocaleString()}`),
          h('div', { class: 'inspect-stats' },
            h('span', {}, `HP ${p.stats.hp}`),
            h('span', {}, `ATK ${p.stats.atk}`),
            h('span', {}, `DEF ${p.stats.def}`),
            h('span', {}, `SPD ${p.stats.spd}`),
            h('span', {}, `Won ${p.record.won}`),
            h('span', {}, `Bonded ${p.record.caught}`)))),
      h('h4', { class: 'inspect-sub' }, 'Equipped Gear'),
      gearCards,
      h('h4', { class: 'inspect-sub' }, 'Active Team'),
      teamCards,
      actions,
    ], [['Close', 'ghost', closeModal]]);
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Could not inspect tamer');
  }
}

export class TargetFrame {
  private el = h('aside', { class: 'target-frame frame', 'aria-label': 'Selected tamer', hidden: true });
  private selectedId: string | null = null;

  constructor(stage: HTMLElement) {
    stage.append(this.el);
    net.on('players', () => this.sync());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.selectedId && !document.querySelector('.modal-bg')) {
        this.clear();
      }
    });
  }

  get currentId() { return this.selectedId; }

  select(p: Presence) {
    if (this.selectedId === p.id) {
      void inspectPlayerModal(p.name);
      return;
    }
    this.selectedId = p.id;
    this.render(p);
  }

  clear() {
    this.selectedId = null;
    this.el.hidden = true;
    this.el.replaceChildren();
  }

  private sync() {
    if (!this.selectedId) return;
    const p = net.others.get(this.selectedId);
    if (!p || p.mapId !== store.char?.mapId) {
      this.clear();
      return;
    }
    this.render(p);
  }

  private render(p: Presence) {
    this.el.hidden = false;
    const clsName = CLASSES[p.classId as ClassId]?.name ?? p.classId;
    this.el.replaceChildren(
      h('div', { class: 'tf-pf', onclick: () => void inspectPlayerModal(p.name), title: 'Inspect tamer' },
        svg(portraitSvg(p.appearance, p.classId as ClassId, 46)),
        h('b', { class: 'tf-lv' }, String(p.level))),
      h('div', { class: 'tf-body' },
        h('div', { class: 'tf-name' },
          h('b', {}, p.name),
          p.guild ? h('small', { class: 'tf-guild' }, `‹${p.guild}›`) : h('small', {}, clsName)),
        h('div', { class: 'tf-btns' },
          h('button', { class: 'btn small', onclick: () => void inspectPlayerModal(p.name) }, 'Inspect'),
          h('button', { class: 'btn small dark', onclick: () => void inviteToParty(p.name) }, 'Party'),
          h('button', { class: 'btn small dark', onclick: () => socialHooks.whisper(p.name) }, 'Whisper'))),
      h('button', { class: 'tf-close', 'aria-label': 'Clear target', onclick: () => this.clear() }, '✕'),
    );
  }
}
