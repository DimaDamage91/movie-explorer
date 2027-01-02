import { fetchJson } from './client.ts';
import { createRequestCache } from './requestCache.ts';
import type {
  CatalogCategory,
  CatalogQuery,
  CountriesResponse,
  CountryOption,
  GenreOption,
  GenresResponse,
  MediaType,
  Movie,
  MovieDetailsResponse,
  MovieListResponse,
  MoviePage,
  VersionResponse,
  YearsResponse,
} from '../types/movie.ts';

const CATALOG_TTL_MS = 60_000;
const METADATA_TTL_MS = 5 * 60_000;
const DETAILS_TTL_MS = 5 * 60_000;

const catalogCache = createRequestCache<MoviePage>(CATALOG_TTL_MS);
const genreCache = createRequestCache<GenreOption[]>(METADATA_TTL_MS);
const countryCache = createRequestCache<CountryOption[]>(METADATA_TTL_MS);
const yearCache = createRequestCache<number[]>(METADATA_TTL_MS);
const detailsCache = createRequestCache<MovieDetailsResponse>(DETAILS_TTL_MS);

// Clears in-memory responses between isolated test renders.
export function clearMovieApiCache() {
  catalogCache.clear();
  genreCache.clear();
  countryCache.clear();
  yearCache.clear();
  detailsCache.clear();
}

export async function fetchVersion(signal?: AbortSignal): Promise<VersionResponse> {
  // A relative URL: in development Vite forwards /api/* to the Express server.
  return fetchJson<VersionResponse>('/api/version', signal);
}

// The backend owns filtering and pagination: every active filter is applied by
// TMDB Discover before a page is returned to the browser. Identical concurrent
// or repeated requests share one cache entry instead of hitting the API again.
export async function fetchMovies(
  query: CatalogQuery = {},
  signal?: AbortSignal,
  force = false,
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
  const data = await catalogCache.fetch(
    url,
    (cacheSignal) => fetchJson<MovieListResponse>(url, cacheSignal),
    signal,
    force,
  );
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
  force = false,
): Promise<Movie> {
  const path = mediaType === 'tv' ? `/api/tv/${id}` : `/api/movies/${id}`;
  const data = await detailsCache.fetch(
    path,
    (cacheSignal) => fetchJson<MovieDetailsResponse>(path, cacheSignal),
    signal,
    force,
  );
  return data.movie;
}

// Genres come directly from TMDB's movie/TV genre list for the selected
// content type, never from the movies on the current page.
export async function fetchGenres(
  category: CatalogCategory = 'movies',
  signal?: AbortSignal,
): Promise<GenreOption[]> {
  const query = category === 'movies' ? '' : `?category=${category}`;
  const path = `/api/movies/genres${query}`;
  return genreCache.fetch(
    path,
    (cacheSignal) => fetchJson<GenresResponse>(path, cacheSignal).then((data) => data.genres),
    signal,
  );
}

// Every country TMDB knows about, with the ISO code Discover expects. The
// backend caches the configuration response, so the list is page-independent.
export async function fetchCountries(signal?: AbortSignal): Promise<CountryOption[]> {
  const path = '/api/movies/countries';
  return countryCache.fetch(
    path,
    (cacheSignal) => fetchJson<CountriesResponse>(path, cacheSignal).then((data) => data.countries),
    signal,
  );
}

// The full supported release-year range. It is metadata, not a sample of the
// loaded catalog, so it stays available when results are empty.
export async function fetchReleaseYears(
  category: CatalogCategory = 'movies',
  signal?: AbortSignal,
): Promise<number[]> {
  const query = category === 'movies' ? '' : `?category=${category}`;
  const path = `/api/movies/years${query}`;
  return yearCache.fetch(
    path,
    (cacheSignal) => fetchJson<YearsResponse>(path, cacheSignal).then((data) => data.years),
    signal,
  );
}
