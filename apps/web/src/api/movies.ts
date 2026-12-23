import { fetchJson } from './client.ts';
import type {
  CatalogCategory,
  CatalogQuery,
  CountryOption,
  GenreOption,
  MediaType,
  Movie,
  MoviePage,
  VersionInfo,
} from '../types/movie.ts';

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
  return fetchJson<VersionInfo>('/api/version', signal);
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
): Promise<GenreOption[]> {
  const query = category === 'movies' ? '' : `?category=${category}`;
  const data = await fetchJson<{ genres?: unknown }>(`/api/movies/genres${query}`, signal);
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
  const data = await fetchJson<{ countries?: unknown }>('/api/movies/countries', signal);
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
  const data = await fetchJson<{ years?: unknown }>(`/api/movies/years${query}`, signal);
  if (!Array.isArray(data.years)) return [];

  return data.years.filter(
    (year): year is number => typeof year === 'number' && Number.isInteger(year),
  );
}
