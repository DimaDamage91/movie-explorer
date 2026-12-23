import './MovieCardSkeleton.css';

export default function MovieCardSkeleton() {
  return (
    <div aria-hidden="true" className="movie-skeleton">
      <div className="movie-skeleton__poster skeleton-surface" />
      <div className="movie-skeleton__body">
        <div className="movie-skeleton__line movie-skeleton__line--wide skeleton-surface" />
        <div className="movie-skeleton__line movie-skeleton__line--short skeleton-surface" />
        <div className="movie-skeleton__line movie-skeleton__line--medium skeleton-surface" />
      </div>
    </div>
  );
}
