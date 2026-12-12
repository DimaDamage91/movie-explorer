import type { Movie, MoviePage } from './types.ts';
import type { MovieRepository } from './movieRepository.ts';

const DEFAULT_BASE_URL = 'https://api.themoviedb.org/3';
const DEFAULT_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const DEFAULT_LANGUAGE = 'en-US';
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TMDB_PAGE = 500;
const POSTER_SIZE = 'w500';
const BACKDROP_SIZE = 'w1280';

export type TmdbFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface TmdbMovieRepositoryOptions {
  apiKey?: string;
  accessToken?: string;
  baseUrl?: string;
  imageBaseUrl?: string;
  language?: string;
  timeoutMs?: number;
  fetch?: TmdbFetch;
}

// Missing credentials are a configuration problem, not an upstream outage.
export class TmdbConfigurationError extends Error {
  constructor(
    message = 'TMDB authentication is not configured. Set TMDB_ACCESS_TOKEN or TMDB_API_KEY.',
  ) {
    super(message);
    this.name = 'TmdbConfigurationError';
  }
}

// Any other TMDB failure: network error, HTTP error or an invalid response body.
export class TmdbApiError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'TmdbApiError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function asPositiveInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

function asNonNegativeInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

function parseReleaseYear(value: unknown): number | null {
  const text = asNonEmptyString(value);
  if (text === null) return null;

  const match = /^(\d{4})/.exec(text);
  return match ? Number(match[1]) : null;
}

function parseRating(value: unknown): number | null {
  // TMDB uses 0 for "no rating"; the UI treats that as "Not rated".
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 10) / 10;
}

function parseRuntime(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

function imageUrl(imageBaseUrl: string, size: string, value: unknown): string | null {
  const imagePath = asNonEmptyString(value);
  if (imagePath === null) return null;

  const base = imageBaseUrl.replace(/\/+$/, '');
  const path = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${base}/${size}${path}`;
}

function mapGenres(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const names = value
    .map((entry) => (isRecord(entry) ? asNonEmptyString(entry.name) : null))
    .filter((name): name is string => name !== null);

  return names;
}

function mapMovie(item: unknown, imageBaseUrl: string, fallbackId?: number): Movie | null {
  if (!isRecord(item)) return null;

  const id = asPositiveInteger(item.id) ?? fallbackId ?? null;
  const title = asNonEmptyString(item.title) ?? asNonEmptyString(item.original_title);

  if (id === null || title === null) return null;

  const movie: Movie = {
    id,
    title,
    releaseYear: parseReleaseYear(item.release_date),
    posterUrl: imageUrl(imageBaseUrl, POSTER_SIZE, item.poster_path),
    backdropUrl: imageUrl(imageBaseUrl, BACKDROP_SIZE, item.backdrop_path),
    overview: asNonEmptyString(item.overview) ?? '',
    rating: parseRating(item.vote_average),
  };

  const genres = mapGenres(item.genres);
  if (genres !== undefined) movie.genres = genres;

  const runtime = parseRuntime(item.runtime);
  if (runtime !== null) movie.runtime = runtime;

  return movie;
}

function mapMoviePage(payload: unknown, imageBaseUrl: string): MoviePage {
  if (!isRecord(payload) || !Array.isArray(payload.results)) {
    throw new TmdbApiError('TMDB returned an unexpected response.');
  }

  const movies = payload.results
    .map((entry) => mapMovie(entry, imageBaseUrl))
    .filter((movie): movie is Movie => movie !== null);

  const page = asPositiveInteger(payload.page) ?? 1;
  const totalPages = asNonNegativeInteger(payload.total_pages) ?? page;

  return { movies, page, totalPages };
}

function normalizePage(page: number | undefined): number {
  if (page === undefined || !Number.isInteger(page) || page < 1) return 1;
  return Math.min(page, MAX_TMDB_PAGE);
}

export class TmdbMovieRepository implements MovieRepository {
  private readonly apiKey: string | undefined;
  private readonly accessToken: string | undefined;
  private readonly baseUrl: string;
  private readonly imageBaseUrl: string;
  private readonly language: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: TmdbFetch;

  constructor(options: TmdbMovieRepositoryOptions = {}) {
    this.apiKey = options.apiKey;
    this.accessToken = options.accessToken;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.imageBaseUrl = (options.imageBaseUrl ?? DEFAULT_IMAGE_BASE_URL).replace(/\/+$/, '');
    this.language = options.language ?? DEFAULT_LANGUAGE;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchFn = options.fetch ?? globalThis.fetch;
  }

  async listMovies(page = 1): Promise<MoviePage> {
    const payload = await this.request('movie/popular', {
      page: String(normalizePage(page)),
    });

    return mapMoviePage(payload, this.imageBaseUrl);
  }

  async searchMovies(query: string, page = 1): Promise<MoviePage> {
    const trimmedQuery = query.trim();
    if (trimmedQuery === '') return { movies: [], page: 1, totalPages: 0 };

    const payload = await this.request('search/movie', {
      query: trimmedQuery,
      page: String(normalizePage(page)),
      include_adult: 'false',
    });

    return mapMoviePage(payload, this.imageBaseUrl);
  }

  async getMovieById(id: number): Promise<Movie | null> {
    if (!Number.isInteger(id) || id < 1) return null;

    const payload = await this.request(`movie/${id}`, {}, true);
    if (payload === null) return null;

    const movie = mapMovie(payload, this.imageBaseUrl, id);
    if (movie === null) {
      throw new TmdbApiError('TMDB returned an unexpected response.');
    }

    const genres = mapGenres(isRecord(payload) ? payload.genres : undefined);
    if (genres !== undefined) movie.genres = genres;

    return movie;
  }

  private async request(
    path: string,
    params: Record<string, string>,
    allowNotFound = false,
  ): Promise<unknown> {
    const accessToken = this.accessToken?.trim();
    const apiKey = this.apiKey?.trim();

    if (!accessToken && !apiKey) {
      throw new TmdbConfigurationError();
    }

    const url = new URL(`${this.baseUrl}/${path}`);
    url.searchParams.set('language', this.language);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    const headers = new Headers({ Accept: 'application/json' });
    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    } else if (apiKey) {
      url.searchParams.set('api_key', apiKey);
    }

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        headers,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new TmdbApiError('Could not reach TMDB.', { cause: error });
    }

    if (response.status === 404 && allowNotFound) return null;
    if (!response.ok) {
      // Never include the URL: it may contain the API key.
      throw new TmdbApiError(`TMDB request failed with status ${response.status}.`);
    }

    try {
      return (await response.json()) as unknown;
    } catch {
      throw new TmdbApiError('TMDB returned an invalid response.');
    }
  }
}
