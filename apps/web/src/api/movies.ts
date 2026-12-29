import { fetchJson } from './client.ts';
import type {
  CatalogCategory,
  CatalogQuery,
  CountriesResponse,
  GenresResponse,
  MediaType,
  Movie,
  MovieDetailsResponse,
  MovieListResponse,
  MoviePage,
  VersionResponse,
  YearsResponse,
} from '../types/movie.ts';

export async function fetchVersion(signal?: AbortSignal): Promise<VersionResponse> {
  // A relative URL: in development Vite forwards /api/* to the Express server.
  return fetchJson<VersionResponse>('/api/version', signal);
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
  const data = await fetchJson<MovieListResponse>(url, signal);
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
  const data = await fetchJson<MovieDetailsResponse>(path, signal);
  return data.movie;
}

// Genres come directly from TMDB's movie/TV genre list for the selected
// content type, never from the movies on the current page.
export async function fetchGenres(
  category: CatalogCategory = 'movies',
  signal?: AbortSignal,
) {
  const query = category === 'movies' ? '' : `?category=${category}`;
  const data = await fetchJson<GenresResponse>(`/api/movies/genres${query}`, signal);
  return data.genres;
}

// Every country TMDB knows about, with the ISO code Discover expects. The
// backend caches the configuration response, so the list is page-independent.
export async function fetchCountries(signal?: AbortSignal) {
  const data = await fetchJson<CountriesResponse>('/api/movies/countries', signal);
  return data.countries;
}

// The full supported release-year range. It is metadata, not a sample of the
// loaded catalog, so it stays available when results are empty.
export async function fetchReleaseYears(
  category: CatalogCategory = 'movies',
  signal?: AbortSignal,
) {
  const query = category === 'movies' ? '' : `?category=${category}`;
  const data = await fetchJson<YearsResponse>(`/api/movies/years${query}`, signal);
  return data.years;
}
