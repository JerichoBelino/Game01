# AGENTS.md: handoff guide for AI assistants

Read this first. It tells any AI coding assistant (Claude, Codex, Cursor, Copilot, Gemini, …)
what this project is, how it is built, how the owner likes to work, and what has happened so far.
Keep it up to date: when you finish a piece of work, add it to "History" and fix anything here
that is no longer true.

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

Each line is one commit. Use `git log` for the full list.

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

## 8. Known quirks and tips
- In a headless or hidden browser, `requestAnimationFrame` pauses, so Phaser scenes look frozen in
  screenshots. That is not a bug in the game.
- Vite hot reloads send the page back to the world scene; re-enter the farm or battle to keep
  testing.
- `body.in-farm` and `body.in-battle` hide chat and other overlays while those scenes are open.
- The README and `docs/CHECKLIST.md` describe early phases and are partly out of date; trust the
  code and this file.
