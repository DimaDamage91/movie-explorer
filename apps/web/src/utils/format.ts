import { NO_OVERVIEW, NOT_AVAILABLE, NOT_RATED, UNKNOWN_YEAR } from '../constants/messages.ts';
import type { AuthUser } from '../types/auth.ts';

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback;
}

export function formatReleaseYear(releaseYear: number | null): string {
  return releaseYear === null ? UNKNOWN_YEAR : String(releaseYear);
}

export function formatMovieCount(count: number): string {
  return count === 1 ? '1 movie' : `${count} movies`;
}

export function formatRating(rating: number | null): string {
  if (rating === null) return NOT_RATED;
  const rounded = Math.round(rating * 10) / 10;
  return `${rounded.toFixed(1)}/10`;
}

export function formatRuntime(runtime: number | null | undefined): string | null {
  if (runtime === null || runtime === undefined || !Number.isInteger(runtime) || runtime <= 0) {
    return null;
  }
  const hours = Math.floor(runtime / 60);
  const minutes = runtime % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatGenres(genres: string[] | undefined): string | null {
  if (!genres || genres.length === 0) return null;
  const cleaned = genres.map((genre) => genre.trim()).filter((genre) => genre !== '');
  return cleaned.length > 0 ? cleaned.join(' · ') : null;
}

export function formatOverview(overview: string): string {
  const trimmed = overview.trim();
  return trimmed === '' ? NO_OVERVIEW : trimmed;
}

export function formatDirector(director: string | null | undefined): string {
  const trimmed = director?.trim() ?? '';
  return trimmed === '' ? NOT_AVAILABLE : trimmed;
}

export function formatCast(cast: string[] | undefined): string[] {
  if (!cast) return [];
  return cast.map((member) => member.trim()).filter((member) => member !== '');
}

// Cards stay readable by showing at most two countries and summarising the rest.
export function formatCountries(countries: string[] | undefined): string | null {
  if (!countries) return null;

  const cleaned = countries.map((country) => country.trim()).filter((country) => country !== '');
  if (cleaned.length === 0) return null;
  if (cleaned.length <= 2) return cleaned.join(', ');
  return `${cleaned.slice(0, 2).join(', ')} +${cleaned.length - 2}`;
}

export function formatCountryList(countries: string[] | undefined): string {
  const cleaned = (countries ?? [])
    .map((country) => country.trim())
    .filter((country) => country !== '');
  return cleaned.length === 0 ? NOT_AVAILABLE : cleaned.join(', ');
}

export function formatWatchedDate(watchedAt: string): string {
  const date = new Date(watchedAt);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function initials(user: AuthUser): string {
  const first = user.firstName.trim().charAt(0).toUpperCase();
  const last = user.lastName.trim().charAt(0).toUpperCase();
  return `${first}${last}` || 'U';
}
