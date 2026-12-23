import type { Express, Response } from 'express';
import { getMovieDetails, listCountries, listGenres, listMovies, listYears } from './controller.ts';
import { MovieValidationError } from './validation.ts';
import { TmdbApiError, TmdbConfigurationError } from './repositories/tmdbMovieRepository.ts';

function sendMovieError(response: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof MovieValidationError) {
    response.status(400).json({ error: error.message });
    return;
  }

  if (error instanceof TmdbConfigurationError) {
    response.status(503).json({ error: 'Movie data provider is not configured' });
    return;
  }

  if (error instanceof TmdbApiError) {
    response.status(502).json({ error: 'Movie data provider is unavailable' });
    return;
  }

  response.status(500).json({ error: fallbackMessage });
}

export function registerMoviesRoutes(app: Express): void {
  app.get('/api/movies', async (request, response) => {
    try {
      await listMovies(request, response);
    } catch (error) {
      sendMovieError(response, error, 'Failed to load movies');
    }
  });

  app.get('/api/movies/genres', async (request, response) => {
    try {
      await listGenres(request, response);
    } catch (error) {
      sendMovieError(response, error, 'Failed to load movie genres');
    }
  });

  app.get('/api/movies/years', async (request, response) => {
    try {
      await listYears(request, response);
    } catch (error) {
      sendMovieError(response, error, 'Failed to load release years');
    }
  });

  app.get('/api/movies/countries', async (request, response) => {
    try {
      await listCountries(request, response);
    } catch (error) {
      sendMovieError(response, error, 'Failed to load production countries');
    }
  });

  app.get('/api/movies/:id', async (request, response) => {
    try {
      await getMovieDetails(request, response, 'movie');
    } catch (error) {
      sendMovieError(response, error, 'Failed to load movie details');
    }
  });

  // TV entries use the same Movie response shape, but their ids can overlap with
  // movie ids, so they live under their own resource path.
  app.get('/api/tv/:id', async (request, response) => {
    try {
      await getMovieDetails(request, response, 'tv');
    } catch (error) {
      sendMovieError(response, error, 'Failed to load movie details');
    }
  });
}

export { movieService } from './service.ts';
export { TmdbApiError, TmdbConfigurationError } from './repositories/tmdbMovieRepository.ts';
export type { Movie, MoviePage } from './types.ts';
