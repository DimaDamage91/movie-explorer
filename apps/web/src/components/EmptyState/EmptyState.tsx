import { EmptyWatchedIcon, EmptyWatchlistIcon, FilmIcon } from '../common/Icons/Icons.tsx';
import './EmptyState.css';

export type EmptyStateKind = 'movies' | 'watchlist' | 'watched';

type EmptyStateProps = {
  kind: EmptyStateKind;
  title: string;
  description: string;
};

export default function EmptyState({ kind, title, description }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon">
        {kind === 'watched' ? (
          <EmptyWatchedIcon />
        ) : kind === 'watchlist' ? (
          <EmptyWatchlistIcon />
        ) : (
          <FilmIcon />
        )}
      </span>
      <p className="empty-state__title">{title}</p>
      <p className="empty-state__description">{description}</p>
    </div>
  );
}
