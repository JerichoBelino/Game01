/** Chat box in the corner of the world: tabs, a channel picker, /w name whispers. Text is always inserted as text. */
import { CHAT_MAX } from '@wildbond/shared';
import { h } from '../dom';
import { net, type ChatChannel, type ChatLine } from '../net';

type Tab = 'all' | 'world' | 'map' | 'party' | 'guild' | 'whisper';
const TABS: [Tab, string][] = [['all', 'All'], ['world', 'World'], ['map', 'Local'], ['party', 'Party'], ['guild', 'Guild'], ['whisper', 'Whisper']];
const SEND: [ChatChannel, string][] = [['map', 'Local'], ['world', 'World'], ['party', 'Party'], ['guild', 'Guild'], ['whisper', 'Whisper']];
const TAG: Record<ChatLine['channel'], string> = { world: 'World', map: 'Local', party: 'Party', guild: 'Guild', whisper: 'W', system: '!' };

export class ChatBox {
  el: HTMLElement;
  private log = h('ol', { class: 'chat-log', 'aria-live': 'polite', 'aria-label': 'Chat messages' });
  private input = h('input', { class: 'chat-in', maxlength: CHAT_MAX, placeholder: 'Say something… (/w name to whisper)', 'aria-label': 'Chat message', autocomplete: 'off' });
  private to = h('input', { class: 'chat-to', maxlength: 16, placeholder: 'Name', 'aria-label': 'Whisper to' });
  private pick = h('select', { class: 'chat-ch', 'aria-label': 'Channel' }, ...SEND.map(([v, l]) => h('option', { value: v }, l)));
  private tab: Tab = 'all';
  private tabBtns = new Map<Tab, HTMLButtonElement>();
  private unread = h('span', { class: 'chat-unread' });
  private open = !matchMedia('(pointer: coarse), (max-width: 700px)').matches;

  constructor(stage: HTMLElement) {
    const tabs = h('div', { class: 'chat-tabs', role: 'tablist' }, ...TABS.map(([t, l]) => {
      const b = h('button', { role: 'tab', 'aria-selected': String(t === this.tab), onclick: () => this.setTab(t) }, l);
      this.tabBtns.set(t, b);
      return b;
    }), h('button', { class: 'chat-min', 'aria-label': 'Hide chat', onclick: () => this.toggle(false) }, '—'));
    const form = h('form', { class: 'chat-form' }, this.pick, this.to, this.input, h('button', { class: 'btn small', type: 'submit' }, 'Send'));
    form.addEventListener('submit', (e) => { e.preventDefault(); void this.send(); });
    this.pick.addEventListener('change', () => this.syncPick());
    // keys typed here belong to the chat box, not the game (Phaser and the panel hotkeys listen on window/document)
    for (const el of [this.input, this.to, this.pick]) {
      for (const ev of ['keydown', 'keyup', 'keypress']) el.addEventListener(ev, (e) => {
        e.stopPropagation();
        if (ev === 'keydown' && (e as KeyboardEvent).key === 'Escape') (e.target as HTMLElement).blur();
      });
    }
    const opener = h('button', { class: 'chat-open frame', 'aria-label': 'Show chat', onclick: () => this.toggle(true) }, '💬', this.unread);
    this.el = h('section', { class: 'chat frame', 'aria-label': 'Chat' }, tabs, this.log, form);
    stage.append(this.el, opener);
    this.toggle(this.open);
    this.syncPick();
    net.on('chat', (l) => this.render(l as ChatLine | undefined));
    net.on('status', () => { if (!net.connected) this.render(); });
    this.render();
    // T or / jumps into the chat box from the game
    document.addEventListener('keydown', (e) => {
      if ((e.key === 't' || e.key === 'T' || e.key === '/') && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement) && !document.querySelector('.modal-bg') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        this.toggle(true);
        if (e.key === '/') this.input.value = '/';
        this.input.focus();
      }
    });
  }

  /** Opens a whisper to someone (from the social panel). */
  whisper(name: string) {
    this.toggle(true);
    this.pick.value = 'whisper';
    this.to.value = name;
    this.syncPick();
    this.input.focus();
  }

  private toggle(open: boolean) {
    this.open = open;
    this.el.hidden = !open;
    (this.el.nextElementSibling as HTMLElement).hidden = open;
    if (open) { this.unread.textContent = ''; this.log.scrollTop = this.log.scrollHeight; }
  }
  private setTab(t: Tab) {
    this.tab = t;
    this.tabBtns.forEach((b, k) => b.setAttribute('aria-selected', String(k === t)));
    if (t !== 'all') { this.pick.value = t; this.syncPick(); }
    this.render();
  }
  private syncPick() { this.to.hidden = this.pick.value !== 'whisper'; }

  private shows(l: ChatLine) { return this.tab === 'all' || l.channel === this.tab || l.channel === 'system'; }

  private render(added?: ChatLine) {
    if (added && !this.open) {
      const n = Number(this.unread.textContent || 0) + 1;
      this.unread.textContent = String(Math.min(n, 99));
    }
    const atBottom = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 30;
    if (added && this.shows(added)) this.log.append(this.item(added));
    else if (!added) {
      this.log.replaceChildren(...net.chat.filter((l) => this.shows(l)).map((l) => this.item(l)));
      if (!net.connected && net.socket) this.log.append(h('li', { class: 'ch-system' }, h('span', { class: 'chat-body' }, 'Reconnecting…')));
    }
    while (this.log.childElementCount > 150) this.log.firstElementChild?.remove();
    if (atBottom || !added) this.log.scrollTop = this.log.scrollHeight;
  }

  private item(l: ChatLine) {
    const time = new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const who = l.channel === 'whisper'
      ? (l.to && l.from?.id === net.meId ? `To ${l.to}` : `From ${l.from?.name ?? '?'}`)
      : l.from?.name ?? '';
    const name = who ? h('b', {
      class: 'chat-who', tabindex: '0', title: l.from && l.from.id !== net.meId ? `Whisper to ${l.from.name}` : '',
      onclick: () => { if (l.from && l.from.id !== net.meId) this.whisper(l.from.name); },
    }, who) : null;
    return h('li', { class: `ch-${l.channel}` }, h('span', { class: 'chat-tag' }, TAG[l.channel]), h('time', {}, time), name, h('span', { class: 'chat-body' }, l.body));
  }

  private async send() {
    let body = this.input.value.trim();
    if (!body) return;
    let ch = this.pick.value as ChatChannel;
    let to = this.to.value.trim();
    // slash commands: /w name text, /p text, /g text, /l text, /world text
    const m = body.match(/^\/(w|whisper|p|party|g|guild|l|local|s|world|y)\s+(.*)$/i);
    if (m) {
      const cmd = m[1].toLowerCase();
      body = m[2];
      if (cmd === 'w' || cmd === 'whisper') {
        const [name, ...rest] = body.split(' ');
        to = name; body = rest.join(' ').trim(); ch = 'whisper';
        this.pick.value = 'whisper'; this.to.value = name; this.syncPick();
      } else ch = cmd.startsWith('p') ? 'party' : cmd.startsWith('g') ? 'guild' : cmd === 'world' || cmd === 'y' ? 'world' : 'map';
    }
    if (!body) return;
    if (ch === 'whisper' && !to) { net.system('Type a name to whisper to.'); this.to.focus(); return; }
    this.input.value = '';
    await net.send(ch, body, ch === 'whisper' ? to : undefined);
  }
}
