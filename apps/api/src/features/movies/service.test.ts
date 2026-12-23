import { describe, expect, it, vi } from 'vitest';
import { MovieService } from './service.ts';
import type { MovieRepository } from './repositories/movieRepository.ts';
import type {
  CatalogCategory,
  CatalogFilters,
  CountryOption,
  GenreOption,
  MediaType,
  Movie,
  MoviePage,
} from './types.ts';

const movie: Movie = {
  id: 1,
  title: 'Test Movie',
  releaseYear: 2024,
  posterUrl: 'https://example.com/poster.jpg',
  backdropUrl: null,
  overview: 'A test movie.',
  rating: 7.5,
};

const genres: GenreOption[] = [
  { id: 28, name: 'Action' },
  { id: 18, name: 'Drama' },
];
const countries: CountryOption[] = [
  { code: 'JP', name: 'Japan' },
  { code: 'US', name: 'United States of America' },
];

function pageResult(page = 1, movies: Movie[] = [movie]): MoviePage {
  return { movies, page, totalPages: 3 };
}

function createRepository() {
  const listMovies = vi.fn<
    (page?: number, category?: CatalogCategory, filters?: CatalogFilters) => Promise<MoviePage>
  >(async () => pageResult());
  const searchMovies = vi.fn<
    (
      query: string,
      page?: number,
      category?: CatalogCategory,
      filters?: CatalogFilters,
    ) => Promise<MoviePage>
  >(async () => pageResult());
  const getMovieById = vi.fn<
    (id: number, mediaType?: MediaType) => Promise<Movie | null>
  >(async () => movie);
  const listGenres = vi.fn<(category: CatalogCategory) => Promise<GenreOption[]>>(
    async () => genres,
  );
  const listReleaseYears = vi.fn<(category: CatalogCategory) => Promise<number[]>>(
    async () => [2024, 2020],
  );
  const listCountries = vi.fn<() => Promise<CountryOption[]>>(async () => countries);

  const repository: MovieRepository = {
    listMovies,
    searchMovies,
    getMovieById,
    listGenres,
    listReleaseYears,
    listCountries,
  };

  return {
    repository,
    listMovies,
    searchMovies,
    getMovieById,
    listGenres,
    listReleaseYears,
    listCountries,
  };
}

describe('MovieService', () => {
  it('returns the popular movie page from the repository', async () => {
    const { repository, listMovies } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listMovies()).resolves.toEqual(pageResult());
    expect(listMovies).toHaveBeenCalledWith(1, 'movies', {});
  });

  it('passes the requested page to the repository', async () => {
    const { repository, listMovies } = createRepository();
    const service = new MovieService(repository);

    await service.listMovies(undefined, 4);

    expect(listMovies).toHaveBeenCalledWith(4, 'movies', {});
  });

  it('uses the repository search for a trimmed, non-empty query', async () => {
    const { repository, searchMovies } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listMovies('  MATRIX ', 2)).resolves.toEqual(pageResult());
    expect(searchMovies).toHaveBeenCalledWith('MATRIX', 2, 'movies', {});
  });

  it('treats a blank search term as no search', async () => {
    const { repository, listMovies, searchMovies } = createRepository();
    const service = new MovieService(repository);

    await service.listMovies('   ', 2);

    expect(listMovies).toHaveBeenCalledWith(2, 'movies', {});
    expect(searchMovies).not.toHaveBeenCalled();
  });

  it('falls back to page 1 for an invalid page', async () => {
    const { repository, listMovies } = createRepository();
    const service = new MovieService(repository);

    await service.listMovies(undefined, 0);

    expect(listMovies).toHaveBeenCalledWith(1, 'movies', {});
  });

  it('passes the selected category and filters through to the repository', async () => {
    const { repository, listMovies, searchMovies } = createRepository();
    const service = new MovieService(repository);
    const filters: CatalogFilters = {
      genreId: 16,
      yearFrom: 1990,
      yearTo: 2020,
      country: 'JP',
      minRating: 7,
      maxRating: 9,
    };

    await service.listMovies(undefined, 2, 'series', filters);
    await service.listMovies('Matrix', 3, 'animation', filters);

    expect(listMovies).toHaveBeenCalledWith(2, 'series', filters);
    expect(searchMovies).toHaveBeenCalledWith('Matrix', 3, 'animation', filters);
  });
});

describe('MovieService getMovieById', () => {
  it('returns the movie when it exists', async () => {
    const { repository, getMovieById } = createRepository();
    const service = new MovieService(repository);

    await expect(service.getMovieById(1)).resolves.toEqual(movie);
    expect(getMovieById).toHaveBeenCalledWith(1, 'movie');
  });

  it('passes the tv media type through to the repository', async () => {
    const { repository, getMovieById } = createRepository();
    const service = new MovieService(repository);

    await expect(service.getMovieById(1396, 'tv')).resolves.toEqual(movie);
    expect(getMovieById).toHaveBeenCalledWith(1396, 'tv');
  });

  it('returns null for invalid ids without calling the repository', async () => {
    const { repository, getMovieById } = createRepository();
    const service = new MovieService(repository);

    await expect(service.getMovieById(0)).resolves.toBeNull();
    await expect(service.getMovieById(-1)).resolves.toBeNull();
    await expect(service.getMovieById(1.5)).resolves.toBeNull();
    expect(getMovieById).not.toHaveBeenCalled();
  });

  it('propagates repository errors', async () => {
    const { repository, getMovieById } = createRepository();
    getMovieById.mockRejectedValueOnce(new Error('TMDB down'));
    const service = new MovieService(repository);

    await expect(service.getMovieById(1)).rejects.toThrow('TMDB down');
  });
});

describe('MovieService catalog metadata', () => {
  it('returns genres for the selected category', async () => {
    const { repository, listGenres } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listGenres('series')).resolves.toEqual(genres);
    expect(listGenres).toHaveBeenCalledWith('series');
  });

  it('returns the release-year range for the selected category', async () => {
    const { repository, listReleaseYears } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listReleaseYears('animation')).resolves.toEqual([2024, 2020]);
    expect(listReleaseYears).toHaveBeenCalledWith('animation');
  });

  it('returns countries with their ISO codes', async () => {
    const { repository, listCountries } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listCountries()).resolves.toEqual(countries);
    expect(listCountries).toHaveBeenCalledOnce();
  });

  it('propagates metadata errors', async () => {
    const { repository, listGenres, listReleaseYears, listCountries } = createRepository();
    listGenres.mockRejectedValueOnce(new Error('genres down'));
    listReleaseYears.mockRejectedValueOnce(new Error('years down'));
    listCountries.mockRejectedValueOnce(new Error('countries down'));
    const service = new MovieService(repository);

    await expect(service.listGenres('movies')).rejects.toThrow('genres down');
    await expect(service.listReleaseYears('movies')).rejects.toThrow('years down');
    await expect(service.listCountries()).rejects.toThrow('countries down');
  });
});
