/** The live connection: other players on this map, chat, party status, and nudges to refresh the social panel. */
import { io, type Socket } from 'socket.io-client';
import { api, type PartyStateView, type SocialView } from './api';
import type { ActiveCosmeticIds, Appearance, Dir } from '@wildbond/shared';
import { toast } from './dom';
import { store } from './store';

export interface Presence {
  id: string; name: string; classId: string; level: number; title: string | null; appearance: Appearance;
  mapId: string; x: number; y: number; facing: Dir; battle: boolean; guild: string | null;
  mountId?: string | null; cosmetics?: ActiveCosmeticIds;
}
export interface ChatLine { id: string; channel: 'world' | 'map' | 'guild' | 'party' | 'whisper' | 'system'; from: { id: string; name: string } | null; to?: string; body: string; at: string }
export type ChatChannel = 'world' | 'map' | 'guild' | 'party' | 'whisper';

type Ev = 'players' | 'chat' | 'social' | 'party' | 'status' | 'achievement' | 'duel:invite' | 'duel:declined' | 'duel:start' | 'duel:round' | 'duel:wait';
const MAX_LINES = 150;

class Net {
  socket: Socket | null = null;
  others = new Map<string, Presence>();
  chat: ChatLine[] = [];
  social: SocialView | null = null;
  party: PartyStateView | null = null;
  connected = false;
  get meId() { return store.char?.id; }
  private subs = new Map<Ev, Set<(d?: unknown) => void>>();

  on(ev: Ev, f: (d?: unknown) => void) {
    if (!this.subs.has(ev)) this.subs.set(ev, new Set());
    this.subs.get(ev)!.add(f);
    return () => this.subs.get(ev)!.delete(f);
  }
  private fire(ev: Ev, d?: unknown) { this.subs.get(ev)?.forEach((f) => f(d)); }

  connect() {
    if (this.socket) return;
    const s = io({ path: '/socket.io', transports: ['websocket', 'polling'], withCredentials: true });
    this.socket = s;
    s.on('connect', () => { this.connected = true; this.fire('status'); void this.refreshSocial(); void this.refreshParty(); });
    s.on('disconnect', () => { this.connected = false; this.others.clear(); this.fire('players'); this.fire('status'); });
    s.on('players', (list: Presence[]) => { this.others = new Map(list.map((p) => [p.id, p])); this.fire('players'); });
    s.on('player:join', (p: Presence) => { this.others.set(p.id, p); this.fire('players', p.id); });
    s.on('player:update', (p: Presence) => {
      // a player leaving for another map arrives as a leave; anything else on our map is an update
      if (p.mapId !== store.char?.mapId) this.others.delete(p.id); else this.others.set(p.id, p);
      this.fire('players', p.id);
    });
    s.on('player:leave', ({ id }: { id: string }) => { this.others.delete(id); this.fire('players', id); });
    s.on('chat:history', (lines: ChatLine[]) => { this.chat = lines.slice(-MAX_LINES); this.fire('chat'); });
    s.on('chat', (l: ChatLine) => { this.push(l); });
    s.on('achievement', (got: unknown) => this.fire('achievement', got));
    for (const ev of ['duel:invite', 'duel:declined', 'duel:start', 'duel:round', 'duel:wait'] as const) s.on(ev, (d: unknown) => this.fire(ev, d));
    s.on('social', async (d: { toast?: string; refreshChar?: boolean } = {}) => {
      if (d.toast) toast(d.toast);
      if (d.refreshChar) api.character().then((r) => store.setChar(r.character)).catch(() => {});
      await this.refreshSocial();
    });
    s.on('party', async (d: { toast?: string } = {}) => {
      if (d.toast) toast(d.toast);
      await this.refreshParty();
    });
  }

  push(l: ChatLine) {
    this.chat.push(l);
    if (this.chat.length > MAX_LINES) this.chat.splice(0, this.chat.length - MAX_LINES);
    this.fire('chat', l);
  }
  system(body: string) { this.push({ id: `sys-${Date.now()}-${Math.random()}`, channel: 'system', from: null, body, at: new Date().toISOString() }); }

  async send(channel: ChatChannel, body: string, to?: string) {
    if (!this.socket?.connected) { this.system('Not connected to the server.'); return; }
    const r = await this.socket.timeout(5000).emitWithAck('chat', { channel, body, to }).catch(() => ({ error: 'No answer from the server' }));
    if (r && 'error' in r) this.system(String(r.error));
  }

  async refreshSocial() {
    try { this.social = (await api.social()).social; this.fire('social'); } catch { /* logged out */ }
  }
  setSocial(s: SocialView) { this.social = s; this.fire('social'); }

  async refreshParty() {
    try { this.party = await api.party(); this.fire('party'); this.fire('social'); } catch { /* logged out */ }
  }
  setParty(p: PartyStateView) { this.party = { party: p.party, invites: p.invites }; this.fire('party'); this.fire('social'); }

  /** Pending friend requests, party invites, and trades waiting for my answer. */
  pending() {
    const s = this.social;
    const pInv = this.party?.invites.length ?? 0;
    if (!s) return pInv;
    return pInv + s.friends.filter((f) => f.status === 'incoming').length + s.trades.filter((t) => !t.mine && t.status === 'pending').length;
  }

  disconnect() { this.socket?.disconnect(); this.socket = null; }
}

export const net = new Net();
