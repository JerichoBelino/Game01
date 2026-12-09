import { and, eq, sql } from 'drizzle-orm';
import {
  applyQuestEvents, applyXp, getMap, getSpecies, initialProgress, MAPS, ITEMS, MAX_CHAR_LEVEL, objectiveNeed, questAvailable, questDay, questReady, QUESTS,
  type QuestDef, type QuestEvent, type QuestStatus,
} from '@wildbond/shared';
import type { Tx } from '../../db/client.js';
import { characters, questProgress } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { addItem, changeCurrency } from '../economy/service.js';
import { healCharacter, type CharacterRow } from '../characters/service.js';

interface Progress { have: number[]; day?: string }

/** Every quest this character has touched, keyed by quest id. */
export async function questStates(tx: Tx, characterId: string): Promise<Record<string, QuestStatus>> {
  const rows = await tx.select().from(questProgress).where(eq(questProgress.characterId, characterId));
  const out: Record<string, QuestStatus> = {};
  for (const r of rows) {
    if (!QUESTS[r.questId]) continue;
    const p = r.progress as Progress;
    out[r.questId] = { status: r.status as QuestStatus['status'], have: p.have ?? [], day: p.day };
  }
  return out;
}

export interface QuestUpdate { id: string; title: string; text: string; ready: boolean }

/** Feeds game events into active quests. Returns a short line per quest that moved, for the client to toast. */
export async function questEvents(tx: Tx, characterId: string, events: QuestEvent[]): Promise<QuestUpdate[]> {
  if (!events.length) return [];
  const rows = await tx.select().from(questProgress)
    .where(and(eq(questProgress.characterId, characterId), eq(questProgress.status, 'active'))).for('update');
  const updates: QuestUpdate[] = [];
  for (const r of rows) {
    const def = QUESTS[r.questId];
    if (!def) continue;
    const p = r.progress as Progress;
    const next = applyQuestEvents(def, p.have ?? [], events);
    if (!next) continue;
    await tx.update(questProgress).set({ progress: { ...p, have: next }, updatedAt: sql`now()` })
      .where(and(eq(questProgress.characterId, characterId), eq(questProgress.questId, def.id)));
    const i = def.objectives.findIndex((o, j) => next[j] !== (p.have?.[j] ?? 0));
    const o = def.objectives[i];
    const ready = questReady(def, next);
    updates.push({ id: def.id, title: def.title, ready, text: ready ? `${def.title}: complete! Return to ${npcName(def.turnIn)}.` : `${def.title}: ${o.text} ${next[i]}/${objectiveNeed(o)}` });
  }
  return updates;
}

export function npcName(id: string) {
  for (const m of Object.values(MAPS)) {
    const n = m.npcs.find((x) => x.id === id);
    if (n) return n.name;
  }
  return id;
}

export interface QuestOffer { id: string; title: string; kind: QuestDef['kind']; summary: string; objectives: string[]; rewards: QuestDef['rewards'] }
const offerOf = (d: QuestDef): QuestOffer => ({
  id: d.id, title: d.title, kind: d.kind, summary: d.summary,
  objectives: d.objectives.map((o) => ('count' in o && o.count > 1 ? `${o.text} (${o.count})` : o.text)), rewards: d.rewards,
});

/**
 * Quest business when talking to an NPC: hand in a finished quest, or offer a new one.
 * Returns null when the NPC has nothing quest-related to say.
 */
export async function npcQuestTalk(tx: Tx, c: CharacterRow, npcId: string): Promise<{ lines: string[]; offer?: QuestOffer; turnedIn?: string; refresh?: boolean; reminder?: string[] } | null> {
  const states = await questStates(tx, c.id);
  const defs = Object.values(QUESTS);
  const ready = defs.find((d) => d.turnIn === npcId && states[d.id]?.status === 'active' && questReady(d, states[d.id].have));
  if (ready) {
    const lines = await completeQuest(tx, c, ready);
    return { lines, turnedIn: ready.id, refresh: true };
  }
  const offer = defs.find((d) => d.giver === npcId && questAvailable(d, c.level, states));
  if (offer) return { lines: offer.offer, offer: offerOf(offer) };
  const active = defs.find((d) => (d.giver === npcId || d.turnIn === npcId) && states[d.id]?.status === 'active');
  if (active) return { lines: [], reminder: active.turnIn === npcId || active.giver === npcId ? active.reminder : [] };
  return null;
}

async function completeQuest(tx: Tx, c: CharacterRow, def: QuestDef): Promise<string[]> {
  const ref = { kind: 'quest_reward', refType: 'quest', refId: def.id };
  const r = def.rewards;
  const [locked] = await tx.update(questProgress).set({ status: 'completed', progress: { have: def.objectives.map(objectiveNeed), day: questDay() }, updatedAt: sql`now()` })
    .where(and(eq(questProgress.characterId, c.id), eq(questProgress.questId, def.id), eq(questProgress.status, 'active'))).returning();
  if (!locked) throw new HttpError(409, 'Quest already handed in');
  const cx = applyXp(c.level, c.xp, r.xp, MAX_CHAR_LEVEL);
  await tx.update(characters).set({ level: cx.level, xp: cx.xp, ...(r.title ? { title: r.title } : {}), ...(r.flag ? { flags: { ...c.flags, [r.flag]: true } } : {}), updatedAt: sql`now()` }).where(eq(characters.id, c.id));
  if (cx.gained) await healCharacter(tx, { ...c, level: cx.level });
  if (r.gold) await changeCurrency(tx, c.id, 'gold', r.gold, ref);
  if (r.gems) await changeCurrency(tx, c.id, 'gems', r.gems, ref);
  for (const [itemId, qty] of r.items ?? []) await addItem(tx, c.id, itemId, qty, ref);
  const parts = [`${r.xp} XP`, `${r.gold} gold`, ...(r.gems ? [`${r.gems} gems`] : []), ...(r.items ?? []).map(([i, n]) => `${n} ${ITEMS[i].name}`)];
  return [
    ...def.complete,
    `Quest complete: ${def.title}. Received ${parts.join(', ')}.`,
    ...(r.title ? [`New title: « ${r.title} »`] : []),
    ...(cx.gained ? [`${c.name} reached level ${cx.level}!`] : []),
  ];
}

/** Accept a quest from its giver, who must be next to the character on the same map. */
export async function acceptQuest(tx: Tx, c: CharacterRow, questId: string) {
  const def = QUESTS[questId];
  if (!def) throw new HttpError(404, 'Unknown quest');
  const map = getMap(c.mapId);
  const giver = map.npcs.find((n) => n.id === def.giver);
  const at = giver && findTile(map.tiles, giver.char);
  if (!at || Math.abs(at.x - c.x) + Math.abs(at.y - c.y) !== 1) throw new HttpError(409, `Talk to ${npcName(def.giver)} to take this quest`);
  const states = await questStates(tx, c.id);
  if (!questAvailable(def, c.level, states)) throw new HttpError(409, 'That quest isn\'t available right now');
  const progress = { have: initialProgress(def, c.flags) };
  await tx.insert(questProgress).values({ characterId: c.id, questId, status: 'active', progress })
    .onConflictDoUpdate({ target: [questProgress.characterId, questProgress.questId], set: { status: 'active', progress, updatedAt: sql`now()` } });
  return def;
}

/** Abandon an active quest (dailies and side quests can be picked up again). */
export async function abandonQuest(tx: Tx, characterId: string, questId: string) {
  const r = await tx.delete(questProgress)
    .where(and(eq(questProgress.characterId, characterId), eq(questProgress.questId, questId), eq(questProgress.status, 'active'))).returning();
  if (!r.length) throw new HttpError(404, 'No such active quest');
}

function findTile(tiles: string[], ch: string) {
  for (let y = 0; y < tiles.length; y++) {
    const x = tiles[y].indexOf(ch);
    if (x >= 0) return { x, y };
  }
  return null;
}

/** Quest log entries for the character view. */
export function questLog(states: Record<string, QuestStatus>) {
  return Object.entries(states).map(([id, s]) => {
    const d = QUESTS[id];
    return {
      id, title: d.title, kind: d.kind, status: s.status, summary: d.summary, turnIn: npcName(d.turnIn), day: s.day,
      ready: s.status === 'active' && questReady(d, s.have),
      objectives: d.objectives.map((o, i) => ({ text: o.text, have: Math.min(s.have[i] ?? 0, objectiveNeed(o)), need: objectiveNeed(o) })),
      rewards: d.rewards,
    };
  });
}

/** Quest events from a finished battle on the given map. */
export function battleQuestEvents(mapId: string, defeated: string[], caught: string[], bossId: string | null): QuestEvent[] {
  return [
    ...defeated.map((s) => ({ kind: 'defeat' as const, speciesId: s, element: getSpecies(s).element, map: mapId })),
    ...caught.map((s) => ({ kind: 'catch' as const, speciesId: s, element: getSpecies(s).element, map: mapId })),
    ...(bossId ? [{ kind: 'boss' as const, bossId }] : []),
  ];
}
