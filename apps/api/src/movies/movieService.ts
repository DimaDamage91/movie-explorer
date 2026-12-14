import '../env.ts';
import type { CatalogCategory, MediaType, Movie, MoviePage } from './types.ts';
import type { MovieRepository } from './movieRepository.ts';
import { TmdbMovieRepository } from './tmdbMovieRepository.ts';

export class MovieService {
  private readonly movieRepository: MovieRepository;

  constructor(movieRepository: MovieRepository) {
    this.movieRepository = movieRepository;
  }

  // Without a search term the selected catalog is returned. With one, TMDB
  // searches titles in that catalog and the backend does not filter again.
  async listMovies(search?: string, page = 1, category: CatalogCategory = 'movies'): Promise<MoviePage> {
    const requestedPage = Number.isInteger(page) && page > 0 ? page : 1;
    const query = search?.trim();

    if (!query) return this.movieRepository.listMovies(requestedPage, category);

    return this.movieRepository.searchMovies(query, requestedPage, category);
  }

  async getMovieById(id: number, mediaType: MediaType = 'movie'): Promise<Movie | null> {
    if (!Number.isInteger(id) || id < 1) return null;
    return this.movieRepository.getMovieById(id, mediaType);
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
