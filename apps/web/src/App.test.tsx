import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.tsx';
import { clearMovieApiCache } from './api/movies.ts';
import type { AuthUser } from './types/auth.ts';
import type { LibraryData, WatchlistEntry, WatchedEntry } from './types/library.ts';
import type { Movie } from './types/movie.ts';

const movies = [
  {
    id: 1,
    title: 'The Matrix',
    releaseYear: 1999,
    posterUrl: 'https://example.com/matrix.jpg',
    overview: 'A hacker discovers reality is a simulation.',
    rating: 8.7,
  },
  {
    id: 2,
    title: 'Mystery Movie',
    releaseYear: null,
    posterUrl: null,
    overview: 'No details yet.',
    rating: null,
  },
];

const defaultGenres = [
  { id: 28, name: 'Action' },
  { id: 18, name: 'Drama' },
  { id: 35, name: 'Comedy' },
  { id: 878, name: 'Science Fiction' },
];

const defaultCountries = [
  { code: 'US', name: 'United States of America' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'JP', name: 'Japan' },
];

const defaultYears = [2024, 2022, 2008, 1999];

const signedInUser: AuthUser = {
  id: 1,
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  emailVerified: true,
  avatarDataUrl: null,
};

function emptyLibrary(): LibraryData {
  return { watchlist: [], watched: [], history: [] };
}

function toMovie(movie: MockMovie): Movie {
  return {
    id: movie.id,
    title: movie.title,
    releaseYear: movie.releaseYear ?? null,
    posterUrl: movie.posterUrl ?? null,
    overview: movie.overview ?? '',
    rating: movie.rating ?? null,
    backdropUrl: movie.backdropUrl,
    releaseDate: movie.releaseDate,
    popularity: movie.popularity,
    productionCountries: movie.productionCountries,
    genres: movie.genres,
    runtime: movie.runtime,
    director: movie.director,
    cast: movie.cast,
    videos: movie.videos,
    mediaType: movie.mediaType,
  };
}

function watchlistEntry(
  movie: MockMovie,
  addedAt = '2026-01-01T00:00:00.000Z',
): WatchlistEntry {
  return { movieId: movie.id, addedAt, movie: toMovie(movie) };
}

function watchedEntry(
  movie: MockMovie,
  watchedAt = '2026-01-02T00:00:00.000Z',
): WatchedEntry {
  return { movieId: movie.id, watchedAt, movie: toMovie(movie) };
}

function sameMovie(
  mediaType: string | undefined,
  movieId: number,
  movie: { id: number; mediaType?: string },
): boolean {
  return (mediaType ?? 'movie') === (movie.mediaType ?? 'movie') && movie.id === movieId;
}

type MockMovie = {
  id: number;
  title: string;
  releaseYear?: number | null;
  posterUrl?: string | null;
  overview?: string;
  rating?: number | null;
  backdropUrl?: string | null;
  releaseDate?: string | null;
  popularity?: number;
  productionCountries?: string[];
  genres?: string[];
  runtime?: number | null;
  director?: string | null;
  cast?: string[];
  videos?: Movie['videos'];
  mediaType?: 'movie' | 'tv';
};
type FetchMock = ReturnType<typeof vi.fn>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseUrl(input: RequestInfo | URL): URL {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  return new URL(raw, 'http://localhost');
}

function movieMatchesFilters(movie: MockMovie, params: URLSearchParams): boolean {
  const search = params.get('search')?.trim().toLowerCase();
  if (search && !String(movie.title).toLowerCase().includes(search)) return false;

  const genre = params.get('genre');
  if (genre) {
    const genreNameById = new Map(defaultGenres.map((g) => [String(g.id), g.name]));
    const wanted = genreNameById.get(genre);
    const genres = Array.isArray(movie.genres) ? (movie.genres as string[]) : [];
    if (!wanted || !genres.includes(wanted)) return false;
  }

  const yearFrom = params.get('yearFrom');
  const yearTo = params.get('yearTo');
  const year = typeof movie.releaseYear === 'number' ? movie.releaseYear : null;
  if (yearFrom && (year === null || year < Number(yearFrom))) return false;
  if (yearTo && (year === null || year > Number(yearTo))) return false;

  const country = params.get('country');
  if (country) {
    const countryName = defaultCountries.find((c) => c.code === country)?.name;
    const countries = Array.isArray(movie.productionCountries) ? (movie.productionCountries as string[]) : [];
    if (!countryName || !countries.includes(countryName)) return false;
  }

  const minRating = params.get('minRating');
  const maxRating = params.get('maxRating');
  const rating = typeof movie.rating === 'number' ? movie.rating : null;
  if (minRating !== null && (rating === null || rating < Number(minRating))) return false;
  if (maxRating !== null && (rating === null || rating > Number(maxRating))) return false;
  return true;
}

function defaultMoviesForParams(params: URLSearchParams): { movies: MockMovie[]; page: number; totalPages: number } {
  const category = params.get('category');
  if (category === 'animation') {
    return { movies: [], page: 1, totalPages: 1 };
  }
  if (category === 'series') {
    return { movies: [], page: 1, totalPages: 1 };
  }
  const page = Number(params.get('page') ?? '1');
  const filtered = (movies as MockMovie[]).filter((movie) => movieMatchesFilters(movie, params));
  return { movies: filtered, page, totalPages: 1 };
}

function installFetchMock(options: {
  movies?: MockMovie[] | ((params: URLSearchParams) => { movies: MockMovie[]; page?: number; totalPages?: number } | MockMovie[]);
  genres?: Array<{ id: number; name: string }> | ((category: string | null) => Array<{ id: number; name: string }>);
  years?: number[] | ((category: string | null) => number[]);
  countries?: Array<{ code: string; name: string }>;
  movieDetails?: Record<number, unknown>;
  tvDetails?: Record<number, unknown>;
  authUser?: AuthUser | null;
  library?: LibraryData;
  onMovies?: (params: URLSearchParams, call: number) => Response | Promise<Response> | null | undefined;
  onFetch?: (url: URL, call: number) => Response | Promise<Response> | null | undefined;
} = {}): FetchMock {
  let moviesCalls = 0;
  const library = options.library ?? emptyLibrary();
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = parseUrl(input);
    const call = fetchMock.mock.calls.length;
    const method = (init?.method ?? 'GET').toUpperCase();

    const custom = options.onFetch?.(url, call);
    if (custom) return Promise.resolve(custom);

    if (url.pathname === '/api/auth/me') {
      return Promise.resolve(
        options.authUser
          ? jsonResponse({ user: options.authUser })
          : jsonResponse({ error: 'Authentication required' }, 401),
      );
    }
    if (url.pathname === '/api/library') {
      return Promise.resolve(jsonResponse(library));
    }
    if (url.pathname === '/api/library/watchlist' && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { movie: MockMovie };
      const entry = watchlistEntry(body.movie, new Date().toISOString());
      library.watchlist = [
        ...library.watchlist.filter(
          (item) => !sameMovie(entry.movie.mediaType, entry.movieId, item.movie),
        ),
        entry,
      ];
      library.watched = library.watched.filter(
        (item) => !sameMovie(entry.movie.mediaType, entry.movieId, item.movie),
      );
      return Promise.resolve(jsonResponse(entry, 201));
    }
    if (url.pathname.startsWith('/api/library/watchlist/') && method === 'DELETE') {
      const parts = url.pathname.split('/');
      library.watchlist = library.watchlist.filter(
        (item) => !sameMovie(String(parts[4] ?? 'movie'), Number(parts[5]), item.movie),
      );
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (url.pathname === '/api/library/watched' && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { movie: MockMovie };
      const entry = watchedEntry(body.movie, new Date().toISOString());
      library.watchlist = library.watchlist.filter(
        (item) => !sameMovie(entry.movie.mediaType, entry.movieId, item.movie),
      );
      library.watched = [
        ...library.watched.filter(
          (item) => !sameMovie(entry.movie.mediaType, entry.movieId, item.movie),
        ),
        entry,
      ];
      return Promise.resolve(jsonResponse(entry, 201));
    }
    if (url.pathname.startsWith('/api/library/watched/') && method === 'DELETE') {
      const parts = url.pathname.split('/');
      library.watched = library.watched.filter(
        (item) => !sameMovie(String(parts[4] ?? 'movie'), Number(parts[5]), item.movie),
      );
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (url.pathname === '/api/library/history' && method === 'POST') {
      return Promise.resolve(jsonResponse({ viewedAt: new Date().toISOString() }, 201));
    }
    if (url.pathname === '/api/movies/genres') {
      const category = url.searchParams.get('category');
      const genres = typeof options.genres === 'function' ? options.genres(category) : (options.genres ?? defaultGenres);
      return Promise.resolve(jsonResponse({ genres }));
    }
    if (url.pathname === '/api/movies/years') {
      const category = url.searchParams.get('category');
      const years = typeof options.years === 'function' ? options.years(category) : (options.years ?? defaultYears);
      return Promise.resolve(jsonResponse({ years }));
    }
    if (url.pathname === '/api/movies/countries') {
      return Promise.resolve(jsonResponse({ countries: options.countries ?? defaultCountries }));
    }
    if (url.pathname === '/api/movies') {
      moviesCalls += 1;
      const moviesCustom = options.onMovies?.(url.searchParams, moviesCalls);
      if (moviesCustom) return Promise.resolve(moviesCustom);
      if (typeof options.movies === 'function') {
        const result = options.movies(url.searchParams);
        const payload = Array.isArray(result) ? { movies: result, page: 1, totalPages: 1 } : { page: 1, totalPages: 1, ...result };
        return Promise.resolve(jsonResponse(payload));
      }
      if (options.movies) {
        const filtered = options.movies.filter((movie) => movieMatchesFilters(movie, url.searchParams));
        return Promise.resolve(jsonResponse({ movies: filtered, page: 1, totalPages: 1 }));
      }
      return Promise.resolve(jsonResponse(defaultMoviesForParams(url.searchParams)));
    }

    const movieMatch = url.pathname.match(/^\/api\/movies\/(\d+)$/);
    if (movieMatch) {
      const id = Number(movieMatch[1]);
      const movie = options.movieDetails?.[id] ?? (movies as MockMovie[]).find((m) => m.id === id) ?? null;
      if (!movie) return Promise.resolve(jsonResponse({ error: 'Not found' }, 404));
      return Promise.resolve(jsonResponse({ movie }));
    }

    const tvMatch = url.pathname.match(/^\/api\/tv\/(\d+)$/);
    if (tvMatch) {
      const id = Number(tvMatch[1]);
      const movie = options.tvDetails?.[id];
      if (!movie) return Promise.resolve(jsonResponse({ error: 'Not found' }, 404));
      return Promise.resolve(jsonResponse({ movie }));
    }

    return Promise.resolve(jsonResponse({ error: `Unhandled ${url.pathname}${url.search}` }, 404));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function openFilters() {
  const buttons = screen.getAllByRole('button', { name: 'Filters' });
  fireEvent.click(buttons[0]);
}

async function waitForSignedIn() {
  expect(await screen.findByText('Hi, Ada')).toBeInTheDocument();
}

function searchInput() {
  return screen.getAllByLabelText('Search by title')[0];
}

function mockMoviesFetch(response: Response | Promise<Response> | (() => Response | Promise<Response>)) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = parseUrl(input);
    if (url.pathname === '/api/auth/me') {
      return Promise.resolve(jsonResponse({ error: 'Authentication required' }, 401));
    }
    if (url.pathname === '/api/movies/genres') return Promise.resolve(jsonResponse({ genres: defaultGenres }));
    if (url.pathname === '/api/movies/years') return Promise.resolve(jsonResponse({ years: defaultYears }));
    if (url.pathname === '/api/movies/countries') return Promise.resolve(jsonResponse({ countries: defaultCountries }));
    if (url.pathname === '/api/movies') {
      if (typeof response === 'function') return Promise.resolve(response());
      return Promise.resolve(response);
    }
    const movieMatch = url.pathname.match(/^\/api\/movies\/(\d+)$/);
    if (movieMatch) {
      const id = Number(movieMatch[1]);
      const movie = (movies as MockMovie[]).find((m) => m.id === id);
      if (movie) return Promise.resolve(jsonResponse({ movie }));
    }
    return Promise.resolve(jsonResponse({ error: `Unhandled ${url.pathname}${url.search}` }, 404));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  clearMovieApiCache();
  // Keep the featured pick stable unless a test explicitly changes the seed.
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

describe('App', () => {
  it('shows a loading state while movies are being fetched', () => {
    mockMoviesFetch(new Promise<Response>(() => {}));

    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading movies…');
  });

  it('renders the MovieNote brand with the cinematic camera logo', () => {
    mockMoviesFetch(new Promise<Response>(() => {}));

    render(<App />);

    const brand = screen.getByRole('button', { name: 'MovieNote' });
    expect(brand).toHaveTextContent('MovieNote');
    const logo = brand.querySelector('svg');
    expect(logo).toHaveAttribute('viewBox', '0 0 24 24');
    // Two film reels + a camera body + a lens distinguish this from a photo camera.
    expect(logo?.querySelectorAll('circle')).toHaveLength(2);
    expect(logo?.querySelectorAll('rect')).toHaveLength(1);
    expect(Array.from(logo?.querySelectorAll('path') ?? []).some((path) => path.getAttribute('d')?.includes('21 11'))).toBe(true);
  });

  it('renders the movie list when the API responds', async () => {
    const fetchMock = installFetchMock({ movies: movies as MockMovie[] });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mystery Movie' })).toBeInTheDocument();
    expect(screen.getByText('1999')).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'The Matrix poster' })).toHaveAttribute(
      'src',
      'https://example.com/matrix.jpg',
    );
    expect(screen.getByText('No poster')).toBeInTheDocument();
    const movieCalls = fetchMock.mock.calls
      .map(([input]) => parseUrl(input as RequestInfo | URL))
      .filter((url) => url.pathname === '/api/movies');
    expect(movieCalls[0]?.search).toBe('');
  });

  it('shows an empty state when there are no movies', async () => {
    mockMoviesFetch(
      new Response(JSON.stringify({ movies: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<App />);

    expect(await screen.findByText('No movies available')).toBeInTheDocument();
  });

  it('shows an error and retries loading movies', async () => {
    const fetchMock = installFetchMock({
      movies: movies as MockMovie[],
      onMovies: (_params, call) =>
        call === 1 ? jsonResponse({ error: 'Failed' }, 500) : null,
    });

    render(<App />);

    expect(await screen.findByText('Could not load movies')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Request failed with status 500');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls
        .map(([input]) => parseUrl(input as RequestInfo | URL))
        .filter((url) => url.pathname === '/api/movies' && url.search === ''),
    ).toHaveLength(2);
  });
});

describe('App live search by title', () => {
  it('updates the movie list as the user types, without a Search button', async () => {
    const fetchMock = installFetchMock({ movies: movies as MockMovie[] });

    render(<App />);

    await screen.findByRole('heading', { name: 'Mystery Movie' });

    fireEvent.change(searchInput(), {
      target: { value: 'matrix' },
    });

    expect(await screen.findByText('1 movie')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mystery Movie' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
    const lastMovieUrl = fetchMock.mock.calls
      .map(([input]) => parseUrl(input as RequestInfo | URL))
      .filter((url) => url.pathname === '/api/movies')
      .at(-1);
    expect(lastMovieUrl?.searchParams.get('search')).toBe('matrix');
    expect(lastMovieUrl?.searchParams.get('page')).toBeNull();
  });

  it('shows a no-results message and returns to the full list when the input is emptied', async () => {
    const fetchMock = installFetchMock({ movies: movies as MockMovie[] });

    render(<App />);

    await screen.findByRole('heading', { name: 'Mystery Movie' });

    const input = searchInput();

    fireEvent.change(input, { target: { value: 'zzz' } });

    expect(await screen.findByText('No results for “zzz”')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '' } });

    expect(await screen.findByRole('heading', { name: 'Mystery Movie' })).toBeInTheDocument();
    expect(input).toHaveValue('');
    // Clearing the search loads the default page. The Discover banner may
    // also load the featured movie's trailer details afterwards.
    const movieUrls = fetchMock.mock.calls
      .map(([input]) => parseUrl(input as RequestInfo | URL))
      .filter((url) => url.pathname === '/api/movies');
    expect(movieUrls.some((url) => url.searchParams.get('search') === 'zzz')).toBe(true);
    // The default page was cached on first load, so clearing the search does
    // not need another network request.
    expect(movieUrls.at(-1)?.searchParams.get('search')).toBe('zzz');
  });

  it('shows an error and retries the same search', async () => {
    let searchCalls = 0;
    const fetchMock = installFetchMock({
      movies: movies as MockMovie[],
      onMovies: (params) => {
        if (params.get('search') !== 'matrix') return null;
        searchCalls += 1;
        return searchCalls === 1
          ? jsonResponse({ error: 'Failed' }, 500)
          : jsonResponse({ movies: [movies[0]], page: 1, totalPages: 1 });
      },
    });

    render(<App />);

    await screen.findByRole('heading', { name: 'Mystery Movie' });

    fireEvent.change(searchInput(), {
      target: { value: 'matrix' },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Request failed with status 500',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mystery Movie' })).not.toBeInTheDocument();
    const matrixCalls = fetchMock.mock.calls
      .map(([input]) => parseUrl(input as RequestInfo | URL))
      .filter((url) => url.pathname === '/api/movies' && url.searchParams.get('search') === 'matrix');
    expect(matrixCalls).toHaveLength(2);
  });
});

describe('App movie details', () => {
  it('opens movie details when a movie is selected', async () => {
    const fetchMock = installFetchMock({ movies: movies as MockMovie[], movieDetails: { 1: movies[0] } });

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Movie details')).toBeInTheDocument();
    expect(screen.getByText('1999')).toBeInTheDocument();
    expect(screen.getByText('8.7/10')).toBeInTheDocument();
    expect(screen.getByText('A hacker discovers reality is a simulation.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'The Matrix poster' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Movies' })).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/movies/1'),
    ).toBe(true);
  });

  it('shows loading state while movie details are being fetched', async () => {
    installFetchMock({
      movies: movies as MockMovie[],
      onFetch: (url) => (url.pathname === '/api/movies/1' ? new Promise<Response>(() => {}) : null),
    });

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Loading movie details…');
  });

  it('shows an error and can retry loading movie details', async () => {
    let detailsCalls = 0;
    const fetchMock = installFetchMock({
      movies: movies as MockMovie[],
      onFetch: (url) => {
        if (url.pathname !== '/api/movies/1') return null;
        detailsCalls += 1;
        // The details view call fails once, then succeeds on retry.
        if (detailsCalls === 1) return jsonResponse({ error: 'Failed' }, 500);
        return jsonResponse({ movie: movies[0] });
      },
    });

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load movie details');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix', level: 2 })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/movies/1').length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('shows placeholders for missing details and can go back to the list', async () => {
    installFetchMock({
      movies: movies as MockMovie[],
      movieDetails: { 2: { ...movies[1], overview: '  ', rating: null } },
    });

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details for Mystery Movie' }));

    expect(await screen.findByRole('heading', { name: 'Mystery Movie', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByText('Not rated')).toBeInTheDocument();
    expect(screen.getByText('No overview available.')).toBeInTheDocument();
    expect(screen.getAllByText('Not available').length).toBeGreaterThan(0);
    expect(screen.getByText('No cast information available.')).toBeInTheDocument();
    expect(screen.getAllByText('No poster').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Back to movies' }));

    expect(await screen.findByRole('heading', { name: 'Movies' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
  });

  it('shows the TMDB backdrop and genres in movie details', async () => {
    const movieWithExtras = {
      ...movies[0],
      backdropUrl: 'https://example.com/matrix-backdrop.jpg',
      genres: ['Action', 'Science Fiction'],
    };
    installFetchMock({ movies: movies as MockMovie[], movieDetails: { 1: movieWithExtras } });

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'The Matrix backdrop' })).toHaveAttribute(
      'src',
      'https://example.com/matrix-backdrop.jpg',
    );
    expect(screen.getByText('Action · Science Fiction')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'The Matrix poster' })).toBeInTheDocument();
  });
});

describe('App movie metadata', () => {
  const movieWithMetadata = {
    ...movies[0],
    genres: ['Action', 'Science Fiction'],
    runtime: 136,
  };

  it('shows genres and runtime on movie cards', async () => {
    installFetchMock({ movies: [movieWithMetadata] as MockMovie[] });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.getByText('Action · Science Fiction')).toBeInTheDocument();
    expect(screen.getByText('2h 16m')).toBeInTheDocument();
  });

  it('shows the director and main cast in movie details', async () => {
    const details = {
      ...movieWithMetadata,
      director: 'Lana Wachowski, Lilly Wachowski',
      cast: [
        'Keanu Reeves',
        'Laurence Fishburne',
        'Carrie-Anne Moss',
        'Hugo Weaving',
        'Joe Pantoliano',
      ],
    };
    installFetchMock({ movies: [movieWithMetadata] as MockMovie[], movieDetails: { 1: details } });

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Director')).toBeInTheDocument();
    expect(screen.getByText('Lana Wachowski, Lilly Wachowski')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Cast' })).toBeInTheDocument();
    for (const actor of details.cast) {
      expect(screen.getByText(actor)).toBeInTheDocument();
    }
  });

  it('shows production countries on movie cards', async () => {
    const movieWithCountry = {
      ...movies[0],
      productionCountries: ['United States of America', 'United Kingdom'],
    };
    installFetchMock({ movies: [movieWithCountry] as MockMovie[] });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(
      screen.getByText('United States of America, United Kingdom'),
    ).toBeInTheDocument();
  });

  it('shows production countries and a trailer player in movie details', async () => {
    const details = {
      ...movies[0],
      productionCountries: ['United States of America', 'United Kingdom'],
      videos: [
        {
          id: 'video-1',
          key: 'official-trailer',
          name: 'Official Trailer',
          site: 'YouTube',
          type: 'Trailer',
          official: true,
          publishedAt: null,
        },
        {
          id: 'video-2',
          key: 'teaser',
          name: 'Teaser',
          site: 'YouTube',
          type: 'Teaser',
          official: true,
          publishedAt: null,
        },
      ],
    };
    installFetchMock({ movies: movies as MockMovie[], movieDetails: { 1: details } });

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Country')).toBeInTheDocument();
    expect(
      screen.getByText('United States of America, United Kingdom'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Choose trailer')).toBeInTheDocument();
    expect(
      screen.getByTitle('Trailer: Official Trailer'),
    ).toHaveAttribute('src', 'https://www.youtube.com/embed/official-trailer');
  });

  it('shows a trailer unavailable message when no trailer exists', async () => {
    installFetchMock({ movies: movies as MockMovie[], movieDetails: { 1: { ...movies[0], videos: [] } } });

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));

    expect(await screen.findByText('Trailer not available.')).toBeInTheDocument();
  });

  it('shows hero slider and loads trailer only after Watch trailer click', async () => {
    const featured = {
      ...movies[0],
      backdropUrl: 'https://example.com/matrix-backdrop.jpg',
      videos: [
        {
          id: 'video-1',
          key: 'official-trailer',
          name: 'Official Trailer',
          site: 'YouTube',
          type: 'Trailer',
          official: true,
          publishedAt: null,
        },
      ],
    };
    const fetchMock = installFetchMock({ movies: [featured] as MockMovie[], movieDetails: { 1: featured } });

    render(<App />);

    const hero = await screen.findByRole('region', { name: 'Featured movie' });
    expect(within(hero).getByText('The Matrix')).toBeInTheDocument();
    expect(screen.queryByTitle(/trailer background/i)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/movies/1')).toHaveLength(0);

    fireEvent.click(within(hero).getByRole('button', { name: 'Watch trailer' }));

    expect(await screen.findByTitle('Trailer: Official Trailer')).toHaveAttribute(
      'src',
      expect.stringContaining('official-trailer'),
    );
    expect(fetchMock.mock.calls.filter(([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/movies/1')).toHaveLength(1);
  });

  it('loads metadata for Watchlist entries saved before genres and runtime existed', async () => {
    const library = {
      ...emptyLibrary(),
      watchlist: [
        watchlistEntry(movies[0], '2026-12-09T12:00:00.000Z'),
        watchlistEntry(movies[1], '2026-12-09T12:01:00.000Z'),
      ],
    };
    const fetchMock = installFetchMock({
      movies: movies as MockMovie[],
      authUser: signedInUser,
      library,
      movieDetails: {
        1: { ...movies[0], genres: ['Action', 'Science Fiction'], runtime: 136 },
        2: { ...movies[1], genres: ['Drama'], runtime: 90 },
      },
    });

    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });
    fireEvent.click(screen.getByRole('button', { name: 'Watchlist (2)' }));

    expect(await screen.findByText('Action · Science Fiction')).toBeInTheDocument();
    expect(screen.getByText('2h 16m')).toBeInTheDocument();
    expect(await screen.findByText('Drama')).toBeInTheDocument();
    expect(screen.getByText('1h 30m')).toBeInTheDocument();
    // The stored account data is left exactly as it was.
    expect(library.watchlist[0].movie.runtime).toBeUndefined();
    // Movie 1 is backfilled once for the Watchlist metadata.
    expect(
      fetchMock.mock.calls.filter(([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/movies/1'),
    ).toHaveLength(1);
    expect(
      fetchMock.mock.calls.filter(([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/movies/2'),
    ).toHaveLength(1);
  });

  it('loads metadata for Watched entries saved before genres and runtime existed', async () => {
    const library = {
      ...emptyLibrary(),
      watched: [watchedEntry(movies[0], '2026-12-10T12:00:00.000Z')],
    };
    installFetchMock({
      movies: movies as MockMovie[],
      authUser: signedInUser,
      library,
      movieDetails: { 1: { ...movies[0], genres: ['Action', 'Science Fiction'], runtime: 136 } },
    });

    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });
    fireEvent.click(screen.getByRole('button', { name: 'Watched (1)' }));

    expect(await screen.findByText('Action · Science Fiction')).toBeInTheDocument();
    expect(screen.getByText('2h 16m')).toBeInTheDocument();
    expect(library.watched[0].movie.runtime).toBeUndefined();
  });

  it('keeps Watchlist entries usable when metadata cannot be loaded', async () => {
    installFetchMock({
      movies: movies as MockMovie[],
      authUser: signedInUser,
      library: { ...emptyLibrary(), watchlist: [watchlistEntry(movies[0])] },
      onFetch: (url) => (url.pathname === '/api/movies/1' ? jsonResponse({ error: 'Failed' }, 500) : null),
    });

    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });
    fireEvent.click(screen.getByRole('button', { name: 'Watchlist (1)' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.getByText('1999')).toBeInTheDocument();
    expect(screen.queryByText('2h 16m')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark The Matrix as watched' })).toBeInTheDocument();
  });
});

describe('App movie pagination', () => {
  it('loads more movies while keeping the already loaded ones', async () => {
    const fetchMock = installFetchMock({
      onMovies: (params) => {
        const page = Number(params.get('page') ?? '1');
        return page === 2
          ? jsonResponse({ movies: [movies[1]], page: 2, totalPages: 2 })
          : jsonResponse({ movies: [movies[0]], page: 1, totalPages: 2 });
      },
    });

    render(<App />);

    await screen.findByRole('heading', { name: 'The Matrix' });
    expect(screen.getByText('Showing page 1 of 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByRole('heading', { name: 'Mystery Movie' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.getByText('Showing page 2 of 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([input]) => parseUrl(input as RequestInfo | URL).search === '?page=2'),
    ).toBe(true);
  });

  it('keeps the loaded list and can retry a failed Load more request', async () => {
    let pageTwoCalls = 0;
    const fetchMock = installFetchMock({
      onMovies: (params) => {
        const page = Number(params.get('page') ?? '1');
        if (page === 1) return jsonResponse({ movies: [movies[0]], page: 1, totalPages: 2 });
        pageTwoCalls += 1;
        return pageTwoCalls === 1
          ? jsonResponse({ error: 'Upstream failure' }, 502)
          : jsonResponse({ movies: [movies[1]], page: 2, totalPages: 2 });
      },
    });

    render(<App />);
    await screen.findByRole('heading', { name: 'The Matrix' });

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load more movies');
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Mystery Movie' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([input]) => parseUrl(input as RequestInfo | URL).search === '?page=2'),
    ).toHaveLength(2);
  });
});

describe('App Watchlist', () => {
  it('adds and removes a movie from the Watchlist and shows indicator', async () => {
    const library = emptyLibrary();
    installFetchMock({ movies: movies as MockMovie[], authUser: signedInUser, library });

    render(<App />);
    await waitForSignedIn();

    await screen.findByRole('heading', { name: 'The Matrix' });

    fireEvent.click(screen.getByRole('button', { name: 'Add The Matrix to Watchlist' }));

    expect(await screen.findByRole('button', { name: 'Remove The Matrix from Watchlist' })).toBeInTheDocument();
    expect(screen.getAllByText('In Watchlist').length).toBeGreaterThan(0);
    expect(library.watchlist).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Watchlist (1)' }));
    expect(screen.getByRole('heading', { name: 'Watchlist' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove The Matrix from Watchlist' }));

    expect(await screen.findByText('Your Watchlist is empty')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'The Matrix' })).not.toBeInTheDocument();
    expect(library.watchlist).toEqual([]);
  });

  it('persists Watchlist after reload from the account library', async () => {
    const library = emptyLibrary();
    installFetchMock({ movies: movies as MockMovie[], authUser: signedInUser, library });

    const firstRender = render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });
    fireEvent.click(screen.getByRole('button', { name: 'Add The Matrix to Watchlist' }));
    expect(await screen.findByRole('button', { name: 'Remove The Matrix from Watchlist' })).toBeInTheDocument();
    expect(library.watchlist).toHaveLength(1);
    firstRender.unmount();

    installFetchMock({ movies: movies as MockMovie[], authUser: signedInUser, library });
    render(<App />);

    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });
    expect(screen.getByRole('button', { name: 'Remove The Matrix from Watchlist' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Watchlist (1)' }));
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
  });

  it('keeps Watchlist entries saved before backdrop and genres existed', async () => {
    const oldMovie = {
      id: 1,
      title: 'The Matrix',
      releaseYear: 1999,
      posterUrl: 'https://example.com/matrix.jpg',
      overview: 'A hacker discovers reality is a simulation.',
      rating: 8.7,
    };
    installFetchMock({
      movies: movies as MockMovie[],
      authUser: signedInUser,
      library: {
        ...emptyLibrary(),
        watchlist: [watchlistEntry(oldMovie, '2026-12-09T12:00:00.000Z')],
      },
    });

    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });

    fireEvent.click(screen.getByRole('button', { name: 'Watchlist (1)' }));

    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
  });

  it('shows rich movie info on Watchlist cards and handles missing optional fields', async () => {
    installFetchMock({
      movies: movies as MockMovie[],
      authUser: signedInUser,
      library: {
        ...emptyLibrary(),
        watchlist: [
          watchlistEntry(
            { ...movies[0], genres: ['Action', 'Science Fiction'], runtime: 136 },
            '2026-12-09T12:00:00.000Z',
          ),
          watchlistEntry({ ...movies[1], overview: '' }, '2026-12-09T12:01:00.000Z'),
        ],
      },
    });

    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });
    fireEvent.click(screen.getByRole('button', { name: 'Watchlist (2)' }));

    expect(screen.getByText('8.7/10')).toBeInTheDocument();
    expect(screen.getByText('Action · Science Fiction')).toBeInTheDocument();
    expect(screen.getByText('2h 16m')).toBeInTheDocument();
    expect(screen.getByText('A hacker discovers reality is a simulation.')).toBeInTheDocument();

    expect(screen.getByText('Not rated')).toBeInTheDocument();
    expect(screen.getByText('No overview available.')).toBeInTheDocument();
    expect(screen.getAllByText('No poster').length).toBeGreaterThan(0);
  });

  it('adds and removes from movie details view', async () => {
    const library = emptyLibrary();
    installFetchMock({
      movies: movies as MockMovie[],
      movieDetails: { 1: movies[0] },
      authUser: signedInUser,
      library,
    });

    render(<App />);
    await waitForSignedIn();

    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));
    expect(await screen.findByRole('heading', { name: 'The Matrix', level: 2 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add to Watchlist' }));
    expect(await screen.findByText('In Watchlist')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove from Watchlist' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove from Watchlist' }));
    expect(await screen.findByRole('button', { name: 'Add to Watchlist' })).toBeInTheDocument();
    expect(library.watchlist).toEqual([]);
  });

  it('asks a guest to log in or register before saving a movie', async () => {
    const fetchMock = installFetchMock({ movies: movies as MockMovie[] });

    render(<App />);
    await screen.findByRole('heading', { name: 'The Matrix' });

    fireEvent.click(screen.getByRole('button', { name: 'Add The Matrix to Watchlist' }));

    const message = await screen.findByRole('alert');
    expect(message).toHaveTextContent('Log in or register to add movies to your Watchlist.');
    expect(within(message).getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(within(message).getByRole('button', { name: 'Sign up' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add The Matrix to Watchlist' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/library/watchlist',
      ),
    ).toBe(false);
  });

  it('asks a guest to log in or register before marking a movie as watched', async () => {
    const fetchMock = installFetchMock({ movies: movies as MockMovie[], movieDetails: { 1: movies[0] } });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'View details for The Matrix' }));
    expect(await screen.findByRole('heading', { name: 'The Matrix', level: 2 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark as watched' }));

    const message = await screen.findByRole('alert');
    expect(message).toHaveTextContent('Log in or register to mark movies as watched.');
    expect(within(message).getByRole('button', { name: 'Sign up' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/library/watched',
      ),
    ).toBe(false);
  });
});

describe('App Watched', () => {
  it('marks a Watchlist movie as watched, moves it to Watched, and saves date', async () => {
    const library = emptyLibrary();
    installFetchMock({ movies: movies as MockMovie[], authUser: signedInUser, library });

    render(<App />);
    await waitForSignedIn();

    await screen.findByRole('heading', { name: 'The Matrix' });
    fireEvent.click(screen.getByRole('button', { name: 'Add The Matrix to Watchlist' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Watchlist (1)' }));

    fireEvent.click(screen.getByRole('button', { name: 'Mark The Matrix as watched' }));

    expect(await screen.findByText('Your Watchlist is empty')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Watched (1)' }));
    expect(screen.getByRole('heading', { name: 'Watched' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.getByText(/Watched on /)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add The Matrix to Watchlist' })).not.toBeInTheDocument();

    expect(library.watchlist).toEqual([]);
    expect(library.watched).toHaveLength(1);
    expect(library.watched[0].movieId).toBe(movies[0].id);
    expect(library.watched[0].watchedAt).toEqual(expect.any(String));
  });

  it('removes a movie from Watched and shows empty state', async () => {
    const library = {
      ...emptyLibrary(),
      watched: [watchedEntry(movies[0], '2026-12-10T12:00:00.000Z')],
    };
    installFetchMock({ movies: movies as MockMovie[], authUser: signedInUser, library });

    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });

    fireEvent.click(screen.getByRole('button', { name: 'Watched (1)' }));
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.getByText('Watched on Dec 10, 2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove The Matrix from Watched' }));

    expect(await screen.findByText('No watched movies yet')).toBeInTheDocument();
    expect(library.watched).toEqual([]);
  });

  it('shows rich movie info on Watched cards', async () => {
    installFetchMock({
      movies: movies as MockMovie[],
      authUser: signedInUser,
      library: {
        ...emptyLibrary(),
        watched: [
          watchedEntry(
            {
              ...movies[0],
              genres: ['Action', 'Science Fiction'],
              runtime: 136,
              backdropUrl: 'https://example.com/matrix-backdrop.jpg',
            },
            '2026-12-10T12:00:00.000Z',
          ),
        ],
      },
    });

    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });
    fireEvent.click(screen.getByRole('button', { name: 'Watched (1)' }));

    expect(screen.getByText('8.7/10')).toBeInTheDocument();
    expect(screen.getByText('Action · Science Fiction')).toBeInTheDocument();
    expect(screen.getByText('2h 16m')).toBeInTheDocument();
    expect(screen.getByText('A hacker discovers reality is a simulation.')).toBeInTheDocument();
    expect(screen.getByText('Watched on Dec 10, 2026')).toBeInTheDocument();
  });

  it('persists Watched list after reload and prevents duplicates across lists', async () => {
    const library = {
      ...emptyLibrary(),
      watchlist: [watchlistEntry(movies[0], '2026-12-09T12:00:00.000Z')],
    };
    installFetchMock({ movies: movies as MockMovie[], authUser: signedInUser, library });

    const first = render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });
    fireEvent.click(screen.getByRole('button', { name: 'Watchlist (1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark The Matrix as watched' }));
    expect(await screen.findByText('Your Watchlist is empty')).toBeInTheDocument();
    expect(library.watched).toHaveLength(1);
    first.unmount();

    installFetchMock({ movies: movies as MockMovie[], authUser: signedInUser, library });
    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });

    fireEvent.click(screen.getByRole('button', { name: 'Watched (1)' }));
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.getByText(/Watched on /)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Movies' }));
    expect(screen.getAllByText('Watched').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Add The Matrix to Watchlist' })).not.toBeInTheDocument();
  });

  it('shows the Watched badge only once on a watched movie card', async () => {
    installFetchMock({
      movies: movies as MockMovie[],
      authUser: signedInUser,
      library: { ...emptyLibrary(), watched: [watchedEntry(movies[0], '2026-12-10T12:00:00.000Z')] },
    });

    render(<App />);
    await waitForSignedIn();
    await screen.findByRole('heading', { name: 'The Matrix' });

    // The card badge is the only "Watched" indicator; the bottom footer is gone.
    expect(screen.getAllByText('Watched')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Add The Matrix to Watchlist' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Mystery Movie to Watchlist' })).toBeInTheDocument();
  });
});

describe('App filters and sorting', () => {
  const catalog = [
    {
      id: 11,
      title: 'Alpha Action',
      releaseYear: 2008,
      posterUrl: null,
      overview: 'Action from 2008.',
      rating: 5.5,
      popularity: 100,
      releaseDate: '2008-07-16',
      genres: ['Action'],
      productionCountries: ['United States of America'],
    },
    {
      id: 12,
      title: 'Beta Drama',
      releaseYear: 2022,
      posterUrl: null,
      overview: 'Drama from 2022.',
      rating: 4.5,
      popularity: 200,
      releaseDate: '2022-03-24',
      genres: ['Drama'],
      productionCountries: ['United Kingdom'],
    },
    {
      id: 13,
      title: 'Gamma Action',
      releaseYear: 2022,
      posterUrl: null,
      overview: 'Action and Drama from 2022.',
      rating: 3.5,
      popularity: 300,
      releaseDate: '2022-01-01',
      genres: ['Action', 'Drama'],
      productionCountries: ['United States of America', 'United Kingdom'],
    },
    {
      id: 14,
      title: 'Delta Comedy',
      releaseYear: 1999,
      posterUrl: null,
      overview: 'A comedy with no rating.',
      rating: null,
      popularity: 50,
      releaseDate: null,
      genres: ['Comedy'],
      productionCountries: ['Japan'],
    },
  ];

  const catalogGenres = [
    { id: 28, name: 'Action' },
    { id: 18, name: 'Drama' },
    { id: 35, name: 'Comedy' },
  ];

  const catalogCountries = [
    { code: 'US', name: 'United States of America' },
    { code: 'GB', name: 'United Kingdom' },
    { code: 'JP', name: 'Japan' },
  ];

  function visibleMovieTitles(): (string | null)[] {
    return screen
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
  }

  async function renderCatalog() {
    const fetchMock = installFetchMock({
      movies: (params) => ({ movies: (catalog as MockMovie[]).filter((movie) => movieMatchesFilters(movie, params)), page: 1, totalPages: 1 }),
      genres: catalogGenres,
      countries: catalogCountries,
      years: [2022, 2008, 1999],
    });
    render(<App />);
    await screen.findByRole('heading', { name: 'Alpha Action' });
    openFilters();
    return fetchMock;
  }

  it('combines year, genre, country and rating filters and clears them', async () => {
    const fetchMock = await renderCatalog();

    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '2022' } });
    fireEvent.change(screen.getByLabelText('To year'), { target: { value: '2022' } });
    expect(await screen.findByText('2 movies')).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Beta Drama', 'Gamma Action']);

    fireEvent.change(screen.getByLabelText('Genre'), { target: { value: 'Action' } });
    expect(await screen.findByText('1 movie')).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Gamma Action']);
    // Changing another filter keeps the selected year range.
    expect(screen.getByLabelText('From year')).toHaveValue(2022);
    expect(screen.getByLabelText('To year')).toHaveValue(2022);

    fireEvent.change(screen.getByLabelText('Country'), {
      target: { value: 'United Kingdom' },
    });
    expect(await screen.findByRole('heading', { name: 'Gamma Action' })).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Gamma Action']);

    // Gamma Action is rated 3.5, so a 4.0 minimum hides it.
    fireEvent.change(screen.getByLabelText('Minimum rating'), { target: { value: '4' } });
    expect(await screen.findByText('No movies match your filters')).toBeInTheDocument();

    const urls = fetchMock.mock.calls
      .map(([input]) => parseUrl(input as RequestInfo | URL))
      .filter((url) => url.pathname === '/api/movies');
    expect(urls.some((url) => url.searchParams.get('yearFrom') === '2022' && url.searchParams.get('yearTo') === '2022')).toBe(true);
    expect(urls.some((url) => url.searchParams.get('genre') === '28')).toBe(true);
    expect(urls.some((url) => url.searchParams.get('country') === 'GB')).toBe(true);
    const last = urls.at(-1);
    expect(last?.searchParams.get('genre')).toBe('28');
    expect(last?.searchParams.get('yearFrom')).toBe('2022');
    expect(last?.searchParams.get('yearTo')).toBe('2022');
    expect(last?.searchParams.get('country')).toBe('GB');
    expect(last?.searchParams.get('minRating')).toBe('4');
    expect(last?.searchParams.get('maxRating')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));

    expect(await screen.findByRole('heading', { name: 'Delta Comedy' })).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual([
      'Alpha Action',
      'Beta Drama',
      'Gamma Action',
      'Delta Comedy',
    ]);
    expect(screen.getByLabelText('From year')).toHaveValue(null);
    expect(screen.getByLabelText('To year')).toHaveValue(null);
    expect(screen.getByLabelText('Genre')).toHaveValue('all');
    expect(screen.getByLabelText('Country')).toHaveValue('all');
    expect(screen.getByLabelText('Minimum rating')).toHaveValue(0);
    expect(screen.getByLabelText('Maximum rating')).toHaveValue(10);
    expect(screen.getByLabelText('Sort by')).toHaveValue('rating');
    // The unfiltered default page was cached on first load, so Clear Filters
    // restores it without an extra network request.
    const cleared = fetchMock.mock.calls
      .map(([input]) => parseUrl(input as RequestInfo | URL))
      .filter((url) => url.pathname === '/api/movies')
      .at(-1);
    expect(cleared?.searchParams.get('genre')).toBe('28');
  });

  it('filters an inclusive year range and allows one open boundary', async () => {
    const fetchMock = await renderCatalog();

    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '2020' } });
    fireEvent.change(screen.getByLabelText('To year'), { target: { value: '2027' } });
    expect(await screen.findByText('2 movies')).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Beta Drama', 'Gamma Action']);

    // A single year is selected by using it as both boundaries.
    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '2022' } });
    fireEvent.change(screen.getByLabelText('To year'), { target: { value: '2022' } });
    expect(await screen.findByRole('heading', { name: 'Beta Drama' })).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Beta Drama', 'Gamma Action']);

    // Only an upper boundary hides newer movies and keeps old ones.
    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('To year'), { target: { value: '2008' } });
    expect(await screen.findByRole('heading', { name: 'Delta Comedy' })).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Alpha Action', 'Delta Comedy']);

    // Only a lower boundary hides older movies and keeps newer ones.
    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '2010' } });
    fireEvent.change(screen.getByLabelText('To year'), { target: { value: '' } });
    expect(await screen.findByRole('heading', { name: 'Gamma Action' })).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Beta Drama', 'Gamma Action']);

    // The minimum can never pass the maximum: the other boundary is clamped.
    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '1990' } });
    fireEvent.change(screen.getByLabelText('To year'), { target: { value: '1999' } });
    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '2022' } });
    expect(screen.getByLabelText('To year')).toHaveValue(2022);
    expect(await screen.findByRole('heading', { name: 'Beta Drama' })).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Beta Drama', 'Gamma Action']);
    const urls = fetchMock.mock.calls.map(([input]) => parseUrl(input as RequestInfo | URL)).filter((u) => u.pathname === '/api/movies');
    expect(urls.some((u) => u.searchParams.get('yearFrom') === '2020' && u.searchParams.get('yearTo') === '2027')).toBe(true);
    expect(urls.some((u) => u.searchParams.get('yearTo') === '2008' && u.searchParams.get('yearFrom') === null)).toBe(true);
    expect(urls.some((u) => u.searchParams.get('yearFrom') === '2010' && u.searchParams.get('yearTo') === null)).toBe(true);
  });

  it('shows a validation message for an incomplete or out-of-range year', async () => {
    await renderCatalog();

    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '20' } });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a year between 1999 and 2022.',
    );
    // The incomplete value is not applied, so the list stays unfiltered.
    expect(await screen.findAllByRole('heading', { level: 3 })).toHaveLength(4);

    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('filters an inclusive rating range with decimal and identical boundaries', async () => {
    const fetchMock = await renderCatalog();

    // The default 0–10 range means all ratings, including the unrated movie.
    expect(visibleMovieTitles()).toEqual([
      'Alpha Action',
      'Beta Drama',
      'Gamma Action',
      'Delta Comedy',
    ]);

    fireEvent.change(screen.getByLabelText('Minimum rating'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Maximum rating'), { target: { value: '8' } });
    expect(await screen.findByText('1 movie')).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Alpha Action']);

    // 4.5 and 5.5 are both inside 4.5–5.5 (inclusive, decimals allowed).
    fireEvent.change(screen.getByLabelText('Minimum rating'), { target: { value: '4.5' } });
    fireEvent.change(screen.getByLabelText('Maximum rating'), { target: { value: '5.5' } });
    expect(await screen.findByText('2 movies')).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Alpha Action', 'Beta Drama']);

    // Identical boundaries keep only movies with exactly that rating.
    fireEvent.change(screen.getByLabelText('Minimum rating'), { target: { value: '4.5' } });
    fireEvent.change(screen.getByLabelText('Maximum rating'), { target: { value: '4.5' } });
    await waitFor(() => {
      expect(visibleMovieTitles()).toEqual(['Beta Drama']);
    });

    // A minimum cannot exceed the maximum; the maximum follows it.
    fireEvent.change(screen.getByLabelText('Maximum rating'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Minimum rating'), { target: { value: '8' } });
    expect(screen.getByLabelText('Maximum rating')).toHaveValue(8);
    expect(await screen.findByText('No movies match your filters')).toBeInTheDocument();

    const urls = fetchMock.mock.calls.map(([input]) => parseUrl(input as RequestInfo | URL)).filter((u) => u.pathname === '/api/movies');
    expect(urls.some((u) => u.searchParams.get('minRating') === '5' && u.searchParams.get('maxRating') === '8')).toBe(true);
    expect(urls.some((u) => u.searchParams.get('minRating') === '4.5' && u.searchParams.get('maxRating') === '4.5')).toBe(true);
    expect(urls.some((u) => u.searchParams.get('minRating') === '8' && u.searchParams.get('maxRating') === '8')).toBe(true);

    fireEvent.change(screen.getByLabelText('Minimum rating'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Maximum rating'), { target: { value: '10' } });
    expect(await screen.findByRole('heading', { name: 'Delta Comedy' })).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual([
      'Alpha Action',
      'Beta Drama',
      'Gamma Action',
      'Delta Comedy',
    ]);
  });

  it('uses the rating slider to adjust the same range', async () => {
    const fetchMock = await renderCatalog();

    fireEvent.change(screen.getByLabelText('Rating range minimum'), { target: { value: '5' } });
    expect(screen.getByLabelText('Minimum rating')).toHaveValue(5);
    expect(await screen.findByText('1 movie')).toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual(['Alpha Action']);

    fireEvent.change(screen.getByLabelText('Rating range maximum'), { target: { value: '5.5' } });
    expect(screen.getByLabelText('Maximum rating')).toHaveValue(5.5);

    await waitFor(() => {
      const last = fetchMock.mock.calls
        .map(([input]) => parseUrl(input as RequestInfo | URL))
        .filter((u) => u.pathname === '/api/movies')
        .at(-1);
      expect(last?.searchParams.get('minRating')).toBe('5');
      expect(last?.searchParams.get('maxRating')).toBe('5.5');
    });
    expect(visibleMovieTitles()).toEqual(['Alpha Action']);
  });

  it('lists every production country and lets the country list be searched', async () => {
    const fetchMock = installFetchMock({
      movies: (params) => ({ movies: (catalog as MockMovie[]).filter((movie) => movieMatchesFilters(movie, params)), page: 1, totalPages: 1 }),
      genres: catalogGenres,
      years: [2022, 2008, 1999],
      countries: [
        { code: 'AR', name: 'Argentina' },
        { code: 'JP', name: 'Japan' },
        { code: 'KR', name: 'South Korea' },
        { code: 'US', name: 'United States of America' },
        { code: 'ZW', name: 'Zimbabwe' },
      ],
    });

    render(<App />);
    await screen.findByRole('heading', { name: 'Alpha Action' });

    const countrySelect = screen.getByLabelText('Country');
    expect(await within(countrySelect).findByRole('option', { name: 'Zimbabwe' })).toBeInTheDocument();
    // Countries from backend metadata widen the list beyond this page.
    expect(within(countrySelect).getByRole('option', { name: 'Argentina' })).toBeInTheDocument();
    expect(within(countrySelect).getAllByRole('option').length).toBeGreaterThan(4);

    fireEvent.change(screen.getByLabelText('Search countries'), { target: { value: 'japan' } });
    expect(within(countrySelect).getByRole('option', { name: 'Japan' })).toBeInTheDocument();
    expect(
      within(countrySelect).queryByRole('option', { name: 'Argentina' }),
    ).not.toBeInTheDocument();

    fireEvent.change(countrySelect, { target: { value: 'Japan' } });
    await waitFor(() => {
      expect(visibleMovieTitles()).toEqual(['Delta Comedy']);
    });

    const last = fetchMock.mock.calls
      .map(([input]) => parseUrl(input as RequestInfo | URL))
      .filter((u) => u.pathname === '/api/movies')
      .at(-1);
    expect(last?.searchParams.get('country')).toBe('JP');
  });

  it('sorts by rating, release date and title without a popularity option', async () => {
    await renderCatalog();

    // Rating is the default sort now that popularity is no longer offered.
    expect(screen.getByLabelText('Sort by')).toHaveValue('rating');
    expect(screen.queryByRole('option', { name: 'Popularity' })).not.toBeInTheDocument();
    expect(visibleMovieTitles()).toEqual([
      'Alpha Action',
      'Beta Drama',
      'Gamma Action',
      'Delta Comedy',
    ]);

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'releaseDate' } });
    expect(visibleMovieTitles()).toEqual([
      'Beta Drama',
      'Gamma Action',
      'Alpha Action',
      'Delta Comedy',
    ]);

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'title' } });
    expect(visibleMovieTitles()).toEqual([
      'Alpha Action',
      'Beta Drama',
      'Delta Comedy',
      'Gamma Action',
    ]);
  });

  it('keeps filters and the live search when sorting changes', async () => {
    const fetchMock = await renderCatalog();

    fireEvent.change(searchInput(), { target: { value: 'a' } });
    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '2022' } });
    fireEvent.change(screen.getByLabelText('To year'), { target: { value: '2022' } });
    fireEvent.change(screen.getByLabelText('Genre'), { target: { value: 'Action' } });

    expect(await screen.findByRole('heading', { name: 'Gamma Action' })).toBeInTheDocument();
    await waitFor(() => {
      const last = fetchMock.mock.calls
        .map(([input]) => parseUrl(input as RequestInfo | URL))
        .filter((u) => u.pathname === '/api/movies')
        .at(-1);
      expect(last?.searchParams.get('search')).toBe('a');
    });
    expect(visibleMovieTitles()).toEqual(['Gamma Action']);

    const callsBeforeSort = fetchMock.mock.calls.length;
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'title' } });

    expect(visibleMovieTitles()).toEqual(['Gamma Action']);
    expect(searchInput()).toHaveValue('a');
    expect(screen.getByLabelText('From year')).toHaveValue(2022);
    expect(screen.getByLabelText('Genre')).toHaveValue('Action');
    // Sorting is client-side only.
    expect(fetchMock.mock.calls.length).toBe(callsBeforeSort);

    const last = fetchMock.mock.calls
      .map(([input]) => parseUrl(input as RequestInfo | URL))
      .filter((u) => u.pathname === '/api/movies')
      .at(-1);
    expect(last?.searchParams.get('search')).toBe('a');
    expect(last?.searchParams.get('yearFrom')).toBe('2022');
    expect(last?.searchParams.get('yearTo')).toBe('2022');
    expect(last?.searchParams.get('genre')).toBe('28');
  });
});

describe('App sections and mobile layout', () => {
  const featuredCatalog = [
    {
      id: 1,
      title: 'First Feature',
      releaseYear: 2001,
      posterUrl: null,
      backdropUrl: 'https://example.com/first-backdrop.jpg',
      overview: 'The first featured movie.',
      rating: 8.1,
    },
    {
      id: 2,
      title: 'Second Feature',
      releaseYear: 2002,
      posterUrl: null,
      backdropUrl: 'https://example.com/second-backdrop.jpg',
      overview: 'The second featured movie.',
      rating: 8.2,
    },
    {
      id: 3,
      title: 'Third Feature',
      releaseYear: 2003,
      posterUrl: null,
      backdropUrl: 'https://example.com/third-backdrop.jpg',
      overview: 'The third featured movie.',
      rating: 8.3,
    },
  ];

  const animatedMovie = {
    id: 129,
    title: 'Spirited Away',
    releaseYear: 2001,
    posterUrl: null,
    overview: 'A young girl enters a world of spirits.',
    rating: 8.5,
    genres: ['Animation', 'Fantasy'],
  };

  const tvShow = {
    id: 1396,
    mediaType: 'tv' as const,
    title: 'Breaking Bad',
    releaseYear: 2008,
    posterUrl: null,
    overview: 'A chemistry teacher turns to making meth.',
    rating: 8.9,
    runtime: 49,
  };

  function catalogFetch() {
    return vi.fn((input: RequestInfo | URL) => {
      const url = parseUrl(input);
      if (url.pathname === '/api/auth/me') {
        return Promise.resolve(jsonResponse({ error: 'Authentication required' }, 401));
      }
      if (url.pathname === '/api/movies/genres') return Promise.resolve(jsonResponse({ genres: defaultGenres }));
      if (url.pathname === '/api/movies/years') return Promise.resolve(jsonResponse({ years: defaultYears }));
      if (url.pathname === '/api/movies/countries') return Promise.resolve(jsonResponse({ countries: defaultCountries }));
      if (url.pathname === '/api/movies') {
        const category = url.searchParams.get('category');
        if (category === 'animation') {
          return Promise.resolve(jsonResponse({ movies: [animatedMovie], page: 1, totalPages: 1 }));
        }
        if (category === 'series') {
          return Promise.resolve(jsonResponse({ movies: [tvShow], page: 1, totalPages: 1 }));
        }
        return Promise.resolve(jsonResponse({ movies: featuredCatalog, page: 1, totalPages: 1 }));
      }
      if (url.pathname.startsWith('/api/movies/')) {
        const id = Number(url.pathname.split('/').pop());
        const movie = featuredCatalog.find((candidate) => candidate.id === id) ?? movies[0];
        return Promise.resolve(jsonResponse({ movie }));
      }
      if (url.pathname === '/api/tv/1396') return Promise.resolve(jsonResponse({ movie: tvShow }));
      return Promise.resolve(jsonResponse({ error: 'Not found' }, 404));
    });
  }

  it('keeps the featured hero stable when Home opens again', async () => {
    const fetchMock = catalogFetch();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    const featured = await screen.findByRole('region', { name: 'Featured movie' });
    const initialTitle = within(featured).getAllByText(/First Feature|Second Feature|Third Feature/)[0].textContent;
    expect(fetchMock).toHaveBeenCalledWith('/api/movies', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Series section' }));
    expect(await screen.findByText('Popular Series')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Featured movie' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Home section' }));

    const nextFeatured = await screen.findByRole('region', { name: 'Featured movie' });
    expect(within(nextFeatured).getAllByText(initialTitle ?? '')[0]).toBeInTheDocument();
  });

  it('opens the Animation and Series sections with category requests and TV details', async () => {
    const fetchMock = catalogFetch();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    await screen.findByRole('heading', { name: 'First Feature' });

    const animationButton = screen.getByRole('button', { name: 'Animation section' });
    fireEvent.click(animationButton);

    expect(await screen.findByRole('heading', { name: 'Animation', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Spirited Away', level: 3 })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/movies?category=animation', expect.anything());
    expect(animationButton).toHaveAttribute('aria-current', 'page');

    const seriesButton = screen.getByRole('button', { name: 'Series section' });
    fireEvent.click(seriesButton);

    expect(await screen.findByRole('heading', { name: 'Breaking Bad', level: 3 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Series', level: 2 })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/movies?category=series', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'View details for Breaking Bad' }));

    expect(await screen.findByRole('heading', { name: 'Breaking Bad', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('TV details')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/tv/1396', expect.anything());
    expect(fetchMock).not.toHaveBeenCalledWith('/api/movies/1396', expect.anything());
  });

  it('switches content type from the desktop filters without losing search or filters', async () => {
    const fetchMock = catalogFetch();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    await screen.findByRole('heading', { name: 'First Feature' });
    openFilters();

    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '2000' } });
    fireEvent.change(screen.getByLabelText('To year'), { target: { value: '2000' } });
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'title' } });
    fireEvent.change(searchInput(), { target: { value: 'feature' } });

    expect(await screen.findAllByRole('heading', { level: 3 })).toHaveLength(3);
    await waitFor(() => {
      const last = fetchMock.mock.calls
        .map(([input]) => parseUrl(input as RequestInfo | URL))
        .filter((url) => url.pathname === '/api/movies')
        .at(-1);
      expect(last?.searchParams.get('search')).toBe('feature');
      expect(last?.searchParams.get('yearFrom')).toBe('2000');
      expect(last?.searchParams.get('yearTo')).toBe('2000');
    });

    const contentType = screen.getByLabelText('Content type');
    fireEvent.change(contentType, { target: { value: 'animation' } });

    expect(await screen.findByRole('heading', { name: 'Animation', level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Featured movie' })).not.toBeInTheDocument();
    await waitFor(() => {
      const last = fetchMock.mock.calls
        .map(([input]) => parseUrl(input as RequestInfo | URL))
        .filter((url) => url.pathname === '/api/movies')
        .at(-1);
      expect(last?.searchParams.get('search')).toBe('feature');
      expect(last?.searchParams.get('category')).toBe('animation');
      expect(last?.searchParams.get('yearFrom')).toBe('2000');
      expect(last?.searchParams.get('yearTo')).toBe('2000');
    });
    expect(searchInput()).toHaveValue('feature');
    expect(screen.getByLabelText('From year')).toHaveValue(2000);
    expect(screen.getByLabelText('To year')).toHaveValue(2000);
    expect(screen.getByLabelText('Sort by')).toHaveValue('title');

    fireEvent.change(contentType, { target: { value: 'series' } });

    expect(await screen.findByRole('heading', { name: 'Series', level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Featured movie' })).not.toBeInTheDocument();
    await waitFor(() => {
      const last = fetchMock.mock.calls
        .map(([input]) => parseUrl(input as RequestInfo | URL))
        .filter((url) => url.pathname === '/api/movies')
        .at(-1);
      expect(last?.searchParams.get('search')).toBe('feature');
      expect(last?.searchParams.get('category')).toBe('series');
      expect(last?.searchParams.get('yearFrom')).toBe('2000');
      expect(last?.searchParams.get('yearTo')).toBe('2000');
    });
    expect(searchInput()).toHaveValue('feature');
    expect(screen.getByLabelText('From year')).toHaveValue(2000);
    expect(screen.getByLabelText('To year')).toHaveValue(2000);
    expect(screen.getByLabelText('Sort by')).toHaveValue('title');
  });

  it('shows the featured trailer only while Home is selected', async () => {
    const fetchMock = catalogFetch();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    expect(await screen.findByRole('region', { name: 'Featured movie' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Series section' }));
    expect(await screen.findByText('Popular Series')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Series', level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Featured movie' })).not.toBeInTheDocument();

    openFilters();
    fireEvent.change(screen.getByLabelText('Content type'), { target: { value: 'movies' } });
    expect(await screen.findByRole('heading', { name: 'Movies', level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Featured movie' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Home section' }));
    expect(await screen.findByRole('region', { name: 'Featured movie' })).toBeInTheDocument();
  });

  it('opens the Library section and switches between its tabs', async () => {
    mockMoviesFetch(jsonResponse({ movies }));
    render(<App />);
    await screen.findByRole('heading', { name: 'The Matrix' });

    fireEvent.click(screen.getByRole('button', { name: 'Library section' }));

    expect(await screen.findByRole('heading', { name: 'Watchlist', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Library sections' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Movies tab' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Watchlist tab' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Watched tab' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Watched tab' }));
    expect(screen.getByRole('heading', { name: 'Watched', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Library section' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('opens and closes the compact mobile filter panel', async () => {
    mockMoviesFetch(jsonResponse({ movies }));
    render(<App />);
    await screen.findByRole('heading', { name: 'The Matrix' });

    const toggle = screen.getAllByRole('button', { name: 'Filters' })[0];
    const panel = document.getElementById('movie-filters');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveClass('hidden');

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toHaveClass('block');
    expect(screen.getByLabelText('Genre')).toBeInTheDocument();
    expect(screen.getByLabelText('Sort by')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Genre'), { target: { value: 'Action' } });
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveClass('hidden');

    fireEvent.click(toggle);
    expect(screen.getByLabelText('Genre')).toHaveValue('Action');

    for (const select of screen.getAllByRole('combobox')) {
      expect(select).toHaveClass('dropdown-select');
    }
  });
});

describe('account authentication', () => {
  function requestBody(fetchMock: FetchMock, pathname: string): Record<string, unknown> {
    const call = fetchMock.mock.calls.find(
      (args) => parseUrl(args[0] as RequestInfo | URL).pathname === pathname,
    );
    const init = call?.[1] as RequestInit | undefined;
    return JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
  }

  it('registers with all four fields, asks for email confirmation and does not sign in or import anything', async () => {
    const fetchMock = installFetchMock({
      movies: movies as MockMovie[],
      onFetch: (url) =>
        url.pathname === '/api/auth/register'
          ? jsonResponse(
              {
                user: signedInUser,
                message: 'Account created. Check your email to confirm your address before signing in.',
              },
              201,
            )
          : undefined,
    });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign up' }));

    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Last Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password', { selector: 'input' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Last Name'), { target: { value: 'Lovelace' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Password', { selector: 'input' }), {
      target: { value: 'long-enough' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resend email' })).toBeInTheDocument();
    expect(screen.queryByText('Hi, Ada')).not.toBeInTheDocument();
    expect(requestBody(fetchMock, '/api/auth/register')).toEqual({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      password: 'long-enough',
    });
    expect(
      fetchMock.mock.calls.some(
        ([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/library/import',
      ),
    ).toBe(false);
    expect(
      fetchMock.mock.calls.some(
        ([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/library',
      ),
    ).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Resend email' }));
    await waitFor(() => {
      expect(requestBody(fetchMock, '/api/auth/email-verification/resend')).toEqual({
        email: 'ada@example.com',
      });
    });
  });

  it('offers Resend email when sign-in is rejected because the email is unverified', async () => {
    const fetchMock = installFetchMock({
      onFetch: (url) =>
        url.pathname === '/api/auth/login'
          ? jsonResponse(
              {
                error: 'Please confirm your email before signing in.',
                code: 'EMAIL_NOT_VERIFIED',
              },
              403,
            )
          : undefined,
    });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password', { selector: 'input' }), {
      target: { value: 'long-enough' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please confirm your email before signing in.',
    );
    const resend = screen.getByRole('button', { name: 'Resend email' });
    fireEvent.click(resend);
    await waitFor(() => {
      expect(requestBody(fetchMock, '/api/auth/email-verification/resend')).toEqual({
        email: 'ada@example.com',
      });
    });
  });

  it('confirms email only after the confirmation button is clicked', async () => {
    window.history.replaceState({}, '', '/verify-email?token=confirmation-token-123');
    const fetchMock = installFetchMock({
      onFetch: (url) =>
        url.pathname === '/api/auth/email-verification/confirm'
          ? new Response(null, { status: 204 })
          : undefined,
    });

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input]) =>
          parseUrl(input as RequestInfo | URL).pathname === '/api/auth/email-verification/confirm',
      ),
    ).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm email' }));
    await waitFor(() => {
      expect(requestBody(fetchMock, '/api/auth/email-verification/confirm')).toEqual({
        token: 'confirmation-token-123',
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Your email is confirmed');
    window.history.replaceState({}, '', '/');
  });

  it('confirms a changed email only after the confirmation button is clicked', async () => {
    window.history.replaceState({}, '', '/confirm-email-change?token=change-token-123');
    const fetchMock = installFetchMock({
      authUser: signedInUser,
      onFetch: (url) =>
        url.pathname === '/api/auth/email/change-confirm'
          ? new Response(null, { status: 204 })
          : undefined,
    });

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Confirm your new email' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input]) =>
          parseUrl(input as RequestInfo | URL).pathname === '/api/auth/email/change-confirm',
      ),
    ).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm new email' }));
    await waitFor(() => {
      expect(requestBody(fetchMock, '/api/auth/email/change-confirm')).toEqual({
        token: 'change-token-123',
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Your email address has been updated');
    window.history.replaceState({}, '', '/');
  });

  it('restores a session from the cookie and clears the view on logout without changing account data', async () => {
    const library = {
      ...emptyLibrary(),
      watchlist: [watchlistEntry(movies[0], '2026-01-01T00:00:00.000Z')],
    };
    installFetchMock({
      movies: movies as MockMovie[],
      authUser: signedInUser,
      library,
      onFetch: (url) =>
        url.pathname === '/api/auth/logout' ? new Response(null, { status: 204 }) : undefined,
    });

    render(<App />);

    expect(await screen.findByText('Hi, Ada')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Watchlist (1)' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText('Hi, Ada')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Watchlist (0)' })).toBeInTheDocument();
    expect(library.watchlist).toHaveLength(1);
  });

  it('does not import browser-local library data on sign-in', async () => {
    window.localStorage.setItem(
      'movie-explorer.watchlist',
      JSON.stringify([watchlistEntry(movies[0])]),
    );
    const fetchMock = installFetchMock({
      movies: movies as MockMovie[],
      onFetch: (url) =>
        url.pathname === '/api/auth/login' ? jsonResponse({ user: signedInUser }) : undefined,
    });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Password', { selector: 'input' }), {
      target: { value: 'long-enough' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Hi, Ada')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input]) => parseUrl(input as RequestInfo | URL).pathname === '/api/library/import',
      ),
    ).toBe(false);
    expect(screen.getByRole('button', { name: 'Watchlist (0)' })).toBeInTheDocument();
  });

  it('shows a validation error from the API on the sign-in form', async () => {
    installFetchMock({
      onFetch: (url) => {
        if (url.pathname === '/api/auth/login') {
          return jsonResponse({ error: 'Email or password is incorrect' }, 401);
        }
        return undefined;
      },
    });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password', { selector: 'input' }), {
      target: { value: 'wrong-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect',
    );
  });
});
