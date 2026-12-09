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
