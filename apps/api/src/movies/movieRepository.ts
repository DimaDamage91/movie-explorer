import type { Movie, MoviePage } from './types.ts';

export interface MovieRepository {
  listMovies(page?: number): Promise<MoviePage>;
  searchMovies(query: string, page?: number): Promise<MoviePage>;
  getMovieById(id: number): Promise<Movie | null>;
  // Release years that actually occur in the catalog, newest first.
  listReleaseYears(): Promise<number[]>;
  // Readable names of every production country the provider knows about.
  listProductionCountries(): Promise<string[]>;
}
