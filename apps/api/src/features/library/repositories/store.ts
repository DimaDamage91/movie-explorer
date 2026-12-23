import { MemoryLibraryStore } from './memoryStore.ts';
import { PostgresLibraryStore } from './postgresStore.ts';
import type { LibraryStore } from '../types.ts';

let memoryStore: MemoryLibraryStore | null = null;
let postgresStore: PostgresLibraryStore | null = null;

export function createLibraryStore(): LibraryStore {
  if (process.env.AUTH_STORE === 'memory' && process.env.NODE_ENV !== 'production') {
    memoryStore ??= new MemoryLibraryStore();
    return memoryStore;
  }
  postgresStore ??= new PostgresLibraryStore();
  return postgresStore;
}
