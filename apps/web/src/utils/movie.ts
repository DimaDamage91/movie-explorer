import type { SortOption } from '../constants/filters.ts';
import type { MediaType, Movie } from '../types/movie.ts';
import type { WatchlistEntry, WatchedEntry } from '../types/library.ts';

export function sameMovie(mediaType: MediaType | undefined, movieId: number, movie: Movie): boolean {
  return (movie.mediaType ?? 'movie') === (mediaType ?? 'movie') && movie.id === movieId;
}

export function isInWatchlist(
  entries: WatchlistEntry[],
  movieId: number,
  mediaType?: MediaType,
): boolean {
  return entries.some((entry) => sameMovie(mediaType, movieId, entry.movie));
}

export function removeFromWatchlist(
  entries: WatchlistEntry[],
  movieId: number,
  mediaType?: MediaType,
): WatchlistEntry[] {
  return entries.filter((entry) => !sameMovie(mediaType, movieId, entry.movie));
}

export function isWatched(
  entries: WatchedEntry[],
  movieId: number,
  mediaType?: MediaType,
): boolean {
  return entries.some((entry) => sameMovie(mediaType, movieId, entry.movie));
}

export function removeWatched(
  entries: WatchedEntry[],
  movieId: number,
  mediaType?: MediaType,
): WatchedEntry[] {
  return entries.filter((entry) => !sameMovie(mediaType, movieId, entry.movie));
}

export function withWatchlistEntry(
  entries: WatchlistEntry[],
  entry: WatchlistEntry,
): WatchlistEntry[] {
  return [...removeFromWatchlist(entries, entry.movieId, entry.movie.mediaType), entry];
}

export function withWatchedEntry(entries: WatchedEntry[], entry: WatchedEntry): WatchedEntry[] {
  return [...removeWatched(entries, entry.movieId, entry.movie.mediaType), entry];
}

// Older Watchlist/Watched entries were saved before genres, runtime and
// production countries were stored, so those entries get their metadata loaded
// once from the API.
export function needsMovieMetadata(movie: Movie): boolean {
  return (
    movie.genres === undefined ||
    movie.genres.length === 0 ||
    movie.runtime === undefined ||
    movie.runtime === null ||
    movie.productionCountries === undefined
  );
}

export function mergeMovieMetadata(movie: Movie, details: Movie | null | undefined): Movie {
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

export function mergeEntryMetadata<T extends WatchlistEntry | WatchedEntry>(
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

function releaseSortKey(movie: Movie): string {
  if (movie.releaseDate) return movie.releaseDate;
  return movie.releaseYear === null ? '' : `${movie.releaseYear}-01-01`;
}

export function sortMovies(movies: Movie[], sortBy: SortOption): Movie[] {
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
