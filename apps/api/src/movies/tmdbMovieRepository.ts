import type { Movie, MoviePage, MovieVideo } from './types.ts';
import type { MovieRepository } from './movieRepository.ts';

const DEFAULT_BASE_URL = 'https://api.themoviedb.org/3';
const DEFAULT_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const DEFAULT_LANGUAGE = 'en-US';
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TMDB_PAGE = 500;
const POSTER_SIZE = 'w500';
const BACKDROP_SIZE = 'w1280';
const MAX_CAST_MEMBERS = 5;
// TMDB lists do not include genre names or runtime. Genre names come from one
// cached genre list, runtime from per-movie details that are cached as well.
const GENRE_LIST_TTL_MS = 24 * 60 * 60 * 1000;
const MOVIE_DETAILS_TTL_MS = 60 * 60 * 1000;
const MAX_DETAILS_CONCURRENCY = 6;
// TMDB has no "release years" endpoint, so the year filter is built from the
// first pages of the popular catalog. The result is cached for a day.
const RELEASE_YEAR_PAGES = 5;
const RELEASE_YEARS_TTL_MS = 24 * 60 * 60 * 1000;
// TMDB's configuration endpoint lists every country its data can reference.
const COUNTRY_LIST_TTL_MS = 24 * 60 * 60 * 1000;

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

function parseReleaseDate(value: unknown): string | null {
  const text = asNonEmptyString(value);
  if (text === null) return null;

  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  return match ? match[1] : null;
}

function parsePopularity(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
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

// List responses only carry genre ids; the names come from TMDB's genre list.
function mapGenreList(payload: unknown): Map<number, string> {
  const genres = new Map<number, string>();
  if (!isRecord(payload) || !Array.isArray(payload.genres)) return genres;

  for (const entry of payload.genres) {
    if (!isRecord(entry)) continue;

    const id = asPositiveInteger(entry.id);
    const name = asNonEmptyString(entry.name);
    if (id !== null && name !== null) genres.set(id, name);
  }

  return genres;
}

function mapGenreIds(value: unknown, genreNames: Map<number, string>): string[] | undefined {
  if (!Array.isArray(value) || genreNames.size === 0) return undefined;

  const names = value
    .map((id) => (typeof id === 'number' ? genreNames.get(id) : undefined))
    .filter((name): name is string => name !== undefined);

  return names.length > 0 ? names : undefined;
}

// TMDB's /configuration/countries response is an array of
// { iso_3166_1, english_name, native_name } records.
function mapCountryList(payload: unknown): string[] {
  if (!Array.isArray(payload)) return [];

  const names = new Set<string>();
  for (const entry of payload) {
    if (!isRecord(entry)) continue;

    const name =
      asNonEmptyString(entry.english_name) ??
      asNonEmptyString(entry.name) ??
      asNonEmptyString(entry.iso_3166_1);
    if (name !== null) names.add(name);
  }

  return [...names].sort((left, right) => left.localeCompare(right));
}

// TMDB returns production countries as { iso_3166_1, name }. The readable name
// is used by the UI, with the ISO code as a last-resort fallback.
function mapProductionCountries(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const names: string[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;

    const name =
      asNonEmptyString(entry.name) ?? asNonEmptyString(entry.iso_3166_1);
    if (name !== null && !names.includes(name)) names.push(name);
  }

  return names.length > 0 ? names : undefined;
}

function mapVideos(value: unknown): MovieVideo[] | undefined {
  if (!isRecord(value) || !Array.isArray(value.results)) return undefined;

  const videos: MovieVideo[] = [];
  for (const entry of value.results) {
    if (!isRecord(entry)) continue;

    const key = asNonEmptyString(entry.key);
    const site = asNonEmptyString(entry.site);
    const type = asNonEmptyString(entry.type);
    if (key === null || site === null || type === null) continue;

    videos.push({
      id: asNonEmptyString(entry.id) ?? key,
      key,
      name: asNonEmptyString(entry.name) ?? 'Trailer',
      site,
      type,
      official: entry.official === true,
      publishedAt: asNonEmptyString(entry.published_at),
    });
  }

  return videos.length > 0 ? videos : undefined;
}

interface MovieCredits {
  director: string | null;
  cast: string[];
}

function mapCredits(value: unknown): MovieCredits | undefined {
  if (!isRecord(value)) return undefined;

  const directorNames: string[] = [];
  if (Array.isArray(value.crew)) {
    for (const entry of value.crew) {
      if (!isRecord(entry) || asNonEmptyString(entry.job) !== 'Director') continue;

      const name = asNonEmptyString(entry.name);
      if (name !== null && !directorNames.includes(name)) directorNames.push(name);
    }
  }

  const castMembers: { name: string; order: number; index: number }[] = [];
  if (Array.isArray(value.cast)) {
    value.cast.forEach((entry, index) => {
      if (!isRecord(entry)) return;

      const name = asNonEmptyString(entry.name);
      if (name === null) return;

      const order =
        typeof entry.order === 'number' && Number.isFinite(entry.order) ? entry.order : index;
      castMembers.push({ name, order, index });
    });
  }

  castMembers.sort((left, right) => left.order - right.order || left.index - right.index);

  return {
    director: directorNames.length > 0 ? directorNames.join(', ') : null,
    cast: castMembers.slice(0, MAX_CAST_MEMBERS).map((member) => member.name),
  };
}

function mapMovie(
  item: unknown,
  imageBaseUrl: string,
  fallbackId?: number,
  genreNames?: Map<number, string>,
): Movie | null {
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

  const releaseDate = parseReleaseDate(item.release_date);
  if (releaseDate !== null) movie.releaseDate = releaseDate;

  const popularity = parsePopularity(item.popularity);
  if (popularity !== null) movie.popularity = popularity;

  // TMDB only returns production countries on the details endpoint.
  const productionCountries = mapProductionCountries(item.production_countries);
  if (productionCountries !== undefined) movie.productionCountries = productionCountries;

  const genres = mapGenres(item.genres) ?? mapGenreIds(item.genre_ids, genreNames ?? new Map());
  if (genres !== undefined) movie.genres = genres;

  const runtime = parseRuntime(item.runtime);
  if (runtime !== null) movie.runtime = runtime;

  return movie;
}

function mapMoviePage(
  payload: unknown,
  imageBaseUrl: string,
  genreNames?: Map<number, string>,
): MoviePage {
  if (!isRecord(payload) || !Array.isArray(payload.results)) {
    throw new TmdbApiError('TMDB returned an unexpected response.');
  }

  const movies = payload.results
    .map((entry) => mapMovie(entry, imageBaseUrl, undefined, genreNames))
    .filter((movie): movie is Movie => movie !== null);

  const page = asPositiveInteger(payload.page) ?? 1;
  const totalPages = asNonNegativeInteger(payload.total_pages) ?? page;

  return { movies, page, totalPages };
}

function mapMovieDetails(item: unknown, imageBaseUrl: string, fallbackId: number): Movie {
  const movie = mapMovie(item, imageBaseUrl, fallbackId);
  if (movie === null) {
    throw new TmdbApiError('TMDB returned an unexpected response.');
  }

  const credits = mapCredits(isRecord(item) ? item.credits : undefined);
  if (credits !== undefined) {
    movie.director = credits.director;
    movie.cast = credits.cast;
  }

  return movie;
}

// Runs the mapper for every item while keeping the number of parallel TMDB
// requests small enough to stay well inside the provider's rate limits.
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      const item = items[index];
      if (item === undefined) return;
      results[index] = await mapper(item);
    }
  });

  await Promise.all(workers);
  return results;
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

  // Genre names and movie details are cached so that pagination, repeated
  // searches and the details page reuse data instead of calling TMDB again.
  private genreNames: Map<number, string> | null = null;
  private genreNamesExpiresAt = 0;
  private pendingGenreNames: Promise<Map<number, string>> | null = null;
  private readonly movieCache = new Map<number, { movie: Movie | null; expiresAt: number }>();
  private readonly pendingMovies = new Map<number, Promise<Movie | null>>();
  // Videos are only loaded for the details view, never for every list card.
  private readonly videoCache = new Map<
    number,
    { videos: MovieVideo[] | undefined; expiresAt: number }
  >();
  private readonly pendingVideos = new Map<number, Promise<MovieVideo[] | undefined>>();
  private releaseYears: number[] | null = null;
  private releaseYearsExpiresAt = 0;
  private pendingReleaseYears: Promise<number[]> | null = null;
  private productionCountries: string[] | null = null;
  private productionCountriesExpiresAt = 0;
  private pendingProductionCountries: Promise<string[]> | null = null;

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

    const genreNames = await this.loadGenreNames();
    return this.enrichPage(mapMoviePage(payload, this.imageBaseUrl, genreNames));
  }

  async searchMovies(query: string, page = 1): Promise<MoviePage> {
    const trimmedQuery = query.trim();
    if (trimmedQuery === '') return { movies: [], page: 1, totalPages: 0 };

    const payload = await this.request('search/movie', {
      query: trimmedQuery,
      page: String(normalizePage(page)),
      include_adult: 'false',
    });

    const genreNames = await this.loadGenreNames();
    return this.enrichPage(mapMoviePage(payload, this.imageBaseUrl, genreNames));
  }

  async getMovieById(id: number): Promise<Movie | null> {
    if (!Number.isInteger(id) || id < 1) return null;

    const movie = await this.loadMovieDetails(id);
    if (movie === null) return null;

    // Trailer information is only needed when one movie is opened, so it is
    // requested separately and never for every card in the catalog.
    const videos = await this.loadMovieVideos(id);
    return videos === undefined ? movie : { ...movie, videos };
  }

  async listReleaseYears(): Promise<number[]> {
    const now = Date.now();
    if (this.releaseYears !== null && now < this.releaseYearsExpiresAt) {
      return this.releaseYears;
    }
    if (this.pendingReleaseYears !== null) return this.pendingReleaseYears;

    // TMDB has no endpoint that lists release years. A small sample of the
    // popular catalog provides the actual years for the filter; it is cached.
    const pending = Promise.all(
      Array.from({ length: RELEASE_YEAR_PAGES }, (_, index) =>
        this.request('movie/popular', { page: String(index + 1) }),
      ),
    )
      .then((payloads) => {
        const years = new Set<number>();

        for (const payload of payloads) {
          if (!isRecord(payload) || !Array.isArray(payload.results)) continue;

          for (const item of payload.results) {
            if (!isRecord(item)) continue;
            const year = parseReleaseYear(item.release_date);
            if (year !== null) years.add(year);
          }
        }

        const sorted = [...years].sort((left, right) => right - left);
        this.releaseYears = sorted;
        this.releaseYearsExpiresAt = Date.now() + RELEASE_YEARS_TTL_MS;
        return sorted;
      })
      .finally(() => {
        this.pendingReleaseYears = null;
      });

    this.pendingReleaseYears = pending;
    return pending;
  }

  async listProductionCountries(): Promise<string[]> {
    const now = Date.now();
    if (this.productionCountries !== null && now < this.productionCountriesExpiresAt) {
      return this.productionCountries;
    }
    if (this.pendingProductionCountries !== null) return this.pendingProductionCountries;

    const pending = this.request('configuration/countries', {})
      .then((payload) => {
        const countries = mapCountryList(payload);
        this.productionCountries = countries;
        this.productionCountriesExpiresAt = Date.now() + COUNTRY_LIST_TTL_MS;
        return countries;
      })
      .finally(() => {
        this.pendingProductionCountries = null;
      });

    this.pendingProductionCountries = pending;
    return pending;
  }

  // TMDB list responses have genre ids and no runtime. Each movie's runtime is
  // looked up once (cached) so every card can show genres and runtime.
  private async enrichPage(page: MoviePage): Promise<MoviePage> {
    if (page.movies.length === 0) return page;

    const movies = await mapWithConcurrency(
      page.movies,
      MAX_DETAILS_CONCURRENCY,
      async (movie) => {
        if (movie.runtime !== undefined) return movie;

        try {
          const details = await this.loadMovieDetails(movie.id);
          if (details === null) return movie;

          return {
            ...movie,
            genres: details.genres ?? movie.genres,
            runtime: details.runtime ?? movie.runtime,
            productionCountries:
              details.productionCountries ?? movie.productionCountries,
          };
        } catch {
          // A single unavailable movie must not break the whole page.
          return movie;
        }
      },
    );

    return { ...page, movies };
  }

  private async loadGenreNames(): Promise<Map<number, string>> {
    const now = Date.now();
    if (this.genreNames !== null && now < this.genreNamesExpiresAt) return this.genreNames;
    if (this.pendingGenreNames !== null) return this.pendingGenreNames;

    const pending = this.request('genre/movie/list', {})
      .then((payload) => {
        const genres = mapGenreList(payload);
        this.genreNames = genres;
        this.genreNamesExpiresAt = Date.now() + GENRE_LIST_TTL_MS;
        return genres;
      })
      // Genre names are a nice-to-have; a failure must not break movie lists.
      .catch(() => new Map<number, string>())
      .finally(() => {
        this.pendingGenreNames = null;
      });

    this.pendingGenreNames = pending;
    return pending;
  }

  private loadMovieDetails(id: number): Promise<Movie | null> {
    const cached = this.movieCache.get(id);
    if (cached !== undefined && Date.now() < cached.expiresAt) {
      return Promise.resolve(cached.movie);
    }

    const pending = this.pendingMovies.get(id);
    if (pending !== undefined) return pending;

    const request = this.request(`movie/${id}`, { append_to_response: 'credits' }, true)
      .then((payload) => {
        if (payload === null) {
          // Remember missing movies so a page with unknown ids does not keep asking.
          this.movieCache.set(id, { movie: null, expiresAt: Date.now() + MOVIE_DETAILS_TTL_MS });
          return null;
        }

        const movie = mapMovieDetails(payload, this.imageBaseUrl, id);
        this.movieCache.set(id, { movie, expiresAt: Date.now() + MOVIE_DETAILS_TTL_MS });
        return movie;
      })
      .finally(() => {
        this.pendingMovies.delete(id);
      });

    this.pendingMovies.set(id, request);
    return request;
  }

  private loadMovieVideos(id: number): Promise<MovieVideo[] | undefined> {
    const cached = this.videoCache.get(id);
    if (cached !== undefined && Date.now() < cached.expiresAt) {
      return Promise.resolve(cached.videos);
    }

    const pending = this.pendingVideos.get(id);
    if (pending !== undefined) return pending;

    const request = this.request(`movie/${id}/videos`, {})
      .then((payload) => mapVideos(payload))
      // Trailers are optional; a failure must not break the details page.
      .catch(() => undefined)
      .then((videos) => {
        this.videoCache.set(id, {
          videos,
          expiresAt: Date.now() + MOVIE_DETAILS_TTL_MS,
        });
        return videos;
      })
      .finally(() => {
        this.pendingVideos.delete(id);
      });

    this.pendingVideos.set(id, request);
    return request;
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
