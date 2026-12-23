import { MemoryAuthStore } from './memoryStore.ts';
import { PostgresAuthStore } from './postgresStore.ts';
import type { AuthStore } from '../types.ts';

let memoryStore: MemoryAuthStore | null = null;
let postgresStore: PostgresAuthStore | null = null;

export function createAuthStore(): AuthStore {
  // The in-memory adapter exists only for automated tests. Production always
  // uses PostgreSQL, and the flag is rejected when NODE_ENV is production.
  if (process.env.AUTH_STORE === 'memory' && process.env.NODE_ENV !== 'production') {
    memoryStore ??= new MemoryAuthStore();
    return memoryStore;
  }
  postgresStore ??= new PostgresAuthStore();
  return postgresStore;
}
