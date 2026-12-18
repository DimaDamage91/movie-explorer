import { isDatabaseConfigured, runMigrations } from './db.ts';

if (!isDatabaseConfigured()) {
  console.error('Set DATABASE_URL before running migrations.');
  process.exitCode = 1;
} else {
  runMigrations()
    .then(() => console.log('Database migrations complete.'))
    .catch((error: unknown) => {
      console.error('Database migration failed', error);
      process.exitCode = 1;
    });
}
