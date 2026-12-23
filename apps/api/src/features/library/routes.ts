import { Router, type Express, type Response } from 'express';
import { requireAuth } from '../auth/routes.ts';
import { DatabaseNotConfiguredError } from '../../db/pool.ts';
import { LibraryValidationError } from './types.ts';
import {
  addHistory,
  addWatchlist,
  listLibrary,
  markWatched,
  removeWatched,
  removeWatchlist,
} from './controller.ts';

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

export function registerLibraryRoutes(app: Express): void {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (_request, response) => {
    try {
      await listLibrary(response);
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.post('/watchlist', async (request, response) => {
    try {
      await addWatchlist(response, request.body);
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.delete('/watchlist/:mediaType/:movieId', async (request, response) => {
    try {
      await removeWatchlist(response, request.params.mediaType, request.params.movieId);
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.post('/watched', async (request, response) => {
    try {
      await markWatched(response, request.body);
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.delete('/watched/:mediaType/:movieId', async (request, response) => {
    try {
      await removeWatched(response, request.params.mediaType, request.params.movieId);
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  router.post('/history', async (request, response) => {
    try {
      await addHistory(response, request.body);
    } catch (error) {
      sendLibraryError(response, error);
    }
  });

  app.use('/api/library', router);
}
