import { useLayoutEffect, useRef } from 'react';
import EmptyState from '../../components/EmptyState/EmptyState.tsx';
import HeroSlider from '../../components/HeroSlider/HeroSlider.tsx';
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
  prefersReducedMotion: boolean;
};

export default function MoviesPage({
  catalog,
  library,
  section,
  onOpenMovie,
  prefersReducedMotion,
}: MoviesPageProps) {
  const {
    moviesStatus,
    visibleMovies,
    heroMovies,
    loadTrailerForMovie,
    activeSearch,
    catalogFiltersActive,
    handleRetry,
    handleRetryLoadMore,
    handleLoadMore,
  } = catalog;
  const { watchlistEntries, watchedEntries, handleAddToWatchlist, handleRemoveFromWatchlist } =
    library;
  const copy = sectionCopy(section);
  const isHomeCatalog = section === 'home';
  const savedScrollYRef = useRef<number | null>(null);

  // Appending a new page changes the DOM above the "Load more" control. Restore
  // the exact scroll position in the same layout pass so the viewport does not
  // jump while more movies are appended.
  useLayoutEffect(() => {
    if (savedScrollYRef.current === null) return;
    if (moviesStatus.state !== 'ready' || moviesStatus.loadingMore) return;
    const target = savedScrollYRef.current;
    savedScrollYRef.current = null;
    if (window.scrollY !== target) window.scrollTo({ top: target, behavior: 'instant' });
  }, [moviesStatus]);

  function onLoadMore() {
    savedScrollYRef.current = window.scrollY;
    handleLoadMore();
  }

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

      {section === 'home' &&
        activeSearch === '' &&
        moviesStatus.state !== 'error' &&
        heroMovies.length === 0 && (
          <div aria-hidden="true" className="hero-slider" />
        )}

      {section === 'home' && activeSearch === '' && heroMovies.length > 0 && (
        <HeroSlider
          movies={heroMovies}
          onOpen={onOpenMovie}
          onLoadTrailer={loadTrailerForMovie}
          prefersReducedMotion={prefersReducedMotion}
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
              {visibleMovies.map((movie, index) => (
                <MovieCard
                  key={`${movie.mediaType ?? 'movie'}-${movie.id}`}
                  movie={movie}
                  inWatchlist={isInWatchlist(watchlistEntries, movie.id, movie.mediaType)}
                  watched={isWatched(watchedEntries, movie.id, movie.mediaType)}
                  onOpen={onOpenMovie}
                  onAddToWatchlist={handleAddToWatchlist}
                  onRemoveFromWatchlist={handleRemoveFromWatchlist}
                  priority={index < 4}
                />
              ))}
            </ul>
            {moviesStatus.totalPages > 1 && (
              <div className="movies-page__load-more">
                {moviesStatus.page < moviesStatus.totalPages && (
                  <>
                    {moviesStatus.loadMoreError && (
                      <div role="alert" className="movies-page__load-more-error">
                        <p>Could not load more movies: {moviesStatus.loadMoreError}</p>
                        <button
                          type="button"
                          onClick={handleRetryLoadMore}
                          className="btn-secondary"
                        >
                          Try again
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={onLoadMore}
                      disabled={moviesStatus.loadingMore}
                      className="btn-primary movies-page__load-more-button"
                    >
                      {moviesStatus.loadingMore ? 'Loading more…' : 'Load more'}
                    </button>
                  </>
                )}
                <p aria-live="polite" className="count-pill movies-page__page-indicator">
                  Showing page {moviesStatus.page} of {moviesStatus.totalPages}
                </p>
                {moviesStatus.loadingMore && (
                  <div aria-hidden="true" className="movie-grid movies-page__more-skeletons">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <MovieCardSkeleton key={index} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
