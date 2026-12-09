import { Redis } from 'ioredis';
import { loadConfig } from './config.js';
import { makeDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seed } from './db/seed.js';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { Hub } from './realtime/hub.js';

const cfg = loadConfig();
await runMigrations(cfg.databaseUrl);
const db = makeDb(cfg.databaseUrl);
await seed(db);

let redis: Redis | null = null;
if (cfg.redisUrl) {
  const r = new Redis(cfg.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false });
  r.on('error', () => {});
  try {
    await r.connect();
    redis = r;
    console.log('Redis connected (session cache on)');
  } catch {
    console.log('Redis not reachable: running without the session cache');
    r.disconnect();
  }
}

const app = createApp(db, cfg, redis);
const server = createServer(app);
app.locals.realtime = new Hub(server, db, app.locals.sessions);
server.listen(cfg.port, () => {
  console.log(`Wildbond server on http://localhost:${cfg.port}`);
});
