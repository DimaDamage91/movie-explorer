import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type Response } from 'express';
import { movieService } from './movies/movieService.ts';
import { TmdbApiError, TmdbConfigurationError } from './movies/tmdbMovieRepository.ts';
import type { CatalogCategory, MediaType, MovieListResponse } from './movies/types.ts';

const MAX_MOVIE_PAGE = 500;
const CATALOG_CATEGORIES: CatalogCategory[] = ['movies', 'animation', 'series'];

function parseMoviePage(value: unknown): number | null {
  if (value === undefined) return 1;
  if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) return null;

  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 1 || page > MAX_MOVIE_PAGE) return null;
  return page;
}

function parseCatalogCategory(value: unknown): CatalogCategory | null {
  if (value === undefined) return 'movies';
  if (typeof value !== 'string' || !CATALOG_CATEGORIES.includes(value as CatalogCategory)) {
    return null;
  }
  return value as CatalogCategory;
}

function sendMovieError(response: Response, error: unknown, fallbackMessage: string) {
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

interface PackageInfo {
  name: string;
  version: string;
}

// Read the name and version from apps/api/package.json.
// The relative URL works both from src/ (development) and dist/ (production build).
const packageInfo = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as PackageInfo;

// The Express app is exported so tests can call it without opening a network port.
export const app = express();

// Parse JSON request bodies (needed as soon as you add POST/PUT endpoints).
app.use(express.json());

app.get('/api/version', (_request, response) => {
  response.json({ name: packageInfo.name, version: packageInfo.version });
});

app.get('/api/movies', async (request, response) => {
  // `?search=` is optional. Only a single text value is accepted, so a repeated
  // parameter (`?search=a&search=b`) is rejected instead of silently picking one.
  const search = request.query.search;

  if (search !== undefined && typeof search !== 'string') {
    response.status(400).json({ error: 'Search must be a single text value' });
    return;
  }

  const page = parseMoviePage(request.query.page);

  if (page === null) {
    response.status(400).json({ error: `Page must be an integer between 1 and ${MAX_MOVIE_PAGE}` });
    return;
  }

  const category = parseCatalogCategory(request.query.category);
  if (category === null) {
    response.status(400).json({
      error: `Category must be one of: ${CATALOG_CATEGORIES.join(', ')}`,
    });
    return;
  }

  try {
    // Keep the default call signature stable for existing consumers and tests.
    const moviePage =
      category === 'movies'
        ? await movieService.listMovies(search, page)
        : await movieService.listMovies(search, page, category);
    const body: MovieListResponse = {
      movies: moviePage.movies,
      page: moviePage.page,
      totalPages: moviePage.totalPages,
    };
    response.json(body);
  } catch (error) {
    sendMovieError(response, error, 'Failed to load movies');
  }
});

app.get('/api/movies/years', async (_request, response) => {
  try {
    const years = await movieService.listReleaseYears();
    response.json({ years });
  } catch (error) {
    sendMovieError(response, error, 'Failed to load release years');
  }
});

app.get('/api/movies/countries', async (_request, response) => {
  try {
    const countries = await movieService.listProductionCountries();
    response.json({ countries });
  } catch (error) {
    sendMovieError(response, error, 'Failed to load production countries');
  }
});

function isValidMediaId(rawId: string | undefined): rawId is string {
  return rawId !== undefined && /^[0-9]+$/.test(rawId) && Number.isSafeInteger(Number(rawId)) && Number(rawId) > 0;
}

async function sendMediaDetails(
  response: Response,
  rawId: string | undefined,
  mediaType: MediaType,
) {
  if (!isValidMediaId(rawId)) {
    response.status(400).json({ error: 'Movie id must be a positive integer' });
    return;
  }

  const id = Number(rawId);

  try {
    // Keep the default movie call signature stable for existing consumers.
    const movie = mediaType === 'movie' ? await movieService.getMovieById(id) : await movieService.getMovieById(id, mediaType);

    if (!movie) {
      response.status(404).json({ error: 'Movie not found' });
      return;
    }

    response.json({ movie });
  } catch (error) {
    sendMovieError(response, error, 'Failed to load movie details');
  }
}

app.get('/api/movies/:id', async (request, response) => {
  const requestedType = request.query.type;
  if (requestedType !== undefined && requestedType !== 'movie') {
    response.status(400).json({ error: 'Type must be movie or tv' });
    return;
  }

  await sendMediaDetails(response, request.params.id, 'movie');
});

// TV entries use the same Movie response shape, but their ids can overlap with
// movie ids, so they live under their own resource path.
app.get('/api/tv/:id', async (request, response) => {
  await sendMediaDetails(response, request.params.id, 'tv');
});

// Production: serve the built frontend (apps/web/dist) from Express, so the whole
// application runs as one service on one port. Unknown /api routes still return 404,
// every other GET request gets index.html (the React app decides what to show).
// In development Vite serves the frontend instead, so this is not used there.
export function serveFrontend(target: Express, distDir: string) {
  target.use(express.static(distDir));
  target.use((request, response, next) => {
    if (request.method !== 'GET' || request.path.startsWith('/api')) {
      next();
      return;
    }
    response.sendFile(path.join(distDir, 'index.html'));
  });
}

// Start the HTTP server only when this file is run directly
// (`npm run dev` / `npm start`), not when it is imported by tests.
if (import.meta.main) {
  // Hosting platforms usually pass the port in PORT. Locally API_PORT or 3001 is used.
  const port = Number(process.env.PORT) || Number(process.env.API_PORT) || 3001;

  // Serve the frontend only from the production build (`npm run build`, then `npm start`
  // runs dist/server.js). `npm run dev` runs src/server.ts and leaves the frontend to Vite.
  const runningBuild = path.basename(path.dirname(fileURLToPath(import.meta.url))) === 'dist';
  const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));
  if (runningBuild && existsSync(path.join(webDist, 'index.html'))) {
    serveFrontend(app, webDist);
    console.log(`Serving the frontend from ${webDist}`);
  }

  app.listen(port, (error) => {
    // Express 5 reports startup problems here, for example "port already in use".
    if (error) throw error;

    console.log(`API server listening on http://localhost:${port}`);
  });
}
