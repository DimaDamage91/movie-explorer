import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App.tsx';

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

function mockMoviesFetch(response: Response | Promise<Response> | (() => Response | Promise<Response>)) {
  const fetchMock = vi.fn().mockImplementation(() => {
    if (typeof response === 'function') return Promise.resolve(response());
    return Promise.resolve(response);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('App', () => {
  it('shows a loading state while movies are being fetched', () => {
    mockMoviesFetch(new Promise<Response>(() => {}));

    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading movies…');
  });

  it('renders the movie list when the API responds', async () => {
    const fetchMock = mockMoviesFetch(
      new Response(JSON.stringify({ movies }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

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
    expect(fetchMock).toHaveBeenCalledWith('/api/movies', expect.anything());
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
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Failed' }), { status: 500 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ movies }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findByText('Could not load movies')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Request failed with status 500');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('App live search by title', () => {
  it('updates the movie list as the user types, without a Search button', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/movies?search=matrix') {
        return Promise.resolve(jsonResponse({ movies: [movies[0]] }));
      }
      return Promise.resolve(jsonResponse({ movies }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    await screen.findByRole('heading', { name: 'Mystery Movie' });

    fireEvent.change(screen.getByLabelText('Search by title'), {
      target: { value: 'matrix' },
    });

    expect(await screen.findByText('1 movie')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mystery Movie' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith('/api/movies?search=matrix', expect.anything());
  });

  it('shows a no-results message and returns to the full list when the input is emptied', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/movies?search=zzz') {
        return Promise.resolve(jsonResponse({ movies: [] }));
      }
      return Promise.resolve(jsonResponse({ movies }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    await screen.findByRole('heading', { name: 'Mystery Movie' });

    const searchInput = screen.getByLabelText('Search by title');

    fireEvent.change(searchInput, { target: { value: 'zzz' } });

    expect(await screen.findByText('No results for “zzz”')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '' } });

    expect(await screen.findByRole('heading', { name: 'Mystery Movie' })).toBeInTheDocument();
    expect(searchInput).toHaveValue('');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/movies', expect.anything());
  });

  it('shows an error and retries the same search', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ movies }))
      .mockResolvedValueOnce(jsonResponse({ error: 'Failed' }, 500))
      .mockResolvedValueOnce(jsonResponse({ movies: [movies[0]] }));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    await screen.findByRole('heading', { name: 'Mystery Movie' });

    fireEvent.change(screen.getByLabelText('Search by title'), {
      target: { value: 'matrix' },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Request failed with status 500',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'The Matrix' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mystery Movie' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith('/api/movies?search=matrix', expect.anything());
  });
});
