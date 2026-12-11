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
  q({
    id: 'main_cinder_ascent', kind: 'main', title: 'Into the Cinder Crags', giver: 'coral', turnIn: 'mara', minLevel: 18, requires: ['main_maelstrom'],
    summary: 'Cross the mountain pass or north cliff trail into the Cinder Crags and meet Ridge Scout Mara.',
    offer: ['Harbormaster Coral: With the storms quiet, word arrived from Basalt Outpost. Earth and Fire creatures are stirring in the Cinder Crags.', 'Harbormaster Coral: Head north up the cliff trail—or north-east from Dusk Thicket—and find Ridge Scout Mara.'],
    reminder: ['Harbormaster Coral: Ridge Scout Mara is waiting at Basalt Outpost in the Cinder Crags.'],
    complete: ['Ridge Scout Mara: You\'re the Stormbreaker from Saltwind? Good. These crags need a steady tamer.'],
    objectives: [{ kind: 'reach', map: 'cinder_crags', text: 'Reach Cinder Crags' }, { kind: 'talk', npc: 'mara', text: 'Speak to Ridge Scout Mara' }],
    rewards: { xp: 1800, gold: 900, gems: 60, items: [['hi_potion', 3], ['great_seal', 2]] },
  }),
  q({
    id: 'main_molten_titan', kind: 'main', title: 'Crown of Basalt', giver: 'mara', turnIn: 'mara', minLevel: 22, requires: ['main_cinder_ascent'],
    summary: 'Calm the Ember Caldera and defeat Terraclast Alpha across the eastern magma bridge.',
    offer: ['Ridge Scout Mara: Terraclast Alpha has been shaking the whole caldera. Thin out the Fire and Earth pack first, then face the Alpha itself.'],
    reminder: ['Ridge Scout Mara: Cross the magma bridge east of Basalt Outpost when you are ready for Terraclast Alpha.'],
    complete: ['Ridge Scout Mara: Even the caldera fell quiet! The high pass to Stormspire Plateau is clear now.'],
    objectives: [
      { kind: 'defeat', count: 5, map: 'cinder_crags', text: 'Defeat creatures in Cinder Crags' },
      { kind: 'boss', boss: 'terraclast_alpha', text: 'Defeat Terraclast Alpha' },
    ],
    rewards: { xp: 3200, gold: 1400, gems: 90, items: [['ember_core', 1], ['prime_seal', 2]], title: 'Cragbreaker' },
  }),
  q({
    id: 'main_storm_sovereign', kind: 'main', title: 'Above the Cloudline', giver: 'mara', turnIn: 'lin', minLevel: 28, requires: ['main_molten_titan'],
    summary: 'Climb to Stormspire Plateau, speak with Wind-Sage Lin, and defeat Tempestral Sovereign.',
    offer: ['Ridge Scout Mara: Above the crags lies Stormspire Plateau. Wind-Sage Lin can guide you to the Sovereign of the peaks.'],
    reminder: ['Ridge Scout Mara: Follow the eastern ridge path out of Ember Caldera up to Stormspire Plateau.'],
    complete: ['Wind-Sage Lin: You weathered the Sovereign\'s gale! Look east—the Astral Gate answers to your strength now.'],
    objectives: [
      { kind: 'reach', map: 'storm_spire', text: 'Reach Stormspire Plateau' },
      { kind: 'boss', boss: 'tempestral_boss', text: 'Defeat Tempestral Sovereign' },
      { kind: 'talk', npc: 'lin', text: 'Report to Wind-Sage Lin' },
    ],
    rewards: { xp: 5200, gold: 2200, gems: 120, items: [['prime_seal', 2], ['mega_potion', 2]], title: 'Skybound' },
  }),
  q({
    id: 'main_moonless_dragon', kind: 'main', title: 'The Moonless Sky', giver: 'lin', turnIn: 'sera', minLevel: 38, requires: ['main_storm_sovereign'],
    summary: 'Enter the Astral Sanctum and confront Umbraxis in the Twilight Ruins.',
    offer: ['Wind-Sage Lin: Beyond the Astral Gate floats the Astral Sanctum. Umbraxis has awakened there—seek Astral Oracle Sera once you face it.'],
    reminder: ['Wind-Sage Lin: Head east through Cloudcrest Meadows to enter the Astral Sanctum.'],
    complete: ['Astral Oracle Sera: Even the moonless dragon bowed before your bond. Yet one higher legend still swims above the starlit shoals…'],
    objectives: [
      { kind: 'reach', map: 'astral_sanctum', text: 'Reach Astral Sanctum' },
      { kind: 'boss', boss: 'umbraxis', text: 'Defeat Umbraxis' },
      { kind: 'talk', npc: 'sera', text: 'Speak to Astral Oracle Sera' },
    ],
    rewards: { xp: 8500, gold: 3400, gems: 180, items: [['prime_seal', 3], ['ember_core', 2]], title: 'Eclipse Walker' },
  }),
  q({
    id: 'main_starlit_song', kind: 'main', title: 'Song of the Starlit Sea', giver: 'sera', turnIn: 'sera', minLevel: 45, requires: ['main_moonless_dragon'],
    summary: 'Cross the northern astral bridge and challenge the mythical Eonwhale.',
    offer: ['Astral Oracle Sera: Eonwhale has answered the Sanctum\'s resonance. Cross the northern astral bridge and test your team against the sky-whale itself.'],
    reminder: ['Astral Oracle Sera: Bring Prime Seals and Elixir Draughts if you hope to bond with Eonwhale in phase 2.'],
    complete: ['Astral Oracle Sera: Starlight and sea-song answer your call! Your name will echo across every region of Wildbond.'],
    objectives: [{ kind: 'boss', boss: 'eonwhale', text: 'Defeat Eonwhale' }],
    rewards: { xp: 14000, gold: 6000, gems: 300, items: [['eclipse_signet', 1], ['prime_seal', 3]], title: 'Astral Legend' },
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
  q({
    id: 'side_ember_forging', kind: 'side', title: 'Ash and Ore', giver: 'vorn', turnIn: 'vorn', minLevel: 18,
    summary: 'Forge-Master Vorn wants field notes on Cinder Crags natives.',
    offer: ['Forge-Master Vorn: Ashhounds and Craghorns feed on the heat of these ridges. Bond with one and defeat a few caldera beasts for my ledger.'],
    reminder: ['Forge-Master Vorn: Ashhounds prowl the caldera; Craghorns patrol the ridge.'],
    complete: ['Forge-Master Vorn: Fine work! Here—an Ember Core for awakening your strongest partner.'],
    objectives: [
      { kind: 'catch', count: 1, species: ['ashhound', 'craghorn', 'scorchwing'], text: 'Bond with a Cinder Crags native' },
      { kind: 'defeat', count: 4, map: 'cinder_crags', text: 'Defeat wild creatures in Cinder Crags' },
    ],
    rewards: { xp: 1400, gold: 700, gems: 35, items: [['ember_core', 1], ['forge_stone', 2]] },
  }),
  q({
    id: 'side_storm_survey', kind: 'side', title: 'Charged Skies', giver: 'iva', turnIn: 'iva', minLevel: 28,
    summary: 'Storm Outfitter Iva is mapping the packs across Stormspire Plateau.',
    offer: ['Storm Outfitter Iva: Voltlynx and Cloudharts rarely let tamers close. Show me you can bond one and clear the ridge.'],
    reminder: ['Storm Outfitter Iva: Look for Voltlynx on Thunder Ridge and Cloudharts in Cloudcrest Meadows.'],
    complete: ['Storm Outfitter Iva: Impressive! Take these Prime Seals for the peaks ahead.'],
    objectives: [
      { kind: 'catch', count: 1, species: ['voltlynx', 'cloudhart', 'zephyrine'], text: 'Bond with a Stormspire native' },
      { kind: 'defeat', count: 5, map: 'storm_spire', text: 'Defeat wild creatures on Stormspire Plateau' },
    ],
    rewards: { xp: 2600, gold: 1200, gems: 45, items: [['prime_seal', 2], ['mega_potion', 1]] },
  }),
  q({
    id: 'side_astral_echoes', kind: 'side', title: 'Echoes of Starlight', giver: 'joren', turnIn: 'joren', minLevel: 40,
    summary: 'Archivist Joren seeks data on the creatures of the Astral Sanctum.',
    offer: ['Archivist Joren: Voidmoths, Starfins, and Duskmanes carry traces of the old sky. Bond with one for the archive.'],
    reminder: ['Archivist Joren: Voidmoths roam the Twilight Ruins; Starfins swim the Starlit Shoals.'],
    complete: ['Archivist Joren: Remarkable clarity! The archive honours your bond.'],
    objectives: [
      { kind: 'catch', count: 1, species: ['voidmoth', 'starfin', 'duskmane'], text: 'Bond with an Astral Sanctum native' },
      { kind: 'defeat', count: 5, map: 'astral_sanctum', text: 'Defeat creatures in Astral Sanctum' },
    ],
    rewards: { xp: 4500, gold: 2000, gems: 60, items: [['ember_core', 1], ['prime_seal', 2]] },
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
  q({
    id: 'daily_crag_sweep', kind: 'daily', title: 'Caldera Watch', giver: 'mara', turnIn: 'mara', minLevel: 18,
    summary: 'Keep the Cinder Crags paths safe each day.',
    offer: ['Ridge Scout Mara: Need daily work? Clear six creatures from the ridges and caldera.'],
    reminder: ['Ridge Scout Mara: Six wins anywhere in Cinder Crags.'],
    complete: ['Ridge Scout Mara: Roads are clear for another day. Here\'s your pay.'],
    objectives: [{ kind: 'defeat', count: 6, map: 'cinder_crags', text: 'Defeat creatures in Cinder Crags' }],
    rewards: { xp: 900, gold: 550, gems: 20, items: [['hi_potion', 2], ['forge_stone', 1]] },
  }),
  q({
    id: 'daily_sanctum_vigil', kind: 'daily', title: 'Astral Vigil', giver: 'sera', turnIn: 'sera', minLevel: 38,
    summary: 'Maintain balance across the Astral Sanctum each day.',
    offer: ['Astral Oracle Sera: The starlit shoals stir daily. Quiet five creatures here and take these blessings.'],
    reminder: ['Astral Oracle Sera: Five creatures in the Astral Sanctum.'],
    complete: ['Astral Oracle Sera: Peace returns to the Sanctum until tomorrow.'],
    objectives: [{ kind: 'defeat', count: 5, map: 'astral_sanctum', text: 'Defeat creatures in Astral Sanctum' }],
    rewards: { xp: 2400, gold: 1200, gems: 30, items: [['mega_potion', 2], ['prime_seal', 1]] },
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
