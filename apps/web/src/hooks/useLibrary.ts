import { useEffect, useRef } from 'react';
import {
  addLibraryWatchlist,
  markLibraryWatched,
  removeLibraryWatched,
  removeLibraryWatchlist,
} from '../api/library.ts';
import { fetchMovieDetails } from '../api/movies.ts';
import type { View } from '../constants/navigation.ts';
import type { useSession } from './useSession.ts';
import type { Movie } from '../types/movie.ts';
import { errorMessage } from '../utils/format.ts';
import {
  isWatched,
  mergeEntryMetadata,
  needsMovieMetadata,
  removeFromWatchlist,
  removeWatched,
  withWatchlistEntry,
  withWatchedEntry,
} from '../utils/movie.ts';

// Adds the Watchlist/Watched actions and one-time metadata completion to the
// library state owned by useSession.
export function useLibrary({
  session,
  view,
}: {
  session: ReturnType<typeof useSession>;
  view: View;
}) {
  const {
    authUser,
    watchlistEntries,
    setWatchlistEntries,
    watchedEntries,
    setWatchedEntries,
    libraryError,
    setLibraryError,
    authRequiredMessage,
    setAuthRequiredMessage,
    clearMessages,
  } = session;

  // Movie ids that were already looked up, so a failed lookup is not retried on
  // every render and switching views does not send duplicate requests.
  const attemptedMetadata = useRef<Set<string>>(new Set());
  // One controller for all metadata lookups, cancelled only when the app unmounts
  // so a state update cannot cancel sibling requests.
  const metadataController = useRef<AbortController | null>(null);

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
  }, [
    view,
    watchlistEntries,
    watchedEntries,
    setWatchlistEntries,
    setWatchedEntries,
  ]);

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
    if (!requireAuthentication('Log in or register to add movies to your Watchlist.')) return;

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

  return {
    watchlistEntries,
    watchedEntries,
    libraryError,
    authRequiredMessage,
    clearMessages,
    handleAddToWatchlist,
    handleRemoveFromWatchlist,
    handleMarkAsWatched,
    handleRemoveFromWatched,
  };
}
