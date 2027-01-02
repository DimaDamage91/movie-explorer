import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HeroSlider from './HeroSlider.tsx';
import { HERO_SLIDE_INTERVAL_MS } from '../../utils/hero.ts';
import type { Movie } from '../../types/movie.ts';

const movies: Movie[] = Array.from({ length: 6 }, (_, i) => ({
  id: i + 1,
  title: `Movie ${i + 1}`,
  releaseYear: 2020 + i,
  posterUrl: `https://example.com/poster-${i + 1}.jpg`,
  backdropUrl: `https://example.com/backdrop-${i + 1}.jpg`,
  overview: `Overview ${i + 1}`,
  rating: 7 + i * 0.1,
}));

describe('HeroSlider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('auto-advances, pauses on hover, and supports controls', async () => {
    const onOpen = vi.fn();
    const onLoadTrailer = vi.fn().mockResolvedValue(null);
    render(
      <HeroSlider
        movies={movies}
        onOpen={onOpen}
        onLoadTrailer={onLoadTrailer}
        prefersReducedMotion={false}
      />,
    );

    expect(screen.getByText('Movie 1')).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(HERO_SLIDE_INTERVAL_MS);
    });
    expect(screen.getByText('Movie 2')).toBeInTheDocument();

    const region = screen.getByRole('region', { name: 'Featured movie' });
    fireEvent.mouseEnter(region);
    await act(async () => {
      vi.advanceTimersByTime(HERO_SLIDE_INTERVAL_MS);
    });
    expect(screen.getByText('Movie 2')).toBeInTheDocument();

    fireEvent.mouseLeave(region);
    fireEvent.click(screen.getByRole('button', { name: 'Next featured movie' }));
    expect(screen.getByText('Movie 3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go to featured movie 1: Movie 1' }));
    expect(screen.getByText('Movie 1')).toBeInTheDocument();
  });

  it('loads trailer only after click', async () => {
    const onOpen = vi.fn();
    const onLoadTrailer = vi.fn().mockResolvedValue({
      id: 'v1',
      key: 'abc123',
      name: 'Official Trailer',
      site: 'YouTube',
      type: 'Trailer',
      official: true,
      publishedAt: null,
    });

    render(
      <HeroSlider
        movies={movies.slice(0, 2)}
        onOpen={onOpen}
        onLoadTrailer={onLoadTrailer}
        prefersReducedMotion={false}
      />,
    );

    expect(onLoadTrailer).not.toHaveBeenCalled();
    expect(screen.queryByTitle(/Trailer:/)).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Watch trailer' }));
      await Promise.resolve();
    });

    expect(onLoadTrailer).toHaveBeenCalledTimes(1);
    expect(screen.getByTitle('Trailer: Official Trailer')).toBeInTheDocument();
  });

  it('loads the first backdrop immediately and preloads only the next one', () => {
    render(
      <HeroSlider
        movies={movies}
        onOpen={vi.fn()}
        onLoadTrailer={vi.fn()}
        prefersReducedMotion={false}
      />,
    );

    const images = screen.getByRole('region', { name: 'Featured movie' }).querySelectorAll('img');
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAttribute('src', movies[0].backdropUrl);
    expect(images[0]).toHaveAttribute('loading', 'eager');
    expect(images[1]).toHaveAttribute('src', movies[1].backdropUrl);
    expect(images[1]).toHaveAttribute('loading', 'lazy');
  });

  it('disables autoplay for reduced motion, focus, and hidden tabs', async () => {
    const { rerender } = render(
      <HeroSlider
        movies={movies}
        onOpen={vi.fn()}
        onLoadTrailer={vi.fn()}
        prefersReducedMotion
      />,
    );

    await act(async () => {
      vi.advanceTimersByTime(HERO_SLIDE_INTERVAL_MS);
    });
    expect(screen.getByText('Movie 1')).toBeInTheDocument();

    rerender(
      <HeroSlider
        movies={movies}
        onOpen={vi.fn()}
        onLoadTrailer={vi.fn()}
        prefersReducedMotion={false}
      />,
    );
    fireEvent.focus(screen.getByRole('region', { name: 'Featured movie' }));
    await act(async () => {
      vi.advanceTimersByTime(HERO_SLIDE_INTERVAL_MS);
    });
    expect(screen.getByText('Movie 1')).toBeInTheDocument();

    fireEvent.blur(screen.getByRole('region', { name: 'Featured movie' }));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => {
      vi.advanceTimersByTime(HERO_SLIDE_INTERVAL_MS);
    });
    expect(screen.getByText('Movie 1')).toBeInTheDocument();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    fireEvent(document, new Event('visibilitychange'));
  });

  it('supports swipe navigation and View details', () => {
    const onOpen = vi.fn();
    render(
      <HeroSlider
        movies={movies}
        onOpen={onOpen}
        onLoadTrailer={vi.fn()}
        prefersReducedMotion={false}
      />,
    );

    const region = screen.getByRole('region', { name: 'Featured movie' });
    fireEvent.touchStart(region, { touches: [{ clientX: 100, clientY: 10 }] });
    fireEvent.touchEnd(region, { changedTouches: [{ clientX: 20, clientY: 12 }] });
    expect(screen.getByText('Movie 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View details' }));
    expect(onOpen).toHaveBeenCalledWith(movies[1]);
  });
});
