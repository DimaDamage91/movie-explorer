import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, PlayIcon } from '../common/Icons/Icons.tsx';
import RatingBadge from '../common/RatingBadge/RatingBadge.tsx';
import { formatOverview } from '../../utils/format.ts';
import { HERO_SLIDE_INTERVAL_MS } from '../../utils/hero.ts';
import type { Movie, MovieVideo } from '../../types/movie.ts';
import './HeroSlider.css';

const HERO_FADE_MS = 500;
const SWIPE_THRESHOLD_PX = 40;

type HeroSliderProps = {
  movies: Movie[];
  onOpen: (movie: Movie) => void;
  onLoadTrailer: (movie: Movie) => Promise<MovieVideo | null>;
  prefersReducedMotion: boolean;
};

type TrailerState = {
  movieId: number;
  status: 'loading' | 'ready' | 'missing';
  video: MovieVideo | null;
};

export default function HeroSlider({
  movies,
  onOpen,
  onLoadTrailer,
  prefersReducedMotion,
}: HeroSliderProps) {
  const slides = movies;
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadedSlides, setLoadedSlides] = useState<number[]>([0, 1]);
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [documentHidden, setDocumentHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  );
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerState, setTrailerState] = useState<TrailerState | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const activeIndexRef = useRef(0);

  const slideCount = slides.length;
  const safeActiveIndex = slideCount === 0 ? 0 : Math.min(activeIndex, slideCount - 1);
  const activeMovie = slides[safeActiveIndex];

  useEffect(() => {
    function handleVisibilityChange() {
      setDocumentHidden(document.visibilityState === 'hidden');
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    if (!trailerOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setTrailerOpen(false);
        setTrailerState(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [trailerOpen]);

  function goToSlide(index: number) {
    if (slideCount === 0) return;
    const nextIndex = (index + slideCount) % slideCount;
    activeIndexRef.current = nextIndex;
    setActiveIndex(nextIndex);
    preloadAround(nextIndex);
  }

  function goNext() {
    goToSlide(safeActiveIndex + 1);
  }

  function goPrevious() {
    goToSlide(safeActiveIndex - 1);
  }

  const preloadAround = useCallback(
    (index: number) => {
      if (slideCount <= 0) return;
      const nextIndex = (index + 1) % slideCount;
      setLoadedSlides((current) => {
        const merged = new Set(current);
        merged.add(index);
        merged.add(nextIndex);
        return [...merged];
      });
    },
    [slideCount],
  );

  const paused =
    prefersReducedMotion || hovered || focusWithin || trailerOpen || documentHidden;

  useEffect(() => {
    if (paused || slideCount <= 1) return;

    const timer = window.setInterval(() => {
      const nextIndex = (activeIndexRef.current + 1) % slideCount;
      activeIndexRef.current = nextIndex;
      setActiveIndex(nextIndex);
      preloadAround(nextIndex);
    }, HERO_SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [paused, slideCount, preloadAround]);

  async function handleWatchTrailer() {
    if (!activeMovie) return;
    const movieId = activeMovie.id;
    setTrailerOpen(true);
    setTrailerState({ movieId, status: 'loading', video: null });

    try {
      const video = await onLoadTrailer(activeMovie);
      setTrailerState((current) => {
        if (!current || current.movieId !== movieId) return current;
        return video
          ? { movieId, status: 'ready', video }
          : { movieId, status: 'missing', video: null };
      });
    } catch {
      setTrailerState((current) => {
        if (!current || current.movieId !== movieId) return current;
        return { movieId, status: 'missing', video: null };
      });
    }
  }

  function handleCloseTrailer() {
    setTrailerOpen(false);
    setTrailerState(null);
  }

  function handleTouchStart(event: React.TouchEvent<HTMLElement>) {
    const touch = event.touches[0];
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  }

  function handleTouchEnd(event: React.TouchEvent<HTMLElement>) {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - touchStartX.current;
    const deltaY = touch.clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    if (Math.abs(deltaX) < SWIPE_THRESHOLD_PX || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    if (deltaX < 0) goNext();
    else goPrevious();
  }

  if (!activeMovie) return null;

  const currentTrailer =
    trailerState && trailerState.movieId === activeMovie.id ? trailerState : null;

  return (
    <section
      aria-label="Featured movie"
      aria-roledescription="carousel"
      className="hero-slider"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setFocusWithin(true);
        }
      }}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setFocusWithin(false);
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="hero-slider__viewport">
        {slides.map((movie, index) => {
          const isActive = index === safeActiveIndex;
          const shouldLoad = loadedSlides.includes(index);
          const imageUrl = movie.backdropUrl ?? movie.posterUrl;
          return (
            <div
              key={`${movie.mediaType ?? 'movie'}-${movie.id}`}
              className={`hero-slider__slide ${isActive ? 'is-active' : ''}`}
              aria-hidden={!isActive}
              style={{ transitionDuration: prefersReducedMotion ? '0ms' : `${HERO_FADE_MS}ms` }}
            >
              {shouldLoad && imageUrl ? (
                <img
                  src={imageUrl}
                  srcSet={
                    movie.backdropUrl
                      ? `${movie.backdropUrl.replace('/w1280/', '/w780/')} 780w, ${movie.backdropUrl} 1280w`
                      : undefined
                  }
                  sizes="100vw"
                  alt=""
                  loading={index === 0 ? 'eager' : 'lazy'}
                  fetchPriority={index === 0 ? 'high' : 'auto'}
                  decoding="async"
                  className={movie.backdropUrl ? 'hero-slider__backdrop' : 'hero-slider__poster'}
                />
              ) : (
                <div aria-hidden="true" className="hero-slider__glow" />
              )}
              <div aria-hidden="true" className="hero-slider__gradient-left" />
              <div aria-hidden="true" className="hero-slider__gradient-bottom" />
            </div>
          );
        })}
      </div>

      <div className="hero-slider__content">
        <span className="hero-slider__eyebrow">Featured</span>
        <p className="hero-slider__title" aria-live="polite">
          {activeMovie.title}
        </p>
        <RatingBadge rating={activeMovie.rating} />
        <p className="hero-slider__overview">{formatOverview(activeMovie.overview)}</p>
        <div className="hero-slider__actions">
          <button
            type="button"
            onClick={() => void handleWatchTrailer()}
            className="btn-primary hero-slider__cta"
          >
            <PlayIcon />
            Watch trailer
          </button>
          <button
            type="button"
            onClick={() => onOpen(activeMovie)}
            className="btn-secondary hero-slider__cta"
          >
            View details
          </button>
        </div>
        <p className="sr-only" aria-live="polite">
          Slide {safeActiveIndex + 1} of {slideCount}: {activeMovie.title}
        </p>
      </div>

      {slideCount > 1 && (
        <div className="hero-slider__controls">
          <button
            type="button"
            className="hero-slider__arrow focus-ring"
            aria-label="Previous featured movie"
            onClick={goPrevious}
          >
            <ChevronLeftIcon />
          </button>
          <div className="hero-slider__dots" aria-label="Featured movies">
            {slides.map((movie, index) => (
              <button
                key={`${movie.mediaType ?? 'movie'}-${movie.id}-dot`}
                type="button"
                className={`hero-slider__dot ${index === safeActiveIndex ? 'is-active' : ''}`}
                aria-label={`Go to featured movie ${index + 1}: ${movie.title}`}
                aria-current={index === safeActiveIndex ? 'true' : undefined}
                onClick={() => goToSlide(index)}
              />
            ))}
          </div>
          <button
            type="button"
            className="hero-slider__arrow focus-ring"
            aria-label="Next featured movie"
            onClick={goNext}
          >
            <ChevronRightIcon />
          </button>
        </div>
      )}

      {trailerOpen && (
        <div className="hero-slider__trailer" role="dialog" aria-label={`Trailer: ${activeMovie.title}`}>
          <div className="hero-slider__trailer-header">
            <p className="hero-slider__trailer-title">Trailer: {activeMovie.title}</p>
            <button type="button" className="btn-secondary hero-slider__trailer-close" onClick={handleCloseTrailer}>
              Close
            </button>
          </div>
          {currentTrailer?.status === 'ready' && currentTrailer.video ? (
            <div className="hero-slider__trailer-frame">
              <iframe
                src={`https://www.youtube.com/embed/${currentTrailer.video.key}?autoplay=1&rel=0&modestbranding=1`}
                title={`Trailer: ${currentTrailer.video.name}`}
                className="hero-slider__iframe"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : currentTrailer?.status === 'missing' ? (
            <p className="hero-slider__trailer-status">Trailer not available.</p>
          ) : (
            <p className="hero-slider__trailer-status" role="status" aria-live="polite">
              Loading trailer…
            </p>
          )}
        </div>
      )}
    </section>
  );
}
