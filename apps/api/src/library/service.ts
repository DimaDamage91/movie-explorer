import type { Movie } from '../movies/types.ts';
import { createLibraryStore } from './store.ts';
import type { HistoryEntry, LibraryData, WatchlistEntry, WatchedEntry } from './types.ts';

export const libraryService = {
  list(userId: number): Promise<LibraryData> {
    return createLibraryStore().list(userId);
  },

  addWatchlist(userId: number, movie: Movie): Promise<WatchlistEntry> {
    const entry: WatchlistEntry = {
      movieId: movie.id,
      addedAt: new Date().toISOString(),
      movie,
    };
    return createLibraryStore().upsertWatchlist(userId, entry);
  },

  removeWatchlist(userId: number, mediaType: Movie['mediaType'], movieId: number): Promise<boolean> {
    return createLibraryStore().removeWatchlist(userId, mediaType ?? 'movie', movieId);
  },

  markWatched(userId: number, movie: Movie): Promise<WatchedEntry> {
    return createLibraryStore().markWatched(userId, movie, new Date().toISOString());
  },

  removeWatched(userId: number, mediaType: Movie['mediaType'], movieId: number): Promise<boolean> {
    return createLibraryStore().removeWatched(userId, mediaType ?? 'movie', movieId);
  },

  addHistory(userId: number, movie: Movie): Promise<HistoryEntry> {
    const entry: HistoryEntry = {
      movieId: movie.id,
      viewedAt: new Date().toISOString(),
      movie,
    };
    return createLibraryStore().addHistory(userId, entry);
  },

  import(userId: number, data: LibraryData): Promise<void> {
    return createLibraryStore().import(userId, data);
  },
};
