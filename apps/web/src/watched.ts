import type { MediaType, Movie } from './api.ts';

export const WATCHED_STORAGE_KEY = 'movie-explorer.watched';

export interface WatchedEntry {
  movieId: number;
  watchedAt: string;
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

function isWatchedEntry(value: unknown): value is WatchedEntry {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.movieId === 'number' &&
    typeof record.watchedAt === 'string' &&
    isMovie(record.movie)
  );
}

export function loadWatched(): WatchedEntry[] {
  try {
    const raw = window.localStorage.getItem(WATCHED_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isWatchedEntry);
  } catch {
    return [];
  }
}

export function saveWatched(entries: WatchedEntry[]): void {
  window.localStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify(entries));
}

export function isWatched(
  entries: WatchedEntry[],
  movieId: number,
  mediaType?: MediaType,
): boolean {
  return entries.some(
    (entry) =>
      entry.movieId === movieId && (entry.movie.mediaType ?? 'movie') === (mediaType ?? 'movie'),
  );
}

export function addWatched(entries: WatchedEntry[], movie: Movie, watchedAt: string): WatchedEntry[] {
  if (isWatched(entries, movie.id, movie.mediaType)) return entries;
  return [...entries, { movieId: movie.id, watchedAt, movie }];
}

export function removeWatched(
  entries: WatchedEntry[],
  movieId: number,
  mediaType?: MediaType,
): WatchedEntry[] {
  return entries.filter(
    (entry) =>
      entry.movieId !== movieId || (entry.movie.mediaType ?? 'movie') !== (mediaType ?? 'movie'),
  );
}
