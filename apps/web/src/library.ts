import type { MediaType, Movie } from './api.ts';
import type { HistoryEntry } from './history.ts';
import type { WatchlistEntry } from './watchlist.ts';
import type { WatchedEntry } from './watched.ts';

export interface LibraryData {
  watchlist: WatchlistEntry[];
  watched: WatchedEntry[];
  history: HistoryEntry[];
}

class LibraryRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LibraryRequestError';
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  return fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
}

async function readError(response: Response, fallback: string): Promise<LibraryRequestError> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === 'string' && data.error !== '') {
      return new LibraryRequestError(data.error);
    }
  } catch {
    // Use the generic message for non-JSON error responses.
  }
  return new LibraryRequestError(fallback);
}

function mediaTypeOf(movie: Movie): MediaType {
  return movie.mediaType ?? 'movie';
}

export async function fetchLibrary(signal?: AbortSignal): Promise<LibraryData> {
  const response = await request('/api/library', { signal });
  if (!response.ok) throw await readError(response, 'Could not load your library');
  return (await response.json()) as LibraryData;
}

export async function addLibraryWatchlist(movie: Movie): Promise<WatchlistEntry> {
  const response = await request('/api/library/watchlist', {
    method: 'POST',
    body: JSON.stringify({ movie }),
  });
  if (!response.ok) throw await readError(response, 'Could not add the movie to your Watchlist');
  return (await response.json()) as WatchlistEntry;
}

export async function removeLibraryWatchlist(movie: Movie): Promise<void> {
  const response = await request(
    `/api/library/watchlist/${mediaTypeOf(movie)}/${movie.id}`,
    { method: 'DELETE' },
  );
  if (!response.ok) throw await readError(response, 'Could not remove the movie from your Watchlist');
}

export async function markLibraryWatched(movie: Movie): Promise<WatchedEntry> {
  const response = await request('/api/library/watched', {
    method: 'POST',
    body: JSON.stringify({ movie }),
  });
  if (!response.ok) throw await readError(response, 'Could not mark the movie as watched');
  return (await response.json()) as WatchedEntry;
}

export async function removeLibraryWatched(movie: Movie): Promise<void> {
  const response = await request(`/api/library/watched/${mediaTypeOf(movie)}/${movie.id}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw await readError(response, 'Could not remove the movie from Watched');
}

export async function recordLibraryHistory(movie: Movie): Promise<void> {
  const response = await request('/api/library/history', {
    method: 'POST',
    body: JSON.stringify({ movie }),
  });
  if (!response.ok) throw await readError(response, 'Could not save your viewing history');
}

export async function importGuestLibrary(data: LibraryData): Promise<void> {
  const response = await request('/api/library/import', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) throw await readError(response, 'Could not import your library');
}
