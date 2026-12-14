import { describe, expect, it, vi } from 'vitest';
import { MovieService } from './movieService.ts';
import type { MovieRepository } from './movieRepository.ts';
import type { Movie, MoviePage } from './types.ts';

const movie: Movie = {
  id: 1,
  title: 'Test Movie',
  releaseYear: 2024,
  posterUrl: 'https://example.com/poster.jpg',
  backdropUrl: null,
  overview: 'A test movie.',
  rating: 7.5,
};

function pageResult(page = 1, movies: Movie[] = [movie]): MoviePage {
  return { movies, page, totalPages: 3 };
}

function createRepository() {
  const listMovies = vi.fn<(page?: number) => Promise<MoviePage>>(async () => pageResult());
  const searchMovies = vi.fn<(query: string, page?: number) => Promise<MoviePage>>(async () =>
    pageResult(),
  );
  const getMovieById = vi.fn<(id: number) => Promise<Movie | null>>(async () => movie);
  const listReleaseYears = vi.fn<() => Promise<number[]>>(async () => [2024, 2020]);
  const listProductionCountries = vi.fn<() => Promise<string[]>>(async () => [
    'Japan',
    'United States of America',
  ]);

  const repository: MovieRepository = {
    listMovies,
    searchMovies,
    getMovieById,
    listReleaseYears,
    listProductionCountries,
  };

  return {
    repository,
    listMovies,
    searchMovies,
    getMovieById,
    listReleaseYears,
    listProductionCountries,
  };
}

describe('MovieService', () => {
  it('returns the popular movie page from the repository', async () => {
    const { repository, listMovies } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listMovies()).resolves.toEqual(pageResult());
    expect(listMovies).toHaveBeenCalledWith(1);
  });

  it('passes the requested page to the repository', async () => {
    const { repository, listMovies } = createRepository();
    const service = new MovieService(repository);

    await service.listMovies(undefined, 4);

    expect(listMovies).toHaveBeenCalledWith(4);
  });

  it('uses the repository search for a trimmed, non-empty query', async () => {
    const { repository, searchMovies } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listMovies('  MATRIX ', 2)).resolves.toEqual(pageResult());
    expect(searchMovies).toHaveBeenCalledWith('MATRIX', 2);
  });

  it('treats a blank search term as no search', async () => {
    const { repository, listMovies, searchMovies } = createRepository();
    const service = new MovieService(repository);

    await service.listMovies('   ', 2);

    expect(listMovies).toHaveBeenCalledWith(2);
    expect(searchMovies).not.toHaveBeenCalled();
  });

  it('falls back to page 1 for an invalid page', async () => {
    const { repository, listMovies } = createRepository();
    const service = new MovieService(repository);

    await service.listMovies(undefined, 0);

    expect(listMovies).toHaveBeenCalledWith(1);
  });
});

describe('MovieService getMovieById', () => {
  it('returns the movie when it exists', async () => {
    const { repository, getMovieById } = createRepository();
    const service = new MovieService(repository);

    await expect(service.getMovieById(1)).resolves.toEqual(movie);
    expect(getMovieById).toHaveBeenCalledWith(1);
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

describe('MovieService listReleaseYears', () => {
  it('returns the release years from the repository', async () => {
    const { repository, listReleaseYears } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listReleaseYears()).resolves.toEqual([2024, 2020]);
    expect(listReleaseYears).toHaveBeenCalledOnce();
  });

  it('propagates repository errors', async () => {
    const { repository, listReleaseYears } = createRepository();
    listReleaseYears.mockRejectedValueOnce(new Error('TMDB down'));
    const service = new MovieService(repository);

    await expect(service.listReleaseYears()).rejects.toThrow('TMDB down');
  });
});

describe('MovieService listProductionCountries', () => {
  it('returns the production countries from the repository', async () => {
    const { repository, listProductionCountries } = createRepository();
    const service = new MovieService(repository);

    await expect(service.listProductionCountries()).resolves.toEqual([
      'Japan',
      'United States of America',
    ]);
    expect(listProductionCountries).toHaveBeenCalledOnce();
  });

  it('propagates repository errors', async () => {
    const { repository, listProductionCountries } = createRepository();
    listProductionCountries.mockRejectedValueOnce(new Error('TMDB down'));
    const service = new MovieService(repository);

    await expect(service.listProductionCountries()).rejects.toThrow('TMDB down');
  });
});
