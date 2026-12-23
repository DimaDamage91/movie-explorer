import { useEffect, useRef, useState } from 'react';
import AuthPage, { type AuthMode } from './AuthPage.tsx';
import ConfirmEmailPage, { type ConfirmEmailKind } from './ConfirmEmailPage.tsx';
import MyAccountPage from './MyAccountPage.tsx';
import ResetPasswordPage from './ResetPasswordPage.tsx';
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  type AuthUser,
  type RegistrationInput,
} from './auth.ts';
import {
  fetchCountries,
  fetchGenres,
  fetchMovieDetails,
  fetchMovies,
  fetchReleaseYears,
  type CatalogCategory,
  type CatalogFilters,
  type CountryOption,
  type GenreOption,
  type MediaType,
  type Movie,
  type MovieVideo,
} from './api.ts';
import {
  addLibraryWatchlist,
  fetchLibrary,
  markLibraryWatched,
  recordLibraryHistory,
  removeLibraryWatched,
  removeLibraryWatchlist,
  type WatchlistEntry,
  type WatchedEntry,
} from './library.ts';

// Wait for a short pause in typing so that a request is not sent for every keystroke.
const SEARCH_DEBOUNCE_MS = 300;

// Shared button and badge styles keep the visual language consistent.
const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-graphite';
const PRIMARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-graphite-deep transition duration-200 hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition duration-200 hover:border-accent/60 hover:bg-raised active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const ACCENT_BADGE =
  'inline-flex max-w-full items-center rounded-full border border-accent/40 bg-accent/10 px-2 py-1 text-[0.65rem] font-semibold text-accent sm:px-3 sm:text-xs';
const NEUTRAL_BADGE =
  'inline-flex max-w-full items-center rounded-full border border-line bg-graphite-deep/80 px-2 py-1 text-[0.65rem] font-semibold text-ink sm:px-3 sm:text-xs';
const FILTER_LABEL =
  'flex flex-col gap-1 text-[0.7rem] font-semibold tracking-[0.15em] text-muted uppercase';
const FILTER_GROUP_LABEL = 'text-[0.7rem] font-semibold tracking-[0.15em] text-muted uppercase';
const FILTER_INPUT = `rounded-lg border border-line bg-card px-2 py-1.5 text-sm font-medium text-ink transition duration-200 hover:border-accent/50 focus:border-accent focus:outline-none ${FOCUS_RING}`;
const FILTER_SELECT = `dropdown-select rounded-lg border border-line bg-card px-3 py-1.5 text-sm font-medium text-ink transition duration-200 hover:border-accent/50 focus:border-accent focus:outline-none ${FOCUS_RING}`;
// Phones use two readable cards per row; tablets get three roomier cards, while
// the desktop grid and its gaps stay unchanged from 1024px upwards.
const MOVIE_GRID =
  'mt-6 grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 md:gap-6 lg:gap-5 xl:grid-cols-4';

// The genre and country filters use "all" to mean "no restriction".
const ALL_FILTER = 'all';
const EMPTY_GENRE_OPTIONS: GenreOption[] = [];

type SortOption = 'rating' | 'releaseDate' | 'title';
// The catalog arrives ordered by TMDB popularity. Rating is the sensible
// default once popularity is no longer available as an explicit sort option.
const DEFAULT_SORT: SortOption = 'rating';

// Year and rating ranges are inclusive. Year inputs only accept complete,
// plausible years; the rating range follows TMDB's 0–10 scale.
const MIN_FILTER_YEAR = 1800;
const MAX_FILTER_YEAR = 2100;
const MIN_RATING = 0;
const MAX_RATING = 10;

type MoviesStatus =
  | { state: 'loading' }
  | { state: 'ready'; movies: Movie[]; totalPages: number }
  | { state: 'error'; message: string };

type MovieDetailsStatus =
  | { state: 'loading' }
  | { state: 'ready'; movie: Movie }
  | { state: 'error'; message: string };

function formatReleaseYear(releaseYear: number | null): string {
  return releaseYear === null ? 'Unknown' : String(releaseYear);
}

function formatMovieCount(count: number): string {
  return count === 1 ? '1 movie' : `${count} movies`;
}

function sameMovie(mediaType: MediaType | undefined, movieId: number, movie: Movie): boolean {
  return (movie.mediaType ?? 'movie') === (mediaType ?? 'movie') && movie.id === movieId;
}

function isInWatchlist(
  entries: WatchlistEntry[],
  movieId: number,
  mediaType?: MediaType,
): boolean {
  return entries.some((entry) => sameMovie(mediaType, movieId, entry.movie));
}

function removeFromWatchlist(
  entries: WatchlistEntry[],
  movieId: number,
  mediaType?: MediaType,
): WatchlistEntry[] {
  return entries.filter((entry) => !sameMovie(mediaType, movieId, entry.movie));
}

function isWatched(
  entries: WatchedEntry[],
  movieId: number,
  mediaType?: MediaType,
): boolean {
  return entries.some((entry) => sameMovie(mediaType, movieId, entry.movie));
}

function removeWatched(
  entries: WatchedEntry[],
  movieId: number,
  mediaType?: MediaType,
): WatchedEntry[] {
  return entries.filter((entry) => !sameMovie(mediaType, movieId, entry.movie));
}

function withWatchlistEntry(entries: WatchlistEntry[], entry: WatchlistEntry): WatchlistEntry[] {
  return [...removeFromWatchlist(entries, entry.movieId, entry.movie.mediaType), entry];
}

function withWatchedEntry(entries: WatchedEntry[], entry: WatchedEntry): WatchedEntry[] {
  return [...removeWatched(entries, entry.movieId, entry.movie.mediaType), entry];
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback;
}

function formatRating(rating: number | null): string {
  if (rating === null) return 'Not rated';
  const rounded = Math.round(rating * 10) / 10;
  return `${rounded.toFixed(1)}/10`;
}

function formatRuntime(runtime: number | null | undefined): string | null {
  if (runtime === null || runtime === undefined || !Number.isInteger(runtime) || runtime <= 0) {
    return null;
  }
  const hours = Math.floor(runtime / 60);
  const minutes = runtime % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

function formatGenres(genres: string[] | undefined): string | null {
  if (!genres || genres.length === 0) return null;
  const cleaned = genres.map((genre) => genre.trim()).filter((genre) => genre !== '');
  return cleaned.length > 0 ? cleaned.join(' · ') : null;
}

function formatOverview(overview: string): string {
  const trimmed = overview.trim();
  return trimmed === '' ? 'No overview available.' : trimmed;
}

function formatDirector(director: string | null | undefined): string {
  const trimmed = director?.trim() ?? '';
  return trimmed === '' ? 'Not available' : trimmed;
}

function formatCast(cast: string[] | undefined): string[] {
  if (!cast) return [];
  return cast.map((member) => member.trim()).filter((member) => member !== '');
}

// Year inputs are kept as text so an empty field means "no boundary". Only a
// complete, in-range year becomes an active filter.
function sanitizeYearInput(value: string): string {
  return value.replace(/[^0-9]/g, '').slice(0, 4);
}

function parseFilterYear(value: string, min = MIN_FILTER_YEAR, max = MAX_FILTER_YEAR): number | null {
  if (!/^[0-9]{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= min && year <= max ? year : null;
}

function isYearInputValid(value: string, min: number, max: number): boolean {
  return value === '' || parseFilterYear(value, min, max) !== null;
}

function clampRating(value: number): number {
  return Math.min(MAX_RATING, Math.max(MIN_RATING, value));
}

function parseRatingInput(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const rating = Number(trimmed);
  return Number.isFinite(rating) ? clampRating(rating) : null;
}

function formatRatingBound(value: number): string {
  return String(value);
}

// Cards stay readable by showing at most two countries and summarising the rest.
function formatCountries(countries: string[] | undefined): string | null {
  if (!countries) return null;

  const cleaned = countries.map((country) => country.trim()).filter((country) => country !== '');
  if (cleaned.length === 0) return null;
  if (cleaned.length <= 2) return cleaned.join(', ');
  return `${cleaned.slice(0, 2).join(', ')} +${cleaned.length - 2}`;
}

function formatCountryList(countries: string[] | undefined): string {
  const cleaned = (countries ?? [])
    .map((country) => country.trim())
    .filter((country) => country !== '');
  return cleaned.length === 0 ? 'Not available' : cleaned.join(', ');
}

function releaseSortKey(movie: Movie): string {
  if (movie.releaseDate) return movie.releaseDate;
  return movie.releaseYear === null ? '' : `${movie.releaseYear}-01-01`;
}

function sortMovies(movies: Movie[], sortBy: SortOption): Movie[] {
  const sorted = [...movies];

  switch (sortBy) {
    case 'releaseDate':
      return sorted.sort((left, right) => {
        const leftKey = releaseSortKey(left);
        const rightKey = releaseSortKey(right);
        if (leftKey === rightKey) return 0;
        if (leftKey === '') return 1;
        if (rightKey === '') return -1;
        return rightKey.localeCompare(leftKey);
      });
    case 'title':
      return sorted.sort((left, right) => left.title.localeCompare(right.title));
    case 'rating':
    default:
      // Unrated movies (rating null) go last instead of being treated as 0.
      return sorted.sort((left, right) => (right.rating ?? -1) - (left.rating ?? -1));
  }
}

function youtubeVideos(videos: MovieVideo[] | undefined): MovieVideo[] {
  if (!videos) return [];
  return videos.filter(
    (video) => video.site.toLowerCase() === 'youtube' && video.key.trim() !== '',
  );
}

function trailerPriority(video: MovieVideo): number {
  if (video.type === 'Trailer') return video.official ? 0 : 1;
  if (video.type === 'Teaser') return video.official ? 2 : 3;
  return 99;
}

// Official trailers first, then other trailers, then teasers. Clip-style videos
// and non-YouTube entries are ignored so unrelated videos never appear.
function selectTrailerOptions(videos: MovieVideo[] | undefined): MovieVideo[] {
  const seen = new Set<string>();

  return youtubeVideos(videos)
    .filter((video) => video.type === 'Trailer' || video.type === 'Teaser')
    .sort((left, right) => trailerPriority(left) - trailerPriority(right))
    .filter((video) => {
      if (seen.has(video.key)) return false;
      seen.add(video.key);
      return true;
    });
}

function selectBackgroundTrailer(videos: MovieVideo[] | undefined): MovieVideo | null {
  return selectTrailerOptions(videos)[0] ?? null;
}

// Muted, looped and chrome-free embed: the trailer only runs as a background.
function backgroundTrailerUrl(key: string): string {
  const params = new URLSearchParams({
    autoplay: '1',
    mute: '1',
    controls: '0',
    loop: '1',
    playlist: key,
    playsinline: '1',
    modestbranding: '1',
    rel: '0',
    iv_load_policy: '3',
    disablekb: '1',
    fs: '0',
  });

  return `https://www.youtube.com/embed/${key}?${params.toString()}`;
}

function usePrefersReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);

    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return reducedMotion;
}

// Background trailers are only mounted while their section is on screen, so a
// video never keeps playing (or downloading) after the user scrolls away.
function useInView<T extends Element>(active = true) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    if (!active) return;

    const node = ref.current;
    if (!node || typeof IntersectionObserver !== 'function') return;

    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.15 },
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, [active]);

  return { containerRef: ref, inView };
}

// Older Watchlist/Watched entries were saved before genres, runtime and
// production countries were stored, so those entries get their metadata loaded
// once from the API.
function needsMovieMetadata(movie: Movie): boolean {
  return (
    movie.genres === undefined ||
    movie.genres.length === 0 ||
    movie.runtime === undefined ||
    movie.runtime === null ||
    movie.productionCountries === undefined
  );
}

function mergeMovieMetadata(movie: Movie, details: Movie | null | undefined): Movie {
  // Ignore unexpected payloads and details from the wrong catalog: movie and TV
  // ids can overlap in stored library entries.
  if (
    !details ||
    typeof details.id !== 'number' ||
    details.id !== movie.id ||
    (details.mediaType ?? 'movie') !== (movie.mediaType ?? 'movie')
  ) {
    return movie;
  }

  const genres = details.genres ?? movie.genres;
  const runtime = details.runtime ?? movie.runtime;
  const productionCountries = details.productionCountries ?? movie.productionCountries;
  const director = details.director ?? movie.director;
  const cast = details.cast ?? movie.cast;

  if (
    genres === movie.genres &&
    runtime === movie.runtime &&
    productionCountries === movie.productionCountries &&
    director === movie.director &&
    cast === movie.cast
  ) {
    return movie;
  }

  return { ...movie, genres, runtime, productionCountries, director, cast };
}

function mergeEntryMetadata<T extends WatchlistEntry | WatchedEntry>(
  entries: T[],
  details: Movie | null | undefined,
): T[] {
  if (!details || typeof details.id !== 'number') return entries;

  let changed = false;

  const next = entries.map((entry) => {
    if (
      entry.movieId !== details.id ||
      (entry.movie.mediaType ?? 'movie') !== (details.mediaType ?? 'movie')
    ) {
      return entry;
    }

    const movie = mergeMovieMetadata(entry.movie, details);
    if (movie === entry.movie) return entry;

    changed = true;
    return { ...entry, movie };
  });

  return changed ? next : entries;
}

function FilmIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
    </svg>
  );
}

// Minimal cinematic movie camera used for the product brand. The orange tile in
// the header supplies the primary colour; this icon stays monochrome so it scales
// cleanly and matches the other line icons.
function CameraIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="8" cy="7" r="2.5" />
      <circle cx="16" cy="7" r="2.5" />
      <path d="M9.8 8.8 11 11M14.2 8.8 13 11" />
      <rect x="3" y="11" width="13" height="8" rx="1.5" />
      <path d="M16 13.5 21 11v8l-5-2.5Z" />
    </svg>
  );
}


function UserAvatar({
  user,
  sizeClass,
}: {
  user: AuthUser;
  sizeClass: string;
}) {
  const initials =
    `${user.firstName.trim().charAt(0)}${user.lastName.trim().charAt(0)}`.toUpperCase() || 'U';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line/70 bg-raised text-[0.65rem] font-semibold text-ink ${sizeClass}`}
    >
      {user.avatarDataUrl ? (
        <img src={user.avatarDataUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}

function PosterFrame({
  movie,
  className = '',
  zoomOnHover = true,
}: {
  movie: Movie;
  className?: string;
  zoomOnHover?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden bg-graphite-deep ${className}`}>
      {movie.posterUrl ? (
        <img
          src={movie.posterUrl}
          alt={`${movie.title} poster`}
          loading="lazy"
          className={`h-full w-full object-cover brightness-105 saturate-[1.12] transition duration-500 ${
            zoomOnHover ? 'group-hover:scale-[1.04] group-hover:brightness-115' : ''
          }`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-raised via-card to-graphite-deep px-4 text-center">
          <div>
            <FilmIcon className="mx-auto h-8 w-8 text-muted/60" />
            <p className="mt-3 text-xs font-semibold tracking-[0.2em] text-muted uppercase">
              No poster
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function RatingBadge({ rating, className = '' }: { rating: number | null; className?: string }) {
  if (rating === null) return null;

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-md border border-line/70 bg-graphite-deep/85 px-2 py-1 text-[0.65rem] font-semibold text-ink backdrop-blur sm:text-xs ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 text-accent">
        <path d="M10 1.6l2.55 5.2 5.75.85-4.15 4.05.98 5.72L10 14.72 4.87 17.4l.98-5.72L1.7 7.65l5.75-.85L10 1.6z" />
      </svg>
      <span>{formatRating(rating)}</span>
    </span>
  );
}

// Genres, runtime and production countries on the movie cards use the same
// formatting everywhere.
function MovieCardMeta({ movie, className = '' }: { movie: Movie; className?: string }) {
  const values = [
    formatGenres(movie.genres),
    formatRuntime(movie.runtime),
    formatCountries(movie.productionCountries),
  ].filter((value): value is string => Boolean(value));

  if (values.length === 0) return null;

  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted ${className}`}>
      {values.map((value, index) => (
        <span key={`${value}-${index}`} className="inline-flex items-center gap-2">
          {index > 0 && <span aria-hidden="true" className="h-1 w-1 rounded-full bg-line" />}
          <span className={index === 0 ? 'font-medium text-ink' : undefined}>{value}</span>
        </span>
      ))}
    </p>
  );
}

// Rating, genres and runtime for saved movies (Watchlist and Watched).
function SavedMovieMeta({ values, className = '' }: { values: string[]; className?: string }) {
  if (values.length === 0) return null;

  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted ${className}`}>
      {values.map((value, index) => (
        <span key={`${value}-${index}`} className="inline-flex items-center gap-2">
          {index > 0 && <span aria-hidden="true" className="h-1 w-1 rounded-full bg-line" />}
          <span className={index === 0 ? 'font-semibold text-accent' : undefined}>{value}</span>
        </span>
      ))}
    </p>
  );
}

function CastList({ cast }: { cast: string[] | undefined }) {
  const members = formatCast(cast);

  if (members.length === 0) {
    return <p className="mt-3 text-base text-muted">No cast information available.</p>;
  }

  return (
    <ul aria-label="Cast" className="mt-3 flex flex-wrap gap-2">
      {members.map((member) => (
        <li
          key={member}
          className="rounded-full border border-line bg-graphite-deep/70 px-3 py-1 text-sm text-ink"
        >
          {member}
        </li>
      ))}
    </ul>
  );
}

type EmptyStateKind = 'movies' | 'watchlist' | 'watched';

function EmptyState({
  kind,
  title,
  description,
}: {
  kind: EmptyStateKind;
  title: string;
  description: string;
}) {
  return (
    <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-line bg-card/40 px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-graphite-deep text-accent">
        {kind === 'watched' ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
          >
            <path d="M20 6L9 17l-5-5" />
          </svg>
        ) : kind === 'watchlist' ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
          >
            <path d="M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1z" />
          </svg>
        ) : (
          <FilmIcon className="h-5 w-5" />
        )}
      </span>
      <p className="mt-5 text-lg font-semibold text-ink">{title}</p>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted">{description}</p>
    </div>
  );
}

function MovieCardSkeleton() {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-xl border border-line/60 bg-card">
      <div className="aspect-[2/3] animate-pulse bg-raised" />
      <div className="space-y-3 p-4">
        <div className="h-4 w-3/4 animate-pulse rounded bg-raised" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-raised" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-raised" />
      </div>
    </div>
  );
}

// A muted, chrome-free YouTube embed that fills its container like a poster.
export function TrailerBackdrop({ title, trailer }: { title: string; trailer: MovieVideo }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <iframe
        key={trailer.key}
        src={backgroundTrailerUrl(trailer.key)}
        title={`${title} trailer background`}
        tabIndex={-1}
        allow="autoplay; encrypted-media; picture-in-picture"
        className="absolute top-1/2 left-1/2 h-[56.25vw] w-[177.78vh] min-h-full min-w-full -translate-x-1/2 -translate-y-1/2 border-0 brightness-115 saturate-[1.1] contrast-[1.04]"
      />
    </div>
  );
}

// A compact, inclusive year range. An empty field means "no boundary".
function YearRangeFilter({
  from,
  to,
  min,
  max,
  onFromChange,
  onToChange,
}: {
  from: string;
  to: string;
  min: number;
  max: number;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
}) {
  const invalid = !isYearInputValid(from, min, max) || !isYearInputValid(to, min, max);

  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className={FILTER_GROUP_LABEL}>Year</legend>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <label htmlFor="filter-year-from" className="shrink-0 text-xs font-medium text-muted">
            From
          </label>
          <input
            id="filter-year-from"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            placeholder="Any"
            aria-label="From year"
            value={from}
            onChange={(event) => onFromChange(event.target.value)}
            className={`${FILTER_INPUT} h-10 w-full min-w-0`}
          />
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <label htmlFor="filter-year-to" className="shrink-0 text-xs font-medium text-muted">
            To
          </label>
          <input
            id="filter-year-to"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            placeholder="Any"
            aria-label="To year"
            value={to}
            onChange={(event) => onToChange(event.target.value)}
            className={`${FILTER_INPUT} h-10 w-full min-w-0`}
          />
        </div>
      </div>
      {invalid && (
        <p role="alert" className="text-[0.65rem] font-medium text-red-300">
          Enter a year between {min} and {max}.
        </p>
      )}
    </fieldset>
  );
}

// A dual-handle rating slider plus precise numeric inputs. Both controls edit
// the same inclusive 0–10 range, so a change in either place is applied at once.
function RatingRangeFilter({
  minInput,
  maxInput,
  min,
  max,
  onMinInputChange,
  onMaxInputChange,
  onMinBlur,
  onMaxBlur,
}: {
  minInput: string;
  maxInput: string;
  min: number;
  max: number;
  onMinInputChange: (value: string) => void;
  onMaxInputChange: (value: string) => void;
  onMinBlur: () => void;
  onMaxBlur: () => void;
}) {
  const fillLeft = (clampRating(min) / MAX_RATING) * 100;
  const fillRight = 100 - (clampRating(max) / MAX_RATING) * 100;

  return (
    <fieldset className="flex min-w-0 flex-col gap-1 md:flex-1">
      <legend className={FILTER_GROUP_LABEL}>
        Rating <span className="tracking-normal normal-case">(0–10)</span>
      </legend>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="decimal"
            min={MIN_RATING}
            max={MAX_RATING}
            step={0.5}
            aria-label="Minimum rating"
            value={minInput}
            onChange={(event) => onMinInputChange(event.target.value)}
            onBlur={onMinBlur}
            className={`${FILTER_INPUT} h-10 w-20`}
          />
          <span aria-hidden="true" className="text-xs text-muted">
            to
          </span>
          <input
            type="number"
            inputMode="decimal"
            min={MIN_RATING}
            max={MAX_RATING}
            step={0.5}
            aria-label="Maximum rating"
            value={maxInput}
            onChange={(event) => onMaxInputChange(event.target.value)}
            onBlur={onMaxBlur}
            className={`${FILTER_INPUT} h-10 w-20`}
          />
          <span className="min-w-12 text-xs font-semibold text-muted">
            {formatRatingBound(min)}–{formatRatingBound(max)}
          </span>
        </div>
        <div className="relative h-10 w-full min-w-0 sm:max-w-sm md:max-w-md">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line"
          />
          <div
            aria-hidden="true"
            className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent"
            style={{ left: `${fillLeft}%`, right: `${fillRight}%` }}
          />
          <input
            type="range"
            min={MIN_RATING}
            max={MAX_RATING}
            step={0.5}
            aria-label="Rating range minimum"
            value={clampRating(min)}
            onChange={(event) => onMinInputChange(event.target.value)}
            className="rating-range-input"
          />
          <input
            type="range"
            min={MIN_RATING}
            max={MAX_RATING}
            step={0.5}
            aria-label="Rating range maximum"
            value={clampRating(max)}
            onChange={(event) => onMaxInputChange(event.target.value)}
            className="rating-range-input"
          />
        </div>
      </div>
    </fieldset>
  );
}

function HeroBanner({
  movie,
  trailer,
  onOpen,
}: {
  movie: Movie;
  trailer: MovieVideo | null;
  onOpen: (movie: Movie) => void;
}) {
  return (
    <section
      aria-label="Featured movie"
      className="relative mt-6 flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-line/70 bg-graphite-deep shadow-card sm:min-h-[700px] lg:min-h-[760px]"
    >
      {trailer ? (
        <TrailerBackdrop title={movie.title} trailer={trailer} />
      ) : movie.backdropUrl ? (
        <img
          src={movie.backdropUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-75 saturate-[1.1]"
        />
      ) : movie.posterUrl ? (
        <img
          src={movie.posterUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-sm"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.28),transparent_60%)]"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-graphite-deep/85 via-graphite-deep/35 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-graphite-deep/95 via-graphite-deep/15 to-transparent"
      />
      <div className="relative mt-auto flex w-full max-w-3xl flex-col items-start gap-4 p-6 sm:p-10">
        <span className="inline-flex items-center rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold tracking-[0.2em] text-accent uppercase">
          Featured
        </span>
        <p className="text-3xl leading-tight font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
          {movie.title}
        </p>
        <RatingBadge rating={movie.rating} />
        <p className="max-w-xl text-sm leading-6 text-muted sm:text-base">
          {formatOverview(movie.overview)}
        </p>
        <button type="button" onClick={() => onOpen(movie)} className={`${PRIMARY_BUTTON} mt-1`}>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
            <path d="M6.5 4.2a.8.8 0 0 1 1.2-.7l8 5.8a.8.8 0 0 1 0 1.4l-8 5.8a.8.8 0 0 1-1.2-.7V4.2z" />
          </svg>
          View featured movie
        </button>
      </div>
    </section>
  );
}

function MovieGridCard({
  movie,
  inWatchlist,
  watched,
  onOpen,
  onAddToWatchlist,
  onRemoveFromWatchlist,
}: {
  movie: Movie;
  inWatchlist: boolean;
  watched: boolean;
  onOpen: (movie: Movie) => void;
  onAddToWatchlist: (movie: Movie) => void;
  onRemoveFromWatchlist: (movie: Movie) => void;
}) {
  return (
    <li className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-line/70 bg-card shadow-card transition duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-glow">
      <button
        type="button"
        onClick={() => onOpen(movie)}
        aria-label={`View details for ${movie.title}`}
        className={`flex min-w-0 flex-1 flex-col text-left ${FOCUS_RING}`}
      >
        <div className="relative">
          <PosterFrame movie={movie} className="aspect-[2/3]" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-graphite-deep/45 via-transparent to-transparent"
          />
          <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-1 sm:inset-x-3 sm:top-3 sm:gap-2">
            <RatingBadge rating={movie.rating} />
            <div className="flex flex-col items-end gap-2">
              {inWatchlist && <span className={ACCENT_BADGE}>In Watchlist</span>}
              {watched && <span className={NEUTRAL_BADGE}>Watched</span>}
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4 md:p-5 lg:p-4">
          <h3 className="text-sm leading-snug font-semibold break-words text-ink transition duration-200 group-hover:text-accent-hover sm:text-base md:text-lg lg:text-base">
            {movie.title}
          </h3>
          <p className="mt-1 text-sm text-muted">{formatReleaseYear(movie.releaseYear)}</p>
          <MovieCardMeta movie={movie} className="mt-2" />
        </div>
      </button>
      {/* A watched movie is indicated only by the badge on the poster; the
          footer is left out so it cannot show a second "Watched" label. */}
      {!watched && (
        <div className="border-t border-line/70 px-3 py-2.5 sm:px-4 sm:py-3 md:px-5 md:py-4 lg:px-4 lg:py-3">
          {inWatchlist ? (
            <button
              type="button"
              onClick={() => onRemoveFromWatchlist(movie)}
              aria-label={`Remove ${movie.title} from Watchlist`}
              className={`${SECONDARY_BUTTON} w-full px-2 text-xs sm:px-4 sm:text-sm`}
            >
              Remove from Watchlist
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAddToWatchlist(movie)}
              aria-label={`Add ${movie.title} to Watchlist`}
              className={`${PRIMARY_BUTTON} w-full px-2 text-xs sm:px-4 sm:text-sm`}
            >
              Add to Watchlist
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function SavedMovieCard({
  movie,
  kind,
  watchedAt,
  onOpen,
  onMarkAsWatched,
  onRemove,
}: {
  movie: Movie;
  kind: 'watchlist' | 'watched';
  watchedAt?: string;
  onOpen: (movie: Movie) => void;
  onMarkAsWatched?: (movie: Movie) => void;
  onRemove: (movie: Movie) => void;
}) {
  const meta = [
    formatRating(movie.rating),
    formatGenres(movie.genres),
    formatRuntime(movie.runtime),
    formatCountries(movie.productionCountries),
  ].filter((value): value is string => Boolean(value));

  return (
    <li className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-line/70 bg-card shadow-card transition duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-glow">
      <button
        type="button"
        onClick={() => onOpen(movie)}
        aria-label={`View details for ${movie.title}`}
        className={`flex min-w-0 flex-1 flex-col text-left ${FOCUS_RING}`}
      >
        <div className="relative">
          <PosterFrame movie={movie} className="aspect-[2/3]" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-graphite-deep/45 via-transparent to-transparent"
          />
          <div className="absolute inset-x-2 top-2 flex justify-end sm:inset-x-3 sm:top-3">
            <span className={kind === 'watchlist' ? ACCENT_BADGE : NEUTRAL_BADGE}>
              {kind === 'watchlist' ? 'In Watchlist' : 'Watched'}
            </span>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4 md:p-5 lg:p-4">
          <h3 className="text-sm leading-snug font-semibold break-words text-ink transition duration-200 group-hover:text-accent-hover sm:text-base md:text-lg lg:text-base">
            {movie.title}
          </h3>
          <p className="mt-1 text-sm text-muted">{formatReleaseYear(movie.releaseYear)}</p>
          <SavedMovieMeta values={meta} className="mt-2" />
          <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">
            {formatOverview(movie.overview)}
          </p>
          {watchedAt && (
            <p className="mt-3 inline-flex w-fit items-center rounded-full border border-line/70 bg-graphite-deep/60 px-3 py-1 text-xs font-medium text-ink">
              Watched on {formatWatchedDate(watchedAt)}
            </p>
          )}
        </div>
      </button>
      <div className="flex flex-wrap gap-1.5 border-t border-line/70 px-3 py-2.5 sm:gap-2 sm:px-4 sm:py-3 md:px-5 md:py-4 lg:px-4 lg:py-3">
        {kind === 'watchlist' && onMarkAsWatched ? (
          <>
            <button
              type="button"
              onClick={() => onMarkAsWatched(movie)}
              aria-label={`Mark ${movie.title} as watched`}
              className={`${PRIMARY_BUTTON} flex-1 px-2 text-xs sm:px-4 sm:text-sm`}
            >
              Mark as watched
            </button>
            <button
              type="button"
              onClick={() => onRemove(movie)}
              aria-label={`Remove ${movie.title} from Watchlist`}
              className={`${SECONDARY_BUTTON} flex-1 px-2 text-xs sm:px-4 sm:text-sm`}
            >
              Remove from Watchlist
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onRemove(movie)}
            aria-label={`Remove ${movie.title} from Watched`}
            className={`${SECONDARY_BUTTON} flex-1 px-2 text-xs sm:px-4 sm:text-sm`}
          >
            Remove from Watched
          </button>
        )}
      </div>
    </li>
  );
}

// `view` stays the content currently rendered; `section` is the highlighted
// destination in the mobile bottom navigation. Home and Movies share the movie
// catalog, but Home also shows the featured trailer banner.
type View = 'movies' | 'watchlist' | 'watched';
type Section = 'home' | 'movies' | 'animation' | 'series' | 'library';

interface SelectedMedia {
  id: number;
  mediaType: MediaType;
}

interface SectionCopy {
  // Only Home has a standalone page title. Catalog sections are identified by
  // the descriptive heading below, so the category name is not repeated.
  title?: string;
  heading: string;
}

function sectionCopy(section: Section): SectionCopy {
  switch (section) {
    case 'animation':
      return { heading: 'Animation' };
    case 'series':
      return { heading: 'Series' };
    case 'movies':
      return { heading: 'Movies' };
    case 'home':
    default:
      return { title: 'Discover movies', heading: 'Movies' };
  }
}

function catalogCategoryForSection(section: Section): CatalogCategory {
  if (section === 'animation') return 'animation';
  if (section === 'series') return 'series';
  return 'movies';
}

function formatWatchedDate(watchedAt: string): string {
  const date = new Date(watchedAt);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function navButtonClasses(active: boolean): string {
  return `inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition duration-200 ${FOCUS_RING} ${
    active ? 'bg-accent text-graphite-deep shadow-glow' : 'text-muted hover:bg-raised hover:text-ink'
  }`;
}

// Mobile-only fixed navigation. The accessible name includes "section" so it
// does not duplicate the desktop header buttons in tests or screen readers.
function BottomNav({
  active,
  onSelect,
}: {
  active: Section;
  onSelect: (section: Section) => void;
}) {
  const items: { id: Section; label: string; icon: string }[] = [
    { id: 'home', label: 'Home', icon: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
    { id: 'movies', label: 'Movies', icon: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M16 9h4' },
    { id: 'animation', label: 'Animation', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14c1-1 2-1 3 0m2 0c1-1 2-1 3 0M9 9h.01M15 9h.01' },
    { id: 'series', label: 'Series', icon: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 7h6M9 11h6M9 15h4' },
    { id: 'library', label: 'Library', icon: 'M5 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1z' },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line/70 bg-graphite-deep/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden md:inset-x-auto md:bottom-4 md:left-1/2 md:w-full md:max-w-2xl md:-translate-x-1/2 md:rounded-full md:border md:px-2 md:pb-0 md:shadow-glow"
    >
      {items.map((item) => {
        const isActive = item.id === active;

        return (
          <button
            key={item.id}
            type="button"
            aria-label={`${item.label} section`}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(item.id)}
            className={`flex min-w-0 flex-col items-center gap-1 px-1 py-2 text-[0.65rem] font-semibold transition duration-200 md:gap-1.5 md:px-2 md:py-3 md:text-xs ${FOCUS_RING} ${
              isActive ? 'text-accent' : 'text-muted hover:text-ink'
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5 shrink-0 md:h-6 md:w-6"
            >
              <path d={item.icon} />
            </svg>
            <span className="w-full truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default function App() {
  const [view, setView] = useState<View>('movies');
  const [section, setSection] = useState<Section>('home');
  const [catalogCategory, setCatalogCategory] = useState<CatalogCategory>('movies');
  const [moviesStatus, setMoviesStatus] = useState<MoviesStatus>({ state: 'loading' });
  const [filtersOpen, setFiltersOpen] = useState(false);
  // A stable random seed picks the featured movie without choosing during
  // render. Navigation, refresh and pagination handlers replace it.
  const [featuredSeed, setFeaturedSeed] = useState(() => Math.random());
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [moviePage, setMoviePage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [genreFilter, setGenreFilter] = useState<string>(ALL_FILTER);
  const genreFilterRef = useRef(genreFilter);
  const [countryFilter, setCountryFilter] = useState<string>(ALL_FILTER);
  const [countrySearch, setCountrySearch] = useState('');
  const [minRatingInput, setMinRatingInput] = useState(String(MIN_RATING));
  const [maxRatingInput, setMaxRatingInput] = useState(String(MAX_RATING));
  const [sortBy, setSortBy] = useState<SortOption>(DEFAULT_SORT);

  const [authStatus, setAuthStatus] = useState<'checking' | 'guest' | 'authenticated'>('checking');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authPage, setAuthPage] = useState<AuthMode | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [passwordResetOpen, setPasswordResetOpen] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/reset-password',
  );
  const [confirmEmailKind, setConfirmEmailKind] = useState<ConfirmEmailKind | null>(() => {
    if (typeof window === 'undefined') return null;
    if (window.location.pathname === '/verify-email') return 'verification';
    if (window.location.pathname === '/confirm-email-change') return 'change';
    return null;
  });
  const [linkToken] = useState<string | null>(() =>
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('token') : null,
  );
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [authRequiredMessage, setAuthRequiredMessage] = useState<string | null>(null);

  // Filter options come from TMDB metadata, never from the loaded page. Genres
  // and the year range follow the selected content type; countries are shared.
  const [genreMetadata, setGenreMetadata] = useState<{
    category: CatalogCategory;
    options: GenreOption[];
  }>({ category: 'movies', options: EMPTY_GENRE_OPTIONS });
  const genreOptions =
    genreMetadata.category === catalogCategory ? genreMetadata.options : EMPTY_GENRE_OPTIONS;
  const [countryOptions, setCountryOptions] = useState<CountryOption[]>([]);
  const [yearRange, setYearRange] = useState<{ min: number; max: number }>({
    min: MIN_FILTER_YEAR,
    max: MAX_FILTER_YEAR,
  });
  // The featured movie's trailer is loaded only for the Discover banner.
  const [featuredTrailer, setFeaturedTrailer] = useState<{
    id: number;
    mediaType: MediaType;
    video: MovieVideo;
  } | null>(null);
  const [selectedTrailerKey, setSelectedTrailerKey] = useState<string | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const [selectedMedia, setSelectedMedia] = useState<SelectedMedia | null>(null);
  const [movieDetailsStatus, setMovieDetailsStatus] = useState<MovieDetailsStatus>({
    state: 'loading',
  });
  const [detailsReloadToken, setDetailsReloadToken] = useState(0);
  const { containerRef: detailsMediaRef, inView: detailsMediaInView } = useInView<HTMLDivElement>(
    movieDetailsStatus.state === 'ready',
  );

  const [watchlistEntries, setWatchlistEntries] = useState<WatchlistEntry[]>([]);
  const [watchedEntries, setWatchedEntries] = useState<WatchedEntry[]>([]);
  // Movie ids that were already looked up, so a failed lookup is not retried on
  // every render and switching views does not send duplicate requests.
  const attemptedMetadata = useRef<Set<string>>(new Set());
  // One controller for all metadata lookups, cancelled only when the app unmounts
  // so a state update cannot cancel sibling requests.
  const metadataController = useRef<AbortController | null>(null);

  // Restore the session from the HttpOnly cookie on every fresh page load.
  useEffect(() => {
    const controller = new AbortController();

    fetchCurrentUser(controller.signal)
      .then(async (user) => {
        if (controller.signal.aborted) return;
        if (user === null) {
          setAuthUser(null);
          setAuthStatus('guest');
          return;
        }

        setAuthUser(user);
        setAuthStatus('authenticated');

        try {
          const data = await fetchLibrary(controller.signal);
          if (controller.signal.aborted) return;
          setWatchlistEntries(data.watchlist);
          setWatchedEntries(data.watched);
        } catch {
          if (!controller.signal.aborted) {
            setLibraryError('Could not load your saved library');
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAuthUser(null);
          setAuthStatus('guest');
        }
      });

    return () => controller.abort();
  }, []);

  // The metadata request compares the selected genre with each catalog's list
  // without refetching when a filter changes, so it reads the latest value here.
  useEffect(() => {
    genreFilterRef.current = genreFilter;
  }, [genreFilter]);

  // Live search: after a short pause in typing, the input becomes the active search.
  // An empty input trims to an empty term, which loads the full movie list again.
  useEffect(() => {
    const timeout = setTimeout(() => {
      const nextSearch = searchInput.trim();
      if (nextSearch === activeSearch) return;

      setMoviesStatus({ state: 'loading' });
      setMoviePage(1);
      setActiveSearch(nextSearch);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [searchInput, activeSearch]);

  const selectedGenreId =
    genreFilter === ALL_FILTER
      ? undefined
      : genreOptions.find((option) => option.name === genreFilter)?.id;
  const selectedCountryCode =
    countryFilter === ALL_FILTER
      ? undefined
      : countryOptions.find((option) => option.name === countryFilter)?.code;

  useEffect(() => {
    const controller = new AbortController();
    const filters: CatalogFilters = {};

    const from = parseFilterYear(yearFrom);
    const to = parseFilterYear(yearTo);
    if (from !== null) filters.yearFrom = from;
    if (to !== null) filters.yearTo = to;
    if (selectedGenreId !== undefined) filters.genreId = selectedGenreId;
    if (selectedCountryCode !== undefined) filters.country = selectedCountryCode;

    const min = parseRatingInput(minRatingInput);
    const max = parseRatingInput(maxRatingInput);
    if (min !== null && min > MIN_RATING) filters.minRating = min;
    if (max !== null && max < MAX_RATING) filters.maxRating = max;

    fetchMovies(
      {
        search: activeSearch || undefined,
        page: moviePage,
        category: catalogCategory,
        ...filters,
      },
      controller.signal,
    )
      .then((moviePageResult) => {
        if (controller.signal.aborted) return;
        setMoviesStatus({
          state: 'ready',
          movies: moviePageResult.movies,
          totalPages: moviePageResult.totalPages,
        });
      })
      .catch((error: unknown) => {
        // The request was cancelled because the component unmounted or a retry replaced it.
        if (controller.signal.aborted) return;

        const message = error instanceof Error ? error.message : 'Unknown error';
        setMoviesStatus({ state: 'error', message });
      });

    return () => controller.abort();
  }, [
    reloadToken,
    activeSearch,
    moviePage,
    catalogCategory,
    selectedGenreId,
    selectedCountryCode,
    yearFrom,
    yearTo,
    minRatingInput,
    maxRatingInput,
  ]);

  // Genre options and the supported year range are catalog metadata. They are
  // fetched from the backend for the selected content type and stay available
  // while the catalog is loading, empty or filtered. Options from a previous
  // content type are ignored until this category's metadata arrives.
  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      fetchGenres(catalogCategory, controller.signal).catch(() => [] as GenreOption[]),
      fetchReleaseYears(catalogCategory, controller.signal).catch(() => [] as number[]),
    ]).then(([genres, years]) => {
      if (controller.signal.aborted) return;

      const options = [...genres].sort((left, right) => left.name.localeCompare(right.name));
      setGenreMetadata({ category: catalogCategory, options });
      if (years.length > 0) {
        setYearRange({ min: Math.min(...years), max: Math.max(...years) });
      }

      // A genre may not exist in the newly selected catalog. Keep the choice
      // when the same genre name exists there; otherwise reset only that
      // incompatible filter. Other filters, search and sorting are preserved.
      const selected = genreFilterRef.current;
      if (selected !== ALL_FILTER && !options.some((option) => option.name === selected)) {
        setGenreFilter(ALL_FILTER);
      }
    });

    return () => controller.abort();
  }, [catalogCategory]);

  useEffect(() => {
    const controller = new AbortController();

    fetchCountries(controller.signal)
      .then((countries) => {
        if (controller.signal.aborted) return;
        setCountryOptions(countries);
      })
      .catch(() => {
        // Without TMDB configuration the filter keeps its "All countries" option.
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selectedMedia === null) return;

    const controller = new AbortController();

    fetchMovieDetails(selectedMedia.id, controller.signal, selectedMedia.mediaType)
      .then((movie) => {
        if (controller.signal.aborted) return;
        setMovieDetailsStatus({ state: 'ready', movie });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : 'Unknown error';
        setMovieDetailsStatus({ state: 'error', message });
      });

    return () => controller.abort();
  }, [selectedMedia, detailsReloadToken]);

  // Snapshots saved before genres and runtime existed are completed once, then
  // saved back so the cards (and future reloads) show the same metadata.
  useEffect(() => {
    if (view === 'movies') return;

    const entries = view === 'watchlist' ? watchlistEntries : watchedEntries;
    const missingMedia = [
      ...new Map(
        entries
          .filter((entry) => needsMovieMetadata(entry.movie))
          .map((entry) => {
            const mediaType = entry.movie.mediaType ?? 'movie';
            return [`${mediaType}:${entry.movieId}`, { id: entry.movieId, mediaType }] as const;
          }),
      ).values(),
    ].filter(({ id, mediaType }) => !attemptedMetadata.current.has(`${mediaType}:${id}`));

    if (missingMedia.length === 0) return;

    metadataController.current ??= new AbortController();
    const signal = metadataController.current.signal;

    for (const { id, mediaType } of missingMedia) {
      attemptedMetadata.current.add(`${mediaType}:${id}`);

      fetchMovieDetails(id, signal, mediaType)
        .then((details) => {
          if (signal.aborted) return;
          setWatchlistEntries((current) => mergeEntryMetadata(current, details));
          setWatchedEntries((current) => mergeEntryMetadata(current, details));
        })
        .catch(() => {
          // The snapshot keeps working without the optional metadata.
        });
    }
  }, [view, watchlistEntries, watchedEntries]);

  useEffect(() => {
    return () => metadataController.current?.abort();
  }, []);

  function requireAuthentication(message: string): boolean {
    if (authUser) return true;
    setLibraryError(null);
    setAuthRequiredMessage(message);
    return false;
  }

  function handleAddToWatchlist(movie: Movie) {
    if (isWatched(watchedEntries, movie.id, movie.mediaType)) return;
    if (
      !requireAuthentication('Log in or register to add movies to your Watchlist.')
    ) {
      return;
    }

    void addLibraryWatchlist(movie)
      .then((entry) => {
        setWatchlistEntries((current) => withWatchlistEntry(current, entry));
      })
      .catch((error: unknown) => {
        setLibraryError(errorMessage(error, 'Could not add the movie to your Watchlist'));
      });
  }

  function handleRemoveFromWatchlist(movie: Movie) {
    if (!requireAuthentication('Log in or register to change your Watchlist.')) return;

    void removeLibraryWatchlist(movie)
      .then(() => {
        setWatchlistEntries((current) =>
          removeFromWatchlist(current, movie.id, movie.mediaType),
        );
      })
      .catch((error: unknown) => {
        setLibraryError(errorMessage(error, 'Could not remove the movie from your Watchlist'));
      });
  }

  function handleMarkAsWatched(movie: Movie) {
    if (!requireAuthentication('Log in or register to mark movies as watched.')) return;

    void markLibraryWatched(movie)
      .then((entry) => {
        setWatchlistEntries((current) =>
          removeFromWatchlist(current, movie.id, movie.mediaType),
        );
        setWatchedEntries((current) => withWatchedEntry(current, entry));
      })
      .catch((error: unknown) => {
        setLibraryError(errorMessage(error, 'Could not mark the movie as watched'));
      });
  }

  function handleRemoveFromWatched(movie: Movie) {
    if (!requireAuthentication('Log in or register to change your Watched list.')) return;

    void removeLibraryWatched(movie)
      .then(() => {
        setWatchedEntries((current) => removeWatched(current, movie.id, movie.mediaType));
      })
      .catch((error: unknown) => {
        setLibraryError(errorMessage(error, 'Could not remove the movie from Watched'));
      });
  }

  function handleRetry() {
    setMoviesStatus({ state: 'loading' });
    setFeaturedSeed(Math.random());
    setReloadToken((value) => value + 1);
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage === moviePage) return;
    if (moviesStatus.state === 'ready' && nextPage > moviesStatus.totalPages) return;

    setMoviesStatus({ state: 'loading' });
    setFeaturedSeed(Math.random());
    setMoviePage(nextPage);
  }

  // Changing one filter restarts pagination so a later page is never combined
  // with a different set of Discover parameters.
  function restartCatalog() {
    // The token guarantees a refetch even when the resolved query (and page)
    // is unchanged, for example when returning Home from the Movies catalog.
    setReloadToken((token) => token + 1);
    setMoviesStatus({ state: 'loading' });
    setMoviePage(1);
    setFeaturedSeed(Math.random());
  }

  // Changing one year boundary clamps the other so the minimum can never pass
  // the maximum. An empty field removes that boundary.
  function handleYearFromChange(value: string) {
    const next = sanitizeYearInput(value);
    setYearFrom(next);
    restartCatalog();

    const from = parseFilterYear(next, yearRange.min, yearRange.max);
    const to = parseFilterYear(yearTo, yearRange.min, yearRange.max);
    if (from !== null && to !== null && from > to) setYearTo(next);
  }

  function handleYearToChange(value: string) {
    const next = sanitizeYearInput(value);
    setYearTo(next);
    restartCatalog();

    const from = parseFilterYear(yearFrom, yearRange.min, yearRange.max);
    const to = parseFilterYear(next, yearRange.min, yearRange.max);
    if (from !== null && to !== null && to < from) setYearFrom(next);
  }

  // Ratings are kept as text so the inputs can be cleared while typing and a
  // decimal like "8.5" is not lost after the ".". Values are clamped on blur.
  function handleMinRatingChange(value: string) {
    setMinRatingInput(value);
    restartCatalog();

    const parsed = parseRatingInput(value);
    if (parsed !== null && parsed > maxRating) setMaxRatingInput(value);
  }

  function handleMaxRatingChange(value: string) {
    setMaxRatingInput(value);
    restartCatalog();

    const parsed = parseRatingInput(value);
    if (parsed !== null && parsed < minRating) setMinRatingInput(value);
  }

  function normalizeMinRating() {
    const parsed = parseRatingInput(minRatingInput);
    if (parsed !== null) setMinRatingInput(String(parsed));
  }

  function normalizeMaxRating() {
    const parsed = parseRatingInput(maxRatingInput);
    if (parsed !== null) setMaxRatingInput(String(parsed));
  }

  function handleGenreChange(value: string) {
    setGenreFilter(value);
    restartCatalog();
  }

  function handleCountryChange(value: string) {
    setCountryFilter(value);
    restartCatalog();
  }

  function handleClearFilters() {
    setYearFrom('');
    setYearTo('');
    setGenreFilter(ALL_FILTER);
    setCountryFilter(ALL_FILTER);
    setCountrySearch('');
    setMinRatingInput(String(MIN_RATING));
    setMaxRatingInput(String(MAX_RATING));
    setSortBy(DEFAULT_SORT);
    restartCatalog();
  }

  function resetCatalog() {
    setSearchInput('');
    setActiveSearch('');
    setMoviePage(1);
    setFeaturedSeed(Math.random());
  }

  function handleOpenMovie(movie: Movie) {
    if (authUser) {
      void recordLibraryHistory(movie).catch(() => {
        // A history write failure must not block the details view.
      });
    }

    setAccountOpen(false);
    setSelectedMedia({ id: movie.id, mediaType: movie.mediaType ?? 'movie' });
    setDetailsReloadToken(0);
    setMovieDetailsStatus({ state: 'loading' });
    setSelectedTrailerKey(null);
  }

  function handleCloseMovie() {
    setSelectedMedia(null);
    setMovieDetailsStatus({ state: 'loading' });
    setDetailsReloadToken(0);
  }

  // Desktop keeps its original Movies/Watchlist/Watched tabs. Movies returns to
  // the Discover view with a fresh random featured movie.
  function handleSelectView(nextView: View) {
    if (selectedMedia !== null) handleCloseMovie();

    if (nextView === 'movies') {
      setView('movies');
      setSection('home');
      setCatalogCategory('movies');
      resetCatalog();
      return;
    }

    setView(nextView);
    setSection('library');
  }

  // The mobile bottom navigation selects a real catalog. Search, filters and
  // sorting carry over; only pagination restarts for the new Discover query.
  function handleSelectSection(nextSection: Section) {
    if (selectedMedia !== null) handleCloseMovie();

    if (nextSection === 'library') {
      setSection('library');
      if (view !== 'watchlist' && view !== 'watched') setView('watchlist');
      return;
    }

    setSection(nextSection);
    setView('movies');
    setCatalogCategory(catalogCategoryForSection(nextSection));
    restartCatalog();
    setFiltersOpen(false);
  }

  // The desktop filter control shares catalog state with the mobile bottom
  // navigation, but deliberately keeps the current search, filters and sorting.
  // Every choice leaves Home, so the featured trailer stays Home-only.
  function handleSelectCatalogType(nextCategory: CatalogCategory) {
    if (nextCategory === catalogCategory) return;

    setView('movies');
    setSection(nextCategory);
    setCatalogCategory(nextCategory);
    restartCatalog();
  }

  function handleSelectLibraryTab(nextView: View) {
    if (selectedMedia !== null) handleCloseMovie();
    setSection('library');
    setView(nextView);
  }

  // The logo returns to Home from details, other sections, search results or a
  // later page of the catalog.
  function handleGoHome() {
    if (selectedMedia !== null) handleCloseMovie();
    setAccountOpen(false);
    setPasswordResetOpen(false);
    setConfirmEmailKind(null);
    if (window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
    resetCatalog();
    setView('movies');
    setSection('home');
    setCatalogCategory('movies');
    setFiltersOpen(false);
  }

  function handleOpenPasswordResetFromLink() {
    setPasswordResetOpen(false);
    if (window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
    setAuthPage('signin');
  }

  async function handleConfirmEmailDone() {
    const kind = confirmEmailKind;
    setConfirmEmailKind(null);
    if (window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
    if (kind === 'verification') {
      setAuthPage('signin');
      return;
    }
    try {
      const updated = await fetchCurrentUser();
      if (updated) setAuthUser(updated);
    } catch {
      // Keep the current view if the profile refresh fails.
    }
  }

  function handleOpenAuth(mode: AuthMode) {
    setLibraryError(null);
    setAuthRequiredMessage(null);
    setAccountOpen(false);
    setPasswordResetOpen(false);
    setConfirmEmailKind(null);
    setAuthPage(mode);
  }

  function handleOpenAccount() {
    setLibraryError(null);
    setAuthRequiredMessage(null);
    setAuthPage(null);
    setAccountOpen(true);
  }

  function handleAccountDeleted() {
    setAuthUser(null);
    setAuthStatus('guest');
    setWatchlistEntries([]);
    setWatchedEntries([]);
    setLibraryError(null);
    setAuthRequiredMessage(null);
    setAccountOpen(false);
    setAuthPage(null);
  }

  async function handleAuthSubmit(values: RegistrationInput): Promise<string | void> {
    setLibraryError(null);
    setAuthRequiredMessage(null);

    if (authPage === 'signup') {
      return registerUser(values);
    }

    const user = await loginUser({ email: values.email, password: values.password });
    setAuthUser(user);
    setAuthStatus('authenticated');

    try {
      const data = await fetchLibrary();
      setWatchlistEntries(data.watchlist);
      setWatchedEntries(data.watched);
    } catch (error: unknown) {
      setWatchlistEntries([]);
      setWatchedEntries([]);
      setLibraryError(errorMessage(error, 'Could not load your saved library'));
    }

    setAuthPage(null);
  }

  async function handleLogout() {
    try {
      await logoutUser();
    } catch {
      // The local signed-out state is still correct if the request fails.
    }
    setAuthUser(null);
    setAuthStatus('guest');
    setWatchlistEntries([]);
    setWatchedEntries([]);
    setLibraryError(null);
    setAuthRequiredMessage(null);
    setAccountOpen(false);
    setAuthPage(null);
  }

  function handleRetryDetails() {
    if (selectedMedia === null) return;
    setDetailsReloadToken((value) => value + 1);
    setMovieDetailsStatus({ state: 'loading' });
  }

  const pageMovies = moviesStatus.state === 'ready' ? moviesStatus.movies : [];
  const minRating = parseRatingInput(minRatingInput) ?? MIN_RATING;
  const maxRating = parseRatingInput(maxRatingInput) ?? MAX_RATING;
  // The default 0–10 range means "all ratings", including movies without a rating.
  const ratingRangeActive = minRating > MIN_RATING || maxRating < MAX_RATING;
  const yearFilterActive = yearFrom !== '' || yearTo !== '';
  const catalogFiltersActive =
    yearFilterActive ||
    genreFilter !== ALL_FILTER ||
    countryFilter !== ALL_FILTER ||
    ratingRangeActive;

  // Sorting stays client-side over the page returned by TMDB Discover. Every
  // other filter has already been applied by the backend.
  const visibleMovies = sortMovies(pageMovies, sortBy);

  const genreFilterOptions = genreOptions.map((option) => option.name);
  const countryFilterOptions = countryOptions.map((option) => option.name);
  // Keep a selected value selectable even if metadata is temporarily unavailable.
  const visibleGenreOptions =
    genreFilter === ALL_FILTER || genreFilterOptions.includes(genreFilter)
      ? genreFilterOptions
      : [...genreFilterOptions, genreFilter].sort((left, right) => left.localeCompare(right));
  const visibleCountryNames =
    countryFilter === ALL_FILTER || countryFilterOptions.includes(countryFilter)
      ? countryFilterOptions
      : [...countryFilterOptions, countryFilter].sort((left, right) => left.localeCompare(right));
  const countrySearchTerm = countrySearch.trim().toLowerCase();
  const visibleCountryOptions = visibleCountryNames.filter(
    (country) =>
      countrySearchTerm === '' ||
      country.toLowerCase().includes(countrySearchTerm) ||
      country === countryFilter,
  );

  // Prefer entries with artwork so the backdrop/poster fallback stays
  // meaningful. The seed changes on Home navigation, retry and pagination, so
  // the banner shows a new pick without an extra catalog request.
  const featuredCandidates =
    section === 'home' && moviesStatus.state === 'ready'
      ? moviesStatus.movies.filter((movie) => movie.backdropUrl || movie.posterUrl)
      : [];
  const featuredPool =
    featuredCandidates.length > 0 ? featuredCandidates : moviesStatus.state === 'ready' ? moviesStatus.movies : [];
  const featuredMovie =
    section === 'home' && featuredPool.length > 0
      ? featuredPool[Math.min(featuredPool.length - 1, Math.floor(featuredSeed * featuredPool.length))]
      : undefined;

  const showSearch =
    authPage === null &&
    !accountOpen &&
    !passwordResetOpen &&
    selectedMedia === null &&
    view === 'movies';
  const isHomeCatalog = section === 'home';
  const catalogCopy = sectionCopy(section);
  const detailsMovie =
    movieDetailsStatus.state === 'ready' ? movieDetailsStatus.movie : undefined;
  const trailerOptions = selectTrailerOptions(detailsMovie?.videos);
  const activeTrailerKey = trailerOptions.some(
    (trailer) => trailer.key === selectedTrailerKey,
  )
    ? selectedTrailerKey
    : (trailerOptions[0]?.key ?? null);
  const activeTrailer =
    trailerOptions.find((trailer) => trailer.key === activeTrailerKey) ?? null;
  const detailsBackdropTrailer = prefersReducedMotion
    ? null
    : selectBackgroundTrailer(detailsMovie?.videos);
  const featuredTrailerVideo =
    featuredMovie &&
    featuredTrailer?.id === featuredMovie.id &&
    featuredTrailer.mediaType === (featuredMovie.mediaType ?? 'movie')
      ? featuredTrailer.video
      : null;

  // The Discover banner needs the featured movie's trailer, which is only
  // available from the details endpoint. It is fetched once per featured movie
  // and only while the banner is actually shown.
  useEffect(() => {
    if (!showSearch || activeSearch !== '' || !featuredMovie || prefersReducedMotion) {
      return;
    }

    const { id, mediaType = 'movie' } = featuredMovie;
    // Avoid refetching when this featured movie's trailer is already known.
    if (featuredTrailer?.id === id && featuredTrailer.mediaType === mediaType) return;

    const controller = new AbortController();

    fetchMovieDetails(id, controller.signal, mediaType)
      .then((movie) => {
        if (controller.signal.aborted) return;
        const video = selectBackgroundTrailer(movie.videos);
        if (video) setFeaturedTrailer({ id, mediaType, video });
      })
      .catch(() => {
        // The poster/backdrop fallback stays visible when the lookup fails.
      });

    return () => controller.abort();
  }, [activeSearch, featuredMovie, featuredTrailer, prefersReducedMotion, showSearch]);

  return (
    <div className="min-h-screen bg-graphite text-ink">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-graphite-deep/85 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleGoHome}
              className={`flex w-fit items-center gap-3 rounded-lg ${FOCUS_RING}`}
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-graphite-deep shadow-glow"
              >
                <CameraIcon className="h-5 w-5" />
              </span>
              <span className="text-lg font-bold tracking-tight text-ink">MovieNote</span>
            </button>

            <nav
              aria-label="Main navigation"
              className="hidden items-center gap-1 rounded-full border border-line/70 bg-card/60 p-1 lg:flex"
            >
              <button
                type="button"
                onClick={() => handleSelectView('movies')}
                aria-pressed={view === 'movies'}
                className={navButtonClasses(view === 'movies')}
              >
                Movies
              </button>
              <button
                type="button"
                onClick={() => handleSelectView('watchlist')}
                aria-pressed={view === 'watchlist'}
                className={navButtonClasses(view === 'watchlist')}
              >
                Watchlist ({watchlistEntries.length})
              </button>
              <button
                type="button"
                onClick={() => handleSelectView('watched')}
                aria-pressed={view === 'watched'}
                className={navButtonClasses(view === 'watched')}
              >
                Watched ({watchedEntries.length})
              </button>
            </nav>

            <div className="flex items-center gap-3">
              {authStatus !== 'checking' && authPage === null && (
                <div className="flex shrink-0 items-center gap-3">
                  {authUser ? (
                    <>
                      <button
                        type="button"
                        onClick={handleOpenAccount}
                        aria-label="Open My Account"
                        className={`flex flex-col items-center gap-1 rounded-lg px-1 py-1 ${FOCUS_RING}`}
                      >
                        <UserAvatar user={authUser} sizeClass="h-9 w-9" />
                        <span className="max-w-[7rem] truncate text-[0.7rem] font-medium leading-none text-muted">
                          Hi, {authUser.firstName}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className={`${SECONDARY_BUTTON} shrink-0 px-3 py-1.5 text-xs`}
                      >
                        Log out
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenAuth('signin')}
                        className={`${SECONDARY_BUTTON} shrink-0 px-3 py-1.5 text-xs`}
                      >
                        Sign in
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenAuth('signup')}
                        className={`${PRIMARY_BUTTON} shrink-0 px-3 py-1.5 text-xs`}
                      >
                        Sign up
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {showSearch && (
            <div className="mt-4 flex items-center justify-between gap-3 lg:hidden">
              <button
                type="button"
                aria-expanded={filtersOpen}
                aria-controls="movie-filters"
                onClick={() => setFiltersOpen((open) => !open)}
                className={`${SECONDARY_BUTTON} h-10 shrink-0 px-3`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  className="h-4 w-4"
                >
                  <path d="M3 5h14M6 10h8M9 15h2" />
                </svg>
                Filters
              </button>
              <div role="search" className="relative w-40 shrink-0 sm:w-44">
                <label htmlFor="movie-search-mobile" className="sr-only">
                  Search by title
                </label>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                >
                  <circle cx="9" cy="9" r="5.5" />
                  <path d="M13.5 13.5L17 17" />
                </svg>
                <input
                  id="movie-search-mobile"
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search movies"
                  className={`w-full rounded-full border border-line bg-card/80 py-2 pr-4 pl-10 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${FOCUS_RING}`}
                />
              </div>
            </div>
          )}
        </div>
      </header>

      {showSearch && (
        <div className="border-b border-line/70 bg-graphite-deep/60">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 md:py-5 lg:py-4">
            <div className="mb-3 hidden items-center justify-between gap-3 md:mb-4 lg:flex">
              <button
                type="button"
                aria-expanded={filtersOpen}
                aria-controls="movie-filters"
                onClick={() => setFiltersOpen((open) => !open)}
                className={`${SECONDARY_BUTTON} h-9 px-3 md:h-10 md:px-4`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  className="h-4 w-4"
                >
                  <path d="M3 5h14M6 10h8M9 15h2" />
                </svg>
                Filters
              </button>

              <div className="flex items-center gap-3">
                {catalogFiltersActive && (
                  <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent md:px-3 md:py-1.5">
                    Active
                  </span>
                )}
                <div role="search" className="relative w-52 xl:w-56">
                  <label htmlFor="movie-search" className="sr-only">
                    Search by title
                  </label>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                  >
                    <circle cx="9" cy="9" r="5.5" />
                    <path d="M13.5 13.5L17 17" />
                  </svg>
                  <input
                    id="movie-search"
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search movies"
                    className={`w-full rounded-full border border-line bg-card/80 py-2 pr-4 pl-10 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${FOCUS_RING}`}
                  />
                </div>
              </div>
            </div>

            {filtersOpen && catalogFiltersActive && (
              <div className="mb-3 flex justify-end lg:hidden">
                <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent">
                  Active
                </span>
              </div>
            )}

            <div id="movie-filters" className={filtersOpen ? 'block' : 'hidden'}>
              {/* Desktop gets the same catalog choice as the mobile bottom
                  navigation, inside the collapsible filter panel. */}
              <div className="mb-4 hidden items-center gap-3 border-b border-line/50 pb-4 lg:flex">
                <label htmlFor="content-type" className={FILTER_GROUP_LABEL}>
                  Content type
                </label>
                <select
                  id="content-type"
                  value={catalogCategory}
                  onChange={(event) =>
                    handleSelectCatalogType(event.target.value as CatalogCategory)
                  }
                  className={`${FILTER_SELECT} h-10`}
                >
                  <option value="movies">Movies</option>
                  <option value="animation">Animation</option>
                  <option value="series">Series</option>
                </select>
              </div>

              <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:gap-3 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.9fr)_minmax(0,1.45fr)_minmax(0,0.95fr)] xl:items-end">
              <YearRangeFilter
                from={yearFrom}
                to={yearTo}
                min={yearRange.min}
                max={yearRange.max}
                onFromChange={handleYearFromChange}
                onToChange={handleYearToChange}
              />

              <div className={FILTER_LABEL}>
                <label htmlFor="filter-genre">Genre</label>
                <select
                  id="filter-genre"
                  value={genreFilter}
                  onChange={(event) => handleGenreChange(event.target.value)}
                  className={`${FILTER_SELECT} h-10 w-full`}
                >
                  <option value={ALL_FILTER}>All genres</option>
                  {visibleGenreOptions.map((genre) => (
                    <option key={genre} value={genre}>
                      {genre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="filter-country" className={FILTER_GROUP_LABEL}>
                  Country
                </label>
                <div className="grid min-w-0 grid-cols-1 overflow-hidden rounded-lg border border-line bg-card/40 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                  <input
                    id="filter-country-search"
                    type="search"
                    aria-label="Search countries"
                    placeholder="Find a country"
                    value={countrySearch}
                    onChange={(event) => setCountrySearch(event.target.value)}
                    className="h-10 w-full min-w-0 border-0 border-b border-line bg-card px-3 py-2 text-sm font-medium text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-accent/50 sm:border-r sm:border-b-0"
                  />
                  <select
                    id="filter-country"
                    value={countryFilter}
                    onChange={(event) => handleCountryChange(event.target.value)}
                    className="dropdown-select h-10 w-full min-w-0 border-0 bg-card px-3 py-2 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-inset focus:ring-accent/50"
                  >
                    <option value={ALL_FILTER}>All countries</option>
                    {visibleCountryOptions.map((country) => (
                      <option key={country} value={country}>
                        {country}
                      </option>
                    ))}
                    {visibleCountryOptions.length === 0 && countrySearchTerm !== '' && (
                      <option value="" disabled>
                        No matching countries
                      </option>
                    )}
                  </select>
                </div>
              </div>

              <div className={FILTER_LABEL}>
                <label htmlFor="sort-by">Sort by</label>
                <select
                  id="sort-by"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as SortOption)}
                  className={`${FILTER_SELECT} h-10 w-full`}
                >
                  <option value="rating">Rating (highest first)</option>
                  <option value="releaseDate">Release Date (newest first)</option>
                  <option value="title">Title (A–Z)</option>
                </select>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-line/50 pt-4 md:flex-row md:items-end md:justify-between">
              <RatingRangeFilter
                minInput={minRatingInput}
                maxInput={maxRatingInput}
                min={minRating}
                max={maxRating}
                onMinInputChange={handleMinRatingChange}
                onMaxInputChange={handleMaxRatingChange}
                onMinBlur={normalizeMinRating}
                onMaxBlur={normalizeMaxRating}
              />

              <button type="button" onClick={handleClearFilters} className={`${SECONDARY_BUTTON} h-10 self-start md:self-auto`}>
                Clear Filters
              </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 pt-8 pb-28 sm:px-6 lg:pb-16">
        {authRequiredMessage && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-ink"
          >
            <p>{authRequiredMessage}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleOpenAuth('signin')}
                className={SECONDARY_BUTTON}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => handleOpenAuth('signup')}
                className={PRIMARY_BUTTON}
              >
                Sign up
              </button>
            </div>
          </div>
        )}
        {confirmEmailKind !== null ? (
          <ConfirmEmailPage
            kind={confirmEmailKind}
            token={linkToken}
            onBack={handleGoHome}
            onDone={() => void handleConfirmEmailDone()}
          />
        ) : passwordResetOpen ? (
          <ResetPasswordPage
            token={linkToken}
            onBack={handleGoHome}
            onDone={handleOpenPasswordResetFromLink}
          />
        ) : authPage !== null ? (
          <AuthPage
            key={authPage}
            mode={authPage}
            onModeChange={setAuthPage}
            onBack={() => setAuthPage(null)}
            onSubmit={handleAuthSubmit}
          />
        ) : accountOpen && authUser ? (
          <MyAccountPage
            user={authUser}
            onBack={() => setAccountOpen(false)}
            onUserChange={(user) => setAuthUser(user)}
            onAccountDeleted={handleAccountDeleted}
          />
        ) : selectedMedia === null ? (
          view === 'movies' ? (
            <>
              {catalogCopy.title && (
                <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                  {catalogCopy.title}
                </h1>
              )}

              {section === 'home' && activeSearch === '' && featuredMovie && (
                <HeroBanner
                  movie={featuredMovie}
                  trailer={featuredTrailerVideo}
                  onOpen={handleOpenMovie}
                />
              )}

              <section
                aria-labelledby="movies-heading"
                className={isHomeCatalog ? 'mt-12' : 'mt-9'}
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="movies-heading"
                      className={`${isHomeCatalog ? 'text-xl' : 'text-2xl'} font-semibold tracking-tight text-ink`}
                    >
                      {catalogCopy.heading}
                    </h2>
                    <p className="mt-1 text-sm text-muted">
                      {activeSearch
                        ? `Results for “${activeSearch}”`
                        : section === 'animation'
                          ? 'Popular animated movies'
                          : section === 'series'
                            ? 'Popular Series'
                            : 'Popular right now'}
                    </p>
                  </div>
                  {moviesStatus.state === 'ready' && (
                    <p
                      aria-live="polite"
                      className="rounded-full border border-line bg-card/60 px-3 py-1 text-xs font-medium text-muted"
                    >
                      {formatMovieCount(visibleMovies.length)}
                    </p>
                  )}
                </div>

                {moviesStatus.state === 'loading' && (
                  <>
                    <div
                      role="status"
                      aria-live="polite"
                      className="mt-6 flex items-center gap-3 rounded-xl border border-line/70 bg-card/60 px-5 py-4"
                    >
                      <span
                        aria-hidden="true"
                        className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent"
                      />
                      <div>
                        <p className="text-base font-medium text-ink">Loading movies…</p>
                        <p className="text-sm text-muted">Fetching the latest movie list.</p>
                      </div>
                    </div>
                    <div aria-hidden="true" className={MOVIE_GRID}>
                      {Array.from({ length: 8 }).map((_, index) => (
                        <MovieCardSkeleton key={index} />
                      ))}
                    </div>
                  </>
                )}

                {moviesStatus.state === 'error' && (
                  <div
                    role="alert"
                    className="mt-6 rounded-xl border border-red-500/30 bg-red-500/5 p-6 sm:p-8"
                  >
                    <p className="text-lg font-semibold text-red-200">Could not load movies</p>
                    <p className="mt-2 text-sm text-red-100/80">
                      Something went wrong while loading the movie list.
                    </p>
                    <p className="mt-2 text-xs text-red-100/70">Details: {moviesStatus.message}</p>
                    <button type="button" onClick={handleRetry} className={`${PRIMARY_BUTTON} mt-5`}>
                      Try again
                    </button>
                  </div>
                )}

                {moviesStatus.state === 'ready' && moviesStatus.movies.length === 0 && (
                  <EmptyState
                    kind="movies"
                    title={
                      catalogFiltersActive
                        ? 'No movies match your filters'
                        : activeSearch
                          ? `No results for “${activeSearch}”`
                          : 'No movies available'
                    }
                    description={
                      catalogFiltersActive
                        ? 'Try changing the year, genre, country or rating, or clear the filters to see more movies.'
                        : activeSearch
                          ? 'No movie title matches your search. Try a different title or clear the search.'
                          : 'There are no movies to show right now. Please check back later.'
                    }
                  />
                )}

                {moviesStatus.state === 'ready' && visibleMovies.length > 0 && (
                  <>
                    <ul className={MOVIE_GRID}>
                      {visibleMovies.map((movie) => (
                        <MovieGridCard
                          key={`${movie.mediaType ?? 'movie'}-${movie.id}`}
                          movie={movie}
                          inWatchlist={isInWatchlist(
                            watchlistEntries,
                            movie.id,
                            movie.mediaType,
                          )}
                          watched={isWatched(watchedEntries, movie.id, movie.mediaType)}
                          onOpen={handleOpenMovie}
                          onAddToWatchlist={handleAddToWatchlist}
                          onRemoveFromWatchlist={handleRemoveFromWatchlist}
                        />
                      ))}
                    </ul>
                    {moviesStatus.totalPages > 1 && (
                      <nav
                        aria-label="Movie pages"
                        className="mt-10 flex flex-wrap items-center justify-center gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => handlePageChange(moviePage - 1)}
                          disabled={moviePage <= 1}
                          className={SECONDARY_BUTTON}
                        >
                          Previous page
                        </button>
                        <p
                          aria-live="polite"
                          className="rounded-full border border-line bg-card/60 px-4 py-2 text-sm text-muted"
                        >
                          Page {moviePage} of {moviesStatus.totalPages}
                        </p>
                        <button
                          type="button"
                          onClick={() => handlePageChange(moviePage + 1)}
                          disabled={moviePage >= moviesStatus.totalPages}
                          className={SECONDARY_BUTTON}
                        >
                          Next page
                        </button>
                      </nav>
                    )}
                  </>
                )}
              </section>
            </>
          ) : (
            <>
              <nav
                aria-label="Library sections"
                className="mb-5 grid grid-cols-3 gap-1.5 lg:hidden md:mb-6"
              >
                <button
                  type="button"
                  aria-label="Movies tab"
                  aria-pressed={false}
                  onClick={() => handleSelectView('movies')}
                  className={`${navButtonClasses(false)} min-w-0 justify-center px-1.5 text-[0.7rem] sm:text-xs`}
                >
                  Movies
                </button>
                <button
                  type="button"
                  aria-label="Watchlist tab"
                  aria-current={view === 'watchlist' ? 'page' : undefined}
                  onClick={() => handleSelectLibraryTab('watchlist')}
                  className={`${navButtonClasses(view === 'watchlist')} min-w-0 justify-center px-1.5 text-[0.7rem] sm:text-xs`}
                >
                  Watchlist
                </button>
                <button
                  type="button"
                  aria-label="Watched tab"
                  aria-current={view === 'watched' ? 'page' : undefined}
                  onClick={() => handleSelectLibraryTab('watched')}
                  className={`${navButtonClasses(view === 'watched')} min-w-0 justify-center px-1.5 text-[0.7rem] sm:text-xs`}
                >
                  Watched
                </button>
              </nav>

              {libraryError && (
                <p
                  role="alert"
                  className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-200"
                >
                  {libraryError}
                </p>
              )}
              {view === 'watchlist' ? (
            <section aria-labelledby="watchlist-heading">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2
                    id="watchlist-heading"
                    className="text-xl font-semibold tracking-tight text-ink sm:text-2xl"
                  >
                    Watchlist
                  </h2>
                  <p className="mt-1 text-sm text-muted">Movies you plan to watch next.</p>
                </div>
                <p
                  aria-live="polite"
                  className="rounded-full border border-line bg-card/60 px-3 py-1 text-xs font-medium text-muted"
                >
                  {formatMovieCount(watchlistEntries.length)}
                </p>
              </div>

              {watchlistEntries.length === 0 ? (
                <EmptyState
                  kind="watchlist"
                  title="Your Watchlist is empty"
                  description={
                    authUser
                      ? 'Add movies you want to watch so you can find them here later.'
                      : 'Log in or register to add movies you want to watch.'
                  }
                />
              ) : (
                <ul className={MOVIE_GRID}>
                  {watchlistEntries.map((entry) => (
                    <SavedMovieCard
                      key={`${entry.movie.mediaType ?? 'movie'}-${entry.movieId}`}
                      movie={entry.movie}
                      kind="watchlist"
                      onOpen={handleOpenMovie}
                      onMarkAsWatched={handleMarkAsWatched}
                      onRemove={handleRemoveFromWatchlist}
                    />
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <section aria-labelledby="watched-heading">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2
                    id="watched-heading"
                    className="text-xl font-semibold tracking-tight text-ink sm:text-2xl"
                  >
                    Watched
                  </h2>
                  <p className="mt-1 text-sm text-muted">Movies you have already seen.</p>
                </div>
                <p
                  aria-live="polite"
                  className="rounded-full border border-line bg-card/60 px-3 py-1 text-xs font-medium text-muted"
                >
                  {formatMovieCount(watchedEntries.length)}
                </p>
              </div>

              {watchedEntries.length === 0 ? (
                <EmptyState
                  kind="watched"
                  title="No watched movies yet"
                  description={
                    authUser
                      ? 'Movies you mark as watched will appear here.'
                      : 'Log in or register to keep track of movies you have watched.'
                  }
                />
              ) : (
                <ul className={MOVIE_GRID}>
                  {watchedEntries.map((entry) => (
                    <SavedMovieCard
                      key={`${entry.movie.mediaType ?? 'movie'}-${entry.movieId}`}
                      movie={entry.movie}
                      kind="watched"
                      watchedAt={entry.watchedAt}
                      onOpen={handleOpenMovie}
                      onRemove={handleRemoveFromWatched}
                    />
                  ))}
                </ul>
              )}
            </section>
              )}
            </>
          )
        ) : (
          <section aria-labelledby="movie-details-heading">
            <button type="button" onClick={handleCloseMovie} className={SECONDARY_BUTTON}>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <path d="M15 10H5M9 6l-4 4 4 4" />
              </svg>
              Back to movies
            </button>

            {movieDetailsStatus.state === 'loading' && (
              <div role="status" aria-live="polite" className="mt-6 rounded-2xl border border-line/70 bg-card p-6 shadow-card sm:p-8">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent"
                  />
                  <div>
                    <p className="text-lg font-medium text-ink">Loading movie details…</p>
                    <p className="mt-1 text-sm text-muted">Fetching the selected movie.</p>
                  </div>
                </div>
                <div aria-hidden="true" className="mt-6 grid gap-6 md:grid-cols-[220px_1fr]">
                  <div className="aspect-[2/3] w-40 animate-pulse rounded-xl bg-raised sm:w-48 md:w-full" />
                  <div className="space-y-4">
                    <div className="h-4 w-24 animate-pulse rounded bg-raised" />
                    <div className="h-8 w-2/3 animate-pulse rounded bg-raised" />
                    <div className="h-4 w-1/2 animate-pulse rounded bg-raised" />
                    <div className="h-24 w-full animate-pulse rounded bg-raised" />
                  </div>
                </div>
              </div>
            )}

            {movieDetailsStatus.state === 'error' && (
              <div role="alert" className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/5 p-6 sm:p-8">
                <p className="text-lg font-semibold text-red-200">Could not load movie details</p>
                <p className="mt-2 text-sm text-red-100/80">
                  Something went wrong while loading this movie.
                </p>
                <p className="mt-2 text-xs text-red-100/70">Details: {movieDetailsStatus.message}</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="button" onClick={handleRetryDetails} className={PRIMARY_BUTTON}>
                    Try again
                  </button>
                  <button type="button" onClick={handleCloseMovie} className={SECONDARY_BUTTON}>
                    Back to movies
                  </button>
                </div>
              </div>
            )}

            {movieDetailsStatus.state === 'ready' && (
              <article className="mt-6 overflow-hidden rounded-2xl border border-line/70 bg-card shadow-card">
                <div
                  ref={detailsMediaRef}
                  className="relative min-h-[560px] overflow-hidden sm:min-h-[680px] lg:min-h-[760px]"
                >
                  <div className="absolute inset-0 h-full w-full">
                    {detailsBackdropTrailer && detailsMediaInView ? (
                      <TrailerBackdrop
                        title={movieDetailsStatus.movie.title}
                        trailer={detailsBackdropTrailer}
                      />
                    ) : movieDetailsStatus.movie.backdropUrl ? (
                      <img
                        src={movieDetailsStatus.movie.backdropUrl}
                        alt={`${movieDetailsStatus.movie.title} backdrop`}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : movieDetailsStatus.movie.posterUrl ? (
                      <img
                        src={movieDetailsStatus.movie.posterUrl}
                        alt={`${movieDetailsStatus.movie.title} backdrop`}
                        loading="lazy"
                        className="h-full w-full scale-110 object-cover blur-sm"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-raised via-card to-graphite-deep" />
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-card via-card/65 to-card/10"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-r from-card/75 via-card/25 to-transparent"
                    />
                  </div>

                  <div className="relative z-10 px-5 pt-8 pb-8 sm:px-8 sm:pt-12 sm:pb-10 lg:px-10 lg:pt-16 lg:pb-12">
                    <div className="grid gap-6 md:grid-cols-[220px_1fr] lg:grid-cols-[260px_1fr] lg:gap-10">
                      <div className="mx-auto w-40 sm:w-48 md:mx-0 md:w-full">
                        <PosterFrame
                          movie={movieDetailsStatus.movie}
                          zoomOnHover={false}
                          className="aspect-[2/3] rounded-xl border border-line/70 shadow-card"
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="text-xs font-semibold tracking-[0.25em] text-accent uppercase">
                          {movieDetailsStatus.movie.mediaType === 'tv'
                            ? 'TV details'
                            : 'Movie details'}
                        </p>
                        <h2
                          id="movie-details-heading"
                          className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl"
                        >
                          {movieDetailsStatus.movie.title}
                        </h2>

                        {movieDetailsStatus.movie.genres &&
                          movieDetailsStatus.movie.genres.length > 0 && (
                            <p className="mt-2 text-sm text-muted">
                              {movieDetailsStatus.movie.genres.join(' · ')}
                            </p>
                          )}

                        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                          <span className="inline-flex items-center rounded-md border border-line/70 bg-graphite-deep/70 px-2.5 py-1 font-medium text-ink">
                            {formatReleaseYear(movieDetailsStatus.movie.releaseYear)}
                          </span>
                          <span className="inline-flex items-center rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1 font-semibold text-accent">
                            {formatRating(movieDetailsStatus.movie.rating)}
                          </span>
                          {formatRuntime(movieDetailsStatus.movie.runtime) && (
                            <span className="inline-flex items-center rounded-md border border-line/70 bg-graphite-deep/70 px-2.5 py-1 font-medium text-ink">
                              {formatRuntime(movieDetailsStatus.movie.runtime)}
                            </span>
                          )}
                        </div>

                        <div className="mt-5 flex flex-wrap items-center gap-3">
                          {isWatched(
                            watchedEntries,
                            movieDetailsStatus.movie.id,
                            movieDetailsStatus.movie.mediaType,
                          ) ? (
                            <span className={NEUTRAL_BADGE}>Watched</span>
                          ) : isInWatchlist(
                            watchlistEntries,
                            movieDetailsStatus.movie.id,
                            movieDetailsStatus.movie.mediaType,
                          ) ? (
                            <>
                              <span className={ACCENT_BADGE}>In Watchlist</span>
                              <button
                                type="button"
                                onClick={() => handleMarkAsWatched(movieDetailsStatus.movie)}
                                className={PRIMARY_BUTTON}
                              >
                                Mark as watched
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveFromWatchlist(movieDetailsStatus.movie)
                                }
                                className={SECONDARY_BUTTON}
                              >
                                Remove from Watchlist
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleAddToWatchlist(movieDetailsStatus.movie)}
                                className={PRIMARY_BUTTON}
                              >
                                Add to Watchlist
                              </button>
                              {!authUser && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkAsWatched(movieDetailsStatus.movie)}
                                  className={SECONDARY_BUTTON}
                                >
                                  Mark as watched
                                </button>
                              )}
                            </>
                          )}
                        </div>

                        <div className="mt-8">
                          <h3 className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">
                            Director
                          </h3>
                          <p className="mt-2 text-base font-medium text-ink">
                            {formatDirector(movieDetailsStatus.movie.director)}
                          </p>
                        </div>

                        <div className="mt-8">
                          <h3 className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">
                            Country
                          </h3>
                        <p className="mt-2 text-base font-medium text-ink">
                          {formatCountryList(movieDetailsStatus.movie.productionCountries)}
                        </p>
                      </div>

                      <div className="mt-8">
                        <h3 className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">
                          Cast
                        </h3>
                        <CastList cast={movieDetailsStatus.movie.cast} />
                      </div>

                      <div className="mt-8">
                        <h3 className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">
                          Overview
                        </h3>
                        <p className="mt-2 max-w-3xl text-base leading-7 text-ink/85">
                          {formatOverview(movieDetailsStatus.movie.overview)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                </div>

                <div className="border-t border-line/70 px-5 py-8 sm:px-8">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">
                        Trailer
                      </h3>
                      <p className="mt-1 text-sm text-muted">
                        Watch the trailer for {movieDetailsStatus.movie.title}.
                      </p>
                    </div>

                    {trailerOptions.length > 1 && (
                      <div className={FILTER_LABEL}>
                        <label htmlFor="trailer-select">Choose trailer</label>
                        <select
                          id="trailer-select"
                          value={activeTrailerKey ?? ''}
                          onChange={(event) => setSelectedTrailerKey(event.target.value)}
                          className={FILTER_SELECT}
                        >
                          {trailerOptions.map((trailer) => (
                            <option key={trailer.key} value={trailer.key}>
                              {trailer.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {activeTrailer ? (
                    <div className="mt-4 aspect-video w-full overflow-hidden rounded-xl border border-line/70 bg-black">
                      <iframe
                        key={activeTrailer.key}
                        src={`https://www.youtube.com/embed/${activeTrailer.key}`}
                        title={`Trailer: ${activeTrailer.name}`}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl border border-dashed border-line bg-graphite-deep/50 px-5 py-8 text-center text-sm text-muted">
                      Trailer not available.
                    </p>
                  )}
                </div>
              </article>
            )}
          </section>
        )}
      </main>

      <BottomNav active={section} onSelect={handleSelectSection} />
    </div>
  );
}
