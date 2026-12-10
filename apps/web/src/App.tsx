import { useEffect, useState } from 'react';
import { fetchMovies, type Movie } from './api.ts';

// Wait for a short pause in typing so that a request is not sent for every keystroke.
const SEARCH_DEBOUNCE_MS = 300;

type MoviesStatus =
  | { state: 'loading' }
  | { state: 'ready'; movies: Movie[] }
  | { state: 'error'; message: string };

function formatReleaseYear(releaseYear: number | null): string {
  return releaseYear === null ? 'Unknown' : String(releaseYear);
}

function formatMovieCount(count: number): string {
  return count === 1 ? '1 movie' : `${count} movies`;
}

export default function App() {
  const [moviesStatus, setMoviesStatus] = useState<MoviesStatus>({ state: 'loading' });
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [reloadToken, setReloadToken] = useState(0);

  // Live search: after a short pause in typing, the input becomes the active search.
  // An empty input trims to an empty term, which loads the full movie list again.
  useEffect(() => {
    const timeout = setTimeout(() => {
      const nextSearch = searchInput.trim();
      if (nextSearch === activeSearch) return;

      setMoviesStatus({ state: 'loading' });
      setActiveSearch(nextSearch);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [searchInput, activeSearch]);

  useEffect(() => {
    const controller = new AbortController();

    fetchMovies(activeSearch, controller.signal)
      .then((movies) => {
        if (controller.signal.aborted) return;
        setMoviesStatus({ state: 'ready', movies });
      })
      .catch((error: unknown) => {
        // The request was cancelled because the component unmounted or a retry replaced it.
        if (controller.signal.aborted) return;

        const message = error instanceof Error ? error.message : 'Unknown error';
        setMoviesStatus({ state: 'error', message });
      });

    return () => controller.abort();
  }, [reloadToken, activeSearch]);

  function handleRetry() {
    setMoviesStatus({ state: 'loading' });
    setReloadToken((value) => value + 1);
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
              Browse a curated list of movies and find something to watch next.
            </p>
          </div>
        </div>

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
            <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {moviesStatus.movies.map((movie) => (
                <li
                  key={movie.id}
                  className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg shadow-black/20"
                >
                  <div className="aspect-[2/3] bg-slate-800">
                    {movie.posterUrl ? (
                      <img
                        src={movie.posterUrl}
                        alt={`${movie.title} poster`}
                        className="h-full w-full object-cover"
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
                    <h3 className="text-lg font-semibold text-white">{movie.title}</h3>
                    <p className="mt-1 text-sm text-slate-400">
                      {formatReleaseYear(movie.releaseYear)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
