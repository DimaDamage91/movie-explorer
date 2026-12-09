import { describe, expect, it } from 'vitest';
import { MovieService } from './movieService.ts';
import type { MovieRepository } from './movieRepository.ts';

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
