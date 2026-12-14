import type { MediaType, Movie } from './api.ts';

export const WATCHLIST_STORAGE_KEY = 'movie-explorer.watchlist';

export interface WatchlistEntry {
  movieId: number;
  addedAt: string;
  movie: Movie;
}

function isMovie(value: unknown): value is Movie {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const mediaType = record.mediaType;
  const backdropUrl = record.backdropUrl;
  const genres = record.genres;
  const runtime = record.runtime;
  const director = record.director;
  const cast = record.cast;

  return (
    typeof record.id === 'number' &&
    (mediaType === undefined || mediaType === 'movie' || mediaType === 'tv') &&
    typeof record.title === 'string' &&
    (typeof record.releaseYear === 'number' || record.releaseYear === null) &&
    (typeof record.posterUrl === 'string' || record.posterUrl === null) &&
    (backdropUrl === undefined || backdropUrl === null || typeof backdropUrl === 'string') &&
    typeof record.overview === 'string' &&
    (typeof record.rating === 'number' || record.rating === null) &&
    (genres === undefined ||
      (Array.isArray(genres) && genres.every((genre) => typeof genre === 'string'))) &&
    (runtime === undefined || runtime === null || typeof runtime === 'number') &&
    (director === undefined || director === null || typeof director === 'string') &&
    (cast === undefined ||
      (Array.isArray(cast) && cast.every((actor) => typeof actor === 'string')))
  );
}

function isWatchlistEntry(value: unknown): value is WatchlistEntry {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.movieId === 'number' &&
    typeof record.addedAt === 'string' &&
    isMovie(record.movie)
  );
}

export function loadWatchlist(): WatchlistEntry[] {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isWatchlistEntry);
  } catch {
    return [];
  }
}

export function saveWatchlist(entries: WatchlistEntry[]): void {
  window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(entries));
}

export function isInWatchlist(
  entries: WatchlistEntry[],
  movieId: number,
  mediaType?: MediaType,
): boolean {
  return entries.some(
    (entry) =>
      entry.movieId === movieId && (entry.movie.mediaType ?? 'movie') === (mediaType ?? 'movie'),
  );
}

export function addToWatchlist(entries: WatchlistEntry[], movie: Movie): WatchlistEntry[] {
  if (isInWatchlist(entries, movie.id, movie.mediaType)) return entries;
  return [...entries, { movieId: movie.id, addedAt: new Date().toISOString(), movie }];
}

export function removeFromWatchlist(
  entries: WatchlistEntry[],
  movieId: number,
  mediaType?: MediaType,
): WatchlistEntry[] {
  return entries.filter(
    (entry) =>
      entry.movieId !== movieId || (entry.movie.mediaType ?? 'movie') !== (mediaType ?? 'movie'),
  );
}
