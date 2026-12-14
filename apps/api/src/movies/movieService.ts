import '../env.ts';
import type { Movie, MoviePage } from './types.ts';
import type { MovieRepository } from './movieRepository.ts';
import { TmdbMovieRepository } from './tmdbMovieRepository.ts';

export class MovieService {
  private readonly movieRepository: MovieRepository;

  constructor(movieRepository: MovieRepository) {
    this.movieRepository = movieRepository;
  }

  // Without a search term the popular movie list is returned. With one, TMDB
  // searches movie titles and the backend does not filter the results again.
  async listMovies(search?: string, page = 1): Promise<MoviePage> {
    const requestedPage = Number.isInteger(page) && page > 0 ? page : 1;
    const query = search?.trim();

    if (!query) return this.movieRepository.listMovies(requestedPage);

    return this.movieRepository.searchMovies(query, requestedPage);
  }

  async getMovieById(id: number): Promise<Movie | null> {
    if (!Number.isInteger(id) || id < 1) return null;
    return this.movieRepository.getMovieById(id);
  }

  async listReleaseYears(): Promise<number[]> {
    return this.movieRepository.listReleaseYears();
  }

  async listProductionCountries(): Promise<string[]> {
    return this.movieRepository.listProductionCountries();
  }
}

export const movieService = new MovieService(
  new TmdbMovieRepository({
    apiKey: process.env.TMDB_API_KEY,
    accessToken: process.env.TMDB_ACCESS_TOKEN,
    baseUrl: process.env.TMDB_BASE_URL || undefined,
    imageBaseUrl: process.env.TMDB_IMAGE_BASE_URL || undefined,
    language: process.env.TMDB_LANGUAGE || undefined,
  }),
);
