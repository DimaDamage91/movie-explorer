export type MediaType = 'movie' | 'tv';
export type CatalogCategory = 'movies' | 'animation' | 'series';

export interface VersionInfo {
  name: string;
  version: string;
}

export interface MovieVideo {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
  publishedAt?: string | null;
}

export interface Movie {
  id: number;
  // TV entries carry this so details and local lists do not collide with a
  // movie that has the same numeric ID. Movies omit it for compatibility.
  mediaType?: MediaType;
  title: string;
  releaseYear: number | null;
  posterUrl: string | null;
  // Optional for compatibility with Watchlist/Watched snapshots saved before
  // TMDB support was added. Newer responses include these fields when available.
  backdropUrl?: string | null;
  overview: string;
  rating: number | null;
  // Optional for the same reason: used for sorting when available.
  popularity?: number;
  releaseDate?: string | null;
  // Readable production country names from TMDB.
  productionCountries?: string[];
  // YouTube trailers and teasers, only returned by the movie details endpoint.
  videos?: MovieVideo[];
  genres?: string[];
  runtime?: number | null;
  director?: string | null;
  cast?: string[];
}

export interface MoviePage {
  movies: Movie[];
  page: number;
  totalPages: number;
}

export interface GenreOption {
  id: number;
  name: string;
}

export interface CountryOption {
  // ISO 3166-1 alpha-2 code accepted by TMDB's with_origin_country filter.
  code: string;
  name: string;
}

// Filters sent to the backend, which applies them through TMDB Discover.
export interface CatalogFilters {
  genreId?: number;
  yearFrom?: number;
  yearTo?: number;
  country?: string;
  minRating?: number;
  maxRating?: number;
}

export interface CatalogQuery extends CatalogFilters {
  search?: string;
  page?: number;
  category?: CatalogCategory;
}
