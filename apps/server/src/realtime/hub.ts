/**
 * Socket.IO hub: who is online, where they stand, and chat.
 * Sockets never move characters or change state; the REST routes do that and then call `touch`,
 * so everything other players see comes from the database.
 */
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { activeCosmeticIdsFromFlags, activeMountFromFlags, chatSchema, CHAT_MAX, type ActiveCosmeticIds } from '@wildbond/shared';
import type { Db } from '../db/client.js';
import { battles, characters, messages } from '../db/schema.js';
import { COOKIE, type Sessions } from '../middleware/auth.js';
import { friendIds, guildOf } from '../modules/social/service.js';
import { partyLeave, partyMemberIds } from '../modules/social/party.js';
import { involves } from '../modules/world/guards.js';
import type { MovePatch, Realtime } from './types.js';

export interface Presence {
  id: string; name: string; classId: string; level: number; title: string | null; appearance: unknown;
  mapId: string; x: number; y: number; facing: string; battle: boolean; guild: string | null;
  mountId?: string | null; cosmetics?: ActiveCosmeticIds;
}
interface Online { p: Presence; guildId: string | null; sockets: Set<Socket>; chat: number[] }
export interface ChatLine { id: string; channel: string; from: { id: string; name: string } | null; to?: string; body: string; at: string }

const CHAT_BURST = 5, CHAT_WINDOW = 5000;

function parseCookie(header: string | undefined, name: string) {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

/** Strips control characters and squeezes whitespace. Text is always rendered as text on the client, never as HTML. */
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);

export class Hub implements Realtime {
  io: Server;
  private online = new Map<string, Online>();

  constructor(http: HttpServer, private db: Db, sessions: Sessions) {
    this.io = new Server(http, { path: '/socket.io', serveClient: false, cors: { origin: false }, maxHttpBufferSize: 4096 });
    this.io.use(async (socket, next) => {
      try {
        const token = parseCookie(socket.handshake.headers.cookie, COOKIE);
        const user = token && token.length < 100 ? await sessions.lookup(token) : null;
        if (!user) return next(new Error('unauthorized'));
        const [c] = await db.select({ id: characters.id }).from(characters).where(eq(characters.userId, user.id));
        if (!c) return next(new Error('no_character'));
        socket.data.characterId = c.id;
        next();
      } catch {
        next(new Error('unauthorized'));
      }
    });
    this.io.on('connection', (s) => void this.connected(s));
  }

  isOnline(id: string) { return this.online.has(id); }
  notify(id: string, event: string, data?: unknown) { this.io.to(`char:${id}`).emit(event, data ?? {}); }
  touch(id: string) { if (this.online.has(id)) void this.refresh(id).catch(() => {}); }
  move(id: string, patch: MovePatch) {
    const o = this.online.get(id);
    if (!o) return;
    const beforeMap = o.p.mapId;
    o.p = {
      ...o.p,
      ...(patch.mapId ? { mapId: patch.mapId, ...(patch.mapId === 'tavern_hall' ? { mountId: null } : {}) } : {}),
      x: patch.x,
      y: patch.y,
      facing: patch.facing,
      ...(patch.battle !== undefined ? { battle: patch.battle } : {}),
    };
    if (beforeMap !== o.p.mapId) {
      for (const s of o.sockets) { s.leave(`map:${beforeMap}`); s.join(`map:${o.p.mapId}`); }
      this.io.to(`map:${beforeMap}`).emit('player:leave', { id });
      this.io.to(`map:${o.p.mapId}`).except(`char:${id}`).emit('player:join', o.p);
      this.notify(id, 'players', this.playersOn(o.p.mapId).filter((p) => p.id !== id));
      for (const m of partyMemberIds(id)) if (m !== id && this.online.has(m)) this.notify(m, 'party');
    } else {
      this.io.to(`map:${o.p.mapId}`).except(`char:${id}`).emit('player:update', o.p);
    }
  }

  private async load(id: string): Promise<{ p: Presence; guildId: string | null } | null> {
    const [c] = await this.db.select().from(characters).where(eq(characters.id, id));
    if (!c) return null;
    const [b] = await this.db.select({ id: battles.id }).from(battles).where(and(involves(id), eq(battles.status, 'active')));
    const g = await guildOf(this.db as never, id);
    return {
      guildId: g?.guildId ?? null,
      p: {
        id, name: c.name, classId: c.classId, level: c.level, title: c.title, appearance: c.appearance,
        mapId: c.mapId, x: c.x, y: c.y, facing: c.facing, battle: !!b, guild: g?.name ?? null,
        mountId: activeMountFromFlags(c.flags, c.mapId)?.id ?? null,
        cosmetics: activeCosmeticIdsFromFlags(c.flags),
      },
    };
  }

  private async connected(s: Socket) {
    const id = s.data.characterId as string;
    const loaded = await this.load(id);
    if (!loaded) { s.disconnect(true); return; }
    let o = this.online.get(id);
    const first = !o;
    if (!o) { o = { ...loaded, sockets: new Set(), chat: [] }; this.online.set(id, o); }
    o.sockets.add(s);
    s.join([`char:${id}`, `map:${o.p.mapId}`, ...(o.guildId ? [`guild:${o.guildId}`] : [])]);
    s.emit('players', this.playersOn(o.p.mapId).filter((p) => p.id !== id));
    s.emit('chat:history', await this.history(id, o.p.mapId, o.guildId));
    if (first) {
      s.to(`map:${o.p.mapId}`).emit('player:join', o.p);
      await this.tellFriends(id);
    }
    s.on('chat', (raw, ack?: (r: unknown) => void) => void this.chat(s, raw).then((r) => ack?.(r), () => ack?.({ error: 'Chat failed' })));
    s.on('disconnect', () => void this.disconnected(s));
  }

  private async disconnected(s: Socket) {
    const id = s.data.characterId as string;
    const o = this.online.get(id);
    if (!o) return;
    o.sockets.delete(s);
    if (o.sockets.size) return;
    this.online.delete(id);
    this.io.to(`map:${o.p.mapId}`).emit('player:leave', { id });
    const left = partyLeave(id);
    for (const m of left.notifyIds) if (m !== id && this.online.has(m)) this.notify(m, 'party', { toast: `${o.p.name} left the party` });
    await this.tellFriends(id).catch(() => {});
  }

  /** Friends and guildmates refresh their social panel when someone comes or goes. */
  private async tellFriends(id: string) {
    const ids = await friendIds(this.db as never, id);
    for (const f of ids) if (this.online.has(f)) this.notify(f, 'social');
    const g = this.online.get(id)?.guildId;
    if (g) this.io.to(`guild:${g}`).except(`char:${id}`).emit('social', {});
  }

  private playersOn(mapId: string) {
    return [...this.online.values()].filter((o) => o.p.mapId === mapId).map((o) => o.p);
  }

  private async refresh(id: string) {
    const o = this.online.get(id);
    if (!o) return;
    const next = await this.load(id);
    if (!next) return;
    const before = o.p, beforeGuild = o.guildId;
    o.p = next.p;
    o.guildId = next.guildId;
    if (before.mapId !== o.p.mapId) {
      for (const s of o.sockets) { s.leave(`map:${before.mapId}`); s.join(`map:${o.p.mapId}`); }
      this.io.to(`map:${before.mapId}`).emit('player:leave', { id });
      this.io.to(`map:${o.p.mapId}`).except(`char:${id}`).emit('player:join', o.p);
      this.notify(id, 'players', this.playersOn(o.p.mapId).filter((p) => p.id !== id));
    } else {
      this.io.to(`map:${o.p.mapId}`).except(`char:${id}`).emit('player:update', o.p);
    }
    if (before.mapId !== o.p.mapId || before.level !== o.p.level) {
      for (const m of partyMemberIds(id)) if (m !== id && this.online.has(m)) this.notify(m, 'party');
    }
    if (beforeGuild !== o.guildId) {
      for (const s of o.sockets) { if (beforeGuild) s.leave(`guild:${beforeGuild}`); if (o.guildId) s.join(`guild:${o.guildId}`); }
    }
  }

  private async history(id: string, mapId: string, guildId: string | null): Promise<ChatLine[]> {
    const pick = (where: ReturnType<typeof eq>, n: number) =>
      this.db.select({ m: messages, name: characters.name }).from(messages).leftJoin(characters, eq(characters.id, messages.fromId))
        .where(where).orderBy(desc(messages.createdAt)).limit(n);
    const rows = [
      ...await pick(and(eq(messages.channel, 'world'), isNull(messages.toId))!, 25),
      ...await pick(eq(messages.channel, `map:${mapId}`), 15),
      ...(guildId ? await pick(eq(messages.channel, `guild:${guildId}`), 25) : []),
      ...await pick(and(eq(messages.channel, 'whisper'), or(eq(messages.toId, id), eq(messages.fromId, id)))!, 20),
    ];
    const toNames = new Map<string, string>();
    const tos = [...new Set(rows.map((r) => r.m.toId).filter((x): x is string => !!x))];
    if (tos.length) for (const r of await this.db.select({ id: characters.id, name: characters.name }).from(characters).where(inArray(characters.id, tos))) toNames.set(r.id, r.name);
    return rows.sort((a, b) => a.m.createdAt.getTime() - b.m.createdAt.getTime())
      .map((r) => this.line(r.m.id, r.m.channel, r.m.fromId ? { id: r.m.fromId, name: r.name ?? '?' } : null, r.m.body, r.m.createdAt, r.m.toId ? toNames.get(r.m.toId) : undefined));
  }

  private line(id: string, channel: string, from: ChatLine['from'], body: string, at: Date, to?: string): ChatLine {
    const ch = channel.startsWith('map:') ? 'map' : channel.startsWith('guild:') ? 'guild' : channel;
    return { id, channel: ch, from, body, at: at.toISOString(), ...(to ? { to } : {}) };
  }

  private async chat(s: Socket, raw: unknown): Promise<{ ok: true } | { error: string }> {
    const id = s.data.characterId as string;
    const o = this.online.get(id);
    if (!o) return { error: 'Not connected' };
    const parsed = chatSchema.safeParse(raw);
    if (!parsed.success) return { error: 'That message can\'t be sent' };
    const body = clean(parsed.data.body);
    if (!body) return { error: 'Say something first' };
    const now = Date.now();
    o.chat = o.chat.filter((t) => now - t < CHAT_WINDOW);
    if (o.chat.length >= CHAT_BURST) return { error: 'Slow down a little' };
    o.chat.push(now);
    const from = { id, name: o.p.name };
    const ch = parsed.data.channel;
    if (ch === 'whisper') {
      if (!parsed.data.to) return { error: 'Whisper to whom?' };
      const [t] = await this.db.select({ id: characters.id, name: characters.name }).from(characters).where(sql`lower(${characters.name}) = lower(${parsed.data.to})`);
      if (!t) return { error: `No tamer named ${parsed.data.to}` };
      if (t.id === id) return { error: 'Talking to yourself?' };
      if (!this.online.has(t.id)) return { error: `${t.name} is offline` };
      const [m] = await this.db.insert(messages).values({ fromId: id, toId: t.id, channel: 'whisper', body }).returning();
      const l = this.line(m.id, 'whisper', from, body, m.createdAt, t.name);
      this.io.to([`char:${t.id}`, `char:${id}`]).emit('chat', l);
      return { ok: true };
    }
    if (ch === 'party') {
      const members = partyMemberIds(id);
      if (members.length < 2) return { error: 'You are not in a party' };
      const l = this.line(`pty-${now}-${Math.random().toString(36).slice(2, 7)}`, 'party', from, body, new Date(now));
      this.io.to(members.map((m) => `char:${m}`)).emit('chat', l);
      return { ok: true };
    }
    if (ch === 'guild' && !o.guildId) return { error: 'You are not in a guild' };
    const room = ch === 'world' ? 'world' : ch === 'map' ? `map:${o.p.mapId}` : `guild:${o.guildId}`;
    const [m] = await this.db.insert(messages).values({ fromId: id, channel: room, body }).returning();
    const l = this.line(m.id, room, from, body, m.createdAt);
    if (ch === 'world') this.io.emit('chat', l); else this.io.to(room).emit('chat', l);
    return { ok: true };
  }

  close() { return this.io.close(); }
}
