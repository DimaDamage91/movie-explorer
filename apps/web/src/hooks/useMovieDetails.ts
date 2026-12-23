import { useEffect, useState } from 'react';
import { recordLibraryHistory } from '../api/library.ts';
import { fetchMovieDetails } from '../api/movies.ts';
import { useInView } from './useInView.ts';
import type { AuthUser } from '../types/auth.ts';
import type { MediaType, Movie, MovieVideo } from '../types/movie.ts';
import { selectBackgroundTrailer, selectTrailerOptions } from '../utils/trailers.ts';

export type MovieDetailsStatus =
  | { state: 'loading' }
  | { state: 'ready'; movie: Movie }
  | { state: 'error'; message: string };

export interface SelectedMedia {
  id: number;
  mediaType: MediaType;
}

// Owns the selected movie, its details request, trailer selection and the
// signed-in viewing-history write triggered when a movie is opened.
export function useMovieDetails({
  authUser,
  prefersReducedMotion,
}: {
  authUser: AuthUser | null;
  prefersReducedMotion: boolean;
}) {
  const [selectedMedia, setSelectedMedia] = useState<SelectedMedia | null>(null);
  const [movieDetailsStatus, setMovieDetailsStatus] = useState<MovieDetailsStatus>({
    state: 'loading',
  });
  const [detailsReloadToken, setDetailsReloadToken] = useState(0);
  const [selectedTrailerKey, setSelectedTrailerKey] = useState<string | null>(null);
  const { containerRef: detailsMediaRef, inView: detailsMediaInView } = useInView<HTMLDivElement>(
    movieDetailsStatus.state === 'ready',
  );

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

  function handleOpenMovie(movie: Movie) {
    if (authUser) {
      void recordLibraryHistory(movie).catch(() => {
        // A history write failure must not block the details view.
      });
    }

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

  function handleRetryDetails() {
    if (selectedMedia === null) return;
    setDetailsReloadToken((value) => value + 1);
    setMovieDetailsStatus({ state: 'loading' });
  }

  const detailsMovie = movieDetailsStatus.state === 'ready' ? movieDetailsStatus.movie : undefined;
  const trailerOptions: MovieVideo[] = selectTrailerOptions(detailsMovie?.videos);
  const activeTrailerKey = trailerOptions.some((trailer) => trailer.key === selectedTrailerKey)
    ? selectedTrailerKey
    : (trailerOptions[0]?.key ?? null);
  const detailsBackdropTrailer = prefersReducedMotion
    ? null
    : selectBackgroundTrailer(detailsMovie?.videos);

  return {
    selectedMedia,
    movieDetailsStatus,
    detailsMediaRef,
    detailsMediaInView,
    trailerOptions,
    activeTrailerKey,
    setSelectedTrailerKey,
    detailsBackdropTrailer,
    handleOpenMovie,
    handleCloseMovie,
    handleRetryDetails,
  };
}
