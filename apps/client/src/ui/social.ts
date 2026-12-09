/** Social drawer (O): friends, guild, trades; and the window for making a trade offer. */
import { CLASSES, ITEMS, SPECIES, type ClassId } from '@wildbond/shared';
import { api, ApiError, type CharacterView, type Person, type SocialResult, type SocialView, type TradeBundle } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { h, svg, toast } from '../dom';
import { net } from '../net';
import { store } from '../store';
import { closeModal, modal } from './panels';

type Tab = 'friends' | 'guild' | 'trades';
let tab: Tab = 'friends';
let guildList: { name: string; members: number }[] | null = null;
let redrawDrawer: () => void = () => {};
/** Set by main.ts: opens the chat box on a whisper to someone. */
export const socialHooks = { whisper: (_name: string) => {} };

async function act(p: Promise<SocialResult>) {
  try {
    const r = await p;
    net.setSocial(r.social);
    store.setChar(r.character);
    if (r.message) toast(r.message);
    return true;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Something went wrong');
    return false;
  }
}

const dot = (p: Person) => h('span', { class: `dot ${p.online ? 'on' : ''}`, title: p.online ? 'Online' : 'Offline', 'aria-label': p.online ? 'online' : 'offline' });
const who = (p: Person) => h('div', {}, dot(p), ' ', h('b', {}, p.name), h('small', {}, `Lv ${p.level} ${CLASSES[p.classId as ClassId]?.name ?? ''}${p.online ? ` · ${store.data.maps[p.mapId]?.name ?? ''}` : ''}`));

export function socialPanel(c: CharacterView, redraw: () => void) {
  redrawDrawer = redraw;
  const s = net.social;
  const incomingTrades = s?.trades.filter((t) => !t.mine && t.status === 'pending').length ?? 0;
  const incomingFriends = s?.friends.filter((f) => f.status === 'incoming').length ?? 0;
  const badge = (n: number) => (n ? h('span', { class: 'badge' }, String(n)) : null);
  return [
    h('div', { class: 'tabs', role: 'tablist', style: 'grid-template-columns:repeat(3,1fr)' },
      ...([['friends', 'Friends', incomingFriends], ['guild', 'Guild', 0], ['trades', 'Trades', incomingTrades]] as [Tab, string, number][]).map(([t, l, n]) =>
        h('button', { role: 'tab', 'aria-selected': String(tab === t), onclick: () => { tab = t; if (t === 'guild') void loadGuilds(); redraw(); } }, l, badge(n)))),
    !s ? h('p', { class: 'muted' }, net.connected ? 'Loading…' : 'Connecting to the server…')
      : tab === 'friends' ? friendsTab(s) : tab === 'guild' ? guildTab(s, c) : tradesTab(s),
  ];
}

// ------------------------------------------------------------------ friends
function nameForm(placeholder: string, label: string, go: (name: string) => Promise<boolean>) {
  const input = h('input', { placeholder, 'aria-label': placeholder, maxlength: 20 });
  const f = h('form', { class: 'inline-form' }, input, h('button', { class: 'btn small', type: 'submit' }, label));
  f.addEventListener('submit', async (e) => { e.preventDefault(); if (input.value.trim() && await go(input.value.trim())) input.value = ''; });
  return f;
}

function friendsTab(s: SocialView) {
  const order = { incoming: 0, friend: 1, outgoing: 2 };
  const list = [...s.friends].sort((a, b) => order[a.status] - order[b.status] || Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  const online = list.filter((f) => f.status === 'friend' && f.online).length;
  return h('div', { class: 'sect' },
    nameForm('Tamer name', 'Add friend', (n) => act(api.addFriend(n))),
    h('p', { class: 'muted', style: 'margin:8px 0' }, `${list.filter((f) => f.status === 'friend').length} friends · ${online} online`),
    list.length ? h('ul', { class: 'items' }, ...list.map((f) => h('li', {}, who(f),
      h('div', { class: 'buyrow' }, ...(f.status === 'incoming'
        ? [h('button', { class: 'btn small', onclick: () => act(api.acceptFriend(f.id)) }, 'Accept'), h('button', { class: 'btn small dark', onclick: () => act(api.removeFriend(f.id)) }, 'Decline')]
        : f.status === 'outgoing'
          ? [h('small', { class: 'muted' }, 'Asked'), h('button', { class: 'btn small ghost', onclick: () => act(api.removeFriend(f.id)) }, 'Cancel')]
          : [
            h('button', { class: 'btn small dark', disabled: !f.online, title: f.online ? '' : 'Offline', onclick: () => socialHooks.whisper(f.name) }, 'Whisper'),
            h('button', { class: 'btn small dark', onclick: () => tradeModal(f.name) }, 'Trade'),
            h('button', { class: 'btn small ghost', 'aria-label': `Remove ${f.name}`, onclick: () => confirmThen(`Remove ${f.name} from your friends?`, () => act(api.removeFriend(f.id))) }, '✕'),
          ]))))) : h('p', { class: 'muted' }, 'No friends yet. Add someone by their tamer name.'));
}

function confirmThen(q: string, f: () => unknown) {
  modal('Are you sure?', [h('p', { style: 'margin:0' }, q)], [['Cancel', 'ghost', closeModal], ['Yes', 'primary', () => { closeModal(); f(); }]]);
}

// ------------------------------------------------------------------ guild
async function loadGuilds() {
  try { guildList = (await api.guilds()).guilds; redrawDrawer(); } catch { /* ignore */ }
}

function guildTab(s: SocialView, c: CharacterView) {
  const g = s.guild;
  if (g) {
    const leader = g.rank === 'leader';
    const members = [...g.members].sort((a, b) => Number(b.rank === 'leader') - Number(a.rank === 'leader') || Number(b.online) - Number(a.online));
    return h('div', { class: 'sect' },
      h('h3', {}, g.name), h('p', { class: 'muted', style: 'margin:0 0 8px' }, `${g.members.length} member${g.members.length === 1 ? '' : 's'} · ${g.members.filter((m) => m.online).length} online · use the Guild chat tab to talk`),
      h('ul', { class: 'items' }, ...members.map((m) => h('li', {}, h('div', {}, dot(m), ' ', h('b', {}, m.name), m.rank === 'leader' ? h('span', { class: 'rank' }, ' ♛ Leader') : null, h('small', {}, `Lv ${m.level} ${CLASSES[m.classId as ClassId]?.name ?? ''}`)),
        m.id === c.id ? '' : h('div', { class: 'buyrow' },
          h('button', { class: 'btn small dark', disabled: !m.online, onclick: () => socialHooks.whisper(m.name) }, 'Whisper'),
          leader ? h('button', { class: 'btn small ghost', onclick: () => confirmThen(`Remove ${m.name} from ${g.name}?`, () => act(api.kick(m.id))) }, 'Remove') : null)))),
      h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn small danger', onclick: () => confirmThen(
        leader && g.members.length > 1 ? `Leave ${g.name}? Leadership passes to the longest-serving member.` : g.members.length === 1 ? `Leave ${g.name}? You are the last member, so the guild will close.` : `Leave ${g.name}?`,
        () => act(api.leaveGuild())) }, 'Leave guild')));
  }
  if (!guildList) void loadGuilds();
  return h('div', { class: 'sect' },
    h('h3', {}, 'Found a guild'),
    h('p', { class: 'muted', style: 'margin:0 0 6px' }, `Costs 1000 gold and needs level 10. You are level ${c.level} with ${c.wallet.gold ?? 0} gold.`),
    nameForm('Guild name', 'Found', (n) => act(api.foundGuild(n))),
    h('h3', { style: 'margin-top:14px' }, 'Join a guild'),
    nameForm('Guild name', 'Join', (n) => act(api.joinGuild(n))),
    guildList?.length ? h('ul', { class: 'items', style: 'margin-top:8px' }, ...guildList.map((x) => h('li', {}, h('div', {}, h('b', {}, x.name), h('small', {}, `${x.members}/30 members`)),
      h('button', { class: 'btn small', disabled: x.members >= 30, onclick: () => act(api.joinGuild(x.name)) }, 'Join'))))
      : h('p', { class: 'muted' }, guildList ? 'No guilds yet. Be the first!' : 'Loading guilds…'));
}

// ------------------------------------------------------------------ trades
function bundleText(b: TradeBundle, s: SocialView) {
  const parts = [
    ...(b.gold ? [`🪙 ${b.gold}`] : []),
    ...b.items.map(([id, n]) => `${n}× ${ITEMS[id]?.name ?? id}`),
    ...(b.creatures ?? []).map((id) => { const cr = s.creatures[id]; return cr ? `${cr.nickname ?? SPECIES[cr.speciesId].name} Lv ${cr.level}` : 'a creature'; }),
  ];
  return parts.length ? parts.join(', ') : 'nothing';
}

function tradesTab(s: SocialView) {
  const pending = s.trades.filter((t) => t.status === 'pending');
  const done = s.trades.filter((t) => t.status !== 'pending');
  return h('div', { class: 'sect' },
    h('div', { class: 'row', style: 'justify-content:space-between;align-items:center;display:flex' },
      h('p', { class: 'muted', style: 'margin:0' }, 'Trades swap everything at once when the other side accepts.'),
      h('button', { class: 'btn small', onclick: () => tradeModal() }, 'New offer')),
    pending.length ? h('ul', { class: 'items', style: 'margin-top:8px' }, ...pending.map((t) => h('li', { class: 'trade' },
      h('div', {},
        h('b', {}, t.mine ? `To ${t.to.name}` : `From ${t.from.name}`),
        h('small', {}, h('span', { class: t.mine ? 'give' : 'get' }, t.mine ? 'You give: ' : 'You get: '), bundleText(t.offer, s)),
        h('small', {}, h('span', { class: t.mine ? 'get' : 'give' }, t.mine ? 'You get: ' : 'You give: '), bundleText(t.request, s))),
      h('div', { class: 'buyrow' }, ...(t.mine
        ? [h('button', { class: 'btn small ghost', onclick: () => act(api.closeTrade(t.id)) }, 'Cancel')]
        : [h('button', { class: 'btn small', onclick: () => confirmThen(`Accept the trade from ${t.from.name}? You get ${bundleText(t.offer, s)} and give ${bundleText(t.request, s)}.`, () => act(api.acceptTrade(t.id))) }, 'Accept'),
          h('button', { class: 'btn small dark', onclick: () => act(api.closeTrade(t.id)) }, 'Decline')]))))) : h('p', { class: 'muted' }, 'No open trades.'),
    done.length ? h('h3', { style: 'margin-top:14px' }, 'Recent') : null,
    done.length ? h('ul', { class: 'items' }, ...done.map((t) => h('li', {}, h('div', {}, h('b', {}, `${t.mine ? `To ${t.to.name}` : `From ${t.from.name}`} · ${t.status}`), h('small', {}, `${bundleText(t.offer, s)} ⇄ ${bundleText(t.request, s)}`)), ''))) : null);
}

/** Builds an offer: what you give (gold, items, creatures) and what you ask for (gold, items). */
export function tradeModal(toName = '', draft?: { offer: TradeBundle; request: TradeBundle }) {
  const c = store.char!;
  const d = draft ?? { offer: { gold: 0, items: [], creatures: [] }, request: { gold: 0, items: [], creatures: [] } };
  const to = h('input', { value: toName, placeholder: 'Tamer name', 'aria-label': 'Trade with', maxlength: 16 });
  const keep = () => ({ ...d, toName: to.value });
  const rerender = () => tradeModal(keep().toName, d);
  const goldIn = (b: TradeBundle) => {
    const i = h('input', { type: 'number', min: 0, step: 10, value: b.gold || '', placeholder: '0', 'aria-label': 'Gold', class: 'num-in' });
    i.addEventListener('change', () => { b.gold = Math.max(0, Math.floor(Number(i.value) || 0)); });
    return h('label', { class: 'field' }, '🪙 Gold ', i);
  };
  const itemRows = (b: TradeBundle, pool: string[], max: (id: string) => number) => {
    const sel = h('select', { 'aria-label': 'Item' }, h('option', { value: '' }, 'Add an item…'), ...pool.filter((id) => !b.items.some(([x]) => x === id)).map((id) => h('option', { value: id }, `${ITEMS[id].name}${max(id) < 999 ? ` (have ${max(id)})` : ''}`)));
    sel.addEventListener('change', () => { if (sel.value) { b.items.push([sel.value, 1]); rerender(); } });
    return h('div', { class: 'trade-items' }, ...b.items.map((row, i) => {
      const q = h('input', { type: 'number', min: 1, max: max(row[0]), value: row[1], class: 'num-in', 'aria-label': `${ITEMS[row[0]].name} amount` });
      q.addEventListener('change', () => { row[1] = Math.max(1, Math.min(max(row[0]), Math.floor(Number(q.value) || 1))); q.value = String(row[1]); });
      return h('div', { class: 'trade-row' }, h('span', {}, ITEMS[row[0]].name), q, h('button', { class: 'btn small ghost', type: 'button', 'aria-label': 'Remove', onclick: () => { b.items.splice(i, 1); rerender(); } }, '✕'));
    }), sel);
  };
  const mine = new Map<string, number>();
  for (const r of c.inventory) if (ITEMS[r.itemId]?.category !== 'quest') mine.set(r.itemId, (mine.get(r.itemId) ?? 0) + r.qty);
  const tradeable = Object.keys(ITEMS).filter((id) => ITEMS[id].category !== 'quest');
  const pets = [...c.team, ...c.den];
  const creaturePick = h('div', { class: 'trade-pets' }, ...pets.map((p) => {
    const on = d.offer.creatures.includes(p.id);
    return h('button', { type: 'button', class: `pet-pick${on ? ' on' : ''}`, 'aria-pressed': String(on), title: `${p.name} Lv ${p.level}`,
      onclick: () => { d.offer.creatures = on ? d.offer.creatures.filter((x) => x !== p.id) : [...d.offer.creatures, p.id].slice(0, 6); rerender(); } },
    svg(creatureSvg(p.speciesId)), h('small', {}, `${p.name} ${p.level}`));
  }));
  modal('Trade offer', [
    h('label', { class: 'field' }, 'Trade with ', to),
    h('div', { class: 'trade-cols' },
      h('section', {}, h('h3', {}, 'You give'), goldIn(d.offer), itemRows(d.offer, [...mine.keys()], (id) => mine.get(id) ?? 0),
        h('small', { class: 'muted' }, 'Creatures (worn gear and your last team creature can\'t be traded):'), creaturePick),
      h('section', {}, h('h3', {}, 'You ask for'), goldIn(d.request), itemRows(d.request, tradeable, () => 999))),
  ], [['Cancel', 'ghost', closeModal], ['Send offer', 'primary', async () => {
    if (!to.value.trim()) { toast('Who is the trade for?'); to.focus(); return; }
    if (await act(api.offerTrade(to.value.trim(), d.offer, { gold: d.request.gold, items: d.request.items }))) { closeModal(); tab = 'trades'; redrawDrawer(); }
  }]]);
}
