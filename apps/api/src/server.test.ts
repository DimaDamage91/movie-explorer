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

describe('GET /api/movies?search=', () => {
  it('returns only the movies whose title matches, ignoring case', async () => {
    const response = await request(app).get('/api/movies').query({ search: 'GODFATHER' });

    expect(response.status).toBe(200);
    expect(response.body.movies).toHaveLength(1);
    expect(response.body.movies[0]).toEqual(
      expect.objectContaining({ title: 'The Godfather' }),
    );
  });

  it('returns an empty movie list when nothing matches', async () => {
    const response = await request(app).get('/api/movies').query({ search: 'no such movie' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ movies: [] });
  });

  it('returns the full list for a blank search', async () => {
    const all = await request(app).get('/api/movies');
    const blank = await request(app).get('/api/movies').query({ search: '   ' });

    expect(blank.status).toBe(200);
    expect(blank.body).toEqual(all.body);
  });

  it('rejects a repeated search parameter with a 400 error', async () => {
    const response = await request(app).get('/api/movies?search=godfather&search=matrix');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
  });

  it('responds with a 500 error when a search cannot be loaded', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockRejectedValueOnce(new Error('boom'));

    const response = await request(app).get('/api/movies').query({ search: 'matrix' });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Failed to load movies' });

    spy.mockRestore();
  });
});

describe('GET /api/movies/:id', () => {
  it('responds with a movie when it exists', async () => {
    const response = await request(app).get('/api/movies/155');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({
      movie: {
        id: 155,
        title: 'The Dark Knight',
        releaseYear: 2008,
        posterUrl: expect.any(String),
        overview: expect.any(String),
        rating: 8.5,
      },
    });
  });

  it('responds with 404 when the movie does not exist', async () => {
    const response = await request(app).get('/api/movies/999999');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Movie not found' });
  });

  it('responds with 400 for an invalid movie id', async () => {
    const response = await request(app).get('/api/movies/not-a-number');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Movie id must be a positive integer' });
  });

  it('responds with 500 when movie details cannot be loaded', async () => {
    const spy = vi.spyOn(movieService, 'getMovieById').mockRejectedValueOnce(new Error('boom'));

    const response = await request(app).get('/api/movies/155');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Failed to load movie details' });

    spy.mockRestore();
  });
});
