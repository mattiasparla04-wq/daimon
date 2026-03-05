/**
 * migrate.js — Run all DAIMON SQL migrations in order.
 *
 * Uses node-postgres (pg) to connect directly to the Supabase
 * PostgreSQL instance and execute each .sql file sequentially.
 *
 * Required env vars (via .env):
 *   DATABASE_URL — Postgres connection string
 *
 * Usage:
 *   node scripts/migrate.js
 */

import pg from 'pg';
import { readdir, readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, '..', 'migrations');

async function migrate() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('ERROR: DATABASE_URL is not set in .env');
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: databaseUrl });

  try {
    await client.connect();
    console.log('Connected to database.\n');

    // Read migration files, sorted alphabetically (001_, 002_, ...)
    const files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql'))
      .sort();

    console.log(`Found ${files.length} migration(s):\n`);

    for (const file of files) {
      const filePath = join(migrationsDir, file);
      const sql = await readFile(filePath, 'utf-8');

      // Skip empty or comment-only files
      const trimmed = sql.replace(/--.*$/gm, '').trim();
      if (!trimmed) {
        console.log(`  [SKIP] ${file} (no executable SQL)`);
        continue;
      }

      try {
        await client.query(sql);
        console.log(`  [OK]   ${file}`);
      } catch (err) {
        console.error(`  [FAIL] ${file}`);
        console.error(`         ${err.message}`);
        // Continue with remaining migrations instead of aborting
      }
    }

    console.log('\nMigrations complete.');
  } catch (err) {
    console.error('Connection error:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

migrate();
