import MovieDetails from '../../components/MovieDetails/MovieDetails.tsx';
import type { useMovieDetails } from '../../hooks/useMovieDetails.ts';
import type { useLibrary } from '../../hooks/useLibrary.ts';
import { isInWatchlist, isWatched } from '../../utils/movie.ts';
import './MovieDetailsPage.css';

type MovieDetailsPageProps = {
  details: ReturnType<typeof useMovieDetails>;
  library: ReturnType<typeof useLibrary>;
  isGuest: boolean;
};

export default function MovieDetailsPage({
  details,
  library,
  isGuest,
}: MovieDetailsPageProps) {
  const {
    selectedMedia,
    movieDetailsStatus: status,
    trailerOptions,
    activeTrailerKey,
    setSelectedTrailerKey,
    detailsMediaRef,
    detailsMediaInView,
    detailsBackdropTrailer,
    handleCloseMovie: onBack,
    handleRetryDetails: onRetry,
  } = details;
  const { watchlistEntries, watchedEntries } = library;
  const inWatchlist =
    selectedMedia !== null &&
    isInWatchlist(watchlistEntries, selectedMedia.id, selectedMedia.mediaType);
  const watched =
    selectedMedia !== null &&
    isWatched(watchedEntries, selectedMedia.id, selectedMedia.mediaType);

  return (
    <section aria-labelledby="movie-details-heading">
      <button type="button" onClick={onBack} className="btn-secondary movie-details-page__back">
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="movie-details-page__back-icon"
        >
          <path d="M15 10H5M9 6l-4 4 4 4" />
        </svg>
        Back to movies
      </button>

      {status.state === 'loading' && (
        <div role="status" aria-live="polite" className="movie-details-page__loading">
          <div className="movie-details-page__loading-row">
            <span aria-hidden="true" className="spinner" />
            <div>
              <p className="movie-details-page__loading-title">Loading movie details…</p>
              <p className="movie-details-page__loading-subtitle">Fetching the selected movie.</p>
            </div>
          </div>
          <div aria-hidden="true" className="movie-details-page__skeleton-grid">
            <div className="movie-details-page__skeleton-poster skeleton-surface" />
            <div className="movie-details-page__skeleton-lines">
              <div className="movie-details-page__skeleton-line movie-details-page__skeleton-line--short skeleton-surface" />
              <div className="movie-details-page__skeleton-line movie-details-page__skeleton-line--wide skeleton-surface" />
              <div className="movie-details-page__skeleton-line movie-details-page__skeleton-line--medium skeleton-surface" />
              <div className="movie-details-page__skeleton-line skeleton-surface" />
            </div>
          </div>
        </div>
      )}

      {status.state === 'error' && (
        <div role="alert" className="movie-details-page__error">
          <p className="movie-details-page__error-title">Could not load movie details</p>
          <p className="movie-details-page__error-detail">Something went wrong while loading this movie.</p>
          <p className="movie-details-page__error-reason">Details: {status.message}</p>
          <div className="movie-details-page__error-actions">
            <button type="button" onClick={onRetry} className="btn-primary">
              Try again
            </button>
            <button type="button" onClick={onBack} className="btn-secondary">
              Back to movies
            </button>
          </div>
        </div>
      )}

      {status.state === 'ready' && (
        <MovieDetails
          movie={status.movie}
          inWatchlist={inWatchlist}
          watched={watched}
          isGuest={isGuest}
          trailerOptions={trailerOptions}
          activeTrailerKey={activeTrailerKey}
          onTrailerChange={setSelectedTrailerKey}
          detailsMediaRef={detailsMediaRef}
          detailsMediaInView={detailsMediaInView}
          backdropTrailer={detailsBackdropTrailer}
          onAddToWatchlist={library.handleAddToWatchlist}
          onRemoveFromWatchlist={library.handleRemoveFromWatchlist}
          onMarkAsWatched={library.handleMarkAsWatched}
        />
      )}
    </section>
  );
}
