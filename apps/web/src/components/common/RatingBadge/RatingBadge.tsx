import { StarIcon } from '../Icons/Icons.tsx';
import { formatRating } from '../../../utils/format.ts';
import './RatingBadge.css';

export default function RatingBadge({ rating }: { rating: number | null }) {
  if (rating === null) return null;

  return (
    <span className="rating-badge">
      <StarIcon />
      <span>{formatRating(rating)}</span>
    </span>
  );
}
