import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './server.ts';
import { movieService } from './features/movies/service.ts';
import {
  TmdbApiError,
  TmdbConfigurationError,
} from './features/movies/repositories/tmdbMovieRepository.ts';
import type { Movie, MoviePage } from './features/movies/types.ts';

const sampleMovie: Movie = {
  id: 155,
  title: 'The Dark Knight',
  releaseYear: 2008,
  posterUrl: 'https://image.tmdb.org/t/p/w500/dark-knight.jpg',
  backdropUrl: 'https://image.tmdb.org/t/p/w1280/dark-knight-backdrop.jpg',
  overview: 'Batman raises the stakes in his war on crime.',
  rating: 8.5,
};

const sampleTvMovie: Movie = {
  ...sampleMovie,
  id: 1396,
  mediaType: 'tv',
  title: 'Breaking Bad',
  releaseYear: 2008,
};

function moviePage(page = 1, movies: Movie[] = [sampleMovie]): MoviePage {
  return { movies, page, totalPages: 3 };
}

afterEach(() => {
  vi.restoreAllMocks();
});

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
  it('responds with a movie page containing the fields needed by the UI', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage());

    const response = await request(app).get('/api/movies');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({
      movies: [sampleMovie],
      page: 1,
      totalPages: 3,
    });
    expect(spy).toHaveBeenCalledWith(undefined, 1, 'movies', {});
  });

  it('passes the requested page to the service', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage(2));

    const response = await request(app).get('/api/movies').query({ page: '2' });

    expect(response.status).toBe(200);
    expect(response.body.page).toBe(2);
    expect(spy).toHaveBeenCalledWith(undefined, 2, 'movies', {});
  });

  it.each(['0', '-1', 'abc', '1.5', '501'])(
    'rejects the invalid page %s with a 400 error',
    async (page) => {
      const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValue(moviePage());

      const response = await request(app).get('/api/movies').query({ page });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: expect.any(String) });
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it('rejects a repeated page parameter with a 400 error', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValue(moviePage());

    const response = await request(app).get('/api/movies?page=1&page=2');

    expect(response.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it.each(['animation', 'series'] as const)(
    'passes the %s category to the service',
    async (category) => {
      const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage());

      const response = await request(app).get('/api/movies').query({ category });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ movies: [sampleMovie], page: 1, totalPages: 3 });
      expect(spy).toHaveBeenCalledWith(undefined, 1, category, {});
    },
  );

  it('passes a category together with a search term and page', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage(2));

    const response = await request(app)
      .get('/api/movies')
      .query({ search: 'Matrix', page: '2', category: 'animation' });

    expect(response.status).toBe(200);
    expect(spy).toHaveBeenCalledWith('Matrix', 2, 'animation', {});
  });

  it('keeps the default movie call signature for an explicit movies category', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage());

    const response = await request(app).get('/api/movies').query({ category: 'movies' });

    expect(response.status).toBe(200);
    expect(spy).toHaveBeenCalledWith(undefined, 1, 'movies', {});
  });

  it.each(['documentary', 'ANIMATION', ''])(
    'rejects the invalid category %j with a 400 error',
    async (category) => {
      const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValue(moviePage());

      const response = await request(app).get('/api/movies').query({ category });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: expect.any(String) });
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it('rejects a repeated category parameter with a 400 error', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValue(moviePage());

    const response = await request(app).get('/api/movies?category=movies&category=series');

    expect(response.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('passes every catalog filter to the service', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage());

    const response = await request(app).get('/api/movies').query({
      search: 'Matrix',
      category: 'series',
      genre: '18',
      yearFrom: '1990',
      yearTo: '2020',
      country: 'jp',
      minRating: '7.5',
      maxRating: '9',
      page: '2',
    });

    expect(response.status).toBe(200);
    expect(spy).toHaveBeenCalledWith('Matrix', 2, 'series', {
      genreId: 18,
      yearFrom: 1990,
      yearTo: 2020,
      country: 'JP',
      minRating: 7.5,
      maxRating: 9,
    });
  });

  it('treats the default rating range as no rating filter', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage());

    const response = await request(app)
      .get('/api/movies?search=matrix&minRating=0&maxRating=10');

    expect(response.status).toBe(200);
    expect(spy).toHaveBeenCalledWith('matrix', 1, 'movies', {});
  });

  it.each([
    ['genre', 'abc'],
    ['genre', '0'],
    ['yearFrom', '1700'],
    ['yearTo', '2200'],
    ['country', 'USA'],
    ['minRating', '11'],
    ['maxRating', '-1'],
  ])('rejects the invalid %s=%s with a 400 error', async (name, value) => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValue(moviePage());

    const response = await request(app).get('/api/movies').query({ [name]: value });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects reversed year and rating ranges', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValue(moviePage());

    const years = await request(app).get('/api/movies?yearFrom=2020&yearTo=1990');
    const ratings = await request(app).get('/api/movies?minRating=8&maxRating=5');

    expect(years.status).toBe(400);
    expect(ratings.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('responds with a 500 error when an unexpected error occurs', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockRejectedValueOnce(new Error('boom'));

    const response = await request(app).get('/api/movies');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Failed to load movies' });

    spy.mockRestore();
  });

  it('responds with a 502 error when the movie provider fails', async () => {
    vi.spyOn(movieService, 'listMovies').mockRejectedValueOnce(
      new TmdbApiError('TMDB request failed with status 500.'),
    );

    const response = await request(app).get('/api/movies');

    expect(response.status).toBe(502);
    expect(response.body).toEqual({ error: 'Movie data provider is unavailable' });
  });

  it('responds with a 503 error when TMDB is not configured', async () => {
    vi.spyOn(movieService, 'listMovies').mockRejectedValueOnce(new TmdbConfigurationError());

    const response = await request(app).get('/api/movies');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'Movie data provider is not configured' });
  });
});

describe('GET /api/movies?search=', () => {
  it('passes the search term to the service', async () => {
    const spy = vi
      .spyOn(movieService, 'listMovies')
      .mockResolvedValueOnce(moviePage(1, [sampleMovie]));

    const response = await request(app).get('/api/movies').query({ search: 'GODFATHER' });

    expect(response.status).toBe(200);
    expect(response.body.movies).toEqual([sampleMovie]);
    expect(spy).toHaveBeenCalledWith('GODFATHER', 1, 'movies', {});
  });

  it('returns an empty movie list when nothing matches', async () => {
    vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage(1, []));

    const response = await request(app).get('/api/movies').query({ search: 'no such movie' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ movies: [], page: 1, totalPages: 3 });
  });

  it('passes a blank search through without treating it as a query', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValueOnce(moviePage());

    const response = await request(app).get('/api/movies').query({ search: '   ' });

    expect(response.status).toBe(200);
    expect(spy).toHaveBeenCalledWith('   ', 1, 'movies', {});
  });

  it('rejects a repeated search parameter with a 400 error', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockResolvedValue(moviePage());

    const response = await request(app).get('/api/movies?search=godfather&search=matrix');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect(spy).not.toHaveBeenCalled();
  });

  it('responds with a 500 error when a search cannot be loaded', async () => {
    const spy = vi.spyOn(movieService, 'listMovies').mockRejectedValueOnce(new Error('boom'));

    const response = await request(app).get('/api/movies').query({ search: 'matrix' });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Failed to load movies' });

    spy.mockRestore();
  });
});

describe('GET /api/movies/genres', () => {
  it('responds with genres for the requested category', async () => {
    const spy = vi.spyOn(movieService, 'listGenres').mockResolvedValueOnce([
      { id: 18, name: 'Drama' },
    ]);

    const response = await request(app).get('/api/movies/genres?category=series');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ genres: [{ id: 18, name: 'Drama' }] });
    expect(spy).toHaveBeenCalledWith('series');
  });

  it('defaults to movies and reports provider errors', async () => {
    const spy = vi
      .spyOn(movieService, 'listGenres')
      .mockRejectedValueOnce(new TmdbApiError('TMDB request failed with status 500.'));

    const response = await request(app).get('/api/movies/genres');

    expect(response.status).toBe(502);
    expect(spy).toHaveBeenCalledWith('movies');
  });

  it('rejects an invalid category', async () => {
    const spy = vi.spyOn(movieService, 'listGenres');

    const response = await request(app).get('/api/movies/genres?category=documentary');

    expect(response.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/movies/years', () => {
  it('responds with the release-year range for the requested category', async () => {
    const spy = vi
      .spyOn(movieService, 'listReleaseYears')
      .mockResolvedValueOnce([2024, 1999]);

    const response = await request(app).get('/api/movies/years?category=animation');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({ years: [2024, 1999] });
    expect(spy).toHaveBeenCalledWith('animation');
  });

  it('defaults to movies', async () => {
    const spy = vi.spyOn(movieService, 'listReleaseYears').mockResolvedValueOnce([2024]);

    await request(app).get('/api/movies/years');

    expect(spy).toHaveBeenCalledWith('movies');
  });

  it('responds with 502 when the movie provider fails', async () => {
    vi.spyOn(movieService, 'listReleaseYears').mockRejectedValueOnce(
      new TmdbApiError('TMDB request failed with status 500.'),
    );

    const response = await request(app).get('/api/movies/years');

    expect(response.status).toBe(502);
    expect(response.body).toEqual({ error: 'Movie data provider is unavailable' });
  });

  it('responds with 500 for unexpected errors', async () => {
    vi.spyOn(movieService, 'listReleaseYears').mockRejectedValueOnce(new Error('boom'));

    const response = await request(app).get('/api/movies/years');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Failed to load release years' });
  });
});

describe('GET /api/movies/countries', () => {
  const countryOptions = [
    { code: 'JP', name: 'Japan' },
    { code: 'US', name: 'United States of America' },
  ];

  it('responds with countries and their ISO codes', async () => {
    const spy = vi.spyOn(movieService, 'listCountries').mockResolvedValueOnce(countryOptions);

    const response = await request(app).get('/api/movies/countries');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({ countries: countryOptions });
    expect(spy).toHaveBeenCalledOnce();
  });

  it('responds with 503 when the movie provider is not configured', async () => {
    vi.spyOn(movieService, 'listCountries').mockRejectedValueOnce(
      new TmdbConfigurationError(),
    );

    const response = await request(app).get('/api/movies/countries');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'Movie data provider is not configured' });
  });

  it('responds with 502 when the movie provider fails', async () => {
    vi.spyOn(movieService, 'listCountries').mockRejectedValueOnce(
      new TmdbApiError('TMDB request failed with status 500.'),
    );

    const response = await request(app).get('/api/movies/countries');

    expect(response.status).toBe(502);
    expect(response.body).toEqual({ error: 'Movie data provider is unavailable' });
  });

  it('responds with 500 for unexpected errors', async () => {
    vi.spyOn(movieService, 'listCountries').mockRejectedValueOnce(new Error('boom'));

    const response = await request(app).get('/api/movies/countries');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Failed to load production countries' });
  });
});

describe('GET /api/movies/:id', () => {
  it('responds with a movie when it exists', async () => {
    const spy = vi.spyOn(movieService, 'getMovieById').mockResolvedValueOnce(sampleMovie);

    const response = await request(app).get('/api/movies/155');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({ movie: sampleMovie });
    expect(spy).toHaveBeenCalledWith(155);
  });

  it('responds with 404 when the movie does not exist', async () => {
    vi.spyOn(movieService, 'getMovieById').mockResolvedValueOnce(null);

    const response = await request(app).get('/api/movies/999999');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Movie not found' });
  });

  it('responds with genres, runtime, director and cast for movie details', async () => {
    const movieWithCredits: Movie = {
      ...sampleMovie,
      genres: ['Action', 'Crime', 'Drama'],
      runtime: 152,
      director: 'Christopher Nolan',
      cast: ['Christian Bale', 'Heath Ledger'],
    };
    vi.spyOn(movieService, 'getMovieById').mockResolvedValueOnce(movieWithCredits);

    const response = await request(app).get('/api/movies/155');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ movie: movieWithCredits });
  });

  it('responds with 400 for an invalid movie id', async () => {
    const spy = vi.spyOn(movieService, 'getMovieById').mockResolvedValue(null);

    const response = await request(app).get('/api/movies/not-a-number');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Movie id must be a positive integer' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('responds with 502 when the movie provider fails', async () => {
    vi.spyOn(movieService, 'getMovieById').mockRejectedValueOnce(
      new TmdbApiError('Could not reach TMDB.'),
    );

    const response = await request(app).get('/api/movies/155');

    expect(response.status).toBe(502);
    expect(response.body).toEqual({ error: 'Movie data provider is unavailable' });
  });

  it('responds with 500 when movie details cannot be loaded', async () => {
    const spy = vi.spyOn(movieService, 'getMovieById').mockRejectedValueOnce(new Error('boom'));

    const response = await request(app).get('/api/movies/155');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Failed to load movie details' });

    spy.mockRestore();
  });
});

describe('GET /api/tv/:id', () => {
  it('loads TV details with the tv media type', async () => {
    const spy = vi.spyOn(movieService, 'getMovieById').mockResolvedValueOnce(sampleTvMovie);

    const response = await request(app).get('/api/tv/1396');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({ movie: sampleTvMovie });
    expect(spy).toHaveBeenCalledWith(1396, 'tv');
  });

  it('responds with 404 when the TV entry does not exist', async () => {
    const spy = vi.spyOn(movieService, 'getMovieById').mockResolvedValueOnce(null);

    const response = await request(app).get('/api/tv/999999');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Movie not found' });
    expect(spy).toHaveBeenCalledWith(999999, 'tv');
  });

  it('responds with 400 for an invalid TV id', async () => {
    const spy = vi.spyOn(movieService, 'getMovieById').mockResolvedValue(null);

    const response = await request(app).get('/api/tv/not-a-number');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Movie id must be a positive integer' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('responds with 502 when the movie provider fails', async () => {
    vi.spyOn(movieService, 'getMovieById').mockRejectedValueOnce(
      new TmdbApiError('Could not reach TMDB.'),
    );

    const response = await request(app).get('/api/tv/1396');

    expect(response.status).toBe(502);
    expect(response.body).toEqual({ error: 'Movie data provider is unavailable' });
  });
});
