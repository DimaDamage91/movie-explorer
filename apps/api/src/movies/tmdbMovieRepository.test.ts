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

function createFetchMock(body: unknown, status = 200) {
  return vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>(
    async () => jsonResponse(body, status),
  );
}

describe('TmdbMovieRepository popular movies', () => {
  it('maps TMDB list responses into the app movie model', async () => {
    const fetchMock = createFetchMock({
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
        },
        {
          id: 1,
          title: 'Movie with missing optional fields',
        },
        { id: 'not-a-number', title: 'Invalid entry' },
        null,
      ],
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
        },
        {
          id: 680,
          title: 'Pulp Fiction',
          releaseYear: null,
          posterUrl: null,
          backdropUrl: null,
          overview: '',
          rating: null,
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
  });

  it('uses the access token as a Bearer header and not as a query parameter', async () => {
    const fetchMock = createFetchMock({ page: 1, total_pages: 1, results: [] });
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
    const fetchMock = createFetchMock({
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
        },
      ],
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
  });

  it('clamps pages above the TMDB maximum', async () => {
    const fetchMock = createFetchMock({ page: 1, total_pages: 1, results: [] });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await repository.listMovies(9999);

    const [input] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    expect(url.searchParams.get('page')).toBe('500');
  });
});

describe('TmdbMovieRepository search', () => {
  it('searches TMDB by title and passes the requested page', async () => {
    const fetchMock = createFetchMock({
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
        },
      ],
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
        },
      ],
    });

    const [input] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    expect(url.pathname).toBe('/3/search/movie');
    expect(url.searchParams.get('query')).toBe('Matrix');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('include_adult')).toBe('false');
  });

  it('returns an empty page for a blank query without calling TMDB', async () => {
    const fetchMock = createFetchMock({ results: [] });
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
  it('maps details including genres', async () => {
    const fetchMock = createFetchMock({
      id: 155,
      title: 'The Dark Knight',
      release_date: '2008-07-16',
      poster_path: '/dark-knight.jpg',
      backdrop_path: '/dark-knight-backdrop.jpg',
      overview: 'Batman raises the stakes in his war on crime.',
      vote_average: 8.52,
      genres: [
        { id: 28, name: 'Action' },
        { id: 80, name: 'Crime' },
        { id: 1, name: 7 },
        { id: 2, name: '  ' },
      ],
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
      genres: ['Action', 'Crime'],
    });

    const [input] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    expect(url.pathname).toBe('/3/movie/155');
    expect(url.searchParams.get('language')).toBe('en-US');
  });

  it('returns null when TMDB reports that the movie does not exist', async () => {
    const fetchMock = createFetchMock({ status_message: 'The resource you requested could not be found.' }, 404);
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.getMovieById(999999)).resolves.toBeNull();
  });

  it('returns null for invalid ids without calling TMDB', async () => {
    const fetchMock = createFetchMock({});
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.getMovieById(0)).resolves.toBeNull();
    await expect(repository.getMovieById(-1)).resolves.toBeNull();
    await expect(repository.getMovieById(1.5)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('TmdbMovieRepository error handling', () => {
  it('throws a configuration error without calling TMDB when no credentials are set', async () => {
    const fetchMock = createFetchMock({ results: [] });
    const repository = new TmdbMovieRepository({ fetch: fetchMock });

    await expect(repository.listMovies()).rejects.toBeInstanceOf(TmdbConfigurationError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws a sanitized error for HTTP failures', async () => {
    const fetchMock = createFetchMock({ status_message: 'Invalid API key' }, 401);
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
    const fetchMock = createFetchMock({ page: 1 });
    const repository = new TmdbMovieRepository({ apiKey: 'test-key', fetch: fetchMock });

    await expect(repository.listMovies()).rejects.toThrow('TMDB returned an unexpected response.');
  });
});
