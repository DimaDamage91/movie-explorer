import { Router, type Express, type Response } from 'express';
import { requireAuth, requireTrustedOrigin } from '../auth/routes.ts';
import type { AuthUser } from '../auth/types.ts';
import { DatabaseNotConfiguredError } from '../db.ts';
import { libraryService } from './service.ts';
import { LibraryValidationError } from './types.ts';
import { parseImportPayload, parseMediaType, parseMovie, parseMovieId } from './validation.ts';

function authenticatedUser(response: Response): AuthUser {
  return response.locals.user as AuthUser;
}

function sendLibraryError(response: Response, error: unknown): void {
  if (error instanceof LibraryValidationError) {
    response.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof DatabaseNotConfiguredError) {
    response.status(503).json({ error: error.message });
    return;
  }
  response.status(500).json({ error: 'Library request failed' });
}

function requestMovie(body: unknown) {
  if (typeof body === 'object' && body !== null && 'movie' in body) {
    return parseMovie((body as { movie: unknown }).movie);
  }
  return parseMovie(body);
}

export function registerLibraryRoutes(app: Express): void {
  const router = Router();
  router.use(requireTrustedOrigin);
  router.use(requireAuth);

  router.get('/', async (_request, response) => {
    try {
      response.json(await libraryService.list(authenticatedUser(response).id));
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.post('/watchlist', async (request, response) => {
    try {
      const movie = requestMovie(request.body);
      response.status(201).json(await libraryService.addWatchlist(authenticatedUser(response).id, movie));
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.delete('/watchlist/:mediaType/:movieId', async (request, response) => {
    try {
      const mediaType = parseMediaType(request.params.mediaType);
      const movieId = parseMovieId(request.params.movieId);
      await libraryService.removeWatchlist(authenticatedUser(response).id, mediaType, movieId);
      response.status(204).end();
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.post('/watched', async (request, response) => {
    try {
      const movie = requestMovie(request.body);
      response.status(201).json(await libraryService.markWatched(authenticatedUser(response).id, movie));
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.delete('/watched/:mediaType/:movieId', async (request, response) => {
    try {
      const mediaType = parseMediaType(request.params.mediaType);
      const movieId = parseMovieId(request.params.movieId);
      await libraryService.removeWatched(authenticatedUser(response).id, mediaType, movieId);
      response.status(204).end();
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.post('/history', async (request, response) => {
    try {
      const movie = requestMovie(request.body);
      response.status(201).json(await libraryService.addHistory(authenticatedUser(response).id, movie));
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.post('/import', async (request, response) => {
    try {
      const data = parseImportPayload(request.body);
      await libraryService.import(authenticatedUser(response).id, data);
      response.json({ imported: true });
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  app.use('/api/library', router);
}
