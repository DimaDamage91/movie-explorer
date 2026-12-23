import { SearchIcon } from '../common/Icons/Icons.tsx';
import './SearchBar.css';

type SearchBarProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  variant: 'mobile' | 'desktop';
};

export default function SearchBar({ id, value, onChange, variant }: SearchBarProps) {
  return (
    <div role="search" className={`search-bar search-bar--${variant}`}>
      <label htmlFor={id} className="visually-hidden">
        Search by title
      </label>
      <SearchIcon />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search movies"
        className="search-bar__input focus-ring"
      />
    </div>
  );
}
