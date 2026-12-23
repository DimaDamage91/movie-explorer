import EmptyState from '../../components/EmptyState/EmptyState.tsx';
import HeroBanner from '../../components/HeroBanner/HeroBanner.tsx';
import MovieCard from '../../components/MovieCard/MovieCard.tsx';
import MovieCardSkeleton from '../../components/common/MovieCardSkeleton/MovieCardSkeleton.tsx';
import SectionHeader from '../../components/common/SectionHeader/SectionHeader.tsx';
import { sectionCopy, type Section } from '../../constants/navigation.ts';
import type { useCatalog } from '../../hooks/useCatalog.ts';
import type { useLibrary } from '../../hooks/useLibrary.ts';
import { isInWatchlist, isWatched } from '../../utils/movie.ts';
import type { Movie } from '../../types/movie.ts';
import './MoviesPage.css';

type MoviesPageProps = {
  catalog: ReturnType<typeof useCatalog>;
  library: ReturnType<typeof useLibrary>;
  section: Section;
  onOpenMovie: (movie: Movie) => void;
};

export default function MoviesPage({
  catalog,
  library,
  section,
  onOpenMovie,
}: MoviesPageProps) {
  const {
    moviesStatus,
    visibleMovies,
    featuredMovie,
    featuredTrailerVideo,
    activeSearch,
    moviePage,
    catalogFiltersActive,
    handleRetry,
    handlePageChange,
  } = catalog;
  const { watchlistEntries, watchedEntries, handleAddToWatchlist, handleRemoveFromWatchlist } =
    library;
  const copy = sectionCopy(section);
  const isHomeCatalog = section === 'home';

  const subtitle = activeSearch
    ? `Results for “${activeSearch}”`
    : section === 'animation'
      ? 'Popular animated movies'
      : section === 'series'
        ? 'Popular Series'
        : 'Popular right now';

  return (
    <>
      {copy.title && <h1 className="movies-page__title">{copy.title}</h1>}

      {section === 'home' && activeSearch === '' && featuredMovie && (
        <HeroBanner
          movie={featuredMovie}
          trailer={featuredTrailerVideo}
          onOpen={onOpenMovie}
        />
      )}

      <section
        aria-labelledby="movies-heading"
        className={isHomeCatalog ? 'movies-page__section--home' : 'movies-page__section'}
      >
        <SectionHeader
          id="movies-heading"
          heading={copy.heading}
          subtitle={subtitle}
          count={moviesStatus.state === 'ready' ? visibleMovies.length : undefined}
          headingClassName={
            isHomeCatalog ? 'section-heading__text--home' : 'section-heading__text--catalog'
          }
        />

        {moviesStatus.state === 'loading' && (
          <>
            <div role="status" aria-live="polite" className="movies-page__loading">
              <span aria-hidden="true" className="spinner" />
              <div>
                <p className="movies-page__loading-title">Loading movies…</p>
                <p className="movies-page__loading-subtitle">Fetching the latest movie list.</p>
              </div>
            </div>
            <div aria-hidden="true" className="movie-grid">
              {Array.from({ length: 8 }).map((_, index) => (
                <MovieCardSkeleton key={index} />
              ))}
            </div>
          </>
        )}

        {moviesStatus.state === 'error' && (
          <div role="alert" className="movies-page__error">
            <p className="movies-page__error-title">Could not load movies</p>
            <p className="movies-page__error-detail">
              Something went wrong while loading the movie list.
            </p>
            <p className="movies-page__error-reason">Details: {moviesStatus.message}</p>
            <button type="button" onClick={handleRetry} className="btn-primary movies-page__retry">
              Try again
            </button>
          </div>
        )}

        {moviesStatus.state === 'ready' && moviesStatus.movies.length === 0 && (
          <EmptyState
            kind="movies"
            title={
              catalogFiltersActive
                ? 'No movies match your filters'
                : activeSearch
                  ? `No results for “${activeSearch}”`
                  : 'No movies available'
            }
            description={
              catalogFiltersActive
                ? 'Try changing the year, genre, country or rating, or clear the filters to see more movies.'
                : activeSearch
                  ? 'No movie title matches your search. Try a different title or clear the search.'
                  : 'There are no movies to show right now. Please check back later.'
            }
          />
        )}

        {moviesStatus.state === 'ready' && visibleMovies.length > 0 && (
          <>
            <ul className="movie-grid">
              {visibleMovies.map((movie) => (
                <MovieCard
                  key={`${movie.mediaType ?? 'movie'}-${movie.id}`}
                  movie={movie}
                  inWatchlist={isInWatchlist(watchlistEntries, movie.id, movie.mediaType)}
                  watched={isWatched(watchedEntries, movie.id, movie.mediaType)}
                  onOpen={onOpenMovie}
                  onAddToWatchlist={handleAddToWatchlist}
                  onRemoveFromWatchlist={handleRemoveFromWatchlist}
                />
              ))}
            </ul>
            {moviesStatus.totalPages > 1 && (
              <nav aria-label="Movie pages" className="movies-page__pagination">
                <button
                  type="button"
                  onClick={() => handlePageChange(moviePage - 1)}
                  disabled={moviePage <= 1}
                  className="btn-secondary"
                >
                  Previous page
                </button>
                <p aria-live="polite" className="count-pill movies-page__page-indicator">
                  Page {moviePage} of {moviesStatus.totalPages}
                </p>
                <button
                  type="button"
                  onClick={() => handlePageChange(moviePage + 1)}
                  disabled={moviePage >= moviesStatus.totalPages}
                  className="btn-secondary"
                >
                  Next page
                </button>
              </nav>
            )}
          </>
        )}
      </section>
    </>
  );
}
