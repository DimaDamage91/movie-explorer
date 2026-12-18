import type { MediaType, Movie, MovieVideo } from '../movies/types.ts';
import { LibraryValidationError } from './types.ts';
import type {
  HistoryEntry,
  LibraryData,
  WatchlistEntry,
  WatchedEntry,
} from './types.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requirePositiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new LibraryValidationError(`${field} must be a positive integer`);
  }
  return value;
}

function requireText(value: unknown, field: string, limit = 500): string {
  if (typeof value !== 'string' || value.length > limit) {
    throw new LibraryValidationError(`${field} must be text under ${limit} characters`);
  }
  return value;
}

function optionalNullableString(value: unknown, field: string): string | null | undefined {
  if (value === undefined || value === null) return value ?? undefined;
  return requireText(value, field, 1000);
}

function optionalStringArray(value: unknown, field: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 50 || value.some((item) => typeof item !== 'string')) {
    throw new LibraryValidationError(`${field} must be an array of text`);
  }
  return value as string[];
}

function optionalNumber(value: unknown, field: string, minimum: number, maximum: number) {
  if (value === undefined || value === null) return value ?? undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new LibraryValidationError(`${field} must be a number between ${minimum} and ${maximum}`);
  }
  return value;
}

function parseVideos(value: unknown): MovieVideo[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 50) {
    throw new LibraryValidationError('videos must be an array');
  }

  return value.map((item) => {
    if (!isRecord(item)) throw new LibraryValidationError('Invalid video');
    return {
      id: requireText(item.id, 'Video id', 200),
      key: requireText(item.key, 'Video key', 200),
      name: requireText(item.name, 'Video name', 300),
      site: requireText(item.site, 'Video site', 100),
      type: requireText(item.type, 'Video type', 100),
      official: typeof item.official === 'boolean' ? item.official : false,
      publishedAt: optionalNullableString(item.publishedAt, 'Video publishedAt') ?? null,
    };
  });
}

export function parseMediaType(value: unknown): MediaType {
  if (value !== 'movie' && value !== 'tv') {
    throw new LibraryValidationError('Media type must be movie or tv');
  }
  return value;
}

export function parseMovieId(value: unknown): number {
  if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) {
    throw new LibraryValidationError('Movie id must be a positive integer');
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new LibraryValidationError('Movie id must be a positive integer');
  }
  return id;
}

export function parseTimestamp(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new LibraryValidationError(`${field} is required`);
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) throw new LibraryValidationError(`${field} must be a valid date`);
  return new Date(timestamp).toISOString();
}

export function parseMovie(value: unknown): Movie {
  if (!isRecord(value)) throw new LibraryValidationError('Movie details are required');

  const mediaType = value.mediaType === undefined ? undefined : parseMediaType(value.mediaType);
  const releaseYear =
    value.releaseYear === null || value.releaseYear === undefined
      ? null
      : requirePositiveInteger(value.releaseYear, 'Release year');

  const movie: Movie = {
    id: requirePositiveInteger(value.id, 'Movie id'),
    title: requireText(value.title, 'Movie title', 300),
    releaseYear,
    posterUrl: optionalNullableString(value.posterUrl, 'Poster URL') ?? null,
    overview: requireText(value.overview, 'Overview', 5000),
    rating: optionalNumber(value.rating, 'Rating', 0, 10) ?? null,
  };

  if (mediaType !== undefined) movie.mediaType = mediaType;
  const backdropUrl = optionalNullableString(value.backdropUrl, 'Backdrop URL');
  if (backdropUrl !== undefined) movie.backdropUrl = backdropUrl;
  const popularity = optionalNumber(value.popularity, 'Popularity', 0, Number.MAX_SAFE_INTEGER);
  if (popularity !== undefined) movie.popularity = popularity;
  const releaseDate = optionalNullableString(value.releaseDate, 'Release date');
  if (releaseDate !== undefined) movie.releaseDate = releaseDate;
  const productionCountries = optionalStringArray(value.productionCountries, 'Production countries');
  if (productionCountries !== undefined) movie.productionCountries = productionCountries;
  const videos = parseVideos(value.videos);
  if (videos !== undefined) movie.videos = videos;
  const genres = optionalStringArray(value.genres, 'Genres');
  if (genres !== undefined) movie.genres = genres;
  const runtime = optionalNumber(value.runtime, 'Runtime', 0, 1000);
  if (runtime !== undefined) movie.runtime = runtime;
  const director = optionalNullableString(value.director, 'Director');
  if (director !== undefined) movie.director = director;
  const cast = optionalStringArray(value.cast, 'Cast');
  if (cast !== undefined) movie.cast = cast;

  return movie;
}

function asArray(value: unknown, field: string): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 1000) {
    throw new LibraryValidationError(`${field} must be an array`);
  }
  return value;
}

export function parseImportPayload(value: unknown): LibraryData {
  if (!isRecord(value)) throw new LibraryValidationError('Library import data is required');

  const watchlist: WatchlistEntry[] = [];
  for (const item of asArray(value.watchlist, 'Watchlist')) {
    if (!isRecord(item)) throw new LibraryValidationError('Invalid Watchlist entry');
    const movie = parseMovie(item.movie);
    watchlist.push({
      movieId: movie.id,
      addedAt: parseTimestamp(item.addedAt, 'Added at'),
      movie,
    });
  }

  const watched: WatchedEntry[] = [];
  for (const item of asArray(value.watched, 'Watched')) {
    if (!isRecord(item)) throw new LibraryValidationError('Invalid Watched entry');
    const movie = parseMovie(item.movie);
    watched.push({
      movieId: movie.id,
      watchedAt: parseTimestamp(item.watchedAt, 'Watched at'),
      movie,
    });
  }

  const history: HistoryEntry[] = [];
  for (const item of asArray(value.history, 'Movies')) {
    if (!isRecord(item)) throw new LibraryValidationError('Invalid viewing history entry');
    const movie = parseMovie(item.movie);
    history.push({
      movieId: movie.id,
      viewedAt: parseTimestamp(item.viewedAt, 'Viewed at'),
      movie,
    });
  }

  return { watchlist, watched, history };
}
