import { describe, expect, it } from 'vitest';
import { MovieService } from './movieService.ts';
import type { MovieRepository } from './movieRepository.ts';
import type { Movie } from './types.ts';

describe('MovieService', () => {
  it('returns movies from the repository', async () => {
    const repository: MovieRepository = {
      async listMovies() {
        return [
          {
            id: 1,
            title: 'Test Movie',
            releaseYear: 2024,
            posterUrl: 'https://example.com/poster.jpg',
            overview: 'A test movie.',
            rating: 7.5,
          },
        ];
      },
      async getMovieById() {
        return null;
      },
    };

    const service = new MovieService(repository);

    await expect(service.listMovies()).resolves.toEqual([
      {
        id: 1,
        title: 'Test Movie',
        releaseYear: 2024,
        posterUrl: 'https://example.com/poster.jpg',
        overview: 'A test movie.',
        rating: 7.5,
      },
    ]);
  });
});

describe('MovieService search by title', () => {
  const repositoryMovies: Movie[] = [
    {
      id: 1,
      title: 'The Matrix',
      releaseYear: 1999,
      posterUrl: 'https://example.com/matrix.jpg',
      overview: 'A hacker discovers reality is a simulation.',
      rating: 8.7,
    },
    {
      id: 2,
      title: 'The Matrix Reloaded',
      releaseYear: 2003,
      posterUrl: null,
      overview: 'The second Matrix movie.',
      rating: 7.2,
    },
    {
      id: 3,
      title: 'Inception',
      releaseYear: 2010,
      posterUrl: null,
      overview: 'Dreams within dreams.',
      rating: 8.4,
    },
  ];

  const service = new MovieService({
    async listMovies() {
      return repositoryMovies.map((movie) => ({ ...movie }));
    },
    async getMovieById(id: number) {
      const movie = repositoryMovies.find((entry) => entry.id === id);
      return movie ? { ...movie } : null;
    },
  });

  it('returns every movie when no search term is given', async () => {
    await expect(service.listMovies()).resolves.toEqual(repositoryMovies);
  });

  it('matches part of a title, ignoring case and surrounding whitespace', async () => {
    await expect(service.listMovies('  MATRIX ')).resolves.toEqual([
      repositoryMovies[0],
      repositoryMovies[1],
    ]);
  });

  it('returns an empty list when no title matches', async () => {
    await expect(service.listMovies('godfather')).resolves.toEqual([]);
  });

  it('treats a blank search term as no search', async () => {
    await expect(service.listMovies('   ')).resolves.toEqual(repositoryMovies);
  });
});

describe('MovieService getMovieById', () => {
  const repositoryMovies: Movie[] = [
    {
      id: 10,
      title: 'Interstellar',
      releaseYear: 2014,
      posterUrl: 'https://example.com/interstellar.jpg',
      overview: 'A team travels through a wormhole.',
      rating: 8.4,
    },
  ];

  const service = new MovieService({
    async listMovies() {
      return repositoryMovies.map((movie) => ({ ...movie }));
    },
    async getMovieById(id: number) {
      const movie = repositoryMovies.find((entry) => entry.id === id);
      return movie ? { ...movie } : null;
    },
  });

  it('returns the movie when it exists', async () => {
    await expect(service.getMovieById(10)).resolves.toEqual(repositoryMovies[0]);
  });

  it('returns null when the movie does not exist', async () => {
    await expect(service.getMovieById(999)).resolves.toBeNull();
  });

  it('returns null for invalid ids', async () => {
    await expect(service.getMovieById(0)).resolves.toBeNull();
    await expect(service.getMovieById(-1)).resolves.toBeNull();
    await expect(service.getMovieById(1.5)).resolves.toBeNull();
  });
});
