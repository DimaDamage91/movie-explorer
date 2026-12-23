import type { RefObject } from 'react';
import CastList from '../common/CastList/CastList.tsx';
import PosterFrame from '../common/PosterFrame/PosterFrame.tsx';
import TrailerBackdrop from '../TrailerBackdrop/TrailerBackdrop.tsx';
import {
  formatCountryList,
  formatDirector,
  formatOverview,
  formatRating,
  formatReleaseYear,
  formatRuntime,
} from '../../utils/format.ts';
import type { Movie, MovieVideo } from '../../types/movie.ts';
import './MovieDetails.css';

type MovieDetailsProps = {
  movie: Movie;
  inWatchlist: boolean;
  watched: boolean;
  isGuest: boolean;
  trailerOptions: MovieVideo[];
  activeTrailerKey: string | null;
  onTrailerChange: (key: string) => void;
  detailsMediaRef: RefObject<HTMLDivElement | null>;
  detailsMediaInView: boolean;
  backdropTrailer: MovieVideo | null;
  onAddToWatchlist: (movie: Movie) => void;
  onRemoveFromWatchlist: (movie: Movie) => void;
  onMarkAsWatched: (movie: Movie) => void;
};

export default function MovieDetails({
  movie,
  inWatchlist,
  watched,
  isGuest,
  trailerOptions,
  activeTrailerKey,
  onTrailerChange,
  detailsMediaRef,
  detailsMediaInView,
  backdropTrailer,
  onAddToWatchlist,
  onRemoveFromWatchlist,
  onMarkAsWatched,
}: MovieDetailsProps) {
  const activeTrailer =
    trailerOptions.find((trailer) => trailer.key === activeTrailerKey) ?? null;

  return (
    <article className="details-article">
      <div ref={detailsMediaRef} className="details-hero">
        <div className="details-hero__media">
          {backdropTrailer && detailsMediaInView ? (
            <TrailerBackdrop title={movie.title} trailer={backdropTrailer} />
          ) : movie.backdropUrl ? (
            <img
              src={movie.backdropUrl}
              alt={`${movie.title} backdrop`}
              loading="lazy"
              className="details-hero__backdrop"
            />
          ) : movie.posterUrl ? (
            <img
              src={movie.posterUrl}
              alt={`${movie.title} backdrop`}
              loading="lazy"
              className="details-hero__poster-backdrop"
            />
          ) : (
            <div className="details-hero__placeholder" />
          )}
          <div aria-hidden="true" className="details-hero__gradient-bottom" />
          <div aria-hidden="true" className="details-hero__gradient-left" />
        </div>

        <div className="details-hero__content">
          <div className="details-hero__grid">
            <div className="details-hero__poster-col">
              <PosterFrame
                movie={movie}
                zoomOnHover={false}
                className="details-hero__poster"
              />
            </div>

            <div className="details-hero__info">
              <p className="details-hero__eyebrow">
                {movie.mediaType === 'tv' ? 'TV details' : 'Movie details'}
              </p>
              <h2 id="movie-details-heading" className="details-hero__title">
                {movie.title}
              </h2>

              {movie.genres && movie.genres.length > 0 && (
                <p className="details-hero__genres">{movie.genres.join(' · ')}</p>
              )}

              <div className="details-hero__facts">
                <span className="details-hero__fact">
                  {formatReleaseYear(movie.releaseYear)}
                </span>
                <span className="details-hero__fact details-hero__fact--rating">
                  {formatRating(movie.rating)}
                </span>
                {formatRuntime(movie.runtime) && (
                  <span className="details-hero__fact">{formatRuntime(movie.runtime)}</span>
                )}
              </div>

              <div className="details-hero__actions">
                {watched ? (
                  <span className="badge-neutral">Watched</span>
                ) : inWatchlist ? (
                  <>
                    <span className="badge-accent">In Watchlist</span>
                    <button
                      type="button"
                      onClick={() => onMarkAsWatched(movie)}
                      className="btn-primary"
                    >
                      Mark as watched
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFromWatchlist(movie)}
                      className="btn-secondary"
                    >
                      Remove from Watchlist
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onAddToWatchlist(movie)}
                      className="btn-primary"
                    >
                      Add to Watchlist
                    </button>
                    {isGuest && (
                      <button
                        type="button"
                        onClick={() => onMarkAsWatched(movie)}
                        className="btn-secondary"
                      >
                        Mark as watched
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="details-hero__section">
                <h3 className="details-hero__label">Director</h3>
                <p className="details-hero__value">{formatDirector(movie.director)}</p>
              </div>

              <div className="details-hero__section">
                <h3 className="details-hero__label">Country</h3>
                <p className="details-hero__value">{formatCountryList(movie.productionCountries)}</p>
              </div>

              <div className="details-hero__section">
                <h3 className="details-hero__label">Cast</h3>
                <CastList cast={movie.cast} />
              </div>

              <div className="details-hero__section">
                <h3 className="details-hero__label">Overview</h3>
                <p className="details-hero__overview">{formatOverview(movie.overview)}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="details-trailer">
        <div className="details-trailer__head">
          <div>
            <h3 className="details-hero__label">Trailer</h3>
            <p className="details-trailer__subtitle">Watch the trailer for {movie.title}.</p>
          </div>

          {trailerOptions.length > 1 && (
            <div className="filter-label">
              <label htmlFor="trailer-select">Choose trailer</label>
              <select
                id="trailer-select"
                value={activeTrailerKey ?? ''}
                onChange={(event) => onTrailerChange(event.target.value)}
                className="filter-select dropdown-select"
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
          <div className="details-trailer__frame">
            <iframe
              key={activeTrailer.key}
              src={`https://www.youtube.com/embed/${activeTrailer.key}`}
              title={`Trailer: ${activeTrailer.name}`}
              className="details-trailer__iframe"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        ) : (
          <p className="details-trailer__empty">Trailer not available.</p>
        )}
      </div>
    </article>
  );
}
