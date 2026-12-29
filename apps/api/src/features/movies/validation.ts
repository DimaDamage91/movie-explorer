import {
  CATALOG_CATEGORIES,
  MAX_FILTER_RATING,
  MAX_FILTER_YEAR,
  MAX_MOVIE_PAGE,
  MIN_FILTER_RATING,
  MIN_FILTER_YEAR,
} from '../../config/constants.ts';
import type { CatalogCategory, CatalogFilters, MediaType } from './types.ts';

export class MovieValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MovieValidationError';
  }
}

export function parseMoviePage(value: unknown): number {
  if (value === undefined) return 1;
  if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) {
    throw new MovieValidationError(`Page must be an integer between 1 and ${MAX_MOVIE_PAGE}`);
  }

  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 1 || page > MAX_MOVIE_PAGE) {
    throw new MovieValidationError(`Page must be an integer between 1 and ${MAX_MOVIE_PAGE}`);
  }
  return page;
}

function isCatalogCategory(value: string): value is CatalogCategory {
  return CATALOG_CATEGORIES.some((category) => category === value);
}

export function parseCatalogCategory(value: unknown): CatalogCategory {
  if (value === undefined) return 'movies';
  if (typeof value !== 'string' || !isCatalogCategory(value)) {
    throw new MovieValidationError(`Category must be one of: ${CATALOG_CATEGORIES.join(', ')}`);
  }
  return value;
}

// undefined means the parameter was absent; null means it was present but
// invalid. This lets every filter reject repeated or malformed values.
function parseOptionalInteger(
  value: unknown,
  minimum: number,
  maximum: number,
): number | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) return null;

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) return null;
  return parsed;
}

function parseOptionalRating(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim() === '') return null;

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < MIN_FILTER_RATING || parsed > MAX_FILTER_RATING) {
    return null;
  }
  return parsed;
}

function parseOptionalCode(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^[A-Za-z]{2}$/.test(value)) return null;
  return value.toUpperCase();
}

export function parseCatalogFilters(query: Record<string, unknown>): CatalogFilters {
  const genreId = parseOptionalInteger(query.genre, 1, Number.MAX_SAFE_INTEGER);
  const yearFrom = parseOptionalInteger(query.yearFrom, MIN_FILTER_YEAR, MAX_FILTER_YEAR);
  const yearTo = parseOptionalInteger(query.yearTo, MIN_FILTER_YEAR, MAX_FILTER_YEAR);
  const country = parseOptionalCode(query.country);
  const minRating = parseOptionalRating(query.minRating);
  const maxRating = parseOptionalRating(query.maxRating);

  if (genreId === null) throw new MovieValidationError('Genre must be a positive integer');
  if (yearFrom === null || yearTo === null) {
    throw new MovieValidationError(
      `Year must be an integer between ${MIN_FILTER_YEAR} and ${MAX_FILTER_YEAR}`,
    );
  }
  if (yearFrom !== undefined && yearTo !== undefined && yearFrom > yearTo) {
    throw new MovieValidationError('From year must not be after to year');
  }
  if (country === null) throw new MovieValidationError('Country must be a two-letter code');
  if (minRating === null || maxRating === null) {
    throw new MovieValidationError('Rating must be a number between 0 and 10');
  }
  if (minRating !== undefined && maxRating !== undefined && minRating > maxRating) {
    throw new MovieValidationError('Minimum rating must not be greater than maximum rating');
  }

  const filters: CatalogFilters = {};
  if (genreId !== undefined) filters.genreId = genreId;
  if (yearFrom !== undefined) filters.yearFrom = yearFrom;
  if (yearTo !== undefined) filters.yearTo = yearTo;
  if (country !== undefined) filters.country = country;
  // The 0–10 default means "all ratings", so it must not turn a plain title
  // search into a filtered Discover request.
  if (minRating !== undefined && minRating > MIN_FILTER_RATING) filters.minRating = minRating;
  if (maxRating !== undefined && maxRating < MAX_FILTER_RATING) filters.maxRating = maxRating;
  return filters;
}

export function parseSearch(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new MovieValidationError('Search must be a single text value');
  }
  return value;
}

export function parseMediaId(rawId: string | undefined): number {
  if (rawId === undefined || !/^[0-9]+$/.test(rawId)) {
    throw new MovieValidationError('Movie id must be a positive integer');
  }
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new MovieValidationError('Movie id must be a positive integer');
  }
  return id;
}

export function parseRequestedMovieType(value: unknown): MediaType {
  if (value !== undefined && value !== 'movie') {
    throw new MovieValidationError('Type must be movie or tv');
  }
  return 'movie';
}
