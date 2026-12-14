import { describe, expect, it, vi } from 'vitest';
import {
  TmdbApiError,
  TmdbConfigurationError,
  TmdbMovieRepository,
} from './tmdbMovieRepository.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

type FetchHandler = (url: URL) => Response;

function createFetchMock(handler: FetchHandler) {
  return vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>(
    async (input) => handler(new URL(String(input))),
  );
}

const genreList = [
  { id: 18, name: 'Drama' },
  { id: 80, name: 'Crime' },
];

const popularPayload = {
  page: 1,
  total_pages: 3,
  results: [
    {
      id: 278,
      title: 'The Shawshank Redemption',
      release_date: '1994-09-23',
      poster_path: '/shawshank.jpg',
      backdrop_path: '/shawshank-backdrop.jpg',
      overview: 'Imprisoned in the 1940s.',
      vote_average: 8.73,
      popularity: 120.5,
      genre_ids: [18, 80],
    },
    {
      id: 680,
      title: 'Pulp Fiction',
      release_date: '',
      poster_path: null,
      backdrop_path: null,
      overview: null,
      vote_average: 0,
      popularity: 80.2,
      genre_ids: [80],
    },
    {
      id: 1,
      title: 'Movie with missing optional fields',
    },
    { id: 'not-a-number', title: 'Invalid entry' },
    null,
  ],
};

describe('TmdbMovieRepository popular movies', () => {
  it('maps list responses and enriches them with genre names and runtime', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname === '/3/genre/movie/list') return jsonResponse({ genres: genreList });
      if (url.pathname === '/3/movie/popular') return jsonResponse(popularPayload);
      if (url.pathname === '/3/movie/278') {
        return jsonResponse({
          id: 278,
          title: 'The Shawshank Redemption',
          runtime: 142,
          production_countries: [
            { iso_3166_1: 'US', name: 'United States of America' },
            { iso_3166_1: 'GB', name: 'United Kingdom' },
          ],
          genres: [
            { id: 18, name: 'Drama' },
            { id: 80, name: 'Crime' },
          ],
        });
      }
      return jsonResponse({ status_message: 'Not found' }, 404);
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    const result = await repository.listMovies(2);

    expect(result).toEqual({
      page: 1,
      totalPages: 3,
      movies: [
        {
          id: 278,
          title: 'The Shawshank Redemption',
          releaseYear: 1994,
          posterUrl: 'https://image.tmdb.org/t/p/w500/shawshank.jpg',
          backdropUrl: 'https://image.tmdb.org/t/p/w1280/shawshank-backdrop.jpg',
          overview: 'Imprisoned in the 1940s.',
          rating: 8.7,
          releaseDate: '1994-09-23',
          popularity: 120.5,
          productionCountries: ['United States of America', 'United Kingdom'],
          genres: ['Drama', 'Crime'],
          runtime: 142,
        },
        {
          id: 680,
          title: 'Pulp Fiction',
          releaseYear: null,
          posterUrl: null,
          backdropUrl: null,
          overview: '',
          rating: null,
          popularity: 80.2,
          // Details are missing for this movie, but the list genres still show.
          genres: ['Crime'],
        },
        {
          id: 1,
          title: 'Movie with missing optional fields',
          releaseYear: null,
          posterUrl: null,
          backdropUrl: null,
          overview: '',
          rating: null,
        },
      ],
    });

    const [input] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    expect(url.origin).toBe('https://api.themoviedb.org');
    expect(url.pathname).toBe('/3/movie/popular');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('language')).toBe('en-US');
    expect(url.searchParams.get('api_key')).toBe('test-key');

    const detailsCall = fetchMock.mock.calls
      .map(([calledInput]) => new URL(String(calledInput)))
      .find((calledUrl) => calledUrl.pathname === '/3/movie/278');
    expect(detailsCall?.searchParams.get('append_to_response')).toBe('credits');
  });

  it('caches genre names and movie details across requests', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname === '/3/genre/movie/list') return jsonResponse({ genres: genreList });
      if (url.pathname === '/3/movie/popular') return jsonResponse(popularPayload);
      if (url.pathname === '/3/movie/278') {
        return jsonResponse({ id: 278, title: 'The Shawshank Redemption', runtime: 142 });
      }
      return jsonResponse({ status_message: 'Not found' }, 404);
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await repository.listMovies();
    const callsAfterFirstPage = fetchMock.mock.calls.length;

    await repository.listMovies();
    // Only the popular list is requested again; genres and details are cached.
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirstPage + 1);

    await repository.getMovieById(278);
    // The details page reuses the cached details from the list enrichment and
    // only adds the optional videos lookup.
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirstPage + 2);
    const videosCall = fetchMock.mock.calls
      .map(([calledInput]) => new URL(String(calledInput)))
      .find((calledUrl) => calledUrl.pathname === '/3/movie/278/videos');
    expect(videosCall).toBeDefined();

    await repository.getMovieById(278);
    // Videos are cached as well.
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirstPage + 2);
  });

  it('still returns the list when the genre list or a movie details request fails', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname === '/3/genre/movie/list') return jsonResponse({ error: 'boom' }, 500);
      if (url.pathname === '/3/movie/popular') {
        return jsonResponse({
          page: 1,
          total_pages: 1,
          results: [
            { id: 10, title: 'Fixture Movie', vote_average: 7.25, genre_ids: [18] },
            { id: 11, title: 'Another Movie' },
          ],
        });
      }
      return jsonResponse({ error: 'boom' }, 500);
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    const result = await repository.listMovies();

    expect(result.movies.map((movie) => movie.title)).toEqual(['Fixture Movie', 'Another Movie']);
    expect(result.movies[0]?.genres).toBeUndefined();
    expect(result.movies[0]?.runtime).toBeUndefined();
  });

  it('uses the access token as a Bearer header and not as a query parameter', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname === '/3/genre/movie/list') return jsonResponse({ genres: [] });
      return jsonResponse({ page: 1, total_pages: 1, results: [] });
    });
    const repository = new TmdbMovieRepository({
      accessToken: 'secret-token',
      fetch: fetchMock,
    });

    await repository.listMovies();

    const [input, init] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);

    expect(url.searchParams.has('api_key')).toBe(false);
    expect(headers.get('authorization')).toBe('Bearer secret-token');
    expect(headers.get('accept')).toBe('application/json');
  });

  it('supports a custom API and image base URL', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname === '/3/genre/movie/list') return jsonResponse({ genres: genreList });
      if (url.pathname === '/3/movie/popular') {
        return jsonResponse({
          page: 2,
          total_pages: 2,
          results: [
            {
              id: 10,
              title: 'Fixture Movie',
              release_date: '2020-01-01',
              poster_path: 'fixture.jpg',
              backdrop_path: '',
              overview: 'Fixture overview',
              vote_average: 7.25,
              genre_ids: [18],
            },
          ],
        });
      }
      if (url.pathname === '/3/movie/10') {
        return jsonResponse({ id: 10, title: 'Fixture Movie', runtime: 101 });
      }
      return jsonResponse({ status_message: 'Not found' }, 404);
    });
    const repository = new TmdbMovieRepository({
      apiKey: 'test-key',
      baseUrl: 'http://127.0.0.1:3999/3/',
      imageBaseUrl: 'http://127.0.0.1:3999/images/',
      fetch: fetchMock,
    });

    const result = await repository.listMovies(2);

    const [input] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    expect(url.pathname).toBe('/3/movie/popular');
    expect(result.movies[0]?.posterUrl).toBe('http://127.0.0.1:3999/images/w500/fixture.jpg');
    expect(result.movies[0]?.backdropUrl).toBeNull();
    expect(result.movies[0]?.rating).toBe(7.3);
    expect(result.movies[0]?.genres).toEqual(['Drama']);
    expect(result.movies[0]?.runtime).toBe(101);
  });

  it('clamps pages above the TMDB maximum', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname === '/3/genre/movie/list') return jsonResponse({ genres: [] });
      return jsonResponse({ page: 1, total_pages: 1, results: [] });
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await repository.listMovies(9999);

    const [input] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    expect(url.searchParams.get('page')).toBe('500');
  });
});

describe('TmdbMovieRepository release years', () => {
  it('collects the actual years from the popular catalog, newest first, and caches them', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname !== '/3/movie/popular') {
        return jsonResponse({ status_message: 'Not found' }, 404);
      }

      const page = Number(url.searchParams.get('page'));
      return jsonResponse({
        page,
        total_pages: 5,
        results: [
          {
            id: page,
            title: `Fixture Movie ${page}`,
            release_date: page === 1 ? '2019-05-01' : '1980-01-01',
          },
          { id: 100 + page, title: 'Movie without a date' },
        ].filter((movie) => !(page === 2 && movie.id === 102)),
      });
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.listReleaseYears()).resolves.toEqual([2019, 1980]);

    const requestedPages = fetchMock.mock.calls.map(([input]) =>
      new URL(String(input)).searchParams.get('page'),
    );
    expect(requestedPages).toEqual(['1', '2', '3', '4', '5']);

    const callsAfterFirstLookup = fetchMock.mock.calls.length;
    await repository.listReleaseYears();
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirstLookup);
  });

  it('deduplicates years and ignores invalid payloads', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname !== '/3/movie/popular') return jsonResponse({ results: [] });

      return jsonResponse({
        page: Number(url.searchParams.get('page')),
        total_pages: 5,
        results: [
          { id: 1, title: 'A', release_date: '2021-01-01' },
          { id: 2, title: 'B', release_date: '2021-09-09' },
          { id: 3, title: 'C', release_date: '1999-12-31' },
          { id: 4, title: 'D', release_date: '' },
          { id: 5, title: 'E' },
          null,
        ],
      });
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.listReleaseYears()).resolves.toEqual([2021, 1999]);
  });
});

describe('TmdbMovieRepository production countries', () => {
  it('maps readable country names from the TMDB configuration and caches them', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname !== '/3/configuration/countries') {
        return jsonResponse({ status_message: 'Not found' }, 404);
      }

      return jsonResponse([
        { iso_3166_1: 'US', english_name: 'United States of America', native_name: 'États-Unis' },
        { iso_3166_1: 'JP', english_name: 'Japan' },
        { iso_3166_1: 'KR', english_name: 'South Korea' },
        { iso_3166_1: 'ZZ', native_name: 'No English name' },
        { iso_3166_1: '', english_name: '   ' },
        null,
      ]);
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.listProductionCountries()).resolves.toEqual([
      'Japan',
      'South Korea',
      'United States of America',
      'ZZ',
    ]);
    expect(fetchMock).toHaveBeenCalledOnce();

    await repository.listProductionCountries();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects with a TMDB error when the country list cannot be loaded', async () => {
    const fetchMock = createFetchMock(() => jsonResponse({ status_message: 'Down' }, 500));
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.listProductionCountries()).rejects.toBeInstanceOf(TmdbApiError);
  });
});

describe('TmdbMovieRepository search', () => {
  it('searches TMDB by title, maps genres and passes the requested page', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname === '/3/genre/movie/list') return jsonResponse({ genres: genreList });
      if (url.pathname === '/3/search/movie') {
        return jsonResponse({
          page: 2,
          total_pages: 4,
          results: [
            {
              id: 603,
              title: 'The Matrix',
              release_date: '1999-03-31',
              poster_path: '/matrix.jpg',
              backdrop_path: '/matrix-backdrop.jpg',
              overview: 'A computer hacker learns the truth.',
              vote_average: 8.22,
              popularity: 45.3,
              genre_ids: [18],
            },
          ],
        });
      }
      if (url.pathname === '/3/movie/603') {
        return jsonResponse({ id: 603, title: 'The Matrix', runtime: 136 });
      }
      return jsonResponse({ status_message: 'Not found' }, 404);
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    const result = await repository.searchMovies('  Matrix  ', 2);

    expect(result).toEqual({
      page: 2,
      totalPages: 4,
      movies: [
        {
          id: 603,
          title: 'The Matrix',
          releaseYear: 1999,
          posterUrl: 'https://image.tmdb.org/t/p/w500/matrix.jpg',
          backdropUrl: 'https://image.tmdb.org/t/p/w1280/matrix-backdrop.jpg',
          overview: 'A computer hacker learns the truth.',
          rating: 8.2,
          releaseDate: '1999-03-31',
          popularity: 45.3,
          genres: ['Drama'],
          runtime: 136,
        },
      ],
    });

    const searchCall = fetchMock.mock.calls
      .map(([input]) => new URL(String(input)))
      .find((url) => url.pathname === '/3/search/movie');
    expect(searchCall?.searchParams.get('query')).toBe('Matrix');
    expect(searchCall?.searchParams.get('page')).toBe('2');
    expect(searchCall?.searchParams.get('include_adult')).toBe('false');
  });

  it('returns an empty page for a blank query without calling TMDB', async () => {
    const fetchMock = createFetchMock(() => jsonResponse({ results: [] }));
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.searchMovies('   ')).resolves.toEqual({
      movies: [],
      page: 1,
      totalPages: 0,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('TmdbMovieRepository movie details', () => {
  it('maps details including genres, runtime, director, countries and the first five cast members', async () => {
    const fetchMock = createFetchMock((url) => {
      if (url.pathname === '/3/movie/155/videos') {
        return jsonResponse({
          id: 155,
          results: [
            {
              id: 'video-1',
              key: 'official-trailer',
              name: 'Official Trailer',
              site: 'YouTube',
              type: 'Trailer',
              official: true,
              published_at: '2008-06-01T00:00:00.000Z',
            },
            {
              id: 'video-2',
              key: 'teaser',
              name: 'Teaser',
              site: 'YouTube',
              type: 'Teaser',
              official: false,
            },
            { key: 'missing-fields' },
            null,
          ],
        });
      }

      if (url.pathname !== '/3/movie/155') return jsonResponse({ status_message: 'Not found' }, 404);

      return jsonResponse({
        id: 155,
        title: 'The Dark Knight',
        release_date: '2008-07-16',
        poster_path: '/dark-knight.jpg',
        backdrop_path: '/dark-knight-backdrop.jpg',
        overview: 'Batman raises the stakes in his war on crime.',
        vote_average: 8.52,
        popularity: 91.4,
        runtime: 152,
        production_countries: [
          { iso_3166_1: 'US', name: 'United States of America' },
          { iso_3166_1: 'GB', name: 'United Kingdom' },
          { iso_3166_1: 'US', name: 'United States of America' },
          { iso_3166_1: '', name: '  ' },
        ],
        genres: [
          { id: 28, name: 'Action' },
          { id: 80, name: 'Crime' },
          { id: 1, name: 7 },
          { id: 2, name: '  ' },
        ],
        credits: {
          crew: [
            { id: 1, name: 'Christopher Nolan', job: 'Director', department: 'Directing' },
            { id: 2, name: 'Christopher Nolan', job: 'Director', department: 'Directing' },
            { id: 3, name: 'Emma Thomas', job: 'Producer', department: 'Production' },
            { id: 4, name: '   ', job: 'Director', department: 'Directing' },
          ],
          cast: [
            { id: 1, name: 'Actor Six', order: 5 },
            { id: 2, name: 'Actor One', order: 0 },
            { id: 3, name: 'Actor Three', order: 2 },
            { id: 4, name: 'Actor Two', order: 1 },
            { id: 5, name: 'Actor Four', order: 3 },
            { id: 6, name: 'Actor Five', order: 4 },
            { id: 7, name: 'Actor Seven', order: 6 },
          ],
        },
      });
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    const movie = await repository.getMovieById(155);

    expect(movie).toEqual({
      id: 155,
      title: 'The Dark Knight',
      releaseYear: 2008,
      posterUrl: 'https://image.tmdb.org/t/p/w500/dark-knight.jpg',
      backdropUrl: 'https://image.tmdb.org/t/p/w1280/dark-knight-backdrop.jpg',
      overview: 'Batman raises the stakes in his war on crime.',
      rating: 8.5,
      releaseDate: '2008-07-16',
      popularity: 91.4,
      productionCountries: ['United States of America', 'United Kingdom'],
      genres: ['Action', 'Crime'],
      runtime: 152,
      director: 'Christopher Nolan',
      cast: ['Actor One', 'Actor Two', 'Actor Three', 'Actor Four', 'Actor Five'],
      videos: [
        {
          id: 'video-1',
          key: 'official-trailer',
          name: 'Official Trailer',
          site: 'YouTube',
          type: 'Trailer',
          official: true,
          publishedAt: '2008-06-01T00:00:00.000Z',
        },
        {
          id: 'video-2',
          key: 'teaser',
          name: 'Teaser',
          site: 'YouTube',
          type: 'Teaser',
          official: false,
          publishedAt: null,
        },
      ],
    });

    const detailsCall = fetchMock.mock.calls
      .map(([input]) => new URL(String(input)))
      .find((url) => url.pathname === '/3/movie/155');
    expect(detailsCall?.searchParams.get('language')).toBe('en-US');
    expect(detailsCall?.searchParams.get('append_to_response')).toBe('credits');

    // The second call is served from the details and videos caches.
    await repository.getMovieById(155);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('omits director and cast when TMDB returns no credits', async () => {
    const fetchMock = createFetchMock(() =>
      jsonResponse({
        id: 155,
        title: 'The Dark Knight',
        genres: [{ id: 28, name: 'Action' }],
      }),
    );
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    const movie = await repository.getMovieById(155);

    expect(movie).not.toHaveProperty('director');
    expect(movie).not.toHaveProperty('cast');
  });

  it('returns null when TMDB reports that the movie does not exist', async () => {
    const fetchMock = createFetchMock(() =>
      jsonResponse({ status_message: 'The resource you requested could not be found.' }, 404),
    );
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.getMovieById(999999)).resolves.toBeNull();
  });

  it('returns null for invalid ids without calling TMDB', async () => {
    const fetchMock = createFetchMock(() => jsonResponse({}));
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.getMovieById(0)).resolves.toBeNull();
    await expect(repository.getMovieById(-1)).resolves.toBeNull();
    await expect(repository.getMovieById(1.5)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('TmdbMovieRepository error handling', () => {
  it('throws a configuration error without calling TMDB when no credentials are set', async () => {
    const fetchMock = createFetchMock(() => jsonResponse({ results: [] }));
    const repository = new TmdbMovieRepository({ fetch: fetchMock });

    await expect(repository.listMovies()).rejects.toBeInstanceOf(TmdbConfigurationError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws a sanitized error for HTTP failures', async () => {
    const fetchMock = createFetchMock(() =>
      jsonResponse({ status_message: 'Invalid API key' }, 401),
    );
    const repository = new TmdbMovieRepository({ apiKey: 'super-secret-key', fetch: fetchMock });

    await expect(repository.listMovies()).rejects.toThrow(
      'TMDB request failed with status 401.',
    );

    try {
      await repository.listMovies();
    } catch (error) {
      expect(String(error)).not.toContain('super-secret-key');
    }
  });

  it('wraps network failures in a TMDB API error', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('getaddrinfo ENOTFOUND api.themoviedb.org');
    });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.listMovies()).rejects.toBeInstanceOf(TmdbApiError);
  });

  it('rejects invalid JSON responses', async () => {
    const fetchMock = vi.fn(async () => new Response('not json', { status: 200 }));
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.listMovies()).rejects.toThrow('TMDB returned an invalid response.');
  });

  it('rejects unexpected response bodies', async () => {
    const fetchMock = createFetchMock(() => jsonResponse({ page: 1 }));
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.listMovies()).rejects.toThrow('TMDB returned an unexpected response.');
  });
});
