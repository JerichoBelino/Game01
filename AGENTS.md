# AGENTS.md: handoff guide for AI assistants

Read this first. It tells any AI coding assistant (Claude, Codex, Cursor, Copilot, Gemini, …)
what this project is, how it is built, how the owner likes to work, and what has happened so far.

### The full documentation set
| File | What it holds | Kept current by |
|---|---|---|
| `AGENTS.md` (this file) | overview, the owner's rules, how to work, code patterns, open work, recent history | hand, every session |
| `docs/REFERENCE.md` | **every** game rule and number: formulas, all creatures, skills, items, shops, recipes, maps, NPCs, encounter tables, quests, bosses, dungeons, raids, Challenge Hall, Guild Farm, formations, daily rewards, events, achievements, panels and keys, all API routes, live events, database tables, art coverage | **generated**: `npm run docs` |
| `docs/HISTORY.md` | every commit with its full explanation, newest first | **generated**: `npm run docs` |
| `docs/ART.md` | how painted art is made, where it goes, the tools, and every image prompt used so far | hand |
| `docs/ARCHITECTURE.md`, `docs/GAME_DESIGN.md`, `docs/CHECKLIST.md`, `README.md` | the early plan (Phases 1–3); partly out of date | not maintained; trust the code and the files above |

**Pasting into a chat AI that cannot see the files?** Paste `AGENTS.md` first, then whichever of
`docs/REFERENCE.md`, `docs/ART.md` or `docs/HISTORY.md` the question needs.

### Keeping it current (part of every finished task)
1. Run `npm run docs` after any change to game data, routes, tables or art, and after committing,
   so `REFERENCE.md` and `HISTORY.md` match the code. Commit the regenerated files.
2. Add a line to §7 History below, and fix anything in this file that is no longer true.
3. Add new image prompts to `docs/ART.md`.

---

## 1. What this is

**Wildbond** is an original browser monster-taming MMORPG. You tame creatures, fight beside them in
turn-based battles, evolve them, quest, join guilds, duel and trade with other players.

- Live game: https://wildbond.onrender.com (auto-deploys from `master`)
- Repository: `JerichoBelino/Game01`, branch `master`
- Local folder: `C:\Users\Jericho\Documents\Tamer Saga` (the folder name is historical)
- The owner plays on the live site with a real character, so treat live data with care.

### Originality rule (most important)
The owner takes inspiration from the genre of browser taming games such as *Tamer Saga*, but
**everything in Wildbond must be original**: names, creatures, characters, art, story and look.
Never recreate another game's characters, art, layouts or branding, even renamed.
When the owner pastes a screenshot from another game "as reference", treat it as a **layout and
feature reference** and build an original version. Don't ask first; just build it.

---

## 2. How the owner wants you to work

1. **Commit and push every finished piece of work** to `master`, then confirm it is live on Render
   (see §5). Write commit messages as a short title plus a paragraph on *what changed for players and
   why*.
2. **Patch notes with every player-visible change.** Add a line to
   `apps/client/src/data/patchNotes.ts` in the same commit. Changes made on the same day extend that
   day's entry; a big new feature gets its own entry with a new `id`. A new `id` makes the
   "What's new" pop-up show again for players who hid it.
3. **Verify in a browser before shipping**: run the game locally, click through the feature, and
   check a phone-sized viewport too. Then run typecheck, tests and the build (§4).
4. **Design quality matters.** The owner cares a lot about how things look. Match the existing
   style: dark carved wood and leather panels, gold trim, Cinzel headings, Nunito body text, and
   painted art.
5. Explain results in plain language. The owner is not a programmer, and English is not their
   first language: use short sentences and concrete descriptions of what the player will see.
6. Leave the untracked `sprite-examples/` folder alone and **never commit it**.

### Security rules
- Never commit `.env` or `.env.*` files. `.env.render` holds the live database address with its
  password and is git-ignored.
- Never type or store the owner's own account password. They sign in themselves.
- Don't go looking through environment variables or key files for API keys.
- Keep the owner's email and personal details out of code, commits and external services.
- Local test accounts use the `@wildbond.test` email domain. Their passwords are not kept in this
  repository; ask the owner, or create a new test account locally.

---

## 3. Stack and layout

npm workspaces, TypeScript everywhere, Node 22.

```
packages/shared   Pure rules, no I/O: game data (creatures, skills, items, maps, quests, raids,
                  challenges, guild farm…), formulas, seeded RNG, the combat engine, zod schemas.
apps/server       Express 5 + Drizzle ORM + PostgreSQL 16 + Socket.IO (live presence, chat, duels).
                  The server is the only place game results are computed.
apps/client       Vite + Phaser 3.90. Phaser draws the world, battles and the guild farm; panels are
                  plain HTML/CSS built with the tiny h()/svg() helpers in src/dom.ts.
docs/             ARCHITECTURE.md, GAME_DESIGN.md, CHECKLIST.md (partly out of date; this file is newer)
legacy/           The original single-file prototype, kept for reference.
render.yaml       Render blueprint (one Postgres + one web service).
```

### Where things are
| Area | Files |
|---|---|
| Client entry and scene setup | `apps/client/src/main.ts` |
| World map scene | `apps/client/src/scenes/world.ts` |
| Battle scene (isometric arena, effects) | `apps/client/src/scenes/battle.ts`, `arena.ts`, `fx.ts`, `shaders.ts` |
| Guild Farm scene and its panels | `apps/client/src/scenes/farm.ts`, `apps/client/src/ui/farm.ts` |
| Side panels (drawers) | `apps/client/src/ui/panels.ts` plus one file per panel in `ui/` |
| Styles | `apps/client/src/styles/theme.css` |
| Painted art | `apps/client/src/art/painted/*.webp` (creatures, bosses), `art/backdrops/*.webp` (battle and farm backgrounds) |
| API client and types | `apps/client/src/api.ts` |
| Server routes | `apps/server/src/app.ts` |
| Server logic | `apps/server/src/modules/<area>/` |
| Database schema and migrations | `apps/server/src/db/schema.ts`, `apps/server/src/db/migrations/` |
| Server API tests | `apps/server/src/tests/api.test.ts` |

### Art pipeline
- Creature and boss art is painted (made with an image generator from prompts the assistant writes;
  the owner generates the images and pastes them in). Cut-outs:
  `python -I tools/cutout.py in.png out.webp [--pale]`, run in `apps/client`. It produces 200×200
  images with the feet at y=176; `--pale` is for pale or white subjects.
- `creatureSvg(key)` / `creatureTexture()` pick up `art/painted/<key>.webp` automatically.
- Battle and farm backgrounds are full paintings in `art/backdrops/` (webp, quality about 84).
- When the owner wants new art, write them an original, detailed prompt and say what you will do with
  the image when it arrives.

---

## 3b. Code patterns to follow

**Server** (`apps/server/src`)
- Routes live in `app.ts` on the `api` router (mounted at `/api`). Wrap async handlers in `h(...)`.
  `needChar` requires a signed-in user with a character. Social and guild actions use the `soc(...)`
  wrapper, which opens a transaction, locks the character and returns the fresh social view.
- Logic lives in `modules/<area>/*.ts` as `export async function action(tx: Tx, c: CharacterRow, …)`.
  Every change runs inside one database transaction. Rows that change are locked first
  (`SELECT … FOR UPDATE`). Money goes through `changeCurrency` (economy service), which also writes
  the `transactions` ledger. Bad requests `throw new HttpError(status, 'Plain message for players')`.
- Validate request bodies with zod schemas from `packages/shared/src/schemas`.
- Game rules and numbers belong in `packages/shared/src/data/*.ts` (pure, no I/O), so the client can
  show the same numbers the server uses. Time-based systems (farm, raids, tower) settle lazily when
  read; there are no background jobs.
- Add or adjust a test in `apps/server/src/tests/api.test.ts` for new server features.

**Client** (`apps/client/src`)
- Panels ("drawers") are plain DOM built with `h(tag, attrs, ...children)` from `dom.ts`; never put
  user text into `innerHTML`. A panel is a function returning elements, registered in
  `ui/panels.ts` (`DrawerKind`, `TITLES`, `renderDrawer`) and on the bottom dock in `main.ts`
  (`NAV`, with its hotkey). Refreshing the open drawer swaps only its `.body`.
- State: `store` (`store.char`, `store.setChar`, `store.onChange`) and `net` (live socket) feed the
  panels. API calls and response types are in `api.ts` (`api.<name>()`).
- Phaser scenes: `world` (map), `battle`, `farm`. A full-screen place sleeps the world scene, runs
  its own scene, and sets a `body.in-<scene>` class so CSS hides chat and other overlays.
- Styles go in `styles/theme.css` and reuse its variables (`--gold2`, `--ink`, `--mute`, `--grain`…),
  with a phone layout in a media query.
- Patch notes: `data/patchNotes.ts` (see §2).

**Adding a feature, start to finish**
1. Rules and numbers in `packages/shared/src/data/<feature>.ts`, exported from `index.ts`.
2. Tables in `schema.ts` → `npm run db:generate` → commit the migration and its snapshot.
3. Server logic in `modules/<area>/`, routes in `app.ts`, a test in `api.test.ts`.
4. Client: `api.ts` calls and types → a panel in `ui/` or a scene in `scenes/` → styles → dock button.
5. Art prompts if needed (`docs/ART.md`).
6. Check it in the browser (desktop and phone) → typecheck, tests, build → patch note →
   `npm run docs` → commit → push → confirm live.

## 4. Running and checking

```powershell
npm install
npm run db:local          # native PostgreSQL 16 on port 5432 (no Docker needed); leave it running
npm run db:migrate
npm run db:seed
npm run dev               # server on :3000, client on :5173 (Vite proxies /api)
```

Checks to run before every commit:

```powershell
npm run typecheck
npm test                  # shared rules (46 tests) + server API (42 tests); needs the database running
npm run build -w @wildbond/client
```

- New database columns or tables: edit `schema.ts`, then run `npm run db:generate` (from the repo
  root or `apps/server`) and commit the new migration **and** its `meta/` snapshot. The server runs
  migrations and the seed on startup, so the live database updates itself on deploy.
- The local database uses the WIN1252 encoding: keep text that is stored in the database to plain
  ASCII (no arrows or en-dashes).
- For quick one-off database fixes locally, write a `*.tmp.ts` script in `apps/server`, run it with
  `npx tsx`, then delete it.

---

## 5. Deploying

Pushing to `master` deploys automatically to Render in about 75–120 seconds. To confirm a deploy is
live, compare the built bundle name with what the live site serves:

```bash
js="assets/$(ls apps/client/dist/assets | grep '^index-.*\.js$')"
for i in $(seq 1 40); do
  live=$(curl -s https://wildbond.onrender.com/ | grep -o 'assets/index-[^"]*\.js' | head -1)
  [ "$live" = "$js" ] && echo LIVE && break; sleep 15
done
```

---

## 6. Game features (current state)

- **Accounts and heroes**: register and log in; 8 original painted anime heroes in 4 classes
  (Vanguard, Mystic, Striker, Beastcaller); a character panel with the hero on a turnable pedestal.
- **World**: several regions with southern areas, a painted isometric map, click or hold to walk,
  drag to look around, NPCs, quests with a guide arrow, a World Map panel, day and night, and
  shaders (water, wind).
- **Creatures**: 74 species with painted art across 8 elements and 6 rarities; capture with
  seals; level up, evolve, awaken; feed duplicates for XP; team and den storage; a Bondex.
- **Battles**: server-run, turn-based, isometric arena; you plus up to 4 pets; skills, items,
  statuses, capture, formations (grid with grades); impact effects (shake, hit-stop, shockwave
  shader).
- **Economy**: gold and gems, shops, forge and enhancement, summon altar, daily 7-day login rewards.
- **Multiplayer (Socket.IO)**: presence, chat (World, Local, Guild, Whisper), friends, trades, duels
  in the Duel Grounds.
- **Guilds**: found or join, members, weekly **guild raid** (two bosses with unique powers, 3 fights
  a day, damage board).
- **Guild Farm**: Social (O) → Guild tab → Guild Farm opens a full-screen farm scene on a painted
  backdrop. Spare den creatures put in pens earn XP every hour, even offline, eating 1 feed an hour
  from the guild pantry. Members tend the farm once a day for free or donate gold; this grows the
  farm (levels 1–10, up to 4 pens each). The creatures wander naturally: they walk, graze, sit, nap,
  visit the troughs and greet each other. Tap one for its card. There is a farm log. Rules are in
  `packages/shared/src/data/guildFarm.ts`; server code is in `modules/social/farm.ts`.
- **Challenge Hall** (K): ranked Arena, World Boss (4 painted bosses), endless Tower, Rankings.
- **Dungeons, world events, achievements**, and a **patch notes** pop-up on login.

---

## 7. History (newest first)

The main steps. Every commit with its full explanation is in `docs/HISTORY.md`.

- **Hero Wardrobe (Cloaks, Weapon Glows & Outfit Dyes) + Live Multiplayer Mount & Cosmetic Sync**:
  added 12 original cosmetics across 3 slots (`cloak`, `aura`, `dye`) in
  `packages/shared/src/data/cosmetics.ts` with zero-migration flag storage (`cos_<id>`, `cos_cloak`,
  `cos_aura`, `cos_dye`), server module/routes in `apps/server/src/modules/world/cosmetics.ts` and
  `apps/server/src/app.ts`, reusable depth-sorted `HeroCosmeticFx` in
  `apps/client/src/scenes/heroCosmetics.ts` (billowing cloaks, pulsing weapon orbs, ground rings,
  5 orbiting sparks, bright outfit dye tints), carved-wood **Hero Wardrobe** modal
  (`apps/client/src/ui/cosmetics.ts`) linked from Character (`C`) and Quick-Bar `[5]`, Character
  pedestal dye/glow preview & bottom-left active badges (`heroView.ts`), tightened phone Quick-Bar
  (`32×32px` slots between chat toggle and right dock), and live Socket.IO `Presence` sync
  (`mountId`, `cosmetics`) so remote players in `others.ts` show their mounts, cloaks, glows, and
  dyes in real time.
- **Hand-Painted World Props, Cozy Tavern Interior, Mobile Battle Fix & Tamable Mounts**:
  generated and cut out 7 original hand-painted isometric world prop WebPs (`tree.webp`,
  `palm.webp`, `lamp.webp`, `chest.webp`, `shrine.webp`, `waystone.webp`, `campfire.webp` in
  `apps/client/src/art/props/`); gave `tavern_hall` its own indoor `tavern` theme (oak floorboards,
  burgundy-and-gold rugs, timber wainscot walls, round oak tavern tables, hearth motes, and a warm
  tavern lute score); fixed phone (`390×844`) battle HUD overlaps (hiding the side dock during
  battles and placing `.turn-tag` top-right); and added **Tamable Mounts** (`grovestag_mount` +35%,
  `kelpmare_mount` +40%, `cloudhart_mount` +45%, `aurelion_mount` +50%) in
  `packages/shared/src/data/mounts.ts`, `apps/server/src/modules/world/mounts.ts`,
  `apps/client/src/ui/mounts.ts`, `[V]` toggle + Stable button in `quickbar.ts`, and live mounted
  sprite + gallop bob + speed scaling in `world.ts` (auto-dismounting indoors), later upgraded
  with a larger 118×118 crisp mount sprite, soft ground aura, seated rider lift (`CharacterAnimator.setMounted`),
  true left/right orientation, and continuous velocity-blended gallop stride with hoof dust.
- **100% Hand-Painted Isometric Buildings & Classic MMORPG UI Overhaul**: generated and cut out 7
  original hand-painted isometric WebP building sprites (`tavern.webp`, `forge.webp`,
  `observatory.webp`, `watchtower.webp`, `pavilion.webp`, `bank.webp`, `dojo.webp` in
  `apps/client/src/art/props/`), wired all 8 painted buildings into `world.ts` with grounded contact
  shadows, and upgraded `theme.css` panels, glossy HP/MP/XP bars, gold buttons, and Formation
  spacing for a cohesive classic fantasy MMORPG look.
- **Enterable Grand Tavern Interior & Co-Op Multiplayer Party Raids**: added the enterable shared
  multiplayer `tavern_hall` interior (`24×18`, accessible from any Grand Tavern `'1'` across all 5
  regions with exact doorstep return) featuring Innkeeper Brina, Bounty Master Gorr, Vault Keeper
  Talia, and Raid Captain Veyra; added 3 shared-HP **Co-Op Party Raids** (`Brambleheart Den`,
  `Abyssal Maelstrom`, `Starfall Citadel`) in `packages/shared/src/data/coopRaids.ts` and
  `apps/server/src/modules/social/coop.ts` with live Party damage boards, `+25%` Gold/Gems bonus per
  party ally, and quick access from both Raid Captain Veyra and the Party HUD (`apps/client/src/ui/coop.ts`).
- **Cleaner Meadows & 7 Beneficial Functional Buildings**: reduced tall grass density by ~45% across
  all 5 expanded regions, opened internal border walls, labeled the World Map (`M`), and added two
  new isometric building types (`6` = Royal Tamer Bank & Vault, `7` = Tamer Training Dojo) alongside
  making all 7 buildings give real server-validated daily rewards and direct panel access (Tavern
  heal & Feast, Forge Hall supplies & Forge, Observatory XP/Gems, Watchtower Waystone & Seals,
  Market Pavilion crate & Shop, Royal Bank dividend & Storage Vault, Training Dojo Team XP &
  Formation) with overhead building labels.
- **3× World & Region Expansion (New Frontiers, 6 Building Types, Chests, Shrines & 10 Quests)**:
  created `packages/shared/src/data/maps/expand.ts` to expand all 5 regions 3× larger (`84×66` /
  `84×64`, ~5,500+ tiles each) while keeping original town coordinates intact; added 15 new named
  frontiers, 5 new NPCs (`pip`, `maren`, `kaelen`, `orin`, `lyris`), 10 new frontier quests & 5
  titles, 20 one-time server-validated Treasure Chests (`$`), 10 wild Blessing Shrines (`*`),
  frontier Campfires (`^`), 5 new isometric fantasy building painters (`tavernProp`, `forgeHallProp`,
  `observatoryProp`, `watchtowerProp`, `pavilionProp`), 18 roaming wild monsters per map, and
  `2048×2048` chunked map/water texture uploads in `world.ts` for mobile GPU compatibility.
- **Modular Articulated Locomotion, Smooth Damped Camera & Zone Hysteresis**: added
  `apps/client/src/scenes/characterAnimator.ts` (dual-backend `CharacterAnimator` supporting Rive
  `.riv` skeletal state machines and 8-frame transparent PNG spritesheets across 5 base directions
  `S/SE/E/NE/N` + horizontal mirroring, velocity-synced playback, bottom-center `(0.5, 1.0)` boot
  anchor, pulsing oval contact shadow, per-frame Y-sorting, and 2-foot-contact SFX/dust hooks),
  `apps/client/src/scenes/movement.ts` (2:1 isometric ground-plane speed normalization & `atan2`
  8-way facing with velocity deadzone), and `apps/client/src/scenes/cameraZone.ts` (frame-rate-
  independent damped camera follow with subtle look-ahead + zone-border hysteresis & banner crossfade).
- **Heroic 1,000+ HP & aligned damage scaling**: added `HP_SCALE = 75` in `packages/shared/src/formulas.ts`
  so Level 1 pets (`1,050+`) and Level 1 heroes (`2,850–3,600`) start at 1,000+ HP and scale smoothly
  into the tens of thousands by Level 60, with combat damage, gear HP bonuses, raid/world boss pools,
  and `fighterPower` aligned 1:1 while MP, XP, gold economy, and turn counts stay identical; added
  one-time migration `0007_scale_hp.sql` so existing live characters and creatures scale cleanly.
- **Phases 4–7 — Full MMORPG Upgrade (Multiplayer Inspect & Party, Roaming Monsters, Daily Bounties, Town Bank, Grid Bag, Music & Bundle Optimization)**:
  added zero-DB-query Socket.IO movement sync (`hub.move`), click-to-target MMO Target Frame &
  public Player Inspect (`GET /api/players/:name/inspect`), live 3-tamer Party system with `[Party]`
  chat and `+15%` same-map Bond XP bonus, visible roaming wild monsters on maps with idle/patrol/
  aggro/leash AI and server-validated `/api/world/encounter`, 3 rotating Daily Bounties at town
  Noticeboards and Quests (`J`), transactional PostgreSQL Town Storage Vault (`character_bank`,
  `0006_cute_thundra.sql`), MMORPG icon-grid Bag (`B`) with filters/sort, Paper-Doll equipment in
  Character (`C`), 1–4 Quick-Bar, polyphonic Web Audio regional & battle music engine (`music.ts`)
  with Settings (`⚙`) volume/weather controls, and lazy-loaded creature WebP URLs + Phaser/realtime
  vendor chunk splitting (cutting main app JS from 3.87 MB to 1.01 MB).
- **Phase 3 — 100% painted creatures & arenas, painted cottage, night lighting & biome weather**:
  generated and cut out the final 9 missing creatures (74/74 painted) and 3 missing battle
  backdrops (`highland`, `volcanic`, `sanctum` — 6/6 painted); integrated painted isometric
  storybook cottages (`art/props/cottage.webp`) across towns; added dynamic dusk/night lantern &
  cottage window glow and biome-specific weather particles (meadow petals, coastal mist, highland
  snow flurries, volcanic embers, sanctum starlight).
- **Phase 2 — 8-way movement, weighted A* & AnimationManager**: added shared 8-directional grid
  movement with diagonal corner-cut validation on client and server, weighted road-preferring A*
  pathfinding (`packages/shared/src/pathfinding.ts`), 8-way WASD/Arrow + 8-button mobile touch pad
  with wall-sliding, true 8-way isometric view-bank facing (zero moonwalking), a reusable
  `ActorAnimator` (`idle`, `walk`, `run`, `attack`, `cast`, `hit`, `victory`, `defeat`), golden
  level-up pillar FX, +3/+6 enhanced-gear aura, and smooth waypoint queuing for remote players.
- **Living world & 2-leg articulated walk/run**: upgraded `stride.ts` to a 16-frame 2-bone leg rig
  (crossing legs with knee bend, shaded far leg, hip bounce, sprint lean) with automatic
  walk-to-run acceleration and battle dashes; upgraded isometric world art (beveled flagstones with
  curbs, cottages with dormers/awnings/flower boxes/chimney smoke, glowing streetlamps, crates,
  flower beds, 3D roped piers, sunlit motes, NPC breathing and parchment quest bubbles); added a
  top-right live isometric minimap HUD and fixed desktop/phone HUD overlaps.
- **Smoother walking and running**: upgraded the painted hero stride generator to 12 smooth bilinear
  frames (leg stride, knee lift, arm counter-swing, cape/hair flutter, dynamic shadow) and added
  per-frame squash-and-stretch, sway, run lean, turn squash, idle breathing and zero-gap tile
  chaining for both you and other players on the map.
- **Full documentation**: `npm run docs` generates `docs/REFERENCE.md` (every rule, number, list,
  route and table) and `docs/HISTORY.md` (every commit); `docs/ART.md` has the art pipeline and
  every image prompt; this file now covers code patterns and open work.
- **AGENTS.md**: this handoff guide, plus `CLAUDE.md` importing it.
- **Battle and panel fixes**: the battlefield no longer zooms while you pick a skill or target (the
  field keeps a steady reserve for the move panel instead of following its live height). Drawers
  refresh only their contents, so the Guild tab no longer flickers or slides in again; the raid
  loads once at a time.
- **Guild Farm, natural movement**: creatures are steered every frame (they ease in and out, walk
  in curves, keep space from each other, turn with a squash) and choose idle behaviours.
- **Guild Farm, painted backdrop**: an original painted farm (timber barn, stone silo tower, fenced
  paddock); the area creatures roam follows the painted paddock; a small silo icon shows the pantry.
- **Guild Farm as a place**: a full-screen Phaser scene with the farm panel, a farm log, your pens
  and a Leave button, instead of a sidebar.
- **Guild Farm v1**: pens, offline XP, feed, tending, donations, farm levels.
- **World boss paintings** and the **Challenge Hall** (Arena, World Boss, Tower, Rankings).
- Earlier: patch notes on login, HUD icon buttons, painted hero back views, textured panels, a
  compact battle command bar, duplicate feeding, daily rewards, new creatures and southern areas,
  guild raids, duels, hosting on Render, regions and the World Map, shaders and battle impact, hero
  select, painted art for everything, and Phases 1–7 of the original plan (core, creatures, combat,
  coast and quests, economy, multiplayer, dungeons, events and achievements).

## 7b. Open work and ideas (not started)
- **Additional painted world props**: painted trees, streetlamps, and harbor sheds can be added next
  to match the new painted cottages (all 74 creatures and all 6 battle backdrops are now 100% painted!).
- **All 7 Master Plan Phases complete!** Future ideas: co-op multi-player raid/party instances,
  cosmetic dyes/mounts, and seasonal world festivals.
- `README.md` and `docs/CHECKLIST.md` still describe the first phases and could be rewritten.
- The local database task sometimes stops between sessions; restart it with `npm run db:local`.

## 8. Known quirks and tips
- Render's free plan sleeps when nobody plays; the first visit after a while takes up to a minute to
  wake. That is not an outage. `/health` returns 200 when the server is up.
- A commit that changes only docs doesn't change the game bundle, so the deploy check in §5 still
  shows the previous bundle; that is expected.
- In a headless or hidden browser, `requestAnimationFrame` pauses, so Phaser scenes look frozen in
  screenshots. That is not a bug in the game.
- Vite hot reloads send the page back to the world scene; re-enter the farm or battle to keep
  testing.
- `body.in-farm` and `body.in-battle` hide chat and other overlays while those scenes are open.
- The README and `docs/CHECKLIST.md` describe early phases and are partly out of date; trust the
  code and this file.
