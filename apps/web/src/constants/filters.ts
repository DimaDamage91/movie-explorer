import type { GenreOption } from '../types/movie.ts';

// Wait for a short pause in typing so that a request is not sent for every keystroke.
export const SEARCH_DEBOUNCE_MS = 300;
// Filter inputs (years, rating range, genre, country) commit together after a
// short pause, avoiding one API request per keystroke or slider step.
export const FILTER_DEBOUNCE_MS = 250;

// The genre and country filters use "all" to mean "no restriction".
export const ALL_FILTER = 'all';
export const EMPTY_GENRE_OPTIONS: GenreOption[] = [];

export type SortOption = 'rating' | 'releaseDate' | 'title';
// The catalog arrives ordered by TMDB popularity. Rating is the sensible
// default once popularity is no longer available as an explicit sort option.
export const DEFAULT_SORT: SortOption = 'rating';

// Year and rating ranges are inclusive. Year inputs only accept complete,
// plausible years; the rating range follows TMDB's 0–10 scale.
export const MIN_FILTER_YEAR = 1800;
export const MAX_FILTER_YEAR = 2100;
export const MIN_RATING = 0;
export const MAX_RATING = 10;
