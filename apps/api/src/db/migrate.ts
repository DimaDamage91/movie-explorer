import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { migrationsDir } from '../config/paths.ts';
import { getPool, isDatabaseConfigured } from './pool.ts';

// Migrations are idempotent, so they can run on every deployment start.
export async function runMigrations(): Promise<void> {
  if (!isDatabaseConfigured()) return;

  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = readFileSync(path.join(migrationsDir, file), 'utf8');
    await getPool().query(sql);
  }
}
