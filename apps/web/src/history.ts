import type { MediaType, Movie } from './api.ts';

export const HISTORY_STORAGE_KEY = 'movie-explorer.history';
const MAX_HISTORY_ENTRIES = 50;

export interface HistoryEntry {
  movieId: number;
  viewedAt: string;
  movie: Movie;
}

function isMovie(value: unknown): value is Movie {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const mediaType = record.mediaType;
  return (
    typeof record.id === 'number' &&
    (mediaType === undefined || mediaType === 'movie' || mediaType === 'tv') &&
    typeof record.title === 'string' &&
    (typeof record.releaseYear === 'number' || record.releaseYear === null) &&
    (typeof record.posterUrl === 'string' || record.posterUrl === null) &&
    typeof record.overview === 'string' &&
    (typeof record.rating === 'number' || record.rating === null)
  );
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.movieId === 'number' &&
    typeof record.viewedAt === 'string' &&
    isMovie(record.movie)
  );
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isHistoryEntry);
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries));
}

export function addHistory(entries: HistoryEntry[], movie: Movie): HistoryEntry[] {
  const entry: HistoryEntry = {
    movieId: movie.id,
    viewedAt: new Date().toISOString(),
    movie,
  };
  const withoutMovie = entries.filter(
    (item) =>
      item.movieId !== movie.id || (item.movie.mediaType ?? 'movie') !== (movie.mediaType ?? 'movie'),
  );
  return [entry, ...withoutMovie].slice(0, MAX_HISTORY_ENTRIES);
}

export function isViewed(
  entries: HistoryEntry[],
  movieId: number,
  mediaType?: MediaType,
): boolean {
  return entries.some(
    (entry) =>
      entry.movieId === movieId && (entry.movie.mediaType ?? 'movie') === (mediaType ?? 'movie'),
  );
}
