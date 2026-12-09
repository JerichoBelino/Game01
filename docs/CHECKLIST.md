# Wildbond feature checklist

Status key: ✅ done and tested · 🟡 done, partly tested or basic · ⬜ not started (planned phase in brackets)

"Tested" means one of: **U** shared unit tests (`packages/shared/src/shared.test.ts`, 33 tests), **A** API tests against a real PostgreSQL test database (`apps/server/src/tests/api.test.ts`, 26 tests, including live Socket.IO clients), **B** played end to end in the browser on 2026-12-09.

## 1. Character system
| Feature | Status | Tested |
|---|---|---|
| Register / login / logout, argon2 hashing, httpOnly session cookie | ✅ | A, B |
| Create character: name (unique, validated), class, look (skin, hair, style, outfit) with live portrait | ✅ | A, B |
| 4 classes (Vanguard, Mystic, Striker, Beastcaller) with HP/MP/ATK/DEF/SPD/CRIT/RES | ✅ | U, B |
| Level and XP (cap 60), stats grow per class | ✅ | U, B |
| Class skills unlocked by level, spent with MP | ✅ | U, B |
| Equipment slots (weapon, armor, accessory) with stat bonuses; starter gear worn on creation | ✅ | B |
| Titles (Grove Champion from Ilex, Tidewalker from the main story) | ✅ | A, B |
| Stat point allocation, skill trees | ⬜ (later) |

## 2. Creature system
| Feature | Status | Tested |
|---|---|---|
| 51 original species across 8 elements and 6 rarities, code-drawn art (8 found only on Saltwind Coast: Seapup→Brinewolf, Skerrow→Squallbeak, Jellume→Stormedusa, Coralisk, Tidewyrm) | ✅ | U, B |
| Starter choice (Cindrel, Brookit, Sproutle) | ✅ | A, B |
| Individual values (IVs), rarity stat multipliers, max level per rarity | ✅ | U |
| 17 passives, 4–6 skills per species learned by level | ✅ | U, B |
| Team of 6 (3 fight, 3 on the bench), den of 60, move, set lead, rename | ✅ | A, B |
| Evolution at Sage Rowan with server-side level check and animation | ✅ | A, B |
| Bondex (seen / bonded) | ✅ | B |
| Material-based evolution, awakening, breeding, fusion | ⬜ (4–5) |

## 3. Combat
| Feature | Status | Tested |
|---|---|---|
| Turn-based: character + up to 3 pets vs up to 4 enemies, SPD order | ✅ | U, A, B |
| Attack, skill, defend, item, capture, swap, flee | ✅ | U, A, B |
| Element chart (×1.5 / ×0.67), same-element bonus, crits | ✅ | U, B |
| Statuses: burn, poison, bleed, stun, sleep, freeze, ATK/DEF/SPD up/down, regen, taunt, shields | ✅ | U, B |
| Cooldowns (pets) and MP costs (character) | ✅ | U, A |
| Enemy AI (heals allies, uses support, picks good damage) | ✅ | U, B |
| Bosses with phases: Warden Ilex, Aurelion and the Tidewyrm (both bondable in phase 2; only the boss itself, not its escorts) | ✅ Ilex · 🟡 Aurelion, Tidewyrm (engine unit-tested, Tidewyrm fight opened in the browser but not played through) | U, A, B |
| Capture with seals; odds rise as HP falls | ✅ | U, A, B |
| Rewards: XP, gold, drops, paid once in the same transaction | ✅ | A, B |
| Server-authoritative: turn check, tampered actions rejected, row lock + version | ✅ | A |
| Resume an active battle after reload | ✅ | B |
| Battle scene: animations, floating numbers, HP/MP bars, statuses, log, keyboard 1–9 | ✅ | B |
| Formations: 6 shapes on a 3×3 grid, S–D grades, place tamer and pets, gold upgrades to Lv 10 (4th pet at Lv 5), front/back line edge, pets 5+ levels above the tamer stay home, Formation drawer (F) | ✅ | U, A, B |
| PvP, raids, auto-battle | ⬜ (6–7) |

## 4. World
| Feature | Status | Tested |
|---|---|---|
| Sunmeadow map: village, 2 meadows, Dusk Thicket, water, signs | ✅ | U (reachability), B |
| Server-validated movement (adjacent, walkable, speed limit) | ✅ | A, B |
| Server-rolled encounters by zone and level range | ✅ | A, B |
| NPCs: Elder Maple (hints), Sage Rowan (evolution), Quartermaster Bram (top-ups), healing spring | ✅ | A, B |
| Touch d-pad and A button on phones | 🟡 (built, not played on a phone) |
| Second region: Saltwind Coast (harbor, Seagrass Dunes Lv 12–16, Tidepools Lv 13–17, Coral, Tamsin, spring) | ✅ | U (reachability), A, B |
| Roads between maps (level-gated: Lv 10 for the coast) | ✅ | U, A, B |
| Waystones: attune on touch, fast travel between attuned stones | ✅ | A, B |
| Day/night tint from the player's local clock | 🟡 (built, seen in the evening only) |
| Coast battle arena (sand, sea, white walls) | ✅ | B |
| Coast-only species in the dunes and tidepools; Tidewyrm boss unlocked by the story | ✅ | U, A, B |

## 5. Economy
| Feature | Status | Tested |
|---|---|---|
| Shops: Bram (village supplies), Hale (forge goods), Tamsin (coast tackle); buy and sell at half price; must stand next to the shopkeeper; worn gear and quest items can't be sold | ✅ | U, A · 🟡 Bram/Tamsin shop screens not opened in the browser (Hale's Buy tab uses the same code) |
| Crafting materials: each element drops its own material from wild creatures (40%), bosses always drop 2; Forge Stones are rare drops | ✅ | U |
| Forge at Smith Hale: 10 recipes (seals, potions, forge stones, 5 pieces of gear), level-gated | ✅ | A, B |
| Enhancement +1 to +10: +10% base stats per level, rising cost, 100% up to +3 then down to 30%; failure never breaks or drops the item | ✅ | U, A, B |
| 20 new items: Greater Draught, Prime Seal, 8 materials, Forge Stone, 9 pieces of gear | ✅ | U |
| Gems earned from quests and first boss wins (no real money); 30 gems per summon stone | ✅ | A, B |
| Summon altar (U): ×1 / ×10, published odds 55/32/11/2%, Epic pity at 50, at least one Rare per ×10, pity saved per character, room check | ✅ | U, A, B |

## 6. Multiplayer
| Feature | Status | Tested |
|---|---|---|
| Socket.IO hub on the same server; sockets log in with the session cookie and only read state (all changes go through REST) | ✅ | A, B |
| See other tamers on your map: chibi, name, level, guild and title; they walk, appear and leave live; ⚔ while in battle | ✅ | A, B |
| Chat: World, Local (map), Guild, Whisper; /w name, /g, /l, /world; T or / to type; history on login; 5 messages per 5 s; control characters stripped; always shown as text | ✅ | A, B |
| Friends: request by name, accept/decline/cancel/remove, online dot and map, whisper and trade buttons | ✅ | A, B |
| Trades: gold, items and creatures for gold and items; recipient accepts; whole swap in one transaction with both players locked, re-checked at accept, ledger rows, never twice; no quest items, worn gear or your last team creature; refused mid-battle | ✅ | A, B |
| Guilds: found (Lv 10, 1000 gold), join (30 max), leave (leadership passes on, last out closes it), leader removes members, guild chat | ✅ | A, B (founding and guild chat; joining/leaving by API test only) |
| Social panel (O) with a badge for requests and trades waiting on you | ✅ | B |
| Several server processes (Redis adapter for Socket.IO) | ⬜ single process for now |

## 7. Dungeons, events, achievements
| Feature | Status |
|---|---|
| Mossy Hollow (Lv 6, 4 stages) and Tidecaller Grotto (Lv 14, 5 stages) gates on the map, info window with foes and rewards | ✅ | U, B |
| Staged runs: HP carries over, no flee/bond, walking locked between stages, continue or leave | ✅ | U, A, B |
| 3 entries per UTC day, level gate, must stand at the gate; stage, clear and first-clear rewards with ledger rows, paid once | ✅ | A, B |
| World events: weekday rotation (XP, gold, drops, rare spawns) plus admin rows in the `events` table; banner with time left | ✅ | U, B |
| 21 achievements measured from game state, gems paid once, live unlock pop-ups, Awards drawer (H) with progress bars | ✅ | U, A, B |

## 8–12. Later phases
| Feature | Status |
|---|---|
| Quests: 6 main, 4 side, 2 daily (UTC reset); defeat / catch / boss / talk / reach objectives | ✅ | U, A, B |
| Quest offers at NPCs, ❗/❓ markers, tracker, quest log (J), abandon, rewards paid once with ledger rows | ✅ | A, B |
| Admin panel, bans, live config | ⬜ (8) |
| Redis | 🟡 optional session cache wired; not needed in dev |

## Security
| Item | Status |
|---|---|
| Server computes every result; client only sends intents | ✅ A |
| zod validation on every body, JSON-only API (415 otherwise) | ✅ A |
| Rate limits (global, auth, battle actions) and step speed check | ✅ |
| Ledger row for every currency/item change; CHECK prevents negative gold | ✅ A |
| helmet headers, SameSite=Lax cookies, hashed session tokens | ✅ |
| CSRF tokens, email verification, password reset | ⬜ |
