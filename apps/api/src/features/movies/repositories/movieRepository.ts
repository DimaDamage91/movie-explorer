import type {
  CatalogCategory,
  CatalogFilters,
  CountryOption,
  GenreOption,
  MediaType,
  Movie,
  MoviePage,
} from '../types.ts';

export interface MovieRepository {
  listMovies(page?: number, category?: CatalogCategory, filters?: CatalogFilters): Promise<MoviePage>;
  searchMovies(
    query: string,
    page?: number,
    category?: CatalogCategory,
    filters?: CatalogFilters,
  ): Promise<MoviePage>;
  getMovieById(id: number, mediaType?: MediaType): Promise<Movie | null>;
  // Metadata comes from TMDB directly and is independent of the loaded page.
  listGenres(category: CatalogCategory): Promise<GenreOption[]>;
  listReleaseYears(category: CatalogCategory): Promise<number[]>;
  listCountries(): Promise<CountryOption[]>;
}
