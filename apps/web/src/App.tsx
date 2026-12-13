import { useEffect, useRef, useState } from 'react';
import { fetchMovieDetails, fetchMovies, type Movie } from './api.ts';
import {
  addToWatchlist,
  isInWatchlist,
  loadWatchlist,
  removeFromWatchlist,
  saveWatchlist,
  type WatchlistEntry,
} from './watchlist.ts';
import {
  addWatched,
  isWatched,
  loadWatched,
  removeWatched,
  saveWatched,
  type WatchedEntry,
} from './watched.ts';

// Wait for a short pause in typing so that a request is not sent for every keystroke.
const SEARCH_DEBOUNCE_MS = 300;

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

// Older Watchlist/Watched snapshots were saved before genres and runtime were
// stored, so those entries get their metadata loaded once from the API.
function needsMovieMetadata(movie: Movie): boolean {
  return (
    movie.genres === undefined ||
    movie.genres.length === 0 ||
    movie.runtime === undefined ||
    movie.runtime === null
  );
}

function mergeMovieMetadata(movie: Movie, details: Movie | null | undefined): Movie {
  // Ignore unexpected payloads, for example an error body without a movie.
  if (!details || typeof details.id !== 'number' || details.id !== movie.id) return movie;

  const genres = details.genres ?? movie.genres;
  const runtime = details.runtime ?? movie.runtime;
  const director = details.director ?? movie.director;
  const cast = details.cast ?? movie.cast;

  if (
    genres === movie.genres &&
    runtime === movie.runtime &&
    director === movie.director &&
    cast === movie.cast
  ) {
    return movie;
  }

  return { ...movie, genres, runtime, director, cast };
}

function mergeEntryMetadata<T extends WatchlistEntry | WatchedEntry>(
  entries: T[],
  details: Movie | null | undefined,
): T[] {
  if (!details || typeof details.id !== 'number') return entries;

  let changed = false;

  const next = entries.map((entry) => {
    if (entry.movieId !== details.id) return entry;

    const movie = mergeMovieMetadata(entry.movie, details);
    if (movie === entry.movie) return entry;

    changed = true;
    return { ...entry, movie };
  });

  return changed ? next : entries;
}

// Genres and runtime on the movie cards use the same formatting everywhere.
function MovieCardMeta({ movie, className = '' }: { movie: Movie; className?: string }) {
  const values = [formatGenres(movie.genres), formatRuntime(movie.runtime)].filter(
    (value): value is string => Boolean(value),
  );

  if (values.length === 0) return null;

  return (
    <p className={`text-sm text-slate-300 ${className}`}>
      {values.map((value, index) => (
        <span key={`${value}-${index}`}>
          {index > 0 && <span className="mx-2 text-slate-500">•</span>}
          <span className={index === 0 ? 'font-medium text-amber-100' : undefined}>{value}</span>
        </span>
      ))}
    </p>
  );
}

function CastList({ cast }: { cast: string[] | undefined }) {
  const members = formatCast(cast);

  if (members.length === 0) {
    return <p className="mt-2 text-base text-slate-300">No cast information available.</p>;
  }

  return (
    <ul aria-label="Cast" className="mt-3 flex flex-wrap gap-2">
      {members.map((member) => (
        <li
          key={member}
          className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-sm text-slate-200"
        >
          {member}
        </li>
      ))}
    </ul>
  );
}

type View = 'movies' | 'watchlist' | 'watched';

function formatWatchedDate(watchedAt: string): string {
  const date = new Date(watchedAt);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function App() {
  const [view, setView] = useState<View>('movies');
  const [moviesStatus, setMoviesStatus] = useState<MoviesStatus>({ state: 'loading' });
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [moviePage, setMoviePage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);

  const [selectedMovieId, setSelectedMovieId] = useState<number | null>(null);
  const [movieDetailsStatus, setMovieDetailsStatus] = useState<MovieDetailsStatus>({
    state: 'loading',
  });
  const [detailsReloadToken, setDetailsReloadToken] = useState(0);

  const [watchlistEntries, setWatchlistEntries] = useState<WatchlistEntry[]>(() => loadWatchlist());
  const [watchedEntries, setWatchedEntries] = useState<WatchedEntry[]>(() => loadWatched());
  // Movie ids that were already looked up, so a failed lookup is not retried on
  // every render and switching views does not send duplicate requests.
  const attemptedMetadata = useRef<Set<number>>(new Set());
  // One controller for all metadata lookups, cancelled only when the app unmounts
  // so a state update cannot cancel sibling requests.
  const metadataController = useRef<AbortController | null>(null);

  useEffect(() => {
    saveWatchlist(watchlistEntries);
  }, [watchlistEntries]);

  useEffect(() => {
    saveWatched(watchedEntries);
  }, [watchedEntries]);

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

  useEffect(() => {
    const controller = new AbortController();

    fetchMovies(activeSearch, moviePage, controller.signal)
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
  }, [reloadToken, activeSearch, moviePage]);

  useEffect(() => {
    if (selectedMovieId === null) return;

    const controller = new AbortController();

    fetchMovieDetails(selectedMovieId, controller.signal)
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
  }, [selectedMovieId, detailsReloadToken]);

  // Snapshots saved before genres and runtime existed are completed once, then
  // saved back so the cards (and future reloads) show the same metadata.
  useEffect(() => {
    if (view === 'movies') return;

    const entries = view === 'watchlist' ? watchlistEntries : watchedEntries;
    const missingIds = [
      ...new Set(
        entries
          .filter((entry) => needsMovieMetadata(entry.movie))
          .map((entry) => entry.movieId),
      ),
    ].filter((movieId) => !attemptedMetadata.current.has(movieId));

    if (missingIds.length === 0) return;

    metadataController.current ??= new AbortController();
    const signal = metadataController.current.signal;

    for (const movieId of missingIds) {
      attemptedMetadata.current.add(movieId);

      fetchMovieDetails(movieId, signal)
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

  function handleAddToWatchlist(movie: Movie) {
    if (isWatched(watchedEntries, movie.id)) return;
    setWatchlistEntries((current) => addToWatchlist(current, movie));
  }

  function handleRemoveFromWatchlist(movieId: number) {
    setWatchlistEntries((current) => removeFromWatchlist(current, movieId));
  }

  function handleMarkAsWatched(movie: Movie) {
    const watchedAt = new Date().toISOString();
    setWatchlistEntries((current) => removeFromWatchlist(current, movie.id));
    setWatchedEntries((current) => addWatched(current, movie, watchedAt));
  }

  function handleRemoveFromWatched(movieId: number) {
    setWatchedEntries((current) => removeWatched(current, movieId));
  }

  function handleRetry() {
    setMoviesStatus({ state: 'loading' });
    setReloadToken((value) => value + 1);
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage === moviePage) return;
    if (moviesStatus.state === 'ready' && nextPage > moviesStatus.totalPages) return;

    setMoviesStatus({ state: 'loading' });
    setMoviePage(nextPage);
  }

  function handleOpenMovie(movieId: number) {
    setSelectedMovieId(movieId);
    setDetailsReloadToken(0);
    setMovieDetailsStatus({ state: 'loading' });
  }

  function handleCloseMovie() {
    setSelectedMovieId(null);
    setMovieDetailsStatus({ state: 'loading' });
    setDetailsReloadToken(0);
  }

  function handleRetryDetails() {
    if (selectedMovieId === null) return;
    setDetailsReloadToken((value) => value + 1);
    setMovieDetailsStatus({ state: 'loading' });
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-6xl">
        <p className="text-sm font-semibold tracking-[0.2em] text-amber-300 uppercase">
          Movie Explorer
        </p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Discover movies
            </h1>
            <p className="mt-3 max-w-2xl text-base text-slate-300">
              Browse popular movies and find something to watch next.
            </p>
          </div>
        </div>

        {selectedMovieId === null ? (
          <>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setView('movies')}
                aria-pressed={view === 'movies'}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                  view === 'movies'
                    ? 'bg-amber-300 text-slate-950'
                    : 'border border-slate-700 bg-slate-900 text-slate-100 hover:border-slate-500 hover:bg-slate-800'
                }`}
              >
                Movies
              </button>
              <button
                type="button"
                onClick={() => setView('watchlist')}
                aria-pressed={view === 'watchlist'}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                  view === 'watchlist'
                    ? 'bg-amber-300 text-slate-950'
                    : 'border border-slate-700 bg-slate-900 text-slate-100 hover:border-slate-500 hover:bg-slate-800'
                }`}
              >
                Watchlist ({watchlistEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setView('watched')}
                aria-pressed={view === 'watched'}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                  view === 'watched'
                    ? 'bg-amber-300 text-slate-950'
                    : 'border border-slate-700 bg-slate-900 text-slate-100 hover:border-slate-500 hover:bg-slate-800'
                }`}
              >
                Watched ({watchedEntries.length})
              </button>
            </div>
            {view === 'movies' ? (
              <>
                <div role="search" className="mt-8 sm:max-w-md">
                  <label htmlFor="movie-search" className="block text-sm font-medium text-slate-300">
                    Search by title
                  </label>
                  <input
                    id="movie-search"
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="e.g. Inception"
                    className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                  />
                </div>

                <section aria-labelledby="movies-heading" className="mt-10">
              <div className="flex items-center justify-between gap-4">
                <h2 id="movies-heading" className="text-xl font-semibold text-white">
                  Movies
                </h2>
                {moviesStatus.state === 'ready' && (
                  <p aria-live="polite" className="text-sm text-slate-400">
                    {formatMovieCount(moviesStatus.movies.length)}
                  </p>
                )}
              </div>

              {moviesStatus.state === 'loading' && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center"
                >
                  <p className="text-lg font-medium text-slate-200">Loading movies…</p>
                  <p className="mt-2 text-sm text-slate-400">Fetching the latest movie list.</p>
                </div>
              )}

              {moviesStatus.state === 'error' && (
                <div
                  role="alert"
                  className="mt-6 rounded-2xl border border-red-900/60 bg-red-950/40 p-8"
                >
                  <p className="text-lg font-semibold text-red-200">Could not load movies</p>
                  <p className="mt-2 text-sm text-red-100/80">
                    Something went wrong while loading the movie list.
                  </p>
                  <p className="mt-2 text-xs text-red-100/70">Details: {moviesStatus.message}</p>
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="mt-5 inline-flex items-center rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                  >
                    Try again
                  </button>
                </div>
              )}

              {moviesStatus.state === 'ready' && moviesStatus.movies.length === 0 && (
                <div className="mt-6 rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
                  {activeSearch ? (
                    <>
                      <p className="text-lg font-medium text-slate-100">
                        No results for “{activeSearch}”
                      </p>
                      <p className="mt-2 text-sm text-slate-400">
                        No movie title matches your search. Try a different title or clear the search.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-lg font-medium text-slate-100">No movies available</p>
                      <p className="mt-2 text-sm text-slate-400">
                        There are no movies to show right now. Please check back later.
                      </p>
                    </>
                  )}
                </div>
              )}

              {moviesStatus.state === 'ready' && moviesStatus.movies.length > 0 && (
                <>
                  <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {moviesStatus.movies.map((movie) => {
                      const inWatchlist = isInWatchlist(watchlistEntries, movie.id);
                      const watched = isWatched(watchedEntries, movie.id);
                      return (
                        <li
                          key={movie.id}
                          className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg shadow-black/20"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenMovie(movie.id)}
                            className="group block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                            aria-label={`View details for ${movie.title}`}
                          >
                            <div className="aspect-[2/3] bg-slate-800">
                              {movie.posterUrl ? (
                                <img
                                  src={movie.posterUrl}
                                  alt={`${movie.title} poster`}
                                  className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.01]"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-slate-700 to-slate-900 px-6 text-center">
                                  <div>
                                    <p className="text-sm font-semibold tracking-wide text-slate-300 uppercase">
                                      No poster
                                    </p>
                                    <p className="mt-2 text-sm text-slate-400">{movie.title}</p>
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="p-4">
                              <div className="flex items-start justify-between gap-3">
                                <h3 className="text-lg font-semibold text-white group-hover:text-amber-200">
                                  {movie.title}
                                </h3>
                                {inWatchlist && (
                                  <span className="inline-flex shrink-0 rounded-full border border-amber-300/40 bg-amber-300/10 px-2.5 py-1 text-xs font-semibold text-amber-200">
                                    In Watchlist
                                  </span>
                                )}
                                {watched && (
                                  <span className="inline-flex shrink-0 rounded-full border border-emerald-300/40 bg-emerald-300/10 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                                    Watched
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-sm text-slate-400">
                                {formatReleaseYear(movie.releaseYear)}
                              </p>
                              <MovieCardMeta movie={movie} className="mt-2" />
                            </div>
                          </button>
                          <div className="border-t border-slate-800 px-4 py-3">
                            {watched ? (
                              <p className="text-sm text-slate-300">Watched</p>
                            ) : inWatchlist ? (
                              <button
                                type="button"
                                onClick={() => handleRemoveFromWatchlist(movie.id)}
                                aria-label={`Remove ${movie.title} from Watchlist`}
                                className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                              >
                                Remove from Watchlist
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddToWatchlist(movie)}
                                aria-label={`Add ${movie.title} to Watchlist`}
                                className="inline-flex items-center rounded-lg bg-amber-300 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                              >
                                Add to Watchlist
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {moviesStatus.totalPages > 1 && (
                    <nav
                      aria-label="Movie pages"
                      className="mt-8 flex flex-wrap items-center justify-center gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => handlePageChange(moviePage - 1)}
                        disabled={moviePage <= 1}
                        className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Previous page
                      </button>
                      <p aria-live="polite" className="text-sm text-slate-300">
                        Page {moviePage} of {moviesStatus.totalPages}
                      </p>
                      <button
                        type="button"
                        onClick={() => handlePageChange(moviePage + 1)}
                        disabled={moviePage >= moviesStatus.totalPages}
                        className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Next page
                      </button>
                    </nav>
                  )}
                </>
              )}
                </section>
              </>
            ) : view === 'watchlist' ? (
              <section aria-labelledby="watchlist-heading" className="mt-10">
                <div className="flex items-center justify-between gap-4">
                  <h2 id="watchlist-heading" className="text-xl font-semibold text-white">
                    Watchlist
                  </h2>
                  <p aria-live="polite" className="text-sm text-slate-400">
                    {formatMovieCount(watchlistEntries.length)}
                  </p>
                </div>

                {watchlistEntries.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
                    <p className="text-lg font-medium text-slate-100">Your Watchlist is empty</p>
                    <p className="mt-2 text-sm text-slate-400">
                      Add movies you want to watch so you can find them here later.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-6 grid gap-6 xl:grid-cols-2">
                    {watchlistEntries.map((entry) => {
                      const genres = formatGenres(entry.movie.genres);
                      const runtime = formatRuntime(entry.movie.runtime);
                      const meta = [formatRating(entry.movie.rating), genres, runtime].filter(
                        (value): value is string => Boolean(value),
                      );

                      return (
                        <li
                          key={entry.movieId}
                          className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 shadow-lg shadow-black/20 transition duration-200 hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-xl hover:shadow-black/30"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenMovie(entry.movie.id)}
                            className="flex flex-1 flex-col text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:flex-row"
                            aria-label={`View details for ${entry.movie.title}`}
                          >
                            <div className="w-full shrink-0 bg-slate-800 sm:w-40 md:w-44">
                              <div className="aspect-[2/3] h-full">
                                {entry.movie.posterUrl ? (
                                  <img
                                    src={entry.movie.posterUrl}
                                    alt={`${entry.movie.title} poster`}
                                    className="h-full w-full object-cover transition duration-300 group-hover:brightness-105"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="flex h-full min-h-[220px] w-full items-center justify-center bg-gradient-to-b from-slate-700 to-slate-900 px-6 text-center">
                                    <div>
                                      <p className="text-sm font-semibold tracking-wide text-slate-300 uppercase">
                                        No poster
                                      </p>
                                      <p className="mt-2 text-sm text-slate-400">{entry.movie.title}</p>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex min-w-0 flex-1 flex-col p-5">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <h3 className="text-xl font-semibold leading-tight text-white transition group-hover:text-amber-200">
                                    {entry.movie.title}
                                  </h3>
                                  <p className="mt-1 text-sm text-slate-400">
                                    {formatReleaseYear(entry.movie.releaseYear)}
                                  </p>
                                </div>
                                <span className="inline-flex shrink-0 rounded-full border border-amber-300/40 bg-amber-300/10 px-2.5 py-1 text-xs font-semibold text-amber-200">
                                  In Watchlist
                                </span>
                              </div>

                              {meta.length > 0 && (
                                <p className="mt-3 text-sm text-slate-300">
                                  {meta.map((value, index) => (
                                    <span key={`${value}-${index}`}>
                                      {index > 0 && <span className="mx-2 text-slate-500">•</span>}
                                      <span className={index === 0 ? 'font-medium text-amber-100' : undefined}>
                                        {value}
                                      </span>
                                    </span>
                                  ))}
                                </p>
                              )}

                              <p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-300">
                                {formatOverview(entry.movie.overview)}
                              </p>
                            </div>
                          </button>

                          <div className="flex flex-wrap gap-3 border-t border-slate-800 bg-slate-950/40 px-5 py-4">
                            <button
                              type="button"
                              onClick={() => handleMarkAsWatched(entry.movie)}
                              aria-label={`Mark ${entry.movie.title} as watched`}
                              className="inline-flex items-center rounded-lg bg-amber-300 px-3.5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                            >
                              Mark as watched
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFromWatchlist(entry.movieId)}
                              aria-label={`Remove ${entry.movie.title} from Watchlist`}
                              className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                            >
                              Remove from Watchlist
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ) : (
              <section aria-labelledby="watched-heading" className="mt-10">
                <div className="flex items-center justify-between gap-4">
                  <h2 id="watched-heading" className="text-xl font-semibold text-white">
                    Watched
                  </h2>
                  <p aria-live="polite" className="text-sm text-slate-400">
                    {formatMovieCount(watchedEntries.length)}
                  </p>
                </div>

                {watchedEntries.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
                    <p className="text-lg font-medium text-slate-100">No watched movies yet</p>
                    <p className="mt-2 text-sm text-slate-400">
                      Movies you mark as watched will appear here.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-6 grid gap-6 xl:grid-cols-2">
                    {watchedEntries.map((entry) => {
                      const genres = formatGenres(entry.movie.genres);
                      const runtime = formatRuntime(entry.movie.runtime);
                      const meta = [formatRating(entry.movie.rating), genres, runtime].filter(
                        (value): value is string => Boolean(value),
                      );

                      return (
                        <li
                          key={entry.movieId}
                          className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 shadow-lg shadow-black/20 transition duration-200 hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-xl hover:shadow-black/30"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenMovie(entry.movie.id)}
                            className="flex flex-1 flex-col text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:flex-row"
                            aria-label={`View details for ${entry.movie.title}`}
                          >
                            <div className="w-full shrink-0 bg-slate-800 sm:w-40 md:w-44">
                              <div className="aspect-[2/3] h-full">
                                {entry.movie.posterUrl ? (
                                  <img
                                    src={entry.movie.posterUrl}
                                    alt={`${entry.movie.title} poster`}
                                    className="h-full w-full object-cover transition duration-300 group-hover:brightness-105"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="flex h-full min-h-[220px] w-full items-center justify-center bg-gradient-to-b from-slate-700 to-slate-900 px-6 text-center">
                                    <div>
                                      <p className="text-sm font-semibold tracking-wide text-slate-300 uppercase">
                                        No poster
                                      </p>
                                      <p className="mt-2 text-sm text-slate-400">{entry.movie.title}</p>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex min-w-0 flex-1 flex-col p-5">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <h3 className="text-xl font-semibold leading-tight text-white transition group-hover:text-amber-200">
                                    {entry.movie.title}
                                  </h3>
                                  <p className="mt-1 text-sm text-slate-400">
                                    {formatReleaseYear(entry.movie.releaseYear)}
                                  </p>
                                </div>
                                <span className="inline-flex shrink-0 rounded-full border border-emerald-300/40 bg-emerald-300/10 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                                  Watched
                                </span>
                              </div>

                              {meta.length > 0 && (
                                <p className="mt-3 text-sm text-slate-300">
                                  {meta.map((value, index) => (
                                    <span key={`${value}-${index}`}>
                                      {index > 0 && <span className="mx-2 text-slate-500">•</span>}
                                      <span className={index === 0 ? 'font-medium text-amber-100' : undefined}>
                                        {value}
                                      </span>
                                    </span>
                                  ))}
                                </p>
                              )}

                              <p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-300">
                                {formatOverview(entry.movie.overview)}
                              </p>

                              <p className="mt-4 inline-flex w-fit items-center rounded-full bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200">
                                Watched on {formatWatchedDate(entry.watchedAt)}
                              </p>
                            </div>
                          </button>

                          <div className="border-t border-slate-800 bg-slate-950/40 px-5 py-4">
                            <button
                              type="button"
                              onClick={() => handleRemoveFromWatched(entry.movieId)}
                              aria-label={`Remove ${entry.movie.title} from Watched`}
                              className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                            >
                              Remove from Watched
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </>
        ) : (
          <section aria-labelledby="movie-details-heading" className="mt-10">
            <button
              type="button"
              onClick={handleCloseMovie}
              className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              Back to movies
            </button>

            {movieDetailsStatus.state === 'loading' && (
              <div
                role="status"
                aria-live="polite"
                className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center"
              >
                <p className="text-lg font-medium text-slate-200">Loading movie details…</p>
                <p className="mt-2 text-sm text-slate-400">Fetching the selected movie.</p>
              </div>
            )}

            {movieDetailsStatus.state === 'error' && (
              <div
                role="alert"
                className="mt-6 rounded-2xl border border-red-900/60 bg-red-950/40 p-8"
              >
                <p className="text-lg font-semibold text-red-200">Could not load movie details</p>
                <p className="mt-2 text-sm text-red-100/80">
                  Something went wrong while loading this movie.
                </p>
                <p className="mt-2 text-xs text-red-100/70">Details: {movieDetailsStatus.message}</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleRetryDetails}
                    className="inline-flex items-center rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                  >
                    Try again
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseMovie}
                    className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                  >
                    Back to movies
                  </button>
                </div>
              </div>
            )}

            {movieDetailsStatus.state === 'ready' && (
              <article className="mt-6 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg shadow-black/20">
                {movieDetailsStatus.movie.backdropUrl && (
                  <img
                    src={movieDetailsStatus.movie.backdropUrl}
                    alt={`${movieDetailsStatus.movie.title} backdrop`}
                    className="h-40 w-full object-cover sm:h-56"
                    loading="lazy"
                  />
                )}
                <div className="grid gap-0 md:grid-cols-[280px_1fr] lg:grid-cols-[340px_1fr]">
                  <div className="bg-slate-800">
                    <div className="aspect-[2/3] md:h-full">
                      {movieDetailsStatus.movie.posterUrl ? (
                        <img
                          src={movieDetailsStatus.movie.posterUrl}
                          alt={`${movieDetailsStatus.movie.title} poster`}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full min-h-[320px] w-full items-center justify-center bg-gradient-to-b from-slate-700 to-slate-900 px-6 text-center">
                          <div>
                            <p className="text-sm font-semibold tracking-wide text-slate-300 uppercase">
                              No poster
                            </p>
                            <p className="mt-2 text-sm text-slate-400">{movieDetailsStatus.movie.title}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-6 sm:p-8">
                    <p className="text-sm font-semibold tracking-[0.15em] text-amber-300 uppercase">
                      Movie details
                    </p>
                    <h2
                      id="movie-details-heading"
                      className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl"
                    >
                      {movieDetailsStatus.movie.title}
                    </h2>

                    {movieDetailsStatus.movie.genres &&
                      movieDetailsStatus.movie.genres.length > 0 && (
                        <p className="mt-2 text-sm text-slate-400">
                          {movieDetailsStatus.movie.genres.join(' · ')}
                        </p>
                      )}

                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      {isWatched(watchedEntries, movieDetailsStatus.movie.id) ? (
                        <span className="inline-flex rounded-full border border-emerald-300/40 bg-emerald-300/10 px-3 py-1 text-sm font-semibold text-emerald-200">
                          Watched
                        </span>
                      ) : isInWatchlist(watchlistEntries, movieDetailsStatus.movie.id) ? (
                        <>
                          <span className="inline-flex rounded-full border border-amber-300/40 bg-amber-300/10 px-3 py-1 text-sm font-semibold text-amber-200">
                            In Watchlist
                          </span>
                          <button
                            type="button"
                            onClick={() => handleMarkAsWatched(movieDetailsStatus.movie)}
                            className="inline-flex items-center rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                          >
                            Mark as watched
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWatchlist(movieDetailsStatus.movie.id)}
                            className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                          >
                            Remove from Watchlist
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddToWatchlist(movieDetailsStatus.movie)}
                          className="inline-flex items-center rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                        >
                          Add to Watchlist
                        </button>
                      )}
                    </div>

                    <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                      <div>
                        <dt className="text-sm font-medium text-slate-400">Release year</dt>
                        <dd className="mt-1 text-base text-slate-100">
                          {formatReleaseYear(movieDetailsStatus.movie.releaseYear)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-sm font-medium text-slate-400">Rating</dt>
                        <dd className="mt-1 text-base text-slate-100">
                          {formatRating(movieDetailsStatus.movie.rating)}
                        </dd>
                      </div>
                      {formatRuntime(movieDetailsStatus.movie.runtime) && (
                        <div>
                          <dt className="text-sm font-medium text-slate-400">Runtime</dt>
                          <dd className="mt-1 text-base text-slate-100">
                            {formatRuntime(movieDetailsStatus.movie.runtime)}
                          </dd>
                        </div>
                      )}
                      <div className="sm:col-span-2">
                        <dt className="text-sm font-medium text-slate-400">Director</dt>
                        <dd className="mt-1 text-base text-slate-100">
                          {formatDirector(movieDetailsStatus.movie.director)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-8">
                      <h3 className="text-sm font-medium text-slate-400">Overview</h3>
                      <p className="mt-2 max-w-3xl text-base leading-7 text-slate-200">
                        {formatOverview(movieDetailsStatus.movie.overview)}
                      </p>
                    </div>

                    <div className="mt-8">
                      <h3 className="text-sm font-medium text-slate-400">Cast</h3>
                      <CastList cast={movieDetailsStatus.movie.cast} />
                    </div>
                  </div>
                </div>
              </article>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
