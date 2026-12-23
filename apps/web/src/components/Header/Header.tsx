import { CameraIcon, FiltersIcon } from '../common/Icons/Icons.tsx';
import UserAvatar from '../common/UserAvatar/UserAvatar.tsx';
import SearchBar from '../SearchBar/SearchBar.tsx';
import type { AuthMode, AuthUser } from '../../types/auth.ts';
import type { View } from '../../constants/navigation.ts';
import './Header.css';

type HeaderProps = {
  authStatus: 'checking' | 'guest' | 'authenticated';
  authUser: AuthUser | null;
  authPageVisible: boolean;
  showSearch: boolean;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  searchInput: string;
  onSearchChange: (value: string) => void;
  view: View;
  watchlistCount: number;
  watchedCount: number;
  onGoHome: () => void;
  onSelectView: (view: View) => void;
  onOpenAccount: () => void;
  onLogout: () => void;
  onOpenAuth: (mode: AuthMode) => void;
};

export default function Header({
  authStatus,
  authUser,
  authPageVisible,
  showSearch,
  filtersOpen,
  onToggleFilters,
  searchInput,
  onSearchChange,
  view,
  watchlistCount,
  watchedCount,
  onGoHome,
  onSelectView,
  onOpenAccount,
  onLogout,
  onOpenAuth,
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="site-header__container">
        <div className="site-header__row">
          <button type="button" onClick={onGoHome} className="brand focus-ring">
            <span aria-hidden="true" className="brand__tile">
              <CameraIcon />
            </span>
            <span className="brand__name">MovieNote</span>
          </button>

          <nav aria-label="Main navigation" className="main-nav">
            <button
              type="button"
              onClick={() => onSelectView('movies')}
              aria-pressed={view === 'movies'}
              className={`nav-button ${view === 'movies' ? 'nav-button--active' : ''}`}
            >
              Movies
            </button>
            <button
              type="button"
              onClick={() => onSelectView('watchlist')}
              aria-pressed={view === 'watchlist'}
              className={`nav-button ${view === 'watchlist' ? 'nav-button--active' : ''}`}
            >
              Watchlist ({watchlistCount})
            </button>
            <button
              type="button"
              onClick={() => onSelectView('watched')}
              aria-pressed={view === 'watched'}
              className={`nav-button ${view === 'watched' ? 'nav-button--active' : ''}`}
            >
              Watched ({watchedCount})
            </button>
          </nav>

          <div className="header-actions">
            {authStatus !== 'checking' && authPageVisible && (
              <div className="header-auth-controls">
                {authUser ? (
                  <>
                    <button
                      type="button"
                      onClick={onOpenAccount}
                      aria-label="Open My Account"
                      className="account-button focus-ring"
                    >
                      <UserAvatar user={authUser} />
                      <span className="account-button__greeting">Hi, {authUser.firstName}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="btn-secondary header-auth-button"
                    >
                      Log out
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signin')}
                      className="btn-secondary header-auth-button"
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="btn-primary header-auth-button"
                    >
                      Sign up
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {showSearch && (
          <div className="header-mobile-row">
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="movie-filters"
              onClick={onToggleFilters}
              className="btn-secondary filters-toggle"
            >
              <FiltersIcon />
              Filters
            </button>
            <SearchBar
              id="movie-search-mobile"
              value={searchInput}
              onChange={onSearchChange}
              variant="mobile"
            />
          </div>
        )}
      </div>
    </header>
  );
}
