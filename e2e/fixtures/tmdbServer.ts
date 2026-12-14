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

// The details endpoint adds runtime, genre names, credits (director/cast) and
// production countries. TMDB uses { iso_3166_1, name } objects for countries.
function toDetails(movie: TmdbFixtureMovie) {
  const director = movie.director ?? 'Fixture Director';
  const cast = movie.cast ?? ['Fixture Actor 1', 'Fixture Actor 2', 'Fixture Actor 3'];
  const countries = movie.productionCountries ?? ['United States of America'];

  return {
    ...movie,
    production_countries: countries.map((name) => ({
      iso_3166_1: name.slice(0, 2).toUpperCase(),
      name,
    })),
    credits: {
      crew: [{ id: 1, name: director, job: 'Director', department: 'Directing' }],
      cast: cast.map((name, index) => ({ id: index + 1, name, order: index })),
    },
  };
}

// The videos endpoint returns trailers/teasers for movies that have a trailer
// key. A Clip is included to prove the UI ignores non-trailer videos.
function toVideos(movie: TmdbFixtureMovie) {
  if (!movie.trailerKey) return { id: movie.id, results: [] };

  return {
    id: movie.id,
    results: [
      {
        id: `${movie.trailerKey}-official`,
        key: movie.trailerKey,
        name: 'Official Trailer',
        site: 'YouTube',
        type: 'Trailer',
        official: true,
        published_at: '2020-01-01T00:00:00.000Z',
      },
      {
        id: `${movie.trailerKey}-teaser`,
        key: `${movie.trailerKey}-teaser`,
        name: 'Teaser',
        site: 'YouTube',
        type: 'Teaser',
        official: true,
      },
      {
        id: `${movie.trailerKey}-clip`,
        key: `${movie.trailerKey}-clip`,
        name: 'Clip',
        site: 'YouTube',
        type: 'Clip',
        official: true,
      },
    ],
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

  // TMDB's configuration endpoint returns every country its data can reference.
  // The fixture adds more than the current page contains, so the country filter
  // is not limited to one page.
  if (url.pathname === '/3/configuration/countries') {
    const countries = new Set<string>();
    for (const movie of fixtureMovies) {
      for (const country of movie.productionCountries ?? []) countries.add(country);
    }
    for (const country of [
      'Argentina',
      'Australia',
      'Austria',
      'Belgium',
      'Brazil',
      'Canada',
      'China',
      'Denmark',
      'Finland',
      'France',
      'Germany',
      'Iceland',
      'India',
      'Ireland',
      'Italy',
      'Mexico',
      'Netherlands',
      'New Zealand',
      'Norway',
      'Poland',
      'Portugal',
      'Spain',
      'Sweden',
      'Switzerland',
    ]) {
      countries.add(country);
    }

    sendJson(
      response,
      200,
      [...countries].sort((left, right) => left.localeCompare(right)).map((name) => ({
        iso_3166_1: name.slice(0, 2).toUpperCase(),
        english_name: name,
      })),
    );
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

  const videosMatch = /^\/3\/movie\/([0-9]+)\/videos$/.exec(url.pathname);
  if (videosMatch) {
    const movie = fixtureMovies.find((entry) => entry.id === Number(videosMatch[1]));

    if (!movie) {
      sendJson(response, 404, {
        status_message: 'The resource you requested could not be found.',
      });
      return;
    }

    sendJson(response, 200, toVideos(movie));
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
