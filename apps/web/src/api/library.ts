import { apiRequest, readApiErrorBody, readJson } from './client.ts';
import type { MediaType, Movie } from '../types/movie.ts';
import type { LibraryData, WatchlistEntry, WatchedEntry } from '../types/library.ts';

class LibraryRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LibraryRequestError';
  }
}

async function readError(response: Response, fallback: string): Promise<LibraryRequestError> {
  const data = await readApiErrorBody(response);
  if (typeof data?.error === 'string' && data.error !== '') {
    return new LibraryRequestError(data.error);
  }
  return new LibraryRequestError(fallback);
}

function mediaTypeOf(movie: Movie): MediaType {
  return movie.mediaType ?? 'movie';
}

// Own API responses: shared contracts are the source of truth; the single
// documented assertion boundary lives in fetchJson/read helpers.
export async function fetchLibrary(signal?: AbortSignal): Promise<LibraryData> {
  const response = await apiRequest('/api/library', { signal });
  if (!response.ok) throw await readError(response, 'Could not load your library');
  return readJson<LibraryData>(response);
}

export async function addLibraryWatchlist(movie: Movie): Promise<WatchlistEntry> {
  const response = await apiRequest('/api/library/watchlist', {
    method: 'POST',
    body: JSON.stringify({ movie }),
  });
  if (!response.ok) throw await readError(response, 'Could not add the movie to your Watchlist');
  return readJson<WatchlistEntry>(response);
}

export async function removeLibraryWatchlist(movie: Movie): Promise<void> {
  const response = await apiRequest(
    `/api/library/watchlist/${mediaTypeOf(movie)}/${movie.id}`,
    { method: 'DELETE' },
  );
  if (!response.ok) throw await readError(response, 'Could not remove the movie from your Watchlist');
}

export async function markLibraryWatched(movie: Movie): Promise<WatchedEntry> {
  const response = await apiRequest('/api/library/watched', {
    method: 'POST',
    body: JSON.stringify({ movie }),
  });
  if (!response.ok) throw await readError(response, 'Could not mark the movie as watched');
  return readJson<WatchedEntry>(response);
}

export async function removeLibraryWatched(movie: Movie): Promise<void> {
  const response = await apiRequest(`/api/library/watched/${mediaTypeOf(movie)}/${movie.id}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw await readError(response, 'Could not remove the movie from Watched');
}

export async function recordLibraryHistory(movie: Movie): Promise<void> {
  const response = await apiRequest('/api/library/history', {
    method: 'POST',
    body: JSON.stringify({ movie }),
  });
  if (!response.ok) throw await readError(response, 'Could not save your viewing history');
}
