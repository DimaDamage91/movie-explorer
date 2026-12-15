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

export interface GenreOption {
  id: number;
  name: string;
}

export interface CountryOption {
  // ISO 3166-1 alpha-2 code accepted by TMDB's with_origin_country filter.
  code: string;
  name: string;
}

// Filters sent to the backend, which applies them through TMDB Discover.
export interface CatalogFilters {
  genreId?: number;
  yearFrom?: number;
  yearTo?: number;
  country?: string;
  minRating?: number;
  maxRating?: number;
}

export interface CatalogQuery extends CatalogFilters {
  search?: string;
  page?: number;
  category?: CatalogCategory;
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

// The backend owns filtering and pagination: every active filter is applied by
// TMDB Discover before a page is returned to the browser.
export async function fetchMovies(
  query: CatalogQuery = {},
  signal?: AbortSignal,
): Promise<MoviePage> {
  const params: string[] = [];
  if (query.search) params.push(`search=${encodeURIComponent(query.search)}`);
  if (query.category && query.category !== 'movies') params.push(`category=${query.category}`);
  if (query.genreId !== undefined) params.push(`genre=${query.genreId}`);
  if (query.yearFrom !== undefined) params.push(`yearFrom=${query.yearFrom}`);
  if (query.yearTo !== undefined) params.push(`yearTo=${query.yearTo}`);
  if (query.country !== undefined) params.push(`country=${encodeURIComponent(query.country)}`);
  if (query.minRating !== undefined) params.push(`minRating=${query.minRating}`);
  if (query.maxRating !== undefined) params.push(`maxRating=${query.maxRating}`);
  if (query.page !== undefined && query.page > 1) params.push(`page=${query.page}`);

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

// Genres come directly from TMDB's movie/TV genre list for the selected
// content type, never from the movies on the current page.
export async function fetchGenres(
  category: CatalogCategory = 'movies',
  signal?: AbortSignal,
): Promise<GenreOption[]> {
  const query = category === 'movies' ? '' : `?category=${category}`;
  const response = await fetch(`/api/movies/genres${query}`, { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as { genres?: unknown };
  if (!Array.isArray(data.genres)) return [];

  return data.genres.flatMap((genre): GenreOption[] => {
    if (typeof genre !== 'object' || genre === null) return [];
    const candidate = genre as { id?: unknown; name?: unknown };
    if (
      typeof candidate.id !== 'number' ||
      !Number.isInteger(candidate.id) ||
      typeof candidate.name !== 'string' ||
      candidate.name.trim() === ''
    ) {
      return [];
    }
    return [{ id: candidate.id, name: candidate.name }];
  });
}

// Every country TMDB knows about, with the ISO code Discover expects. The
// backend caches the configuration response, so the list is page-independent.
export async function fetchCountries(signal?: AbortSignal): Promise<CountryOption[]> {
  const response = await fetch('/api/movies/countries', { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as { countries?: unknown };
  if (!Array.isArray(data.countries)) return [];

  return data.countries.flatMap((country): CountryOption[] => {
    if (typeof country !== 'object' || country === null) return [];
    const candidate = country as { code?: unknown; name?: unknown };
    if (
      typeof candidate.code !== 'string' ||
      !/^[A-Za-z]{2}$/.test(candidate.code) ||
      typeof candidate.name !== 'string' ||
      candidate.name.trim() === ''
    ) {
      return [];
    }
    return [{ code: candidate.code.toUpperCase(), name: candidate.name }];
  });
}

// The full supported release-year range. It is metadata, not a sample of the
// loaded catalog, so it stays available when results are empty.
export async function fetchReleaseYears(
  category: CatalogCategory = 'movies',
  signal?: AbortSignal,
): Promise<number[]> {
  const query = category === 'movies' ? '' : `?category=${category}`;
  const response = await fetch(`/api/movies/years${query}`, { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = (await response.json()) as { years?: unknown };
  if (!Array.isArray(data.years)) return [];

  return data.years.filter(
    (year): year is number => typeof year === 'number' && Number.isInteger(year),
  );
}
