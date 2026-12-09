// Functions that call the backend live here. Add new API calls next to this one.

export interface VersionInfo {
  name: string;
  version: string;
}

export interface Movie {
  id: number;
  title: string;
  releaseYear: number | null;
  posterUrl: string | null;
  overview: string;
  rating: number | null;
}

interface MovieListResponse {
  movies: Movie[];
}

export async function fetchVersion(signal?: AbortSignal): Promise<VersionInfo> {
  // A relative URL: in development Vite forwards /api/* to the Express server.
  const response = await fetch('/api/version', { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return (await response.json()) as VersionInfo;
}

export async function fetchMovies(signal?: AbortSignal): Promise<Movie[]> {
  const response = await fetch('/api/movies', { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as MovieListResponse;
  return data.movies;
}
