import type { Movie, MoviePage } from './types.ts';

export interface MovieRepository {
  listMovies(page?: number): Promise<MoviePage>;
  searchMovies(query: string, page?: number): Promise<MoviePage>;
  getMovieById(id: number): Promise<Movie | null>;
}
