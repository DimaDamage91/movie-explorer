import type { MediaType, Movie } from '../movies/types.ts';

export interface WatchlistEntry {
  movieId: number;
  addedAt: string;
  movie: Movie;
}

export interface WatchedEntry {
  movieId: number;
  watchedAt: string;
  movie: Movie;
}

export interface HistoryEntry {
  movieId: number;
  viewedAt: string;
  movie: Movie;
}

export interface LibraryData {
  watchlist: WatchlistEntry[];
  watched: WatchedEntry[];
  history: HistoryEntry[];
}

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
  import(userId: number, data: LibraryData): Promise<void>;
}
