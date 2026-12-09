import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { app } from './server.ts';
import { movieService } from './movies/movieService.ts';

describe('GET /api/version', () => {
  it('responds with the API name and a semantic version', async () => {
    const response = await request(app).get('/api/version');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({
      name: 'api',
      version: expect.stringMatching(/^\d+\.\d+\.\d+/),
    });
  });

  it('returns 404 for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
  });
});

describe('GET /api/movies', () => {
  it('responds with a movie list containing the fields needed by the UI', async () => {
    const response = await request(app).get('/api/movies');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toHaveProperty('movies');
    expect(Array.isArray(response.body.movies)).toBe(true);
    expect(response.body.movies.length).toBeGreaterThan(0);

    for (const movie of response.body.movies) {
      expect(movie).toEqual(
        expect.objectContaining({
          id: expect.any(Number),
          title: expect.any(String),
          overview: expect.any(String),
        }),
      );
      expect(movie).toHaveProperty('releaseYear');
      expect(movie).toHaveProperty('posterUrl');
      expect(movie).toHaveProperty('rating');
      expect(
        movie.releaseYear === null || typeof movie.releaseYear === 'number',
      ).toBe(true);
      expect(movie.posterUrl === null || typeof movie.posterUrl === 'string').toBe(true);
      expect(movie.rating === null || typeof movie.rating === 'number').toBe(true);
    }
  });

  it('responds with a 500 error when movies cannot be loaded', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockRejectedValueOnce(new Error('boom'));

    const response = await request(app).get('/api/movies');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Failed to load movies' });

    spy.mockRestore();
  });
});
