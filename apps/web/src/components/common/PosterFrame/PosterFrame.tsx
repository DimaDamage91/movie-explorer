import { FilmIcon } from '../Icons/Icons.tsx';
import type { Movie } from '../../../types/movie.ts';
import './PosterFrame.css';

type PosterFrameProps = {
  movie: Movie;
  className?: string;
  zoomOnHover?: boolean;
  // Above-the-fold posters load eagerly; the rest stay lazy so only posters
  // near the viewport cost bandwidth on the first load.
  priority?: boolean;
};

// TMDB image URLs have a width segment (for example /t/p/w500/abc.jpg).
// Offering the standard poster widths lets the browser pick a much smaller
// image on phones and two-column grids instead of always downloading w500.
function posterSrcSet(url: string): string | undefined {
  const match = /^(.*\/t\/p\/)w\d+(\/[^/]+)$/.exec(url);
  if (!match) return undefined;
  const [, prefix, file] = match;
  return `w185,w342,w500`.split(',').map((size) => `${prefix}${size}${file} ${size}w`).join(', ');
}

export default function PosterFrame({
  movie,
  className = '',
  zoomOnHover = true,
  priority = false,
}: PosterFrameProps) {
  const srcSet = movie.posterUrl ? posterSrcSet(movie.posterUrl) : undefined;

  return (
    <div className={`poster-frame ${className}`}>
      {movie.posterUrl ? (
        <img
          src={movie.posterUrl}
          srcSet={srcSet}
          sizes="(min-width: 1280px) 290px, (min-width: 1024px) 220px, (min-width: 768px) 240px, 45vw"
          width={2}
          height={3}
          alt={`${movie.title} poster`}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : undefined}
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
