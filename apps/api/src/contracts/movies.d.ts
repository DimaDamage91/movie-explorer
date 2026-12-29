export type MediaType = 'movie' | 'tv';

export type CatalogCategory = 'movies' | 'animation' | 'series';

export interface GenreOption {
  id: number;
  name: string;
}

export interface CountryOption {
  // ISO 3166-1 alpha-2 code used by TMDB's with_origin_country filter.
  code: string;
  name: string;
}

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
  backdropUrl?: string | null;
  overview: string;
  rating: number | null;
  popularity?: number;
  releaseDate?: string | null;
  productionCountries?: string[];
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

export interface VersionResponse {
  name: string;
  version: string;
}

export type MovieListResponse = MoviePage;

export interface MovieDetailsResponse {
  movie: Movie;
}

export interface GenresResponse {
  genres: GenreOption[];
}

export interface YearsResponse {
  years: number[];
}

export interface CountriesResponse {
  countries: CountryOption[];
}
