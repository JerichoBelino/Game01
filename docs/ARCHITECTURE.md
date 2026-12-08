# Wildbond architecture

```
apps/client   Vite + Phaser 3. World and battle scenes in Phaser, panels in plain HTML/CSS.
apps/server   Express 5 + Drizzle ORM + PostgreSQL 16 (+ optional Redis).
packages/shared  Pure TypeScript rules: data, formulas, seeded RNG, combat engine, zod schemas.
```

The shared package does no I/O. The server imports it to compute every result; the client imports it only for display data and types.

## Request flow
1. The client sends an *intent* (`POST /api/world/step {dir}`, `POST /api/battles/:id/actions {turn, actions}`).
2. Middleware: helmet → JSON-only check → rate limit → session lookup (cookie `wb_sid`, sha256-hashed in `player_sessions`, cached 5 min in Redis if present) → zod body validation.
3. The service opens a transaction, locks the character or battle row (`SELECT … FOR UPDATE`), runs shared rules, writes results plus a `transactions` ledger row, and commits.
4. The response carries the new state and, for battles, the list of events for the client to animate.

## Battle protocol
- A battle row stores the whole `BattleState`, including the RNG state. The client never sees the RNG state or wild IVs (`battleView` strips them).
- Each round: check owner → status `active` → `turn` matches (else 409 `stale_turn`) → `validateActions` (actors, targets, cooldowns, MP, item counts, capture rules) → `resolveRound` → update with `version = version + 1 WHERE version = old`.
- When a round ends the battle, rewards, captures, level-ups, flags and the status change commit together. Replays get 409 `battle_over`, so rewards can't be paid twice.
- Only one active battle per character (partial unique index). Movement, items and evolution refuse while one is active.

## Movement
- Steps must be adjacent and walkable, at most one per 90 ms per character.
- Encounters are rolled on the server after 3 or more steps in a zone. The healing spring and NPC interactions are server-side too; interacting requires being adjacent.

## Database
31 tables are defined in `apps/server/src/db/schema.ts`; migrations are in `db/migrations`. Phases 1–3 use users, sessions, characters, stats, equipment, inventory, item instances, currencies, transactions, creatures (species), creature skills, evolutions, creature instances, battles, battle logs, maps, map locations and NPCs. The quest, guild, trade, dungeon, achievement and event tables exist but are empty.

## Art
Creatures, people and tiles are drawn in code (`apps/client/src/art`). Each creature texture key is `cr-<species>-<l|r>`, so dropping in a PNG under the same key replaces the art without touching gameplay.

## Running without Docker
`npm run db:local` starts a native PostgreSQL 16 through the `embedded-postgres` package (data in `.pgdata/`). It's the fallback for machines where Docker Desktop doesn't run.
