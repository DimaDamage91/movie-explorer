import EmptyState from '../../components/EmptyState/EmptyState.tsx';
import LibraryTabs from '../../components/LibraryTabs/LibraryTabs.tsx';
import SavedMovieCard from '../../components/SavedMovieCard/SavedMovieCard.tsx';
import SectionHeader from '../../components/common/SectionHeader/SectionHeader.tsx';
import type { View } from '../../constants/navigation.ts';
import type { useLibrary } from '../../hooks/useLibrary.ts';
import type { AuthUser } from '../../types/auth.ts';
import type { Movie } from '../../types/movie.ts';
import './LibraryPage.css';

type LibraryPageProps = {
  view: Exclude<View, 'movies'>;
  authUser: AuthUser | null;
  library: ReturnType<typeof useLibrary>;
  onSelectMovies: () => void;
  onSelectTab: (view: Exclude<View, 'movies'>) => void;
  onOpenMovie: (movie: Movie) => void;
};

export default function LibraryPage({
  view,
  authUser,
  library,
  onSelectMovies,
  onSelectTab,
  onOpenMovie,
}: LibraryPageProps) {
  const {
    watchlistEntries,
    watchedEntries,
    libraryError,
    handleRemoveFromWatchlist,
    handleMarkAsWatched,
    handleRemoveFromWatched,
  } = library;

  return (
    <>
      <LibraryTabs
        view={view}
        onSelectMovies={onSelectMovies}
        onSelectTab={onSelectTab}
      />

      {libraryError && (
        <p role="alert" className="library-page__error">
          {libraryError}
        </p>
      )}

      {view === 'watchlist' ? (
        <section aria-labelledby="watchlist-heading">
          <SectionHeader
            id="watchlist-heading"
            heading="Watchlist"
            subtitle="Movies you plan to watch next."
            count={watchlistEntries.length}
            headingClassName="section-heading__text--library"
          />

          {watchlistEntries.length === 0 ? (
            <EmptyState
              kind="watchlist"
              title="Your Watchlist is empty"
              description={
                authUser
                  ? 'Add movies you want to watch so you can find them here later.'
                  : 'Log in or register to add movies you want to watch.'
              }
            />
          ) : (
            <ul className="movie-grid">
              {watchlistEntries.map((entry) => (
                <SavedMovieCard
                  key={`${entry.movie.mediaType ?? 'movie'}-${entry.movieId}`}
                  movie={entry.movie}
                  kind="watchlist"
                  onOpen={onOpenMovie}
                  onMarkAsWatched={handleMarkAsWatched}
                  onRemove={handleRemoveFromWatchlist}
                />
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section aria-labelledby="watched-heading">
          <SectionHeader
            id="watched-heading"
            heading="Watched"
            subtitle="Movies you have already seen."
            count={watchedEntries.length}
            headingClassName="section-heading__text--library"
          />

          {watchedEntries.length === 0 ? (
            <EmptyState
              kind="watched"
              title="No watched movies yet"
              description={
                authUser
                  ? 'Movies you mark as watched will appear here.'
                  : 'Log in or register to keep track of movies you have watched.'
              }
            />
          ) : (
            <ul className="movie-grid">
              {watchedEntries.map((entry) => (
                <SavedMovieCard
                  key={`${entry.movie.mediaType ?? 'movie'}-${entry.movieId}`}
                  movie={entry.movie}
                  kind="watched"
                  watchedAt={entry.watchedAt}
                  onOpen={onOpenMovie}
                  onRemove={handleRemoveFromWatched}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
