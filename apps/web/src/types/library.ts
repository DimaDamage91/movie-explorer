import type { Movie } from './movie.ts';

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
