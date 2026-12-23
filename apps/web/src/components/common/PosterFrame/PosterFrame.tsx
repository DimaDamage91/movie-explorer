import { FilmIcon } from '../Icons/Icons.tsx';
import type { Movie } from '../../../types/movie.ts';
import './PosterFrame.css';

type PosterFrameProps = {
  movie: Movie;
  className?: string;
  zoomOnHover?: boolean;
};

export default function PosterFrame({
  movie,
  className = '',
  zoomOnHover = true,
}: PosterFrameProps) {
  return (
    <div className={`poster-frame ${className}`}>
      {movie.posterUrl ? (
        <img
          src={movie.posterUrl}
          alt={`${movie.title} poster`}
          loading="lazy"
          className={`poster-frame__image ${zoomOnHover ? 'poster-frame__image--zoom' : ''}`}
        />
      ) : (
        <div className="poster-frame__placeholder">
          <div>
            <FilmIcon className="icon--poster-placeholder" />
            <p className="poster-frame__label">No poster</p>
          </div>
        </div>
      )}
    </div>
  );
}
