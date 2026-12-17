/**
 * Live MMORPG player inspection and 3-tamer Party system.
 * Parties are session-scoped co-op groups: members chat on [Party], track each other's HP & map live,
 * and earn a +15% Party Bond XP bonus when winning wild or dungeon battles on the same map as a party mate.
 */
import { eq, inArray } from 'drizzle-orm';
import { CLASSES, fighterPower, getMap, SPECIES, type Appearance, type ClassId } from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characterEquipment, characterStats as statsT, characters, itemInstances } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { allyFighters } from '../battles/service.js';
import { fullStats, type CharacterRow } from '../characters/service.js';
import { listCreatures } from '../creatures/service.js';
import { byName, guildOf } from './service.js';

export const PARTY_MAX = 3;
export const PARTY_INVITE_MS = 60_000;
export const PARTY_XP_BONUS = 0.15;

interface PartyGroup {
  id: string;
  leaderId: string;
  members: string[];
}

interface PartyInvite {
  fromId: string;
  fromName: string;
  fromLevel: number;
  fromClassId: string;
  toId: string;
  expiresAt: number;
}

const groups = new Map<string, PartyGroup>();
const byMember = new Map<string, string>();
/** Keyed by `${fromId}:${toId}` */
const invites = new Map<string, PartyInvite>();

function sweepInvites() {
  const now = Date.now();
  for (const [k, inv] of invites) {
    if (inv.expiresAt <= now) invites.delete(k);
  }
}

export function partyMemberIds(characterId: string): string[] {
  const gid = byMember.get(characterId);
  if (!gid) return [];
  return [...(groups.get(gid)?.members ?? [])];
}

export function partyGroupOf(characterId: string): { id: string; leaderId: string; members: string[] } | null {
  const gid = byMember.get(characterId);
  if (!gid) return null;
  const g = groups.get(gid);
  return g ? { id: g.id, leaderId: g.leaderId, members: [...g.members] } : null;
}

export interface PartyMemberView {
  id: string;
  name: string;
  classId: string;
  className: string;
  level: number;
  appearance: Appearance;
  mapId: string;
  mapName: string;
  hp: number;
  maxHp: number;
  online: boolean;
  leader: boolean;
}

export interface PartyInviteView {
  fromId: string;
  fromName: string;
  fromLevel: number;
  fromClassId: string;
  expiresAt: number;
}

export interface PartyStateView {
  party: { id: string; leaderId: string; members: PartyMemberView[] } | null;
  invites: PartyInviteView[];
}

export async function partyView(tx: Tx, characterId: string, isOnline: (id: string) => boolean): Promise<PartyStateView> {
  sweepInvites();
  const incoming: PartyInviteView[] = [];
  for (const inv of invites.values()) {
    if (inv.toId === characterId) {
      incoming.push({
        fromId: inv.fromId,
        fromName: inv.fromName,
        fromLevel: inv.fromLevel,
        fromClassId: inv.fromClassId,
        expiresAt: inv.expiresAt,
      });
    }
  }
  const gid = byMember.get(characterId);
  const g = gid ? groups.get(gid) : undefined;
  if (!g) return { party: null, invites: incoming };

  const rows = await tx.select().from(characters).where(inArray(characters.id, g.members));
  const stRows = await tx.select().from(statsT).where(inArray(statsT.characterId, g.members));
  const charById = new Map(rows.map((r) => [r.id, r]));
  const stById = new Map(stRows.map((s) => [s.characterId, s]));

  const members: PartyMemberView[] = [];
  for (const mid of g.members) {
    const c = charById.get(mid);
    if (!c) continue;
    const maxStats = await fullStats(tx, c);
    const st = stById.get(mid);
    members.push({
      id: c.id,
      name: c.name,
      classId: c.classId,
      className: CLASSES[c.classId as ClassId]?.name ?? c.classId,
      level: c.level,
      appearance: c.appearance as Appearance,
      mapId: c.mapId,
      mapName: getMap(c.mapId).name,
      hp: Math.min(st?.hp ?? maxStats.hp, maxStats.hp),
      maxHp: maxStats.hp,
      online: mid === characterId || isOnline(mid),
      leader: mid === g.leaderId,
    });
  }
  return { party: { id: g.id, leaderId: g.leaderId, members }, invites: incoming };
}

export async function partyInvite(tx: Tx, me: CharacterRow, targetName: string): Promise<{ toId: string; toName: string; message: string }> {
  sweepInvites();
  const them = await byName(tx, targetName);
  if (them.id === me.id) throw new HttpError(400, 'You cannot invite yourself to a party');
  if (byMember.has(them.id)) throw new HttpError(409, `${them.name} is already in a party`);
  const myGid = byMember.get(me.id);
  if (myGid) {
    const g = groups.get(myGid)!;
    if (g.members.length >= PARTY_MAX) throw new HttpError(409, `Your party is full (${PARTY_MAX}/${PARTY_MAX})`);
  }
  const key = `${me.id}:${them.id}`;
  invites.set(key, {
    fromId: me.id,
    fromName: me.name,
    fromLevel: me.level,
    fromClassId: me.classId,
    toId: them.id,
    expiresAt: Date.now() + PARTY_INVITE_MS,
  });
  return { toId: them.id, toName: them.name, message: `Party invite sent to ${them.name}` };
}

export async function partyAccept(tx: Tx, me: CharacterRow, fromId: string): Promise<{ notifyIds: string[]; message: string }> {
  sweepInvites();
  if (byMember.has(me.id)) throw new HttpError(409, 'Leave your current party first');
  const key = `${fromId}:${me.id}`;
  const inv = invites.get(key);
  if (!inv) throw new HttpError(404, 'That party invite expired');
  invites.delete(key);

  const [inviter] = await tx.select().from(characters).where(eq(characters.id, fromId));
  if (!inviter) throw new HttpError(404, 'That tamer could not be found');

  let gid = byMember.get(fromId);
  let g = gid ? groups.get(gid) : undefined;
  if (g) {
    if (g.members.length >= PARTY_MAX) throw new HttpError(409, 'That party is already full');
    g.members.push(me.id);
    byMember.set(me.id, g.id);
  } else {
    gid = `pty-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    g = { id: gid, leaderId: fromId, members: [fromId, me.id] };
    groups.set(gid, g);
    byMember.set(fromId, gid);
    byMember.set(me.id, gid);
  }
  // clear any other pending invites addressed to me
  for (const [k, other] of invites) if (other.toId === me.id) invites.delete(k);
  return { notifyIds: [...g.members], message: `Joined ${inviter.name}'s party!` };
}

export function partyDecline(meId: string, fromId: string): { fromId: string } {
  sweepInvites();
  invites.delete(`${fromId}:${meId}`);
  return { fromId };
}

export function partyLeave(characterId: string): { notifyIds: string[]; message: string } {
  for (const [k, inv] of invites) {
    if (inv.fromId === characterId || inv.toId === characterId) invites.delete(k);
  }
  const gid = byMember.get(characterId);
  if (!gid) return { notifyIds: [], message: 'You left the party' };
  const g = groups.get(gid);
  byMember.delete(characterId);
  if (!g) return { notifyIds: [], message: 'You left the party' };
  const former = [...g.members];
  g.members = g.members.filter((m) => m !== characterId);
  if (g.members.length <= 1) {
    for (const rem of g.members) byMember.delete(rem);
    groups.delete(gid);
    return { notifyIds: former, message: 'The party has disbanded' };
  }
  if (g.leaderId === characterId) g.leaderId = g.members[0];
  return { notifyIds: former, message: 'You left the party' };
}

export function partyKick(leaderId: string, targetId: string): { notifyIds: string[]; message: string } {
  if (leaderId === targetId) throw new HttpError(400, 'Use Leave Party instead');
  const gid = byMember.get(leaderId);
  const g = gid ? groups.get(gid) : undefined;
  if (!g) throw new HttpError(409, 'You are not in a party');
  if (g.leaderId !== leaderId) throw new HttpError(403, 'Only the party leader can remove members');
  if (!g.members.includes(targetId)) throw new HttpError(404, 'That tamer is not in your party');
  byMember.delete(targetId);
  const former = [...g.members];
  g.members = g.members.filter((m) => m !== targetId);
  if (g.members.length <= 1) {
    for (const rem of g.members) byMember.delete(rem);
    groups.delete(gid!);
  }
  return { notifyIds: former, message: 'Party member removed' };
}

/** Count of party mates currently standing on the same map as `characterId` (excluding `characterId`). */
export async function partyAlliesOnMap(tx: Tx, characterId: string, mapId: string): Promise<number> {
  const mates = partyMemberIds(characterId).filter((id) => id !== characterId);
  if (!mates.length) return 0;
  const rows = await tx.select({ id: characters.id, mapId: characters.mapId }).from(characters).where(inArray(characters.id, mates));
  return rows.filter((r) => r.mapId === mapId).length;
}

// ------------------------------------------------------------------ public player inspect
export interface PlayerInspectView {
  id: string;
  name: string;
  classId: string;
  className: string;
  level: number;
  title: string | null;
  appearance: Appearance;
  guild: { name: string; rank: string } | null;
  mapId: string;
  mapName: string;
  online: boolean;
  power: number;
  stats: Record<'hp' | 'mp' | 'atk' | 'def' | 'spd' | 'crit' | 'res', number>;
  equipment: Partial<Record<'weapon' | 'armor' | 'accessory', { itemId: string; enhance: number }>>;
  team: { speciesId: string; name: string; level: number; awakening: number }[];
  record: { won: number; caught: number };
}

export async function inspectPlayer(tx: Tx, name: string, isOnline: (id: string) => boolean): Promise<PlayerInspectView> {
  const c = await byName(tx, name);
  const stats = await fullStats(tx, c);
  const [st] = await tx.select().from(statsT).where(eq(statsT.characterId, c.id));
  const g = await guildOf(tx, c.id);
  const equipRows = await tx.select({ slot: characterEquipment.slot, itemId: itemInstances.itemId, enhance: itemInstances.enhance })
    .from(characterEquipment).innerJoin(itemInstances, eq(itemInstances.id, characterEquipment.itemInstanceId))
    .where(eq(characterEquipment.characterId, c.id));
  const creatures = await listCreatures(tx, c.id);
  const team = creatures
    .filter((p) => p.location === 'team')
    .sort((a, b) => (a.teamSlot ?? 0) - (b.teamSlot ?? 0))
    .map((p) => ({
      speciesId: p.speciesId,
      name: p.nickname || SPECIES[p.speciesId]?.name || p.speciesId,
      level: p.level,
      awakening: p.awakening ?? 0,
    }));
  const { ch, pets } = await allyFighters(tx, c);
  const power = [ch, ...pets].reduce((t, f) => t + fighterPower(f), 0);
  return {
    id: c.id,
    name: c.name,
    classId: c.classId,
    className: CLASSES[c.classId as ClassId]?.name ?? c.classId,
    level: c.level,
    title: c.title,
    appearance: c.appearance as Appearance,
    guild: g ? { name: g.name, rank: g.rank } : null,
    mapId: c.mapId,
    mapName: getMap(c.mapId).name,
    online: isOnline(c.id),
    power,
    stats,
    equipment: Object.fromEntries(equipRows.map((e) => [e.slot, { itemId: e.itemId, enhance: e.enhance }])),
    team,
    record: { won: st?.battlesWon ?? 0, caught: st?.creaturesCaught ?? 0 },
  };
}
