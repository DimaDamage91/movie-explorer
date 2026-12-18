import type { MediaType } from '../movies/types.ts';
import type {
  HistoryEntry,
  LibraryData,
  LibraryStore,
  WatchlistEntry,
  WatchedEntry,
} from './types.ts';

function entryKey(userId: number, mediaType: MediaType, movieId: number): string {
  return `${userId}:${mediaType}:${movieId}`;
}

// Test-only adapter selected by AUTH_STORE=memory.
export class MemoryLibraryStore implements LibraryStore {
  private readonly entries = new Map<string, WatchlistEntry | WatchedEntry>();
  private readonly history = new Map<string, HistoryEntry>();

  async list(userId: number): Promise<LibraryData> {
    const watchlist: WatchlistEntry[] = [];
    const watched: WatchedEntry[] = [];
    const history: HistoryEntry[] = [];

    for (const [key, entry] of this.entries) {
      if (!key.startsWith(`${userId}:`)) continue;
      if ('watchedAt' in entry) watched.push(entry);
      else watchlist.push(entry);
    }
    for (const [key, entry] of this.history) {
      if (key.startsWith(`${userId}:`)) history.push(entry);
    }

    watchlist.sort((a, b) => Date.parse(a.addedAt) - Date.parse(b.addedAt));
    watched.sort((a, b) => Date.parse(a.watchedAt) - Date.parse(b.watchedAt));
    history.sort((a, b) => Date.parse(b.viewedAt) - Date.parse(a.viewedAt));

    return { watchlist, watched, history: history.slice(0, 100) };
  }

  async upsertWatchlist(userId: number, entry: WatchlistEntry): Promise<WatchlistEntry> {
    this.entries.set(
      entryKey(userId, entry.movie.mediaType ?? 'movie', entry.movieId),
      entry,
    );
    return entry;
  }

  async removeWatchlist(userId: number, mediaType: MediaType, movieId: number): Promise<boolean> {
    const key = entryKey(userId, mediaType, movieId);
    const entry = this.entries.get(key);
    if (!entry || 'watchedAt' in entry) return false;
    return this.entries.delete(key);
  }

  async markWatched(userId: number, movie: WatchlistEntry['movie'], watchedAt: string): Promise<WatchedEntry> {
    const entry: WatchedEntry = { movieId: movie.id, watchedAt, movie };
    this.entries.set(entryKey(userId, movie.mediaType ?? 'movie', movie.id), entry);
    return entry;
  }

  async removeWatched(userId: number, mediaType: MediaType, movieId: number): Promise<boolean> {
    const key = entryKey(userId, mediaType, movieId);
    const entry = this.entries.get(key);
    if (!entry || !('watchedAt' in entry)) return false;
    return this.entries.delete(key);
  }

  async addHistory(userId: number, entry: HistoryEntry): Promise<HistoryEntry> {
    const key = `${entryKey(userId, entry.movie.mediaType ?? 'movie', entry.movieId)}:${entry.viewedAt}`;
    if (!this.history.has(key)) this.history.set(key, entry);
    return entry;
  }

  async import(userId: number, data: LibraryData): Promise<void> {
    for (const entry of data.watchlist) {
      const key = entryKey(userId, entry.movie.mediaType ?? 'movie', entry.movieId);
      if (!this.entries.has(key)) this.entries.set(key, entry);
    }
    for (const entry of data.watched) {
      const key = entryKey(userId, entry.movie.mediaType ?? 'movie', entry.movieId);
      if (!this.entries.has(key)) this.entries.set(key, entry);
    }
    for (const entry of data.history) await this.addHistory(userId, entry);
  }
}
