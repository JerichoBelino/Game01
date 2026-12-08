/**
 * Runs a real PostgreSQL 16 server without Docker (native binaries from the
 * `embedded-postgres` package). Data lives in <repo>/.pgdata. Ctrl+C to stop.
 *   npm run db:local
 */
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const dataDir = path.join(root, '.pgdata');
const fresh = !existsSync(path.join(dataDir, 'PG_VERSION'));

const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: 'wildbond', password: 'wildbond_dev', port: 5432, persistent: true });
if (fresh) await pg.initialise();
await pg.start();
for (const name of ['wildbond', 'wildbond_test']) {
  try {
    await pg.createDatabase(name);
    console.log(`created database ${name}`);
  } catch {
    /* already exists */
  }
}
console.log('PostgreSQL 16 running on localhost:5432 (Ctrl+C to stop)');
const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
