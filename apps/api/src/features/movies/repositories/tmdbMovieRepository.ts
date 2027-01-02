import {
  MAX_FILTER_YEAR,
  MAX_MOVIE_PAGE,
  MIN_FILTER_YEAR,
} from '../../../config/constants.ts';
import { isRecord } from '../../../shared/utils.ts';
import type {
  CatalogCategory,
  CatalogFilters,
  CountryOption,
  GenreOption,
  MediaType,
  Movie,
  MoviePage,
  MovieVideo,
} from '../types.ts';
import type { MovieRepository } from './movieRepository.ts';

const DEFAULT_BASE_URL = 'https://api.themoviedb.org/3';
const DEFAULT_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const DEFAULT_LANGUAGE = 'en-US';
const DEFAULT_TIMEOUT_MS = 10_000;
const POSTER_SIZE = 'w500';
const BACKDROP_SIZE = 'w1280';
const MAX_CAST_MEMBERS = 5;
// TMDB lists do not include genre names or runtime. Genre names come from one
// cached genre list, runtime from per-movie details that are cached as well.
const GENRE_LIST_TTL_MS = 24 * 60 * 60 * 1000;
const MOVIE_DETAILS_TTL_MS = 60 * 60 * 1000;
const MAX_DETAILS_CONCURRENCY = 6;
// TMDB's configuration endpoint lists every country its data can reference.
const COUNTRY_LIST_TTL_MS = 24 * 60 * 60 * 1000;
// TMDB's Animation genre id, used with /discover so the Animation section is
// not limited to animated movies that happen to appear in /movie/popular.
const ANIMATION_GENRE_ID = 16;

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
// { iso_3166_1, english_name, native_name } records. Keep the code so the
// frontend can send Discover's with_origin_country parameter without guessing.
function mapCountryOptions(payload: unknown): CountryOption[] {
  if (!Array.isArray(payload)) return [];

  const countries = new Map<string, CountryOption>();
  for (const entry of payload) {
    if (!isRecord(entry)) continue;

    const code = asNonEmptyString(entry.iso_3166_1)?.toUpperCase() ?? null;
    const name =
      asNonEmptyString(entry.english_name) ??
      asNonEmptyString(entry.name) ??
      code;
    if (code === null || name === null || !/^[A-Z]{2}$/.test(code)) continue;

    countries.set(code, { code, name });
  }

  return [...countries.values()].sort((left, right) => left.name.localeCompare(right.name));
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
  // TV details use created_by for the people who created the series; keep it
  // as a director fallback so the details view is useful for both media types.
  if (Array.isArray(value.created_by)) {
    for (const entry of value.created_by) {
      if (!isRecord(entry)) continue;
      const name = asNonEmptyString(entry.name);
      if (name !== null && !directorNames.includes(name)) directorNames.push(name);
    }
  }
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
  mediaType: MediaType = 'movie',
  fallbackId?: number,
  genreNames?: Map<number, string>,
): Movie | null {
  if (!isRecord(item)) return null;

  const id = asPositiveInteger(item.id) ?? fallbackId ?? null;
  // TV endpoints use name/original_name. Prefer them for TV results so a mixed
  // payload cannot show a movie title inside the Series catalog.
  const title =
    mediaType === 'tv'
      ? asNonEmptyString(item.name) ??
        asNonEmptyString(item.original_name) ??
        asNonEmptyString(item.title) ??
        asNonEmptyString(item.original_title)
      : asNonEmptyString(item.title) ??
        asNonEmptyString(item.name) ??
        asNonEmptyString(item.original_title) ??
        asNonEmptyString(item.original_name);

  if (id === null || title === null) return null;

  // TV shows use first_air_date and episode_run_time instead of release_date
  // and runtime. Mapping both into the existing Movie shape keeps one UI.
  const releaseDateValue = [item.release_date, item.first_air_date].find(
    (value) => asNonEmptyString(value) !== null,
  );
  const runtimeValue =
    parseRuntime(item.runtime) ??
    (Array.isArray(item.episode_run_time) ? parseRuntime(item.episode_run_time[0]) : null);

  const movie: Movie = {
    id,
    title,
    releaseYear: parseReleaseYear(releaseDateValue),
    posterUrl: imageUrl(imageBaseUrl, POSTER_SIZE, item.poster_path),
    backdropUrl: imageUrl(imageBaseUrl, BACKDROP_SIZE, item.backdrop_path),
    overview: asNonEmptyString(item.overview) ?? '',
    rating: parseRating(item.vote_average),
  };

  if (mediaType === 'tv') movie.mediaType = 'tv';

  const releaseDate = parseReleaseDate(releaseDateValue);
  if (releaseDate !== null) movie.releaseDate = releaseDate;

  const popularity = parsePopularity(item.popularity);
  if (popularity !== null) movie.popularity = popularity;

  // TMDB only returns production countries on the details endpoint.
  const productionCountries = mapProductionCountries(item.production_countries);
  if (productionCountries !== undefined) movie.productionCountries = productionCountries;

  const genres = mapGenres(item.genres) ?? mapGenreIds(item.genre_ids, genreNames ?? new Map());
  if (genres !== undefined) movie.genres = genres;

  if (runtimeValue !== null) movie.runtime = runtimeValue;

  return movie;
}

// TMDB TV responses identify shows by name/original_name. Reject explicitly
// tagged movies and movie-shaped rows here so a mixed upstream payload can
// never leak a movie into the Series catalog.
function isTvListResult(item: unknown): boolean {
  if (!isRecord(item) || item.media_type === 'movie') return false;
  return asNonEmptyString(item.name) !== null || asNonEmptyString(item.original_name) !== null;
}

function mapMoviePage(
  payload: unknown,
  imageBaseUrl: string,
  mediaType: MediaType = 'movie',
  genreNames?: Map<number, string>,
): MoviePage {
  if (!isRecord(payload) || !Array.isArray(payload.results)) {
    throw new TmdbApiError('TMDB returned an unexpected response.');
  }

  const results = mediaType === 'tv' ? payload.results.filter(isTvListResult) : payload.results;
  const movies = results
    .map((entry) => mapMovie(entry, imageBaseUrl, mediaType, undefined, genreNames))
    .filter((movie): movie is Movie => movie !== null);

  const page = asPositiveInteger(payload.page) ?? 1;
  const totalPages = asNonNegativeInteger(payload.total_pages) ?? page;

  return { movies, page, totalPages };
}

function mapMovieDetails(
  item: unknown,
  imageBaseUrl: string,
  fallbackId: number,
  mediaType: MediaType = 'movie',
): Movie {
  const movie = mapMovie(item, imageBaseUrl, mediaType, fallbackId);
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
  return Math.min(page, MAX_MOVIE_PAGE);
}

function mediaTypeForCategory(category: CatalogCategory): MediaType {
  return category === 'series' ? 'tv' : 'movie';
}

function hasCatalogFilters(filters: CatalogFilters): boolean {
  return Object.values(filters).some((value) => value !== undefined);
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
  // Genre lists and cached details are keyed by media type: movie and TV IDs
  // overlap, and TMDB has a separate genre list for each catalog.
  private readonly genreNames = new Map<MediaType, Map<number, string>>();
  private readonly genreNamesExpiresAt = new Map<MediaType, number>();
  private readonly pendingGenreNames = new Map<MediaType, Promise<Map<number, string>>>();
  private readonly movieCache = new Map<
    string,
    { movie: Movie | null; expiresAt: number; hasCredits: boolean }
  >();
  private readonly pendingMovies = new Map<string, Promise<Movie | null>>();
  // Videos are only loaded for the details view, never for every list card.
  private readonly videoCache = new Map<
    string,
    { videos: MovieVideo[] | undefined; expiresAt: number }
  >();
  private readonly pendingVideos = new Map<string, Promise<MovieVideo[] | undefined>>();
  private countryOptions: CountryOption[] | null = null;
  private countryOptionsExpiresAt = 0;
  private pendingCountryOptions: Promise<CountryOption[]> | null = null;

  constructor(options: TmdbMovieRepositoryOptions = {}) {
    this.apiKey = options.apiKey;
    this.accessToken = options.accessToken;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.imageBaseUrl = (options.imageBaseUrl ?? DEFAULT_IMAGE_BASE_URL).replace(/\/+$/, '');
    this.language = options.language ?? DEFAULT_LANGUAGE;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchFn = options.fetch ?? globalThis.fetch;
  }

  // One Discover request covers genre, year, country, rating and text filters
  // for the whole TMDB catalog, with TMDB providing the pagination metadata.
  private discoverParams(
    category: CatalogCategory,
    filters: CatalogFilters,
    page: number,
    query?: string,
  ): Record<string, string> {
    const mediaType = mediaTypeForCategory(category);
    const params: Record<string, string> = {
      page: String(normalizePage(page)),
      sort_by: 'popularity.desc',
      include_adult: 'false',
    };

    const genreIds = new Set<number>();
    if (category === 'animation') genreIds.add(ANIMATION_GENRE_ID);
    if (filters.genreId !== undefined) genreIds.add(filters.genreId);
    if (genreIds.size > 0) params.with_genres = [...genreIds].join(',');

    const releaseDateField = mediaType === 'tv' ? 'first_air_date' : 'primary_release_date';
    if (filters.yearFrom !== undefined) {
      params[`${releaseDateField}.gte`] = `${filters.yearFrom}-01-01`;
    }
    if (filters.yearTo !== undefined) {
      params[`${releaseDateField}.lte`] = `${filters.yearTo}-12-31`;
    }
    if (filters.country !== undefined) params.with_origin_country = filters.country;
    if (filters.minRating !== undefined && filters.minRating > 0) {
      params['vote_average.gte'] = String(filters.minRating);
    }
    if (filters.maxRating !== undefined && filters.maxRating < 10) {
      params['vote_average.lte'] = String(filters.maxRating);
    }
    if (query !== undefined) params.with_text_query = query;

    return params;
  }

  async listMovies(
    page = 1,
    category: CatalogCategory = 'movies',
    filters: CatalogFilters = {},
  ): Promise<MoviePage> {
    const mediaType = mediaTypeForCategory(category);
    const params = this.discoverParams(category, filters, page);
    const payload = await this.request(`discover/${mediaType}`, params);

    const genreNames = await this.loadGenreNames(mediaType);
    return this.enrichPage(mapMoviePage(payload, this.imageBaseUrl, mediaType, genreNames), mediaType);
  }

  async searchMovies(
    query: string,
    page = 1,
    category: CatalogCategory = 'movies',
    filters: CatalogFilters = {},
  ): Promise<MoviePage> {
    const trimmedQuery = query.trim();
    if (trimmedQuery === '') return { movies: [], page: 1, totalPages: 0 };

    const mediaType = mediaTypeForCategory(category);
    const genreNames = await this.loadGenreNames(mediaType);

    // A plain title search keeps TMDB's relevance ranking. Discover is used as
    // soon as any filter is active. Animation is itself a genre filter, so its
    // search always goes through Discover instead of post-filtering one search
    // page in memory.
    if (!hasCatalogFilters(filters) && category !== 'animation') {
      const payload = await this.request(`search/${mediaType}`, {
        query: trimmedQuery,
        page: String(normalizePage(page)),
        include_adult: 'false',
      });
      return this.enrichPage(
        mapMoviePage(payload, this.imageBaseUrl, mediaType, genreNames),
        mediaType,
      );
    }

    const payload = await this.request(
      `discover/${mediaType}`,
      this.discoverParams(category, filters, page, trimmedQuery),
    );
    return this.enrichPage(mapMoviePage(payload, this.imageBaseUrl, mediaType, genreNames), mediaType);
  }

  async getMovieById(id: number, mediaType: MediaType = 'movie'): Promise<Movie | null> {
    if (!Number.isInteger(id) || id < 1) return null;

    const movie = await this.loadMovieDetails(id, mediaType);
    if (movie === null) return null;

    // Trailer information is only needed when one movie is opened, so it is
    // requested separately and never for every card in the catalog.
    const videos = await this.loadMovieVideos(id, mediaType);
    return videos === undefined ? movie : { ...movie, videos };
  }

  async listGenres(category: CatalogCategory): Promise<GenreOption[]> {
    const mediaType = mediaTypeForCategory(category);
    const names = await this.loadGenreNames(mediaType, true);
    return [...names.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async listReleaseYears(category: CatalogCategory = 'movies'): Promise<number[]> {
    // The range is the same for every catalog; keeping the parameter satisfies
    // the repository contract without pretending it changes the result.
    void category;

    // The range is generated, not sampled from pages, so it stays available
    // when a search or filter combination returns no results.
    const years: number[] = [];
    for (let year = MAX_FILTER_YEAR; year >= MIN_FILTER_YEAR; year -= 1) years.push(year);
    return years;
  }

  async listCountries(): Promise<CountryOption[]> {
    const now = Date.now();
    if (this.countryOptions !== null && now < this.countryOptionsExpiresAt) {
      return this.countryOptions;
    }
    if (this.pendingCountryOptions !== null) return this.pendingCountryOptions;

    const pending = this.request('configuration/countries', {})
      .then((payload) => {
        const countries = mapCountryOptions(payload);
        this.countryOptions = countries;
        this.countryOptionsExpiresAt = Date.now() + COUNTRY_LIST_TTL_MS;
        return countries;
      })
      .finally(() => {
        this.pendingCountryOptions = null;
      });

    this.pendingCountryOptions = pending;
    return pending;
  }

  // TMDB list responses have genre ids and no runtime. Each movie's runtime is
  // looked up once (cached) so every card can show genres and runtime.
  // Enrichment uses the lightweight details payload (no credits/videos) because
  // catalog cards never show director/cast; this keeps response data identical
  // while reducing TMDB payload size and work per list request.
  private async enrichPage(page: MoviePage, mediaType: MediaType = 'movie'): Promise<MoviePage> {
    if (page.movies.length === 0) return page;

    const movies = await mapWithConcurrency(
      page.movies,
      MAX_DETAILS_CONCURRENCY,
      async (movie) => {
        if (movie.runtime !== undefined) return movie;

        try {
          const details = await this.loadMovieDetails(movie.id, mediaType, false);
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

  private async loadGenreNames(
    mediaType: MediaType = 'movie',
    failOnError = false,
  ): Promise<Map<number, string>> {
    const now = Date.now();
    const cached = this.genreNames.get(mediaType);
    if (cached !== undefined && now < (this.genreNamesExpiresAt.get(mediaType) ?? 0)) return cached;

    const pending = this.pendingGenreNames.get(mediaType);
    if (pending !== undefined) return pending;

    const request = this.request(`genre/${mediaType}/list`, {})
      .then((payload) => {
        const genres = mapGenreList(payload);
        this.genreNames.set(mediaType, genres);
        this.genreNamesExpiresAt.set(mediaType, Date.now() + GENRE_LIST_TTL_MS);
        return genres;
      })
      // Genre names are a nice-to-have for lists, but the metadata endpoint
      // must report an upstream failure instead of pretending it has no genres.
      .catch((error: unknown) => {
        if (failOnError) {
          if (error instanceof Error) throw error;
          throw new TmdbApiError('Could not load TMDB genres.');
        }
        return new Map<number, string>();
      })
      .finally(() => {
        this.pendingGenreNames.delete(mediaType);
      });

    this.pendingGenreNames.set(mediaType, request);
    return request;
  }

  private loadMovieDetails(
    id: number,
    mediaType: MediaType = 'movie',
    includeCredits = true,
  ): Promise<Movie | null> {
    const key = `${mediaType}:${id}`;
    const cached = this.movieCache.get(key);
    // A credits-less entry is enough for catalog enrichment, but the details
    // page must not reuse it because director/cast would be missing.
    if (cached !== undefined && Date.now() < cached.expiresAt) {
      if (!includeCredits || cached.hasCredits || cached.movie === null) {
        return Promise.resolve(cached.movie);
      }
    }

    const pendingKey = `${key}:${includeCredits ? 'full' : 'basic'}`;
    const pending = this.pendingMovies.get(pendingKey);
    if (pending !== undefined) return pending;

    const params: Record<string, string> = includeCredits ? { append_to_response: 'credits' } : {};
    const request = this.request(`${mediaType}/${id}`, params, true)
      .then((payload) => {
        if (payload === null) {
          // Remember missing entries so unknown ids do not keep being requested.
          this.movieCache.set(key, { movie: null, expiresAt: Date.now() + MOVIE_DETAILS_TTL_MS, hasCredits: true });
          return null;
        }

        const movie = mapMovieDetails(payload, this.imageBaseUrl, id, mediaType);
        this.movieCache.set(key, {
          movie,
          expiresAt: Date.now() + MOVIE_DETAILS_TTL_MS,
          hasCredits: includeCredits,
        });
        return movie;
      })
      .finally(() => {
        this.pendingMovies.delete(pendingKey);
      });

    this.pendingMovies.set(pendingKey, request);
    return request;
  }

  private loadMovieVideos(
    id: number,
    mediaType: MediaType = 'movie',
  ): Promise<MovieVideo[] | undefined> {
    const key = `${mediaType}:${id}`;
    const cached = this.videoCache.get(key);
    if (cached !== undefined && Date.now() < cached.expiresAt) {
      return Promise.resolve(cached.videos);
    }

    const pending = this.pendingVideos.get(key);
    if (pending !== undefined) return pending;

    const request = this.request(`${mediaType}/${id}/videos`, {})
      .then((payload) => mapVideos(payload))
      // Trailers are optional; a failure must not break the details page.
      .catch(() => undefined)
      .then((videos) => {
        this.videoCache.set(key, {
          videos,
          expiresAt: Date.now() + MOVIE_DETAILS_TTL_MS,
        });
        return videos;
      })
      .finally(() => {
        this.pendingVideos.delete(key);
      });

    this.pendingVideos.set(key, request);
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
      const data: unknown = await response.json();
      return data;
    } catch {
      throw new TmdbApiError('TMDB returned an invalid response.');
    }
  }
}
