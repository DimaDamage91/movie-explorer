import type { Movie } from './types.ts';
import type { MovieRepository } from './movieRepository.ts';
import { LocalMovieRepository } from './movieRepository.ts';

export class MovieService {
  private readonly movieRepository: MovieRepository;

  constructor(movieRepository: MovieRepository) {
    this.movieRepository = movieRepository;
  }

  async listMovies(): Promise<Movie[]> {
    return this.movieRepository.listMovies();
  }
}

export const movieService = new MovieService(new LocalMovieRepository());
