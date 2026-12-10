import type { Movie } from './types.ts';
import type { MovieRepository } from './movieRepository.ts';
import { LocalMovieRepository } from './movieRepository.ts';

export class MovieService {
  private readonly movieRepository: MovieRepository;

  constructor(movieRepository: MovieRepository) {
    this.movieRepository = movieRepository;
  }

  // Without a search term the full movie list is returned. A search term matches
  // movies whose title contains it, ignoring case and surrounding whitespace.
  async listMovies(search?: string): Promise<Movie[]> {
    const movies = await this.movieRepository.listMovies();
    const query = search?.trim().toLowerCase();

    if (!query) return movies;

    return movies.filter((movie) => movie.title.toLowerCase().includes(query));
  }
}

export const movieService = new MovieService(new LocalMovieRepository());
