/** Social drawer (O): friends, guild, trades; and the window for making a trade offer. */
import { CLASSES, ELEMENT_INFO, ITEMS, SPECIES, type ClassId } from '@wildbond/shared';
import { api, ApiError, type BattleView, type CharacterView, type Person, type RaidView, type SocialResult, type SocialView, type TradeBundle } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { h, svg, toast } from '../dom';
import { net } from '../net';
import { store } from '../store';
import { closeModal, modal } from './panels';
import { farmHooks } from './farm';
import { inspectPlayerModal, inviteToParty } from './inspect';

type Tab = 'friends' | 'party' | 'guild' | 'trades';
let tab: Tab = 'friends';
let guildList: { name: string; members: number }[] | null = null;
let redrawDrawer: () => void = () => {};
/** Set by main.ts: opens the chat box on a whisper to someone; starts a battle (raids). */
export const socialHooks = { whisper: (_name: string) => {}, fight: (_b: BattleView) => {} };
/** This week's guild raid; undefined = not loaded yet, null = not in a guild. */
let raid: RaidView | null | undefined;
let raidBusy = false;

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
  const pState = net.party;
  const incomingTrades = s?.trades.filter((t) => !t.mine && t.status === 'pending').length ?? 0;
  const incomingFriends = s?.friends.filter((f) => f.status === 'incoming').length ?? 0;
  const incomingParties = pState?.invites.length ?? 0;
  const badge = (n: number) => (n ? h('span', { class: 'badge' }, String(n)) : null);
  return [
    h('div', { class: 'tabs', role: 'tablist', style: 'grid-template-columns:repeat(4,1fr)' },
      ...([['friends', 'Friends', incomingFriends], ['party', 'Party', incomingParties], ['guild', 'Guild', 0], ['trades', 'Trades', incomingTrades]] as [Tab, string, number][]).map(([t, l, n]) =>
        h('button', { role: 'tab', 'aria-selected': String(tab === t), onclick: () => { tab = t; if (t === 'party' && !net.party) void net.refreshParty(); if (t === 'guild') { if (!s?.guild) void loadGuilds(); void loadRaid(); } redraw(); } }, l, badge(n)))),
    tab === 'party' ? partyTab(c)
      : !s ? h('p', { class: 'muted' }, net.connected ? 'Loading…' : 'Connecting to the server…')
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
            h('button', { class: 'btn small dark', onclick: () => void inspectPlayerModal(f.name) }, 'Inspect'),
            h('button', { class: 'btn small dark', disabled: !f.online, title: f.online ? '' : 'Offline', onclick: () => void inviteToParty(f.name) }, 'Party'),
            h('button', { class: 'btn small dark', disabled: !f.online, title: f.online ? '' : 'Offline', onclick: () => socialHooks.whisper(f.name) }, 'Whisper'),
            h('button', { class: 'btn small dark', onclick: () => tradeModal(f.name) }, 'Trade'),
            h('button', { class: 'btn small ghost', 'aria-label': `Remove ${f.name}`, onclick: () => confirmThen(`Remove ${f.name} from your friends?`, () => act(api.removeFriend(f.id))) }, '✕'),
          ]))))) : h('p', { class: 'muted' }, 'No friends yet. Add someone by their tamer name.'));
}

// ------------------------------------------------------------------ party
async function partyAct(fn: () => Promise<{ party: NonNullable<typeof net.party>['party']; invites: NonNullable<typeof net.party>['invites']; message?: string }>) {
  try {
    const r = await fn();
    net.setParty(r);
    if (r.message) toast(r.message);
    redrawDrawer();
    return true;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Party action failed');
    return false;
  }
}

function partyTab(c: CharacterView) {
  if (!net.party) void net.refreshParty();
  const state = net.party;
  const p = state?.party;
  const invites = state?.invites ?? [];
  const isLeader = p?.leaderId === c.id;
  return h('div', { class: 'sect' },
    h('p', { class: 'muted', style: 'margin:0 0 8px' }, 'Team up with up to 3 tamers! Fighting wild creatures or dungeons on the same map as a party ally grants +15% Party Bond XP, and you can talk privately in the Party chat tab (/p).'),
    (!p || p.members.length < 3) ? nameForm('Tamer name', 'Invite to Party', (n) => partyAct(() => api.partyInvite(n))) : null,
    invites.length ? h('div', { style: 'margin-top:10px' },
      h('h3', {}, 'Party Invites'),
      h('ul', { class: 'items' }, ...invites.map((inv) => h('li', {},
        h('div', {}, h('b', {}, inv.fromName), h('small', {}, `Lv ${inv.fromLevel} ${CLASSES[inv.fromClassId as ClassId]?.name ?? ''}`)),
        h('div', { class: 'buyrow' },
          h('button', { class: 'btn small', onclick: () => void partyAct(() => api.partyAccept(inv.fromId)) }, 'Accept'),
          h('button', { class: 'btn small dark', onclick: async () => { const r = await api.partyDecline(inv.fromId); net.setParty(r); redrawDrawer(); } }, 'Decline')))))) : null,
    p ? h('div', { style: 'margin-top:10px' },
      h('h3', {}, `Your Party (${p.members.length}/3)`),
      h('ul', { class: 'items' }, ...p.members.map((m) => h('li', {},
        h('div', {},
          h('span', { class: `dot ${m.online ? 'on' : ''}` }), ' ',
          h('b', {}, m.name),
          m.leader ? h('span', { class: 'rank' }, ' ♛ Leader') : null,
          h('small', {}, `Lv ${m.level} ${m.className} · ${m.mapName} · HP ${m.hp}/${m.maxHp}${m.id !== c.id && m.mapId === c.mapId ? ' (+15% XP)' : ''}`)),
        m.id === c.id ? '' : h('div', { class: 'buyrow' },
          h('button', { class: 'btn small dark', onclick: () => void inspectPlayerModal(m.name) }, 'Inspect'),
          h('button', { class: 'btn small dark', onclick: () => socialHooks.whisper(m.name) }, 'Whisper'),
          isLeader ? h('button', { class: 'btn small ghost', onclick: () => void partyAct(() => api.partyKick(m.id)) }, 'Remove') : null)))),
      h('div', { class: 'row', style: 'margin-top:10px' },
        h('button', { class: 'btn small danger', onclick: () => void partyAct(() => api.partyLeave()) }, 'Leave party')))
      : h('p', { class: 'muted', style: 'margin-top:10px' }, 'You are not in a party yet. Invite a tamer above or click another player on the map!'));
}

function confirmThen(q: string, f: () => unknown) {
  modal('Are you sure?', [h('p', { style: 'margin:0' }, q)], [['Cancel', 'ghost', closeModal], ['Yes', 'primary', () => { closeModal(); f(); }]]);
}

// ------------------------------------------------------------------ guild
async function loadGuilds() {
  try { guildList = (await api.guilds()).guilds; redrawDrawer(); } catch { /* ignore */ }
}

let raidLoading: Promise<void> | null = null;
/** One raid request at a time: the tab and the card both ask for it, and each answer redraws. */
function loadRaid() {
  raidLoading ??= api.raid().then((r) => { raid = r.raid; redrawDrawer(); }).catch(() => undefined).finally(() => { raidLoading = null; });
  return raidLoading;
}

const ELEMENT_ICON: Record<string, string> = { fire: '🔥', water: '💧', earth: '⛰', wind: '🌪', lightning: '⚡', light: '☀', dark: '🌑', nature: '🍃' };

function timeLeft(ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), hr = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m % 60}m` : `${m % 60}m`;
}

/** The weekly guild raid: both bosses' shared health, their powers, today's fights and the damage board. */
function raidCard() {
  if (raid === undefined) { void loadRaid(); return h('div', { class: 'raid-card' }, h('p', { class: 'muted' }, 'Loading the guild raid…')); }
  if (!raid) return null;
  const r = raid;
  const fight = async () => {
    if (raidBusy) return;
    raidBusy = true;
    try {
      const res = await api.raidFight();
      store.setChar(res.character);
      raid = undefined;
      socialHooks.fight(res.battle);
    } catch (e) { toast(e instanceof ApiError ? e.message : 'Could not start the raid'); } finally { raidBusy = false; }
  };
  const claim = async () => { if (await act(api.raidClaim())) { raid = undefined; void loadRaid(); } };
  const items = r.reward.items.map(([id, n]) => `${n} ${ITEMS[id]?.name ?? id}`).join(', ');
  const left = r.bosses.reduce((t, b) => t + b.hp, 0), total = r.bosses.reduce((t, b) => t + b.maxHp, 0);
  return h('div', { class: `raid-card${r.defeated ? ' cleared' : ''}` },
    h('div', { class: 'raid-head' }, h('span', { class: 'raid-tag' }, '⚔ Weekly Guild Raid'), h('small', {}, `Guild level ${r.guildLevel} · new raid in ${timeLeft(r.endsAt - Date.now())}`)),
    h('h3', { class: 'raid-name' }, r.name),
    h('p', { class: 'muted', style: 'margin:0 0 8px' }, r.blurb),
    h('div', { class: 'raid-bosses' }, ...r.bosses.map((b) => {
      const pct = Math.round((100 * b.hp) / Math.max(1, b.maxHp));
      const glow = `#${b.tint.toString(16).padStart(6, '0')}`;
      return h('div', { class: `raid-boss${b.hp <= 0 ? ' down' : ''}` },
        h('div', { class: 'raid-art', style: `filter:drop-shadow(0 0 10px ${glow}) drop-shadow(0 0 3px ${glow})` }, svg(creatureSvg(b.art, { size: 96 }))),
        h('b', {}, b.name),
        h('small', { style: `color:${ELEMENT_INFO[b.element as keyof typeof ELEMENT_INFO]?.color ?? 'inherit'}` }, `${ELEMENT_ICON[b.element] ?? ''} ${ELEMENT_INFO[b.element as keyof typeof ELEMENT_INFO]?.name ?? b.element} · Lv ${r.level}`),
        h('div', { class: 'bar hp raid-hp' }, h('i', { style: `width:${pct}%` })),
        h('small', { class: 'num' }, b.hp <= 0 ? 'Defeated' : `${b.hp.toLocaleString()} / ${b.maxHp.toLocaleString()}`));
    })),
    h('ul', { class: 'raid-powers' }, ...r.powers.map((p) => h('li', {}, h('b', {}, `✦ ${p.name}: `), p.text))),
    h('p', { class: 'muted small-print' }, `They fight at level ${r.level}, a few levels above you. A fight lasts up to ${r.turnLimit} rounds and every point of damage you deal is kept, even if you lose.`),
    r.defeated
      ? h('p', { class: 'raid-done' }, `🏆 Your guild defeated ${r.name} this week!`)
      : h('p', { class: 'raid-left num' }, `Guild progress: ${Math.round(100 - (100 * left) / Math.max(1, total))}% · ${left.toLocaleString()} HP to go`),
    h('div', { class: 'row raid-actions' },
      h('button', { class: 'btn', disabled: r.defeated || r.fightsLeft <= 0 || raidBusy, onclick: fight },
        r.defeated ? 'Raid cleared' : r.fightsLeft <= 0 ? 'No fights left today' : `Fight! (${r.fightsLeft}/${r.fightsPerDay} today)`),
      r.canClaim ? h('button', { class: 'btn', onclick: claim }, '🎁 Claim reward') : null),
    h('p', { class: 'muted small-print' }, `Reward for everyone who dealt damage: ${r.reward.gold} gold, ${r.reward.gems} gems, ${items}. Top 3: +${r.topBonus.join(' / +')} gems.`),
    h('h4', { style: 'margin:10px 0 4px' }, 'Damage this week'),
    r.board.length
      ? h('ol', { class: 'raid-board' }, ...r.board.map((x, i) => h('li', { class: x.name === store.char?.name ? 'me' : '' },
        h('span', {}, `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} ${x.name}`), h('span', { class: 'num' }, `${x.damage.toLocaleString()} dmg · ${x.fights} fight${x.fights === 1 ? '' : 's'}`))))
      : h('p', { class: 'muted' }, 'No one has fought yet. Be the first to strike!'));
}

function guildTab(s: SocialView, c: CharacterView) {
  const g = s.guild;
  if (g) {
    const leader = g.rank === 'leader';
    const members = [...g.members].sort((a, b) => Number(b.rank === 'leader') - Number(a.rank === 'leader') || Number(b.online) - Number(a.online));
    return h('div', { class: 'sect' },
      h('button', { class: 'farm-link', onclick: () => farmHooks.enter() },
        h('span', { class: 'farm-link-icon' }, '🌾'),
        h('span', {}, h('b', {}, 'Guild Farm'), h('small', {}, 'Visit the farm: spare creatures grow there, even while you are offline')),
        h('span', { class: 'farm-link-go' }, '›')),
      raidCard(),
      h('h3', {}, g.name), h('p', { class: 'muted', style: 'margin:0 0 8px' }, `${g.members.length} member${g.members.length === 1 ? '' : 's'} · ${g.members.filter((m) => m.online).length} online · use the Guild chat tab to talk`),
      h('ul', { class: 'items' }, ...members.map((m) => h('li', {}, h('div', {}, dot(m), ' ', h('b', {}, m.name), m.rank === 'leader' ? h('span', { class: 'rank' }, ' ♛ Leader') : null, h('small', {}, `Lv ${m.level} ${CLASSES[m.classId as ClassId]?.name ?? ''}`)),
        m.id === c.id ? '' : h('div', { class: 'buyrow' },
          h('button', { class: 'btn small dark', onclick: () => void inspectPlayerModal(m.name) }, 'Inspect'),
          h('button', { class: 'btn small dark', disabled: !m.online, onclick: () => void inviteToParty(m.name) }, 'Party'),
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
