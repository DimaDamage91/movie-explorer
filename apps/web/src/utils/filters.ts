import { MAX_FILTER_YEAR, MAX_RATING, MIN_FILTER_YEAR, MIN_RATING } from '../constants/filters.ts';

// Year inputs are kept as text so an empty field means "no boundary". Only a
// complete, in-range year becomes an active filter.
export function sanitizeYearInput(value: string): string {
  return value.replace(/[^0-9]/g, '').slice(0, 4);
}

export function parseFilterYear(value: string, min = MIN_FILTER_YEAR, max = MAX_FILTER_YEAR): number | null {
  if (!/^[0-9]{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= min && year <= max ? year : null;
}

export function isYearInputValid(value: string, min: number, max: number): boolean {
  return value === '' || parseFilterYear(value, min, max) !== null;
}

export function clampRating(value: number): number {
  return Math.min(MAX_RATING, Math.max(MIN_RATING, value));
}

export function parseRatingInput(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const rating = Number(trimmed);
  return Number.isFinite(rating) ? clampRating(rating) : null;
}

export function formatRatingBound(value: number): string {
  return String(value);
}
