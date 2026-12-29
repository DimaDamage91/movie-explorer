import type { Request, Response } from 'express';
import { movieService } from './service.ts';
import {
  parseCatalogCategory,
  parseCatalogFilters,
  parseMediaId,
  parseMoviePage,
  parseRequestedMovieType,
  parseSearch,
} from './validation.ts';
import type { MediaType, MovieListResponse } from './types.ts';

export async function listMovies(request: Request, response: Response): Promise<void> {
  const search = parseSearch(request.query.search);
  const page = parseMoviePage(request.query.page);
  const category = parseCatalogCategory(request.query.category);
  const query: Record<string, unknown> = { ...request.query };
  const filters = parseCatalogFilters(query);
  const moviePage = await movieService.listMovies(search, page, category, filters);
  const body: MovieListResponse = {
    movies: moviePage.movies,
    page: moviePage.page,
    totalPages: moviePage.totalPages,
  };
  response.json(body);
}

export async function listGenres(request: Request, response: Response): Promise<void> {
  const category = parseCatalogCategory(request.query.category);
  response.json({ genres: await movieService.listGenres(category) });
}

export async function listYears(request: Request, response: Response): Promise<void> {
  const category = parseCatalogCategory(request.query.category);
  response.json({ years: await movieService.listReleaseYears(category) });
}

export async function listCountries(_request: Request, response: Response): Promise<void> {
  response.json({ countries: await movieService.listCountries() });
}

export async function getMovieDetails(
  request: Request,
  response: Response,
  mediaType: MediaType,
): Promise<void> {
  const requestedType = parseRequestedMovieType(
    typeof request.query.type === 'string' ? request.query.type : undefined,
  );
  const rawId = typeof request.params.id === 'string' ? request.params.id : undefined;
  const id = parseMediaId(rawId);
  const movie =
    requestedType === 'movie' && mediaType === 'movie'
      ? await movieService.getMovieById(id)
      : await movieService.getMovieById(id, mediaType);

  if (!movie) {
    response.status(404).json({ error: 'Movie not found' });
    return;
  }

  response.json({ movie });
}
