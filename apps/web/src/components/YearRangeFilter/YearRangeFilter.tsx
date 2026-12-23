import { isYearInputValid } from '../../utils/filters.ts';
import './YearRangeFilter.css';

type YearRangeFilterProps = {
  from: string;
  to: string;
  min: number;
  max: number;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
};

// A compact, inclusive year range. An empty field means "no boundary".
export default function YearRangeFilter({
  from,
  to,
  min,
  max,
  onFromChange,
  onToChange,
}: YearRangeFilterProps) {
  const invalid = !isYearInputValid(from, min, max) || !isYearInputValid(to, min, max);

  return (
    <fieldset className="year-filter">
      <legend className="filter-group-label">Year</legend>
      <div className="year-filter__grid">
        <div className="year-filter__side">
          <label htmlFor="filter-year-from" className="year-filter__label">
            From
          </label>
          <input
            id="filter-year-from"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            placeholder="Any"
            aria-label="From year"
            value={from}
            onChange={(event) => onFromChange(event.target.value)}
            className="filter-input year-filter__input"
          />
        </div>
        <div className="year-filter__side">
          <label htmlFor="filter-year-to" className="year-filter__label">
            To
          </label>
          <input
            id="filter-year-to"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            placeholder="Any"
            aria-label="To year"
            value={to}
            onChange={(event) => onToChange(event.target.value)}
            className="filter-input year-filter__input"
          />
        </div>
      </div>
      {invalid && (
        <p role="alert" className="year-filter__error">
          Enter a year between {min} and {max}.
        </p>
      )}
    </fieldset>
  );
}
