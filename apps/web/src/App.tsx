import { useState } from 'react';
import AuthRequiredBanner from './components/AuthRequiredBanner/AuthRequiredBanner.tsx';
import BottomNav from './components/BottomNav/BottomNav.tsx';
import FiltersPanel from './components/FiltersPanel/FiltersPanel.tsx';
import Header from './components/Header/Header.tsx';
import {
  catalogCategoryForSection,
  type Section,
  type View,
} from './constants/navigation.ts';
import { useCatalog } from './hooks/useCatalog.ts';
import { useLibrary } from './hooks/useLibrary.ts';
import { useMovieDetails } from './hooks/useMovieDetails.ts';
import { usePrefersReducedMotion } from './hooks/usePrefersReducedMotion.ts';
import { useSession } from './hooks/useSession.ts';
import AuthPage from './pages/AuthPage/AuthPage.tsx';
import ConfirmEmailPage from './pages/ConfirmEmailPage/ConfirmEmailPage.tsx';
import LibraryPage from './pages/LibraryPage/LibraryPage.tsx';
import MoviesPage from './pages/MoviesPage/MoviesPage.tsx';
import MovieDetailsPage from './pages/MovieDetailsPage/MovieDetailsPage.tsx';
import MyAccountPage from './pages/MyAccountPage/MyAccountPage.tsx';
import ResetPasswordPage from './pages/ResetPasswordPage/ResetPasswordPage.tsx';
import type { CatalogCategory } from './types/movie.ts';

// Composition root: wires the session, catalog, details and library hooks to
// the header, filter bar, page views and mobile navigation.
export default function App() {
  const [view, setView] = useState<View>('movies');
  const [section, setSection] = useState<Section>('home');
  const prefersReducedMotion = usePrefersReducedMotion();
  const session = useSession();
  const library = useLibrary({ session, view });
  const details = useMovieDetails({ authUser: session.authUser, prefersReducedMotion });

  const showSearch =
    session.authPage === null &&
    !session.accountOpen &&
    !session.passwordResetOpen &&
    details.selectedMedia === null &&
    view === 'movies';
  const catalog = useCatalog({
    section,
    trailerBannerActive: showSearch && !prefersReducedMotion,
  });

  function handleSelectView(nextView: View) {
    if (details.selectedMedia !== null) details.handleCloseMovie();

    if (nextView === 'movies') {
      setView('movies');
      setSection('home');
      catalog.setCatalogCategory('movies');
      catalog.resetCatalog();
      return;
    }

    setView(nextView);
    setSection('library');
  }

  function handleSelectSection(nextSection: Section) {
    if (details.selectedMedia !== null) details.handleCloseMovie();

    if (nextSection === 'library') {
      setSection('library');
      if (view !== 'watchlist' && view !== 'watched') setView('watchlist');
      return;
    }

    setSection(nextSection);
    setView('movies');
    catalog.setCatalogCategory(catalogCategoryForSection(nextSection));
    catalog.restartCatalog();
    catalog.setFiltersOpen(false);
  }

  function handleSelectCatalogType(nextCategory: CatalogCategory) {
    if (nextCategory === catalog.catalogCategory) return;

    setView('movies');
    setSection(nextCategory);
    catalog.selectCatalogType(nextCategory);
  }

  function handleSelectLibraryTab(nextView: Exclude<View, 'movies'>) {
    if (details.selectedMedia !== null) details.handleCloseMovie();
    setSection('library');
    setView(nextView);
  }

  function handleGoHome() {
    if (details.selectedMedia !== null) details.handleCloseMovie();
    session.goHome();
    catalog.setCatalogCategory('movies');
    catalog.resetCatalog();
    setView('movies');
    setSection('home');
    catalog.setFiltersOpen(false);
  }

  return (
    <div className="app-shell">
      <Header
        authStatus={session.authStatus}
        authUser={session.authUser}
        authPageVisible={session.authPage === null}
        showSearch={showSearch}
        filtersOpen={catalog.filtersOpen}
        onToggleFilters={() => catalog.setFiltersOpen((open) => !open)}
        searchInput={catalog.searchInput}
        onSearchChange={catalog.setSearchInput}
        view={view}
        watchlistCount={library.watchlistEntries.length}
        watchedCount={library.watchedEntries.length}
        onGoHome={handleGoHome}
        onSelectView={handleSelectView}
        onOpenAccount={session.openAccount}
        onLogout={() => void session.logout()}
        onOpenAuth={session.openAuth}
      />

      {showSearch && (
        <FiltersPanel catalog={catalog} onSelectCatalogType={handleSelectCatalogType} />
      )}

      <main className="app-main">
        {library.authRequiredMessage && (
          <AuthRequiredBanner
            message={library.authRequiredMessage}
            onSignIn={() => session.openAuth('signin')}
            onSignUp={() => session.openAuth('signup')}
          />
        )}

        {session.confirmEmailKind !== null ? (
          <ConfirmEmailPage
            kind={session.confirmEmailKind}
            token={session.linkToken}
            onBack={handleGoHome}
            onDone={() => void session.confirmEmailDone()}
          />
        ) : session.passwordResetOpen ? (
          <ResetPasswordPage
            token={session.linkToken}
            onBack={handleGoHome}
            onDone={session.openPasswordResetFromLink}
          />
        ) : session.authPage !== null ? (
          <AuthPage
            key={session.authPage}
            mode={session.authPage}
            onModeChange={session.setAuthPage}
            onBack={() => session.setAuthPage(null)}
            onSubmit={session.submitAuth}
          />
        ) : session.accountOpen && session.authUser ? (
          <MyAccountPage
            user={session.authUser}
            onBack={() => session.setAccountOpen(false)}
            onUserChange={session.setAuthUser}
            onAccountDeleted={session.handleAccountDeleted}
          />
        ) : details.selectedMedia === null ? (
          view === 'movies' ? (
            <MoviesPage
              catalog={catalog}
              library={library}
              section={section}
              onOpenMovie={details.handleOpenMovie}
            />
          ) : (
            <LibraryPage
              view={view}
              authUser={session.authUser}
              library={library}
              onSelectMovies={() => handleSelectView('movies')}
              onSelectTab={handleSelectLibraryTab}
              onOpenMovie={details.handleOpenMovie}
            />
          )
        ) : (
          <MovieDetailsPage
            details={details}
            library={library}
            isGuest={session.authUser === null}
          />
        )}
      </main>

      <BottomNav active={section} onSelect={handleSelectSection} />
    </div>
  );
}
