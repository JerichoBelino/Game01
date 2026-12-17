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
  // ------------------------------------------------------------------ side quests: the southern frontiers
  q({
    id: 'side_lamplight', kind: 'side', title: 'Lamps for the Road', giver: 'tobin', turnIn: 'tobin', minLevel: 3,
    summary: 'Lamplighter Tobin wants Elder Maple to know the Willowbrook road is lit again.',
    offer: ['Lamplighter Tobin: The south road lamps are lit for the first time in years!', 'Lamplighter Tobin: Would you tell Elder Maple? She worries about travellers.'],
    reminder: ['Lamplighter Tobin: Elder Maple is up in Sunmeadow Village, north through the hedge.'],
    complete: ['Lamplighter Tobin: She said that? Ha! Then the lamps stay lit. Take this for the walk.'],
    objectives: [{ kind: 'talk', npc: 'maple', text: 'Tell Elder Maple about the lamps' }],
    rewards: { xp: 120, gold: 90, gems: 10, items: [['potion', 2]] },
  }),
  q({
    id: 'side_marsh_herbs', kind: 'side', title: 'Mistfen Remedies', giver: 'wren', turnIn: 'wren', minLevel: 5,
    summary: 'Herbalist Wren needs the marsh creatures calmed so she can gather herbs.',
    offer: ['Herbalist Wren: The Mistfen creatures are restless and trample my herbs.', 'Herbalist Wren: Win five battles in the marsh, and I can get back to picking.'],
    reminder: ['Herbalist Wren: Five battles in the Mistfen Marsh, west of Willowbrook.'],
    complete: ['Herbalist Wren: Quiet at last. These are fresh from the marsh — they work wonders.'],
    objectives: [{ kind: 'defeat', count: 5, map: 'sunmeadow', element: 'water', text: 'Defeat Water creatures in Sunmeadow' }],
    rewards: { xp: 260, gold: 180, gems: 15, items: [['potion', 3], ['ether', 1]] },
  }),
  q({
    id: 'side_wren_bond', kind: 'side', title: 'A Friend from the Fen', giver: 'wren', turnIn: 'wren', minLevel: 6, requires: ['side_marsh_herbs'],
    summary: 'Wren wants to study a Nature creature from the marsh up close.',
    offer: ['Herbalist Wren: Sproutles and Fernfawns grow the best herbs without trying. Bond with a Nature creature for me?'],
    reminder: ['Herbalist Wren: Any Nature creature will do. Sproutles hide in the Mistfen.'],
    complete: ['Herbalist Wren: Look at its leaves! Healthy as can be. Thank you, tamer.'],
    objectives: [{ kind: 'catch', count: 1, element: 'nature', text: 'Bond with a Nature creature' }],
    rewards: { xp: 340, gold: 200, gems: 20, items: [['great_seal', 2]] },
  }),
  q({
    id: 'side_lighthouse', kind: 'side', title: 'Keep the Light Burning', giver: 'nell', turnIn: 'nell', minLevel: 13,
    summary: 'Lightning creatures keep shorting the Coral Isle lighthouse.',
    offer: ['Lighthouse Keeper Nell: Something keeps draining my lamp at night. Sparkeels and Jellumes, I\'d wager.', 'Lighthouse Keeper Nell: Chase off four of them and the ships stay safe.'],
    reminder: ['Lighthouse Keeper Nell: Four Sparkeels or Jellumes. The tidepools are full of them.'],
    complete: ['Lighthouse Keeper Nell: Steady light all night! The fishers will thank you too.'],
    objectives: [{ kind: 'defeat', count: 4, species: ['sparkeel', 'jellume'], text: 'Defeat Sparkeels or Jellumes' }],
    rewards: { xp: 700, gold: 400, gems: 20, items: [['hi_potion', 2]] },
  }),
  q({
    id: 'side_reef_diver', kind: 'side', title: 'Under the Reef', giver: 'osk', turnIn: 'osk', minLevel: 14,
    summary: 'Diver Osk wants proof you can bond with a reef dweller.',
    offer: ['Diver Osk: Most tamers stay on the sand. Show me you can bond with something from Wreckers\' Reef.'],
    reminder: ['Diver Osk: Barnaclaws, Kelpmares, Shellnooks… anything from the reef around Coral Isle.'],
    complete: ['Diver Osk: Now that\'s a reef friend. You\'ve got the gills for it.'],
    objectives: [{ kind: 'catch', count: 1, species: ['barnaclaw', 'kelpmare', 'shellnook', 'seapup', 'coralisk', 'skerrow'], text: 'Bond with a reef creature' }],
    rewards: { xp: 800, gold: 420, gems: 25, items: [['great_seal', 2], ['tide_pearl', 1]] },
  }),
  q({
    id: 'side_obsidian_vein', kind: 'side', title: 'The Obsidian Vein', giver: 'garrick', turnIn: 'garrick', minLevel: 20,
    summary: 'Miner Garrick can\'t dig while Earth creatures guard the vein.',
    offer: ['Miner Garrick: There\'s a fat obsidian vein out on the steppe, and the Craghorns sit right on it.', 'Miner Garrick: Clear six Earth creatures and I\'ll share the haul.'],
    reminder: ['Miner Garrick: Six Earth creatures in the Cinder Crags. Craghorns and Gritmoles, mostly.'],
    complete: ['Miner Garrick: The vein\'s ours! Here, the best of the first cut.'],
    objectives: [{ kind: 'defeat', count: 6, element: 'earth', map: 'cinder_crags', text: 'Defeat Earth creatures in Cinder Crags' }],
    rewards: { xp: 1400, gold: 700, gems: 25, items: [['forge_stone', 2], ['stone_chip', 3]] },
  }),
  q({
    id: 'side_ember_meditation', kind: 'side', title: 'Kindled Spirit', giver: 'sol', turnIn: 'sol', minLevel: 21,
    summary: 'Ember Monk Sol asks you to bond with a creature of flame.',
    offer: ['Ember Monk Sol: To understand fire, walk beside it. Bond with a Fire creature and return.'],
    reminder: ['Ember Monk Sol: Ashhounds roam the steppe. Cindrels play in the caldera.'],
    complete: ['Ember Monk Sol: Feel its warmth? That is trust. You have learned well.'],
    objectives: [{ kind: 'catch', count: 1, element: 'fire', text: 'Bond with a Fire creature' }],
    rewards: { xp: 1500, gold: 650, gems: 30, items: [['ember_shard', 3], ['hi_potion', 2]] },
  }),
  q({
    id: 'side_monk_pilgrimage', kind: 'side', title: 'The Monk\'s Pilgrimage', giver: 'sol', turnIn: 'lin', minLevel: 28, requires: ['side_ember_meditation'],
    summary: 'Carry Sol\'s greeting up to Wind-Sage Lin on Stormspire Plateau.',
    offer: ['Ember Monk Sol: My old friend Lin lives above the clouds. Fire and wind were always close.', 'Ember Monk Sol: Climb to Stormspire Plateau and give Lin my greeting.'],
    reminder: ['Ember Monk Sol: Lin waits in Windwatch Camp, past the east bridge (Lv 28+).'],
    complete: ['Wind-Sage Lin: Sol still sits by the magma? Ha. Thank you for climbing all this way.'],
    objectives: [{ kind: 'reach', map: 'storm_spire', text: 'Climb to Stormspire Plateau' }],
    rewards: { xp: 2400, gold: 900, gems: 40, items: [['wind_plume', 3]] },
  }),
  q({
    id: 'side_frostfang_trail', kind: 'side', title: 'Frostfang Trail', giver: 'yuki', turnIn: 'yuki', minLevel: 30,
    summary: 'Glacier Guide Yuki needs the scree trail cleared of Wind creatures.',
    offer: ['Glacier Guide Yuki: The gusts on the scree are creatures, not weather. They knock climbers off the path.', 'Glacier Guide Yuki: Defeat six Wind creatures on the plateau and the trail is safe again.'],
    reminder: ['Glacier Guide Yuki: Six Wind creatures. Cloudharts and Skerrows love the scree.'],
    complete: ['Glacier Guide Yuki: Not a gust on the trail! Here, you\'ve earned these.'],
    objectives: [{ kind: 'defeat', count: 6, element: 'wind', map: 'storm_spire', text: 'Defeat Wind creatures on Stormspire' }],
    rewards: { xp: 2800, gold: 1100, gems: 35, items: [['hi_potion', 3], ['wind_plume', 2]] },
  }),
  q({
    id: 'side_chase_storm', kind: 'side', title: 'Chasing the Storm', giver: 'brisk', turnIn: 'brisk', minLevel: 31,
    summary: 'Stormchaser Brisk dares you to bond with a Lightning creature.',
    offer: ['Stormchaser Brisk: I\'ve chased lightning my whole life and never caught any. Can you?', 'Stormchaser Brisk: Bond with a Lightning creature and I\'ll believe it.'],
    reminder: ['Stormchaser Brisk: Voltlynx are fast, but they get curious about seals.'],
    complete: ['Stormchaser Brisk: You actually did it! Ha! Take my spare coils, I won\'t need them.'],
    objectives: [{ kind: 'catch', count: 1, element: 'lightning', map: 'storm_spire', text: 'Bond with a Lightning creature on Stormspire' }],
    rewards: { xp: 3000, gold: 1200, gems: 40, items: [['spark_coil', 3], ['prime_seal', 1]] },
  }),
  q({
    id: 'side_comet_omen', kind: 'side', title: 'The Comet\'s Omen', giver: 'quill', turnIn: 'quill', minLevel: 40,
    summary: 'Comet Seer Quill needs Archivist Joren\'s star records.',
    offer: ['Comet Seer Quill: My charts are missing a century! Archivist Joren keeps the old star records.', 'Comet Seer Quill: Ask Joren about the comet, then come back.'],
    reminder: ['Comet Seer Quill: Joren is at Starfall Landing, north of the gardens.'],
    complete: ['Comet Seer Quill: One hundred and three years… it comes back next spring! Thank you!'],
    objectives: [{ kind: 'talk', npc: 'joren', text: 'Ask Archivist Joren about the comet' }],
    rewards: { xp: 3500, gold: 1500, gems: 40, items: [['sun_mote', 2]] },
  }),
  q({
    id: 'side_moonpetal', kind: 'side', title: 'Moonpetal Guardians', giver: 'elowen', turnIn: 'elowen', minLevel: 46,
    summary: 'Dark creatures prey on the Moonpetal Gardens at dusk.',
    offer: ['Star-Gardener Elowen: Dark creatures creep in at dusk and trample the moonpetals.', 'Star-Gardener Elowen: Drive off six of them and the gardens can rest.'],
    reminder: ['Star-Gardener Elowen: Six Dark creatures in the Astral Sanctum.'],
    complete: ['Star-Gardener Elowen: The petals are glowing again. They know what you did.'],
    objectives: [{ kind: 'defeat', count: 6, element: 'dark', map: 'astral_sanctum', text: 'Defeat Dark creatures in Astral Sanctum' }],
    rewards: { xp: 6000, gold: 2500, gems: 60, items: [['shade_dust', 3], ['mega_potion', 2]] },
  }),
  q({
    id: 'side_starlit_bond', kind: 'side', title: 'Petal and Starlight', giver: 'elowen', turnIn: 'elowen', minLevel: 48, requires: ['side_moonpetal'],
    summary: 'Bond with a Light creature from the Moonpetal Gardens.',
    offer: ['Star-Gardener Elowen: The light creatures here trust the gardens. Maybe they\'ll trust you too.'],
    reminder: ['Star-Gardener Elowen: Halofoxes and Glimmits sleep among the moonpetals.'],
    complete: ['Star-Gardener Elowen: It chose you. That\'s the rarest bloom of all.'],
    objectives: [{ kind: 'catch', count: 1, element: 'light', map: 'astral_sanctum', text: 'Bond with a Light creature in Astral Sanctum' }],
    rewards: { xp: 7000, gold: 3000, gems: 80, items: [['sun_mote', 3], ['prime_seal', 2]] },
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
    id: 'daily_reef_sweep', kind: 'daily', title: 'Reef Sweep', giver: 'nell', turnIn: 'nell', minLevel: 14,
    summary: 'Keep Coral Isle safe for the fishing boats. Repeatable once a day.',
    offer: ['Lighthouse Keeper Nell: The reef fills up again every night. Win five battles on the coast each day?'],
    reminder: ['Lighthouse Keeper Nell: Five wins on Saltwind Coast.'],
    complete: ['Lighthouse Keeper Nell: Clear waters tonight. Same time tomorrow?'],
    objectives: [{ kind: 'defeat', count: 5, map: 'saltwind', text: 'Defeat creatures on Saltwind Coast' }],
    rewards: { xp: 500, gold: 300, gems: 15, items: [['great_seal', 1]] },
  }),
  q({
    id: 'daily_storm_watch', kind: 'daily', title: 'Storm Watch', giver: 'brisk', turnIn: 'brisk', minLevel: 30,
    summary: 'Help Brisk log the plateau\'s storms. Repeatable once a day.',
    offer: ['Stormchaser Brisk: Every day the storm brings new creatures. Beat six of them and tell me how it went.'],
    reminder: ['Stormchaser Brisk: Six wins on Stormspire Plateau.'],
    complete: ['Stormchaser Brisk: Great data! Tomorrow\'s storm is yours too.'],
    objectives: [{ kind: 'defeat', count: 6, map: 'storm_spire', text: 'Defeat creatures on Stormspire' }],
    rewards: { xp: 1500, gold: 800, gems: 20, items: [['hi_potion', 2]] },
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
  // ------------------------------------------------------------------ 3x world expansion frontier quests
  q({
    id: 'frontier_sunlit_crossroads', kind: 'side', title: 'Beyond the Crossroads', giver: 'pip', turnIn: 'pip', minLevel: 4,
    summary: 'Frontier Scout Pip needs the new Whispering Woods and Emerald Falls cleared of rowdy packs.',
    offer: ['Frontier Scout Pip: The roads east and south just opened up! Help me thin out six wild creatures across the frontier?'],
    reminder: ['Frontier Scout Pip: Six wild creatures anywhere in Sunmeadow will keep the new tavern road safe.'],
    complete: ['Frontier Scout Pip: That\'s the spirit! The Crossroads Tavern owes you a round. Take these supplies!'],
    objectives: [{ kind: 'defeat', count: 6, map: 'sunmeadow', text: 'Defeat creatures in Sunmeadow' }],
    rewards: { xp: 280, gold: 240, gems: 20, items: [['great_seal', 2], ['hi_potion', 2]], title: 'Frontier Scout' },
  }),
  q({
    id: 'frontier_emerald_bond', kind: 'side', title: 'Spirits of Emerald Falls', giver: 'pip', turnIn: 'pip', minLevel: 6, requires: ['frontier_sunlit_crossroads'],
    summary: 'Pip wants to record a bonded creature from the southern falls and eastern woods.',
    offer: ['Frontier Scout Pip: Tamers say rare creatures gather near Emerald Falls. Bond with two wild creatures here and show me!'],
    reminder: ['Frontier Scout Pip: Two newly bonded creatures from Sunmeadow\'s woods or falls.'],
    complete: ['Frontier Scout Pip: Incredible! I\'ll pin your sketch right on the Crossroads board.'],
    objectives: [{ kind: 'catch', count: 2, map: 'sunmeadow', text: 'Bond with creatures in Sunmeadow' }],
    rewards: { xp: 420, gold: 320, gems: 25, items: [['forge_stone', 2], ['great_seal', 2]] },
  }),
  q({
    id: 'frontier_sunken_atoll', kind: 'side', title: 'Tides of the Sunken Atoll', giver: 'maren', turnIn: 'maren', minLevel: 12,
    summary: 'Captain Maren wants the new Sunken Atoll and Smuggler\'s Cove cleared for trading vessels.',
    offer: ['Captain Maren: My sloops can\'t anchor at Pearl Market Wharf while wild packs prowl the Sunken Atoll. Clear seven creatures on the coast!'],
    reminder: ['Captain Maren: Seven wins anywhere on Saltwind Coast, tamer.'],
    complete: ['Captain Maren: Smooth sailing! You\'ve earned your sea legs and a share of the harbor chest.'],
    objectives: [{ kind: 'defeat', count: 7, map: 'saltwind', text: 'Defeat creatures on Saltwind Coast' }],
    rewards: { xp: 780, gold: 520, gems: 25, items: [['great_seal', 2], ['hi_potion', 3]], title: 'Reef Explorer' },
  }),
  q({
    id: 'frontier_pearl_wharf', kind: 'side', title: 'Pearl Wharf Bounty', giver: 'maren', turnIn: 'maren', minLevel: 14, requires: ['frontier_sunken_atoll'],
    summary: 'Bond with two coastal companions to help guard the new lighthouse.',
    offer: ['Captain Maren: The Grand Lighthouse needs tame sea-wardens. Bond with two Water or Lightning creatures on the coast?'],
    reminder: ['Captain Maren: Two Water creatures from the tidepools or Sunken Atoll will do nicely.'],
    complete: ['Captain Maren: Fine companions! The lighthouse bell rings in your honour.'],
    objectives: [{ kind: 'catch', count: 2, map: 'saltwind', element: 'water', text: 'Bond with Water creatures on Saltwind Coast' }],
    rewards: { xp: 980, gold: 640, gems: 30, items: [['ember_core', 1], ['great_seal', 2]] },
  }),
  q({
    id: 'frontier_brimstone_terrace', kind: 'side', title: 'Brimstone Patrol', giver: 'kaelen', turnIn: 'kaelen', minLevel: 19,
    summary: 'Pyromancer Kaelen needs the Brimstone Terrace secured around the Ironclad Foundry.',
    offer: ['Pyromancer Kaelen: The Ironclad Foundry furnaces are roaring, and the heat draws wild Fire and Earth packs. Defeat eight creatures in Cinder Crags!'],
    reminder: ['Pyromancer Kaelen: Eight victories across Cinder Crags.'],
    complete: ['Pyromancer Kaelen: The terrace holds steady. Take these forge supplies with my thanks.'],
    objectives: [{ kind: 'defeat', count: 8, map: 'cinder_crags', text: 'Defeat creatures in Cinder Crags' }],
    rewards: { xp: 1650, gold: 880, gems: 35, items: [['forge_stone', 3], ['hi_potion', 3]], title: 'Caldera Warden' },
  }),
  q({
    id: 'frontier_foundry_flame', kind: 'side', title: 'Heart of the Foundry', giver: 'kaelen', turnIn: 'kaelen', minLevel: 21, requires: ['frontier_brimstone_terrace'],
    summary: 'Bond with two volcanic creatures to help tend the Ironclad Foundry.',
    offer: ['Pyromancer Kaelen: Bond with two creatures native to the Cinder Crags so we can study their ember-resistant hides.'],
    reminder: ['Pyromancer Kaelen: Any two creatures bonded right here in Cinder Crags.'],
    complete: ['Pyromancer Kaelen: Magnificent flame! The Foundry honours your craft.'],
    objectives: [{ kind: 'catch', count: 2, map: 'cinder_crags', text: 'Bond with creatures in Cinder Crags' }],
    rewards: { xp: 2000, gold: 1050, gems: 40, items: [['ember_core', 1], ['prime_seal', 1]] },
  }),
  q({
    id: 'frontier_gale_observatory', kind: 'side', title: 'Storms of the Aerie', giver: 'orin', turnIn: 'orin', minLevel: 29,
    summary: 'Sky-Scholar Orin needs field readings from Thunderpeak Aerie and Snowdrift Basin.',
    offer: ['Sky-Scholar Orin: The observatory mirrors shake whenever wild packs clash outside. Defeat eight creatures across Stormspire Plateau!'],
    reminder: ['Sky-Scholar Orin: Eight battles won on Stormspire Plateau.'],
    complete: ['Sky-Scholar Orin: Clear skies over the Observatory! You are a true Skyfarer.'],
    objectives: [{ kind: 'defeat', count: 8, map: 'storm_spire', text: 'Defeat creatures on Stormspire Plateau' }],
    rewards: { xp: 2900, gold: 1450, gems: 45, items: [['prime_seal', 2], ['mega_potion', 2]], title: 'Skyfarer' },
  }),
  q({
    id: 'frontier_snowdrift_bond', kind: 'side', title: 'Wings of Snowdrift', giver: 'orin', turnIn: 'orin', minLevel: 31, requires: ['frontier_gale_observatory'],
    summary: 'Bond with two highland creatures from the expanded plateau.',
    offer: ['Sky-Scholar Orin: Bond with two creatures on Stormspire Plateau so I can log their wing-patterns in the observatory atlas.'],
    reminder: ['Sky-Scholar Orin: Two bonded creatures anywhere on Stormspire Plateau.'],
    complete: ['Sky-Scholar Orin: Splendid! The high winds favour your team.'],
    objectives: [{ kind: 'catch', count: 2, map: 'storm_spire', text: 'Bond with creatures on Stormspire Plateau' }],
    rewards: { xp: 3400, gold: 1700, gems: 50, items: [['ember_core', 1], ['forge_stone', 3]] },
  }),
  q({
    id: 'frontier_celestial_conservatory', kind: 'side', title: 'Keepers of the Conservatory', giver: 'lyris', turnIn: 'lyris', minLevel: 40,
    summary: 'Star-Weaver Lyris asks you to calm the starlit creatures roaming the Nebula Spire.',
    offer: ['Star-Weaver Lyris: The Celestial Conservatory glows brightest when its guardians are calm. Defeat eight creatures in the Astral Sanctum!'],
    reminder: ['Star-Weaver Lyris: Eight victories anywhere in the Astral Sanctum.'],
    complete: ['Star-Weaver Lyris: The constellations align cleanly again. Wear this title with pride.'],
    objectives: [{ kind: 'defeat', count: 8, map: 'astral_sanctum', text: 'Defeat creatures in Astral Sanctum' }],
    rewards: { xp: 5200, gold: 2400, gems: 65, items: [['prime_seal', 2], ['mega_potion', 3]], title: 'Starbound' },
  }),
  q({
    id: 'frontier_nebula_bond', kind: 'side', title: 'Constellation Pact', giver: 'lyris', turnIn: 'lyris', minLevel: 42, requires: ['frontier_celestial_conservatory'],
    summary: 'Bond with two astral creatures from the Conservatory or Starlight Terrace.',
    offer: ['Star-Weaver Lyris: Forge two new bonds here in the Astral Sanctum and return beneath the Nebula Spire.'],
    reminder: ['Star-Weaver Lyris: Two creatures bonded anywhere in the Astral Sanctum.'],
    complete: ['Star-Weaver Lyris: Your bond shines brighter than the comet itself.'],
    objectives: [{ kind: 'catch', count: 2, map: 'astral_sanctum', text: 'Bond with creatures in Astral Sanctum' }],
    rewards: { xp: 6400, gold: 3000, gems: 80, items: [['ember_core', 2], ['prime_seal', 2]] },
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
