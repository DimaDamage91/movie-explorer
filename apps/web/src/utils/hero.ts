import type { Movie } from '../types/movie.ts';

export const HERO_SLIDE_INTERVAL_MS = 5000;
export const HERO_SLIDE_COUNT = 6;

function shuffleMovies(movies: Movie[]): Movie[] {
  const shuffled = [...movies];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

export function pickHeroMovies(movies: Movie[], count = HERO_SLIDE_COUNT): Movie[] {
  const withBackdrop = movies.filter((movie) => movie.backdropUrl);
  const withPosterOnly = movies.filter((movie) => !movie.backdropUrl && movie.posterUrl);
  return shuffleMovies([...withBackdrop, ...withPosterOnly]).slice(0, count);
}
