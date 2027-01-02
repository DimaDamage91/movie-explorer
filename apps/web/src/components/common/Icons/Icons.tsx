import './Icons.css';

type IconProps = { className?: string };

function Svg({
  children,
  className,
  viewBox = '0 0 24 24',
  fill = 'none',
  stroke = 'currentColor',
  strokeWidth = 1.8,
}: IconProps & { children: React.ReactNode; viewBox?: string; fill?: string; stroke?: string; strokeWidth?: number | string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={viewBox}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

export function FilmIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
    </Svg>
  );
}

// Minimal cinematic movie camera used for the product brand. The orange tile in
// the header supplies the primary colour; this icon stays monochrome so it scales
// cleanly and matches the other line icons.
export function CameraIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg className={className}>
      <circle cx="8" cy="7" r="2.5" />
      <circle cx="16" cy="7" r="2.5" />
      <path d="M9.8 8.8 11 11M14.2 8.8 13 11" />
      <rect x="3" y="11" width="13" height="8" rx="1.5" />
      <path d="M16 13.5 21 11v8l-5-2.5Z" />
    </Svg>
  );
}

export function SearchIcon({ className = 'icon--search' }: IconProps) {
  return (
    <Svg viewBox="0 0 20 20" className={className}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.5 13.5L17 17" />
    </Svg>
  );
}

export function FiltersIcon({ className = 'icon--sm' }: IconProps) {
  return (
    <Svg viewBox="0 0 20 20" strokeWidth="1.8" className={className}>
      <path d="M3 5h14M6 10h8M9 15h2" />
    </Svg>
  );
}

export function StarIcon({ className = 'icon--xs icon--accent' }: IconProps) {
  return (
    <Svg viewBox="0 0 20 20" fill="currentColor" stroke="none" className={className}>
      <path d="M10 1.6l2.55 5.2 5.75.85-4.15 4.05.98 5.72L10 14.72 4.87 17.4l.98-5.72L1.7 7.65l5.75-.85L10 1.6z" />
    </Svg>
  );
}

export function ChevronLeftIcon({ className = 'icon--sm' }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M15 18l-6-6 6-6" />
    </Svg>
  );
}

export function ChevronRightIcon({ className = 'icon--sm' }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M9 6l6 6-6 6" />
    </Svg>
  );
}

export function PlayIcon({ className = 'icon--sm' }: IconProps) {
  return (
    <Svg viewBox="0 0 20 20" fill="currentColor" stroke="none" className={className}>
      <path d="M6.5 4.2a.8.8 0 0 1 1.2-.7l8 5.8a.8.8 0 0 1 0 1.4l-8 5.8a.8.8 0 0 1-1.2-.7V4.2z" />
    </Svg>
  );
}

export function BackIcon({ className = 'icon--sm' }: IconProps) {
  return (
    <Svg viewBox="0 0 20 20" className={className}>
      <path d="M15 10H5M9 6l-4 4 4 4" />
    </Svg>
  );
}

export function EmptyWatchedIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg viewBox="0 0 24 24" strokeWidth="2" className={className}>
      <path d="M20 6L9 17l-5-5" />
    </Svg>
  );
}

export function EmptyWatchlistIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg viewBox="0 0 24 24" strokeWidth="2" className={className}>
      <path d="M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1z" />
    </Svg>
  );
}

export function HomeIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </Svg>
  );
}

export function MoviesIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M16 9h4" />
    </Svg>
  );
}

export function AnimationIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14c1-1 2-1 3 0m2 0c1-1 2-1 3 0M9 9h.01M15 9h.01" />
    </Svg>
  );
}

export function SeriesIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 7h6M9 11h6M9 15h4" />
    </Svg>
  );
}

export function LibraryIcon({ className = 'icon--md' }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M5 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1z" />
    </Svg>
  );
}
