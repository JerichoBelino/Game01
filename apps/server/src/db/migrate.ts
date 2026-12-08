import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { fileURLToPath } from 'node:url';
import { makeDb } from './client.js';

export async function runMigrations(url: string) {
  const db = makeDb(url);
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)) });
  await db.$client.end();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const url = process.env.DATABASE_URL!;
  await runMigrations(url);
  console.log('Migrations applied');
}
