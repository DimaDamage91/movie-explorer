import type { CatalogCategory } from '../features/movies/types.ts';

export const SESSION_COOKIE = 'movienote_session';

// Catalog query bounds, shared by the HTTP layer and the TMDB repository.
export const MAX_MOVIE_PAGE = 500;
export const MIN_FILTER_YEAR = 1800;
export const MAX_FILTER_YEAR = 2100;
export const MIN_FILTER_RATING = 0;
export const MAX_FILTER_RATING = 10;
export const CATALOG_CATEGORIES: CatalogCategory[] = ['movies', 'animation', 'series'];
