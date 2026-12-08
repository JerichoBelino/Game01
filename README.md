# Wildbond

An original browser monster-taming RPG: tame creatures, fight beside them in turn-based battles, evolve them and take on the Warden of Sunmeadow. Phases 1–3 (the playable core) are built. See [docs/CHECKLIST.md](docs/CHECKLIST.md) for what's done.

## Run it
Requirements: Node 20+.

```powershell
npm install
copy .env.example .env
```

Start PostgreSQL, either way:
- Docker: `docker compose up -d`
- No Docker: `npm run db:local` (native PostgreSQL 16; leave it running in its own terminal)

Then:

```powershell
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:5173. The API runs on port 3000 and the Vite dev server proxies `/api` to it.

## Controls
Arrow keys or WASD to walk; Space, Enter or E to talk; C, P, B and X open the Character, Creatures, Bag and Bondex panels. In battle, pick an action for each fighter with the mouse or keys 1–9; Esc goes back.

## Tests
```powershell
npm test
```
Runs the shared rules tests and the API tests. The API tests need the database running; they rebuild the `wildbond_test` database each run.

## Docs
- [Architecture](docs/ARCHITECTURE.md)
- [Game design](docs/GAME_DESIGN.md)
- [Feature checklist](docs/CHECKLIST.md)

The original single-file prototype is kept at `legacy/wildbond-prototype.html`.
