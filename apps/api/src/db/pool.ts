import { Pool, type QueryResultRow } from 'pg';
import '../config/env.ts';

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      'Account storage is not configured. Set DATABASE_URL for the API server and run database migrations.',
    );
    this.name = 'DatabaseNotConfiguredError';
  }
}

let pool: Pool | null = null;

export function isDatabaseConfigured(): boolean {
  return typeof process.env.DATABASE_URL === 'string' && process.env.DATABASE_URL.trim() !== '';
}

function shouldUseSsl(connectionString: string): boolean {
  if (/\blocalhost\b|127\.0\.0\.1|\[::1\]/i.test(connectionString)) return false;
  if (/sslmode=disable/i.test(connectionString)) return false;
  // Hosted Postgres providers (Render/Neon/Supabase/etc.) usually require TLS.
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.DATABASE_SSL === 'true' ||
    /sslmode=require|neon\.tech|render\.com|supabase\./i.test(connectionString)
  );
}

// `ssl: true` keeps Node's default certificate verification enabled. Neon and
// Render present publicly trusted certificates, so verification works there
// while plain local connections are left untouched.
export function postgresSslOptions(connectionString: string): { ssl: true } | Record<string, never> {
  return shouldUseSsl(connectionString) ? { ssl: true } : {};
}

export function getPool(): Pool {
  if (!isDatabaseConfigured()) throw new DatabaseNotConfiguredError();
  if (pool === null) {
    const connectionString = process.env.DATABASE_URL;
    if (typeof connectionString !== 'string' || connectionString.trim() === '') {
      throw new DatabaseNotConfiguredError();
    }
    pool = new Pool({
      connectionString,
      ...postgresSslOptions(connectionString),
    });
  }
  return pool;
}

// Query values are app-controlled (not external input). JSON objects are allowed
// because pg serializes them for json/jsonb columns.
export type SqlParam = string | number | boolean | null | Date | Uint8Array | object;

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: readonly SqlParam[] = [],
) {
  return getPool().query<T>(text, [...params]);
}
