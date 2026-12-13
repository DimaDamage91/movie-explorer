import { createServer, type ServerResponse } from 'node:http';
import { fixtureMovies, type TmdbFixtureMovie } from './movies.ts';

const PAGE_SIZE = 20;
const port = Number(process.env.E2E_TMDB_PORT) || 3999;

// A 1x1 transparent PNG, served for every poster and backdrop request.
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=',
  'base64',
);

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

// TMDB list endpoints do not include genre names or runtime, only ids.
function toListItem(movie: TmdbFixtureMovie) {
  return {
    id: movie.id,
    title: movie.title,
    release_date: movie.release_date,
    poster_path: movie.poster_path,
    backdrop_path: movie.backdrop_path,
    overview: movie.overview,
    vote_average: movie.vote_average,
    popularity: movie.popularity,
    genre_ids: movie.genres.map((genre) => genre.id),
  };
}

// The details endpoint adds runtime, genre names and credits (director/cast).
function toDetails(movie: TmdbFixtureMovie) {
  const director = movie.director ?? 'Fixture Director';
  const cast = movie.cast ?? ['Fixture Actor 1', 'Fixture Actor 2', 'Fixture Actor 3'];

  return {
    ...movie,
    credits: {
      crew: [{ id: 1, name: director, job: 'Director', department: 'Directing' }],
      cast: cast.map((name, index) => ({ id: index + 1, name, order: index })),
    },
  };
}

// TMDB's /genre/movie/list response, built from the genres used by the fixtures.
function genreListBody() {
  const genres = new Map<number, string>();
  for (const movie of fixtureMovies) {
    for (const genre of movie.genres) genres.set(genre.id, genre.name);
  }

  return { genres: [...genres].map(([id, name]) => ({ id, name })) };
}

function readPage(value: string | null): number {
  if (value === null || !/^[0-9]+$/.test(value)) return 1;
  return Math.max(1, Number(value));
}

function paginate(movies: TmdbFixtureMovie[], page: number) {
  const start = (page - 1) * PAGE_SIZE;

  return {
    page,
    total_pages: movies.length === 0 ? 0 : Math.ceil(movies.length / PAGE_SIZE),
    total_results: movies.length,
    results: movies.slice(start, start + PAGE_SIZE).map(toListItem),
  };
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? '127.0.0.1'}`);

  if (url.pathname === '/health') {
    response.writeHead(200, { 'Content-Type': 'text/plain' });
    response.end('ok');
    return;
  }

  if (url.pathname.startsWith('/images/')) {
    response.writeHead(200, { 'Content-Type': 'image/png' });
    response.end(pixel);
    return;
  }

  if (url.pathname === '/3/movie/popular') {
    sendJson(response, 200, paginate(fixtureMovies, readPage(url.searchParams.get('page'))));
    return;
  }

  if (url.pathname === '/3/genre/movie/list') {
    sendJson(response, 200, genreListBody());
    return;
  }

  if (url.pathname === '/3/search/movie') {
    const query = (url.searchParams.get('query') ?? '').trim().toLowerCase();
    const matches =
      query === ''
        ? []
        : fixtureMovies.filter((movie) => movie.title.toLowerCase().includes(query));

    sendJson(response, 200, paginate(matches, readPage(url.searchParams.get('page'))));
    return;
  }

  const detailsMatch = /^\/3\/movie\/([0-9]+)$/.exec(url.pathname);
  if (detailsMatch) {
    const movie = fixtureMovies.find((entry) => entry.id === Number(detailsMatch[1]));

    if (!movie) {
      sendJson(response, 404, {
        status_message: 'The resource you requested could not be found.',
      });
      return;
    }

    sendJson(response, 200, toDetails(movie));
    return;
  }

  sendJson(response, 404, { status_message: 'Not found' });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`TMDB fixture server listening on http://127.0.0.1:${port}`);
});
