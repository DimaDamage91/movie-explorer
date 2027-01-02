import { useEffect, useRef, useState } from 'react';
import {
  fetchCountries,
  fetchGenres,
  fetchMovieDetails,
  fetchMovies,
  fetchReleaseYears,
} from '../api/movies.ts';
import {
  ALL_FILTER,
  DEFAULT_SORT,
  EMPTY_GENRE_OPTIONS,
  FILTER_DEBOUNCE_MS,
  MAX_FILTER_YEAR,
  MAX_RATING,
  MIN_FILTER_YEAR,
  MIN_RATING,
  SEARCH_DEBOUNCE_MS,
  type SortOption,
} from '../constants/filters.ts';
import type { Section } from '../constants/navigation.ts';
import type {
  CatalogCategory,
  CatalogFilters,
  CountryOption,
  GenreOption,
  Movie,
  MovieVideo,
} from '../types/movie.ts';
import { parseFilterYear, parseRatingInput, sanitizeYearInput } from '../utils/filters.ts';
import { sortMovies } from '../utils/movie.ts';
import { pickHeroMovies } from '../utils/hero.ts';
import { selectBackgroundTrailer } from '../utils/trailers.ts';

type MoviesStatus =
  | { state: 'loading' }
  | {
      state: 'ready';
      movies: Movie[];
      page: number;
      totalPages: number;
      loadingMore: boolean;
      loadMoreError: string | null;
    }
  | { state: 'error'; message: string };

type ActiveFilters = {
  yearFrom: string;
  yearTo: string;
  genreFilter: string;
  countryFilter: string;
  minRatingInput: string;
  maxRatingInput: string;
};

const INITIAL_ACTIVE_FILTERS: ActiveFilters = {
  yearFrom: '',
  yearTo: '',
  genreFilter: ALL_FILTER,
  countryFilter: ALL_FILTER,
  minRatingInput: String(MIN_RATING),
  maxRatingInput: String(MAX_RATING),
};

// Owns the TMDB-backed catalog query, filter metadata, sorting and the Home
// featured hero slides. All filters go to the backend; sorting stays over the page.
export function useCatalog({
  section,
}: {
  section: Section;
}) {
  const [catalogCategory, setCatalogCategory] = useState<CatalogCategory>('movies');
  const [moviesStatus, setMoviesStatus] = useState<MoviesStatus>({ state: 'loading' });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [moviePage, setMoviePage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);
  const [heroMovies, setHeroMovies] = useState<Movie[]>([]);
  const heroPickedRef = useRef(false);
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [genreFilter, setGenreFilter] = useState<string>(ALL_FILTER);
  const genreFilterRef = useRef(genreFilter);
  const [countryFilter, setCountryFilter] = useState<string>(ALL_FILTER);
  const [countrySearch, setCountrySearch] = useState('');
  const [minRatingInput, setMinRatingInput] = useState(String(MIN_RATING));
  const [maxRatingInput, setMaxRatingInput] = useState(String(MAX_RATING));
  const [activeFilters, setActiveFilters] = useState<ActiveFilters>(INITIAL_ACTIVE_FILTERS);
  const forceNextFetchRef = useRef(false);
  const latestQueryKeyRef = useRef('');
  const [sortBy, setSortBy] = useState<SortOption>(DEFAULT_SORT);

  // Filter options come from TMDB metadata, never from the loaded page. Genres
  // and the year range follow the selected content type; countries are shared.
  const [genreMetadata, setGenreMetadata] = useState<{
    category: CatalogCategory;
    options: GenreOption[];
  }>({ category: 'movies', options: EMPTY_GENRE_OPTIONS });
  const genreOptions =
    genreMetadata.category === catalogCategory ? genreMetadata.options : EMPTY_GENRE_OPTIONS;
  const [countryOptions, setCountryOptions] = useState<CountryOption[]>([]);
  const [yearRange, setYearRange] = useState<{ min: number; max: number }>({
    min: MIN_FILTER_YEAR,
    max: MAX_FILTER_YEAR,
  });

  // Live search: after a short pause in typing, the input becomes the active search.
  // An empty input trims to an empty term, which loads the full movie list again.
  useEffect(() => {
    const timeout = setTimeout(() => {
      const nextSearch = searchInput.trim();
      if (nextSearch === activeSearch) return;

      setMoviesStatus({ state: 'loading' });
      setMoviePage(1);
      setActiveSearch(nextSearch);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [searchInput, activeSearch]);

  // Filter inputs commit after a short pause, so typing a year or rating does
  // not send a request for every keystroke. Selects commit immediately.
  useEffect(() => {
    const next: ActiveFilters = {
      yearFrom,
      yearTo,
      genreFilter,
      countryFilter,
      minRatingInput,
      maxRatingInput,
    };
    if (
      next.yearFrom === activeFilters.yearFrom &&
      next.yearTo === activeFilters.yearTo &&
      next.genreFilter === activeFilters.genreFilter &&
      next.countryFilter === activeFilters.countryFilter &&
      next.minRatingInput === activeFilters.minRatingInput &&
      next.maxRatingInput === activeFilters.maxRatingInput
    ) {
      return;
    }

    const timeout = setTimeout(() => {
      setMoviesStatus({ state: 'loading' });
      setMoviePage(1);
      setActiveFilters(next);
    }, FILTER_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [
    yearFrom,
    yearTo,
    genreFilter,
    countryFilter,
    minRatingInput,
    maxRatingInput,
    activeFilters,
  ]);

  const selectedGenreId =
    activeFilters.genreFilter === ALL_FILTER
      ? undefined
      : genreOptions.find((option) => option.name === activeFilters.genreFilter)?.id;
  const selectedCountryCode =
    activeFilters.countryFilter === ALL_FILTER
      ? undefined
      : countryOptions.find((option) => option.name === activeFilters.countryFilter)?.code;

  useEffect(() => {
    const controller = new AbortController();
    const filters: CatalogFilters = {};

    const from = parseFilterYear(activeFilters.yearFrom);
    const to = parseFilterYear(activeFilters.yearTo);
    if (from !== null) filters.yearFrom = from;
    if (to !== null) filters.yearTo = to;
    if (selectedGenreId !== undefined) filters.genreId = selectedGenreId;
    if (selectedCountryCode !== undefined) filters.country = selectedCountryCode;

    const min = parseRatingInput(activeFilters.minRatingInput);
    const max = parseRatingInput(activeFilters.maxRatingInput);
    if (min !== null && min > MIN_RATING) filters.minRating = min;
    if (max !== null && max < MAX_RATING) filters.maxRating = max;

    const queryKey = JSON.stringify([
      activeSearch,
      moviePage,
      catalogCategory,
      filters,
    ]);
    latestQueryKeyRef.current = queryKey;
    const force = forceNextFetchRef.current;
    forceNextFetchRef.current = false;

    // Loading states are set by the event handlers that change the query, so
    // "Load more" can keep the already loaded movies on screen while appending.
    fetchMovies(
      {
        search: activeSearch || undefined,
        page: moviePage,
        category: catalogCategory,
        ...filters,
      },
      controller.signal,
      force,
    )
      .then((moviePageResult) => {
        // Ignore cancelled requests and any response from a superseded query,
        // even if a transport ignores the abort signal.
        if (controller.signal.aborted || latestQueryKeyRef.current !== queryKey) return;
        setMoviesStatus((current) => {
          if (moviePage === 1 || current.state !== 'ready') {
            return {
              state: 'ready',
              movies: moviePageResult.movies,
              page: moviePageResult.page,
              totalPages: moviePageResult.totalPages,
              loadingMore: false,
              loadMoreError: null,
            };
          }

          const seen = new Set(
            current.movies.map((movie) => `${movie.mediaType ?? 'movie'}-${movie.id}`),
          );
          const added = moviePageResult.movies.filter((movie) => {
            const key = `${movie.mediaType ?? 'movie'}-${movie.id}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });

          return {
            ...current,
            movies: [...current.movies, ...added],
            page: moviePageResult.page,
            totalPages: moviePageResult.totalPages,
            loadingMore: false,
            loadMoreError: null,
          };
        });
      })
      .catch((error: unknown) => {
        // The request was cancelled because the component unmounted or a retry replaced it.
        const aborted =
          controller.signal.aborted ||
          latestQueryKeyRef.current !== queryKey ||
          (error instanceof DOMException && error.name === 'AbortError');
        if (aborted) return;

        const message = error instanceof Error ? error.message : 'Unknown error';
        setMoviesStatus((current) =>
          current.state === 'ready' && moviePage > 1
            ? { ...current, loadingMore: false, loadMoreError: message }
            : { state: 'error', message },
        );
      });

    return () => controller.abort();
  }, [
    reloadToken,
    activeSearch,
    moviePage,
    catalogCategory,
    selectedGenreId,
    selectedCountryCode,
    activeFilters,
  ]);

  // Genre options and the supported year range are catalog metadata. They are
  // fetched from the backend for the selected content type and stay available
  // while the catalog is loading, empty or filtered. Options from a previous
  // content type are ignored until this category's metadata arrives.
  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      fetchGenres(catalogCategory, controller.signal).catch((): GenreOption[] => []),
      fetchReleaseYears(catalogCategory, controller.signal).catch((): number[] => []),
    ]).then(([genres, years]) => {
      if (controller.signal.aborted) return;

      const options = [...genres].sort((left, right) => left.name.localeCompare(right.name));
      setGenreMetadata({ category: catalogCategory, options });
      if (years.length > 0) {
        setYearRange({ min: Math.min(...years), max: Math.max(...years) });
      }

      // A genre may not exist in the newly selected catalog. Keep the choice
      // when the same genre name exists there; otherwise reset only that
      // incompatible filter. Other filters, search and sorting are preserved.
      const selected = genreFilterRef.current;
      if (selected !== ALL_FILTER && !options.some((option) => option.name === selected)) {
        setGenreFilter(ALL_FILTER);
      }
    });

    return () => controller.abort();
  }, [catalogCategory]);

  useEffect(() => {
    genreFilterRef.current = genreFilter;
  }, [genreFilter]);

  useEffect(() => {
    const controller = new AbortController();

    fetchCountries(controller.signal)
      .then((countries) => {
        if (controller.signal.aborted) return;
        setCountryOptions(countries);
      })
      .catch(() => {
        // Without TMDB configuration the filter keeps its "All countries" option.
      });

    return () => controller.abort();
  }, []);

  const minRating = parseRatingInput(minRatingInput) ?? MIN_RATING;
  const maxRating = parseRatingInput(maxRatingInput) ?? MAX_RATING;
  async function loadTrailerForMovie(movie: Movie): Promise<MovieVideo | null> {
    const details = await fetchMovieDetails(movie.id, undefined, movie.mediaType ?? 'movie');
    return selectBackgroundTrailer(details.videos);
  }

  // The default 0–10 range means "all ratings", including movies without a rating.
  const ratingRangeActive = minRating > MIN_RATING || maxRating < MAX_RATING;
  const yearFilterActive = yearFrom !== '' || yearTo !== '';
  const catalogFiltersActive =
    yearFilterActive ||
    genreFilter !== ALL_FILTER ||
    countryFilter !== ALL_FILTER ||
    ratingRangeActive;

  // Sorting stays client-side over the page returned by TMDB Discover. Every
  // other filter has already been applied by the backend.
  const visibleMovies = sortMovies(
    moviesStatus.state === 'ready' ? moviesStatus.movies : [],
    sortBy,
  );

  const genreFilterOptions = genreOptions.map((option) => option.name);
  const countryFilterOptions = countryOptions.map((option) => option.name);
  // Keep a selected value selectable even if metadata is temporarily unavailable.
  const visibleGenreOptions =
    genreFilter === ALL_FILTER || genreFilterOptions.includes(genreFilter)
      ? genreFilterOptions
      : [...genreFilterOptions, genreFilter].sort((left, right) => left.localeCompare(right));
  const visibleCountryNames =
    countryFilter === ALL_FILTER || countryFilterOptions.includes(countryFilter)
      ? countryFilterOptions
      : [...countryFilterOptions, countryFilter].sort((left, right) => left.localeCompare(right));
  const countrySearchTerm = countrySearch.trim().toLowerCase();
  const visibleCountryOptions = visibleCountryNames.filter(
    (country) =>
      countrySearchTerm === '' ||
      country.toLowerCase().includes(countrySearchTerm) ||
      country === countryFilter,
  );

  // Hero slides are picked once per page load from the first ready popular movies.
  useEffect(() => {
    if (heroPickedRef.current || section !== 'home' || activeSearch !== '' || moviesStatus.state !== 'ready') {
      return;
    }
    heroPickedRef.current = true;
    setHeroMovies(pickHeroMovies(moviesStatus.movies));
  }, [section, activeSearch, moviesStatus]);

  function handleRetry() {
    forceNextFetchRef.current = true;
    setMoviesStatus({ state: 'loading' });
    setMoviePage(1);
    setReloadToken((value) => value + 1);
  }

  function handleRetryLoadMore() {
    forceNextFetchRef.current = true;
    setMoviesStatus((current) =>
      current.state === 'ready'
        ? { ...current, loadingMore: true, loadMoreError: null }
        : current,
    );
    setReloadToken((value) => value + 1);
  }

  function handleLoadMore() {
    if (moviesStatus.state !== 'ready') return;
    if (moviesStatus.loadingMore || moviesStatus.page >= moviesStatus.totalPages) return;
    setMoviesStatus((current) =>
      current.state === 'ready' ? { ...current, loadingMore: true, loadMoreError: null } : current,
    );
    setMoviePage(moviesStatus.page + 1);
  }

  // Changing one filter resets the loaded list so a later page is never
  // combined with a different set of Discover parameters.
  function restartCatalog() {
    // The token guarantees a refetch even when the resolved query (and page)
    // is unchanged, for example when returning Home from the Movies catalog.
    setReloadToken((token) => token + 1);
    setMoviesStatus({ state: 'loading' });
    setMoviePage(1);
  }

  function resetCatalog() {
    // Keep the current list visible when returning Home from an unchanged
    // catalog; otherwise clear it while the first page of the new query loads.
    if (catalogCategory !== 'movies' || activeSearch !== '' || moviePage > 1) {
      setMoviesStatus({ state: 'loading' });
    }
    setSearchInput('');
    setActiveSearch('');
    setMoviePage(1);
  }

  function selectCatalogType(nextCategory: CatalogCategory) {
    setCatalogCategory(nextCategory);
    restartCatalog();
  }

  // Changing one year boundary clamps the other so the minimum can never pass
  // the maximum. An empty field removes that boundary.
  function handleYearFromChange(value: string) {
    const next = sanitizeYearInput(value);
    setYearFrom(next);
    const from = parseFilterYear(next, yearRange.min, yearRange.max);
    const to = parseFilterYear(yearTo, yearRange.min, yearRange.max);
    if (from !== null && to !== null && from > to) setYearTo(next);
  }

  function handleYearToChange(value: string) {
    const next = sanitizeYearInput(value);
    setYearTo(next);
    const from = parseFilterYear(yearFrom, yearRange.min, yearRange.max);
    const to = parseFilterYear(next, yearRange.min, yearRange.max);
    if (from !== null && to !== null && to < from) setYearFrom(next);
  }

  // Ratings are kept as text so the inputs can be cleared while typing and a
  // decimal like "8.5" is not lost after the ".". Values are clamped on blur.
  function handleMinRatingChange(value: string) {
    setMinRatingInput(value);
    const parsed = parseRatingInput(value);
    if (parsed !== null && parsed > maxRating) setMaxRatingInput(value);
  }

  function handleMaxRatingChange(value: string) {
    setMaxRatingInput(value);
    const parsed = parseRatingInput(value);
    if (parsed !== null && parsed < minRating) setMinRatingInput(value);
  }

  function normalizeMinRating() {
    const parsed = parseRatingInput(minRatingInput);
    if (parsed !== null) setMinRatingInput(String(parsed));
  }

  function normalizeMaxRating() {
    const parsed = parseRatingInput(maxRatingInput);
    if (parsed !== null) setMaxRatingInput(String(parsed));
  }

  function handleGenreChange(value: string) {
    setGenreFilter(value);
    // Select changes should apply immediately (no debounce) so one click = one request.
    setMoviesStatus({ state: 'loading' });
    setMoviePage(1);
    setActiveFilters((current) => ({ ...current, genreFilter: value }));
  }

  function handleCountryChange(value: string) {
    setCountryFilter(value);
    setMoviesStatus({ state: 'loading' });
    setMoviePage(1);
    setActiveFilters((current) => ({ ...current, countryFilter: value }));
  }

  function handleClearFilters() {
    setYearFrom('');
    setYearTo('');
    setGenreFilter(ALL_FILTER);
    setCountryFilter(ALL_FILTER);
    setCountrySearch('');
    setMinRatingInput(String(MIN_RATING));
    setMaxRatingInput(String(MAX_RATING));
    setSortBy(DEFAULT_SORT);

    // Commit immediately so Clear Filters does not wait for the debounce.
    if (
      activeFilters.yearFrom !== '' ||
      activeFilters.yearTo !== '' ||
      activeFilters.genreFilter !== ALL_FILTER ||
      activeFilters.countryFilter !== ALL_FILTER ||
      activeFilters.minRatingInput !== String(MIN_RATING) ||
      activeFilters.maxRatingInput !== String(MAX_RATING)
    ) {
      setMoviesStatus({ state: 'loading' });
      setMoviePage(1);
      setActiveFilters(INITIAL_ACTIVE_FILTERS);
    }
  }

  return {
    catalogCategory,
    setCatalogCategory,
    moviesStatus,
    filtersOpen,
    setFiltersOpen,
    searchInput,
    setSearchInput,
    activeSearch,
    moviePage,
    yearFrom,
    yearTo,
    genreFilter,
    countryFilter,
    countrySearch,
    setCountrySearch,
    minRatingInput,
    maxRatingInput,
    sortBy,
    setSortBy,
    genreOptions,
    countryOptions,
    yearRange,
    visibleGenreOptions,
    visibleCountryOptions,
    countrySearchTerm,
    catalogFiltersActive,
    minRating,
    maxRating,
    visibleMovies,
    heroMovies,
    loadTrailerForMovie,
    handleRetry,
    handleRetryLoadMore,
    handleLoadMore,
    restartCatalog,
    resetCatalog,
    selectCatalogType,
    handleYearFromChange,
    handleYearToChange,
    handleMinRatingChange,
    handleMaxRatingChange,
    normalizeMinRating,
    normalizeMaxRating,
    handleGenreChange,
    handleCountryChange,
    handleClearFilters,
  };
}
