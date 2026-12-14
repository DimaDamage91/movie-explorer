import type { CatalogCategory, MediaType, Movie, MoviePage } from './types.ts';

export interface MovieRepository {
  listMovies(page?: number, category?: CatalogCategory): Promise<MoviePage>;
  searchMovies(query: string, page?: number, category?: CatalogCategory): Promise<MoviePage>;
  getMovieById(id: number, mediaType?: MediaType): Promise<Movie | null>;
  // Release years that actually occur in the catalog, newest first.
  listReleaseYears(): Promise<number[]>;
  // Readable names of every production country the provider knows about.
  listProductionCountries(): Promise<string[]>;
}
