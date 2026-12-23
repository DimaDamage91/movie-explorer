import { PlayIcon } from '../common/Icons/Icons.tsx';
import RatingBadge from '../common/RatingBadge/RatingBadge.tsx';
import TrailerBackdrop from '../TrailerBackdrop/TrailerBackdrop.tsx';
import { formatOverview } from '../../utils/format.ts';
import type { Movie, MovieVideo } from '../../types/movie.ts';
import './HeroBanner.css';

type HeroBannerProps = {
  movie: Movie;
  trailer: MovieVideo | null;
  onOpen: (movie: Movie) => void;
};

export default function HeroBanner({ movie, trailer, onOpen }: HeroBannerProps) {
  return (
    <section aria-label="Featured movie" className="hero-banner">
      {trailer ? (
        <TrailerBackdrop title={movie.title} trailer={trailer} />
      ) : movie.backdropUrl ? (
        <img
          src={movie.backdropUrl}
          alt=""
          loading="lazy"
          className="hero-banner__backdrop"
        />
      ) : movie.posterUrl ? (
        <img
          src={movie.posterUrl}
          alt=""
          loading="lazy"
          className="hero-banner__poster"
        />
      ) : (
        <div aria-hidden="true" className="hero-banner__glow" />
      )}
      <div aria-hidden="true" className="hero-banner__gradient-left" />
      <div aria-hidden="true" className="hero-banner__gradient-bottom" />
      <div className="hero-banner__content">
        <span className="hero-banner__eyebrow">Featured</span>
        <p className="hero-banner__title">{movie.title}</p>
        <RatingBadge rating={movie.rating} />
        <p className="hero-banner__overview">{formatOverview(movie.overview)}</p>
        <button type="button" onClick={() => onOpen(movie)} className="btn-primary hero-banner__cta">
          <PlayIcon />
          View featured movie
        </button>
      </div>
    </section>
  );
}
