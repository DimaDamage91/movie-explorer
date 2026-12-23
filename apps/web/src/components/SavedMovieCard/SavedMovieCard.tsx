import PosterFrame from '../common/PosterFrame/PosterFrame.tsx';
import SavedMovieMeta from '../common/SavedMovieMeta/SavedMovieMeta.tsx';
import {
  formatCountries,
  formatGenres,
  formatOverview,
  formatRating,
  formatReleaseYear,
  formatRuntime,
  formatWatchedDate,
} from '../../utils/format.ts';
import type { Movie } from '../../types/movie.ts';
import './SavedMovieCard.css';

type SavedMovieCardProps = {
  movie: Movie;
  kind: 'watchlist' | 'watched';
  watchedAt?: string;
  onOpen: (movie: Movie) => void;
  onMarkAsWatched?: (movie: Movie) => void;
  onRemove: (movie: Movie) => void;
};

export default function SavedMovieCard({
  movie,
  kind,
  watchedAt,
  onOpen,
  onMarkAsWatched,
  onRemove,
}: SavedMovieCardProps) {
  const meta = [
    formatRating(movie.rating),
    formatGenres(movie.genres),
    formatRuntime(movie.runtime),
    formatCountries(movie.productionCountries),
  ].filter((value): value is string => Boolean(value));

  return (
    <li className="saved-card group">
      <button
        type="button"
        onClick={() => onOpen(movie)}
        aria-label={`View details for ${movie.title}`}
        className="saved-card__open focus-ring"
      >
        <div className="saved-card__poster-wrap">
          <PosterFrame movie={movie} className="saved-card__poster" />
          <div aria-hidden="true" className="saved-card__fade" />
          <div className="saved-card__badges">
            <span className={kind === 'watchlist' ? 'badge-accent' : 'badge-neutral'}>
              {kind === 'watchlist' ? 'In Watchlist' : 'Watched'}
            </span>
          </div>
        </div>
        <div className="saved-card__body">
          <h3 className="saved-card__title">{movie.title}</h3>
          <p className="saved-card__year">{formatReleaseYear(movie.releaseYear)}</p>
          <SavedMovieMeta values={meta} />
          <p className="saved-card__overview">{formatOverview(movie.overview)}</p>
          {watchedAt && (
            <p className="saved-card__date">Watched on {formatWatchedDate(watchedAt)}</p>
          )}
        </div>
      </button>
      <div className="saved-card__footer">
        {kind === 'watchlist' && onMarkAsWatched ? (
          <>
            <button
              type="button"
              onClick={() => onMarkAsWatched(movie)}
              aria-label={`Mark ${movie.title} as watched`}
              className="btn-primary saved-card__action"
            >
              Mark as watched
            </button>
            <button
              type="button"
              onClick={() => onRemove(movie)}
              aria-label={`Remove ${movie.title} from Watchlist`}
              className="btn-secondary saved-card__action"
            >
              Remove from Watchlist
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onRemove(movie)}
            aria-label={`Remove ${movie.title} from Watched`}
            className="btn-secondary saved-card__action"
          >
            Remove from Watched
          </button>
        )}
      </div>
    </li>
  );
}
