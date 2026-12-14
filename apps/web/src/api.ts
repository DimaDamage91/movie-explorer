// Functions that call the backend live here. Add new API calls next to this one.

export type MediaType = 'movie' | 'tv';
export type CatalogCategory = 'movies' | 'animation' | 'series';

export interface VersionInfo {
  name: string;
  version: string;
}

export interface MovieVideo {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
  publishedAt?: string | null;
}

export interface Movie {
  id: number;
  // TV entries carry this so details and local lists do not collide with a
  // movie that has the same numeric ID. Movies omit it for compatibility.
  mediaType?: MediaType;
  title: string;
  releaseYear: number | null;
  posterUrl: string | null;
  // Optional for compatibility with Watchlist/Watched snapshots saved before
  // TMDB support was added. Newer responses include these fields when available.
  backdropUrl?: string | null;
  overview: string;
  rating: number | null;
  // Optional for the same reason: used for sorting when available.
  popularity?: number;
  releaseDate?: string | null;
  // Readable production country names from TMDB.
  productionCountries?: string[];
  // YouTube trailers and teasers, only returned by the movie details endpoint.
  videos?: MovieVideo[];
  genres?: string[];
  runtime?: number | null;
  director?: string | null;
  cast?: string[];
}

export interface MoviePage {
  movies: Movie[];
  page: number;
  totalPages: number;
}

interface MovieListResponse {
  movies: Movie[];
  page?: number;
  totalPages?: number;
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

// Without a search term the default (popular) movie page is requested. With one,
// the browser asks the backend for movies whose title matches it.
export async function fetchMovies(
  search?: string,
  page = 1,
  signal?: AbortSignal,
  category: CatalogCategory = 'movies',
): Promise<MoviePage> {
  const params: string[] = [];
  if (search) params.push(`search=${encodeURIComponent(search)}`);
  if (page > 1) params.push(`page=${page}`);
  if (category !== 'movies') params.push(`category=${category}`);

  const url = params.length > 0 ? `/api/movies?${params.join('&')}` : '/api/movies';
  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as MovieListResponse;
  return {
    movies: data.movies,
    page: data.page ?? 1,
    totalPages: data.totalPages ?? 1,
  };
}

export async function fetchMovieDetails(
  id: number,
  signal?: AbortSignal,
  mediaType: MediaType = 'movie',
): Promise<Movie> {
  const path = mediaType === 'tv' ? `/api/tv/${id}` : `/api/movies/${id}`;
  const response = await fetch(path, { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as MovieDetailsResponse;
  return data.movie;
}

// Every production country TMDB knows about, as readable names. The backend
// caches the list, so the country filter is not limited to the current page.
export async function fetchProductionCountries(signal?: AbortSignal): Promise<string[]> {
  const response = await fetch('/api/movies/countries', { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as { countries?: unknown };
  if (!Array.isArray(data.countries)) return [];

  return data.countries.filter(
    (country): country is string => typeof country === 'string' && country.trim() !== '',
  );
}

// Release years that occur in the catalog, newest first. The backend derives
// them from TMDB and caches them, so the year filter is not limited to one page.
export async function fetchReleaseYears(signal?: AbortSignal): Promise<number[]> {
  const response = await fetch('/api/movies/years', { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as { years?: unknown };
  if (!Array.isArray(data.years)) return [];

  return data.years.filter(
    (year): year is number => typeof year === 'number' && Number.isInteger(year),
  );
}
