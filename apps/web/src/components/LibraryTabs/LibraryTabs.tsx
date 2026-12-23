import type { LibraryView } from '../../constants/navigation.ts';
import './LibraryTabs.css';

type LibraryTabsProps = {
  view: Exclude<LibraryView, 'movies'>;
  onSelectMovies: () => void;
  onSelectTab: (view: Exclude<LibraryView, 'movies'>) => void;
};

export default function LibraryTabs({ view, onSelectMovies, onSelectTab }: LibraryTabsProps) {
  return (
    <nav aria-label="Library sections" className="library-tabs">
      <button
        type="button"
        aria-label="Movies tab"
        aria-pressed={false}
        onClick={onSelectMovies}
        className="nav-button library-tabs__button"
      >
        Movies
      </button>
      <button
        type="button"
        aria-label="Watchlist tab"
        aria-current={view === 'watchlist' ? 'page' : undefined}
        onClick={() => onSelectTab('watchlist')}
        className={`nav-button library-tabs__button ${view === 'watchlist' ? 'nav-button--active' : ''}`}
      >
        Watchlist
      </button>
      <button
        type="button"
        aria-label="Watched tab"
        aria-current={view === 'watched' ? 'page' : undefined}
        onClick={() => onSelectTab('watched')}
        className={`nav-button library-tabs__button ${view === 'watched' ? 'nav-button--active' : ''}`}
      >
        Watched
      </button>
    </nav>
  );
}
