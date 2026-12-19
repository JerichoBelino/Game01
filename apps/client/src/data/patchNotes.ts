/**
 * Patch notes, newest first. Add an entry at the top with every update that players can see:
 * a new `id` makes the pop-up show again for players who hid it.
 */
export interface PatchNote { id: string; date: string; title: string; items: string[] }

export const PATCH_NOTES: PatchNote[] = [
  {
    id: '2026-12-19-hero-wardrobe-cosmetics', date: 'December 19, 2026', title: 'Hero Wardrobe: Flowing Cloaks, Weapon Glows, Outfit Dyes & Live Town Sync',
    items: [
      'New Hero Wardrobe (Press 5 or open Character C!): unlock and mix 12 original cosmetics across 3 slots — 4 billowing Cloaks (Wayfarer\'s Verdant Cloak, Suncrest Royal Mantle, Stormweaver Gale Cape, Starfall Astral Cloak), 4 Weapon & Hero Glows (Sunbeam Blade Spark, Emberforge Flame Aura, Glacier Spire Glow, Aurelion Celestial Halo), and 4 luminous Outfit Dyes (Gilded Dawn, Scarlet Vanguard, Tideborn Sapphire, Starlight Amethyst).',
      'Live Animated Effects On Foot & Mounted: cloaks billow behind your shoulders as you walk or gallop (and drape across your back when heading north), weapon glows pulse with 5 orbiting sparks and a glowing ground ring, and outfit dyes tint your hero both on the map and on the Character pedestal.',
      'Live Multiplayer Sync: other tamers in town and the Grand Tavern now see your equipped Cloak, Weapon Glow, Outfit Dye, and active Mount riding beside them in real time!',
    ],
  },
  {
    id: '2026-12-19-painted-props-tavern-mounts', date: 'December 19, 2026', title: 'Hand-Painted World Props, Cozy Tavern Interior, Mobile Battle Fix & Tamable Mounts',
    items: [
      '7 New Hand-Painted World Props: Oak Trees, Coastal Palms, Wrought-Iron Streetlamps, Treasure Chests, Blessing Shrines, Waystones, and Campfires are now hand-painted isometric art across the world, matching all 8 painted buildings.',
      'Cozy Grand Tavern Interior: stepping inside any Grand Tavern now surrounds you with warm polished oak floorboards, woven burgundy-and-gold carpets, timber wainscot walls, round tavern tables with tankards & candles, golden hearth motes, and a cheerful looping tavern melody.',
      'Tamable Mounts (Press V!): unlock and ride 4 swift mounts from the new Mounts Stable button (Meadow Grovestag +35%, Tide Kelpmare +40%, Gale Cloudhart +45%, Radiant Aurelion +50%) to travel rapidly across the 3× bigger regions. Mounts automatically dismount indoors!',
      'Upgraded Mount Visibility & Smooth Riding: mounts are now much larger and clearer beneath you with a golden ground aura, seated hero posture, true left/right facing, and a silky-smooth continuous gallop stride with stretch-and-squash and rhythmic hoof dust.',
      'Mobile Battle HUD Fix: on phone screens, the TURN badge now sits cleanly in the top-right corner with zero overlap on your hero plate, and the side Panels dock hides neatly during battles.',
    ],
  },
  {
    id: '2026-12-18-painted-buildings-mmorpg-ui', date: 'December 18, 2026', title: '100% Hand-Painted Buildings & Classic MMORPG Visual Overhaul',
    items: [
      'All 8 building types across every region now feature original hand-painted isometric fantasy art: Grand Taverns, Blacksmith Forge Halls, Wizard Observatories, Stone Watchtowers, Market Pavilions, Royal Banks, Tamer Training Dojos, and Storybook Cottages.',
      'Classic Fantasy MMORPG UI Overhaul: upgraded carved-wood & leather panels with gilded inner depth, glossy bevelled HP/MP/XP crystal bars, gleaming gold buttons, and fixed Formation header spacing.',
    ],
  },
  {
    id: '2026-12-17-3x-world-expansion', date: 'December 17, 2026', title: '3× Bigger World & Regions, New Fantasy Buildings, Treasure Chests, Shrines & 10 New Quests',
    items: [
      'Every single region in Wildbond (Sunmeadow, Saltwind Coast, Cinder Crags, Stormspire Plateau, and Astral Sanctum) is now 3× larger (~84×66 tiles each!) with 15 brand-new named frontiers to explore.',
      'Six distinct fantasy building types now dot towns and frontier plazas: Storybook Cottages, Grand Tamer Taverns & Guildhalls, Blacksmith Forge Halls, Wizard Observatories, Stone Watchtowers & Harbor Lighthouses, and Open-Air Market Pavilions.',
      'New interactive world features: discover 20 hidden golden Treasure Chests across the 5 regions (each paying gold, gems, seals, and Forge Stones), heal your whole team out in the wild at 10 glowing Blessing Shrines and frontier Campfires, and spar in new regional Duel Rings.',
      '5 new frontier NPCs (Scout Pip, Captain Maren, Pyromancer Kaelen, Sky-Scholar Orin, and Star-Weaver Lyris) offering 10 brand-new frontier quests and 5 unlockable titles, plus 2× more roaming wild creatures and chunked 2048px map textures for smooth mobile performance.',
      'Cleaner Meadows & 7 Beneficial Buildings: trimmed back excessive tall grass across all 5 regions and made every building give real player rewards — Grand Taverns (full heal + daily Feast gold/XP/potions), Forge Halls (daily Forge Stones + instant Forge access), Wizard Observatories (MP heal + daily Hero XP/Gems), Watchtowers (Waystone attunement + daily Seals/Gold), Market Pavilions (daily Sample Crate + instant Shop), Royal Banks (daily Gold dividend + instant Storage Vault), and Training Dojos (daily Team Creature XP + Formation).',
      'Enterable Grand Tavern & Guildhall Interior + Co-Op Multiplayer Party Raids: step inside any Grand Tavern in any region to enter the shared multiplayer Tavern Hall with Innkeeper Brina (Shop), Bounty Master Gorr (Daily Bounties), Vault Keeper Talia (Storage Vault), and Raid Captain Veyra (Co-Op Party Raids). Team up in a Party of up to 3 tamers (or go solo) to battle shared-HP Co-Op Raid Bosses (Brambleheart Den, Abyssal Maelstrom, Starfall Citadel) with +25% bonus Gold & Gems per party ally!',
      'Improved Formation Panel: moved your pet roster and action buttons directly into the open space below the 3×3 formation grid (no more scrolling!), unlocked all 4 pet slots starting at Formation Level 4, and added a one-click "Fill empty spots" button.',
    ],
  },
  {
    id: '2026-12-17-mmorpg-complete', date: 'December 17, 2026', title: 'Parties, Player Inspect, Roaming Monsters, Bounties, Storage Vault, Grid Bag & Music',
    items: [
      'Click-to-Inspect & 3-Tamer Parties: tap any tamer on the map to target them, inspect their gear and active team, whisper, trade, duel, or invite up to 3 tamers into a Party with [Party] chat (/p) and a +15% Bond XP bonus when fighting on the same map.',
      'Visible Roaming Wild Monsters: wild creatures now patrol, idle, and aggro inside regional habitats on the map — click or step up to them to start a wild battle right away.',
      'Daily Bounty Noticeboards: check any town Noticeboard or the top of Quests (J) for 3 fresh daily tamer contracts that pay XP, gold, gems, Bond Seals, and Forge Stones.',
      'Town Storage Vault (Bank): safely store extra gear (keeping +enhancement ranks!) and stacked materials away from shops, crafting, and trades via Bag (B), Quick-Bar [4], or any shop.',
      'Classic MMORPG Grid Bag, Paper-Doll Equipment & 1-4 Quick-Bar: Bag (B) is now an icon slot grid with rarity borders, category filters, and sorting; Character (C) shows visual Paper-Doll gear slots; keys 1-4 give instant access to Draughts, Tonics, Bounties, and your Vault.',
      'Fantasy Music Engine, Settings Window & Faster Loading: added original looping music for every region, battles, and the Guild Farm, a new Settings (⚙) window with Master/Music/SFX volume sliders and Weather toggle, plus lazy-loaded creature art and split bundles for much faster page loads.',
      'Heroic HP & Combat Numbers: hero and creature HP now start at 1,000+ from Level 1 and scale smoothly into the tens of thousands as you level up, with equipment HP, combat damage, and boss pools aligned 1:1 while MP, XP, and battle pacing stay the same.',
      'Upgraded Articulated Locomotion, Camera & Zone Transitions: added a modular CharacterAnimator (supporting Rive .riv skeletal rigs and 8-frame transparent PNG spritesheets across 5 base directions + mirroring) with velocity-synced playback, bottom-center boot grounding, pulsing oval contact shadow, foot-contact dust/SFX hooks, normalized 2:1 isometric 8-way speed, frame-rate-independent damped camera follow, and zone-border hysteresis so crossing between areas no longer flickers the banner.',
    ],
  },
  {
    id: '2026-12-15-phase3-painted-world', date: 'December 15, 2026', title: '100% painted creatures, new arenas, painted cottages & weather',
    items: [
      'Every single creature in Wildbond (all 74 of 74!) now has original painted art — newly painted: Ashhound, Craghorn, Scorchwing, Voltlynx, Cloudhart, Zephyrine, Voidmoth, Starfin, and Duskmane.',
      'All 6 battle arenas now have full painted backgrounds — newly painted: Storm Spire Highland, Cinder Crags Volcanic, and Astral Sanctum.',
      'Painted isometric storybook cottages now appear across village and harbor maps, complete with terracotta tiles, dormer windows, flower boxes, striped awnings, and rising chimney smoke.',
      'Dynamic night lighting and biome weather: streetlamps and cottage lanterns glow warmly after dusk, and each region now has living weather (floating petals in meadows, coastal mist, highland snow flurries, rising volcanic embers, and astral starlight).',
    ],
  },
  {
    id: '2026-12-15-phase2-movement', date: 'December 15, 2026', title: '8-directional movement, smart road pathfinding & combat animations',
    items: [
      'True 8-directional movement: walk and run diagonally across towns and meadows using WASD or Arrow combinations (W+D, W+A, S+D, S+A), the new 8-way mobile touch pad, hold-to-steer, or click-to-move, with smooth wall-sliding and server-validated corner collision.',
      'Smart A* click-to-move pathfinding: clicking across the map now routes smoothly in 8 directions, naturally follows cobblestone roads and bridges, avoids clipping random tall-grass corners needlessly, and updates on the fly if you click a new spot while moving.',
      'True isometric 8-way facing: your hero and other players now always face the exact direction of screen travel (including back-left and front-left views) with zero moonwalking.',
      'New Character & Battle Animation Manager: smooth attack dashes, arcane skill casting pulses, hit recoils, victory hops, defeated poses, enhanced-gear ground auras (+3/+6 gear), a golden Level-Up light pillar on the map, and smoother remote-player movement interpolation.',
    ],
  },
  {
    id: '2026-12-14-world-upgrade', date: 'December 14, 2026', title: 'Living world & true 2-leg walk and run',
    items: [
      'New 16-frame 2-leg walking and running animation for all 8 heroes: legs now genuinely cross past each other with knee bend, heel kick, shaded far leg, forward sprint lean, and smooth idle breathing.',
      'Natural walk-to-run flow: your first two steps walk calmly, and continuing to move smoothly accelerates into a run (or hold Shift to sprint right away). Heroes also dash forward in run stride when attacking in battle.',
      'Richer storybook world: beveled cobblestone roads with stone curbs, upgraded cottages with attic dormers, striped market awnings, flower window boxes and rising chimney smoke, glowing streetlamps with warm light pools, cargo crates, flower beds, 3D roped harbor piers, and drifting sunlit motes.',
      'Quest NPCs now show bobbing parchment speech bubbles (! and ?) above their heads and breathe gently while standing.',
      'New top-right live isometric minimap on desktop (click it to open the full World Map), plus cleaner spacing so Chat, Dock, Banners and Minimap do not overlap on desktop or phone.',
    ],
  },
  {
    id: '2026-12-14-walk', date: 'December 14, 2026', title: 'Smoother walking and running',
    items: [
      'Walking and running in the world now use a smoother 12-frame stride with leg lift, knee bend, arm counter-swing, cape and hair flutter, and a shadow that moves with each step.',
      'Your hero now has gentle breathing while standing still, elastic bounce and sway while moving, a quick squash when turning around, and a smooth forward lean when running.',
      'Consecutive steps now flow directly from tile to tile with no pause in between, and other players on the map share the smoother animation.',
    ],
  },
  {
    id: '2026-12-12-farm', date: 'December 12, 2026', title: 'The Guild Farm',
    items: [
      'New: the Guild Farm. Open Social (O), go to the Guild tab and tap Guild Farm to walk out to the farm.',
      'The farm is a real place: every creature your guild left there wanders the paddock, grazes and naps. Tap one to see its level and stored XP.',
      'The farm has a painted look: a timber barn with a stone silo tower, a big fenced paddock and rolling hills. A little silo in the farm panel shows how full the pantry is.',
      'Farm creatures move more naturally: they speed up and slow down, curve as they walk, turn around smoothly, keep a little space from each other, and between walks graze, sit, nap, look around, visit the troughs or go over to greet another creature.',
      'The farm log shows what guild members did: who brought creatures, tended, donated and collected.',
      'Put spare creatures from your den in a pen. They earn XP every hour, even while you are offline, and you collect it when you come back.',
      'Each farm creature eats 1 feed an hour from the guild pantry. Keep it stocked by tending the farm once a day for free, or by donating gold.',
      'Fees, donations and tending grow the farm. Higher levels give every member more pens (up to 4) and faster growth.',
      'A farm creature cannot grow past your own level. Leaving a guild brings your farm creatures home.',
      'Fixed: the battlefield no longer zooms in and out while you pick a skill or a target.',
      'Fixed: opening the Guild tab (and other panels that refresh) no longer makes the panel flicker and slide in again.',
    ],
  },
  {
    id: '2026-12-12-hall', date: 'December 12, 2026', title: 'The Challenge Hall',
    items: [
      'New: the Challenge Hall. Press K or tap Challenges in the bottom bar.',
      'Arena: fight other tamers\' teams (the computer plays them) for rating. 5 ranked fights a day, six tiers from Bronze to Champion, and a weekly reward for the best tier you reach.',
      'World Boss: every 8 hours a giant boss rises for one hour (03:00, 11:00 and 19:00 UTC). Everyone on the server fights the same health pool, 3 fights each, and rewards go by damage rank. Four bosses take turns, each with its own powers.',
      'Tower: endless floors that get harder as you climb, a guardian every 5th floor and bigger rewards every 10th. Losing costs nothing.',
      'Rankings: see the top tamers by power, level, Bondex, arena rating and tower floor, with your own place always shown.',
      'The four world bosses, Pyrothrax, Nethrys, Zephyrax and Gravemaul, each have their own painting.',
      'Fix: computer-controlled tamers no longer try skills they do not have the MP for.',
    ],
  },
  {
    id: '2026-12-12', date: 'December 12, 2026', title: 'Heroes in the round',
    items: [
      'Patch notes: this window now greets you when you log in. Open it again any time with the News button.',
      'Sound and Log out moved to two small icons at the right end of the gold and gems bar. Log out now asks first.',
      'Character panel: your hero stands on a lit pedestal. Hold and drag to turn them all the way round, double-click to face front.',
      'All eight heroes have a painted back view, shown when you turn them and when you walk up the map.',
      'New look: leather-textured panels with gold corners, glossier buttons, and the painted village behind the title screen.',
      'Battle: a new compact command bar with Skills, Items and Seals tabs. The battle log hides behind the Log button.',
      'Feed duplicates: feed a creature of the same species and the same or lower level to a stronger one for XP (green Feed button in Creatures).',
      'Daily rewards: collect a reward every day from a 7-day calendar. A missed day pauses it instead of resetting.',
    ],
  },
  {
    id: '2026-12-11', date: 'December 11, 2026', title: 'Guild raids and the southern areas',
    items: [
      'Guild raids: each week your guild fights two powerful bosses with unique powers. Three fights a day; everyone shares the reward.',
      'Painted art for 14 new creatures and the 6 raid bosses.',
      'A new southern area in every region, with 10 new characters and 15 new quests.',
      'Duels: challenge another tamer at the Sunmeadow Duel Grounds.',
      'World: drag the screen to look around; click your hero to bring the camera back.',
    ],
  },
];
