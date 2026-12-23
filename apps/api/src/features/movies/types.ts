export type MediaType = 'movie' | 'tv';

export type CatalogCategory = 'movies' | 'animation' | 'series';

export interface GenreOption {
  id: number;
  name: string;
}

export interface CountryOption {
  // ISO 3166-1 alpha-2 code, used by TMDB's with_origin_country filter.
  code: string;
  name: string;
}

// Server-side catalog filters. Every field is applied through TMDB Discover,
// never to the already loaded page.
export interface CatalogFilters {
  genreId?: number;
  yearFrom?: number;
  yearTo?: number;
  country?: string;
  minRating?: number;
  maxRating?: number;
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
  // Present for TV entries so details, trailers and local lists can tell an
  // ID from a movie with the same numeric ID apart. Movies omit the field.
  mediaType?: MediaType;
  title: string;
  releaseYear: number | null;
  posterUrl: string | null;
  // Optional so older Watchlist/Watched snapshots stored in localStorage remain valid.
  backdropUrl?: string | null;
  overview: string;
  rating: number | null;
  // TMDB popularity score, used by the frontend to sort search results.
  popularity?: number;
  // Full release date (YYYY-MM-DD), used by the frontend to sort newest first.
  releaseDate?: string | null;
  // Readable production country names from TMDB's production_countries.
  productionCountries?: string[];
  // YouTube trailers and teasers for the movie, from TMDB's videos endpoint.
  videos?: MovieVideo[];
  // List responses map TMDB genre ids to names; details responses include them directly.
  genres?: string[];
  // Runtime in whole minutes, from the movie details endpoint.
  runtime?: number | null;
  // Director and main cast are only available from the movie details endpoint.
  director?: string | null;
  cast?: string[];
}

export interface MoviePage {
  movies: Movie[];
  page: number;
  totalPages: number;
}

export interface MovieListResponse {
  movies: Movie[];
  page: number;
  totalPages: number;
}

export interface MovieDetailsResponse {
  movie: Movie;
}
