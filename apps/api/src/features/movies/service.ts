import '../../config/env.ts';
import type {
  CatalogCategory,
  CatalogFilters,
  CountryOption,
  GenreOption,
  MediaType,
  Movie,
  MoviePage,
} from './types.ts';
import type { MovieRepository } from './repositories/movieRepository.ts';
import { TmdbMovieRepository } from './repositories/tmdbMovieRepository.ts';

export class MovieService {
  private readonly movieRepository: MovieRepository;

  constructor(movieRepository: MovieRepository) {
    this.movieRepository = movieRepository;
  }

  // Without a search term the selected catalog is returned. With one, TMDB
  // searches titles in that catalog. Filters are always applied by the
  // repository through TMDB Discover so they cover the entire catalog.
  async listMovies(
    search?: string,
    page = 1,
    category: CatalogCategory = 'movies',
    filters: CatalogFilters = {},
  ): Promise<MoviePage> {
    const requestedPage = Number.isInteger(page) && page > 0 ? page : 1;
    const query = search?.trim();

    if (!query) return this.movieRepository.listMovies(requestedPage, category, filters);

    return this.movieRepository.searchMovies(query, requestedPage, category, filters);
  }

  async getMovieById(id: number, mediaType: MediaType = 'movie'): Promise<Movie | null> {
    if (!Number.isInteger(id) || id < 1) return null;
    return this.movieRepository.getMovieById(id, mediaType);
  }

  async listGenres(category: CatalogCategory): Promise<GenreOption[]> {
    return this.movieRepository.listGenres(category);
  }

  async listReleaseYears(category: CatalogCategory): Promise<number[]> {
    return this.movieRepository.listReleaseYears(category);
  }

  async listCountries(): Promise<CountryOption[]> {
    return this.movieRepository.listCountries();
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
