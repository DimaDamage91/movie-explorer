import { MAX_RATING, MIN_RATING } from '../../constants/filters.ts';
import { clampRating, formatRatingBound } from '../../utils/filters.ts';
import './RatingRangeFilter.css';

type RatingRangeFilterProps = {
  minInput: string;
  maxInput: string;
  min: number;
  max: number;
  onMinInputChange: (value: string) => void;
  onMaxInputChange: (value: string) => void;
  onMinBlur: () => void;
  onMaxBlur: () => void;
};

// A dual-handle rating slider plus precise numeric inputs. Both controls edit
// the same inclusive 0–10 range, so a change in either place is applied at once.
export default function RatingRangeFilter({
  minInput,
  maxInput,
  min,
  max,
  onMinInputChange,
  onMaxInputChange,
  onMinBlur,
  onMaxBlur,
}: RatingRangeFilterProps) {
  const fillLeft = (clampRating(min) / MAX_RATING) * 100;
  const fillRight = 100 - (clampRating(max) / MAX_RATING) * 100;

  return (
    <fieldset className="rating-filter">
      <legend className="filter-group-label">
        Rating <span className="rating-filter__note">(0–10)</span>
      </legend>
      <div className="rating-filter__controls">
        <div className="rating-filter__numbers">
          <input
            type="number"
            inputMode="decimal"
            min={MIN_RATING}
            max={MAX_RATING}
            step={0.5}
            aria-label="Minimum rating"
            value={minInput}
            onChange={(event) => onMinInputChange(event.target.value)}
            onBlur={onMinBlur}
            className="filter-input rating-filter__input"
          />
          <span aria-hidden="true" className="rating-filter__separator">
            to
          </span>
          <input
            type="number"
            inputMode="decimal"
            min={MIN_RATING}
            max={MAX_RATING}
            step={0.5}
            aria-label="Maximum rating"
            value={maxInput}
            onChange={(event) => onMaxInputChange(event.target.value)}
            onBlur={onMaxBlur}
            className="filter-input rating-filter__input"
          />
          <span className="rating-filter__bounds">
            {formatRatingBound(min)}–{formatRatingBound(max)}
          </span>
        </div>
        <div className="rating-filter__slider">
          <div aria-hidden="true" className="rating-filter__track" />
          <div
            aria-hidden="true"
            className="rating-filter__fill"
            style={{ left: `${fillLeft}%`, right: `${fillRight}%` }}
          />
          <input
            type="range"
            min={MIN_RATING}
            max={MAX_RATING}
            step={0.5}
            aria-label="Rating range minimum"
            value={clampRating(min)}
            onChange={(event) => onMinInputChange(event.target.value)}
            className="rating-range-input"
          />
          <input
            type="range"
            min={MIN_RATING}
            max={MAX_RATING}
            step={0.5}
            aria-label="Rating range maximum"
            value={clampRating(max)}
            onChange={(event) => onMaxInputChange(event.target.value)}
            className="rating-range-input"
          />
        </div>
      </div>
    </fieldset>
  );
}
