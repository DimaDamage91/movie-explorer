import { FiltersIcon } from '../common/Icons/Icons.tsx';
import RatingRangeFilter from '../RatingRangeFilter/RatingRangeFilter.tsx';
import SearchBar from '../SearchBar/SearchBar.tsx';
import YearRangeFilter from '../YearRangeFilter/YearRangeFilter.tsx';
import { ALL_FILTER, type SortOption } from '../../constants/filters.ts';
import type { useCatalog } from '../../hooks/useCatalog.ts';
import type { CatalogCategory } from '../../types/movie.ts';
import './FiltersPanel.css';

function isCatalogCategory(value: string): value is CatalogCategory {
  return value === 'movies' || value === 'animation' || value === 'series';
}

function isSortOption(value: string): value is SortOption {
  return value === 'rating' || value === 'releaseDate' || value === 'title';
}

type FiltersPanelProps = {
  catalog: ReturnType<typeof useCatalog>;
  onSelectCatalogType: (category: CatalogCategory) => void;
};

export default function FiltersPanel({
  catalog,
  onSelectCatalogType,
}: FiltersPanelProps) {
  const {
    filtersOpen,
    catalogFiltersActive,
    catalogCategory,
    searchInput,
    yearFrom,
    yearTo,
    yearRange,
    genreFilter,
    visibleGenreOptions,
    countryFilter,
    visibleCountryOptions,
    countrySearch,
    countrySearchTerm,
    sortBy,
    minRatingInput,
    maxRatingInput,
    minRating,
    maxRating,
    setFiltersOpen,
    setSearchInput,
    setCountrySearch,
    setSortBy,
    handleYearFromChange,
    handleYearToChange,
    handleGenreChange,
    handleCountryChange,
    handleMinRatingChange,
    handleMaxRatingChange,
    normalizeMinRating,
    normalizeMaxRating,
    handleClearFilters,
  } = catalog;
  const onToggleFilters = () => setFiltersOpen((open) => !open);
  const onCountrySearchChange = setCountrySearch;
  const onSortByChange = setSortBy;
  return (
    <div className="filter-bar">
      <div className="filter-bar__container">
        <div className="filter-bar__top">
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="movie-filters"
            onClick={onToggleFilters}
            className="btn-secondary filter-bar__filters-button"
          >
            <FiltersIcon />
            Filters
          </button>

          <div className="filter-bar__top-right">
            {catalogFiltersActive && <span className="filter-bar__active">Active</span>}
            <SearchBar
              id="movie-search"
              value={searchInput}
              onChange={setSearchInput}
              variant="desktop"
            />
          </div>
        </div>

        {filtersOpen && catalogFiltersActive && (
          <div className="filter-bar__active-mobile">
            <span className="filter-bar__active">Active</span>
          </div>
        )}

        <div id="movie-filters" className={`filter-panel ${filtersOpen ? 'block' : 'hidden'}`}>
          {/* Desktop gets the same catalog choice as the mobile bottom
              navigation, inside the collapsible filter panel. */}
          <div className="filter-panel__type-row">
            <label htmlFor="content-type" className="filter-group-label">
              Content type
            </label>
            <select
              id="content-type"
              value={catalogCategory}
              onChange={(event) => {
                const value = event.target.value;
                if (isCatalogCategory(value)) onSelectCatalogType(value);
              }}
              className="filter-select dropdown-select filter-panel__type-select"
            >
              <option value="movies">Movies</option>
              <option value="animation">Animation</option>
              <option value="series">Series</option>
            </select>
          </div>

          <div className="filter-panel__grid">
            <YearRangeFilter
              from={yearFrom}
              to={yearTo}
              min={yearRange.min}
              max={yearRange.max}
              onFromChange={handleYearFromChange}
              onToChange={handleYearToChange}
            />

            <div className="filter-label">
              <label htmlFor="filter-genre">Genre</label>
              <select
                id="filter-genre"
                value={genreFilter}
                onChange={(event) => handleGenreChange(event.target.value)}
                className="filter-select dropdown-select filter-panel__control"
              >
                <option value={ALL_FILTER}>All genres</option>
                {visibleGenreOptions.map((genre) => (
                  <option key={genre} value={genre}>
                    {genre}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-panel__country">
              <label htmlFor="filter-country" className="filter-group-label">
                Country
              </label>
              <div className="filter-panel__country-control">
                <input
                  id="filter-country-search"
                  type="search"
                  aria-label="Search countries"
                  placeholder="Find a country"
                  value={countrySearch}
                  onChange={(event) => onCountrySearchChange(event.target.value)}
                  className="filter-panel__country-search"
                />
                <select
                  id="filter-country"
                  value={countryFilter}
                  onChange={(event) => handleCountryChange(event.target.value)}
                  className="dropdown-select filter-panel__country-select"
                >
                  <option value={ALL_FILTER}>All countries</option>
                  {visibleCountryOptions.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                  {visibleCountryOptions.length === 0 && countrySearchTerm !== '' && (
                    <option value="" disabled>
                      No matching countries
                    </option>
                  )}
                </select>
              </div>
            </div>

            <div className="filter-label">
              <label htmlFor="sort-by">Sort by</label>
              <select
                id="sort-by"
                value={sortBy}
                onChange={(event) => {
                  const value = event.target.value;
                  if (isSortOption(value)) onSortByChange(value);
                }}
                className="filter-select dropdown-select filter-panel__control"
              >
                <option value="rating">Rating (highest first)</option>
                <option value="releaseDate">Release Date (newest first)</option>
                <option value="title">Title (A–Z)</option>
              </select>
            </div>
          </div>

          <div className="filter-panel__bottom">
            <RatingRangeFilter
              minInput={minRatingInput}
              maxInput={maxRatingInput}
              min={minRating}
              max={maxRating}
              onMinInputChange={handleMinRatingChange}
              onMaxInputChange={handleMaxRatingChange}
              onMinBlur={normalizeMinRating}
              onMaxBlur={normalizeMaxRating}
            />

            <button type="button" onClick={handleClearFilters} className="btn-secondary filter-panel__clear">
              Clear Filters
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
