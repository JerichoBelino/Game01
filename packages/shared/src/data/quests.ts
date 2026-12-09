/**
 * Quests: main story, side quests and daily quests. Pure data + pure rules; the server applies them.
 *
 * Progress is a list of counters, one per objective (`have[i]`). Events come from battles
 * (defeat / catch / boss), from talking to NPCs and from arriving on a map.
 */
import type { Element } from '../elements.js';
import { BOSSES } from './bosses.js';

export type QuestKind = 'main' | 'side' | 'daily';

export type Objective =
  | { kind: 'defeat' | 'catch'; count: number; species?: string[]; element?: Element; map?: string; text: string }
  | { kind: 'boss'; boss: string; text: string }
  | { kind: 'talk'; npc: string; text: string }
  | { kind: 'reach'; map: string; text: string };

export type QuestEvent =
  | { kind: 'defeat' | 'catch'; speciesId: string; element: Element; map: string }
  | { kind: 'boss'; bossId: string }
  | { kind: 'talk'; npc: string }
  | { kind: 'reach'; map: string };

export interface QuestRewards { xp: number; gold: number; gems?: number; items?: [string, number][]; title?: string; /** story flag set on hand-in */ flag?: string }

export interface QuestDef {
  id: string;
  kind: QuestKind;
  title: string;
  /** NPC id that offers the quest */
  giver: string;
  /** NPC id that takes it back (usually the giver) */
  turnIn: string;
  minLevel: number;
  requires?: string[];
  summary: string;
  offer: string[];
  reminder: string[];
  complete: string[];
  objectives: Objective[];
  rewards: QuestRewards;
}

export interface QuestStatus { status: 'active' | 'completed'; have: number[]; day?: string }

const q = (d: QuestDef) => d;

export const QUESTS: Record<string, QuestDef> = Object.fromEntries([
  // ------------------------------------------------------------------ main story
  q({
    id: 'main_first_steps', kind: 'main', title: 'First Steps', giver: 'maple', turnIn: 'maple', minLevel: 1,
    summary: 'Prove you can hold your own in the tall grass around Sunmeadow.',
    offer: ['Elder Maple: Every tamer starts in the grass. Win three battles against wild creatures and come back to me.'],
    reminder: ['Elder Maple: The tall grass west of the village is gentle. Three wins, then come see me.'],
    complete: ['Elder Maple: Three wins already! You and your team move well together.'],
    objectives: [{ kind: 'defeat', count: 3, text: 'Defeat wild creatures' }],
    rewards: { xp: 80, gold: 60, gems: 20, items: [['bond_seal', 2]] },
  }),
  q({
    id: 'main_a_bond', kind: 'main', title: 'A Bond Is Born', giver: 'maple', turnIn: 'maple', minLevel: 1, requires: ['main_first_steps'],
    summary: 'Weaken a wild creature and bind it with a Bond Seal.',
    offer: ['Elder Maple: A tamer is nothing without bonds. Weaken a wild creature, then throw a Bond Seal.', 'Elder Maple: Sleep and stun make it much easier.'],
    reminder: ['Elder Maple: Bring its HP down first. A sleeping creature can\'t shake a seal loose.'],
    complete: ['Elder Maple: Look at that — it trusts you already. Treat it well.'],
    objectives: [{ kind: 'catch', count: 1, text: 'Bond with a wild creature' }],
    rewards: { xp: 120, gold: 80, gems: 20, items: [['great_seal', 1]] },
  }),
  q({
    id: 'main_warden', kind: 'main', title: 'The Warden\'s Trial', giver: 'maple', turnIn: 'maple', minLevel: 6, requires: ['main_a_bond'],
    summary: 'Defeat Warden Ilex, keeper of the Dusk Thicket.',
    offer: ['Elder Maple: Warden Ilex guards the Dusk Thicket to the north-east. No tamer leaves Sunmeadow without the Warden\'s blessing.', 'Elder Maple: Earth and Lightning grow thick in that grove. Plan your elements.'],
    reminder: ['Elder Maple: Ilex waits in the thicket. Rest at the spring before you go.'],
    complete: ['Elder Maple: The Warden\'s badge… I knew you had it in you.'],
    objectives: [{ kind: 'boss', boss: 'ilex', text: 'Defeat Warden Ilex' }],
    rewards: { xp: 400, gold: 250, gems: 40 },
  }),
  q({
    id: 'main_coast_road', kind: 'main', title: 'The Coast Road', giver: 'maple', turnIn: 'coral', minLevel: 10, requires: ['main_warden'],
    summary: 'Follow the road south-east out of Sunmeadow to Saltwind Coast and find Harbormaster Coral.',
    offer: ['Elder Maple: The coast road is open again. Saltwind\'s harbormaster has been asking for a capable tamer.', 'Elder Maple: Take the path east along the southern meadow. Coral will be by the pier.'],
    reminder: ['Elder Maple: The road starts at the far south-east of the East Meadow.'],
    complete: ['Harbormaster Coral: Maple sent you? Thank the tides. We need help out here.'],
    objectives: [{ kind: 'reach', map: 'saltwind', text: 'Travel to Saltwind Coast' }, { kind: 'talk', npc: 'coral', text: 'Speak to Harbormaster Coral' }],
    rewards: { xp: 300, gold: 150, gems: 30, items: [['potion', 3]] },
  }),
  q({
    id: 'main_storm_tides', kind: 'main', title: 'Storm-Tossed Tides', giver: 'coral', turnIn: 'coral', minLevel: 12, requires: ['main_coast_road'],
    summary: 'Storms have stirred up the coast. Calm the creatures in the tidepools and dunes.',
    offer: ['Harbormaster Coral: Every storm drives the Water creatures inland and wakes the Lightning ones in the dunes.', 'Harbormaster Coral: Thin them out — four of each — and the boats can sail again.'],
    reminder: ['Harbormaster Coral: Tidepools for Water, the dune grass for Lightning. Four each.'],
    complete: ['Harbormaster Coral: The harbor is quiet for the first time in weeks. Saltwind owes you, Tidewalker.'],
    objectives: [
      { kind: 'defeat', count: 4, element: 'water', map: 'saltwind', text: 'Defeat Water creatures on the coast' },
      { kind: 'defeat', count: 4, element: 'lightning', map: 'saltwind', text: 'Defeat Lightning creatures on the coast' },
    ],
    rewards: { xp: 900, gold: 500, items: [['great_seal', 2]], title: 'Tidewalker', flag: 'tides_calmed', gems: 50 },
  }),
  q({
    id: 'main_maelstrom', kind: 'main', title: 'Eye of the Maelstrom', giver: 'coral', turnIn: 'coral', minLevel: 15, requires: ['main_storm_tides'],
    summary: 'The storms have a source: a Tidewyrm stirring beneath the reef. Face it in the eastern tidepools.',
    offer: ['Harbormaster Coral: The creatures are calmer, but the storms keep coming. The old sailors were right — a Tidewyrm sleeps under the reef.', 'Harbormaster Coral: It surfaces in the far eastern tidepools. Weaken it enough and… some say it can even be bonded.'],
    reminder: ['Harbormaster Coral: The far eastern tidepools, past the pier. Bring Lightning and Nature, and plenty of draughts.'],
    complete: ['Harbormaster Coral: Clear skies over Saltwind! Whatever you did out there, the whole harbor saw it.'],
    objectives: [{ kind: 'boss', boss: 'tidewyrm', text: 'Defeat the Tidewyrm' }],
    rewards: { xp: 1500, gold: 800, gems: 80, items: [['great_seal', 3], ['potion', 3]], title: 'Stormbreaker' },
  }),
  // ------------------------------------------------------------------ side quests
  q({
    id: 'side_pest_patrol', kind: 'side', title: 'Pest Patrol', giver: 'bram', turnIn: 'bram', minLevel: 2,
    summary: 'Emberats keep nibbling the village grain sacks. Chase a few off.',
    offer: ['Quartermaster Bram: Emberats! In my grain again! Beat three of them for me, would you?', 'Quartermaster Bram: They like the west meadow.'],
    reminder: ['Quartermaster Bram: Three Emberats. West meadow. My grain thanks you.'],
    complete: ['Quartermaster Bram: Peace and quiet in the storeroom. Here, for your trouble.'],
    objectives: [{ kind: 'defeat', count: 3, species: ['emberat'], text: 'Defeat Emberats' }],
    rewards: { xp: 100, gold: 150, gems: 15, items: [['potion', 2]] },
  }),
  q({
    id: 'side_spark', kind: 'side', title: 'A Spark of Curiosity', giver: 'rowan', turnIn: 'rowan', minLevel: 4,
    summary: 'Sage Rowan wants to study a Lightning creature up close.',
    offer: ['Sage Rowan: Lightning creatures change shape in curious ways. Bond with one and show me?'],
    reminder: ['Sage Rowan: Zapkins hop about in the meadows. Mothwisps glow in the thicket.'],
    complete: ['Sage Rowan: Marvellous! Feel the static in its fur. Thank you, young tamer.'],
    objectives: [{ kind: 'catch', count: 1, element: 'lightning', text: 'Bond with a Lightning creature' }],
    rewards: { xp: 200, gold: 100, gems: 15, items: [['ether', 2]] },
  }),
  q({
    id: 'side_tidepool_census', kind: 'side', title: 'Tidepool Census', giver: 'tamsin', turnIn: 'tamsin', minLevel: 12,
    summary: 'Fisher Tamsin is counting the creatures of the shallows.',
    offer: ['Fisher Tamsin: I keep a record of what lives in the tidepools. Bond with two Water creatures so I can take a look?'],
    reminder: ['Fisher Tamsin: Two Water creatures. Shellnooks are the easy ones.'],
    complete: ['Fisher Tamsin: Healthy shells, bright eyes. The pools are doing well. Take these.'],
    objectives: [{ kind: 'catch', count: 2, element: 'water', text: 'Bond with Water creatures' }],
    rewards: { xp: 350, gold: 300, gems: 20, items: [['great_seal', 2]] },
  }),
  q({
    id: 'side_new_faces', kind: 'side', title: 'New Faces on the Shore', giver: 'tamsin', turnIn: 'tamsin', minLevel: 12, requires: ['side_tidepool_census'],
    summary: 'Tamsin has spotted creatures that live nowhere but Saltwind. Bond with one of them.',
    offer: ['Fisher Tamsin: Seapups, Skerrows, Jellumes, Coralisks… you won\'t find them anywhere else. Bond with one for my notebook?'],
    reminder: ['Fisher Tamsin: Seapups and Skerrows in the dunes, Jellumes and the odd Coralisk in the tidepools.'],
    complete: ['Fisher Tamsin: A true Saltwind native! My notebook is nearly full.'],
    objectives: [{ kind: 'catch', count: 1, species: ['seapup', 'skerrow', 'jellume', 'coralisk'], text: 'Bond with a creature native to Saltwind' }],
    rewards: { xp: 400, gold: 250, gems: 20, items: [['great_seal', 1], ['ether', 1]] },
  }),
  // ------------------------------------------------------------------ daily quests (reset at midnight UTC)
  q({
    id: 'daily_patrol', kind: 'daily', title: 'Daily Patrol', giver: 'bram', turnIn: 'bram', minLevel: 3,
    summary: 'Keep the roads around Sunmeadow safe. Repeatable once a day.',
    offer: ['Quartermaster Bram: Fancy a daily job? Win six battles and I\'ll pay in seals.'],
    reminder: ['Quartermaster Bram: Six wins and come back. Any wild creature counts.'],
    complete: ['Quartermaster Bram: Good work. Same again tomorrow?'],
    objectives: [{ kind: 'defeat', count: 6, text: 'Defeat wild creatures' }],
    rewards: { xp: 150, gold: 120, gems: 10, items: [['bond_seal', 2]] },
  }),
  q({
    id: 'daily_harbor_watch', kind: 'daily', title: 'Harbor Watch', giver: 'coral', turnIn: 'coral', minLevel: 12, requires: ['main_coast_road'],
    summary: 'Help keep the harbor clear. Repeatable once a day.',
    offer: ['Harbormaster Coral: The coast never sleeps. Defeat five creatures around Saltwind each day and I\'ll make it worth your while.'],
    reminder: ['Harbormaster Coral: Five creatures anywhere on the coast.'],
    complete: ['Harbormaster Coral: Harbor\'s clear. See you tomorrow, tamer.'],
    objectives: [{ kind: 'defeat', count: 5, map: 'saltwind', text: 'Defeat creatures on Saltwind Coast' }],
    rewards: { xp: 400, gold: 250, gems: 15, items: [['potion', 2], ['ether', 1]] },
  }),
].map((d) => [d.id, d]));

export const objectiveNeed = (o: Objective) => ('count' in o ? o.count : 1);

/** UTC calendar day, used to reset daily quests. */
export const questDay = (d = new Date()) => d.toISOString().slice(0, 10);

/** True if this objective is advanced by the event. */
export function objectiveMatches(o: Objective, e: QuestEvent): boolean {
  if (o.kind !== e.kind) return false;
  switch (o.kind) {
    case 'defeat':
    case 'catch': {
      const ev = e as Extract<QuestEvent, { kind: 'defeat' | 'catch' }>;
      return (!o.species || o.species.includes(ev.speciesId)) && (!o.element || o.element === ev.element) && (!o.map || o.map === ev.map);
    }
    case 'boss': return o.boss === (e as Extract<QuestEvent, { kind: 'boss' }>).bossId;
    case 'talk': return o.npc === (e as Extract<QuestEvent, { kind: 'talk' }>).npc;
    case 'reach': return o.map === (e as Extract<QuestEvent, { kind: 'reach' }>).map;
  }
}

/**
 * Applies events to a quest's counters. Talk objectives only count once every earlier objective is done,
 * so "travel there, then speak to X" can't be finished out of order.
 * Returns the new counters, or null if nothing changed.
 */
export function applyQuestEvents(def: QuestDef, have: number[], events: QuestEvent[]): number[] | null {
  const next = def.objectives.map((_, i) => have[i] ?? 0);
  let changed = false;
  for (const e of events) {
    def.objectives.forEach((o, i) => {
      if (next[i] >= objectiveNeed(o) || !objectiveMatches(o, e)) return;
      if (o.kind === 'talk' && def.objectives.slice(0, i).some((p, j) => next[j] < objectiveNeed(p))) return;
      next[i]++;
      changed = true;
    });
  }
  return changed ? next : null;
}

export const questReady = (def: QuestDef, have: number[]) => def.objectives.every((o, i) => (have[i] ?? 0) >= objectiveNeed(o));

/** Counters for a freshly accepted quest: boss objectives already done count straight away. */
export function initialProgress(def: QuestDef, flags: Record<string, unknown>): number[] {
  return def.objectives.map((o) => (o.kind === 'boss' && flags[BOSSES[o.boss]?.flag] ? 1 : 0));
}

/** Can this quest be picked up now? */
export function questAvailable(def: QuestDef, level: number, states: Record<string, QuestStatus | undefined>, today = questDay()): boolean {
  if (level < def.minLevel) return false;
  if (def.requires?.some((r) => states[r]?.status !== 'completed')) return false;
  const s = states[def.id];
  if (!s) return true;
  if (def.kind === 'daily') return s.status === 'completed' && s.day !== today;
  return false;
}

/** Quest marker for an NPC: '?' a quest is ready to hand in, '!' a new quest is on offer. */
export function npcQuestMark(npcId: string, level: number, states: Record<string, QuestStatus | undefined>, today = questDay()): '?' | '!' | null {
  const defs = Object.values(QUESTS);
  if (defs.some((d) => d.turnIn === npcId && states[d.id]?.status === 'active' && questReady(d, states[d.id]!.have))) return '?';
  if (defs.some((d) => d.giver === npcId && questAvailable(d, level, states, today))) return '!';
  return null;
}
