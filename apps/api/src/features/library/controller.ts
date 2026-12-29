import type { Response } from 'express';
import type { AuthUser } from '../auth/types.ts';
import { isRecord } from '../../shared/utils.ts';
import { libraryService } from './service.ts';
import { parseMediaType, parseMovie, parseMovieId } from './validation.ts';

export function authenticatedUser(response: Response): AuthUser {
  const user = response.locals.user;
  if (!user) {
    throw new Error('Authenticated user is missing from request context');
  }
  return user;
}

export function requestMovie(body: unknown) {
  if (isRecord(body) && 'movie' in body) {
    return parseMovie(body.movie);
  }
  return parseMovie(body);
}

export async function listLibrary(response: Response): Promise<void> {
  response.json(await libraryService.list(authenticatedUser(response).id));
}

export async function addWatchlist(response: Response, body: unknown): Promise<void> {
  const movie = requestMovie(body);
  response.status(201).json(await libraryService.addWatchlist(authenticatedUser(response).id, movie));
}

export async function removeWatchlist(response: Response, mediaTypeParam: unknown, movieIdParam: unknown): Promise<void> {
  const mediaType = parseMediaType(mediaTypeParam);
  const movieId = parseMovieId(movieIdParam);
  await libraryService.removeWatchlist(authenticatedUser(response).id, mediaType, movieId);
  response.status(204).end();
}

export async function markWatched(response: Response, body: unknown): Promise<void> {
  const movie = requestMovie(body);
  response.status(201).json(await libraryService.markWatched(authenticatedUser(response).id, movie));
}

export async function removeWatched(response: Response, mediaTypeParam: unknown, movieIdParam: unknown): Promise<void> {
  const mediaType = parseMediaType(mediaTypeParam);
  const movieId = parseMovieId(movieIdParam);
  await libraryService.removeWatched(authenticatedUser(response).id, mediaType, movieId);
  response.status(204).end();
}

export async function addHistory(response: Response, body: unknown): Promise<void> {
  const movie = requestMovie(body);
  response.status(201).json(await libraryService.addHistory(authenticatedUser(response).id, movie));
}
