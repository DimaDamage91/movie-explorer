import MovieCardMeta from '../common/MovieCardMeta/MovieCardMeta.tsx';
import PosterFrame from '../common/PosterFrame/PosterFrame.tsx';
import RatingBadge from '../common/RatingBadge/RatingBadge.tsx';
import { formatReleaseYear } from '../../utils/format.ts';
import type { Movie } from '../../types/movie.ts';
import './MovieCard.css';

type MovieCardProps = {
  movie: Movie;
  inWatchlist: boolean;
  watched: boolean;
  onOpen: (movie: Movie) => void;
  onAddToWatchlist: (movie: Movie) => void;
  onRemoveFromWatchlist: (movie: Movie) => void;
  priority?: boolean;
};

export default function MovieCard({
  movie,
  inWatchlist,
  watched,
  onOpen,
  onAddToWatchlist,
  onRemoveFromWatchlist,
  priority = false,
}: MovieCardProps) {
  return (
    <li className="movie-card group">
      <button
        type="button"
        onClick={() => onOpen(movie)}
        aria-label={`View details for ${movie.title}`}
        className="movie-card__open focus-ring"
      >
        <div className="movie-card__poster-wrap">
          <PosterFrame movie={movie} className="movie-card__poster" priority={priority} />
          <div aria-hidden="true" className="movie-card__fade" />
          <div className="movie-card__badges">
            <RatingBadge rating={movie.rating} />
            <div className="movie-card__badge-stack">
              {inWatchlist && <span className="badge-accent">In Watchlist</span>}
              {watched && <span className="badge-neutral">Watched</span>}
            </div>
          </div>
        </div>
        <div className="movie-card__body">
          <h3 className="movie-card__title">{movie.title}</h3>
          <p className="movie-card__year">{formatReleaseYear(movie.releaseYear)}</p>
          <MovieCardMeta movie={movie} />
        </div>
      </button>
      {/* A watched movie is indicated only by the badge on the poster; the
          footer is left out so it cannot show a second "Watched" label. */}
      {!watched && (
        <div className="movie-card__footer">
          {inWatchlist ? (
            <button
              type="button"
              onClick={() => onRemoveFromWatchlist(movie)}
              aria-label={`Remove ${movie.title} from Watchlist`}
              className="btn-secondary movie-card__action"
            >
              Remove from Watchlist
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAddToWatchlist(movie)}
              aria-label={`Add ${movie.title} to Watchlist`}
              className="btn-primary movie-card__action"
            >
              Add to Watchlist
            </button>
          )}
        </div>
      )}
    </li>
  );
}
