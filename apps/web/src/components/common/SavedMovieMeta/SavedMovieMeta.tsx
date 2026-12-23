import './SavedMovieMeta.css';

// Rating, genres and runtime for saved movies (Watchlist and Watched).
export default function SavedMovieMeta({ values }: { values: string[] }) {
  if (values.length === 0) return null;

  return (
    <p className="saved-movie-meta">
      {values.map((value, index) => (
        <span key={`${value}-${index}`} className="saved-movie-meta__item">
          {index > 0 && <span aria-hidden="true" className="saved-movie-meta__dot" />}
          <span className={index === 0 ? 'saved-movie-meta__primary' : undefined}>{value}</span>
        </span>
      ))}
    </p>
  );
}
