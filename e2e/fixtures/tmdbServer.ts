import { createServer, type ServerResponse } from 'node:http';
import {
  animationFixtureMovies,
  fixtureMovies,
  fixtureTvShows,
  type TmdbFixtureMovie,
  type TmdbFixtureTv,
} from './movies.ts';

const PAGE_SIZE = 20;
const port = Number(process.env.E2E_TMDB_PORT) || 3999;

// Animation fixtures include the animated popular movies plus one extra. Keep
// their details/search available without duplicating the shared entries.
const allMovieFixtures = [
  ...new Map<number, TmdbFixtureMovie>(
    [...fixtureMovies, ...animationFixtureMovies].map(
      (movie): [number, TmdbFixtureMovie] => [movie.id, movie],
    ),
  ).values(),
];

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

// The videos endpoint returns trailers/teasers for entries that have a trailer
// key. A Clip is included to prove the UI ignores non-trailer videos.
function toVideos(entry: { id: number; trailerKey?: string | null }) {
  if (!entry.trailerKey) return { id: entry.id, results: [] };

  return {
    id: entry.id,
    results: [
      {
        id: `${entry.trailerKey}-official`,
        key: entry.trailerKey,
        name: 'Official Trailer',
        site: 'YouTube',
        type: 'Trailer',
        official: true,
        published_at: '2020-01-01T00:00:00.000Z',
      },
      {
        id: `${entry.trailerKey}-teaser`,
        key: `${entry.trailerKey}-teaser`,
        name: 'Teaser',
        site: 'YouTube',
        type: 'Teaser',
        official: true,
      },
      {
        id: `${entry.trailerKey}-clip`,
        key: `${entry.trailerKey}-clip`,
        name: 'Clip',
        site: 'YouTube',
        type: 'Clip',
        official: true,
      },
    ],
  };
}

// TV list responses use name/first_air_date instead of title/release_date.
function toTvListItem(show: TmdbFixtureTv) {
  return {
    id: show.id,
    name: show.name,
    first_air_date: show.first_air_date,
    poster_path: show.poster_path,
    backdrop_path: show.backdrop_path,
    overview: show.overview,
    vote_average: show.vote_average,
    popularity: show.popularity,
    genre_ids: show.genres.map((genre) => genre.id),
  };
}

// TV details add episode_run_time, created_by and countries to the list fields.
function toTvDetails(show: TmdbFixtureTv) {
  const createdBy = show.createdBy ?? [];
  const countries = show.productionCountries ?? ['United States of America'];

  return {
    id: show.id,
    name: show.name,
    first_air_date: show.first_air_date,
    episode_run_time: show.episode_run_time,
    poster_path: show.poster_path,
    backdrop_path: show.backdrop_path,
    overview: show.overview,
    vote_average: show.vote_average,
    popularity: show.popularity,
    genres: show.genres,
    production_countries: countries.map((name) => ({
      iso_3166_1: name.slice(0, 2).toUpperCase(),
      name,
    })),
    created_by: createdBy.map((name, index) => ({ id: index + 1, name })),
    credits: {
      crew: createdBy.slice(0, 1).map((name, index) => ({
        id: index + 1,
        name,
        job: 'Director',
        department: 'Directing',
      })),
      cast: (show.cast ?? []).map((name, index) => ({ id: index + 1, name, order: index })),
    },
  };
}

// TMDB's /genre/movie/list and /genre/tv/list responses, built from the genres
// used by the fixtures.
function genreListBody() {
  return genreList(allMovieFixtures);
}

function genreTvListBody() {
  return genreList(fixtureTvShows);
}

function genreList(items: { genres: { id: number; name: string }[] }[]) {
  const genres = new Map<number, string>();
  for (const item of items) {
    for (const genre of item.genres) genres.set(genre.id, genre.name);
  }

  return { genres: [...genres].map(([id, name]) => ({ id, name })) };
}

function readPage(value: string | null): number {
  if (value === null || !/^[0-9]+$/.test(value)) return 1;
  return Math.max(1, Number(value));
}

function paginateItems<T>(items: T[], page: number, toItem: (item: T) => unknown) {
  const start = (page - 1) * PAGE_SIZE;

  return {
    page,
    total_pages: items.length === 0 ? 0 : Math.ceil(items.length / PAGE_SIZE),
    total_results: items.length,
    results: items.slice(start, start + PAGE_SIZE).map(toItem),
  };
}

function paginate(movies: TmdbFixtureMovie[], page: number) {
  return paginateItems(movies, page, toListItem);
}

function paginateTv(shows: TmdbFixtureTv[], page: number) {
  return paginateItems(shows, page, toTvListItem);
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

  // Animation uses TMDB's discover endpoint with the Animation genre id.
  if (url.pathname === '/3/discover/movie') {
    const movies =
      url.searchParams.get('with_genres') === '16' ? animationFixtureMovies : [];
    sendJson(response, 200, paginate(movies, readPage(url.searchParams.get('page'))));
    return;
  }

  if (url.pathname === '/3/tv/popular') {
    sendJson(response, 200, paginateTv(fixtureTvShows, readPage(url.searchParams.get('page'))));
    return;
  }

  if (url.pathname === '/3/genre/movie/list') {
    sendJson(response, 200, genreListBody());
    return;
  }

  if (url.pathname === '/3/genre/tv/list') {
    sendJson(response, 200, genreTvListBody());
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
        : allMovieFixtures.filter((movie) => movie.title.toLowerCase().includes(query));

    sendJson(response, 200, paginate(matches, readPage(url.searchParams.get('page'))));
    return;
  }

  if (url.pathname === '/3/search/tv') {
    const query = (url.searchParams.get('query') ?? '').trim().toLowerCase();
    const matches =
      query === ''
        ? []
        : fixtureTvShows.filter((show) => show.name.toLowerCase().includes(query));

    sendJson(response, 200, paginateTv(matches, readPage(url.searchParams.get('page'))));
    return;
  }

  const tvVideosMatch = /^\/3\/tv\/([0-9]+)\/videos$/.exec(url.pathname);
  if (tvVideosMatch) {
    const show = fixtureTvShows.find((entry) => entry.id === Number(tvVideosMatch[1]));

    if (!show) {
      sendJson(response, 404, {
        status_message: 'The resource you requested could not be found.',
      });
      return;
    }

    sendJson(response, 200, toVideos(show));
    return;
  }

  const videosMatch = /^\/3\/movie\/([0-9]+)\/videos$/.exec(url.pathname);
  if (videosMatch) {
    const movie = allMovieFixtures.find((entry) => entry.id === Number(videosMatch[1]));

    if (!movie) {
      sendJson(response, 404, {
        status_message: 'The resource you requested could not be found.',
      });
      return;
    }

    sendJson(response, 200, toVideos(movie));
    return;
  }

  const tvDetailsMatch = /^\/3\/tv\/([0-9]+)$/.exec(url.pathname);
  if (tvDetailsMatch) {
    const show = fixtureTvShows.find((entry) => entry.id === Number(tvDetailsMatch[1]));

    if (!show) {
      sendJson(response, 404, {
        status_message: 'The resource you requested could not be found.',
      });
      return;
    }

    sendJson(response, 200, toTvDetails(show));
    return;
  }

  const detailsMatch = /^\/3\/movie\/([0-9]+)$/.exec(url.pathname);
  if (detailsMatch) {
    const movie = allMovieFixtures.find((entry) => entry.id === Number(detailsMatch[1]));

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
