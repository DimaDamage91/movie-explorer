import {
  AnimationIcon,
  HomeIcon,
  LibraryIcon,
  MoviesIcon,
  SeriesIcon,
} from '../common/Icons/Icons.tsx';
import type { Section } from '../../constants/navigation.ts';
import './BottomNav.css';

const items: { id: Section; label: string; Icon: typeof HomeIcon }[] = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'movies', label: 'Movies', Icon: MoviesIcon },
  { id: 'animation', label: 'Animation', Icon: AnimationIcon },
  { id: 'series', label: 'Series', Icon: SeriesIcon },
  { id: 'library', label: 'Library', Icon: LibraryIcon },
];

// Mobile-only fixed navigation. The accessible name includes "section" so it
// does not duplicate the desktop header buttons in tests or screen readers.
export default function BottomNav({
  active,
  onSelect,
}: {
  active: Section;
  onSelect: (section: Section) => void;
}) {
  return (
    <nav aria-label="Mobile navigation" className="bottom-nav">
      {items.map(({ id, label, Icon }) => {
        const isActive = id === active;

        return (
          <button
            key={id}
            type="button"
            aria-label={`${label} section`}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(id)}
            className={`bottom-nav__item focus-ring ${isActive ? 'bottom-nav__item--active' : ''}`}
          >
            <Icon className="icon--nav" />
            <span className="bottom-nav__label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
