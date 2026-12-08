# Wildbond feature checklist

Status key: ✅ done and tested · 🟡 done, partly tested or basic · ⬜ not started (planned phase in brackets)

"Tested" means one of: **U** shared unit tests (`packages/shared/src/shared.test.ts`, 21 tests), **A** API tests against a real PostgreSQL test database (`apps/server/src/tests/api.test.ts`, 12 tests), **B** played end to end in the browser on 2026-12-09.

## 1. Character system
| Feature | Status | Tested |
|---|---|---|
| Register / login / logout, argon2 hashing, httpOnly session cookie | ✅ | A, B |
| Create character: name (unique, validated), class, look (skin, hair, style, outfit) with live portrait | ✅ | A, B |
| 4 classes (Vanguard, Mystic, Striker, Beastcaller) with HP/MP/ATK/DEF/SPD/CRIT/RES | ✅ | U, B |
| Level and XP (cap 60), stats grow per class | ✅ | U, B |
| Class skills unlocked by level, spent with MP | ✅ | U, B |
| Equipment slots (weapon, armor, accessory) with stat bonuses; starter gear worn on creation | ✅ | B |
| Titles (Grove Champion from Ilex) | ✅ | B |
| Stat point allocation, skill trees, more titles | ⬜ (4) |

## 2. Creature system
| Feature | Status | Tested |
|---|---|---|
| 43 original species across 8 elements and 6 rarities, code-drawn art | ✅ | U, B |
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
| Bosses with phases: Warden Ilex, Aurelion (capturable in phase 2) | ✅ Ilex · 🟡 Aurelion (unit-tested engine only) | U, B |
| Capture with seals; odds rise as HP falls | ✅ | U, A, B |
| Rewards: XP, gold, drops, paid once in the same transaction | ✅ | A, B |
| Server-authoritative: turn check, tampered actions rejected, row lock + version | ✅ | A |
| Resume an active battle after reload | ✅ | B |
| Battle scene: animations, floating numbers, HP/MP bars, statuses, log, keyboard 1–9 | ✅ | B |
| PvP, raids, auto-battle | ⬜ (6–7) |

## 4. World
| Feature | Status | Tested |
|---|---|---|
| Sunmeadow map: village, 2 meadows, Dusk Thicket, water, signs | ✅ | U (reachability), B |
| Server-validated movement (adjacent, walkable, speed limit) | ✅ | A, B |
| Server-rolled encounters by zone and level range | ✅ | A, B |
| NPCs: Elder Maple (hints), Sage Rowan (evolution), Quartermaster Bram (top-ups), healing spring | ✅ | A, B |
| Touch d-pad and A button on phones | 🟡 (built, not played on a phone) |
| More regions, fast travel, day/night | ⬜ (4) |

## 5–12. Later phases
| Feature | Status |
|---|---|
| Quests (main, side, daily) — tables exist | ⬜ (4) |
| Shop, crafting, enhancement, gacha/summons, gems | ⬜ (5) |
| Multiplayer: see other players, chat, friends, trade, guilds (Socket.IO) — tables exist | ⬜ (6) |
| Dungeons, world events, achievements — tables exist | ⬜ (7) |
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
