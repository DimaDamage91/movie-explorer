import type { HistoryEntry, LibraryData, WatchedEntry, WatchlistEntry } from '../../contracts/library.ts';
import type { MediaType, Movie } from '../../contracts/movies.ts';

export type { HistoryEntry, LibraryData, WatchedEntry, WatchlistEntry } from '../../contracts/library.ts';

export class LibraryValidationError extends Error {
  readonly status = 400;

  constructor(message: string) {
    super(message);
    this.name = 'LibraryValidationError';
  }
}

export interface LibraryStore {
  list(userId: number): Promise<LibraryData>;
  upsertWatchlist(userId: number, entry: WatchlistEntry): Promise<WatchlistEntry>;
  removeWatchlist(userId: number, mediaType: MediaType, movieId: number): Promise<boolean>;
  markWatched(userId: number, movie: Movie, watchedAt: string): Promise<WatchedEntry>;
  removeWatched(userId: number, mediaType: MediaType, movieId: number): Promise<boolean>;
  addHistory(userId: number, entry: HistoryEntry): Promise<HistoryEntry>;
}
