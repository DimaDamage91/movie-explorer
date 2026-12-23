import { formatCountries, formatGenres, formatRuntime } from '../../../utils/format.ts';
import type { Movie } from '../../../types/movie.ts';
import './MovieCardMeta.css';

// Genres, runtime and production countries on the movie cards use the same
// formatting everywhere.
export default function MovieCardMeta({ movie }: { movie: Movie }) {
  const values = [
    formatGenres(movie.genres),
    formatRuntime(movie.runtime),
    formatCountries(movie.productionCountries),
  ].filter((value): value is string => Boolean(value));

  if (values.length === 0) return null;

  return (
    <p className="movie-card-meta">
      {values.map((value, index) => (
        <span key={`${value}-${index}`} className="movie-card-meta__item">
          {index > 0 && <span aria-hidden="true" className="movie-card-meta__dot" />}
          <span className={index === 0 ? 'movie-card-meta__primary' : undefined}>{value}</span>
        </span>
      ))}
    </p>
  );
}
