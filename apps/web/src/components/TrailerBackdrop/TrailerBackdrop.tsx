import { backgroundTrailerUrl } from '../../utils/trailers.ts';
import type { MovieVideo } from '../../types/movie.ts';
import './TrailerBackdrop.css';

// A muted, chrome-free YouTube embed that fills its container like a poster.
export default function TrailerBackdrop({ title, trailer }: { title: string; trailer: MovieVideo }) {
  return (
    <div aria-hidden="true" className="trailer-backdrop">
      <iframe
        key={trailer.key}
        src={backgroundTrailerUrl(trailer.key)}
        title={`${title} trailer background`}
        tabIndex={-1}
        allow="autoplay; encrypted-media; picture-in-picture"
        className="trailer-backdrop__iframe"
      />
    </div>
  );
}
