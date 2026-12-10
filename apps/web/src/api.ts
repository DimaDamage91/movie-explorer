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

interface MovieDetailsResponse {
  movie: Movie;
}

export async function fetchVersion(signal?: AbortSignal): Promise<VersionInfo> {
  // A relative URL: in development Vite forwards /api/* to the Express server.
  const response = await fetch('/api/version', { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return (await response.json()) as VersionInfo;
}

// Without a search term the default movie list is requested. With one, the browser
// asks the backend for movies whose title matches it.
export async function fetchMovies(search?: string, signal?: AbortSignal): Promise<Movie[]> {
  const url = search ? `/api/movies?search=${encodeURIComponent(search)}` : '/api/movies';
  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as MovieListResponse;
  return data.movies;
}

export async function fetchMovieDetails(id: number, signal?: AbortSignal): Promise<Movie> {
  const response = await fetch(`/api/movies/${id}`, { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as MovieDetailsResponse;
  return data.movie;
}
