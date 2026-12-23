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
  MediaType,
  Movie,
  MovieVideo,
} from '../types/movie.ts';
import { parseFilterYear, parseRatingInput, sanitizeYearInput } from '../utils/filters.ts';
import { sortMovies } from '../utils/movie.ts';
import { selectBackgroundTrailer } from '../utils/trailers.ts';

type MoviesStatus =
  | { state: 'loading' }
  | { state: 'ready'; movies: Movie[]; totalPages: number }
  | { state: 'error'; message: string };

type FeaturedTrailer = { id: number; mediaType: MediaType; video: MovieVideo };

// Owns the TMDB-backed catalog query, filter metadata, sorting and the Home
// featured pick. All filters go to the backend; sorting stays over the page.
export function useCatalog({
  section,
  trailerBannerActive,
}: {
  section: Section;
  trailerBannerActive: boolean;
}) {
  const [catalogCategory, setCatalogCategory] = useState<CatalogCategory>('movies');
  const [moviesStatus, setMoviesStatus] = useState<MoviesStatus>({ state: 'loading' });
  const [filtersOpen, setFiltersOpen] = useState(false);
  // A stable random seed picks the featured movie without choosing during
  // render. Navigation, refresh and pagination handlers replace it.
  const [featuredSeed, setFeaturedSeed] = useState(() => Math.random());
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [moviePage, setMoviePage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [genreFilter, setGenreFilter] = useState<string>(ALL_FILTER);
  const genreFilterRef = useRef(genreFilter);
  const [countryFilter, setCountryFilter] = useState<string>(ALL_FILTER);
  const [countrySearch, setCountrySearch] = useState('');
  const [minRatingInput, setMinRatingInput] = useState(String(MIN_RATING));
  const [maxRatingInput, setMaxRatingInput] = useState(String(MAX_RATING));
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
  // The featured movie's trailer is loaded only for the Discover banner.
  const [featuredTrailer, setFeaturedTrailer] = useState<FeaturedTrailer | null>(null);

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

  const selectedGenreId =
    genreFilter === ALL_FILTER
      ? undefined
      : genreOptions.find((option) => option.name === genreFilter)?.id;
  const selectedCountryCode =
    countryFilter === ALL_FILTER
      ? undefined
      : countryOptions.find((option) => option.name === countryFilter)?.code;

  useEffect(() => {
    const controller = new AbortController();
    const filters: CatalogFilters = {};

    const from = parseFilterYear(yearFrom);
    const to = parseFilterYear(yearTo);
    if (from !== null) filters.yearFrom = from;
    if (to !== null) filters.yearTo = to;
    if (selectedGenreId !== undefined) filters.genreId = selectedGenreId;
    if (selectedCountryCode !== undefined) filters.country = selectedCountryCode;

    const min = parseRatingInput(minRatingInput);
    const max = parseRatingInput(maxRatingInput);
    if (min !== null && min > MIN_RATING) filters.minRating = min;
    if (max !== null && max < MAX_RATING) filters.maxRating = max;

    fetchMovies(
      {
        search: activeSearch || undefined,
        page: moviePage,
        category: catalogCategory,
        ...filters,
      },
      controller.signal,
    )
      .then((moviePageResult) => {
        if (controller.signal.aborted) return;
        setMoviesStatus({
          state: 'ready',
          movies: moviePageResult.movies,
          totalPages: moviePageResult.totalPages,
        });
      })
      .catch((error: unknown) => {
        // The request was cancelled because the component unmounted or a retry replaced it.
        if (controller.signal.aborted) return;

        const message = error instanceof Error ? error.message : 'Unknown error';
        setMoviesStatus({ state: 'error', message });
      });

    return () => controller.abort();
  }, [
    reloadToken,
    activeSearch,
    moviePage,
    catalogCategory,
    selectedGenreId,
    selectedCountryCode,
    yearFrom,
    yearTo,
    minRatingInput,
    maxRatingInput,
  ]);

  // Genre options and the supported year range are catalog metadata. They are
  // fetched from the backend for the selected content type and stay available
  // while the catalog is loading, empty or filtered. Options from a previous
  // content type are ignored until this category's metadata arrives.
  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      fetchGenres(catalogCategory, controller.signal).catch(() => [] as GenreOption[]),
      fetchReleaseYears(catalogCategory, controller.signal).catch(() => [] as number[]),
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

  // Prefer entries with artwork so the backdrop/poster fallback stays
  // meaningful. The seed changes on Home navigation, retry and pagination, so
  // the banner shows a new pick without an extra catalog request.
  const featuredCandidates =
    section === 'home' && moviesStatus.state === 'ready'
      ? moviesStatus.movies.filter((movie) => movie.backdropUrl || movie.posterUrl)
      : [];
  const featuredPool =
    featuredCandidates.length > 0
      ? featuredCandidates
      : moviesStatus.state === 'ready'
        ? moviesStatus.movies
        : [];
  const featuredMovie =
    section === 'home' && featuredPool.length > 0
      ? featuredPool[Math.min(featuredPool.length - 1, Math.floor(featuredSeed * featuredPool.length))]
      : undefined;

  const featuredTrailerVideo =
    featuredMovie &&
    featuredTrailer?.id === featuredMovie.id &&
    featuredTrailer.mediaType === (featuredMovie.mediaType ?? 'movie')
      ? featuredTrailer.video
      : null;

  // The Discover banner needs the featured movie's trailer, which is only
  // available from the details endpoint. It is fetched once per featured movie
  // and only while the banner is actually shown.
  useEffect(() => {
    if (!trailerBannerActive || activeSearch !== '' || !featuredMovie) {
      return;
    }

    const { id, mediaType = 'movie' } = featuredMovie;
    // Avoid refetching when this featured movie's trailer is already known.
    if (featuredTrailer?.id === id && featuredTrailer.mediaType === mediaType) return;

    const controller = new AbortController();

    fetchMovieDetails(id, controller.signal, mediaType)
      .then((movie) => {
        if (controller.signal.aborted) return;
        const video = selectBackgroundTrailer(movie.videos);
        if (video) setFeaturedTrailer({ id, mediaType, video });
      })
      .catch(() => {
        // The poster/backdrop fallback stays visible when the lookup fails.
      });

    return () => controller.abort();
  }, [activeSearch, featuredMovie, featuredTrailer, trailerBannerActive]);

  function handleRetry() {
    setMoviesStatus({ state: 'loading' });
    setFeaturedSeed(Math.random());
    setReloadToken((value) => value + 1);
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage === moviePage) return;
    if (moviesStatus.state === 'ready' && nextPage > moviesStatus.totalPages) return;

    setMoviesStatus({ state: 'loading' });
    setFeaturedSeed(Math.random());
    setMoviePage(nextPage);
  }

  // Changing one filter restarts pagination so a later page is never combined
  // with a different set of Discover parameters.
  function restartCatalog() {
    // The token guarantees a refetch even when the resolved query (and page)
    // is unchanged, for example when returning Home from the Movies catalog.
    setReloadToken((token) => token + 1);
    setMoviesStatus({ state: 'loading' });
    setMoviePage(1);
    setFeaturedSeed(Math.random());
  }

  function resetCatalog() {
    setSearchInput('');
    setActiveSearch('');
    setMoviePage(1);
    setFeaturedSeed(Math.random());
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
    restartCatalog();

    const from = parseFilterYear(next, yearRange.min, yearRange.max);
    const to = parseFilterYear(yearTo, yearRange.min, yearRange.max);
    if (from !== null && to !== null && from > to) setYearTo(next);
  }

  function handleYearToChange(value: string) {
    const next = sanitizeYearInput(value);
    setYearTo(next);
    restartCatalog();

    const from = parseFilterYear(yearFrom, yearRange.min, yearRange.max);
    const to = parseFilterYear(next, yearRange.min, yearRange.max);
    if (from !== null && to !== null && to < from) setYearFrom(next);
  }

  // Ratings are kept as text so the inputs can be cleared while typing and a
  // decimal like "8.5" is not lost after the ".". Values are clamped on blur.
  function handleMinRatingChange(value: string) {
    setMinRatingInput(value);
    restartCatalog();

    const parsed = parseRatingInput(value);
    if (parsed !== null && parsed > maxRating) setMaxRatingInput(value);
  }

  function handleMaxRatingChange(value: string) {
    setMaxRatingInput(value);
    restartCatalog();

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
    restartCatalog();
  }

  function handleCountryChange(value: string) {
    setCountryFilter(value);
    restartCatalog();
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
    restartCatalog();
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
    featuredMovie,
    featuredTrailerVideo,
    handleRetry,
    handlePageChange,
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
